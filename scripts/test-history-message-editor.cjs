const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';
const panel = '\n\n```html\n<p>历史楼层面板</p>\n```';
const original = '第一楼原文。' + panel;
const revised = '第一楼已修改。' + panel;
const latest = '第三楼原文。';
const draft = '还没发送的输入栏草稿';

async function openContext(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 },
        isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(installFileBridge, { skin });
    await context.route('**/*', route => {
        const requestUrl = route.request().url();
        if (!requestUrl.startsWith(site)) return route.abort();
        const relative = new URL(requestUrl).pathname.slice('/RP-Hub/'.length) || 'index.html';
        const file = path.resolve(web, relative);
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
            return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file });
    });
    return context;
}

async function testLayout(browser, skin) {
    const context = await openContext(browser, skin);
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const selectCard = async (firstMessage = null) => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            const classic = await page.evaluate(async ({ firstMessage, latest, draft }) => {
                const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                state.showUserSetupModal = false;
                state.closeAnnouncement();
                state.memorySettings.enabled = false;
                if (firstMessage) {
                    state.characters = [{ uuid: 'history-edit', name: '历史楼层测试', first_mes: firstMessage,
                        regexScripts: [], worldInfo: [], uiTemplates: [] }];
                    await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(state.characters));
                }
                await state.selectCharacter(0);
                if (firstMessage) {
                    const add = (role, content) => state.chatHistory.push({ role, content, isSelf: role === 'user', skipReveal: true });
                    add('user', '请继续。');
                    add('assistant', '第二楼原文。');
                    add('user', '请再继续。');
                    add('assistant', latest);
                    state.userInput = draft;
                }
                return state.classicUi;
            }, { firstMessage, latest, draft });
            assert.equal(classic, skin === 'classic');
        };

        await page.goto(site);
        await selectCard(original);
        const composer = page.locator('.input-island textarea');
        const first = page.locator('[data-chat-index="0"]');
        const third = page.locator('[data-chat-index="4"]');
        const lazyPanel = first.locator('iframe[data-rphub-msg-frame-token]');
        const open = async (floor, text, name) => {
            assert.equal(await composer.inputValue(), draft);
            await floor.getByRole('button', { name: '编辑', exact: true }).tap();
            await composer.waitFor({ state: 'hidden', timeout: 3000 });
            const editor = floor.getByPlaceholder('编辑消息...');
            await editor.waitFor({ timeout: 3000 }).catch(error => {
                throw new Error(`${name}: 输入栏已隐藏，但楼层未出现编辑框`, { cause: error });
            });
            assert.equal(await editor.inputValue(), text);
            return editor;
        };
        const cancel = async (floor, editor) => {
            await editor.fill('取消时丢弃的修改');
            await floor.getByRole('button', { name: '取消', exact: true }).tap();
            await editor.waitFor({ state: 'detached' });
            await composer.waitFor();
            assert.equal(await composer.inputValue(), draft);
        };

        await cancel(third, await open(third, latest, '第三楼'));
        await third.locator('.markdown-body').getByText(latest, { exact: true }).waitFor();
        console.log(`PASS ${skin}: 第三楼进入编辑，取消后输入栏和原文恢复`);

        await lazyPanel.waitFor({ state: 'attached' });
        const firstEdit = first.getByRole('button', { name: '编辑', exact: true });
        await firstEdit.press('Enter');
        const editor = first.getByRole('textbox', { name: '编辑第 1 楼', exact: true });
        await editor.waitFor();
        assert.equal(await editor.inputValue(), original);
        assert.equal(await editor.evaluate(el => el === document.activeElement), true);
        await editor.fill(revised);
        await third.getByRole('button', { name: '编辑', exact: true }).tap();
        assert.equal(await editor.inputValue(), revised);
        assert.equal(await page.locator('.message-edit-group').count(), 1);
        await first.getByRole('button', { name: '保存', exact: true }).press('Enter');
        await page.getByText('消息已保存', { exact: true }).waitFor();
        assert.equal(await firstEdit.evaluate(el => el === document.activeElement), true);
        await editor.waitFor({ state: 'detached' });
        await composer.waitFor();
        await first.locator('.markdown-body').getByText('第一楼已修改。', { exact: true }).waitFor();
        await lazyPanel.waitFor({ state: 'attached' });

        await cancel(first, await open(first, revised, '第一楼重新编辑'));
        await first.locator('.markdown-body').getByText('第一楼已修改。', { exact: true }).waitFor();
        await lazyPanel.waitFor({ state: 'attached' });
        await page.evaluate(() => RPLocalStore.flush());
        await page.reload();
        await selectCard();
        await first.locator('.markdown-body').getByText('第一楼已修改。', { exact: true }).waitFor();
        await third.locator('.markdown-body').getByText(latest, { exact: true }).waitFor();
        await composer.waitFor();
        assert.deepEqual(errors, []);
        console.log(`PASS ${skin}: 第一楼保存、重开、取消、正文面板恢复、刷新后保留修改`);
    } finally {
        await context.close();
    }
}

// 消息刚变动过会排一次后台保存，切到后台时会立刻保存。撞上正在提交的修改时，
// 不能用旧内容盖掉刚提交的，也不能让修改报「保存失败」。
async function testSaveCollision(browser) {
    const context = await openContext(browser, 'journal');
    try {
        const page = await context.newPage();
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        for (const [index, label] of ['聊天和记忆一起提交', '记忆读不出来，只提交聊天'].entries()) {
            const result = await page.evaluate(async index => {
                const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
                const storage = window.RPHubStorage, put = IDBObjectStore.prototype.put;
                if (!index) {
                    state.showUserSetupModal = false;
                    state.closeAnnouncement();
                    state.characters = [0, 1].map(at => ({ uuid: 'save-collision-' + at, name: '后台保存测试' + at,
                        first_mes: '第一楼原文。', regexScripts: [], worldInfo: [], uiTemplates: [] }));
                    await storage.setStoredValue('characters', storage.cloneForStorage(state.characters));
                } else window.RPHubStorage = { ...storage, readMemoryState: async () => { throw new Error('模拟记忆读取失败'); } };
                try {
                    await state.selectCharacter(index);
                    await wait(500);
                    state.toasts.splice(0);
                    let collided = false;
                    // 修改写进库的那一刻切到后台：此时界面上还是旧内容。
                    IDBObjectStore.prototype.put = function (value, key) {
                        const request = put.apply(this, arguments);
                        if (collided || !String(key).startsWith('rp_hub_chat_')) return request;
                        collided = true;
                        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
                        document.dispatchEvent(new Event('visibilitychange'));
                        delete document.visibilityState;
                        return request;
                    };
                    state.chatHistory.push({ role: 'user', content: '请继续。', isSelf: true, skipReveal: true });
                    await Vue.nextTick();
                    state.editMessage(0);
                    state.chatHistory[0].editMessageContent = '第一楼已修改。';
                    await state.saveEditMessage(0);
                    await wait(700);
                    const { value } = await storage.readChatPage(state.currentCharacter.uuid, { start: 0, limit: 5 });
                    return { collided, toasts: state.toasts.map(item => item.message), stored: value.map(item => item.content) };
                } finally {
                    IDBObjectStore.prototype.put = put;
                    window.RPHubStorage = storage;
                }
            }, index);
            assert.equal(result.collided, true);
            assert.deepEqual(result.stored, ['第一楼已修改。', '请继续。'], label);
            assert.ok(result.toasts.includes('消息已保存') && !result.toasts.some(text => text.includes('失败')), label + '：' + result.toasts);
        }
        console.log('PASS 修改与后台保存撞上时，两边的内容都在');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        try { await testSaveCollision(browser); }
        catch (error) { console.error('FAIL 后台保存:', error); process.exitCode = 1; }
        for (const skin of ['journal', 'classic']) {
            try { await testLayout(browser, skin); }
            catch (error) { console.error(`FAIL ${skin}:`, error); process.exitCode = 1; }
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
