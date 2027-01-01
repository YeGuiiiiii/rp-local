const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '..', 'web'));
const skin = process.argv[3] || 'journal';
const base = 'https://sta1n156.github.io/RP-Hub/';
const key = 'rp_hub_novel_library';
const marker = '__rp_rolling__:' + key;
const chapters = Array.from({ length: 48 }, (_, i) => ({
    title: '示例章节 ' + (i + 1), summary: '摘要 ' + i,
    content: ('模拟长篇正文。章节号 ' + (i + 1) + '。\n\n').repeat(210), extra: { keep: i }
}));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript' };

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 820 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.addInitScript(({ key, marker }) => {
            if (window === top) {
                localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER));
                window.novelFault = '';
                return;
            }
            if (!location.pathname.endsWith('/novel/index.html')) return;
            const get = IDBObjectStore.prototype.get;
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.get = function (name) {
                if (name === key && top.novelFault === 'read-once') {
                    top.novelFault = '';
                    throw new DOMException('Temporary read failure', 'InvalidStateError');
                }
                return get.apply(this, arguments);
            };
            IDBObjectStore.prototype.put = function (value, name) {
                if (name === key && top.novelFault === 'write') throw new DOMException('Quota refused library', 'QuotaExceededError');
                if (name === marker && top.novelFault === 'revision') throw new DOMException('Quota refused revision', 'QuotaExceededError');
                return put.apply(this, arguments);
            };
            const createObjectURL = URL.createObjectURL.bind(URL);
            URL.createObjectURL = blob => {
                if (blob.type === 'text/plain;charset=utf-8') window.exportedNovel = blob.text();
                return createObjectURL(blob);
            };
        }, { key, marker });
        const page = await context.newPage();
        const pageErrors = [], postRequests = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        await context.route('**/*', route => {
            const request = route.request(), url = new URL(request.url());
            if (request.method() === 'POST') postRequests.push(url.origin);
            if (!url.href.startsWith(base) || request.method() !== 'GET') return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
        });
        const frameCss = 'iframe[src*="novel/index.html"]';
        const openNovel = async () => {
            await page.evaluate(() => qa.navigateWorkspace('novel'));
            const frame = await (await page.waitForSelector(frameCss)).contentFrame();
            await frame.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__?._container?._vnode?.component?.setupState));
            await frame.evaluate(() => { window.nv = document.querySelector('#app').__vue_app__._container._vnode.component.setupState; });
            return frame;
        };
        const ready = frame => frame.waitForFunction(() => nv.storageLoadState === 'ready' && !nv.isSyncingRPHub);
        const leave = async () => {
            await page.evaluate(() => qa.navigateWorkspace('characters'));
            await page.locator(frameCss).waitFor({ state: 'detached' });
        };
        const inject = fault => page.evaluate(fault => { window.novelFault = fault; }, fault);
        const db = payload => page.evaluate(({ key, marker, payload }) => new Promise((resolve, reject) => {
            const open = indexedDB.open('RPHubDB');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
                const db = open.result;
                const tx = db.transaction('store', payload ? 'readwrite' : 'readonly');
                const store = tx.objectStore('store');
                const value = payload ? store.put(payload.library, key) : store.get(key);
                const revision = payload ? store.put(payload.revision, marker) : store.get(marker);
                tx.oncomplete = () => { db.close(); resolve(payload ? null : { library: value.result, revision: revision.result }); };
                tx.onabort = () => { db.close(); reject(tx.error); };
            };
        }), { key, marker, payload });

        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false; qa.closeAnnouncement(); qa.autoBackupConfig.enabled = false;
            qa.characters = [{ uuid: 'novel-test-role', name: '切换测试角色', first_mes: '正常开场', worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await RPHubStorage.saveCharacterLibrary(qa.characters);
        });

        let frame = await openNovel();
        await ready(frame);
        assert.equal((await db()).library, undefined, 'a genuine first run can open without writing an empty library');
        assert.equal(await frame.evaluate(async () => {
            nv.novel.title = '小说存档回放';
            nv.structuredCharacters.push({ id: 'person', name: '测试人物', desc: '已有设定' });
            return nv.saveData();
        }), true);
        const savedPeople = await db();
        assert.ok(savedPeople.revision);

        await inject('write');
        assert.equal(await frame.evaluate(async chapters => { nv.chapters = chapters; return nv.saveData(); }, chapters), false);
        await frame.locator('[data-novel-save-warning]').getByText(/小说保存失败/).waitFor();
        assert.deepEqual(await db(), savedPeople, 'rejected chapter write leaves the previous revision and people intact');
        await page.evaluate(() => { qa.shellGoBack(); qa.shellGoBack(); qa.navigateWorkspace('characters'); });
        assert.equal(await page.evaluate(() => qa.currentView), 'novel');
        assert.equal(await frame.evaluate(() => nv.chapters.length), 48);
        await frame.getByRole('button', { name: '导出当前小说', exact: true }).click();
        const draft = await frame.evaluate(() => exportedNovel);
        assert.ok(draft.includes(chapters[0].content.trim()) && draft.includes(chapters[47].content.trim()) && draft.includes('已有设定'));

        await inject('revision');
        assert.equal(await frame.evaluate(() => nv.saveData()), false);
        assert.deepEqual(await db(), savedPeople, 'failure after writing the chapter request aborts both the library and its backup revision');
        await inject('');
        await frame.getByRole('button', { name: '重试保存', exact: true }).click();
        await frame.locator('[data-novel-save-warning]').waitFor({ state: 'hidden' });
        const savedChapters = await db();
        assert.notEqual(savedChapters.revision, savedPeople.revision);
        assert.deepEqual(savedChapters.library.books[0].chapters.map(chapter => chapter.content), chapters.map(chapter => chapter.content));
        console.log('PASS novel: write refusal, intact revision, draft export, navigation guard and recovery');

        await leave();
        await page.evaluate(async () => {
            if (!await qa.selectCharacter(0)) throw new Error('Fixture role could not be opened');
            qa.navigateWorkspace('chat');
        });
        await page.waitForFunction(() => qa.currentView === 'chat' && qa.currentCharacter?.name === '切换测试角色');
        await inject('read-once');
        frame = await openNovel();
        await frame.getByText(/小说存档暂时无法读取/).waitFor();
        assert.equal(await frame.evaluate(() => nv.saveData()), false, 'saving cannot run while the library is unreadable');
        assert.deepEqual(await db(), savedChapters);
        await frame.getByRole('button', { name: '重试读取', exact: true }).click();
        await ready(frame);
        assert.deepEqual(await frame.evaluate(() => nv.chapters.map(chapter => chapter.content)), chapters.map(chapter => chapter.content));
        assert.equal(await frame.evaluate(() => nv.structuredCharacters[0].desc), '已有设定');
        assert.deepEqual(await db(), savedChapters, 'reading a real novel never performs an unsolicited save');

        await frame.evaluate(() => { nv.startChapterEdit(0); nv.chapters[0].tempContent = '未点保存的章节编辑'; });
        await page.evaluate(() => qa.navigateWorkspace('characters'));
        assert.equal(await page.evaluate(() => qa.currentView), 'novel');
        assert.equal(await frame.evaluate(() => nv.chapters[0].tempContent), '未点保存的章节编辑');
        await frame.evaluate(() => nv.cancelChapterEdit(0));
        await leave();
        const malformed = { library: { version: 1, books: [{ extension: { keep: '无法识别的旧记录' } }] }, revision: 'malformed-fixture' };
        await db(malformed);
        frame = await openNovel();
        await frame.getByRole('button', { name: '重试读取', exact: true }).click();
        await frame.getByText(/小说存档暂时无法读取/).waitFor();
        assert.deepEqual(await db(), malformed);
        console.log('PASS novel: returning from chat, read retry, chapter edit and malformed library protection');

        const newer = JSON.parse(JSON.stringify(savedChapters));
        newer.revision = 'restore-before-open';
        newer.library.extension = { alive: true };
        newer.library.books[0].localSettings.extra = 'local-settings-kept';
        await db(newer);
        await frame.getByRole('button', { name: '重试读取', exact: true }).click();
        await ready(frame);
        assert.equal(await frame.evaluate(async key => {
            const put = IDBObjectStore.prototype.put;
            let queued = false;
            IDBObjectStore.prototype.put = function (value, name) {
                if (!queued && name === key) {
                    queued = true;
                    nv.chapters[0].content = '第二次写入才是最新正文';
                    nv.saveData();
                }
                return put.apply(this, arguments);
            };
            try {
                nv.chapters[0].content = '先发出的存档';
                return await nv.saveData();
            } finally { IDBObjectStore.prototype.put = put; }
        }, key), true);
        const latest = await db();
        assert.equal(latest.library.books[0].chapters[0].content, '第二次写入才是最新正文');
        assert.deepEqual(latest.library.extension, newer.library.extension);
        assert.equal(latest.library.books[0].localSettings.extra, 'local-settings-kept');
        assert.deepEqual(latest.library.books[0].chapters[0].extra, { keep: 0 });

        const restored = JSON.parse(JSON.stringify(latest));
        restored.library.books[0].chapters[0].content = '恢复操作写入的正文';
        restored.revision = 'restore-during-edit';
        await db(restored);
        assert.equal(await frame.evaluate(async () => {
            nv.chapters[0].content = '滞后的本页正文';
            return nv.saveData();
        }), false);
        await frame.getByText(/书架已在别处更新/).waitFor();
        assert.equal(await frame.evaluate(() => nv.chapters[0].content), '滞后的本页正文');
        assert.deepEqual(await db(), restored);
        await frame.getByRole('button', { name: '重读已保存书架', exact: true }).click();
        // 点下去之后页面会整个重新载入，要等到新的那一页，不能在旧页上取值。
        await frame.evaluate(() => { window.beforeReload = true; });
        await frame.getByRole('button', { name: '放弃修改并重读', exact: true }).click();
        await frame.waitForFunction(() => Boolean(!window.beforeReload && window.RPNovelNavigation && document.querySelector('#app')?.__vue_app__?._container?._vnode?.component?.setupState?.currentBookId));
        assert.equal(await frame.evaluate(() => document.querySelector('#app').__vue_app__._container._vnode.component.setupState.chapters[0].content), '恢复操作写入的正文');
        assert.deepEqual(await db(), restored);
        assert.deepEqual(pageErrors, []);
        assert.deepEqual(postRequests, []);
        console.log('PASS novel: queued writes, unknown fields, restore conflict and discard confirmation');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
