// 压缩存储中途出错、被占用、软件被关，都不能丢角色和聊天。
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');
const CARDS = 12;

const failWrites = () => {
    const put = IDBObjectStore.prototype.put;
    window.failKey = localStorage.getItem('__qa_fail_key');
    IDBObjectStore.prototype.put = function (value, key) {
        if (window.failKey === key && this.transaction.db.name === 'RPHubDB') throw new DOMException('fixture disk is full', 'QuotaExceededError');
        return put.apply(this, arguments);
    };
};
const seed = page => page.evaluate(async count => {
    qa.characters = Array.from({ length: count }, (_, i) => ({ uuid: 'c' + i, name: '角色' + i, first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
    await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
    for (let i = 0; i < count; i++) await RPHubStorage.setStoredValue('chat_c' + i, [{ id: 'm' + i, role: 'assistant', content: '角色' + i + '的聊天' }]);
    await RPLocalStore.flush();
}, CARDS);
const state = page => page.evaluate(async count => {
    let chats = 0;
    for (let i = 0; i < count; i++) {
        const chat = await RPHubStorage.getScopedStoredValue('chat', 'c' + i, { migrate: false });
        if (chat?.[0]?.content === '角色' + i + '的聊天') chats++;
    }
    return { chats, databases: (await indexedDB.databases()).map(item => item.name).filter(name => /^RPHubDB/.test(name)).sort(),
        paused: RPHubStorage.getStorageWriteState().paused, pending: RPHubStorage.compactionPending() };
}, CARDS);
const settled = { chats: CARDS, databases: ['RPHubDB'], paused: false, pending: false };

async function scenario(browser, name, run) {
    const context = await newContext(browser, { persistFiles: true, init: [failWrites] });
    try {
        const page = await openApp(context);
        await seed(page);
        await run(page, context);
        console.log('PASS ' + name);
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await Promise.all([
            scenario(browser, 'a failed write-back is resumed instead of restarted', async page => {
                await page.evaluate(() => { qa.currentView = 'backup'; window.failKey = 'rp_hub_chat_c3'; void qa.compactStorage(); });
                await page.getByRole('button', { name: '确认', exact: true }).click();
                await page.getByRole('heading', { name: '压缩还没有做完，数据没有丢' }).waitFor();
                const paused = await state(page);
                assert.ok(paused.chats < CARDS && paused.paused && paused.pending);
                assert.deepEqual(paused.databases, ['RPHubDB', 'RPHubDB_compact'], 'the complete copy survives the failure');
                await page.evaluate(() => { window.failKey = null; });
                await page.getByRole('button', { name: '接着写回' }).click();
                await page.waitForFunction(() => !RPHubStorage.compactionPending());
                assert.deepEqual(await state(page), settled);
                await page.waitForFunction(() => /上次压缩：.*完成/.test(qa.compactLastText));
            }),
            scenario(browser, 'startup keeps retrying until every record is back', async (page, context) => {
                await page.evaluate(async () => {
                    window.failKey = 'rp_hub_chat_c3';
                    await RPHubStorage.compactDatabase({}).catch(() => {});
                    localStorage.setItem('__qa_fail_key', 'rp_hub_chat_c7');
                });
                await page.close();
                const blocked = await openApp(context, { ready: false });
                await blocked.getByText('没有丢', { exact: false }).first().waitFor();
                const rescued = await blocked.evaluate(async () => {
                    const text = [];
                    await RPStartupDataProtection.exportData({ signal: new AbortController().signal,
                        sink: { write: part => { text.push(part); return { bytes: part.length }; }, finish: () => ({ saved: true, location: '' }), abort() {} } });
                    return text.join('');
                });
                for (let i = 0; i < CARDS; i++) assert.ok(rescued.includes('角色' + i + '的聊天'), 'the rescue export reads the spare copy');
                await blocked.evaluate(() => localStorage.removeItem('__qa_fail_key'));
                await blocked.close();
                const reopened = await openApp(context);
                assert.deepEqual(await state(reopened), settled);
                await reopened.waitForFunction(() => /没有做完.*已写回/.test(qa.compactLastText));
            }),
            scenario(browser, 'a leftover copy never brings deleted chats back', async (page, context) => {
                await page.evaluate(async () => {
                    // The spare copy is verified but its file cannot be removed yet.
                    const remove = indexedDB.deleteDatabase.bind(indexedDB);
                    IDBFactory.prototype.deleteDatabase = function (name) {
                        if (name !== 'RPHubDB_compact' || !RPHubStorage.compactionPending()) return remove(name);
                        const request = {};
                        setTimeout(() => request.onerror?.(), 0);
                        return request;
                    };
                    await RPHubStorage.compactDatabase({});
                    await RPHubStorage.deleteScopedStoredValue('chat', 'c1');
                    await RPLocalStore.flush();
                });
                await page.close();
                const reopened = await openApp(context);
                assert.equal(await reopened.evaluate(() => RPHubStorage.getScopedStoredValue('chat', 'c1', { migrate: false })), undefined);
                assert.deepEqual((await state(reopened)).databases, ['RPHubDB']);
            }),
            scenario(browser, 'a busy database is waited for, never treated as deleted', async page => {
                const result = await page.evaluate(() => RPHubStorage.compactDatabase({ onStage(stage) {
                    if (!stage.includes('重建')) return;
                    const store = RPHubStorage.getMainDb().transaction('store').objectStore('store'), started = performance.now();
                    const read = () => { if (performance.now() - started < 700) store.get('missing').onsuccess = read; };
                    read();
                } }));
                assert.ok(result.keys > CARDS);
                assert.deepEqual(await state(page), settled);
            }),
            scenario(browser, 'too little space stops before the main database is touched', async page => {
                const message = await page.evaluate(() => RPHubStorage.compactDatabase({ beforeRebuild() { throw new Error('空间不够'); } }).then(() => '', error => error.message));
                assert.equal(message, '空间不够');
                assert.deepEqual(await state(page), settled);
            })
        ]);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
