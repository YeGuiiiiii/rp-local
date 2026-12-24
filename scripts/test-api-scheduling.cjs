const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';

// Hold the transport only. The app, Vue watchers, memory jobs, card switching and
// template triggers run unchanged. No network request is allowed off the fixture.
function installTransport() {
    const pending = [], started = [];
    const hold = options => new Promise((resolve, reject) => {
        const { type = 'embedding', signal, url, pool, chatTimeouts, onDiagnostic } = options;
        const entry = { type, url, pool, chatTimeouts, diagnostic: typeof onDiagnostic === 'function' };
        const finish = (error, result) => {
            signal?.removeEventListener('abort', abort);
            pending.splice(pending.indexOf(entry), 1);
            if (error) return reject(error);
            if (result) return resolve(result);
            resolve(type === 'embedding' ? { data: [{ index: 0, embedding: [0.6, 0.8] }] } : {
                content: type === 'ui_template' ? '[]' : 'The bell rings.', isStream: false, toolCalls: []
            });
        };
        const abort = () => finish(new DOMException('Stopped', 'AbortError'));
        started.push(entry);
        pending.push(entry);
        entry.finish = finish;
        if (signal?.aborted) abort();
        else signal?.addEventListener('abort', abort, { once: true });
    });
    window.probe = { pending, started };
    window.RPHubApiClient = { ...window.RPHubApiClient, requestChatCompletion: hold,
        requestJson: options => options.url.endsWith('/embeddings') ? hold(options) : Promise.resolve({ data: [] }) };
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    try {
        await context.addInitScript(installFiles, { persistFiles: false });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            if (url.pathname.endsWith('/api-utils.js')) return route.fulfill({ contentType: 'application/javascript',
                body: fs.readFileSync(file, 'utf8') + `\n;(${installTransport})();` });
            return route.fulfill({ path: file });
        });
        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showAnnouncement = false;
            qa.characters = ['a', 'b'].map(id => ({ uuid: 'scheduling-' + id, name: id, first_mes: '',
                worldInfo: [], regexScripts: [], uiTemplates: id === 'b' ? [] : [1, 2].map(i => ({
                    id: 'ui-' + i, name: 'Panel ' + i, enabled: true, placement: 'bottom', htmlTemplate: '<p>Panel</p>'
                })) }));
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await RPHubStorage.setScopedStoredValue('chat', 'scheduling-b', [
                { id: 'ub', role: 'user', content: 'Question B' }, { id: 'ab', role: 'assistant', content: 'Answer B' }
            ]);
            await RPHubStorage.replaceMemoryScopeList('scheduling-b', [{ id: 'm-b', no: 1, turn: 1,
                classicMemory: true, summary: 'Card B', sourceUserIds: ['ub'], sourceAssistantIds: ['ab'],
                embeddingModel: 'vector', embeddingQ: 'AwQ=', embeddingDims: 2, embeddingScale: 0.2, embeddingEncoding: 'int8' }]);
            await qa.selectCharacter(0);
            qa.chatHistory = [1, 2, 3].flatMap(i => [
                { id: 'u-' + i, role: 'user', content: 'Question ' + i },
                { id: 'a-' + i, role: 'assistant', content: 'Answer ' + i }
            ]);
            Object.assign(qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'TEST', model: 'chat', stream: false,
                uiTemplateEnabled: true, uiTemplateMainModelAnalysis: false, uiTemplateModel: 'panel',
                uiTemplateApiUrl: 'https://CHAT.test:443/another', chatFirstTimeoutSec: 42, chatIdleTimeoutSec: 66,
                chatTotalTimeoutSec: 180 });
            Object.assign(qa.memorySettings, { enabled: true, mode: 'classic', classicModel: 'summary', classicConcurrency: 3 });
            qa.activeTools.find(tool => tool.id === 'tool_random').enabled = true;
        });
        const send = async (expected = 'chat') => {
            await page.evaluate(async () => { qa.userInput = 'Hello'; await Vue.nextTick(); void qa.sendMessage(); });
            await page.waitForFunction(type => probe.pending.some(job => job.type === type), expected);
        };
        const finish = (type, fail = false) => page.evaluate(([type, fail]) => {
            probe.pending.find(job => job.type === type).finish(fail ? new Error('fixture failure') : null);
        }, [type, fail]);
        const pending = () => page.evaluate(() => probe.pending.map(job => job.type));
        await send();
        assert.deepEqual(await page.evaluate(() => probe.pending[0].chatTimeouts), { first: 42, idle: 66, total: 180, unlimited: false });
        assert.ok(await page.evaluate(() => probe.pending[0].diagnostic));
        await finish('chat');
        await page.waitForFunction(() => qa.memoryBackfillProgress.stages.some(stage => stage.total === 4)
            && probe.pending.some(job => job.type === 'ui_template'));
        assert.deepEqual(await pending(), ['ui_template'], 'Templates and automatic memory share one origin slot');
        await finish('ui_template', true);
        assert.deepEqual(await pending(), ['ui_template'], 'A rejected task releases its slot');
        await finish('ui_template');
        await page.waitForFunction(() => probe.pending.some(job => job.type === 'summary'));
        assert.deepEqual(await pending(), ['summary']);
        assert.ok(await page.evaluate(() => probe.started.slice(1).every(job => job.pool === false
            && !job.chatTimeouts && !job.diagnostic)));
        await page.evaluate(() => { void qa.updateUiTemplatesFromChat(); });
        assert.deepEqual(await pending(), ['summary', 'ui_template', 'ui_template'], 'Manual template analysis bypasses the queue');
        await finish('ui_template');
        await finish('ui_template');

        await send();
        assert.deepEqual(await pending(), ['summary', 'chat'], 'Chat bypasses a running summary without aborting it');
        await finish('summary');
        await page.waitForFunction(() => qa.memoryBackfillProgress.stages.some(stage => stage.key === 'summary' && stage.current === 1));
        assert.deepEqual(await pending(), ['chat'], 'Queued jobs wait while chat is active');
        await page.evaluate(() => {
            const toolCalls = [{ id: 'local-roll', type: 'function', function: { name: 'tool_random', arguments: '{"min":1,"max":2}' } }];
            probe.pending[0].finish(null, { content: '', isStream: false, toolCalls,
                assistantMessage: { role: 'assistant', content: null, tool_calls: toolCalls } });
        });
        await page.waitForFunction(() => probe.pending.some(job => job.type === 'tool_continuation'));
        assert.deepEqual(await pending(), ['tool_continuation'], 'No background request slips through during tool handoff');
        assert.deepEqual(await page.evaluate(() => probe.pending[0].chatTimeouts), { first: 42, idle: 66, total: 180, unlimited: false });
        assert.ok(await page.evaluate(() => probe.pending[0].diagnostic));
        await page.evaluate(() => qa.stopGeneration());
        await page.waitForFunction(() => !qa.isConversationBusy && probe.pending.some(job => job.type === 'summary'));
        assert.deepEqual(await pending(), ['summary'], 'Cancelling chat releases the queue');
        await page.evaluate(() => qa.abortBatchExtraction());
        assert.deepEqual(await pending(), [], 'Stopping the automatic batch cancels queued and running work');
        assert.equal(await page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('classic_memories', 'scheduling-a')).length),
            1, 'The earlier automatic result was committed before waiting for the next job');

        await page.evaluate(() => { void qa.startBatchMemoryExtraction(); });
        await page.waitForFunction(() => probe.pending.length >= 3);
        assert.deepEqual(await pending(), ['summary', 'summary', 'summary'], 'Manual concurrency is preserved');
        await page.evaluate(() => {
            qa.abortBatchExtraction();
            qa.showMemoryBackfillModal = false;
            qa.settings.uiTemplateEnabled = false;
            qa.memorySettings.memoryApiUrl = 'https://chat.test:9443/v1';
            qa.memorySettings.memoryApiKey = 'TEST';
        });
        await send();
        await finish('chat');
        await page.waitForFunction(() => probe.pending.some(job => job.type === 'summary'));
        await send();
        await finish('summary');
        await page.waitForFunction(() => probe.pending.some(job => job.type === 'summary'));
        assert.deepEqual(await pending(), ['chat', 'summary'], 'An independent origin keeps working during chat');
        await page.evaluate(() => qa.stopGeneration());
        await page.waitForFunction(() => !qa.isConversationBusy);
        const beforeSwitch = await page.evaluate(() => probe.started.length);
        await page.evaluate(async () => {
            await qa.selectCharacter(1);
            Object.assign(qa.memorySettings, { mode: 'enhanced', memoryApiUrl: '', embeddingModel: 'vector' });
        });
        assert.deepEqual(await pending(), []);
        assert.equal(await page.evaluate(() => probe.started.length), beforeSwitch, 'No pending job from the previous card ran');
        await send('embedding');
        assert.deepEqual(await pending(), ['embedding'], 'Required same-site recall runs while chat is busy');
        await finish('embedding');
        await page.waitForFunction(() => probe.pending.some(job => job.type === 'chat'));
        await page.evaluate(() => qa.stopGeneration());
        await page.waitForFunction(() => !qa.isConversationBusy);
        assert.deepEqual(errors, []);
        console.log('API scheduling: automatic limits, foreground priority, tool handoff, error/cancel, manual concurrency, origins, card switch and recall OK');
    } catch (error) {
        console.error(errors, await page.evaluate(() => ({ started: window.probe?.started.map(job => job.type),
            pending: window.probe?.pending.map(job => job.type), memory: window.qa?.memoryBackfillProgress,
            template: window.qa?.uiTemplateUpdateStatus, history: window.qa?.chatHistory.slice(-2).map(row => row.content),
            current: window.qa?.currentCharacter?.uuid, busy: window.qa?.isConversationBusy,
            toasts: window.qa?.toasts.map(toast => toast.message) })));
        throw error;
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
