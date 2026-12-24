const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const app = 'https://sta1n156.github.io/RP-Hub/';
const summaryHost = 'summary.memory.test';
const vectorHost = 'vector.memory.test';
const chatHost = 'chat.memory.test';
const model = 'text-embedding-fixture';
const scope = 'memory-site-fixture';
const cors = { 'access-control-allow-origin': new URL(app).origin, 'access-control-allow-headers': 'authorization,content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS' };
const poll = async (check, message) => {
    const until = Date.now() + 8000;
    do {
        if (await check()) return;
        await new Promise(resolve => setTimeout(resolve, 30));
    } while (Date.now() < until);
    assert.fail(message);
};

async function verify(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 320, height: 760 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const requests = [], errors = [];
    let pauseVector = false, releaseVector, vectorListUnavailable = false;
    page.on('pageerror', error => errors.push(error.message));
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '99999999'));
    await context.route('**/*', async route => {
        const request = route.request();
        const { hostname, pathname, href } = new URL(request.url());
        if ([summaryHost, vectorHost, chatHost, 'unset.memory.test'].includes(hostname)) {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
            const body = request.postDataJSON();
            requests.push({ host: hostname, path: pathname, key: request.headers().authorization, body });
            const reply = json => route.fulfill({ headers: cors, json });
            if (pathname.endsWith('/models')) {
                if (hostname === vectorHost && vectorListUnavailable) return route.fulfill({ headers: cors, status: 404 });
                return reply({ data: [model, 'summary-fixture',
                    ...(hostname === vectorHost ? ['BAAI/bge-m3', 'BAAI/bge-reranker-v2-m3'] : [])].map(id => ({ id })) });
            }
            if (pathname.endsWith('/embeddings')) {
                if (pauseVector && hostname === vectorHost) {
                    await new Promise(resolve => { releaseVector = resolve; });
                    return route.abort().catch(() => {});
                }
                const inputs = Array.isArray(body.input) ? body.input : [body.input];
                return reply({ data: inputs.map((_, index) => ({ index, embedding: hostname === vectorHost ? [0, 1] : [1, 0] })) });
            }
            if (pathname.endsWith('/chat/completions')) {
                return reply({ choices: [{ index: 0, message: { role: 'assistant', content: hostname === summaryHost
                    ? '角色在旧钟楼等候旅人。' : '好，我们在钟楼见。' }, finish_reason: 'stop' }] });
            }
            return route.abort();
        }
        if (!href.startsWith(app)) return route.abort();
        const file = path.resolve(web, decodeURIComponent(pathname.slice('/RP-Hub/'.length)) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
        return route.fulfill({ path: file });
    });
    async function ready() {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.autoBackupConfig.enabled = false;
        });
    }
    const provider = page.getByLabel('向量 API 站点', { exact: true });
    const picker = page.getByRole('dialog', { name: '选择向量模型', exact: true });
    const openChooser = () => page.getByRole('button', { name: '选择向量模型', exact: true }).click();
    const choose = id => picker.getByRole('button', { name: id, exact: true }).click();
    const openMemory = () => page.evaluate(() => qa.navigateWorkspace('memory'));
    const saved = () => page.evaluate(scope => RPHubStorage.getScopedStoredValue('classic_memories', scope), scope);
    const savedConfig = () => page.evaluate(async () => {
        const value = await RPHubStorage.getStoredValue('memory_settings');
        return [value?.embeddingApiProviderId, value?.embeddingModel];
    });
    const routeKey = req => [req.host, req.path, req.key];
    const embeddings = from => requests.slice(from).filter(req => req.path.endsWith('/embeddings'));
    const backfill = () => page.evaluate(async () => {
        await qa.startBatchMemoryExtraction();
        qa.showMemoryBackfillModal = false;
        return qa.memoryBackfillProgress.status;
    });
    const send = text => page.evaluate(async input => {
        qa.navigateWorkspace('chat');
        qa.userInput = input;
        await Vue.nextTick();
        await qa.sendMessage();
    }, text);
    try {
        await page.goto(app);
        await ready();
        const ids = await page.evaluate(async ({ chatHost, summaryHost, vectorHost, scope, skin }) => {
            RPThemePacks.set(skin);
            qa.user.name = '测试用户';
            const add = async (name, url, key) => {
                const id = qa.createCustomApiProvider();
                qa.updateCustomApiProvider(id, 'name', name);
                qa.updateCustomApiProvider(id, 'apiUrl', url);
                qa.settings.apiKey = key;
                await Vue.nextTick();
                return id;
            };
            const chat = await add('聊天站', 'https://' + chatHost, 'chat-fixture');
            const summary = await add('总结站', 'https://' + summaryHost + '/v1', 'summary-fixture');
            const vector = await add('向量站', 'https://' + vectorHost + '/relay/v2/embeddings/', 'vector-fixture');
            const unset = await add('未填密钥站', 'https://unset.memory.test/v1', '');
            qa.selectApiProvider(qa.customApiProviderOptions.find(site => site.id === chat));
            Object.assign(qa.settings, { model: 'chat-fixture-model', stream: false, uiTemplateEnabled: false });
            qa.characters = [{ uuid: scope, name: '向量测试卡', first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            qa.chatHistory = [{ id: 'u-1', role: 'user', content: '第一轮约在旧钟楼见面。' },
                { id: 'a-1', role: 'assistant', content: '我会等你。', shouldAnimate: false }];
            Object.assign(qa.memorySettings, { enabled: true, mode: 'classic', classicModel: 'summary-fixture', memoryApiProviderId: summary });
            return { chat, summary, vector, unset };
        }, { chatHost, summaryHost, vectorHost, scope, skin });
        await openMemory();
        assert.equal(await provider.count(), 0);
        await page.getByRole('button', { name: '切换到增强模式', exact: true }).click();
        assert.equal(await provider.inputValue(), '');
        assert.ok(await provider.evaluate(node => node.getBoundingClientRect().right <= innerWidth));
        await openChooser();
        await choose(model);
        assert.deepEqual(routeKey(requests.at(-1)), [summaryHost, '/v1/models', 'Bearer summary-fixture']);
        const beforeLegacy = requests.length;
        assert.equal(await backfill(), 'done');
        assert.ok(requests.slice(beforeLegacy).some(req => req.path.endsWith('/chat/completions') && req.host === summaryHost));
        assert.deepEqual(embeddings(beforeLegacy).map(routeKey), [[summaryHost, '/v1/embeddings', 'Bearer summary-fixture']]);
        assert.equal((await saved())[0].embeddingApiUrl, `https://${summaryHost}/v1/embeddings`);

        await provider.selectOption(ids.vector);
        await openChooser();
        await picker.getByRole('button', { name: 'BAAI/bge-m3', exact: true }).waitFor();
        assert.equal(await picker.getByRole('button', { name: /summary-fixture|reranker/ }).count(), 0);
        assert.deepEqual(routeKey(requests.at(-1)), [vectorHost, '/relay/v2/models', 'Bearer vector-fixture']);
        await picker.getByRole('textbox', { name: '搜索模型' }).fill(' vendor/opaque-model-id ');
        await picker.getByRole('button', { name: '使用此模型 ID' }).click();
        assert.equal(await page.evaluate(() => qa.memorySettings.embeddingModel), 'vendor/opaque-model-id');
        await openChooser();
        await choose(model);
        assert.deepEqual(await page.evaluate(() => [qa.settings.apiProviderId, qa.memorySettings.memoryApiProviderId]), [ids.chat, ids.summary]);

        const beforeSend = requests.length;
        await send('第二轮向量只发给独立站。');
        await page.waitForFunction(() => qa.memoryBackfillProgress.status === 'done' && !qa.isActiveBatchExtracting);
        const fromSend = requests.slice(beforeSend);
        assert.deepEqual(fromSend[0] && routeKey(fromSend[0]), [chatHost, '/v1/chat/completions', 'Bearer chat-fixture'],
            'A legacy vector from the other site cannot trigger a recall request, even with the same model ID');
        assert.ok(fromSend.some(req => req.host === summaryHost && req.key === 'Bearer summary-fixture' && req.body?.model === 'summary-fixture'));
        assert.deepEqual(embeddings(beforeSend).map(routeKey), [[vectorHost, '/relay/v2/embeddings', 'Bearer vector-fixture']]);
        assert.match(embeddings(beforeSend)[0].body.input, /第二轮向量/);
        assert.deepEqual((await saved()).map(memory => [memory.turn, new URL(memory.embeddingApiUrl).hostname]), [[1, summaryHost], [2, vectorHost]]);

        await openMemory();
        const beforeRebuild = requests.length;
        assert.equal(await backfill(), 'done');
        assert.equal(embeddings(beforeRebuild).length, 1);
        assert.match(embeddings(beforeRebuild)[0].body.input, /第一轮约在旧钟楼/);
        assert.ok((await saved()).every(memory => memory.embeddingApiIndependent && memory.embeddingApiUrl === `https://${vectorHost}/relay/v2/embeddings`));
        const beforeRecall = requests.length;
        await send('第三轮需要召回。');
        await page.waitForFunction(() => qa.memoryBackfillProgress.status === 'done' && !qa.isActiveBatchExtracting);
        assert.deepEqual(requests.slice(beforeRecall, beforeRecall + 2).map(routeKey), [
            [vectorHost, '/relay/v2/embeddings', 'Bearer vector-fixture'], [chatHost, '/v1/chat/completions', 'Bearer chat-fixture']]);
        assert.equal(requests[beforeRecall].body.input, '第三轮需要召回。');
        assert.ok(requests[beforeRecall + 1].body.messages.some(message => message.role === 'user'
            && message.content.includes('<enhanced_memory_recall>') && message.content.includes('第一轮约在旧钟楼')),
        'The dedicated site result recalls the rebuilt first turn into the chat request');

        await openMemory();
        await provider.selectOption(ids.unset);
        await page.getByText('请到「API 与模型」填写独立向量站的 API Key。', { exact: true }).waitFor();
        const beforeInvalid = requests.length;
        assert.equal(await backfill(), 'error');
        assert.equal(requests.length, beforeInvalid, 'A missing key cannot borrow another station or key');
        await page.evaluate(id => qa.removeCustomApiProvider(id), ids.unset);
        assert.equal(await provider.locator('option:checked').textContent(), '原向量站点已移除');
        assert.equal(await backfill(), 'error');
        assert.equal(requests.length, beforeInvalid, 'A deleted site does not silently fall back');

        await provider.selectOption(ids.vector);
        await page.evaluate(() => qa.chatHistory.push({ id: 'u-4', role: 'user', content: '第四轮模拟向量未返回。' },
            { id: 'a-4', role: 'assistant', content: '请稍等。', shouldAnimate: false }));
        pauseVector = true;
        await page.evaluate(() => { void qa.startBatchMemoryExtraction(); });
        await poll(() => releaseVector, 'The request at the old site is in flight');
        await page.evaluate(() => { qa.memorySettings.embeddingApiProviderId = ''; });
        await page.waitForFunction(() => qa.memoryBackfillProgress.status === 'stopped');
        releaseVector(); pauseVector = false;
        await page.evaluate(() => { qa.showMemoryBackfillModal = false; });
        assert.equal((await saved()).find(memory => memory.turn === 4).embeddingQ, undefined);
        const beforeFollow = requests.length;
        await send('第五轮切回跟随站。');
        await page.waitForFunction(() => qa.memoryBackfillProgress.status === 'done' && !qa.isActiveBatchExtracting);
        assert.equal(requests[beforeFollow].host, chatHost, 'Independently generated vectors are also isolated when switching back');
        assert.ok(embeddings(beforeFollow).every(req => req.host === summaryHost));

        await openMemory();
        vectorListUnavailable = true;
        await provider.selectOption(ids.vector);
        const reopenModel = 'vendor/reopen-embedding';
        await openChooser();
        await picker.getByText('未找到匹配的向量模型，可手动输入模型 ID。', { exact: true }).waitFor();
        await picker.getByRole('textbox', { name: '搜索模型' }).fill(reopenModel);
        await picker.getByRole('button', { name: '使用此模型 ID' }).click();
        assert.equal(await page.evaluate(() => qa.memorySettings.embeddingApiProviderId), ids.vector);
        await poll(async () => JSON.stringify(await savedConfig()) === JSON.stringify([ids.vector, reopenModel]),
            'The new vector site and model must reach storage before reloading');
        await page.reload();
        await ready();
        await openMemory();
        assert.deepEqual({ shown: await provider.inputValue(), ...await page.evaluate(async () => ({
            selected: qa.memorySettings.embeddingApiProviderId, model: qa.memorySettings.embeddingModel,
            stored: (await RPHubStorage.getStoredValue('memory_settings'))?.embeddingApiProviderId
        })) }, { shown: ids.vector, selected: ids.vector, model: reopenModel, stored: ids.vector });
        assert.deepEqual(errors, []);
        console.log(`PASS ${skin}: legacy and independent routing, manual model, switch/cancel/recall, missing key, persistence`);
    } finally {
        releaseVector?.();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { for (const skin of ['vampire', 'classic']) await verify(browser, skin); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
