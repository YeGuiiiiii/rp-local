// Test driver for a dedicated, disposable emulator. It never changes disk pressure
// or clears app data. Prepare a fresh, synthetic store before running each backend.
const assert = require('node:assert/strict');
const { adb, start, go, evaluate, ready, disconnect } = require('./test-android.cjs');
const { seed } = require('./test-runtime.cjs');
const { sample } = require('./pressure-sampling.cjs');
const { prepareRestore, restoreFixture, reloadRestore, verifyRestore } = require('./restore-fixture.cjs');

async function extras(count) {
    // Deterministic, not trivially compressible. Create and write one item at a time.
    let state = 1234;
    for (let n = 0; n < count; n++) {
        const bytes = new Uint8Array(1048576);
        for (let i = 0; i < bytes.length; i++) {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            bytes[i] = 64 + (state >>> 27);
            if (bytes[i] === 92) bytes[i] = 97;
        }
        await RPHubStorage.setStoredValue('lab_padding_' + n, { n, text: new TextDecoder().decode(bytes) });
    }
    localStorage.setItem('lab-pref', 'incoming');
    localStorage.setItem('lab-pressure-fixture', 'U65');
}

async function prepare(backend, count) {
    assert.equal(await start(false), 'fresh', 'Only seed a fresh installation');
    await evaluate(() => RPLabMigration.initialize());
    await go(true);
    const fixture = await evaluate(seed);
    await evaluate(extras, count);
    await go(false);
    const inspection = await evaluate(() => RPLabMigration.inspect());
    if (backend === 'sqlite') assert.deepEqual(await evaluate(() => RPLabMigration.forward()), inspection);
    assert.equal(await evaluate(() => RPLab.current()), backend);
    return { backend, fixture, inspection };
}

async function space() {
    if (localStorage.getItem('lab-pressure-fixture') !== 'U65' || !window.RPLabFiles) throw Error('Missing lab fixture');
    const { available, pending, supported } = await RPLabFiles.status();
    if (pending || !supported) throw Error('Lab file target unavailable');
    const { usage, quota } = await navigator.storage.estimate();
    return { available, usage, quota };
}

async function save(limit) {
    const view = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
    const before = await RPLabFiles.status();
    const picker = window.showSaveFilePicker;
    if (typeof picker !== 'function' || before.pending || RPStorageOperations.current()) throw Error('Cannot start lab export');
    view.backupTask.active = false;
    view.backupScope = { chat: true, summary: true, uiRuntime: true, tokenUsage: true, localData: true, secrets: false };
    localStorage.setItem('lab-pref', 'incoming');
    let limitHits = 0, acceptedBytes = 0;
    if (limit) window.showSaveFilePicker = async () => ({
        async createWritable() {
            const writer = await (await RPLabFiles.picker(limit)).createWritable();
            return { ...writer, async write(text) {
                try { await writer.write(text); }
                catch (cause) {
                    if (cause.message === '实验写入上限：模拟 ENOSPC') limitHits++;
                    throw cause;
                }
                acceptedBytes += new TextEncoder().encode(text).length;
            } };
        }
    });
    const t = performance.now();
    try { await view.exportAllData(); }
    finally { window.showSaveFilePicker = picker; }
    const elapsedMs = Math.round(performance.now() - t);
    const { last, pending } = await RPLabFiles.status();
    if (pending || RPStorageOperations.current() || view.backupTask.locked) throw Error('Unreleased export lock');
    const error = view.backupTask.error;
    if (limit) {
        if (limitHits !== 1 || !acceptedBytes || acceptedBytes > limit || !error?.includes('磁盘已满'))
            throw Error('Expected one limited write after a nonempty output');
        if (last?.sha256 !== before.last?.sha256 || last?.name !== before.last?.name) throw Error('Partial output replaced backup');
        return { limit, limitHits, acceptedBytes, elapsedMs, rejected: true, error: String(error).slice(0, 240) };
    }
    if (error || !last || last.name === before.last?.name || view.backupTask.percent !== 100)
        throw Error(error || 'Missing completed file');
    return { ...last, elapsedMs };
}

const folder = '/sdcard/Download/RP-Storage-Lab';
function checkFile(file) {
    assert.match(file.name, /^RP-Lab-[0-9a-f-]{36}\.json$/);
    assert.match(file.sha256, /^[0-9a-f]{64}$/);
    assert.ok(file.bytes > 12 * 1048576);
    const path = `${folder}/${file.name}`;
    assert.equal(Number(adb('shell', 'stat', '-c', '%s', path)), file.bytes);
    assert.equal(adb('shell', 'sha256sum', path).split(/\s/)[0], file.sha256);
}

async function run(backend, target, faults, count) {
    assert.equal(await start(true), backend, 'Wrong active store');
    await go(true);
    const before = await evaluate(space);
    assert.ok(Math.abs(before.available / 1048576 - target) < 32, 'Recalibrate the emulator first: ' + before.available);
    const report = { backend, target, before, faults };
    const first = await sample(() => evaluate(save, 0));
    checkFile(first.value);
    assert.ok(first.value.bytes > (count + 2) * 1048576);
    report.export = first;
    let current = first.value;
    console.error(backend, target, 'verified download', current.bytes);
    if (faults) {
        const names = adb('shell', 'ls', '-a', folder);
        report.writeFailure = await sample(() => evaluate(save, 1048576));
        assert.equal(adb('shell', 'ls', '-a', folder), names, 'Partial download left on disk');
        checkFile(first.value);
        report.writeRetry = await sample(() => evaluate(save, 0));
        current = report.writeRetry.value;
        checkFile(current);
        checkFile(first.value);
        console.error(backend, target, 'rejected limited output, prior file intact, retry verified');
    }
    const prepared = await evaluate(prepareRestore);
    assert.equal(prepared.paddingCount, count);
    report.prepared = prepared;
    const { url, bytes } = current;
    if (faults) {
        report.restoreFailure = await sample(() => evaluate(restoreFixture, { url, bytes, injectQuota: true }));
        report.preserved = await evaluate(verifyRestore, { prepared, expected: 'failed' });
        checkFile(current);
        console.error(backend, target, 'rejected quota injection, edit intact');
    }
    report.beforeRestore = await evaluate(space);
    report.restore = await sample(() => evaluate(restoreFixture, { url, bytes }));
    assert.equal(report.restore.value.phase, 'success', JSON.stringify(report.restore.value));
    await evaluate(reloadRestore);
    await ready(true);
    report.afterReload = await evaluate(verifyRestore, { prepared, expected: 'success' });
    assert.equal(await evaluate(() => localStorage.getItem('lab-pref')), 'incoming');
    assert.equal(await start(true), backend);
    await go(true);
    report.afterRestart = await evaluate(verifyRestore, { prepared, expected: 'success' });
    report.after = await evaluate(space);
    checkFile(current);
    delete first.value.url;
    delete current.url;
    console.error(backend, target, 'restored, restarted and verified', report.afterRestart.checksum);
    return report;
}

async function main() {
    const [backend, mode, option] = process.argv.slice(2);
    assert.ok(['sqlite', 'RPHubDB'].includes(backend));
    assert.ok(['prepare', '2048', '1024', '500'].includes(mode));
    assert.ok(option === undefined || option === '--faults' || option === '--large');
    const count = option === '--large' ? 64 : 10;
    assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
    const result = mode === 'prepare' ? await prepare(backend, count) : await run(backend, Number(mode), option === '--faults', count);
    console.log(JSON.stringify(result));
}
main().finally(disconnect).catch(err => { console.error(err); process.exitCode = 1; });
