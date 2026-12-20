const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');
const root = path.resolve(__dirname, '..');
const web = path.resolve(process.argv[2] || path.join(root, 'web'));
const versionMarker = fs.readFileSync(path.join(web, 'index.html'), 'utf8')
    .match(/RP_LOCAL_VERSION\s*=\s*'([^']+)'\s*;\s*window\.RP_LOCAL_RELEASE\s*=\s*(\d+)/);
assert.ok(versionMarker, 'The web version marker must be present');
const output = path.join(root, '.impeccable/review/webview-compat-189');
fs.mkdirSync(output, { recursive: true });

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => {
        Object.defineProperty(Object, 'hasOwn', {
            value: undefined,
            configurable: true,
            writable: true
        });
    });
    await context.addInitScript(installFileBridge);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'https://sta1n156.github.io') return route.abort();
        if (url.pathname === '/seed')
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body>seed</body>' });
        const rel = url.pathname.slice('/RP-Hub/'.length) || 'index.html';
        const file = path.resolve(web, rel);
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
            return route.fulfill({ status: 404, body: '' });
        const types = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.webp': 'image/webp' };
        return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
    });

    try {
        await page.goto('https://sta1n156.github.io/seed');
        await page.evaluate(async () => {
            const db = await new Promise((resolve, reject) => {
                const request = indexedDB.open('RPHubDB', 2);
                request.onupgradeneeded = () => request.result.createObjectStore('store');
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                const store = tx.objectStore('store');
                store.put([{
                    uuid: 'compat-189', name: '旧内核存档', createdAt: 1,
                    description: '启动读取必须成功', first_mes: '旧内核也能回来',
                    worldInfo: [], regexScripts: [], uiTemplates: []
                }], 'rp_hub_characters');
                store.put(0, 'rp_hub_last_active_char');
                store.put('compat-189', 'rp_hub_last_active_char_id');
                store.put({ uiTemplateKeepFloors: 1 }, 'rp_hub_settings');
                store.put('mirror-ok', 'rp_hub_compat_probe');
                tx.oncomplete = resolve;
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
            db.close();
        });

        await page.goto('https://sta1n156.github.io/RP-Hub/', { waitUntil: 'load' });
        await page.waitForFunction(() => window.__rpDataReady || window.__rpDataError);
        const boot = await page.evaluate(() => ({
            hasOwnType: typeof Object.hasOwn,
            dataError: window.__rpDataError || null,
            detail: window.__rpDataErrorDetail || '',
            version: window.RP_LOCAL_VERSION,
            code: window.RP_LOCAL_RELEASE
        }));
        assert.deepEqual(boot, {
            hasOwnType: 'undefined', dataError: null, detail: '',
            version: versionMarker[1], code: Number(versionMarker[2])
        });
        await page.waitForFunction(() => !document.querySelector('.entry-transition'));
        const loaded = await page.evaluate(() => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const texts = Object.values(window.__qaNativeFiles).map(item => item.text || '');
            return {
                cards: __qa.characters.map(card => card.uuid),
                active: __qa.currentCharacter?.uuid || '',
                chat: __qa.chatHistory.map(item => item.content),
                mirrorWritten: texts.some(text => text.includes('rp_hub_compat_probe') && text.includes('mirror-ok'))
            };
        });
        assert.ok(loaded.cards.includes('compat-189'));
        assert.equal(loaded.active, 'compat-189');
        assert.ok(loaded.chat.includes('旧内核也能回来'));
        assert.equal(loaded.mirrorWritten, true, '启动必须把预置 IndexedDB 记录写入本地镜像');

        const backup = await page.evaluate(() => {
            const result = window.RPBackupFormat.normalizePackage({
                __rphub_backup__: 1,
                databases: {
                    RPHubDB: {
                        store: [{ k: 'rp_hub_backup_probe', v: { fromV: true } }]
                    }
                },
                webStorage: {}
            });
            return result.entries;
        });
        assert.equal(backup.length, 1);
        assert.equal(backup[0].key, 'rp_hub_backup_probe');
        assert.deepEqual(backup[0].value, { fromV: true });
        assert.deepEqual(errors, [], '旧 WebView 模拟环境不应出现页面脚本错误');

        const report = { boot, loaded, backupEntries: backup, pageErrors: errors };
        fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report, null, 2));
        console.log('PASS startup, IndexedDB restore, local mirror and backup normalize without Object.hasOwn');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error('FAIL:', error.stack || error.message);
    process.exit(1);
});
