const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');
const root = path.resolve(__dirname, '..'), web = path.join(root, 'web');
const evidence = process.env.RPHUB_TEST_OUTPUT_DIR || path.join(root, '.impeccable/review/backup-2.9.005');
fs.mkdirSync(evidence, { recursive: true });
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(installFileBridge);
    const page = await context.newPage(), blobs = new Map();
    const piece = value => {
        const text = JSON.stringify(value), hash = crypto.createHash('sha256').update(text).digest('hex');
        blobs.set(hash, text);
        return { hash, size: Buffer.byteLength(text) };
    };
    const characters = ['a', 'b'].map(id => ({
        uuid: 'cloud-' + id, name: '云端卡' + id,
        ...piece({ uuid: 'cloud-' + id, name: '云端卡' + id, description: '完整角色内容', worldInfo: [], regexScripts: [], uiTemplates: [] }),
        entries: [{ name: 'chat', id: 'cloud-' + id, ...piece([{ id: 'new-' + id, role: 'assistant', content: '新聊天' + id }]) }]
    }));
    characters[0].entries.push(
        { name: 'chat', id: 'cloud-a__branch__route', ...piece([{ id: 'branch-new', role: 'assistant', content: '云端分支聊天' }]) },
        { name: 'branches', id: 'cloud-a', ...piece({ activeBranchId: 'route', branches: [{ id: 'main' }, { id: 'route', name: '云端路线' }] }) }
    );
    let corrupt = true, downloading = false, releaseDownload, manifest;
    const gate = new Promise(resolve => { releaseDownload = resolve; });
    const uploaded = new Map();
    await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' };
        if (url.hostname === 'rphub-presence.zeabur.app') {
            if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
            if (url.pathname.endsWith('/v1/backup/check')) return route.fulfill({ headers, json: { missing: route.request().postDataJSON().hashes } });
            if (url.pathname.endsWith('/v1/backup') && route.request().method() === 'POST') {
                manifest = route.request().postDataJSON();
                return route.fulfill({ headers, json: { key: '123456789ABCDEFG', expiresAt: Date.now() + 86400000 } });
            }
            if (url.pathname.endsWith('/v1/backup/123456789ABCDEFG')) return route.fulfill({ headers, json: { characters } });
            const hash = url.pathname.split('/').at(-1);
            if (route.request().method() === 'PUT') {
                const bytes = route.request().headers()['x-blob-encoding'] === 'gzip'
                    ? require('node:zlib').gunzipSync(route.request().postDataBuffer()) : route.request().postDataBuffer();
                assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), hash);
                uploaded.set(hash, JSON.parse(bytes));
                return route.fulfill({ headers, body: '' });
            }
            if (!corrupt && hash === characters[1].entries[0].hash) { downloading = true; await gate; }
            if (blobs.has(hash)) return route.fulfill({ headers, body: corrupt && hash === characters[1].entries[0].hash
                ? blobs.get(hash).replace('新聊天', '假聊天') : blobs.get(hash) });
            return route.abort();
        }
        if (url.origin !== 'https://sta1n156.github.io') return route.abort();
        const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file)) return route.abort();
        return route.fulfill({ path: file, contentType: ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp' })[path.extname(file)] || 'application/octet-stream' });
    });
    try {
        await page.goto('https://sta1n156.github.io/RP-Hub/');
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async cardA => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __qa.showUserSetupModal = false;
            __qa.characters = [cardA, { uuid: 'cloud-b', name: '原卡b' }];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(__qa.characters));
            await RPHubStorage.setScopedStoredValue('chat', 'cloud-a', [{ role: 'assistant', content: '原聊天' }]);
            await RPHubStorage.setScopedStoredValue('chat', 'cloud-a__branch__local', [{ role: 'assistant', content: '旧分支' }]);
            await RPHubStorage.replaceMemoryScopeList('cloud-a', [{ classicMemory: true, summary: '原记忆' }]);
            __qa.openCloudBackup('download');
            __qa.cloudBackup.restoreKey = '1234-5678-9ABC-DEFG';
            window.__restoreJob = __qa.startCloudRestore();
        }, JSON.parse(blobs.get(characters[0].hash)));
        await page.waitForFunction(() => !__qa.cloudBackup.busy);
        assert.equal(await page.evaluate(() => RPStorageOperations.current()), null, '校验失败后可以重试');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat', 'cloud-a'))[0].content), '原聊天',
            '后续下载失败不得提前覆盖前面的聊天');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readMemoryState('cloud-a')).list[0].summary), '原记忆');
        assert.ok((await page.evaluate(() => __qa.backupTask.error)).includes('校验失败'), '大小相同但内容损坏也必须拒绝');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readCharacterDirectory())[0].name), '云端卡a');
        await page.evaluate(() => RPHubStorage.setStoredValue('cloud-failure-probe', '仍可保存'));
        assert.equal(await page.evaluate(() => RPHubStorage.getStoredValue('cloud-failure-probe')), '仍可保存');
        await page.getByRole('button', { name: '关闭备份弹窗', exact: true }).click();
        corrupt = false;
        Object.assign(characters[0], piece(await page.evaluate(async () =>
            RPHubStorage.readCharacter((await RPHubStorage.readCharacterDirectory())[0]))));
        await page.evaluate(() => {
            Object.defineProperty(Response.prototype, 'body', { configurable: true, get: () => null });
            window.__restoreJob = __qa.startCloudRestore();
        });
        for (let i = 0; i < 100 && !downloading; i++) await page.waitForTimeout(50);
        assert.ok(downloading, JSON.stringify(await page.evaluate(() => ({ task: __qa.backupTask, cloud: __qa.cloudBackup }))));
        assert.equal(await page.evaluate(() => RPStorageOperations.current()?.kind), 'recovery');
        await page.evaluate(() => { __qa.toasts = []; });
        await page.locator('.transfer-mascot').evaluate(image => image.decode());
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(evidence, 'cloud-restore-390.png') });
        assert.equal(await page.evaluate(() => document.getElementById('app').inert), true);
        await page.evaluate(() => { __qa.shellGoBack(); __qa.navigateWorkspace('settings'); });
        assert.equal(await page.evaluate(() => __qa.currentView), 'characters');
        releaseDownload();
        await page.waitForFunction(()=>__qa.backupTask.confirm || __qa.backupTask.error);
        assert.match(await page.evaluate(() => __qa.backupTask.message), /记忆将重置/);
        await page.locator('.transfer-actions button:visible').filter({hasText:'取消'}).click();
        await page.waitForFunction(()=>!__qa.cloudBackup.busy && __qa.showConfirmModal);
        assert.equal(await page.evaluate(() => RPStorageOperations.current()), null, '取消后可以另存快照');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readMemoryState('cloud-a')).list[0].summary),'原记忆');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat','cloud-a'))[0].content),'原聊天');
        await page.evaluate(() => {
            Object.assign(__qa.backupScope, { chat: false, summary: false, secrets: true });
            window.parts = [];
            window.showSaveFilePicker = async opts => {
                window.suggested = opts.suggestedName;
                return { createWritable: async () => ({ write: x => parts.push(x), close() {}, abort() {} }) };
            };
            __qa.handleConfirm();
        });
        await page.waitForFunction(() => __qa.backupTask.percent === 100 || __qa.backupTask.error);
        const copy = await page.evaluate(() => [window.suggested, parts.join('').includes('原聊天'),
            parts.join('').includes('原记忆'), __qa.backupScope.chat, __qa.backupTask.error]);
        assert.match(copy[0], /恢复前快照/);
        assert.deepEqual(copy.slice(1), [true, true, false, '']);
        await page.getByRole('button', { name: '关闭备份提示', exact: true }).click();
        await page.evaluate(() => { __qa.openCloudBackup('download'); window.__restoreJob = __qa.startCloudRestore(); });
        const reload = page.waitForEvent('load');
        await page.getByRole('button',{name:'确认导入',exact:true}).click();
        await reload;
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __qa.showUserSetupModal = false;
        });
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readCharacterDirectory())[0].name), '云端卡a');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat', 'cloud-a'))[0].content), '新聊天a');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.readMemoryState('cloud-a')).deleted), false);
        assert.deepEqual(await page.evaluate(async () => (await RPHubStorage.readMemoryState('cloud-a')).list), []);
        assert.equal(await page.evaluate(async () => {
            await __qa.selectCharacter(0);
            await __qa.selectCharacter(1);
            await __qa.selectCharacter(0);
            return __qa.currentCharacter.uuid;
        }), 'cloud-a', 'A restored conversation with cleared summaries must still switch between characters');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat', 'cloud-a__branch__route'))[0].content), '云端分支聊天');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('branches', 'cloud-a')).activeBranchId), 'route');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat', 'cloud-a__branch__local')).length), 0);
        await page.evaluate(() => { __qa.openCloudBackup('upload'); });
        await page.evaluate(() => __qa.startCloudBackup());
        assert.equal(manifest.characters.length, 2);
        assert.equal(uploaded.get(manifest.characters[0].hash).description, '完整角色内容');
        assert.ok(manifest.characters[0].entries.some(entry => entry.name === 'chat'));
        await page.evaluate(() => { window.CompressionStream = undefined; });
        await page.evaluate(() => __qa.startCloudBackup());
        assert.equal(manifest.characters.length, 2);
        Object.assign(characters[0], piece({ uuid: 'cloud-a', name: '恢复检查', description: '不同的内容' }));
        await page.evaluate(async () => {
            window.__originalApply = RPStreamImport.apply;
            RPStreamImport.apply = async () => { const error = new Error('需要恢复原数据'); error.recoveryRequired = true; throw error; };
            __qa.openCloudBackup('download');
            __qa.cloudBackup.restoreKey = '123456789ABCDEFG';
            await __qa.startCloudRestore();
        });
        assert.equal(await page.getByRole('button', { name: '重新打开并恢复', exact: true }).count(), 1, '恢复异常时必须提供重开入口并保持保护');
        assert.deepEqual(await page.evaluate(async () => {
            await __qa.startCloudBackup();
            await __qa.scanDataHealth();
            return [RPStorageOperations.current()?.kind, __qa.backupTask.recovery, __qa.backupTask.locked];
        }), ['recovery', true, true], '等待恢复时拒绝其他任务，保留原有恢复提示');
        await page.evaluate(() => __qa.shellGoBack());
        assert.equal(await page.evaluate(() => document.getElementById('app').inert), true);
        const recoveryReload = page.waitForEvent('load');
        await page.getByRole('button', { name: '重新打开并恢复', exact: true }).click();
        await recoveryReload;
        console.log('Cloud failure rollback, verified complete restore, back protection and gzip/identity upload passed.');
    } finally { releaseDownload(); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
