const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(__dirname, '../web'));
const appUrl = 'https://sta1n156.github.io/RP-Hub/';

async function run(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 350, height: 674 }, serviceWorkers: 'block' });
    await context.addInitScript(installFiles, { skin, persistFiles: false });
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '999999'));
    const page = await context.newPage();
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    let responseValues = [];
    await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname === 'variables.test') {
            const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
                'access-control-allow-methods': 'GET, POST, OPTIONS' };
            if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
            if (request.method() === 'GET') return route.fulfill({ headers, json: { data: [] } });
            requests.push(request.postDataJSON());
            return route.fulfill({ headers, json: { choices: [{ message: { role: 'assistant',
                content: '回到驿站。\n<ui_template_updates>' + JSON.stringify(responseValues) + '</ui_template_updates>' },
            finish_reason: 'stop' }] } });
        }
        if (!url.href.startsWith(appUrl)) return route.abort();
        const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
        return route.fulfill({ path: file });
    });
    async function ready() {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.autoBackupConfig.enabled = false;
            if (qa.showConfirmModal) qa.handleCancel();
        });
    }
    const state = () => page.evaluate(() => qa.currentUiTemplates.map(({ id, variableState, changeLog }) => ({ id, variableState,
        newest: changeLog[0]?.turn ?? null, count: changeLog.length })));
    const confirm = () => page.getByRole('button', { name: '确认', exact: true }).click();
    const openClear = () => page.locator('button[title="清空聊天"]:visible').click();
    const carry = () => page.getByRole('checkbox', { name: '沿用上一轮的面板变量', exact: true });
    async function toast(message) {
        await page.waitForFunction(needle => qa.toasts.some(entry => entry.message.includes(needle)), message, { timeout: 12000 });
    }
    async function send(message, updates) {
        const count = requests.length;
        responseValues = updates;
        await page.getByPlaceholder('输入消息...', { exact: true }).fill(message);
        await page.evaluate(() => qa.sendMessage());
        await page.waitForFunction(() => !qa.isGenerating && !!qa.chatHistory.at(-1)?.uiTemplateBlocks);
        assert.equal(requests.length, count + 1);
    }
    try {
        await page.goto(appUrl);
        await ready();
        const seeded = await page.evaluate(async () => {
            const storage = RPHubStorage, utils = RPHubUiTemplateUtils;
            const uuid = 'rollback-card', branchId = 'scene-b';
            const branchScope = RPHubStoryBranches.getStoryBranchScopeId(uuid, branchId);
            const initial = { archive: '初始物品', place: '原地', items: ['初始列表'], flag: true, count: 9, note: '', slots: {} };
            const base = { id: 'status', name: '状态', htmlTemplate: '<div>{{archive}} · {{place}}</div>', initialVariableState: initial,
                variableSchema: '允许新增键 slots.{id}' };
            const arr = { id: 'list', name: '同行者', htmlTemplate: '<div>同行者</div>', initialVariableState: [{ name: '初始同行者' }] };
            const template = utils.normalizeUiTemplate({ ...base, variableState: initial });
            const list = utils.normalizeUiTemplate({ ...arr, variableState: arr.initialVariableState });
            const update = (t, values, turn) => utils.applyUiTemplateUpdateListToTemplate(t, [{ id: t.id, variables: values }], { turn });
            for (let turn = 1; turn <= 54; turn++) {
                update(template, turn === 1 ? { archive: '很早取得的旧物', place: '地点1' } : { place: '地点' + turn }, turn);
            }
            update(list, [{ name: '向导' }], 53);
            update(list, [{ name: '掌柜' }], 54);
            const record = t => storage.cloneForStorage({ variableState: t.variableState, changeLog: t.changeLog });
            const branchBefore = [record(template).variableState, record(list).variableState];
            const main = [{ id: 'main-user', role: 'user', content: '主线历史' }, { id: 'main-assistant', role: 'assistant', content: '主线回复' }];
            const mainVars = [{ ...initial, place: '主线原样' }, [{ name: '主线同伴' }]];
            for (const [index, t] of [template, list].entries()) {
                t.runtimeByCharacter = {
                    [uuid]: { variableState: storage.cloneForStorage(mainVars[index]), changeLog: [] },
                    [branchScope]: record(t)
                };
            }
            const messages = [{ id: 'opening', role: 'assistant', content: '驿站门前。' }];
            for (let turn = 1; turn <= 54; turn++) messages.push(
                { id: 'user-' + turn, role: 'user', content: '走到地点' + turn },
                { id: 'reply-' + turn, role: 'assistant', content: '这是第' + turn + '轮回复' });
            await storage.setStoredValue('characters', [{ uuid, name: '回退例卡', first_mes: '驿站门前。', worldInfo: [],
                regexScripts: [], uiTemplates: [storage.cloneForStorage(template), storage.cloneForStorage(list)] }]);
            await storage.setScopedStoredValue('chat', uuid, main);
            await storage.setScopedStoredValue('chat', branchScope, messages);
            await storage.setScopedStoredValue('branches', uuid, { version: 1, activeBranchId: branchId, branches: [
                { id: 'main', name: '主线', messageCount: 2 }, { id: branchId, name: '待回退分支', parentId: 'main', messageCount: messages.length }
            ] });
            qa.characters = await storage.readCharacterDirectory();
            qa.memorySettings.enabled = false;
            await qa.selectCharacter(0);
            Object.assign(qa.settings, { apiUrl: 'https://variables.test/v1', apiKey: 'TEST', model: 'test-chat',
                stream: false, uiTemplateEnabled: true, uiTemplateMainModelAnalysis: true });
            return { uuid, branchId, branchScope, mainVars, branchBefore, initial: [initial, arr.initialVariableState] };
        });
        assert.equal(await page.evaluate(() => qa.currentStoryBranch.id), seeded.branchId);
        assert.deepEqual((await state()).map(t => t.variableState), seeded.branchBefore);
        // Both model entry points use the same validator and updater, including the single-template forms.
        assert.deepEqual(await page.evaluate(() => {
            const u = RPHubUiTemplateUtils;
            return [[{ name: '保留' }], { count: 7 }].map(variableState => {
                const template = { id: 'single', variableState, initialVariableState: variableState, changeLog: [] };
                for (const text of ['[]', '{}']) {
                    const updates = u.normalizeUiTemplateUpdateList(u.parseUiTemplateUpdates(text, [template]), [template]);
                    u.applyUiTemplateUpdateListToTemplate(template, updates, { turn: 1 });
                }
                return [template.variableState, template.changeLog.length];
            });
        }), [[[ { name: '保留' } ], 0], [{ count: 7 }, 0]]);

        await send('本轮变量不用改。', [{ id: 'status', variables: {} }, { id: 'list', variables: [] }]);
        assert.deepEqual((await state()).map(t => t.variableState), seeded.branchBefore, 'Empty updates must retain both root types');
        assert.equal((await state())[0].newest, 54, 'No no-op change log');
        const edited = [{ id: 'status', variables: { place: '临时营地', items: [], count: 0, flag: false, note: '临时', slots: { gift: 1 } } },
            { id: 'list', variables: [{ name: '临时同伴' }] }];
        await send('去临时营地。', edited);
        const temporary = (await state())[0].variableState;
        assert.deepEqual([temporary.place, temporary.items, temporary.count, temporary.flag, temporary.slots], ['临时营地', [], 0, false, { gift: 1 }]);

        await page.evaluate(() => { qa.toasts = []; });
        await page.locator('button.message-action-button[title="删除"]').last().click();
        await confirm(); await toast('已删除');
        assert.deepEqual((await state()).map(t => t.variableState), seeded.branchBefore,
            'Removing a turn must also undo a newly added key, keep valid empty fields, and preserve old values outside the 50-row log');

        // Rewind to the start of a retained older turn rather than reuse its later values.
        const rerollIndex = await page.evaluate(() => qa.chatHistory.findIndex(message => message.id === 'reply-54'));
        responseValues = [{ id: 'status', variables: {} }, { id: 'list', variables: [] }];
        const count = requests.length;
        await page.evaluate(index => qa.regenerateMessage(index), rerollIndex);
        await confirm();
        await page.waitForFunction(() => !qa.isGenerating && qa.chatHistory.at(-1)?.id !== 'reply-54' && !!qa.chatHistory.at(-1)?.uiTemplateBlocks);
        assert.equal(requests.length, count + 1);
        const request = JSON.stringify(requests.at(-1));
        assert.ok(request.includes('很早取得的旧物') && request.includes('地点53') && request.includes('向导'));
        const penultimate = [ { ...seeded.branchBefore[0], place: '地点53' }, [{ name: '向导' }] ];
        assert.deepEqual((await state()).map(t => t.variableState), penultimate);

        await send('这次再更新变量。', edited);
        await openClear();
        assert.equal(await carry().isChecked(), false);
        await carry().check();
        await page.getByRole('button', { name: '取消', exact: true }).click();
        assert.equal((await state())[0].variableState.place, '临时营地');
        await openClear();
        assert.equal(await carry().isChecked(), false, 'The option should reset after cancel');
        await carry().check();
        await page.evaluate(scope => {
            const put = IDBObjectStore.prototype.put;
            window.undoStorageFixture = () => { IDBObjectStore.prototype.put = put; };
            IDBObjectStore.prototype.put = function (value, key) {
                if (key === 'rp_hub_chat_' + scope) throw new DOMException('Fixture storage full', 'QuotaExceededError');
                return put.call(this, value, key);
            };
        }, seeded.branchScope);
        try { await confirm(); await toast('清空未完整保存'); }
        finally { await page.evaluate(() => undoStorageFixture()); }
        assert.equal((await state())[0].variableState.place, '临时营地', 'Failed clear must retain the current values');
        assert.notEqual(await page.evaluate(() => qa.chatHistory.length), 1, 'Failed clear must retain the original dialogue');
        await openClear();
        await carry().check();
        await confirm(); await toast('已沿用上一轮变量');
        assert.deepEqual(await page.evaluate(() => qa.chatHistory.map(message => message.content)), ['驿站门前。']);
        assert.deepEqual((await state()).map(t => t.variableState), penultimate,
            'The most recent turn must not carry across a confirmed clear');
        assert.deepEqual((await state()).map(t => [t.newest, t.count]), [[0, 1], [0, 1]], 'Old history should be replaced by one opening state');
        const persisted = await page.evaluate(async ({ uuid, branchScope }) => {
            const S = RPHubStorage;
            const card = await S.readCharacter((await S.readCharacterDirectory()).find(card => card.uuid === uuid), { omitCover: true });
            return { other: card.uiTemplates.map(t => t.runtimeByCharacter[uuid].variableState),
                current: card.uiTemplates.map(t => t.runtimeByCharacter[branchScope].variableState),
                otherChat: (await S.getScopedStoredValue('chat', uuid)).map(m => m.id) };
        }, seeded);
        assert.deepEqual(persisted.current, penultimate);
        assert.deepEqual(persisted.other, seeded.mainVars);
        assert.deepEqual(persisted.otherChat, ['main-user', 'main-assistant']);

        await page.reload(); await ready();
        await page.waitForFunction(branch => qa.currentStoryBranch?.id === branch && qa.chatHistory.length === 1, seeded.branchId);
        assert.deepEqual((await state()).map(t => t.variableState), penultimate, 'The carried state must survive restart');
        await page.evaluate(() => Object.assign(qa.settings, { apiKey: 'TEST', apiUrl: 'https://variables.test/v1', model: 'test-chat',
            stream: false, uiTemplateEnabled: true, uiTemplateMainModelAnalysis: true }));
        await send('新一轮从恢复值继续。', edited);
        assert.ok(JSON.stringify(requests.at(-1)).includes('很早取得的旧物'), 'First prompt after clear starts from carried values');
        const openingBaseline = await page.evaluate(() => qa.currentUiTemplates.map(t =>
            t.changeLog.find(log => log.turn === 0).changes.$root.to));
        assert.deepEqual(openingBaseline, penultimate, 'Later updates must not mutate the saved opening baseline');
        await openClear();
        assert.equal(await carry().count(), 0, 'Hide the option until a previous completed round exists');
        await confirm(); await toast('聊天记录、记忆和变量记录已清空');
        assert.deepEqual((await state()).map(t => t.variableState), seeded.initial, 'Default clear still resets every variable');
        assert.deepEqual((await state()).map(t => t.count), [0, 0]);
        assert.deepEqual(errors, []);
        console.log('PASS ' + skin + ': empty updates, bounded-log rewind, regenerated prompt, confirmed clear, restart and branch isolation');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of (process.argv.length > 2 ? process.argv.slice(2) : ['journal', 'classic'])) await run(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
