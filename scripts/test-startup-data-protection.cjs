const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const origin = 'https://sta1n156.github.io/RP-Hub/';
const uuid = 'protection-fixture';
const revision = 'a'.repeat(32);
const cardKey = 'rp_hub_characters';
const chatKey = 'rp_hub_chat_' + uuid;
const memoryKey = 'rp_hub_classic_memories_' + uuid;
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jg8EAAAAASUVORK5CYII=';
const card = { uuid, name: '保护导出角色卡', storageFolder: uuid, worldInfo: [{ comment: '测试', content: '世界书' }],
    extraField: { nested: ['保留扩展字段', 1] }, avatar: { rphubCardImage: 1 } };
const directory = { rphubCardLibrary: 1, cards: [{ uuid, name: card.name, storageFolder: uuid, rphubCardStub: 1, rphubCardRevision: revision }] };
const first = { role: 'user', content: '保留第一块' + '📚'.repeat(40000) };
const second = { role: 'assistant', content: '保留第二块' };
const third = { role: 'assistant', content: '保留第三块' };
const memory = [{ id: 'm1', summary: '保留第一条记忆' }, { id: 'm2', summary: '保留第二条记忆' }];
const settings = { apiKey: 'fake-test-key', apiProviderKeys: { custom: 'fake-test-key' }, newField: { marker: '只删已知密钥字段' } };

function mirrorFiles(chat, includeCover = true) {
    const entries = {
        [chatKey]: chat,
        [memoryKey]: { rphubMemory: 1, revision, parts: 2, length: 2, sizes: [1, 1] },
        ['__rp_mem__:' + revision + ':0']: [memory[0]],
        ['__rp_mem__:' + revision + ':1']: [memory[1]],
        rp_hub_settings: settings,
        '__ls__:rphub-test-protection-preference': '副本偏好',
    };
    const files = {}, index = {};
    for (const [key, value] of Object.entries(entries)) {
        const file = '个人数据/' + Object.keys(index).length + '.json';
        files[file] = JSON.stringify({ key, value }); index[key] = file;
    }
    files['个人数据/文件索引.json'] = JSON.stringify(index);
    files['个人数据/角色卡索引.json'] = JSON.stringify([{ uuid, storageFolder: uuid, name: card.name }]);
    files['角色卡数据/' + uuid + '/角色卡.json'] = JSON.stringify(card);
    if (includeCover) files['角色卡数据/' + uuid + '/封面数据.json'] = JSON.stringify(image);
    return files;
}

async function seed(page, databases) {
    await page.goto(origin + 'protection-seed');
    await page.evaluate(async databases => {
        for (const { name, store, entries } of databases) {
            const db = await new Promise((resolve, reject) => {
                const req = indexedDB.open(name);
                req.onupgradeneeded = () => req.result.createObjectStore(store);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            await new Promise((resolve, reject) => {
                const tx = db.transaction(store, 'readwrite');
                for (const [key, value] of Object.entries(entries)) tx.objectStore(store).put(value, key);
                tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
            });
            db.close();
        }
    }, databases);
}

async function pageFor(browser, { rescue = false, files = null, native = false, slow = false } = {}) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 320, height: 480 } });
    await ctx.addInitScript(({ rescue, files, native }) => {
        if (location.pathname.endsWith('protection-seed')) return;
        if (!rescue) { localStorage.setItem('rp-local-release-shown', '99999999'); return; }
        window.capture = { chunks: [], aborts: 0, originalWrites: [], files };
        for (const operation of ['put', 'add', 'delete', 'clear']) {
            const method = IDBObjectStore.prototype[operation];
            IDBObjectStore.prototype[operation] = function (...args) {
                capture.originalWrites.push(operation);
                return method.apply(this, args);
            };
        }
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (name, ...args) {
            if (window.holdMain && name === 'RPHubDB') return new EventTarget();
            return open.call(this, name, ...args);
        };
        if (files) window.RPLocalFiles = {
            readText: file => JSON.stringify({ ok: true, value: files[file] ?? null }),
            writeText: () => { capture.originalWrites.push('write mirror'); throw new Error('Unexpected mirror write'); },
        };
        if (native) window.AndroidBridge = {
            isNativeApp: () => true, copyText: text => { capture.clipboard = text; return true; },
            createBackupFileToDownloads(name) { capture.name = name; capture.chunks = []; return 'OK:session'; },
            writeBackupChunk(id, base64) {
                if (id !== 'session' || capture.failWrite) return 'ERR:simulated disk full';
                capture.chunks.push(base64);
                return 'OK';
            },
            finishBackupWrite: () => 'OK:Download/RP-Hub/' + capture.name,
            abortBackupWrite: () => { capture.aborts++; capture.chunks = []; },
        };
        else window.showSaveFilePicker = async ({ suggestedName }) => ({
            name: suggestedName,
            createWritable: async () => ({ write: text => capture.chunks.push(text), close() {},
                abort: () => { capture.aborts++; capture.chunks = []; } }),
        });
    }, { rescue, files, native });
    await ctx.route('**/*', route => {
        const url = route.request().url().split('?')[0];
        if (!url.startsWith(origin)) return route.abort();
        const rel = url.slice(origin.length);
        if (rel === 'protection-seed') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        if (rescue && rel === 'assets/js/app.js') {
            return route.fulfill({ contentType: 'text/javascript', body: slow
                ? 'window.__rpBootStage = "打开主数据库"; const now = Date.now; Date.now = () => now() + 26000;'
                : 'window.__rpDataError = true; window.__rpBootStage = "打开主数据库";' });
        }
        const file = path.resolve(web, rel || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
        return route.fulfill({ path: file });
    });
    return ctx.newPage();
}

const protect = page => page.getByRole('button', { name: '数据保护导出', exact: true });
const result = page => page.locator('.rphub-splash-status > [role="status"]');
const lookup = (pack, key) => pack.entries.find(row => row.key === key)?.value;
const beginCapture = page => page.evaluate(async () => {
    // Initial appearance preferences may have been mirrored before the export button was pressed.
    try { await window.RPLocalStore?.flush(); } catch (_) {}
    capture.originalWrites.length = 0;
});

async function mainExport(browser, damaged, matchingCopy = false) {
    const chat = { rphubChat: 1, revision, parts: 3, length: 3, sizes: [1, 1, 1] };
    const files = mirrorFiles(matchingCopy ? chat : [{ role: 'user', content: '旧的聊天副本' }]);
    if (matchingCopy) {
        const index = JSON.parse(files['个人数据/文件索引.json']);
        const key = '__rp_chat__:' + revision + ':1';
        index[key] = '个人数据/聊天分块.json';
        files[index[key]] = JSON.stringify({ key, value: [second] });
        files['个人数据/文件索引.json'] = JSON.stringify(index);
    }
    const page = await pageFor(browser, { rescue: true, files });
    try {
        const records = { [cardKey]: directory, ['__rp_card__:' + revision + ':' + uuid]: card,
            [chatKey]: chat, ['__rp_chat__:' + revision + ':0']: [first], ['__rp_chat__:' + revision + ':2']: [third],
            rp_hub_settings: settings };
        if (!damaged && !matchingCopy) records['__rp_chat__:' + revision + ':1'] = [second];
        await seed(page, [
            { name: 'RPHubDB', store: 'store', entries: records },
            { name: 'SillyTavernDB', store: 'store', entries: { silly_tavern_fixture: { old: true } } },
            { name: 'sf_moments_db', store: 'moments', entries: { list: [{ id: 'scene', title: '手记回读' }] } },
        ]);
        await page.goto(origin);
        await beginCapture(page);
        await protect(page).click();
        await result(page).getByText(/已保存到/).waitFor();
        const outcome = await page.evaluate(async () => ({ content: capture.chunks.join(''), writes: capture.originalWrites,
            files: capture.files, mounted: !!document.querySelector('#app').__vue_app__ }));
        assert.equal(outcome.mounted, false);
        assert.deepEqual(outcome.writes, []);
        assert.deepEqual(outcome.files, files);
        const pack = JSON.parse(outcome.content);
        assert.equal(pack.type, 'rp-hub-data-protection-backup');
        assert.deepEqual(lookup(pack, cardKey), [{ ...card, avatar: image }]);
        assert.deepEqual(lookup(pack, memoryKey), memory);
        assert.deepEqual(lookup(pack, 'rp_hub_fixture'), { old: true });
        assert.equal(lookup(pack, '__ls__:rphub-test-protection-preference'), '副本偏好');
        assert.equal(pack.databases.sf_moments_db.moments[0].v.title, '手记回读');
        assert.ok(!outcome.content.includes('fake-test-key'));
        assert.deepEqual(lookup(pack, 'rp_hub_settings').newField, settings.newField);
        if (damaged) {
            assert.equal(lookup(pack, chatKey), undefined);
            assert.deepEqual(pack.recoveryFragments.map(({ part, value }) => [part, value[0]]), [[1, first], [3, third]]);
            assert.ok(pack.recoveryReport.issues.some(item => item.key === chatKey && item.part === 2));
        } else {
            assert.deepEqual(lookup(pack, chatKey), [first, second, third]);
            assert.equal(pack.recoveryReport.issueCount, 0);
        }
        return outcome.content;
    } finally { await page.context().close(); }
}

async function hungMain(browser) {
    const files = mirrorFiles([first], false);
    const page = await pageFor(browser, { rescue: true, files, native: true, slow: true });
    try {
        await page.goto(origin);
        await beginCapture(page);
        await page.evaluate(() => { window.holdMain = true; });
        const group = page.getByRole('button', { name: '加群反馈 132292045' });
        await group.click();
        assert.equal(await page.evaluate(() => capture.clipboard), '132292045');
        await page.getByRole('button', { name: '复制启动诊断' }).click();
        assert.equal(JSON.parse(await page.evaluate(() => capture.clipboard)).startup.stage, '打开主数据库');
        await protect(page).click();
        await page.getByRole('button', { name: '取消导出' }).click();
        await result(page).getByText('已取消导出').waitFor();
        assert.equal(await page.evaluate(() => capture.aborts), 1);
        await page.evaluate(() => { capture.failWrite = true; });
        await protect(page).click();
        await result(page).getByText(/下载目录写入失败/).waitFor();
        assert.equal(await page.evaluate(() => capture.aborts), 2);
        await page.evaluate(() => { capture.failWrite = false; });
        await protect(page).click();
        await result(page).getByText(/已保存到 Download\/RP-Hub/).waitFor();
        const capture = await page.evaluate(() => ({ chunks: capture.chunks, files: capture.files, writes: capture.originalWrites }));
        const pack = JSON.parse(Buffer.concat(capture.chunks.map(chunk => Buffer.from(chunk, 'base64'))).toString('utf8'));
        assert.deepEqual(lookup(pack, chatKey), [first]);
        assert.deepEqual(lookup(pack, memoryKey), memory);
        assert.equal(lookup(pack, cardKey)[0].avatar, '');
        assert.ok(pack.recoveryReport.issues.some(item => item.reason === 'database'));
        assert.ok(pack.recoveryReport.issues.some(item => item.reason === 'missing-cover'));
        assert.deepEqual(capture.writes, []);
        assert.deepEqual(capture.files, files);
        assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)), []);
    } finally { await page.context().close(); }
}

async function restore(browser, content, { guard = false, renamed = false, damaged = false } = {}) {
    const page = await pageFor(browser);
    try {
        await page.goto(origin);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async guard => {
            window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            if (guard) await RPHubStorage.saveCharacterLibrary([{ uuid: 'other-card', name: '本机独有角色' }]);
            qa.navigateWorkspace('backup');
        }, guard);
        await page.locator('.backup-page:visible input[type=file]').first().setInputFiles({
            name: renamed ? 'renamed.json' : 'RP本地版-数据保护-回放.json', mimeType: 'application/json', buffer: Buffer.from(content),
        });
        const dialog = page.locator('.stream-import-dialog');
        if (renamed) {
            await dialog.getByRole('button', { name: '确认恢复', exact: true }).click();
            await dialog.getByRole('alert').getByText(/数据保护文件请使用/).waitFor();
            const existing = await page.evaluate(() => RPHubStorage.readCharacterDirectory());
            assert.equal(existing.length, 0);
            return;
        }
        await dialog.getByRole('button', { name: '自定义恢复', exact: true }).click();
        await dialog.getByText(/请核对保护文件里的可恢复条目/).waitFor();
        await dialog.locator('summary').click();
        await dialog.getByRole('button', { name: '全选', exact: true }).click();
        await dialog.getByRole('button', { name: '确认恢复所选', exact: true }).click();
        if (guard) {
            await dialog.getByRole('alert').getByText(/本机还有未包含在保护文件中的角色卡/).waitFor();
            const existing = await page.evaluate(() => RPHubStorage.readCharacterDirectory());
            assert.deepEqual(existing.map(row => row.uuid), ['other-card']);
            return;
        }
        await page.waitForFunction(() => !window.qa && window.__rpDataReady);
        const restored = await page.evaluate(async uuid => {
            const storage = RPHubStorage;
            const dir = await storage.readCharacterDirectory();
            return { card: await storage.readCharacter(dir.find(item => item.uuid === uuid)),
                chat: await storage.getScopedStoredValue('chat', uuid), memory: (await storage.readMemoryState(uuid)).list,
                preference: localStorage.getItem('rphub-test-protection-preference') };
        }, uuid);
        assert.deepEqual(restored.card.extraField, card.extraField);
        assert.equal(restored.card.avatar, image);
        if (damaged) assert.ok(restored.chat == null || !restored.chat.length);
        else assert.deepEqual(restored.chat.map(row => row.content), [first.content, second.content, third.content]);
        assert.deepEqual(restored.memory.map(row => row.summary), memory.map(row => row.summary));
        assert.equal(restored.preference, '副本偏好');
    } finally { await page.context().close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge' });
    try {
        const good = await mainExport(browser, false);
        await mainExport(browser, false, true);
        const damaged = await mainExport(browser, true);
        console.log('PASS primary, legacy, local mirror, missing segment, preference, UTF-8 streaming and redaction');
        await hungMain(browser);
        console.log('PASS stalled startup, copy support group and diagnostic, cancellation, disk failure and native bridge retry');
        await restore(browser, good);
        await restore(browser, damaged, { damaged: true });
        await restore(browser, damaged, { guard: true });
        await restore(browser, damaged, { renamed: true });
        console.log('PASS custom restore, protected fragments, preserving existing cards and quick restore rejection');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
