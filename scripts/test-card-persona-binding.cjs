const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(__dirname, '../web'));
const app = 'https://sta1n156.github.io/RP-Hub/';

async function run(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(installFiles, { skin });
    const page = await context.newPage();
    const prompts = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
        const request = route.request();
        if (request.url().startsWith('https://chat.test/')) {
            const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
                'access-control-allow-methods': 'GET,POST,OPTIONS' };
            if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
            if (request.method() === 'GET') return route.fulfill({ headers, json: { data: [] } });
            prompts.push(request.postDataJSON().messages.map(message => message.content).join(' '));
            return route.fulfill({ headers, json: { choices: [{ message: { content: '收到' } }] } });
        }
        if (!request.url().startsWith(app)) return route.abort();
        const name = decodeURIComponent(new URL(request.url()).pathname.slice('/RP-Hub/'.length));
        const file = path.resolve(web, name || 'index.html');
        return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
            ? route.fulfill({ path: file }) : route.abort();
    });

    const binding = page.getByRole('combobox', { name: '角色卡人设绑定' });
    const current = () => page.evaluate(() => [qa.currentCharacter.uuid, qa.user.uuid, qa.user.person]);
    const enter = async index => assert.equal(await page.evaluate(index => qa.selectCharacter(index), index), true);
    const openPersona = () => page.evaluate(() => qa.openSettingsSection('persona'));
    async function ready() {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = qa.showAnnouncement = qa.memorySettings.enabled = false;
            Object.assign(qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'TEST', model: 'test', stream: false });
        });
    }
    async function send(expected, excluded) {
        const before = prompts.length;
        await page.evaluate(async () => {
            qa.navigateWorkspace('chat');
            qa.userInput = '继续对话';
            await Vue.nextTick();
            await qa.sendMessage();
        });
        assert.equal(prompts.length, before + 1);
        for (const marker of expected) assert.ok(prompts.at(-1).includes(marker), marker);
        for (const marker of excluded) assert.ok(!prompts.at(-1).includes(marker), marker);
    }

    try {
        await page.goto(app);
        await ready();
        await openPersona();
        assert.equal(await binding.count(), 0);
        await page.evaluate(async () => {
            const cards = ['a', 'b', 'c'].map(id => ({ uuid: 'card-' + id, name: '同名测试卡',
                first_mes: '欢迎，{{user}}。', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            const profiles = [
                { uuid: 'player-default', name: '行客', description: 'default-persona', person: 'second' },
                { uuid: 'player-a', name: '靛青', description: 'azure-persona', preferences: 'azure-preference',
                    person: 'second', extension: { keep: true } },
                { uuid: 'player-b', name: '赤松', description: 'pine-persona', preferences: 'pine-preference', person: 'third' }
            ];
            await qa.saveConfigNow();
            await RPHubStorage.setStoredValue('characters', cards);
            await RPHubStorage.setStoredValue('user_profiles', profiles);
            await RPHubStorage.setStoredValue('user', profiles[0]);
            await RPHubStorage.setStoredValue('active_profile_id', profiles[0].uuid);
        });
        await page.reload();
        await ready();
        await enter(0);
        assert.deepEqual(await current(), ['card-a', 'player-default', 'second']);
        await openPersona();
        assert.equal(await binding.inputValue(), '');
        await binding.selectOption('player-a');
        assert.deepEqual(await current(), ['card-a', 'player-a', 'second']);
        await send(['Name: 靛青', 'azure-persona', 'azure-preference', '欢迎，靛青'], ['pine-persona', 'default-persona']);

        await enter(1);
        assert.deepEqual(await current(), ['card-b', 'player-default', 'second']);
        await openPersona();
        await binding.selectOption('player-b');
        assert.deepEqual(await current(), ['card-b', 'player-b', 'third']);
        assert.equal(await page.evaluate(() => qa.presets.find(preset => preset.name === '第三人称')?.enabled), true);
        await send(['Name: 赤松', 'pine-persona', 'pine-preference', '欢迎，赤松'], ['azure-persona', 'default-persona']);

        await page.evaluate(async () => {
            const storage = RPHubStorage;
            window.RPHubStorage = { ...storage, readCharacter: (card, options) => card.uuid === 'card-a'
                ? Promise.reject(new Error('Fixture card read failure')) : storage.readCharacter(card, options) };
            try { await qa.selectCharacter(0); }
            finally { window.RPHubStorage = storage; }
        });
        assert.deepEqual(await current(), ['card-b', 'player-b', 'third']);
        await enter(0);
        assert.deepEqual(await current(), ['card-a', 'player-a', 'second']);
        await page.evaluate(() => { qa.user.preferences = 'edited-preference'; qa.switchProfile('player-default'); });
        assert.deepEqual(await current(), ['card-a', 'player-default', 'second']);
        assert.equal(await page.evaluate(() => qa.currentCardProfileId), 'player-a');
        await enter(0);
        assert.deepEqual(await current(), ['card-a', 'player-a', 'second']);
        assert.equal(await page.evaluate(() => qa.user.preferences), 'edited-preference');
        assert.deepEqual(await page.evaluate(() => qa.userProfiles.find(profile => profile.uuid === 'player-a').extension), { keep: true });
        await enter(2);
        assert.deepEqual(await current(), ['card-c', 'player-default', 'second']);
        await send(['Name: 行客', 'default-persona'], ['azure-persona', 'pine-persona']);

        await enter(1);
        assert.equal(await page.evaluate(async () => (await qa.saveConfigNow()).ok), true);
        const backup = await page.evaluate(async () => {
            const bridge = window.AndroidBridge;
            let exported;
            window.AndroidBridge = { isNativeApp: () => true, saveFile: bytes => { exported = bytes; } };
            try { await qa.exportAllData(false, true); return exported; }
            finally { window.AndroidBridge = bridge; }
        });
        assert.ok(backup, 'The full backup was exported');
        const entries = new Map(JSON.parse(Buffer.from(backup, 'base64').toString('utf8')).entries.map(({ key, value }) => [key, value]));
        assert.deepEqual(entries.get('rp_hub_settings').characterProfileBindings, { 'card-a': 'player-a', 'card-b': 'player-b' });
        assert.equal(entries.get('rp_hub_active_profile_id'), 'player-default');
        assert.equal(entries.get('rp_hub_user').uuid, 'player-default');

        await page.reload();
        await ready();
        assert.deepEqual(await current(), ['card-b', 'player-b', 'third']);
        await openPersona();
        assert.equal(await binding.inputValue(), 'player-b');
        await binding.selectOption('');
        assert.deepEqual(await current(), ['card-b', 'player-default', 'second']);
        await enter(0);
        await page.evaluate(() => { qa.deleteProfile('player-a'); qa.handleConfirm(); });
        await page.waitForFunction(() => qa.user.uuid === 'player-default');
        await openPersona();
        assert.equal(await binding.inputValue(), '');
        assert.deepEqual(await page.evaluate(() => qa.settings.characterProfileBindings), {});
        assert.deepEqual(errors, []);
        console.log('Passed ' + skin + ': card UUID binding, chat prompts, default, temporary switch, failure, backup, restart and removal.');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of process.argv.slice(2).length ? process.argv.slice(2) : ['journal', 'classic', 'chenyue']) await run(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
