const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const appUrl = 'https://sta1n156.github.io/RP-Hub/';

function mockAndroidChannel() {
    // Deliver the platform's main-frame event shape in the desktop browser, where there is no Android WebView.
    const listen = window.addEventListener;
    window.addEventListener = function (type, listener, ...options) {
        listen.call(this, type, listener, ...options);
        if (type !== 'message' || listener.name !== 'install') return;
        window.addEventListener = listen;
        const native = new MessageChannel();
        const requests = window.nativeRequests = [];
        const frames = new Map();
        const send = message => native.port2.postMessage(JSON.stringify(message));
        const stream = (id, segments) => {
            const encoder = new TextEncoder();
            const chunks = segments.map(text => btoa(String.fromCharCode(...encoder.encode(text))));
            frames.set(id, chunks);
            send({ id, type: 'headers', status: 200, contentType: 'text/event-stream' });
        };
        const event = (delta, finish_reason = null) => 'data: ' + JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] }) + '\n\n';
        const done = 'data: [DONE]\n\n';
        native.port2.onmessage = ({ data }) => {
            const message = JSON.parse(data);
            const { id, type, url, body, operation, noTimeout, apiKey } = message;
            if (type === 'cancel') {
                requests.find(request => request.id === id).cancelled = true;
                frames.delete(id);
            } else if (type === 'pull' && frames.has(id)) {
                const chunks = frames.get(id);
                const data = chunks.shift();
                if (data) send({ id, type: 'chunk', data });
                else {
                    frames.delete(id);
                    send({ id, type: 'end' });
                }
            } else if (type === 'request') {
                const payload = body && JSON.parse(body);
                requests.push({ id, url, payload, operation, noTimeout, apiKey });
                if (!payload) {
                    const model = url.startsWith('https://vector-connection.test/') ? 'native-embedding-fixture' : 'native-model';
                    frames.set(id, [btoa(JSON.stringify({ data: [{ id: model }] }))]);
                    send({ id, type: 'headers', status: 200, contentType: 'application/json' });
                } else if (operation === 'image-generation') {
                    frames.set(id, [btoa(JSON.stringify({ data: [{ url: 'https://cdn.test/image.png' }] }))]);
                    send({ id, type: 'headers', status: 200, contentType: 'application/json' });
                } else if (operation === 'memory-embedding') {
                    frames.set(id, [btoa(JSON.stringify({ data: [{ index: 0, embedding: [0, 1] }] }))]);
                    send({ id, type: 'headers', status: 200, contentType: 'application/json' });
                } else if (payload.messages.some(message => message.role === 'tool')) {
                    stream(id, [event({ content: '工具完成' }), event({}, 'stop'), done]);
                } else if (payload.messages.some(message => message.content === 'hold')) {
                    // Hold response headers to test both user cancellation and the existing request clock.
                } else if (payload.messages.some(message => message.content === 'drop')) {
                    send({ id, type: 'error', error: 'Fixture connection closed' });
                } else if (!payload.tools?.length) {
                    stream(id, [event({ content: '原生聊天完成' }), event({}, 'stop'), done]);
                } else {
                    const tool_calls = [{ index: 0, id: 'fixture-roll', type: 'function', function: {
                        name: 'tool_random', arguments: '{"min":1,"max":2}'
                    } }];
                    stream(id, [event({ tool_calls }), event({}, 'tool_calls'), done]);
                }
            }
        };
        listener({ isTrusted: true, source: null, data: 'rplocal-native-api-ready', ports: [native.port1] });
    };
}

async function verify(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 420, height: 860 }, serviceWorkers: 'block' });
    const webRequests = [];
    await context.addInitScript(installFiles, { skin });
    await context.addInitScript(mockAndroidChannel);
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url === 'https://default-connection.test/v1/models') {
            webRequests.push(url);
            return route.fulfill({ json: { data: [{ id: 'web-model' }] } });
        }
        if (!url.startsWith(appUrl)) return route.abort();
        const file = path.resolve(web, decodeURIComponent(new URL(url).pathname.slice('/RP-Hub/'.length)) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
        return route.fulfill({ path: file });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const boot = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showAnnouncement = false;
            qa.openSettingsSection('api');
        });
    };
    const change = site => page.evaluate(url => qa.selectApiProvider(qa.customApiProviderOptions.find(site => site.apiUrl === url)), site);
    try {
        await page.goto(appUrl);
        await boot();
        await page.evaluate(async () => {
            for (const [name, host] of [['Web', 'default-connection'], ['Android', 'native-connection']]) {
                const id = qa.createCustomApiProvider();
                qa.updateCustomApiProvider(id, 'name', name);
                qa.updateCustomApiProvider(id, 'apiUrl', 'https://' + host + '.test/v1');
                qa.settings.apiKey = 'fixture';
                await Vue.nextTick();
            }
        });
        const toggle = page.getByRole('switch', { name: '安卓原生连接', exact: true });
        assert.equal(await toggle.isChecked(), false);
        await page.locator('label').filter({ has: toggle }).click();
        await page.evaluate(() => qa.fetchModels(true));
        assert.equal(await page.evaluate(() => nativeRequests.at(-1).url), 'https://native-connection.test/v1/models');
        await change('https://default-connection.test/v1');
        assert.equal(await toggle.isChecked(), false);
        await page.evaluate(() => qa.fetchModels(true));
        assert.equal(webRequests.length, 1);
        await change('https://native-connection.test/v1');
        assert.equal(await toggle.isChecked(), true);
        await page.evaluate(() => qa.openSettingsSection('image'));
        assert.equal(await toggle.count(), 0);
        assert.equal(await page.getByText('API 提供商', { exact: true }).count(), 0);
        const advancedImage = page.locator('summary').filter({ hasText: '高级生图参数' });
        await advancedImage.waitFor();
        await page.reload();
        await boot();
        assert.equal(await toggle.isChecked(), true);
        if (skin === 'classic') {
            await page.evaluate(() => { qa.navigateWorkspace('settings'); qa.showAllSettings = true; });
            assert.equal(await toggle.count(), 1);
            await advancedImage.waitFor();
        }
        await page.locator('.chat-timeout-settings:visible label').filter({
            has: page.getByRole('switch', { name: '不设限', exact: true })
        }).click();
        await page.evaluate(async () => {
            await qa.fetchModels(true);
            const image = await RPHubAndroidApi.request('https://native-connection.test/v1/images/generations', {
                apiKey: 'fixture', body: JSON.stringify({ prompt: 'fixture' }), operation: 'image-generation'
            });
            await image.json();
        });
        assert.deepEqual(await page.evaluate(() => nativeRequests.slice(-2).map(({ url, noTimeout }) => [url, noTimeout ?? false])), [
            ['https://native-connection.test/v1/models', false],
            ['https://native-connection.test/v1/images/generations', false]
        ]);
        await page.evaluate(async () => {
            qa.characters = [{ uuid: 'native-api-test', name: 'Android API', first_mes: '', worldInfo: [], regexScripts: [] }];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            qa.settings.model = 'native-model';
            qa.settings.stream = true;
            qa.settings.activeToolAggressiveness = 'force';
            qa.memorySettings.enabled = false;
            qa.activeTools.find(tool => tool.id === 'tool_random').enabled = true;
        });
        await page.getByPlaceholder('输入消息...').fill('工具测试');
        await page.getByTitle('发送', { exact: true }).click();
        await page.waitForFunction(() => qa.chatHistory.some(message => message.content === '工具完成') && !qa.isConversationBusy);
        const posts = await page.evaluate(() => nativeRequests.filter(request => request.payload?.messages));
        assert.equal(posts.length, 2);
        assert.ok(posts.every(request => request.url === 'https://native-connection.test/v1/chat/completions' && request.payload.stream));
        assert.ok(posts.every(request => request.noTimeout === true));
        assert.ok(posts[1].payload.messages.some(message => message.role === 'tool' && message.tool_call_id === 'fixture-roll'));
        await page.evaluate(() => {
            const send = (content, signal) => RPHubApiClient.requestChatCompletion({
                url: 'https://native-connection.test/v1/chat/completions', apiKey: 'fixture', nativeConnection: true,
                stream: true, model: 'native-model', messages: [{ role: 'user', content }], signal,
                chatTimeouts: { unlimited: content === 'hold' }
            });
            const controller = new AbortController();
            const hold = send('hold', controller.signal).catch(error => error.name);
            window.testDisconnect = async () => {
                controller.abort();
                return { aborted: await hold, dropped: await send('drop').catch(error => error.message) };
            };
        });
        const findRequest = content => page.evaluate(content => nativeRequests.filter(request =>
            request.payload?.messages?.some(message => message.content === content)), content);
        await page.waitForFunction(() => nativeRequests.some(request => request.payload?.messages?.some(message => message.content === 'hold')));
        const disconnected = await page.evaluate(() => testDisconnect());
        assert.equal(disconnected.aborted, 'AbortError');
        assert.match(disconnected.dropped, /没有连上站点 native-connection\.test/);
        assert.equal((await findRequest('hold'))[0].cancelled, true);
        assert.equal((await findRequest('hold'))[0].noTimeout, true);
        assert.equal((await findRequest('drop')).length, 1);
        assert.equal((await findRequest('drop'))[0].noTimeout, undefined);
        const vectorProvider = await page.evaluate(async () => {
            const chatProvider = qa.selectedApiProvider;
            const id = qa.createCustomApiProvider();
            qa.updateCustomApiProvider(id, 'apiUrl', 'https://vector-connection.test/relay/v2');
            qa.settings.apiProviderNativeConnections[id] = true;
            qa.settings.apiKey = 'native-vector-key';
            await Vue.nextTick();
            qa.selectApiProvider(chatProvider);
            qa.activeTools.forEach(tool => { tool.enabled = false; });
            const uuid = 'native-vector-fixture';
            qa.characters.push({ uuid, name: 'Native recall', first_mes: '', worldInfo: [], regexScripts: [] });
            await RPHubStorage.replaceMemoryScopeList(uuid, [{ id: 'stored-summary', no: 1, turn: 1, classicMemory: true,
                summary: '角色已经到达城门。', sourceUserText: '请到城门。', embeddingModel: 'native-embedding-fixture',
                embeddingQ: 'AH8=', embeddingDims: 2, embeddingScale: 1 / 127, embeddingEncoding: 'int8',
                embeddingApiUrl: 'https://vector-connection.test/relay/v2/embeddings', embeddingApiIndependent: true }]);
            Object.assign(qa.memorySettings, { enabled: true, mode: 'enhanced', classicModel: '' });
            await qa.selectCharacter(qa.characters.length - 1);
            qa.navigateWorkspace('memory');
            return id;
        });
        await page.getByLabel('向量 API 站点', { exact: true }).selectOption(vectorProvider);
        await page.getByRole('button', { name: '选择向量模型', exact: true }).click();
        await page.getByRole('button', { name: 'native-embedding-fixture', exact: true }).click();
        await page.evaluate(async () => {
            qa.navigateWorkspace('chat');
            qa.userInput = '请回忆城门。';
            await Vue.nextTick();
            await qa.sendMessage();
        });
        const vector = await page.evaluate(() => nativeRequests.filter(request => request.url.startsWith('https://vector-connection.test/')));
        assert.deepEqual(vector.map(request => [request.url, request.operation, request.apiKey, request.noTimeout]), [
            ['https://vector-connection.test/relay/v2/models', undefined, 'native-vector-key', undefined],
            ['https://vector-connection.test/relay/v2/embeddings', 'memory-embedding', 'native-vector-key', undefined]
        ]);
        assert.deepEqual(vector[1].payload, { model: 'native-embedding-fixture', input: '请回忆城门。' });
        assert.deepEqual(errors, []);
        console.log(skin + ': model, vector and image deadlines kept; independent vector route, unlimited chat, tools and cancellation');
    } catch (error) {
        console.error(await page.evaluate(() => ({
            generating: qa?.isConversationBusy,
            messages: qa?.chatHistory.map(({ role, content }) => ({ role, content })),
            requests: nativeRequests?.map(({ url, payload, cancelled }) => ({ url, model: payload?.model, cancelled })),
            notifications: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent)
        })).catch(() => null), errors);
        throw error;
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { await verify(browser, 'chenyue'); await verify(browser, 'classic'); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
