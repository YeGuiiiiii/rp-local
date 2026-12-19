const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const fixture = 'https://chat.test/v1/chat/completions';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'POST, OPTIONS' };
const jsonReply = content => ({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] });
const sse = delta => 'data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\n';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
        await context.addInitScript(installFiles, { skin: 'classic' });
        await context.addInitScript(() => {
            const frame = window.requestAnimationFrame.bind(window);
            window.replyProbe = { hidden: false, withholdFrames: false, calls: [], mode: 'normal' };
            // Only native code decides whether to present a system notification. Simulate the
            // platform omitting animation frames when a WebView is not visible to its user.
            Object.defineProperties(document, {
                hidden: { get: () => replyProbe.hidden },
                visibilityState: { get: () => replyProbe.hidden ? 'hidden' : 'visible' }
            });
            window.requestAnimationFrame = callback => replyProbe.withholdFrames ? 0 : frame(callback);
        });
        let waiter;
        await context.route('**/*', route => {
            const request = route.request();
            if (request.url() === fixture) {
                if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
                if (!waiter) return route.abort();
                const receive = waiter;
                waiter = null;
                receive({ route, payload: request.postDataJSON() });
                return;
            }
            if (!request.url().startsWith(base)) return route.abort();
            const pathname = new URL(request.url()).pathname.slice('/RP-Hub/'.length) || 'index.html';
            const file = path.resolve(web, decodeURIComponent(pathname));
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showAnnouncement = false;
            const card = { uuid: 'qa-reply-notification', name: '通知测试角色', first_mes: '你好。',
                avatar: RPHubUtils.defaultAvatar, createdAt: 1, worldInfo: [], regexScripts: [], uiTemplates: [] };
            qa.characters = [card];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            Object.assign(qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'TEST', model: 'test-chat',
                stream: false, uiTemplateEnabled: false });
            qa.memorySettings.enabled = false;
            qa.activeTools.forEach(tool => { tool.enabled = false; });
            replyProbe.readChat = () => RPHubStorage.getScopedStoredValue('chat', card.uuid);
            replyProbe.notify = (...args) => {
                replyProbe.calls.push({ args, persisted: replyProbe.readChat() });
                if (replyProbe.mode === 'throw') throw new Error('simulated Android bridge failure');
            };
            window.RPReplyNotifications = { notifyReplyComplete: replyProbe.notify };
        });
        const nextPost = async () => {
            let timer;
            try {
                return await new Promise((resolve, reject) => {
                    waiter = resolve;
                    timer = setTimeout(() => reject(new Error('No generation request reached the fixture')), 7500);
                });
            } finally { clearTimeout(timer); waiter = null; }
        };
        const send = async (name, { stream = false, hidden = false, mode = 'normal', tool = false } = {}) => {
            const posted = nextPost();
            await page.evaluate(async ({ name, stream, hidden, mode, tool }) => {
                Object.assign(replyProbe, { calls: [], hidden, withholdFrames: hidden, mode });
                document.dispatchEvent(new Event('visibilitychange'));
                window.RPReplyNotifications = mode === 'missing' ? undefined : { notifyReplyComplete: replyProbe.notify };
                qa.settings.stream = stream;
                qa.activeTools.find(entry => entry.id === 'tool_random').enabled = tool;
                qa.userInput = '测试本轮 ' + name;
                await Vue.nextTick();
                replyProbe.generation = qa.sendMessage();
            }, { name, stream, hidden, mode, tool });
            const received = await posted.catch(error => { throw new Error(name + ': ' + error.message); });
            assert.equal(received.payload.stream, stream);
            return received.route;
        };
        const finish = route => payload => route.fulfill({ headers: cors, ...payload });
        const after = async (count, text) => {
            const result = await page.evaluate(async () => {
                await replyProbe.generation;
                return { busy: qa.isConversationBusy, live: qa.chatHistory.at(-1)?.content,
                    stored: (await replyProbe.readChat())?.at(-1)?.content,
                    calls: await Promise.all(replyProbe.calls.map(async entry => ({
                        args: entry.args, content: (await entry.persisted)?.at(-1)?.content
                    }))) };
            });
            assert.equal(result.busy, false, 'Generation settled normally');
            assert.equal(result.calls.length, count, JSON.stringify(result));
            if (text) assert.equal(result.live, text);
            for (const call of result.calls) {
                assert.deepEqual(call.args, [], 'No conversation content is passed to the native interface');
                assert.equal(call.content, text, 'The reply was in storage at notification time');
            }
            return result;
        };

        await finish(await send('nonstream'))({ json: jsonReply('已保存普通回复') });
        await after(1, '已保存普通回复');

        await finish(await send('stream background', { stream: true, hidden: true }))({
            contentType: 'text/event-stream', body: sse({ content: '后台流式' }) + sse({ content: '回复' }) + 'data: [DONE]\n\n'
        });
        await after(1, '后台流式回复');

        const cancelled = await send('cancel');
        await page.evaluate(() => qa.stopGeneration());
        await finish(cancelled)({ json: jsonReply('被中止的回复') });
        assert.notEqual((await after(0)).live, '被中止的回复');

        await finish(await send('provider error'))({ status: 403, json: { error: { message: '测试站点拒绝请求' } } });
        await after(0);

        await (await send('network error')).abort();
        await after(0);

        await finish(await send('reasoning only'))({ json: { choices: [{
            message: { role: 'assistant', content: '', reasoning_content: '只有思考，没有回复。' }, finish_reason: 'stop'
        }] } });
        await after(0);

        const blockedWrite = await send('save failure');
        await page.evaluate(() => RPHubStorage.setWritesPaused(true));
        try {
            await finish(blockedWrite)({ json: jsonReply('尚未写入的回复') });
            const result = await after(0, '尚未写入的回复');
            assert.notEqual(result.stored, result.live);
        } finally { await page.evaluate(() => RPHubStorage.setWritesPaused(false)); }

        await finish(await send('browser no bridge', { mode: 'missing' }))({ json: jsonReply('网页仍可聊天') });
        assert.equal((await after(0, '网页仍可聊天')).stored, '网页仍可聊天');

        await finish(await send('bridge throws', { mode: 'throw' }))({ json: jsonReply('桥接异常不影响保存') });
        await after(1, '桥接异常不影响保存');

        const firstToolRequest = await send('tool call', { tool: true });
        const continuation = nextPost();
        await finish(firstToolRequest)({ json: { choices: [{ message: { role: 'assistant', content: '', tool_calls: [{
            id: 'notify-roll', type: 'function', function: { name: 'tool_random', arguments: '{"min":1,"max":2}' }
        }] }, finish_reason: 'tool_calls' }] } });
        const resumed = await continuation;
        assert.ok(resumed.payload.messages.some(message => message.role === 'tool' && message.tool_call_id === 'notify-roll'));
        assert.equal(await page.evaluate(() => replyProbe.calls.length), 0, 'Tool handoff must not ring before the final reply');
        await finish(resumed.route)({ json: jsonReply('工具续写完成') });
        await after(1, '工具续写完成');

        await page.evaluate(() => {
            const state = { enabled: true, access: 'ready' };
            const changed = () => window.dispatchEvent(new Event('rplocal-reply-notifications-change'));
            replyProbe.opens = [];
            window.RPReplyNotifications = {
                getReplyNotificationState: () => JSON.stringify(state),
                setReplyNotificationsEnabled: enabled => { state.enabled = enabled; changed(); },
                openReplyNotificationSettings: () => replyProbe.opens.push('app')
            };
            replyProbe.withholdFrames = false;
            qa.openSettingsSection('reading');
            replyProbe.upgrade = () => {
                state.banner = true;
                Object.assign(window.RPReplyNotifications, {
                    setReplyNotificationBanner: banner => { state.banner = banner; changed(); },
                    openReplyNotificationChannelSettings: () => replyProbe.opens.push('channel')
                });
                changed();
            };
        });
        const master = page.locator('.reply-notification-setting:visible').getByRole('switch', { name: '后台回复提醒' });
        const banner = page.locator('.reply-notification-setting:visible').getByRole('switch', { name: '顶部横幅' });
        await master.waitFor({ state: 'attached' });
        assert.equal(await master.isChecked(), true, 'older bridge still shows the master setting');
        assert.equal(await banner.count(), 0, 'older bridge has no banner setting');
        await page.evaluate(() => replyProbe.upgrade());
        assert.equal(await banner.isChecked(), true);
        await page.getByRole('button', { name: '系统横幅设置' }).filter({ visible: true }).click();
        assert.deepEqual(await page.evaluate(() => replyProbe.opens), ['channel']);
        await banner.evaluate(input => input.click());
        assert.equal(await master.isChecked(), true, 'quiet mode keeps notifications enabled');
        assert.equal(await banner.isChecked(), false);
        await master.evaluate(input => input.click());
        assert.equal(await banner.count(), 0);
        await master.evaluate(input => input.click());
        assert.equal(await banner.isChecked(), false, 'master toggle preserves banner preference');

        assert.deepEqual(errors, []);
        console.log('PASS: saved replies only, hidden WebView without animation frames, stream, cancellation, provider and network errors, failed save, reasoning only, missing or failing native bridge, tool continuation');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
