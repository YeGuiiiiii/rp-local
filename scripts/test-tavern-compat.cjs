const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const site = 'https://sta1n156.github.io/RP-Hub/';
const webRoot = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=';
const card = {
    name: '巡港人', description: 'CHARACTER_DESCRIPTION', personality: '看守灯塔',
    scenario: 'SCENE_DESCRIPTION', mes_example: '<START>\n{{char}}: EXAMPLE_DIALOGUE',
    first_mes: '日间开场 {{user}}', alternate_greetings: ['夜间开场 {{char}} [STATUS:入港]'],
    character_book: { entries: [{
        keys: ['harbor'], secondary_keys: ['night'], selective: true, content: 'HARBOR_LORE',
        extensions: { selectiveLogic: 0, scan_depth: 1, position: 1, matchWholeWords: true, fixture: 'round-trip' }
    }, {
        comment: '[initvar] 初始档案', enabled: false, content: '玩家_已建档: false\n铜币: 1\n背包: {}'
    }, {
        comment: '当前档案', constant: true, enabled: true, content: 'CURRENT_VARIABLES_{{format_message_variable::stat_data}}', position: 'before_char'
    }] },
    extensions: { fixtureExtension: { value: 'round-trip' }, regex_scripts: [
        { scriptName: '状态栏', findRegex: '/\\[STATUS:([^\\]]+)\\]/g', replaceString: '<strong>状态 $1</strong>', placement: [2], markdownOnly: true },
        { scriptName: '发给模型', findRegex: '/harbor/g', replaceString: 'MODEL_HARBOR', placement: [1], promptOnly: true },
        { scriptName: '两处生效', findRegex: '/DEFAULT_TOKEN/g', replaceString: 'BOTH_MODE_TOKEN', placement: [2] }
    ] }
};
const tavernChat = [
    { user_name: '调查员', character_name: '巡港人', chat_metadata: { variables: { evidence: 2 } } },
    { name: '调查员', is_user: true, is_system: false, mes: '酒馆历史用户消息' },
    { name: '巡港人', is_user: false, is_system: false, mes: '原选回复 DEFAULT_TOKEN', send_date: '2026-12-15T10:12:30Z',
        swipes: ['候选回复内容 DEFAULT_TOKEN', '原选回复 DEFAULT_TOKEN'], swipe_id: 1 },
];
const fixture = (name, value, jsonLines = false) => ({ name, mimeType: jsonLines ? 'application/x-ndjson' : 'application/json',
    buffer: Buffer.from(jsonLines ? value.map(row => JSON.stringify(row)).join('\n') + '\n' : JSON.stringify(value)) });

async function runLayout(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true,
        isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFileBridge, { skin, persistFiles: false });
        const requests = [];
        await context.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.hostname === 'tavern-compat.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type',
                    'access-control-allow-methods': 'GET,POST,OPTIONS' };
                if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (request.method() === 'GET') return route.fulfill({ headers, json: { data: [] } });
                const messages = request.postDataJSON().messages;
                requests.push(messages);
                const updates = messages.at(-1).content.includes('模拟变量更新')
                    ? '\n<UpdateVariable><JSONPatch>[{"op":"delta","path":"/铜币","value":2},{"op":"insert","path":"/背包/钥匙/数量","value":1}]</JSONPatch></UpdateVariable>' : '';
                return route.fulfill({ headers, json: { choices: [{ message: { content: '已收到。 DEFAULT_TOKEN' + updates } }] } });
            }
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(webRoot, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(webRoot + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const loadApp = async () => {
            await page.goto(site);
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            return page.evaluate(() => {
                window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                qa.showUserSetupModal = false;
                qa.closeAnnouncement();
                qa.memorySettings.enabled = false;
                Object.assign(qa.settings, { apiUrl: 'https://tavern-compat.test/v1', apiKey: 'TEST', model: 'test', stream: false });
                return qa.classicUi;
            });
        };
        assert.equal(await loadApp(), skin === 'classic');
        const operatorResults = await page.evaluate(() => [0, 1, 2, 3].map(selectiveLogic =>
            ['prim', 'prim A', 'prim A B', 'A B'].map(content => {
                const entry = { keys: ['prim'], secondaryKeys: ['A', 'B'], selective: true, selectiveLogic };
                return RPHubContextUtils.resolveWorldInfoEntries([entry], [{ content }], { scanDepth: 1 }).entries.length > 0;
            })));
        assert.deepEqual(operatorResults, [
            [false, true, true, false], [true, true, false, false],
            [true, false, false, false], [false, false, true, false]
        ]);
        const openImport = async accept => {
            await page.evaluate(() => { qa.showAddCharacterMenu = true; });
            return page.locator('.choice-card input[accept="' + accept + '"]').last();
        };
        const spec = skin === 'classic' ? 'chara_card_v3' : 'chara_card_v2';
        const cardData = { spec, spec_version: skin === 'classic' ? '3.0' : '2.0', data: card };
        const characterInput = await openImport('.png,.json');
        if (skin === 'classic') {
            const bytes = await page.evaluate(({ png, cardData }) => {
                const utils = RPHubCardUtils;
                const buffer = Uint8Array.from(atob(png), byte => byte.charCodeAt(0));
                const withoutGreeting = { ...cardData, data: { ...cardData.data, alternate_greetings: [] } };
                const v2Only = utils.injectPngTextChunk(buffer, 'chara', utils.encodeBase64Utf8(JSON.stringify(withoutGreeting)));
                return Array.from(utils.injectPngTextChunk(v2Only, 'ccv3', utils.encodeBase64Utf8(JSON.stringify(cardData))));
            }, { png, cardData });
            await characterInput.setInputFiles({ name: 'tavern-card.png', mimeType: 'image/png', buffer: Buffer.from(bytes) });
        } else {
            await characterInput.setInputFiles(fixture('tavern-card.json', cardData));
        }
        await page.waitForFunction(() => qa.currentCharacter?.name === '巡港人' && qa.chatHistory[0]?.replyAlternatives?.length === 2);
        await page.getByRole('button', { name: '暂不开启', exact: true }).tap();
        await page.getByRole('button', { name: '下一条开场', exact: true }).tap();
        await page.waitForFunction(() => qa.chatHistory[0]?.replyIndex === 1);
        await page.getByText('状态 入港', { exact: true }).waitFor();
        await page.getByText('夜间开场 巡港人', { exact: false }).first().waitFor();

        const send = async text => {
            await page.evaluate(async text => { qa.userInput = text; await Vue.nextTick(); await qa.sendMessage(); }, text);
            return requests.at(-1).map(message => message.content).join('\n');
        };
        const nearMiss = await send('harbormaster night');
        assert.match(nearMiss, /夜间开场 巡港人 \[STATUS:入港\]/);
        assert.match(nearMiss, /CURRENT_VARIABLES_\{"玩家_已建档":false,"铜币":1,"背包":\{\}\}/);
        assert.doesNotMatch(nearMiss, /日间开场|HARBOR_LORE|<strong>/);
        for (const marker of ['CHARACTER_DESCRIPTION', 'SCENE_DESCRIPTION', 'EXAMPLE_DIALOGUE']) assert.ok(nearMiss.includes(marker));
        assert.doesNotMatch(await send('harbor dawn'), /HARBOR_LORE/);
        const triggered = await send('harbor night');
        assert.match(triggered, /HARBOR_LORE/);
        assert.match(triggered, /MODEL_HARBOR night/);
        assert.match(triggered, /BOTH_MODE_TOKEN/);
        await send('模拟变量更新');
        const updatedState = await page.evaluate(() => qa.currentCharacter.uiTemplates.find(RPHubTavernRuntime.isInitialTemplate).variableState);
        assert.deepEqual(updatedState, { 玩家_已建档: false, 铜币: 3, 背包: { 钥匙: { 数量: 1 } } });
        if (skin === 'journal') {
            const profileSave = await page.evaluate(async () => {
                const character = qa.currentCharacter;
                const [template] = character.uiTemplates;
                const scope = RPHubStoryBranches.getStoryBranchScopeId(character.uuid, qa.currentStoryBranch.id);
                const profilePath = '角色卡数据/' + character.storageFolder + '/角色卡.json';
                const savedProfile = () => RPLocalStore.read(profilePath).uiTemplates[0].runtimeByCharacter[scope]?.variableState.玩家_已建档;
                const writeText = RPLocalFiles.writeText;
                let failWrite = true;
                RPLocalFiles.writeText = (name, data) => name === profilePath && failWrite
                    ? JSON.stringify({ ok: false, error: '测试时暂时无法写入档案' }) : writeText(name, data);
                try {
                    const updates = [{ id: template.id, variables: { 玩家_已建档: true } }];
                    RPHubUiTemplateUtils.applyUiTemplateUpdateListToTemplate(template, updates, { source: 'vista-ui' });
                    const { variableState, changeLog } = template;
                    template.runtimeByCharacter[scope] = JSON.parse(JSON.stringify({ variableState, changeLog }));
                    character.uiTemplates = [...character.uiTemplates];
                    await triggerSlash('继续旅程');
                    const queuedAfterFailure = !!qa.pendingCardInteraction;
                    const savedAfterFailure = savedProfile();
                    failWrite = false;
                    await triggerSlash('继续旅程');
                    return { queuedAfterFailure, savedAfterFailure, savedAfterRetry: savedProfile(), command: qa.pendingCardInteraction };
                } finally {
                    RPLocalFiles.writeText = writeText;
                    qa.clearPendingCardInteraction();
                }
            });
            assert.deepEqual(profileSave, { queuedAfterFailure: false, savedAfterFailure: false, savedAfterRetry: true, command: '继续旅程' });
            const checked = await page.evaluate(async () => {
                const runtime = RPHubTavernRuntime;
                const state = { record: {}, items: [1] };
                const rejects = operations => {
                    try { runtime.applyVariablePatch(state, operations); return false; }
                    catch { return true; }
                };
                return {
                    structuralKeysRejected: rejects([{ op: 'insert', path: '/record/__proto__/bad', value: true }]),
                    arrayLengthRejected: rejects([{ op: 'delta', path: '/items/length', value: 30000 }]),
                    atomic: rejects([{ op: 'add', path: '/items/-', value: 2 }, { op: 'remove', path: '/items/3' }]) && state.items.length === 1,
                    unknownModuleRejected: !await runtime.verifyOpeningModule('export const x = 1;')
                };
            });
            assert.deepEqual(checked, { structuralKeysRejected: true, arrayLengthRejected: true, atomic: true, unknownModuleRejected: true });
        }

        await page.evaluate(() => { qa.currentView = 'worldinfo'; });
        const standalone = { entries: { 0: { key: ['/^Dock[A-Z]+$/'], keysecondary: [], comment: '独立世界书测试', content: 'STANDALONE_LORE' } } };
        await page.locator('.worldinfo-view label[title="导入"] input[accept=".json"]')
            .setInputFiles(fixture('standalone.json', standalone));
        await page.waitForFunction(() => qa.worldInfo.some(entry => entry.content === 'STANDALONE_LORE' && entry.useRegexLiterals));
        await page.evaluate(() => { qa.currentView = 'chat'; });

        const originalBranch = await page.evaluate(() => ({ id: qa.currentStoryBranch.id, messages: qa.chatHistory.map(message => message.content) }));
        await (await openImport('.jsonl')).setInputFiles(fixture('invalid-tavern.jsonl', [tavernChat[0], { mes: 1 }], true));
        await page.getByText(/酒馆聊天 JSONL 包含无效消息/).first().waitFor();
        assert.equal(await page.evaluate(() => qa.storyBranches.length), 1);
        await (await openImport('.jsonl')).setInputFiles(fixture('灯塔夜谈.jsonl', tavernChat, true));
        await page.waitForFunction(() => qa.storyBranches.length === 2 && qa.chatHistory[1]?.replyIndex === 1);
        assert.equal(await page.evaluate(() => qa.currentCharacter.uiTemplates[0].variableState.铜币), 1);
        const migration = await page.evaluate(() => ({
            branch: qa.currentStoryBranch.name,
            variables: qa.currentStoryBranch.sillyTavern.chat_metadata.variables,
            roles: qa.chatHistory.map(message => message.role), timestamp: qa.chatHistory[1].timestamp
        }));
        assert.deepEqual(migration, { branch: '酒馆 · 灯塔夜谈', variables: { evidence: 2 },
            roles: ['user', 'assistant'], timestamp: Date.parse(tavernChat[2].send_date) });
        await page.getByRole('button', { name: '上一条候选回复', exact: true }).tap();
        await page.waitForFunction(() => qa.chatHistory[1]?.replyIndex === 0);
        await page.getByText(/候选回复内容 BOTH_MODE_TOKEN/).first().waitFor();
        const resumed = await send('续聊');
        assert.match(resumed, /酒馆历史用户消息/);
        assert.match(resumed, /候选回复内容 BOTH_MODE_TOKEN/);
        assert.doesNotMatch(resumed, /日间开场|夜间开场|原选回复/);

        const branchId = await page.evaluate(() => qa.currentStoryBranch.id);
        await page.evaluate(id => qa.switchStoryBranch(id), originalBranch.id);
        assert.deepEqual(await page.evaluate(() => qa.chatHistory.map(message => message.content)), originalBranch.messages);
        assert.equal(await page.evaluate(() => qa.currentCharacter.uiTemplates[0].variableState.铜币), 3);
        await page.evaluate(id => qa.switchStoryBranch(id), branchId);
        await page.evaluate(() => RPLocalStore.flush());
        assert.equal(await loadApp(), skin === 'classic');
        await page.evaluate(() => qa.selectCharacter(qa.characters.findIndex(character => character.name === '巡港人')));
        await page.waitForFunction(id => qa.currentStoryBranch.id === id && qa.chatHistory[1]?.replyIndex === 0, branchId);
        const stored = await page.evaluate(() => ({
            extension: qa.currentCharacter.cardExtensions.fixtureExtension.value,
            lore: qa.currentCharacter.worldInfo.find(entry => entry.content === 'HARBOR_LORE').extensions.fixture,
            replies: qa.chatHistory[1].replyAlternatives
        }));
        assert.deepEqual(stored, { extension: 'round-trip', lore: 'round-trip', replies: tavernChat[2].swipes });
        if (skin === 'journal') {
            const pagedChat = await page.evaluate(async ({ original, imported }) => {
                const scope = RPHubStoryBranches.getStoryBranchScopeId(qa.currentCharacter.uuid, imported);
                await qa.switchStoryBranch(original);
                const panel = '<p>旧楼面板' + '分页正文'.repeat(10000) + '</p>';
                const rows = Array.from({ length: 301 }, (_, index) => ({
                    id: 'tavern-floor-' + index, role: index % 2 ? 'user' : 'assistant', content: '楼层 ' + index
                }));
                rows[0].uiTemplateBlocks = { bottom: [panel], extension: 'keep' };
                Object.assign(rows.at(-1), { replyAlternatives: ['旧候选', '新候选'], replyIndex: 0, content: '旧候选' });
                await RPHubStorage.setScopedStoredValue('chat', scope, rows);
                await qa.switchStoryBranch(imported);
                return { scope, panel };
            }, { original: originalBranch.id, imported: branchId });
            await page.waitForFunction(() => qa.chatHistory.length === 301 && qa.chatHistory[0]?.uiTemplateBlocks?.bottom?.[0] === null);
            await page.getByRole('button', { name: '下一条候选回复', exact: true }).tap();
            await page.waitForFunction(() => qa.chatHistory.at(-1)?.content === '新候选');
            const savedPages = await page.evaluate(async scope => {
                const first = await RPHubStorage.readChatPage(scope, { start: 0, limit: 1 });
                const last = await RPHubStorage.readChatPage(scope, { limit: 1, expected: first.version });
                return { total: first.total, blocks: first.value[0].uiTemplateBlocks, reply: last.value[0].content };
            }, pagedChat.scope);
            assert.deepEqual(savedPages, { total: 301, blocks: { bottom: [pagedChat.panel], extension: 'keep' }, reply: '新候选' });
            console.log('Candidate change kept all 301 messages and the unloaded panel in the first part');
        }
        assert.deepEqual(errors, []);
        console.log(skin + ': card import, display and prompt regex, world info, alternate greeting, JSONL isolation and reload passed');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['journal', 'classic']) await runLayout(browser, skin);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
