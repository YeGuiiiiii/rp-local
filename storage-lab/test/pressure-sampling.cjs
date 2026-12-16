// Read-only Android lab measurements. All memory and df fields are in KiB.
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const pkg = 'com.rphub.local.storage_lab';
const intervalMs = 400;

function memory(text) {
    const header = text.match(/\*\* MEMINFO in pid (\d+) \[([^\]]+)\] \*\*/);
    if (!header) return null;
    const number = match => match ? Number(match[1]) : null;
    const pssKiB = number(text.match(/TOTAL PSS:\s*(\d+)/));
    const rssKiB = number(text.match(/TOTAL RSS:\s*(\d+)/));
    return pssKiB === null && rssKiB === null ? null : { pid: Number(header[1]), name: header[2], pssKiB, rssKiB };
}

// Do not guess ownership from a global list of sandbox processes. The service must
// belong to this package and be bound to the specific main process we just sampled.
function rendererOwners(services, main) {
    const owners = new Map();
    if (!main) return owners;
    for (const block of services.split(/^\s*\* ServiceRecord\{/m).slice(1)) {
        if (!block.split('\n', 1)[0].includes(` ${pkg}/org.chromium.content.app.SandboxedProcessService`)
            || !block.split('\n').some(line => line.includes('Client AppBindRecord{') && line.includes(` ${main.pid}:${pkg}/`))) continue;
        const match = block.match(/^\s*app=ProcessRecord\{\S+ (\d+):([\w.]+:sandboxed_process[\w.:]+)\//m);
        if (match) owners.set(Number(match[1]), match[2]);
    }
    return owners;
}

async function sample(work) {
    const serial = process.env.RP_TEST_EMULATOR;
    if (!/^emulator-\d+$/.test(serial || '')) throw Error('Set RP_TEST_EMULATOR to the dedicated emulator serial');
    const adb = process.env.RPLAB_ADB || 'adb';
    async function shell(command) {
        const { stdout } = await execFile(adb, ['-s', serial, 'shell', command], {
            encoding: 'utf8', windowsHide: true, timeout: 5000
        });
        return stdout.trim();
    }
    if (await shell('getprop ro.kernel.qemu') !== '1') throw Error('Refusing a non-emulator target');
    const packages = await shell(`pm list packages ${pkg}`);
    if (!packages.split(/\r?\n/).includes(`package:${pkg}`)) throw Error('Storage lab package not installed');

    const points = [];
    let start = performance.now();
    async function collect(phase) {
        const time = performance.now();
        const point = { phase, atMs: Math.round(time - start), freeKiB: null, main: null, renderers: [] };
        try {
            // One adb round trip. The package filter avoids targeting a recycled PID;
            // --local avoids a synchronous dump on the app's UI thread.
            const text = await shell(`df -k /data\ndumpsys meminfo --local -s --package ${pkg}\ndumpsys activity services ${pkg}`);
            const free = text.match(/^\S+\s+\d+\s+\d+\s+(\d+)\s+\d+%\s+\/data(?:\/user\/0)?\s*$/m);
            if (free) point.freeKiB = Number(free[1]);
            const processes = text.split(/(?=\*\* MEMINFO in pid )/).map(memory).filter(Boolean);
            point.main = processes.find(p => p.name === pkg) || null;
            const owners = rendererOwners(text, point.main);
            point.renderers = processes.filter(p => owners.get(p.pid) === p.name);
            if (point.renderers.length !== owners.size) point.incompleteRenderers = true;
        } catch (err) {
            point.error = err.killed ? 'adb-timeout' : 'adb-failed';
        }
        point.costMs = Math.round(performance.now() - time);
        points.push(point);
        return point;
    }

    const before = await collect('before');
    let timer, running, stopped = false, value, durationMs;
    function schedule(delay) {
        timer = setTimeout(() => {
            running = collect('during').then(point => {
                if (!stopped) schedule(Math.max(0, intervalMs - point.costMs));
            });
        }, delay);
    }
    start = performance.now();
    before.atMs = -before.costMs;
    schedule(intervalMs);
    try { value = await work(); }
    finally {
        durationMs = Math.round(performance.now() - start);
        stopped = true;
        clearTimeout(timer);
        await running;
        await collect('after');
    }

    // Sum only matching metrics from one observation, never the individual peaks.
    function peak(field, group) {
        let best = null;
        for (const point of points) {
            if (!point.main || (group !== 'main' && (!point.renderers.length || point.incompleteRenderers))) continue;
            const processes = group === 'main' ? [point.main] : group === 'renderer' ? point.renderers : [point.main, ...point.renderers];
            if (processes.every(p => Number.isFinite(p[field])))
                best = Math.max(best ?? 0, processes.reduce((sum, p) => sum + p[field], 0));
        }
        return best;
    }
    const free = points.map(p => p.freeKiB).filter(Number.isFinite);
    const identified = points.filter(p => p.renderers.length && !p.incompleteRenderers).length;
    return { value, sample: {
        durationMs, intervalMs, count: points.length, duringCount: points.length - 2,
        before, after: points.at(-1), minFreeKiB: free.length ? Math.min(...free) : null,
        peakMainPssKiB: peak('pssKiB', 'main'), peakMainRssKiB: peak('rssKiB', 'main'),
        peakRendererPssKiB: peak('pssKiB', 'renderer'), peakRendererRssKiB: peak('rssKiB', 'renderer'),
        peakCombinedPssKiB: peak('pssKiB', 'combined'), peakCombinedRssKiB: peak('rssKiB', 'combined'),
        rendererCoverage: { identified, total: points.length,
            note: '仅计入可核实绑定到实验主进程的 WebView 渲染进程；无法确认时只报主进程。间隔采样可能漏峰。' },
        points
    } };
}

module.exports = { sample };
