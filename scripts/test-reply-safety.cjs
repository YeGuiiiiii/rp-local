// 重新生成失败要保住旧回复；写到一半被关也要留下正文；没写完要说明；密钥不能发给别的站点。
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');

const fakeSites = () => {
    const original = window.fetch, encoder = new TextEncoder();
    window.sent = [];
    window.reply = { parts: ['好。'] };
    window.fetch = async (input, init = {}) => {
        const url = String(input?.url || input);
        if (!url.startsWith('https://') || url.startsWith(location.origin)) return original(input, init);
        sent.push({ host: new URL(url).host, path: new URL(url).pathname, key: new Headers(init.headers || {}).get('authorization') });
        if (!url.endsWith('/chat/completions')) return new Response(JSON.stringify({ data: [{ id: 'fixture-model' }] }), { headers: { 'Content-Type': 'application/json' } });
        const { status = 200, body, html, parts = [], finish, fail, done = true, delay = 20, reasoning } = window.reply;
        if (html) return new Response(html, { status, headers: { 'Content-Type': 'text/html' } });
        if (body) return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
        const event = value => encoder.encode('data: ' + JSON.stringify(value) + '\n\n');
        return new Response(new ReadableStream({ async start(controller) {
            init.signal?.addEventListener('abort', () => { try { controller.error(new DOMException('Aborted', 'AbortError')); } catch (_) {} });
            try {
                if (reasoning) controller.enqueue(event({ choices: [{ delta: { reasoning_content: reasoning } }] }));
                for (const content of parts) {
                    controller.enqueue(event({ choices: [{ delta: { content } }] }));
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
                if (finish) controller.enqueue(event({ choices: [{ delta: {}, finish_reason: finish }] }));
                if (fail) { controller.error(new TypeError('network error')); return; }
                if (done) controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                controller.close();
            } catch (_) {}
        } }), { headers: { 'Content-Type': 'text/event-stream' } });
    };
};
const prepare = page => page.evaluate(async () => {
    Object.assign(qa.settings, { apiUrl: 'https://chat.invalid/v1', apiKey: 'chat-key', model: 'fixture', stream: true });
    // Wait for the request to start first: confirming a dialog only begins it on a later frame.
    window.idle = async () => {
        const deadline = performance.now() + 4000;
        while (sent.filter(item => item.path.endsWith('/chat/completions')).length === window.baseline && performance.now() < deadline) await wait(20);
        while (qa.isConversationBusy) await wait(30);
        await wait(150);
    };
    window.arm = next => { window.reply = next; window.baseline = sent.filter(item => item.path.endsWith('/chat/completions')).length; };
    window.say = async (text, next) => { arm(next); qa.userInput = text; await wait(120); void qa.sendMessage(); await idle(); };
    window.until = async (check, limit = 8000) => {
        const deadline = performance.now() + limit;
        while (!check()) { if (performance.now() > deadline) throw new Error('等待超时：' + check); await wait(30); }
    };
    window.press = text => [...document.querySelectorAll('button')].find(button => button.offsetParent && button.textContent.trim() === text).click();
    window.regenerate = async (next, index = qa.chatHistory.length - 1) => {
        arm(next);
        void qa.regenerateMessage(index);
        await wait(80);
        press('确认');
        await idle();
    };
    window.last = () => qa.chatHistory.at(-1);
});
const seed = async page => {
    await page.evaluate(async () => {
        qa.characters = [{ uuid: 'main', name: '测试卡', first_mes: '开场', worldInfo: [], regexScripts: [], uiTemplates: [] }];
        await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
        await qa.selectCharacter(0);
        qa.currentView = 'chat';
    });
    await prepare(page);
};

async function regeneration(browser) {
    const context = await newContext(browser, { init: [fakeSites] });
    try {
        let page = await openApp(context);
        await seed(page);
        const good = '这是原来那条好的回复。';
        await page.evaluate(good => say('来一条', { parts: [good] }), good);
        for (const reply of [{ status: 429, body: { error: { message: 'rate limit' } } }, { fail: true }]) {
            const result = await page.evaluate(async reply => { await regenerate(reply); return { text: last().content, bar: qa.replyRestore?.text, held: qa.chatHistory.some(row => row.replacedReply) }; }, reply);
            assert.equal(result.text, good);
            assert.match(result.bar, /已换回原来的回复/);
            assert.equal(result.held, false);
        }
        await page.evaluate(() => regenerate({ parts: ['新的写了一点，'], fail: true }));
        assert.equal(await page.evaluate(() => last().content), '新的写了一点，');
        await page.getByRole('button', { name: '换回原来的回复' }).click();
        await page.waitForFunction(good => last().content === good && !qa.replyRestore, good);
        assert.equal((await page.evaluate(() => RPHubStorage.getScopedStoredValue('chat', 'main'))).at(-1).content, good);
        const replaced = await page.evaluate(async () => { await regenerate({ parts: ['全新的完整回复。'] }); return { text: last().content, bar: qa.replyRestore, held: qa.chatHistory.some(row => row.replacedReply) }; });
        assert.deepEqual(replaced, { text: '全新的完整回复。', bar: null, held: false });

        // The app is killed while the replacement is still being written.
        await page.evaluate(async () => {
            window.reply = { parts: Array(400).fill('还在写。'), delay: 50 };
            void qa.regenerateMessage(qa.chatHistory.length - 1);
            await wait(80);
            press('确认');
            await wait(6500);
        });
        await page.close();
        page = await openApp(context);
        const reopened = await page.evaluate(() => ({ text: qa.chatHistory.at(-1).content, error: qa.chatHistory.at(-1).responseError, bar: qa.replyRestore?.canRestore }));
        assert.ok(reopened.text.length > 200, 'text received before the kill is kept: ' + reopened.text.length);
        assert.match(reopened.error, /写到一半时软件被关闭/);
        assert.equal(reopened.bar, true);
        await page.evaluate(() => qa.restoreReplacedReply());
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), '全新的完整回复。');
        assert.deepEqual(page.errors, []);
        console.log('PASS regeneration keeps the previous reply through failures, partial replies and an app kill');
    } finally { await context.close(); }
}

// 从较早的一条重新生成：没写成时，后面的消息连同还没展开的界面面板都要原样回来；太大留不下时先问玩家。
async function earlierReply(browser) {
    const context = await newContext(browser, { init: [fakeSites] });
    try {
        let page = await openApp(context);
        await seed(page);
        await page.evaluate(async () => {
            const panel = i => '<div>面板' + i + '</div><!-- ' + '面'.repeat(60000) + ' -->';
            await RPHubStorage.setScopedStoredValue('chat', 'main', Array.from({ length: 80 }, (_, i) => i % 2
                ? { id: 'row' + i, role: 'assistant', content: '回复' + i + '。', shouldAnimate: false, uiTemplateBlocks: { top: [], bottom: [panel(i)] } }
                : { id: 'row' + i, role: 'user', content: '提问' + i }));
            await RPLocalStore.flush();
        });
        await page.close();
        page = await openApp(context);
        await page.waitForFunction(() => qa.chatHistory.length === 80);
        await prepare(page);
        await page.evaluate(() => { window.stored = async () => (await RPHubStorage.getScopedStoredValue('chat', 'main')).map(row => [row.id, row.content, row.uiTemplateBlocks?.bottom[0].length, row.uiTemplateBlocks?.bottom[0].slice(0, 16)].join('|')); });
        const before = await page.evaluate(() => stored());
        assert.ok(await page.evaluate(() => qa.chatHistory.slice(41, 60).some(row => row.uiTemplateBlocks && RPHubStorage.isPendingChatPanel(row.uiTemplateBlocks))), 'older panels are still waiting to be read');
        const asked = await page.evaluate(async () => {
            void qa.regenerateMessage(41);
            await wait(80);
            const text = qa.confirmMessage;
            press('取消');
            await wait(80);
            await regenerate({ status: 429, body: { error: { message: 'rate limit' } } }, 41);
            return { text, bar: qa.replyRestore?.text };
        });
        assert.match(asked.text, /它后面的 38 条消息也会一起去掉/);
        assert.match(asked.bar, /已换回原来的回复/);
        assert.deepEqual(await page.evaluate(() => stored()), before, 'every later message and its panel is back');
        const refused = await page.evaluate(async () => {
            const requests = sent.length;
            void qa.regenerateMessage(1);
            await wait(80);
            press('确认');
            await until(() => /内容太多/.test(document.body.innerText));
            await wait(300); // the first dialog is still fading out
            press('取消');
            await until(() => !qa.isConversationBusy);
            return sent.length - requests;
        });
        assert.equal(refused, 0);
        assert.deepEqual(await page.evaluate(() => stored()), before, 'nothing changes until the player agrees');
        await page.evaluate(async () => {
            arm({ parts: ['从头再来。'] });
            void qa.regenerateMessage(1);
            await wait(80);
            press('确认');
            await until(() => /内容太多/.test(document.body.innerText));
            press('仍然继续');
            await idle();
        });
        assert.deepEqual(await page.evaluate(() => qa.chatHistory.map(row => row.content)), ['提问0', '从头再来。']);
        assert.deepEqual(page.errors, []);
        console.log('PASS regenerating an earlier reply brings later messages and panels back');
    } finally { await context.close(); }
}

async function explanations(browser) {
    const context = await newContext(browser, { init: [fakeSites] });
    try {
        const page = await openApp(context);
        await seed(page);
        const notice = reply => page.evaluate(async reply => { await say('说', reply); return last().replyNotice || ''; }, reply);
        assert.match(await notice({ parts: ['她推开门，看见'], finish: 'length' }), /长度上限/);
        assert.match(await notice({ parts: ['她伸手去拿'], done: false }), /可能不完整/);
        assert.match(await notice({ reasoning: '想了很久', finish: 'stop' }), /没有写正文/);
        assert.match(await notice({ reasoning: '想了很久', finish: 'length' }), /被思考过程用完/);
        assert.equal(await notice({ parts: ['她笑了。'], done: false }), '', 'a finished sentence without markers is not a warning');
        assert.equal(await notice({ parts: ['好的'], finish: 'stop' }), '');
        const failure = reply => page.evaluate(async reply => { await say('说', reply); return last().content; }, reply);
        for (const [reply, title, detail] of [
            [{ status: 401, body: { error: { message: 'Incorrect API key' } } }, '密钥无效或没有填写', 'Incorrect API key'],
            [{ status: 404, body: { error: { message: 'The model `x` does not exist' } } }, '站点上没有这个模型', 'does not exist'],
            [{ status: 400, body: { error: { message: 'maximum context length is 8192' } } }, '内容超过了这个模型能处理的长度', '8192'],
            [{ body: { error: { message: '余额不足' } } }, '账户余额或额度不足', '余额不足'],
            [{ status: 200, html: '<!doctype html><title>Welcome</title>' }, '站点返回的是网页', 'Welcome'],
            [{ status: 403, html: '<!doctype html><title>Just a moment...</title>' }, '防护页', 'Just a moment'],
            [{ parts: [] , finish: 'stop' }, '一个字都没有写', '']
        ]) {
            const text = await failure(reply);
            assert.ok(text.includes(title) && text.includes(detail), JSON.stringify(text));
            assert.doesNotMatch(text, /Unexpected token|API Error/);
        }
        const before = await page.evaluate(() => sent.length);
        const badKey = await page.evaluate(async () => { qa.settings.apiKey = 'sk-密钥'; qa.userInput = '说'; await wait(120); await qa.sendMessage(); qa.settings.apiKey = 'chat-key'; return last().content; });
        assert.match(badKey, /第 4 个，“密”/);
        assert.equal(await page.evaluate(() => sent.length), before, 'an unusable key is reported without sending anything');
        console.log('PASS unfinished replies and request failures are explained in Chinese');

        const provider = await page.evaluate(() => qa.apiProviderOptions.find(item => new URL(item.apiUrl).host === 'api.deepseek.com').id);
        const routed = await page.evaluate(async provider => {
            sent.length = 0;
            Object.assign(qa.memorySettings, { memoryApiProviderId: provider, classicModel: 'summary' });
            qa.settings.uiTemplateProviderId = provider;
            await qa.fetchMemoryModels(true);
            await qa.fetchUiTemplateModels(true);
            const refused = { requests: sent.filter(item => item.host === 'api.deepseek.com').length, notes: qa.toasts.map(item => item.message).join('\n') };
            qa.settings.apiProviderKeys = { ...qa.settings.apiProviderKeys, [provider]: 'own-key' };
            await qa.fetchMemoryModels(true);
            return { ...refused, own: sent.filter(item => item.host === 'api.deepseek.com').map(item => item.key), leaked: sent.some(item => item.host !== 'chat.invalid' && item.key === 'Bearer chat-key') };
        }, provider);
        assert.equal(routed.requests, 0, 'the chat key is never lent to another site');
        assert.match(routed.notes, /还没有填密钥/);
        assert.deepEqual(routed.own, ['Bearer own-key']);
        assert.equal(routed.leaked, false);
        assert.deepEqual(page.errors, []);
        console.log('PASS memory and template sites only use their own key');
    } finally { await context.close(); }
}

async function drafts(browser) {
    const context = await newContext(browser, { init: [fakeSites] });
    try {
        let page = await openApp(context);
        await seed(page);
        await page.evaluate(async () => { await say('你好', { parts: ['你好。'] }); });
        await page.locator('.island-input').fill('还没发出去的一段话');
        await page.waitForTimeout(1500);
        await page.close();
        page = await openApp(context);
        await page.waitForFunction(() => qa.userInput === '还没发出去的一段话');
        await prepare(page);
        await page.evaluate(async () => { arm({ parts: ['收到。'] }); void qa.sendMessage(); await idle(); await wait(1400); });
        assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('rp-draft::')).length), 0, 'a sent draft is not offered again');
        console.log('PASS unsent text survives closing the app');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { await Promise.all([regeneration(browser), earlierReply(browser), explanations(browser), drafts(browser)]); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
