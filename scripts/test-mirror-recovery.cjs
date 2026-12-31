// 手机文件夹写不进去时照常使用并说明原因；恢复后只补写缺的，不必重启。
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');

const recordWrites = () => {
    if (!window.RPLocalFiles) return;
    const files = window.RPLocalFiles, names = new Map(), full = () => JSON.stringify({ ok: false, error: 'write failed: ENOSPC (No space left on device)' });
    window.folderFull = localStorage.getItem('__qa_folder_full') === '1';
    window.written = [];
    for (const method of ['writeText', 'writeTextIfChanged', 'beginTextWrite', 'appendTextWrite', 'finishTextWrite']) {
        const original = files[method];
        files[method] = (first, text) => {
            if (window.folderFull) return full();
            const result = original.call(files, first, text);
            if (method === 'beginTextWrite') names.set(JSON.parse(result).value, written.push({ name: first, size: 0 }) - 1);
            else if (method === 'appendTextWrite') written[names.get(first)].size += text.length;
            else if (method === 'writeText') written.push({ name: first, size: text.length });
            return result;
        };
    }
};
const size = page => page.evaluate(() => written.reduce((sum, item) => sum + item.size, 0));

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await newContext(browser, { persistFiles: true, init: [recordWrites] });
    try {
        let page = await openApp(context);
        await page.evaluate(async () => {
            const card = id => ({ uuid: id, name: id, first_mes: '开场', regexScripts: [], uiTemplates: [],
                worldInfo: Array.from({ length: 300 }, (_, i) => ({ id: 'w' + i, comment: '条目' + i, keys: ['词' + i], content: '设定'.repeat(200), enabled: true })) });
            qa.characters = [card('main'), card('other')];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            qa.chatHistory = Array.from({ length: 300 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', isSelf: i % 2 === 0, content: '正文'.repeat(300) + i }));
            await wait(1600);
            await RPLocalStore.flush();
        });
        const say = async id => {
            await page.evaluate(async id => {
                written.length = 0;
                qa.recentGenerationTimes?.push?.({ id, duration: 1000 });
                qa.chatHistory.push({ id, role: 'assistant', content: id });
                await wait(1700);
            }, id);
            return size(page);
        };
        const usual = await say('usual');
        assert.ok(usual < 120000, 'a new message must not rewrite the whole card: ' + usual);
        await page.evaluate(() => { folderFull = true; });
        await say('while-full');
        await page.waitForFunction(() => qa.backupUi.mirrorText.includes('没有写成') && qa.backupUi.mirrorText.includes('没有丢'));
        assert.equal((await page.evaluate(() => RPHubStorage.getScopedStoredValue('chat', 'main'))).at(-1).content, 'while-full', 'the database still saved it');
        await page.evaluate(async () => { await qa.selectCharacter(1); });
        assert.equal(await page.evaluate(() => qa.currentCharacter.uuid), 'other', 'a full folder must not block switching cards');
        await page.evaluate(async () => { await qa.selectCharacter(0); folderFull = false; });
        const repaired = await say('repaired');
        assert.ok(repaired > usual, 'the missing copy is written in full once');
        await page.evaluate(() => { qa.settings.fontSize = 17; });
        await say('settling');
        assert.ok(await say('usual-again') < usual * 1.6 + 2000, 'later saves are incremental again without a restart');
        const copy = await page.evaluate(async () => {
            const index = RPLocalStore.read('个人数据/文件索引.json'), header = RPLocalStore.read(index.rp_hub_chat_main).value;
            let rows = [];
            for (let i = 0; i < header.parts; i++) rows = rows.concat(RPLocalStore.read(index['__rp_chat__:' + header.revision + ':' + i]).value);
            return { rows: rows.length, last: rows.at(-1).content, expected: qa.chatHistory.length };
        });
        assert.deepEqual(copy, { rows: copy.expected, last: 'usual-again', expected: copy.expected });

        await page.evaluate(() => {
            localStorage.setItem('__qa_folder_full', '1');
            const files = JSON.parse(localStorage.getItem('__qa_native_files'));
            files['个人数据/同步版本.json'] = { text: '"stale"' };
            localStorage.setItem('__qa_native_files', JSON.stringify(files));
        });
        await page.close();
        page = await openApp(context);
        await page.waitForFunction(() => qa.backupUi.mirrorText.includes('手机空间已满'));
        assert.equal(await page.evaluate(() => qa.characters.length), 2, 'a healthy database opens even if its folder copy cannot be written');
        await page.evaluate(() => localStorage.removeItem('__qa_folder_full'));
        await page.close();
        page = await openApp(context);
        assert.equal(await page.evaluate(() => qa.backupUi.mirrorText), '', 'the next start finishes the copy');
        assert.deepEqual(page.errors, []);
        console.log('PASS folder failures keep the app usable, are explained, repaired once and never block startup');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
