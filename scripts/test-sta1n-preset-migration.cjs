const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';
const newOrigin = 'https://cdn.sta1n.cn';
const newUrl = newOrigin + '/v1';
const oldUrl = 'https://sta1n.ai/v1';
const savedKey = 'fixture-sta1n-key';
const model = 'fixture-balanced';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const requests = [];
        await context.addInitScript(installFiles, { persistFiles: false });
        await context.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.origin === newOrigin || url.origin === new URL(oldUrl).origin) {
                const headers = { 'access-control-allow-origin': new URL(site).origin,
                    'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'authorization,content-type' };
                if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
                const payload = { origin: url.origin, path: url.pathname, auth: request.headers().authorization };
                if (url.pathname === '/v1/models') {
                    requests.push(payload);
                    return route.fulfill({ headers, json: { data: [{ id: model }] } });
                }
                if (url.pathname === '/v1/chat/completions') {
                    requests.push({ ...payload, model: request.postDataJSON().model });
                    return route.fulfill({ headers, json: { choices: [{ message: { content: '迁移后的回复' } }] } });
                }
                return route.abort();
            }
            if (!url.href.startsWith(site)) return route.abort();
            const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html';
            const file = path.resolve(web, relative);
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
            return route.fulfill({ path: file });
        });

        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
                qa.showUserSetupModal = false;
                qa.showAnnouncement = false;
                qa.autoBackupConfig.enabled = false;
            });
        };
        const connection = () => page.evaluate(() => [qa.settings.apiProviderId, qa.settings.apiUrl, qa.settings.apiKey]);
        const restore = async fixture => {
            await page.evaluate(async ({ settings, memory }) => {
                await RPHubStorage.setStoredValue('settings', settings);
                if (memory) await RPHubStorage.setStoredValue('memory_settings', memory);
            }, fixture);
            await page.reload();
            await ready();
        };

        await page.goto(site);
        await ready();
        assert.deepEqual(await connection(), ['sta1n', newUrl, '']);
        for (const skin of ['vampire', 'classic']) {
            await page.evaluate(skin => {
                RPThemePacks.set(skin);
                qa.openSettingsSection('api');
            }, skin);
            const link = page.getByRole('link', { name: '获取API', exact: true }).first();
            await link.waitFor();
            assert.equal(await link.getAttribute('href'), newOrigin + '/keys');
        }

        const activeSlots = { qualityModel: 'fixture-quality', balancedModel: model, fastModel: 'fixture-fast',
            slot4Model: 'fixture-slot-four', slot5Model: 'fixture-slot-five' };
        const slots = { ...activeSlots, mode: 'balanced' };
        await restore({ settings: { apiProviderId: 'sta1n', apiUrl: oldUrl, apiKey: savedKey, model,
            ...activeSlots, apiProviderKeys: { sta1n: savedKey }, apiProviderModels: { sta1n: slots }, activeToolProviderId: 'sta1n',
            activeToolModel: 'fixture-tool', apiProviderNativeConnections: { sta1n: true }, stream: false },
            memory: { enabled: false, memoryApiProviderId: 'sta1n' } });
        assert.deepEqual(await connection(), ['sta1n', newUrl, savedKey]);
        const state = await page.evaluate(() => ({
            slots: RPHubStorage.cloneForStorage(qa.settings.apiProviderModels.sta1n),
            native: qa.settings.apiProviderNativeConnections.sta1n,
            toolModel: qa.settings.activeToolModel,
            channels: [qa.settings.activeToolProviderId, qa.memorySettings.memoryApiProviderId].map(id => {
                const { url, key } = qa.resolveChannelApi(id);
                return [url, key];
            })
        }));
        assert.deepEqual(state, { slots, native: true, toolModel: 'fixture-tool', channels: [[newUrl, savedKey], [newUrl, savedKey]] });

        const nativeTarget = await page.evaluate(async () => {
            const bridge = window.RPHubAndroidApi;
            let target;
            window.RPHubAndroidApi = { ...bridge, request: async (url, { apiKey }) => {
                target = [url, apiKey];
                return Response.json({ data: [] });
            } };
            try {
                await qa.fetchModels(true);
                return target;
            } finally { window.RPHubAndroidApi = bridge; }
        });
        assert.deepEqual(nativeTarget, [newUrl + '/models', savedKey]);

        await page.evaluate(async () => {
            qa.settings.apiProviderNativeConnections.sta1n = false;
            qa.openSettingsSection('api');
            await qa.fetchModels(true);
            qa.openModelSelector('qualityModel');
        });
        await page.getByRole('dialog', { name: '选择模型' }).getByText(model, { exact: true }).waitFor();
        await page.evaluate(async () => {
            qa.showModelSelector = false;
            qa.user.name = '接口测试';
            qa.characters = [{ uuid: 'sta1n-fixture-card', name: '测试卡', first_mes: '开场白', worldInfo: [] }];
            await qa.selectCharacter(0);
            for (const tool of qa.activeTools) tool.enabled = false;
            qa.userInput = '连接测试';
            await Vue.nextTick();
            await qa.sendMessage();
        });
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1)?.content), '迁移后的回复');
        const auth = 'Bearer ' + savedKey;
        assert.deepEqual(requests.slice(-2), [
            { origin: newOrigin, path: '/v1/models', auth },
            { origin: newOrigin, path: '/v1/chat/completions', auth, model }
        ]);

        await restore({ settings: { apiUrl: oldUrl + '/', apiKey: savedKey, model } });
        assert.deepEqual(await connection(), ['sta1n', newUrl, savedKey]);
        const custom = 'custom-site-user';
        await restore({ settings: { apiProviderId: custom, apiUrl: oldUrl, apiKey: 'fixture-custom-key',
            customApiProviders: [{ id: custom, name: '自定义站点', apiUrl: oldUrl }], apiProviderKeys: { [custom]: 'fixture-custom-key' } } });
        assert.deepEqual(await connection(), [custom, oldUrl, 'fixture-custom-key']);
        assert.equal(await page.evaluate(() => qa.resolveChannelApi('deepseek').url), 'https://api.deepseek.com/v1');
        assert.deepEqual(errors, []);
        console.log('PASS: current and legacy STA1N presets, key links, saved models and channel bindings, model list, chat, custom and other sites');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
