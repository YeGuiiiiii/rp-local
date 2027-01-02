// 酒馆卡和酒馆预设：规则以真酒馆 1.19.1 的输出为准（tests/tavern-golden.json），流程按玩家的操作在浏览器里走一遍。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');

const web = path.join(__dirname, '../web');
const golden = JSON.parse(fs.readFileSync(path.join(__dirname, '../tests/tavern-golden.json'), 'utf8'));
const copy = value => JSON.parse(JSON.stringify(value));

function loadModules() {
    const sandbox = vm.createContext({ console, crypto: globalThis.crypto });
    sandbox.window = sandbox;
    for (const file of ['tavern-compat', 'tavern-preset']) vm.runInContext(fs.readFileSync(path.join(web, `assets/js/${file}.js`), 'utf8'), sandbox, { filename: file + '.js' });
    vm.runInContext('Math.random = () => 0.5', sandbox);
    return sandbox;
}

function rules() {
    const { RPTavern: tavern, RPTavernPreset: preset } = loadModules();
    // 识别：RP-Hub 的卡一张都不能认错。
    const native = { data: { name: '甲', description: '简介', personality: '人设', first_mes: '开场', extensions: { rp_hub_watermark: 'rp-hub' } } };
    assert.equal(tavern.isCard(native), false);
    assert.equal(tavern.isCard({ ...native, spec: 'chara_card_v3' }), false, 'a watermark wins over the spec');
    assert.equal(tavern.isCard({ spec: 'chara_card_v2', data: { name: '乙', extensions: {}, character_book: { entries: [{ keys: ['a'], useRegex: false, position: 'global_note' }] } } }), false, 'RP-Hub style entries');
    assert.equal(tavern.isCard({ spec: 'chara_card_v2', data: { name: '丙', extensions: { rp_hub_ui_templates: [] } } }), false);
    const depthEntry = { position: 'at_depth', extensions: { position: 4, depth: 2 } };
    const depthCard = { spec: 'chara_card_v3', data: { name: '渡船', character_book: { entries: [depthEntry] } } };
    assert.equal(tavern.isCard(depthCard), true, 'Tavern can also label a numeric position as at_depth');
    assert.equal(tavern.convertCard(depthCard).worldInfoEntries[0].position, 'at_depth');
    const flat = { name: '旧卡', first_mes: '你好', scenario: '', mes_example: '' };
    assert.equal(tavern.isCard({ ...flat, character_book: [{ position: 'at_depth' }] }), false);
    assert.equal(tavern.isCard({ ...flat, regex_scripts: [{ regex: '台词', replacement: '替换' }] }), false);
    assert.equal(tavern.isCard(golden.card), true);
    assert.equal(tavern.isCard({ name: '丁', description: '人设', personality: '', scenario: '', first_mes: '嗨', mes_example: '' }), true, 'a V1 card has no spec');
    assert.equal(tavern.isCard({ name: '戊', description: '人设', first_mes: '嗨' }), false);

    // 世界书：每本书逐次比对触发了哪些、放在哪、先后如何。
    let checked = 0;
    for (const book of golden.books) {
        const entries = book.entries.map(tavern.convertEntry);
        let timed = null;
        for (const [turn, trial] of book.trials.entries()) {
            const messages = trial.chat.map(([isUser, content]) => ({ role: isUser ? 'user' : 'assistant', name: isUser ? '林夏' : '测试角色', content }));
            const result = tavern.activate(entries, messages, { scanDepth: 2, timed }, tavern.createContext({ char: { name: '测试角色' }, user: { name: '林夏' }, history: messages }));
            if (book.timed) timed = copy(result.timed);
            const hit = {};
            for (const { entry, content } of result.entries) {
                const place = tavern.entryPosition(entry), id = entry.tavern.uid;
                if (!content) continue;
                if (place !== 4) (hit[place] ||= []).push(id);
                else ((hit[4] ||= {})[`${entry.depth}/${entry.tavern.role || 0}`] ||= []).push(id);
            }
            assert.deepEqual(hit, trial.hit, `book ${golden.books.indexOf(book)} turn ${turn}`);
            checked++;
        }
    }

    // 宏：变量会一路留下去，必须按顺序跑。
    const card = tavern.convertCard(golden.card), history = [{ role: 'assistant', content: '【开场一】测试角色推开门，看见林夏。' }, { role: 'user', content: '第一句' }, { role: 'assistant', content: '好' }];
    const context = tavern.createContext({ char: card, user: { name: '林夏', description: golden.prompt.user.persona }, history });
    context.persona = tavern.expand(context.persona, context);
    for (const [source, expected] of golden.macros) assert.equal(tavern.expand(source, context), expected, source);

    // 卡片和预设导出后内容不变。
    const stored = { ...card, worldInfo: card.worldInfoEntries }, back = tavern.exportCard(stored);
    for (const key of ['name', 'description', 'personality', 'scenario', 'first_mes', 'mes_example', 'system_prompt', 'post_history_instructions', 'alternate_greetings', 'creator_notes', 'tags'])
        assert.deepEqual(copy(back.data[key]), golden.card.data[key], key);
    assert.deepEqual(copy(back.data.extensions.tavern_helper), golden.card.data.extensions.tavern_helper, 'unsupported scripts are kept for SillyTavern');
    for (const [index, entry] of golden.card.data.character_book.entries.entries()) {
        const next = copy(back.data.character_book.entries[index]);
        for (const key of ['keys', 'secondary_keys', 'content', 'comment', 'constant', 'insertion_order']) assert.deepEqual(next[key], entry[key], key);
        for (const [key, value] of Object.entries(entry.extensions)) assert.deepEqual(next.extensions[key], value, 'extensions.' + key);
    }
    // 给酒馆卡加过平台的界面模板，导出再导回来仍是酒馆卡，模板也在。
    const templates = [{ name: '状态', htmlTemplate: '<p>{{体力}}</p>' }], again = tavern.exportCard(stored, templates);
    assert.equal(tavern.isCard(again), true);
    assert.deepEqual(copy(tavern.convertCard(again).uiTemplates), templates);
    assert.deepEqual(copy(tavern.convertCard(again).tavern), copy(card.tavern));
    const { entries, record } = preset.convert(golden.preset, '标准预设');
    assert.deepEqual(copy(preset.exportPreset(record, entries)), golden.preset);
    // 导入后正文移到条目里，开关、触发条件也以当前条目为准。
    const marker = entries.find(entry => entry.tavern.id === 'chatHistory');
    const describesHistory = (enabled, triggers) => preset.describe(record.raw, [{ ...marker, enabled, tavern: { ...marker.tavern, triggers } }]).history;
    assert.equal(preset.describe(record.raw, entries).history, true);
    assert.equal(preset.describe(record.raw, entries.filter(entry => entry !== marker)).history, false);
    assert.equal(describesHistory(false), false);
    assert.equal(describesHistory(true, ['continue']), false);
    assert.equal(describesHistory(true, ['continue', 'normal']), true);
    assert.equal(preset.describe(record.raw, entries).templates, false);
    assert.equal(preset.describe(record.raw, [{ ...entries[0], content: '当前时间 <%= time %>' }]).templates, true);
    assert.equal(preset.isPreset({ type: 'rp-hub-preset-groups', groups: [] }), false);
    assert.equal(preset.isPreset([{ name: '甲', content: '乙' }]), false);
    // 酒馆助手的脚本有三种存法，同一批只数一遍。
    const old = [{ type: 'script', value: { name: '甲' } }];
    assert.deepEqual([{ tavern_helper: { scripts: [{ name: '甲' }, { type: 'folder', scripts: [{}, {}] }] } }, { tavern_helper: [['scripts', [{}, {}]], ['variables', {}]], TavernHelper_scripts: old }, { TavernHelper_scripts: old }, {}]
        .map(item => tavern.helperScripts(item).length), [3, 2, 1, 0]);
    // 酒馆自带预设的回复上限只有 300，照用会把每条回复截断。
    assert.equal(preset.sampler({ raw: { temperature: 1, openai_max_tokens: 300 } }).extra.max_tokens, undefined);
    console.log(`PASS ${checked} world book scans, ${golden.macros.length} macros and lossless export match SillyTavern`);
}

const fakeSite = () => {
    const original = window.fetch, encoder = new TextEncoder();
    window.bodies = [];
    window.answer = '好。';
    window.fetch = async (input, init = {}) => {
        const url = String(input?.url || input);
        if (!url.startsWith('https://') || url.startsWith(location.origin)) return original(input, init);
        if (!url.endsWith('/chat/completions')) return new Response('{"data":[]}', { headers: { 'Content-Type': 'application/json' } });
        bodies.push(JSON.parse(init.body));
        if (window.refusal) return new Response(JSON.stringify({ error: { message: window.refusal } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
        return new Response(new ReadableStream({ start(controller) {
            controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: window.answer } }] }) + '\n\n'));
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
        } }), { headers: { 'Content-Type': 'text/event-stream' } });
    };
};
const prepare = page => page.evaluate(user => {
    Object.assign(qa.settings, { apiUrl: 'https://chat.invalid/v1', apiKey: 'chat-key', model: 'fixture', stream: true });
    Object.assign(qa.user, { name: user.name, description: user.persona, preferences: '' });
    window.file = (name, data) => ({ target: { files: [new File([JSON.stringify(data)], name, { type: 'application/json' })], value: '' } });
    window.until = async (check, label = String(check)) => {
        const deadline = performance.now() + 8000;
        while (!check()) { if (performance.now() > deadline) throw new Error('等待超时：' + label); await wait(30); }
    };
    window.press = text => { const button = [...document.querySelectorAll('button')].filter(item => item.offsetParent && item.textContent.trim() === text).at(-1); if (!button) throw new Error('没有按钮：' + text); button.click(); };
    window.say = async text => { qa.currentView = 'chat'; bodies.length = 0; qa.userInput = text; await wait(120); await qa.sendMessage(); await until(() => !qa.isConversationBusy); return bodies[0]; };
    window.importCard = async card => { const count = qa.characters.length; await qa.importCharacter(file('card.json', card)); await until(() => qa.characters.length > count && qa.currentCharacter?.name === (card.data || card).name); await wait(500); if (document.body.innerText.includes('暂不开启')) press('暂不开启'); for (let turn = 0; turn < 8 && !qa.globalConfirmModal.show; turn++) await wait(100); if (qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('自带的脚本吗')) { window.asked = qa.globalConfirmModal.title + qa.globalConfirmModal.message; press('不运行'); await wait(150); } };
}, golden.prompt.user);

async function cards(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    try {
        let page = await openApp(context);
        await prepare(page);
        await page.evaluate(card => importCard(card), golden.card);
        const stored = await page.evaluate(() => { const card = qa.currentCharacter; return { persona: card.personality, intro: card.description, keys: Object.keys(card.tavern).sort(), toasts: qa.toasts.map(item => item.message).join('\n') }; });
        assert.equal(stored.persona, golden.card.data.description, 'the persona goes where the model can see it');
        assert.equal(stored.intro, golden.card.data.creator_notes);
        assert.match(stored.toasts, /已按酒馆卡导入：3 个开场白、4 条世界书、2 条正则/);
        assert.match(await page.evaluate(() => window.asked), /运行「测试角色」自带的脚本吗？这张卡带了 1 个脚本/, 'scripts run only after the player agrees');
        assert.equal(await page.evaluate(() => document.querySelectorAll('.tavern-root-frame').length), 0);

        // 换开场白，重开后仍是选的那个。
        assert.equal(await page.evaluate(() => document.querySelector('[data-chat-index="0"]').innerText.includes('测试角色推开门，看见林夏')), true, 'macros in the greeting are filled in');
        await page.getByRole('button', { name: '下一个开场白' }).click();
        await page.waitForFunction(() => qa.chatHistory[0].content === '【开场二】灯灭了。');
        await page.getByText('开场白 2 / 3', { exact: true }).waitFor();
        await page.evaluate(async () => {
            const deadline = performance.now() + 8000;
            while ((await RPHubStorage.readChatPage(qa.currentCharacter.uuid, { start: 0, limit: 1 })).value?.[0]?.greeting !== 1) {
                if (performance.now() > deadline) throw new Error('换过的开场白没有存下来');
                await wait(50);
            }
        });
        await page.close();
        page = await openApp(context);
        await prepare(page);
        await page.waitForFunction(() => qa.chatHistory[0]?.content === '【开场二】灯灭了。' && qa.greetingIndex === 1);
        await page.evaluate(() => { qa.currentView = 'chat'; });
        await page.getByRole('button', { name: '上一个开场白' }).click();
        await page.waitForFunction(() => qa.greetingIndex === 0);

        // 软件自带的预设也要用上卡里的全部设定。
        const first = await page.evaluate(async () => { answer = '<note>隐藏内容</note>【台词】好。'; const body = await say('第一句：灯塔在哪'); return body.messages.map(item => item.content); });
        const text = first.join('\n');
        for (const part of ['【人设正文】测试角色是灯塔守护人', '【性格】寡言', '【场景】', '【示例对话】', '【主提示词】只写角色能看到的事。', '【历史后指令】', '【深度提示】', '【书·常驻】']) assert.ok(text.includes(part), part);
        assert.ok(!text.includes('【书·双条件】'), 'the second keyword is missing, so the entry stays out');
        assert.ok(!/\{\{(?:char|user|original)\}\}/.test(text), 'no macro reaches the model');
        assert.equal(first.filter(item => item.includes('【开场一】')).length, 1, 'the greeting is not sent twice');
        assert.match(first.at(-1), /^第一句：灯塔在哪\n\n【历史后指令】结尾留一个动作。\n\n<next_response>/);
        const second = await page.evaluate(async () => (await say('第二句：C++(旧) 是什么')).messages.map(item => item.content).join('\n'));
        assert.ok(second.includes('【书·符号】'), 'a keyword with symbols is plain text');
        assert.ok(second.includes('【台词】好。') && !second.includes('隐藏内容'), 'a script for both display and prompt hides text from the model');
        assert.equal(await page.getByRole('button', { name: '下一个开场白' }).count(), 0, 'the greeting is fixed once the chat has started');
        assert.ok(!await page.evaluate(() => document.querySelector('[data-chat-index="2"]').innerText.includes('隐藏内容')));

        // 编辑页：改酒馆独有的字段，存下来再发。
        await page.evaluate(async () => { qa.currentView = 'characters'; await qa.editCharacter(0); await wait(200); });
        await page.getByRole('button', { name: '酒馆', exact: true }).click();
        await page.locator('#tavern-scenario').fill('【新场景】清晨的码头');
        await page.getByRole('button', { name: '保存角色' }).click();
        await page.waitForFunction(() => !qa.showCharacterEditor && qa.currentCharacter.tavern.scenario.includes('清晨'));
        assert.ok(await page.evaluate(async () => (await say('第三句')).messages.some(item => item.content.includes('【新场景】清晨的码头'))));

        // 界面类正则（没有允许运行脚本）：整页网页照常显示；要靠脚本才有内容的，说明原因和在哪里打开，不留一块空白。
        const fence = '`'.repeat(3), missing = '这里是卡片自带的界面，运行卡片的脚本后才能显示。可以在「编辑角色 › 酒馆」里打开。';
        const pages = { 整页: '<!DOCTYPE html>\n<html lang="zh"><head><title>题目</title></head><body class="own"><h1>欢迎，{{user}}</h1></body></html>',
            空壳: '<body>\n<script>\n$("body").load("https://card.invalid/home.html")\n</script>\n</body>', 空白: '<html><body><div id="app"></div><script>window.ready = 1</script></body></html>' };
        await page.evaluate(async ({ pages, fence }) => {
            const names = Object.keys(pages).map(name => `【${name}】`);
            await importCard({ spec: 'chara_card_v2', data: { name: '界面卡', description: '人设', personality: '', scenario: '', mes_example: '', first_mes: names[0], alternate_greetings: names.slice(1),
                extensions: { regex_scripts: names.map((name, index) => ({ scriptName: name, findRegex: name, replaceString: `${fence}\n${Object.values(pages)[index]}\n${fence}`, trimStrings: [], placement: [2], markdownOnly: true })) } } });
            qa.currentView = 'chat';
        }, { pages, fence });
        const frame = () => page.evaluate(() => { const item = document.querySelector('[data-chat-index="0"]'), view = item.querySelector('iframe'); return { text: (view ? view.contentDocument.body.innerText : item.innerText).trim(), page: view?.contentDocument.body.className, height: view?.offsetHeight }; });
        await page.waitForFunction(() => document.querySelector('[data-chat-index="0"] iframe')?.contentDocument?.body?.innerText.trim());
        const whole = await frame();
        assert.deepEqual([whole.text, whole.page], ['欢迎，林夏', 'own'], 'a whole page in a plain code block is shown as a page, not as its source');
        await page.getByRole('button', { name: '下一个开场白' }).click();
        await page.getByText(missing).waitFor();
        assert.equal(await page.locator('[data-chat-index="0"] iframe').count(), 0);
        await page.getByRole('button', { name: '下一个开场白' }).click();
        await page.waitForFunction(text => document.querySelector('[data-chat-index="0"] iframe')?.contentDocument?.body?.innerText.trim() === text, missing);
        await page.waitForFunction(() => document.querySelector('[data-chat-index="0"] iframe').offsetHeight > 40);
        assert.deepEqual(page.errors, []);

        // 以前导入的酒馆卡：人设留在描述里，编辑页提醒并能一键移过去。
        await page.evaluate(async () => {
            await importCard({ data: { name: '旧卡', description: '旧卡的人设写在这里', personality: '', first_mes: '嗨', extensions: {} } });
            qa.currentView = 'characters';
            await qa.editCharacter(qa.characters.findIndex(card => card.name === '旧卡'));
            qa.editorTab = 'description';
        });
        await page.getByRole('button', { name: '移到人设' }).click();
        await page.getByRole('button', { name: '保存角色' }).click();
        await page.waitForFunction(() => !qa.showCharacterEditor && qa.currentCharacter.name === '旧卡' && qa.currentCharacter.personality === '旧卡的人设写在这里');
        assert.deepEqual(page.errors, []);
        console.log('PASS tavern cards keep their persona, greetings, rules and scripts in the app');
    } finally { await context.close(); }
}

async function presets(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    try {
        let page = await openApp(context);
        await prepare(page);
        await page.evaluate(card => importCard(card), golden.card);
        const load = () => page.evaluate(async preset => { qa.navigateWorkspace('presets'); await wait(150); qa.importPresets(file('标准预设.json', preset)); await until(() => document.body.innerText.includes('已导入')); await wait(150); }, golden.preset);
        await load();
        await page.getByRole('button', { name: '现在使用', exact: true }).click();
        await page.waitForFunction(() => qa.activeTavernPreset?.name === '标准预设');
        await page.getByText('正在使用酒馆预设「标准预设」').waitFor();
        assert.deepEqual(await page.evaluate(() => [qa.slotTemperature, qa.settings.temperature]), [0.8, 1], 'the quick panel shows the preset temperature without changing the saved one');

        // 导入后直接显示这套预设会发送哪些对话，和记忆设置、聊天记录条目的开关联动。
        const history = page.locator('.tavern-preset-options .tavern-history');
        await history.waitFor();
        assert.match(await history.innerText(), /全部可见对话/);
        const original = await page.evaluate(() => {
            const { enabled, summaryKeepFloors } = qa.memorySettings;
            const included = qa.activeTavernPreset.entries.find(entry => entry.tavern?.id === 'chatHistory').enabled;
            Object.assign(qa.memorySettings, { enabled: true, summaryKeepFloors: 36 });
            return { enabled, summaryKeepFloors, included };
        });
        try {
            assert.match(await history.innerText(), /最近\s*36\s*楼/);
            await page.evaluate(() => { qa.activeTavernPreset.entries.find(entry => entry.tavern?.id === 'chatHistory').enabled = false; });
            assert.match(await history.innerText(), /未启用/);
        } finally {
            await page.evaluate(({ enabled, summaryKeepFloors, included }) => {
                Object.assign(qa.memorySettings, { enabled, summaryKeepFloors });
                qa.activeTavernPreset.entries.find(entry => entry.tavern?.id === 'chatHistory').enabled = included;
            }, original);
        }
        assert.match(await history.innerText(), /全部可见对话/);
        await page.locator('.tavern-preset-options').getByRole('button', { name: '记忆设置' }).click();
        await page.waitForFunction(() => qa.currentView === 'memory');
        await page.evaluate(() => qa.navigateWorkspace('presets'));
        await page.getByText('正在使用酒馆预设「标准预设」').waitFor();

        const run = () => page.evaluate(async ({ chat }) => {
            qa.chatHistory.splice(1);
            for (const row of chat.slice(0, -1)) qa.chatHistory.push({ id: 'row' + qa.chatHistory.length, role: row.role, content: row.text, isSelf: row.role === 'user', shouldAnimate: false });
            return say(chat.at(-1).text);
        }, golden.prompt);
        const compare = (body, message) => assert.deepEqual(body.messages.map(item => ({ role: item.role, ...(item.name ? { name: item.name } : {}), content: item.content })), golden.prompt.messages, message);
        let body = await run();
        compare(body, 'the request is exactly what SillyTavern would send');
        assert.deepEqual([body.temperature, body.top_p, body.presence_penalty, body.max_tokens], [0.8, 0.9, 0.2, 4000]);

        await page.close();
        page = await openApp(context);
        await prepare(page);
        await page.waitForFunction(() => qa.activeTavernPreset?.name === '标准预设');
        compare(await run(), 'the preset is still in use after a restart');

        // 站点不收其中几项参数时，报错里要说清去哪里关。
        await page.evaluate(async () => { refusal = '`temperature` and `top_p` cannot both be specified for this model.'; await say('再来一句'); refusal = ''; });
        assert.match(await page.evaluate(() => qa.chatHistory.map(item => [item.content, item.responseError].join('\n')).join('\n')), /照用了酒馆预设「标准预设」的参数.*关掉「照用这套预设的参数」/);

        // 参数和自带正则可以单独关。
        await page.evaluate(() => { qa.setTavernOption('标准预设', 'useParams', false); qa.setTavernOption('标准预设', 'useRegex', false); });
        body = await run();
        assert.equal(body.top_p, undefined);
        assert.ok(body.messages.some(item => item.content.includes('【台词】好。')), 'the preset script no longer runs');

        // 平台自己的卡配酒馆预设：人设和世界书照样发。
        const native = await page.evaluate(async () => {
            await importCard({ data: { name: '平台卡', description: '简介不发', personality: '平台卡的人设', first_mes: '你来了。', extensions: { rp_hub_watermark: 'rp-hub' },
                character_book: { entries: [{ comment: '规则', content: '平台世界书', constant: true, position: 'global_note', enabled: true, keys: [] }] } } });
            return (await say('你好')).messages.map(item => item.content).join('\n');
        });
        assert.ok(native.includes('平台卡的人设') && native.includes('[规则]\n平台世界书') && native.includes('你来了。') && !native.includes('简介不发'));
        assert.ok(!native.includes('# Roleplay Mode'), 'built-in presets are paused');

        // 换回软件预设，一切照旧。
        await page.evaluate(() => qa.navigateWorkspace('presets'));
        await page.getByRole('button', { name: '换回软件预设' }).click();
        await page.waitForFunction(() => !qa.activeTavernPreset);
        const plain = await page.evaluate(async () => { const body = await say('再见'); return { text: body.messages.map(item => item.content).join('\n'), top: body.top_p }; });
        assert.ok(plain.text.includes('# Roleplay Mode') && !plain.text.includes('主提示原文'));
        assert.equal(plain.top, undefined);

        // 整包备份恢复到另一台设备。
        const saved = await page.evaluate(async () => {
            await qa.useTavernPreset('标准预设');
            window.exported = null;
            window.AndroidBridge = { isNativeApp: () => true, saveFile: bytes => { exported = bytes; } };
            await qa.exportAllData();
            await until(() => exported);
            delete window.AndroidBridge;
            return exported;
        });
        const other = await newContext(browser, { init: [fakeSite] });
        try {
            const next = await openApp(other);
            await next.evaluate(bytes => {
                const data = Uint8Array.from(atob(bytes), char => char.charCodeAt(0));
                qa.importAllData({ target: { files: [new File([data], 'backup.json', { type: 'application/json' })], value: 'x' } });
            }, saved);
            await next.waitForFunction(() => qa.streamImportPanel?.state.phase === 'confirm');
            await Promise.all([next.waitForEvent('load'), next.evaluate(() => qa.streamImportPanel.quickRestore())]);
            await next.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            const restored = await next.evaluate(async () => {
                const app = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                const card = (await RPHubStorage.getStoredValue('characters')).find(item => item.name === '测试角色');
                return { active: app.activeTavernPreset?.name, entries: app.activeTavernPreset?.entries.length, scenario: card.tavern.scenario, rules: card.worldInfo.filter(item => item.tavern).length,
                    vars: Object.keys(localStorage).filter(key => key.startsWith('rp-tavern-vars::')).map(key => localStorage.getItem(key)) };
            });
            assert.deepEqual(restored, { active: '标准预设', entries: golden.preset.prompt_order[0].order.length, scenario: golden.card.data.scenario, rules: 4, vars: Array(2).fill('{"口吻":"平静"}') }); // 两张卡各有一份变量
        } finally { await other.close(); }

        // 同名再导入可以另存；删掉正在用的一套会自动换回软件预设。
        await load.call(null).catch(() => {});
        await page.evaluate(async preset => { qa.navigateWorkspace('presets'); await wait(150); if (!/之前导入过/.test(document.body.innerText)) qa.importPresets(file('标准预设.json', preset)); await until(() => /之前导入过/.test(document.body.innerText)); await wait(200); press('另存一份'); await until(() => /「标准预设 \(2\)」已导入/.test(document.body.innerText)); await wait(200); press('先不用'); await wait(200); }, golden.preset);
        assert.deepEqual(await page.evaluate(() => qa.presetGroups.filter(group => group.tavern).map(group => [group.key, group.active])), [['标准预设', true], ['标准预设 (2)', false]]);
        await page.evaluate(async () => { qa.deletePresetGroup(qa.presetGroups.find(group => group.key === '标准预设')); await wait(200); press('确认'); await wait(300); });
        assert.deepEqual(await page.evaluate(() => [qa.settings.tavernPreset, qa.presetGroups.filter(group => group.tavern).length]), ['', 1]);
        assert.deepEqual(page.errors, []);
        console.log('PASS tavern presets send exactly like SillyTavern, survive restart and backup, and switch back cleanly');
    } finally { await context.close(); }
}

// 平台卡的世界书与正则只数真正的聊天楼层，酒馆预设中途插入、末尾补上的同角色消息不算。
async function mixedTail(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    try {
        const page = await openApp(context);
        await prepare(page);
        await page.evaluate(async () => {
            const rule = (position, content, depth) => ({ position, content, depth, comment: position, keys: ['船票'], scanDepth: 1 });
            await importCard({ data: { name: '船工', description: '【简介】', personality: '【人设】', first_mes: '【开场】',
                extensions: { rp_hub_watermark: 'rp-hub', regex_scripts: [{ scriptName: '只改当前输入', findRegex: '/原词/g', replaceString: '新词', placement: [1], promptOnly: true, maxDepth: 0 }] },
                character_book: { entries: [rule('global_note', '【港口】'), rule('user_top', '【玩家前】'), rule('assistant_top', '【角色前】'),
                    rule('at_depth', '【深度零{{user}}】', 0), rule('at_depth', '【深度一】', 1)] } } });
            const prompt = (identifier, role, content) => ({ identifier, name: identifier, role, content, system_prompt: false });
            const prompts = [
                ...['worldInfoBefore', 'charDescription', 'chatHistory'].map(identifier => ({ identifier, marker: true })),
                { ...prompt('insert', 'assistant', '【插入】'), injection_position: 1, injection_depth: 1 },
                prompt('suffixA', 'assistant', '【末尾助手】'), prompt('suffixU', 'user', '【末尾原词】')
            ];
            qa.navigateWorkspace('presets');
            qa.importPresets(file('渡口.json', { prompts, new_chat_prompt: '' }));
            await until(() => qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('已导入'));
            press('现在使用');
            await until(() => qa.activeTavernPreset?.name === '渡口');
            answer = '【旧回复】';
            await say('【旧原词】');
        });
        const send = () => page.evaluate(async () => (await say('【船票原词】')).messages.map(({ role, content }) =>
            [role, ...(content.match(/【[^】]+】/g) || [])]).filter(row => row.length > 1));
        const head = [['system', '【港口】'], ['system', '【人设】']], tail = [['assistant', '【末尾助手】'], ['user', '【末尾原词】']];
        assert.deepEqual(await send(), [...head, ['assistant', '【开场】'], ['user', '【旧原词】'], ['user', '【深度一】'],
            ['assistant', '【角色前】', '【旧回复】'], ['assistant', '【插入】'], ['user', `【深度零${golden.prompt.user.name}】`], ['user', '【玩家前】', '【船票新词】'], ...tail]);
        await page.evaluate(() => { qa.activeTavernPreset.entries.find(entry => entry.tavern.id === 'chatHistory').enabled = false; });
        assert.deepEqual(await send(), [...head, ...tail], 'without history no chat-only world entries or regexes reach the preset');
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

async function mixed(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    try {
        const page = await openApp(context);
        await prepare(page);
        // 平台自己的卡，加一份单独导入的酒馆世界书文件。
        const rule = (uid, comment, content, more = {}) => ({ uid, key: ['灯塔'], keysecondary: [], comment, content, constant: false, selective: true, selectiveLogic: 0, order: 100, position: 0, disable: false, probability: 100, useProbability: true, depth: 4, ...more });
        const book = { entries: { 0: rule(0, '双条件', '〔双条件〕好感{{addvar::好感::1}}{{getvar::好感}}', { keysecondary: ['夜晚'], selectiveLogic: 3 }), 1: rule(1, '持续', '〔持续〕', { sticky: 4, position: 4, depth: 1 }), 2: rule(2, '关着', '〔关着〕', { disable: true }) } };
        const imported = await page.evaluate(async book => {
            await importCard({ data: { name: '平台卡', description: '', personality: '人设', first_mes: '你来了。', extensions: { rp_hub_watermark: 'rp-hub' } } });
            qa.resourceScope = 'character';
            qa.importWorldInfo(file('book.json', book));
            await until(() => qa.worldInfo.filter(entry => entry.tavern).length === 3);
            return qa.currentCharacter.worldInfo.filter(entry => entry.tavern).map(entry => [entry.comment, entry.enabled, entry.position]);
        }, book);
        assert.deepEqual(imported, [['双条件', true, 'before_char'], ['持续', true, 'at_depth'], ['关着', false, 'before_char']]);

        const vars = () => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('rp-tavern-vars::')).map(key => localStorage.getItem(key)));
        const joined = body => body.messages.map(item => item.content).join('\n');
        const first = joined(await page.evaluate(() => say('夜晚的灯塔')));
        assert.ok(first.includes('〔双条件〕好感1') && first.includes('〔持续〕') && !first.includes('〔关着〕') && !first.includes('[双条件]'));
        assert.deepEqual(await vars(), ['{"好感":1}']);
        // 重新生成不会让持续、冷却越算越多。
        const timed = () => page.evaluate(() => JSON.stringify(qa.chatHistory.filter(item => item.role === 'user').at(-1).tavernTimed));
        const before = await timed();
        const again = joined(await page.evaluate(async () => { bodies.length = 0; void qa.regenerateMessage(qa.chatHistory.length - 1); await until(() => qa.showConfirmModal); await wait(150); press('确认'); await until(() => bodies.length); await until(() => !qa.isConversationBusy); await wait(150); return bodies[0]; }));
        assert.ok(again.includes('〔双条件〕好感2') && again.includes('〔持续〕'));
        assert.equal(await timed(), before);
        const later = joined(await page.evaluate(() => say('随便聊聊')));
        assert.ok(later.includes('〔持续〕') && !later.includes('〔双条件〕'), 'a sticky entry stays without its keyword');
        assert.ok(await page.evaluate(async () => { await until(() => qa.lastTriggeredWorldInfos.length); return JSON.stringify(qa.lastTriggeredWorldInfos).includes('持续'); }), 'the context viewer lists tavern entries');

        // 新分支接着原来的变量算；清空聊天时只清当前分支的。
        await page.evaluate(async () => { await qa.createStoryBranch(qa.chatHistory.length - 1); await until(() => !qa.storyBranchSwitching); });
        assert.deepEqual(await vars(), ['{"好感":2}', '{"好感":2}']);
        await page.evaluate(async () => { qa.clearChat(); await until(() => qa.showConfirmModal); await wait(150); press('确认'); await until(() => qa.chatHistory.length === 1); });
        assert.deepEqual(await vars(), ['{"好感":2}']);

        // 开着记忆系统时，总结照样进到酒馆预设的聊天记录里，被总结的原文不再发。
        await page.evaluate(async preset => {
            qa.navigateWorkspace('presets'); await wait(150); qa.importPresets(file('标准预设.json', preset)); await until(() => document.body.innerText.includes('已导入')); await wait(150); press('现在使用'); await until(() => qa.activeTavernPreset);
            await importCard({ data: { name: '记忆卡', description: '', personality: '人设', first_mes: '你来了。', extensions: { rp_hub_watermark: 'rp-hub' } } });
            const { uuid } = qa.currentCharacter, turns = [1, 2, 3, 4];
            await qa.selectCharacter(qa.characters.findIndex(card => card.name === '平台卡'));
            await RPHubStorage.setScopedStoredValue('chat', uuid, turns.flatMap(turn => [{ id: 'u' + turn, role: 'user', content: `玩家第${turn}轮`, isSelf: true }, { id: 'a' + turn, role: 'assistant', name: '记忆卡', content: `角色第${turn}轮` }]));
            await RPHubStorage.replaceMemoryScopeList(uuid, turns.slice(0, 3).map(turn => ({ id: 'm' + turn, no: turn, turn, classicMemory: true, summary: `第${turn}轮的总结`, sourceUserIds: ['u' + turn], sourceAssistantIds: ['a' + turn] })));
            Object.assign(qa.memorySettings, { enabled: true, mode: 'classic', summaryKeepFloors: 2 });
            await qa.selectCharacter(qa.characters.findIndex(card => card.uuid === uuid));
            await until(() => qa.chatHistory.length === 8);
        }, golden.preset);
        const remembered = await page.evaluate(() => say('还记得吗'));
        const text = joined(remembered);
        assert.ok(text.includes('第1轮的总结') && !text.includes('角色第1轮') && text.includes('角色第4轮') && text.includes('主提示原文'), text.slice(0, 900));
        assert.equal(remembered.messages.at(-1).content.includes('收尾原文。'), true, 'the closing prompt stays last');

        // 预设改名、同名替换后仍在使用。
        const using = () => page.evaluate(() => [qa.settings.tavernPreset, qa.activeTavernPreset?.entries.length, qa.presetGroups.filter(group => group.tavern).length]);
        await page.evaluate(async () => { qa.navigateWorkspace('presets'); await wait(150); qa.openPresetGroup('标准预设'); qa.openPresetGroupForm(true); qa.presetGroupDraft = '改过名'; qa.savePresetGroup(); await wait(100); });
        assert.deepEqual(await using(), ['改过名', 20, 1]);
        await page.evaluate(async preset => { qa.importPresets(file('改过名.json', preset)); await until(() => /之前导入过/.test(document.body.innerText)); await wait(200); press('替换'); await until(() => /「改过名」已导入/.test(document.body.innerText)); await wait(200); press('先不用'); await wait(200); }, golden.preset);
        assert.deepEqual(await using(), ['改过名', 20, 1]);

        // 导出全部分组再导回来，酒馆预设单独成一组；在平台分组里导入也不会并进去。
        const groups = await page.evaluate(async () => {
            let saved = null;
            window.AndroidBridge = { isNativeApp: () => true, saveFile: bytes => { saved = bytes; } };
            await qa.exportPresetGroups();
            await until(() => saved);
            delete window.AndroidBridge;
            const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(saved), char => char.charCodeAt(0))));
            data.groups = data.groups.filter(group => group.name === '改过名');
            data.groups.push({ ...data.groups[0], name: '改过名 (2)' });
            for (const target of [null, 'STA1N官方分组']) { const count = qa.presetGroups.length; qa.importPresets(file('全部分组.json', data), target); await until(() => qa.presetGroups.length > count); }
            return qa.presetGroups.map(group => [group.key, !!group.tavern, group.tavern ? group.items.length : 0]);
        });
        assert.deepEqual(groups, [['STA1N官方分组', false, 0], ['改过名', true, 20], ['改过名 (2)', true, 20], ['改过名 (2) (2)', true, 20], ['改过名 (3)', true, 20], ['改过名 (2) (3)', true, 20]]);
        assert.deepEqual(page.errors, []);
        console.log('PASS tavern world books, variables, regeneration, branches, memories and preset renaming work with native cards');
    } finally { await context.close(); }
}

(async () => {
    rules();
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { await Promise.all([cards(browser), presets(browser), mixed(browser), mixedTail(browser)]); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
