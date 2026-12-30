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
        if (location.origin === 'https://moyun.rp-local.invalid') {
            localStorage.setItem('moyun_first_run_guide_seen', 'moyun-first-run-project-introduction-v1');
            localStorage.setItem('moyun_web_update_announcement_seen', 'web-2026-12-06-1206-all-updates');
        }
        if (!location.pathname.endsWith('/moyun-host/index.html')) return;
        window.openedLinks = [];
        window.RPLocalMoyunDevice = Object.freeze({
            exit(legacy) { window.exitResult = legacy ? 'legacy' : 'app'; return true; },
            openLink(url) { window.openedLinks.push(url); return true; },
            chooseFile(id, name, mime, size) {
                window.exportFixture = { id, name, mime, size, chunks: [] };
                if (!window.deferExport) setTimeout(() => window.RPLocalMoyunHost.exportOpened(id, 'open'), 0);
                return true;
            },
            writeFile(id, chunk) {
                if (window.exportFixture.id !== id || window.failExportWrite) return false;
                window.exportFixture.chunks.push(chunk);
                return true;
            },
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
    await page.waitForFunction(() => document.documentElement.dataset.writerReady === 'true');
    await writerApi(frame, () => {
        const app = document.querySelector('#app')?.__vue_app__;
        window.writer = (app?._instance || app?._container?._vnode?.component)?.setupState;
        return window.writer?.currentBookId;
    });
    return { page, frame };
}
async function dataAction(frame, label) {
    await frame.evaluate(() => { writer.showImportExport = true; });
    await frame.getByRole('dialog', { name: '数据操作' }).getByRole('button', { name: label, exact: true }).click();
}
const bytesOf = file => Buffer.concat(file.chunks.map(part => Buffer.from(part, 'base64')));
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
async function verifyFileFlows(browser) {
    const { context, problems } = await install(browser, 390);
    try {
        const app = await openQa(context);
        const broken = { id:'one-bad-book', novel:{title:'异常书稿'}, chapters:null, characters:[] };
        await app.evaluate(data => window.RPHubStorage.setStoredValue('novel_library', data), { ...oldLibrary, books:[broken,book] });
        const { page, frame } = await openWriter(context);
        await dataAction(frame, '导入旧书');
        assert.equal(await page.getByRole('button', { name:/异常书稿/ }).isDisabled(), true);
        assert.equal(await page.getByRole('button', { name:/旧版的长篇书稿/ }).isEnabled(), true);
        await page.evaluate(() => window.RPLocalMoyunHost.back());
        await page.getByRole('dialog', { name:'从旧版导入' }).waitFor({ state:'hidden' });
        assert.equal(await page.evaluate(() => window.exitResult), undefined);

        await frame.getByRole('button', { name:'打开全局设置' }).click();
        await frame.getByRole('tab', { name:'生图', exact:true }).click();
        const library = frame.getByRole('link', { name:'打开友链图书馆' });
        await library.click();
        await page.waitForFunction(() => window.openedLinks.length === 1);
        assert.deepEqual(await page.evaluate(() => window.openedLinks), ['https://lib.luoheyan.xyz/']);
        await library.evaluate(anchor => anchor.click());
        assert.equal(await page.evaluate(() => window.openedLinks.length), 1);
        await page.evaluate(() => window.RPLocalMoyunHost.back());
        await frame.getByRole('dialog', { name:/全局设置/ }).waitFor({ state:'hidden' });
        assert.equal(await page.evaluate(() => window.exitResult), undefined);

        const upload = async (format, name, payload) => frame.locator('input[type="file"][accept=".' + format + '"]').setInputFiles({
            name, mimeType:format === 'txt' ? 'text/plain' : 'application/json', buffer:Buffer.from(payload)
        });
        const chapterState = () => frame.evaluate(() => ({ title:writer.novel.title, world:writer.novel.worldView,
            synopsis:writer.novel.synopsis, chapters:writer.chapters.map(ch => [ch.title,ch.content,ch.summary]),
            characters:writer.structuredCharacters.map(ch => [ch.name,ch.desc]), count:writer.books.length }));
        const prior = await chapterState();
        await upload('txt','older.txt','旧书标题\r\n\r\n简介/世界观：\r\n港口。\r\n\r\n星台。\r\n\r\n===========================\r\n\r\n第 1 章 灯塔\r\n\r\n灯亮。\r\n\r\n---------------------------\r\n\r\n第 2 章 返航\r\n\r\n归。\r\n\r\n---------------------------\r\n');
        await writerApi(frame, () => writer.novel.title === '旧书标题' && !writer.transferState);
        const txt = await chapterState();
        assert.deepEqual(txt.chapters, [['灯塔','灯亮。',''],['返航','归。','']]);
        assert.equal(txt.world, '港口。\n\n星台。');
        assert.equal(txt.count, prior.count + 1);

        const beginTxtExport = () => frame.evaluate(() => { window.exportAttempt = writer.exportBookTxt(); });
        await page.evaluate(() => { window.deferExport = true; window.exportFixture = null; });
        await beginTxtExport();
        await page.waitForFunction(() => window.exportFixture !== null);
        assert.equal(await frame.getByText('TXT 已导出', {exact:true}).isVisible(), false);
        await page.evaluate(() => window.RPLocalMoyunHost.exportOpened(window.exportFixture.id,'cancel'));
        assert.equal(await frame.evaluate(() => window.exportAttempt), false);
        assert.equal(await page.evaluate(() => window.exportFixture.chunks.length), 0);
        await page.evaluate(() => { window.deferExport = false; window.failExportWrite = true; window.exportFixture = null; });
        await beginTxtExport();
        assert.equal(await frame.evaluate(() => window.exportAttempt), false);
        await frame.getByText(/文件未完整写入/).waitFor();
        await page.evaluate(() => { window.failExportWrite = false; window.exportFixture = null; });
        await beginTxtExport();
        assert.equal(await frame.evaluate(() => window.exportAttempt), true);
        const writtenTxt = bytesOf(await page.evaluate(() => window.exportFixture));
        await upload('txt','same-txt.txt',writtenTxt);
        await writerApi(frame, () => writer.books.filter(book => book.novel.title === '旧书标题').length === 2 && !writer.transferState);
        assert.deepEqual((await chapterState()).chapters, txt.chapters);
        assert.equal((await chapterState()).world, txt.world);

        await upload('json','damaged.json','{"books": [null, {}]}');
        await frame.getByText('JSON 导入失败', {exact:true}).waitFor();
        assert.equal((await chapterState()).count, txt.count + 1);
        const json = { novel:{title:'JSON 校验书', worldView:'两岸\n\n山谷', synopsis:'试写'},
            chapters:[{id:'qa-one',title:'微光',content:'还亮着。\n\n尾声。',summary:'灯还在',versions:[{title:'初稿',content:'灯不亮'}]}],
            characters:[{id:'qa-person',name:'陈灯',desc:'看守灯塔'}] };
        await upload('json','writing.json',JSON.stringify(json));
        await writerApi(frame, () => writer.transferState?.kind === 'book');
        await frame.evaluate(() => writer.executeTransfer());
        const original = await chapterState();
        assert.deepEqual(original.characters,[['陈灯','看守灯塔']]);
        assert.deepEqual(original.chapters,[['微光','还亮着。\n\n尾声。','灯还在']]);

        async function chooseJson(label) {
            await page.evaluate(() => { window.exportFixture = null; });
            await dataAction(frame, '导出 JSON');
            await frame.getByRole('button',{name:label,exact:true}).click();
            await page.waitForFunction(() => window.exportFixture?.done === true);
            const out = await page.evaluate(() => window.exportFixture);
            assert.equal(bytesOf(out).length,out.size);
            return JSON.parse(bytesOf(out).toString('utf8'));
        }
        const backup = await chooseJson('全量备份（推荐）');
        assert.equal(backup._type,'moyun_full_book_backup');
        assert.equal(backup.chapters[0].versions[0].content,'灯不亮');
        assert.equal(backup.characters[0].name,'陈灯');
        const clean = await chooseJson('干净分享稿');
        assert.deepEqual(clean.novel,{title:json.novel.title,worldView:json.novel.worldView});
        assert.equal(clean.characters,undefined);
        assert.equal(clean.chapters[0].versions,undefined);
        const textOnly = await chooseJson('仅正文');
        assert.deepEqual(textOnly.novel,{title:json.novel.title});
        await upload('json','restored-full.json',JSON.stringify(backup));
        await writerApi(frame, () => writer.transferState?.kind === 'book');
        await frame.evaluate(() => writer.executeTransfer());
        assert.deepEqual(await chapterState(),{...original,count:original.count+1});
        assert.deepEqual(await frame.evaluate(() => writer.chapters[0].versions.map(v => v.content)),['灯不亮']);
        await page.close();
        const reopened = await openWriter(context);
        assert.equal(await reopened.frame.evaluate(() => writer.novel.title),'JSON 校验书');
        assert.equal(await reopened.frame.evaluate(() => writer.chapters[0].summary),'灯还在');
        assert.deepEqual(problems,[]);
        console.log('PASS trusted external link, layer back, independent legacy validation, old and current TXT, export cancellation and failure, three JSON modes, full backup reimport and reopen');
    } finally { await context.close(); }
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
        const bounds = await page.locator('#writer').boundingBox();
        assert.deepEqual(bounds, { x:0, y:0, width:390, height:840 });
        assert.equal(await page.locator('#startup').isVisible(), false);
        await frame.getByRole('button', { name: '打开侧栏' }).click();
        await frame.getByRole('button', { name: '打开导入导出' }).click();
        const ops = frame.getByRole('dialog', { name: '数据操作' });
        await ops.getByRole('button', { name:'导入旧书', exact:true }).click();
        await page.getByRole('button', { name: /旧版的长篇书稿.*84 章.*2 位角色/ }).click();
        await page.getByText('已导入新书，原稿仍在旧版。', { exact: true }).waitFor({ timeout: 20000 });
        checkBook(await frame.evaluate(importedState));
        assert.deepEqual(await app.evaluate(() => window.RPHubStorage.getStoredValue('novel_library')), oldLibrary);
        await dataAction(frame, '导入旧书');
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
        await dataAction(frame, '返回 RP-local');
        await page.getByText('保存失败，已留在写作页。请重试或先导出书稿。', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.exitResult), undefined);
        assert.deepEqual(await inventory(app), first);
        assert.equal(await frame.evaluate(() => writer.chapters[83].content), textUpdate);
        await page.evaluate(() => { window.blockNewChapters = false; });
        await dataAction(frame, '返回 RP-local');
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
        assert.equal(bytesOf(exported).length, exported.size);
        assert.ok(bytesOf(exported).toString('utf8').includes(textUpdate));
        await dataAction(reopened.frame, '旧版小说');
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
        assert.deepEqual(await restored.page.locator('#writer').boundingBox(), { x:0, y:0, width:320, height:840 });
        assert.deepEqual(restoredProblems, []);
        assert.deepEqual(problems, []);
        await restoredContext.close();
        console.log('PASS fullscreen viewport, default writer, legacy fallback, 84-chapter migration, deduplication, incremental close save and rolling backup restore');
        await verifyFileFlows(browser);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
