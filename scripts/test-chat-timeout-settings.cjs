const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const output = process.env.RPHUB_TEST_OUTPUT_DIR;
const defaults = [300, 180, 1200];
const custom = [511, 65, 1234];

async function check(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true,
        isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
        let requests = 0;
        await context.addInitScript(installFiles, { skin });
        await context.addInitScript(() => {
            window.AndroidBridge = { copyText(text) { window.__copied = text; return true; } };
        });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin === 'https://chat.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization',
                    'access-control-allow-methods': 'GET, POST, OPTIONS' };
                if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (url.pathname.endsWith('/models')) return route.fulfill({ headers, json: { data: [{ id: 'test-chat' }] } });
                if (!url.pathname.endsWith('/chat/completions')) return route.abort();
                requests++;
                if (requests === 11) return route.fulfill({ headers, status: 504,
                    json: { error: { message: 'PRIVATE-gateway-error' } } });
                return route.fulfill({ headers, contentType: 'text/plain; private=PRIVATE-header',
                    body: 'data: {"choices":[{"delta":{"content":"PRIVATE-reply"}}]}\n\ndata: [DONE]\n\n' });
            }
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        page.setDefaultTimeout(10000);
        const section = page.locator('.chat-timeout-settings:visible');
        const inputs = section.locator('input[type=number]');
        const toggle = section.getByRole('switch', { name: '不设限', exact: true });
        const toggleLabel = section.locator('label').filter({ has: page.getByRole('switch', { name: '不设限', exact: true }) });
        const reset = section.getByRole('button', { name: '恢复默认时限' });
        const copy = section.getByRole('button', { name: '复制聊天诊断' });
        const open = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                __qa.showUserSetupModal = false;
                __qa.showAnnouncement = false;
                __qa.navigateWorkspace('settings');
            });
            if (skin === 'classic') await page.getByRole('button', { name: 'API 与模型', exact: true }).click();
            else await page.evaluate(() => __qa.openSettingsSection('api'));
            await section.waitFor();
        };
        const values = () => inputs.evaluateAll(nodes => nodes.map(input => Number(input.value)));
        const set = async list => {
            for (const [i, value] of list.entries()) {
                await inputs.nth(i).fill(String(value));
                await inputs.nth(i).press('Tab');
            }
        };
        const persisted = async (list, unlimited = false) => {
            await page.waitForFunction(([first, idle, total, unlimited]) => {
                const index = JSON.parse(__qaNativeFiles['个人数据/文件索引.json'].text);
                const saved = JSON.parse(__qaNativeFiles[index.rp_hub_settings]?.text || '{}').value;
                return saved?.chatFirstTimeoutSec === first && saved.chatIdleTimeoutSec === idle
                    && saved.chatTotalTimeoutSec === total && saved.chatTimeoutUnlimited === unlimited;
            }, [...list, unlimited]);
            await page.evaluate(() => RPLocalStore.flush());
            assert.deepEqual(await page.evaluate(async () => {
                const saved = await RPHubStorage.getStoredValue('settings');
                return [saved.chatFirstTimeoutSec, saved.chatIdleTimeoutSec, saved.chatTotalTimeoutSec, saved.chatTimeoutUnlimited];
            }), [...list, unlimited]);
        };

        await page.goto(base);
        await open();
        assert.deepEqual(await values(), defaults);
        assert.equal(await toggle.isChecked(), false);
        assert.equal(await copy.isDisabled(), true);
        assert.equal(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'Mobile timeout layout fits');
        if (output) {
            fs.mkdirSync(output, { recursive: true });
            await section.screenshot({ path: path.join(output, `chat-timeouts-${skin}.png`) });
        }
        await page.evaluate(async () => {
            const legacy = { ...__qa.settings, preservedExtension: { future: 'pass' }, chatIdleTimeoutSec: 'invalid', chatTotalTimeoutSec: 88888 };
            delete legacy.chatFirstTimeoutSec;
            delete legacy.chatTimeoutUnlimited;
            RPHubStorage.setWritesPaused(true);
            await RPHubStorage.setStoredValue('settings', legacy, { force: true });
            await RPLocalStore.flush();
        });
        await page.reload();
        await open();
        assert.deepEqual(await values(), [300, 180, 3600]);
        assert.equal(await toggle.isChecked(), false);
        await set([1, 9999, 12]);
        assert.deepEqual(await values(), [10, 1800, 30]);
        await set(['', -1, 0]);
        assert.deepEqual(await values(), defaults);
        await set([510.6, 65, 1234]);
        assert.deepEqual(await values(), custom);
        await persisted(custom);
        await toggleLabel.click();
        await persisted(custom, true);
        await page.reload();
        await open();
        if (skin === 'classic') await page.getByRole('button', { name: '全部设置', exact: true }).click();
        assert.equal(await toggle.isChecked(), true);
        assert.deepEqual(await values(), custom);
        assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(input => input.disabled)), [true, true, true]);
        assert.deepEqual(await page.evaluate(async () => (await RPHubStorage.getStoredValue('settings')).preservedExtension), { future: 'pass' });
        await toggleLabel.click();
        await persisted(custom);
        assert.deepEqual(await values(), custom);
        assert.deepEqual(await inputs.evaluateAll(nodes => nodes.map(input => input.disabled)), [false, false, false]);
        await page.evaluate(async () => {
            __qa.memorySettings.enabled = false;
            __qa.characters = [{ uuid: 'timeout-chat', name: 'PRIVATE-name', first_mes: 'PRIVATE-opening',
                worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(__qa.characters));
            await __qa.selectCharacter(0);
            Object.assign(__qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'PRIVATE-key', model: 'test-chat',
                stream: true, uiTemplateEnabled: false });
        });
        // A mislabeled event stream and a gateway rejection go through the real chat dispatch and clipboard wrapper.
        for (let i = 1; i <= 11; i++) {
            if (i === 11) {
                await open();
                await toggleLabel.click();
            }
            await page.evaluate(async n => {
                __qa.userInput = `PRIVATE-prompt-${n}`;
                await Vue.nextTick();
                await __qa.sendMessage();
            }, i);
            assert.equal(requests, i);
            if (i <= 10) assert.equal(await page.evaluate(() => __qa.chatHistory.at(-1).content), 'PRIVATE-reply');
        }
        await open();
        await copy.click();
        const copied = await page.evaluate(() => window.__copied);
        assert.doesNotMatch(copied, /PRIVATE|chat\.test|test-chat/);
        const { chatDiagnostics } = JSON.parse(copied);
        assert.equal(chatDiagnostics.length, 10);
        const success = chatDiagnostics[0];
        assert.deepEqual(success.limitsSec, { first: 511, idle: 65, total: 1234 });
        assert.equal(success.format, 'sse');
        assert.equal(success.outcome, 'success');
        assert.equal(success.httpStatus, 200);
        assert.ok(success.requestBytes > 0 && success.firstOutputMs !== null);
        assert.equal(success.transport, 'fetch');
        assert.ok(Number.isInteger(success.beforeRequestMs) && success.beforeRequestMs >= 0);
        assert.ok(Number.isInteger(success.firstTextMs) && success.firstTextMs >= success.firstOutputMs);
        assert.equal(chatDiagnostics.at(-1).httpStatus, 504);
        assert.equal(chatDiagnostics.at(-1).outcome, 'gateway-timeout');
        assert.equal(chatDiagnostics.at(-1).firstTextMs, null);
        assert.deepEqual(chatDiagnostics.at(-1).limitsSec, { first: null, idle: null, total: null });
        await reset.click();
        assert.equal(await toggle.isChecked(), false);
        assert.deepEqual(await values(), defaults);
        await persisted(defaults);
        await page.reload();
        await open();
        assert.equal(await copy.isDisabled(), true, 'No restored diagnostics');
        assert.equal(await page.evaluate(() => JSON.stringify(__qaNativeFiles).includes('chatDiagnostics')), false);
        await page.evaluate(() => __qa.openSettingsSection('image'));
        assert.equal(await section.count(), 0);
        await page.evaluate(() => __qa.openSettingsSection('api'));
        assert.deepEqual(await values(), defaults);
        assert.deepEqual(errors, []);
        console.log(`${skin}: timeout settings, persistence, 11 local requests, 10 redacted diagnostics, Android clipboard bridge OK`);
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['journal', 'classic']) await check(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
