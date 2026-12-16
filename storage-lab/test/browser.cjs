const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('../../scripts/playwright.cjs');
const { open } = require('./test-crash.cjs');

// Same JS and Java protocol as the Android app. Edge replaces WebView and JDBC replaces
// Android's SQLite driver; timings include Playwright and process pipe overhead.
async function replay(test) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-lab-'));
    const origin = 'https://storage-lab.invalid/RP-Hub/';
    const web = path.resolve(__dirname, '../../web');
    const lab = path.resolve(__dirname, '../src/main/assets');
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    let jvm = open(root);
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const stats = { op: {}, maxFrame: 0, maxWindow: 0, maxBatch: 0, fallbackFrames: 0, fallbackBytes: 0 };
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', async route => {
            const url = route.request().url();
            if (!url.startsWith(origin)) return route.abort();
            const name = decodeURIComponent(url.slice(origin.length).split('?')[0]);
            const dir = name.startsWith('lab') ? lab : web;
            const file = path.resolve(dir, name);
            if (!file.startsWith(dir + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile())
                return route.fulfill({ status: 404, body: '' });
            if (name === 'assets/js/data-services.js') {
                const files = [path.join(lab, 'lab-store.js'), path.join(lab, 'lab-bridge.js'), file];
                return route.fulfill({ contentType: 'application/javascript', body: files.map(f => fs.readFileSync(f, 'utf8')).join('') });
            }
            return route.fulfill({ path: file });
        });
        await page.exposeFunction('labTestCall', async raw => {
            const split = raw.indexOf('\n');
            const command = raw.startsWith('~') ? { ...JSON.parse(raw.slice(1, split)), data: raw.slice(split + 1) }
                : raw.startsWith(':') ? { op: 'append', data: raw.slice(1) } : JSON.parse(raw);
            const op = command.op;
            stats.op[op] = (stats.op[op] || 0) + 1;
            const size = data => Buffer.byteLength(data, 'base64');
            if (op === 'writeWindow') {
                const bytes = command.base64 ? size(command.data) : Buffer.byteLength(command.data);
                if (split < 2 || split >= 8192 || bytes > 4 * 49152) throw Error('Oversized write window');
                stats.maxWindow = Math.max(stats.maxWindow, bytes);
            } else if (raw.length > 70000) throw Error('Oversized request');
            if (op === 'readBatch') stats.maxBatch = Math.max(stats.maxBatch, command.items.length);
            if (op === 'append') stats.maxFrame = Math.max(stats.maxFrame, size(command.data));
            try {
                const value = await jvm.call(command);
                if (typeof value === 'string' && value.startsWith('!')) {
                    let pos = value.indexOf('\n') + 1, bytes = 0;
                    for (const item of JSON.parse(value.slice(1, pos - 1)).items) {
                        for (const frame of item?.frames || []) {
                            let length = 0, fallback = 0;
                            for (const n of Array.isArray(frame) ? frame : [frame]) {
                                const text = value.slice(pos, pos + Math.abs(n));
                                pos += Math.abs(n);
                                if (n < 0) fallback += size(text);
                                else length += Buffer.byteLength(text);
                            }
                            if (fallback) { stats.fallbackFrames++; stats.fallbackBytes += fallback; }
                            stats.maxFrame = Math.max(stats.maxFrame, length + fallback);
                            bytes += length + fallback;
                        }
                    }
                    if (pos !== value.length || bytes > 4 * 49152) throw Error('Invalid read window');
                    stats.maxWindow = Math.max(stats.maxWindow, bytes);
                    return value;
                }
                if (op === 'read') {
                    stats.maxFrame = Math.max(stats.maxFrame, size(value));
                    return ':' + value;
                }
                if (op === 'get' && value) {
                    const first = await jvm.call({ op: 'read' });
                    stats.maxFrame = Math.max(stats.maxFrame, size(first));
                    return '+' + JSON.stringify(value) + '\n' + first;
                }
                return JSON.stringify({ value });
            } catch (e) { return JSON.stringify({ error: e.message.includes('Store$StaleRead') ? 'StorageConflictError' : e.message }); }
        });
        await page.addInitScript(() => {
            if (window !== top) return;
            window.addEventListener('load', () => {
                const { port1, port2 } = new MessageChannel();
                port1.onmessage = async e => port1.postMessage(await window.labTestCall(e.data));
                window.postMessage('rp-lab-v1', location.origin, [port2]);
            });
        });
        const home = async () => {
            await page.goto(origin + 'lab.html');
            await page.evaluate(() => RPLab.current());
        };
        const app = async () => {
            await page.goto(origin + 'index.html');
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        };
        const reopen = async () => { await jvm.close(); jvm = open(root); };
        await test({ page, home, app, stats, root, reopen });
        if (errors.length) throw Error('Page errors: ' + errors.join('; '));
    } finally {
        await browser.close();
        await jvm.close();
    }
}
exports.run = test => replay(test).catch(error => { console.error(error); process.exitCode = 1; });
