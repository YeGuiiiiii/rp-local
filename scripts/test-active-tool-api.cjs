const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const chatHost = 'chat.example.test';
const toolHost = 'tools.example.test';
const privateHistory = '江边石匣里藏着霜纹玉印';
const cors = {
    'access-control-allow-origin': new URL(base).origin,
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-allow-methods': 'GET,POST,OPTIONS'
};

const toolCall = (name, args) => ({
    id: 'dedicated-id-' + name, type: 'function', function: { name, arguments: JSON.stringify(args) },
    extra_content: { fixture: 'private-tool-signature' }
});

async function prepareView(page, theme) {
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(theme => {
        window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        qa.showUserSetupModal = false;
        qa.showAnnouncement = false;
        qa.autoBackupConfig.enabled = false;
        if (qa.showConfirmModal && qa.confirmMessage.includes('今天还没有确认成功的本地备份')) qa.showConfirmModal = false;
        RPThemePacks.set(theme);
        qa.currentView = 'tools';
    }, theme);
    const toggle = page.getByRole('button', { name: '工具全局设置' });
    await toggle.waitFor();
    if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    await page.getByLabel('工具调用 API').waitFor();
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 360, height: 840 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    const requests = [], errors = [];
    let toolResponse = 'calls';
    let releaseToolResponse;
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    try {
        await context.addInitScript(installFiles, { persistFiles: false });
        await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER)));
        await context.route('**/*', async route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.hostname === toolHost || url.hostname === chatHost) {
                if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
                requests.push({ host: url.hostname, path: url.pathname, auth: request.headers().authorization,
                    body: request.postDataJSON() });
                if (url.pathname.endsWith('/models')) return route.fulfill({ headers: cors, json: { data: [{ id: 'tool-model' }] } });
                if (url.hostname === toolHost && toolResponse === 'hold') {
                    await new Promise(resolve => { releaseToolResponse = resolve; });
                    return route.abort().catch(() => {});
                }
                if (url.hostname === toolHost && toolResponse === 'error') {
                    return route.fulfill({ headers: cors, status: 502, json: { error: { message: 'Tool fixture unavailable' } } });
                }
                const isToolCall = url.hostname === toolHost && toolResponse === 'calls';
                const message = isToolCall ? { tool_calls: [
                    toolCall('tool_random', { min: 4, max: 4 }), toolCall('tool_grep', { query: '霜纹玉印' })
                ] } : { content: url.hostname === toolHost ? '无需调用' : '主聊天模型的正文' };
                if (url.hostname === chatHost && request.postDataJSON().stream) {
                    return route.fulfill({ headers: cors, contentType: 'text/event-stream',
                        body: 'data: ' + JSON.stringify({ choices: [{ delta: message }] }) + '\n\ndata: [DONE]\n\n' });
                }
                return route.fulfill({ headers: cors, json: { choices: [{ message }] } });
            }
            if (!url.href.startsWith(base)) return route.abort();
            const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html';
            const file = path.resolve(web, relative);
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
            return route.fulfill({ path: file });
        });

        await page.goto(base);
        await prepareView(page, 'vampire');
        const provider = page.getByLabel('工具调用 API');
        const model = page.getByLabel('工具专用模型');
        assert.equal(await provider.inputValue(), '', 'Existing settings default to the chat API');
        assert.equal(await model.count(), 0);
        const toolSite = await page.evaluate(async ({ chatHost, toolHost, privateHistory }) => {
            qa.user.name = '接口测试';
            const chatSite = qa.createCustomApiProvider();
            qa.updateCustomApiProvider(chatSite, 'apiUrl', 'https://' + chatHost + '/v1');
            qa.settings.apiKey = 'chat-fixture';
            const toolSite = qa.createCustomApiProvider();
            qa.updateCustomApiProvider(toolSite, 'apiUrl', 'https://' + toolHost + '/v1');
            qa.settings.apiKey = 'tool-fixture';
            qa.selectApiProvider(qa.customApiProviderOptions.find(site => site.id === chatSite));
            Object.assign(qa.settings, { model: 'chat-model', stream: false, uiTemplateEnabled: false });
            qa.memorySettings.enabled = false;
            qa.characters = [{ uuid: 'tool-api-fixture', name: '测试卡', description: '卡片设定仅给主模型', first_mes: '', worldInfo: [] }];
            await qa.selectCharacter(0);
            qa.chatHistory = [
                { id: 'old-user', role: 'user', content: '出发前的谈话' },
                { id: 'old-assistant', role: 'assistant', content: privateHistory },
                ...Array.from({ length: 10 }, (_, i) => ({ id: 'recent-' + i, role: i % 2 ? 'assistant' : 'user', content: '近期对话 ' + i }))
            ];
            qa.activeTools.find(tool => tool.id === 'tool_random').enabled = true;
            qa.activeTools.find(tool => tool.id === 'tool_grep').enabled = true;
            qa.currentView = 'tools';
            return toolSite;
        }, { chatHost, toolHost, privateHistory });
        const send = () => page.evaluate(async () => {
            qa.userInput = '帮我掷骰并找出前文说到的信物';
            await Vue.nextTick();
            await qa.sendMessage();
        });
        const settle = () => page.waitForFunction(() => !qa.isConversationBusy);
        const sendAndWait = async () => { await send(); await settle(); };
        await sendAndWait();
        assert.deepEqual(requests.map(r => r.host), [chatHost]);
        assert.ok(requests[0].body.tools.some(tool => tool.function.name === 'tool_random'));

        await provider.selectOption(toolSite);
        await page.getByRole('button', { name: '选模型', exact: true }).click();
        await page.getByRole('dialog', { name: '选择模型' }).getByRole('button', { name: /tool-model/ }).click();
        assert.equal(await model.inputValue(), 'tool-model');
        assert.deepEqual(requests.slice(-1).map(({ host, path, auth }) => [host, path, auth]), [[toolHost, '/v1/models', 'Bearer tool-fixture']]);
        await page.getByRole('button', { name: '强制', exact: true }).click();
        await sendAndWait();
        const [selection, chat] = requests.slice(-2);
        assert.deepEqual([selection.host, selection.auth, selection.body.model, selection.body.tool_choice], [toolHost, 'Bearer tool-fixture', 'tool-model', 'required']);
        assert.deepEqual([chat.host, chat.auth, chat.body.model], [chatHost, 'Bearer chat-fixture', 'chat-model']);
        assert.equal(chat.body.tools, undefined);
        const recent = JSON.parse(selection.body.messages[1].content);
        assert.ok(recent.length <= 8);
        assert.match(recent[recent.length - 1].content, /掷骰/);
        assert.doesNotMatch(JSON.stringify(selection.body), /霜纹玉印|卡片设定仅给主模型|chat-fixture/);
        assert.doesNotMatch(JSON.stringify(chat.body), /dedicated-id-|private-tool-signature|tool-fixture/);
        const assistant = await page.evaluate(() => RPHubStorage.cloneForStorage(qa.chatHistory.at(-1)));
        assert.equal(assistant.content, '主聊天模型的正文');
        assert.deepEqual(assistant.toolCalls.map(call => call.status), ['done', 'done']);
        const [roll, search] = assistant.toolCalls.map(call => JSON.parse(call.resultText));
        assert.equal(roll.results[0].value, 4);
        assert.match(JSON.stringify(search.results), new RegExp(privateHistory));
        assert.ok(chat.body.messages.some(message => typeof message.content === 'string'
            && message.content.includes(JSON.stringify([{ tool: 'tool_random', ...roll }, { tool: 'tool_grep', ...search }]))));

        await page.getByRole('button', { name: '自适应', exact: true }).click();
        toolResponse = 'skip';
        await sendAndWait();
        assert.equal(requests.at(-2).body.tool_choice, 'auto');
        assert.doesNotMatch(JSON.stringify(requests.at(-1).body.messages.at(-1)), /本轮工具结果|无需调用/);
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).toolCalls?.length || 0), 0);

        toolResponse = 'error';
        await sendAndWait();
        assert.deepEqual(requests.slice(-2).map(r => r.host), [toolHost, chatHost]);
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), '主聊天模型的正文');

        const beforeMissingKey = requests.length;
        await page.evaluate(id => qa.updateCustomApiKey(id, ''), toolSite);
        await sendAndWait();
        assert.deepEqual(requests.slice(beforeMissingKey).map(r => r.host), [chatHost]);
        await page.evaluate(id => qa.updateCustomApiKey(id, 'tool-fixture'), toolSite);

        toolResponse = 'hold';
        const beforeCancel = requests.length;
        const started = page.waitForRequest(r => new URL(r.url()).hostname === toolHost && r.method() === 'POST');
        const pending = send();
        await started;
        await page.evaluate(() => qa.stopGeneration());
        await pending;
        await settle();
        releaseToolResponse?.();
        assert.deepEqual(requests.slice(beforeCancel).map(r => r.host), [toolHost]);

        toolResponse = 'calls';
        await page.evaluate(() => { qa.settings.stream = true; });
        await sendAndWait();
        assert.equal(requests.at(-1).body.stream, true);
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), '主聊天模型的正文');

        const beforeDisabled = requests.length;
        await page.evaluate(() => qa.activeTools.forEach(tool => { tool.enabled = false; }));
        await sendAndWait();
        assert.deepEqual(requests.slice(beforeDisabled).map(r => r.host), [chatHost]);

        await page.evaluate(() => qa.saveConfigNow());
        await page.reload();
        await page.setViewportSize({ width: 1280, height: 860 });
        await prepareView(page, 'classic');
        assert.equal(await provider.inputValue(), toolSite);
        assert.equal(await model.inputValue(), 'tool-model');
        await model.fill('other-tool-model');
        await page.evaluate(() => qa.saveConfigNow());
        await page.reload();
        await prepareView(page, 'vampire');
        assert.equal(await provider.inputValue(), toolSite);
        assert.equal(await model.inputValue(), 'other-tool-model');
        await provider.selectOption('');
        assert.equal(await model.count(), 0);
        assert.deepEqual(errors, []);
        console.log('PASS: tool API settings, model list, credential isolation, dice and historical search, adaptive/force, failures, cancellation and reload');
    } finally {
        releaseToolResponse?.();
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
