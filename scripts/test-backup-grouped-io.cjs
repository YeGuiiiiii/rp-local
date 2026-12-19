const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const stock = process.argv.includes('--baseline');
const site = 'https://sta1n156.github.io/RP-Hub/';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ serviceWorkers: 'block' });
        await context.addInitScript(installFiles, { persistFiles: false, skin: 'classic' });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.abort();
        });
        const page = await context.newPage();
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const result = await page.evaluate(async () => {
            const s = window.RPHubStorage;
            const text = '备份合成楼层😀，保留所有独立字段。\n'.repeat(2400);
            const plain = Array.from({ length: 480 }, (_, i) => ({ id: 'p-' + i, role: i % 2 ? 'user' : 'assistant',
                content: i + ' ' + text, extra: { branch: 'a', source: ['拷贝', i] } }));
            const mixed = Array.from({ length: 520 }, (_, i) => ({ id: 'b-' + i, role: 'assistant', content: '旧档附件 ' + i }));
            await s.setScopedStoredValue('chat', 'synthetic-plain', plain);
            await s.setScopedStoredValue('chat', 'legacy-blob', mixed);
            const directoryOf = async scope => (await s.readChatBaseline('rp_hub_chat_' + scope)).directory;
            const mixedDir = await directoryOf('legacy-blob');
            await new Promise((resolve, reject) => {
                const tx = s.getMainDb().transaction('store', 'readwrite');
                const store = tx.objectStore('store');
                const key = '__rp_chat__:' + mixedDir.revision + ':' + (mixedDir.parts - 1);
                // Build a real older directory and a native structured-clone attachment in its last part.
                const directory = { ...mixedDir };
                delete directory.backupBinary;
                store.put(directory, 'rp_hub_chat_legacy-blob');
                const get = store.get(key);
                get.onsuccess = () => {
                    const group = get.result;
                    group.at(-1).future = { attachment: new Blob([new Uint8Array([4, 7, 20, 63, 255])], { type: 'image/test' }) };
                    store.put(group, key);
                };
                tx.onabort = () => reject(tx.error);
                tx.oncomplete = resolve;
            });
            const run = async (scope, lookAtAttachment = false) => {
                const key = 'rp_hub_chat_' + scope, directory = await directoryOf(scope);
                let reads = 0, bytes = 0;
                const encoder = new TextEncoder(), output = [];
                const entries = s.iterateStoredEntries(s.getMainDb(), false, k => k === key, { backupParts: true,
                    onRead: item => { if (item.part !== null) reads++; } });
                const start = performance.now();
                await RPBackupTransfer.writeBackup({ entries, transformRaw: item => item, total: 1, write: block => {
                    if (!output.length) block = block.replace(/("exportedAt":")[^"]+/, '$1' + '2000-01-01T00:00:00.000Z');
                    const part = encoder.encode(block);
                    bytes += part.length;
                    output.push(part);
                    return { bytes: part.length };
                } });
                const ms = Math.round(performance.now() - start);
                const blob = new Blob(output);
                const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())),
                    n => n.toString(16).padStart(2, '0')).join('');
                return { reads, parts: directory.parts, bytes, ms, digest,
                    attachment: lookAtAttachment ? JSON.parse(await blob.text()).entries[0].value.at(-1).future.attachment : null };
            };
            const unchanged = [];
            for (let i = 0; i < 3; ++i) unchanged.push(await run('synthetic-plain'));
            const legacy = await run('legacy-blob', true);
            plain[3] = { ...plain[3], content: '同页编辑不丢字段' };
            plain.push({ id: 'last', role: 'assistant', content: '尾部追加' });
            await s.setScopedStoredValue('chat', 'synthetic-plain', plain);
            const updated = await run('synthetic-plain');
            return { unchanged, legacy, updated };
        });
        for (const sample of [...result.unchanged, result.updated]) assert.equal(sample.reads, sample.parts * (stock ? 2 : 1));
        assert.equal(result.legacy.reads, result.legacy.parts * 2);
        assert.deepEqual(result.legacy.attachment, { __rphub_bin__: 'BAcUP/8=', __rphub_type__: 'Blob', __rphub_mime__: 'image/test' });
        assert.equal(new Set(result.unchanged.map(run => run.digest)).size, 1);
        assert.notEqual(result.updated.digest, result.unchanged[0].digest);
        console.log(JSON.stringify(result));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
