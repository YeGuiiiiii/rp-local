const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const site = 'https://sta1n156.github.io/RP-Hub/';
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const cardName = '雾港引航员';
const createOpening = () => {
    const button = document.querySelector('button');
    const status = document.querySelector('output');
    if (!window.TavernHelper) {
        status.value = 'RP-Hub 面板';
        return;
    }
    const notes = document.querySelector('#events');
    const record = (name, id) => { notes.textContent += name + id + ' '; };
    TavernHelper.eventOn(tavern_events.MESSAGE_SENT, id => record('发送', id));
    const context = SillyTavern.getContext();
    context.eventSource.on(context.event_types.MESSAGE_RECEIVED, id => {
        record('回复', id);
        status.value = getVariables({ type: 'message', message_id: id }).stat_data.points;
    });
    status.value = context.name2 + '/' + getCurrentMessageId();
    if (!getVariables().initialized) void insertOrAssignVariables({ initialized: true });
    button.addEventListener('click', async () => {
        await insertOrAssignVariables({ berth: { index: 3, port: '雾港' } });
        await insertOrAssignVariables({ berth: { index: 4 } });
        await updateVariablesWith(state => { state.started = true; });
        await replaceVariables({ stat_data: { points: 7 }, map: { open: true } }, { type: 'message', message_id: 'current' });
        await triggerSlash('/send 开始航行 | /trigger');
    });
};

function fixture(useTavernFormat) {
    return {
        spec: 'chara_card_v3', spec_version: '3.0', data: {
            name: cardName, first_mes: '[NAVIGATOR_OPENING]',
            character_book: { entries: [
                { comment: '[initvar] 航行', enabled: false, content: 'points: 2' },
                { comment: '航行状态', constant: true, enabled: true, content: '船况={{format_message_variable::stat_data}}，泊位={{getvar::berth}}' }
            ] },
            extensions: {
                ...(useTavernFormat ? {} : { rp_hub_watermark: 'rp-hub' }),
                regex_scripts: [{
                    scriptName: '航行面板', findRegex: '/\\[NAVIGATOR_OPENING\\]/g', placement: [2], markdownOnly: true,
                    replaceString: '<!doctype html><html><body><button>开船</button><output></output><div id="events"></div><script>(' + createOpening.toString() + ')()</script></body></html>'
                }]
            }
        }
    };
}

async function run(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 412, height: 892 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFileBridge, { skin });
        const requests = [];
        await context.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.hostname === 'tavern-mode.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' };
                if (request.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 });
                if (request.method() === 'GET') return route.fulfill({ headers, json: { data: [] } });
                requests.push(request.postDataJSON().messages.map(message => message.content).join('\n'));
                const content = '已扬帆。\n<UpdateVariable><JSONPatch>[{"op":"delta","path":"/points","value":2}]</JSONPatch></UpdateVariable>';
                return route.fulfill({ headers, json: { choices: [{ message: { content } }] } });
            }
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(14000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const load = async () => {
            await page.goto(site, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                qa.closeAnnouncement();
                qa.showUserSetupModal = false;
                qa.memorySettings.enabled = false;
                Object.assign(qa.settings, { apiUrl: 'https://tavern-mode.test/v1', apiKey: 'TEST', model: 'test', stream: false });
            });
        };
        await load();
        await page.evaluate(() => { qa.showAddCharacterMenu = true; });
        await page.locator('.choice-card input[accept=".png,.json"]').last().setInputFiles({
            name: 'navigator.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture(skin === 'classic')))
        });
        await page.waitForFunction(name => qa.currentCharacter?.name === name && qa.chatHistory[0]?.role === 'assistant', cardName);
        const deferMemory = page.getByRole('button', { name: '暂不开启', exact: true });
        if (await deferMemory.isVisible()) await deferMemory.evaluate(button => button.click());

        const frame = page.frameLocator('.markdown-body iframe.executable-html-frame').first();
        const status = frame.locator('output');
        const modeSelect = page.getByRole('combobox', { name: '角色卡运行模式' });
        const setMode = async mode => {
            await page.locator('button:has(> .desc-panel-chevron)').tap();
            await modeSelect.selectOption(mode);
            await page.waitForFunction(mode => qa.cardRuntimeMode === mode && !qa.changingCardRuntimeMode, mode);
            await page.locator('.desc-close-btn').tap();
        };
        assert.equal(await page.evaluate(() => qa.cardRuntimeMode), skin === 'classic' ? 'tavern' : 'rphub');
        if (skin === 'classic') await setMode('rphub');
        await frame.getByText('RP-Hub 面板', { exact: true }).waitFor();
        await setMode('tavern');
        await frame.getByText(cardName + '/0', { exact: true }).waitFor();
        await frame.getByRole('button', { name: '开船' }).tap();
        await frame.getByText('9', { exact: true }).waitFor();
        assert.equal(await frame.locator('#events').innerText(), '发送1 回复2');
        assert.equal(requests.length, 1);
        assert.match(requests[0], /开始航行/);
        assert.match(requests[0], /船况=\{"points":7\}/);
        assert.match(requests[0], /泊位=\{"index":4,"port":"雾港"\}/);

        await page.evaluate(() => RPLocalStore.flush());
        await load();
        await page.evaluate(name => qa.selectCharacter(qa.characters.findIndex(card => card.name === name)), cardName);
        await page.waitForFunction(name => qa.currentCharacter?.name === name && qa.chatHistory.length === 3, cardName);
        await status.waitFor();
        assert.equal(await page.evaluate(() => qa.cardRuntimeMode), 'tavern');
        const saved = await status.evaluate(() => ({
            chat: getVariables(),
            latest: getVariables({ type: 'message', message_id: 'latest' }),
            opening: getVariables({ type: 'message', message_id: 'current' })
        }));
        assert.deepEqual(saved, {
            chat: { initialized: true, berth: { index: 4, port: '雾港' }, started: true },
            latest: { stat_data: { points: 9 }, map: { open: true } },
            opening: { stat_data: { points: 7 }, map: { open: true } }
        });

        await status.evaluate(() => {
            window.parent.qaOldTavernFrame = TavernHelper;
            const pending = window.parent.qaPendingTavernWrite = {};
            pending.result = updateVariablesWith(async vars => {
                await new Promise(resolve => { pending.finish = resolve; });
                return { ...vars, leak: true };
            }).then(() => false, () => true);
        });
        await page.waitForFunction(() => Boolean(qaPendingTavernWrite.finish));
        await page.evaluate(() => qa.createStoryBranch());
        assert.equal(await page.evaluate(() => {
            qaPendingTavernWrite.finish();
            return qaPendingTavernWrite.result;
        }), true);
        const branch = await page.evaluate(() => qa.currentStoryBranch.id);
        assert.notEqual(branch, 'main');
        assert.equal(await page.evaluate(async () => {
            try { await qaOldTavernFrame.replaceVariables({ leak: true }); return false; }
            catch { return true; }
        }), true);
        await status.evaluate(() => replaceVariables({ initialized: true, branchOnly: true }));
        await page.evaluate(() => qa.switchStoryBranch('main'));
        assert.deepEqual(await status.evaluate(() => getVariables()), saved.chat);
        await page.evaluate(id => qa.switchStoryBranch(id), branch);
        assert.deepEqual(await status.evaluate(() => getVariables()), { initialized: true, branchOnly: true });
        assert.deepEqual(errors, []);
        console.log(skin + ': runtime switch, independent panel, message events, variables, restart and fork isolation passed');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['journal', 'classic']) await run(browser, skin);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
