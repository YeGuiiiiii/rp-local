const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const mockRolling = require('./mock-rolling-backup.cjs');
const { convertLegacyBook, legacyBooks } = require('../web/moyun-host/store.js');

const appBase = 'https://sta1n156.github.io/RP-Hub/';
const hostUrl = appBase + 'moyun-host/index.html';
const writerBase = 'https://moyun.rp-local.invalid/';
const revisionPrefix = '__rp_rolling__:';
const scope = 'rp_hub_moyun_';
const book = {
    id: 'test-legacy', title: '旧版的长篇书稿', localSettings: { apiKey: 'legacy-credential-fixture' },
    novel: { title: '旧版的长篇书稿', worldView: '海港与山城', negativePrompt: '保留角色动机', extension: { safe: true } },
    chapters: Array.from({ length: 84 }, (_, i) => ({ title: '第 ' + (i + 1) + ' 章',
        content: '第 ' + (i + 1) + ' 章正文 📖\n\n' + '月色落在海岸的灯塔上。'.repeat(270), summary: '第 ' + (i + 1) + ' 章的摘要',
        comments: [{ id: 'c' + i, content: '测试评论' }] })),
    characters: [{ id: 12, name: '白露', desc: '守灯人\n会说海港方言' }, { id: 13, name: '叶舟', desc: '观察员' }]
};
const oldLibrary = { version: 1, books: [book, { id: 'untouched', title: '另一本书', novel: { title: '另一本书' }, characters: [], chapters: [] }],
    currentBookId: book.id, globalSettings: { providers: [{ id: 'old', apiKey: 'legacy-credential-fixture' }] } };
const expected = convertLegacyBook(legacyBooks(oldLibrary)[0]);
const textUpdate = '在新版编辑后的正文 😀\n\n**文字完整**';
const writerApi = (frame, check) => frame.waitForFunction(check);
const openQa = async context => {
    const page = await context.newPage();
    await page.goto(appBase);
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(() => {
        window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        qa.showUserSetupModal = false;
        qa.showAnnouncement = false;
        qa.backupUi.config.enabled = false;
    });
    return page;
};
async function install(browser, width) {
    const context = await browser.newContext({ isMobile: true, hasTouch: true, serviceWorkers: 'block', viewport: { width, height: 840 } });
    await context.addInitScript(mockRolling);
    await context.addInitScript(() => {
        if (!location.pathname.endsWith('/moyun-host/index.html')) return;
        window.RPLocalMoyunDevice = Object.freeze({
            exit(legacy) { window.exitResult = legacy ? 'legacy' : 'app'; return true; },
            chooseFile(id, name, mime) {
                window.exportFixture = { id, name, mime, chunks: [] };
                setTimeout(() => window.RPLocalMoyunHost.exportOpened(id, 'open'), 0);
                return true;
            },
            writeFile(id, chunk) { if (window.exportFixture.id !== id) return false; window.exportFixture.chunks.push(chunk); return true; },
            completeFile(id, finish) { window.exportFixture.done = finish && window.exportFixture.id === id; return window.exportFixture.done; }
        });
    });
    const root = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
    const problems = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(appBase) && !url.href.startsWith(writerBase)) return route.abort();
        const rel = url.href.startsWith(writerBase) ? 'moyun' + url.pathname : url.pathname.slice('/RP-Hub/'.length) || 'index.html';
        const file = path.resolve(root, rel);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            problems.push(rel); return route.abort();
        }
        return route.fulfill({ path: file });
    });
    return { context, problems };
}
async function openWriter(context) {
    const page = await context.newPage();
    await page.goto(hostUrl);
    const frame = await (await page.waitForSelector('#writer')).contentFrame();
    await page.waitForFunction(() => !document.querySelector('#import').disabled);
    await writerApi(frame, () => {
        const app = document.querySelector('#app')?.__vue_app__;
        window.writer = (app?._instance || app?._container?._vnode?.component)?.setupState;
        return window.writer?.currentBookId;
    });
    return { page, frame };
}
const importedState = () => ({
    title: writer.novel.title, world: writer.novel.worldView, negativePrompt: writer.novel.negativePrompt,
    characters: writer.structuredCharacters.map(({ name, desc }) => ({ name, desc })),
    chapters: writer.chapters.map(({ title, content, summary }) => ({ title, content, summary })),
    copies: writer.books.filter(row => row.novel?.rpLocalLegacySource === 'test-legacy').length
});
function checkBook(result, chapters = expected.chapters) {
    assert.equal(result.title, book.title);
    assert.equal(result.world, book.novel.worldView);
    assert.equal(result.negativePrompt, book.novel.negativePrompt);
    assert.deepEqual(result.characters, expected.characters);
    assert.deepEqual(result.chapters, chapters.map(({ title, content, summary }) => ({ title, content, summary })));
    assert.equal(result.copies, 1);
}
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const { context, problems } = await install(browser, 390);
        const app = await openQa(context);
        await app.evaluate(async data => {
            await window.RPHubStorage.setStoredValue('novel_library', data);
            window.RPLocalMoyun = { open() { window.launchedMoyun = true; return true; } };
            qa.navigateWorkspace('settings');
        }, oldLibrary);
        await app.evaluate(() => qa.navigateWorkspace('novel'));
        assert.equal(await app.evaluate(() => window.launchedMoyun), true);
        assert.equal(await app.locator('iframe[src*="novel/index.html"]').count(), 0);
        const opened = await openWriter(context);
        const { page, frame } = opened;
        assert.deepEqual(await frame.evaluate(() => {
            let isolated = false;
            try { void window.parent.document; } catch (error) { isolated = error.name === 'SecurityError'; }
            return { isolated, bridge: typeof window.AndroidBridge };
        }), { isolated: true, bridge: 'undefined' });
        assert.equal(await frame.evaluate(() => window.RPLocalMoyunLink != null), true);
        const legacyButton = page.getByRole('button', { name: '导入旧书' });
        await legacyButton.click();
        await page.getByRole('button', { name: /旧版的长篇书稿.*84 章.*2 位角色/ }).click();
        await page.getByText('已导入新书，原稿仍在旧版。', { exact: true }).waitFor({ timeout: 20000 });
        checkBook(await frame.evaluate(importedState));
        assert.deepEqual(await app.evaluate(() => window.RPHubStorage.getStoredValue('novel_library')), oldLibrary);
        await legacyButton.click();
        await page.getByRole('button', { name: /旧版的长篇书稿/ }).click();
        await page.getByText('这本书已导入墨韵，原稿仍在旧版。', { exact: true }).waitFor();
        assert.equal((await frame.evaluate(importedState)).copies, 1);
        const inventory = async appPage => await appPage.evaluate(async prefix => {
            const rows = [...(await window.RPHubStorage.rollingInventory()).values()].filter(row => row.key.startsWith(prefix));
            return Object.fromEntries(rows.map(row => [row.key, row.revision]));
        }, scope);
        const first = await inventory(app);
        const chapterKeys = Object.keys(first).filter(key => key.startsWith(scope + 'library_v20_chapter:'));
        assert.equal(chapterKeys.length, 84);
        assert.ok(Object.values(first).every(Boolean));
        await page.evaluate(() => {
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (value, key) {
                if (window.blockNewChapters && typeof key === 'string' && key.startsWith('rp_hub_moyun_library_v20_chapter:')) {
                    throw new DOMException('模拟存储不足', 'QuotaExceededError');
                }
                return put.call(this, value, key);
            };
            window.blockNewChapters = true;
        });
        await frame.evaluate(value => {
            writer.chapters[83].content = value;
            writer.saveData();
        }, textUpdate);
        await page.getByRole('button', { name: '返回 RP-local' }).click();
        await page.getByText('保存失败，已留在写作页。请重试或先导出书稿。', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.exitResult), undefined);
        assert.deepEqual(await inventory(app), first);
        assert.equal(await frame.evaluate(() => writer.chapters[83].content), textUpdate);
        await page.evaluate(() => { window.blockNewChapters = false; });
        await page.getByRole('button', { name: '返回 RP-local' }).click();
        await page.waitForFunction(() => window.exitResult === 'app');
        const after = await inventory(app);
        assert.equal(chapterKeys.filter(key => after[key] !== first[key]).length, 1);
        await page.close();
        const reopened = await openWriter(context);
        const changed = expected.chapters.map((row, i) => i === 83 ? { ...row, content: textUpdate } : row);
        checkBook(await reopened.frame.evaluate(importedState), changed);
        await reopened.frame.evaluate(() => writer.exportBookTxt());
        await reopened.page.waitForFunction(() => window.exportFixture?.done === true);
        const exported = await reopened.page.evaluate(() => window.exportFixture);
        assert.match(exported.name, /\.txt$/);
        assert.ok(Buffer.concat(exported.chunks.map(part => Buffer.from(part, 'base64'))).toString('utf8').includes(textUpdate));
        await reopened.page.getByRole('button', { name: '旧版小说', exact: true }).click();
        await reopened.page.waitForFunction(() => window.exitResult === 'legacy');
        await app.evaluate(() => window.rphubOpenLegacyNovel());
        const legacyFrame = await (await app.waitForSelector('iframe[src*="novel/index.html"]')).contentFrame();
        await legacyFrame.waitForFunction(() => !!window.RPNovelNavigation);
        assert.equal(await app.evaluate(() => qa.currentView), 'novel');
        await reopened.page.close();

        await app.evaluate(() => qa.navigateWorkspace('backup'));
        const toggle = app.getByRole('switch', { name: '增量自动备份' });
        await toggle.evaluate(element => element.click());
        await app.waitForFunction(() => qa.backupUi.rolling.state.enabled);
        await app.evaluate(() => rollingMock.advance(16 * 60000));
        await app.waitForFunction(() => qa.backupUi.rolling.state.lastAt > 0, null, { timeout: 30000 });
        const saved = await app.evaluate(() => ({ rows: rollingMock.snapshot().records, files: [...rollingMock.files] }));
        assert.ok(saved.rows.some(([key]) => key === scope + 'library_v20_manifest'));
        assert.equal(saved.rows.filter(([key]) => key.startsWith(scope + 'library_v20_chapter:')).length, 84);
        assert.equal(saved.files.some(([, data]) => data.includes('legacy-credential-fixture')), false);
        await context.close();

        const { context: restoredContext, problems: restoredProblems } = await install(browser, 320);
        const restoredApp = await openQa(restoredContext);
        await restoredApp.evaluate(files => { rollingMock.load(files); qa.navigateWorkspace('backup'); }, saved.files);
        await restoredApp.getByRole('button', { name: '从自动备份目录恢复' }).click();
        await restoredApp.getByRole('heading', { name: '选择要导入的内容' }).waitFor();
        await restoredApp.getByRole('button', { name: '确认恢复所选' }).click();
        await restoredApp.waitForFunction(async scope => (await window.RPHubStorage.rollingInventory()).has(scope + 'library_v20_manifest'), scope, { timeout: 30000 });
        const restored = await openWriter(restoredContext);
        checkBook(await restored.frame.evaluate(importedState), changed);
        assert.equal(await restored.page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
        assert.deepEqual(restoredProblems, []);
        assert.deepEqual(problems, []);
        await restoredContext.close();
        console.log('PASS default writer/legacy fallback, 84-chapter migration, deduplication, incremental close save, exported TXT, rolling backup and fresh-profile restore');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
