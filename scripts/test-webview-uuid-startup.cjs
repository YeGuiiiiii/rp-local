const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const mockFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function ready(page) {
    await page.waitForFunction(() => window.__rpDataReady || window.__rpDataError);
    assert.deepEqual(await page.evaluate(() => ({
        ready: !!window.__rpDataReady,
        detail: window.__rpDataErrorDetail || ''
    })), { ready: true, detail: '' });
}

async function run(browser, withNativeUuid) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
        await context.addInitScript(mockFiles, { skin: null });
        if (!withNativeUuid) {
            await context.addInitScript(() => {
                Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
            });
        }
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file, contentType: mime[path.extname(file)] || 'application/octet-stream' });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base, { waitUntil: 'domcontentloaded' });
        await ready(page);
        const result = await page.evaluate(async () => {
            const firstRevision = RPLocalStore.readRevision();
            await RPHubStorage.saveCharacterLibrary([{ name: '启动测试卡', description: '合成测试数据' }]);
            const [card] = await RPHubStorage.readCharacterDirectory();
            await RPHubStorage.setScopedStoredValue('chat', card.uuid, [{ id: 'boot-message', role: 'assistant', content: '测试聊天' }]);
            await RPLocalStore.flush();
            const fileRevision = RPLocalStore.readRevision();
            const dbRevision = await new Promise((resolve, reject) => {
                const request = RPHubStorage.getMainDb().transaction('store').objectStore('store').get('__rp_local_mirror_revision');
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            const importId = await RPStreamImport.stageEntries([{ key: 'rp_hub_fixture', value: '测试导入暂存' }]);
            return { nativeUuid: typeof crypto.randomUUID, firstRevision, fileRevision, dbRevision, uuid: card.uuid, importId };
        });
        assert.equal(result.nativeUuid, withNativeUuid ? 'function' : 'undefined');
        assert.match(result.firstRevision, uuidV4);
        assert.match(result.fileRevision, uuidV4);
        assert.match(result.uuid, uuidV4);
        assert.match(result.importId, /^[0-9a-f]{32}$/);
        assert.notEqual(result.firstRevision, result.fileRevision);
        assert.equal(result.fileRevision, result.dbRevision);

        await page.reload({ waitUntil: 'domcontentloaded' });
        await ready(page);
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readCharacterDirectory())[0].uuid), result.uuid);
        assert.equal(await page.evaluate(async uuid => (await RPHubStorage.getScopedStoredValue('chat', uuid))[0].content, result.uuid), '测试聊天');
        assert.deepEqual(errors, []);
        console.log('PASS startup, save, reload and import staging ' + (withNativeUuid ? 'with' : 'without') + ' crypto.randomUUID');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await run(browser, false);
        await run(browser, true);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
