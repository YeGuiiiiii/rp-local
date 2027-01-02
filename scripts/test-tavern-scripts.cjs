// 酒馆脚本：卡片和预设自带的脚本、提示词模板、界面在独立页面里运行。
// 模板以真插件的输出为准（tests/tavern-golden.json）；脚本部分用一张自己编的测试卡走一遍玩家会遇到的流程，全程不联网。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');

const outline = require('./tavern-outline.cjs');

const { templates: golden, typeset } = JSON.parse(fs.readFileSync(path.join(__dirname, '../tests/tavern-golden.json'), 'utf8'));
const fence = '`'.repeat(3);

// 脚本用到的公共组件平时从 CDN 取，这里换成够用的替身。
const stubs = async context => context.route(/jsdelivr\.net/, route => {
    const url = route.request().url();
    if (url.includes('/zod@')) return route.fulfill({ contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'export const z = { looseObject: shape => ({ shape }) }; export const object = shape => ({ shape });' });
    if (url.endsWith('/part.html')) return route.fulfill({ contentType: 'text/html', headers: { 'Access-Control-Allow-Origin': '*' }, body: `<p id="外来"></p><script>document.getElementById('外来').textContent = '外来的也' + window.top.document.body.dataset.记号 + (window.top.SillyTavern.getContext().extensionSettings.EjsTemplate.enabled ? '，模板已启用' : '');</script>` });
    if (url.endsWith('.css')) return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'window.Vue ||= {};' });
});
const fakeSite = () => {
    const original = window.fetch, encoder = new TextEncoder();
    window.bodies = []; window.answers = [];
    window.fetch = async (input, init = {}) => {
        const url = String(input?.url || input);
        if (!url.includes('chat.invalid')) return original(input, init);
        if (!url.endsWith('/chat/completions')) return new Response('{"data":[]}', { headers: { 'Content-Type': 'application/json' } });
        bodies.push(JSON.parse(init.body));
        const answer = answers.shift() ?? '好。';
        if (typeof answer !== 'string') return new Response(JSON.stringify(answer), { headers: { 'Content-Type': 'application/json' } });
        return new Response(new ReadableStream({ async start(controller) {
            for (const part of answer.match(/[\s\S]{1,12}/g) || ['']) {
                controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: part } }] }) + '\n\n'));
                if (window.pace) await new Promise(resolve => setTimeout(resolve, window.pace));
            }
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
        } }), { headers: { 'Content-Type': 'text/event-stream' } });
    };
};
const prepare = (page, user = { name: '林夏', persona: '旅人' }) => page.evaluate(user => {
    Object.assign(qa.settings, { apiUrl: 'https://chat.invalid/v1', apiKey: 'chat-key', model: 'fixture', stream: true });
    Object.assign(qa.user, { name: user.name, description: user.persona, preferences: '' });
    window.file = (name, data) => ({ target: { files: [new File([JSON.stringify(data)], name, { type: 'application/json' })], value: '' } });
    window.until = async (check, label = String(check)) => { const deadline = performance.now() + 20000; while (!await check()) { if (performance.now() > deadline) throw new Error('等待超时：' + label); await wait(30); } };
    window.press = text => { const button = [...document.querySelectorAll('button')].filter(item => item.offsetParent && item.textContent.trim() === text).at(-1); if (!button) throw new Error('没有按钮：' + text); button.click(); };
    window.say = async (text, answer) => { qa.currentView = 'chat'; if (answer !== undefined) answers.push(answer); qa.userInput = text; await wait(80); await qa.sendMessage(); await until(() => !qa.isConversationBusy); return bodies.at(-1); };
    window.importCard = async card => { const count = qa.characters.length; await qa.importCharacter(file('card.json', card)); await until(() => qa.characters.length > count); await wait(400); qa.showAutoImageGenModal = false; };
    window.ready = () => until(() => qa.tavernScriptStatus === 'ready', '脚本准备好');
    window.guest = () => document.querySelector('.tavern-root-frame').contentWindow;
}, user);
const plain = value => JSON.parse(JSON.stringify(value ?? null));

// 一、提示词模板：三轮对话，发出的消息、变量、改写后的正文都和真插件相同。
async function templates(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page, golden.user);
        await page.evaluate(async ({ card, preset }) => {
            qa.settings.styleFilterEnabled = false;
            await importCard(card);
            await until(() => document.body.innerText.includes('自带的脚本吗'));
            press('运行');
            qa.importPresets(file('模板预设.json', preset));
            await until(() => document.body.innerText.includes('已导入'));
            press('现在使用');
            // 预设里也有模板，单独问一次。
            await until(() => qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('模板预设'));
            press('运行');
            await wait(300);
            await ready();
        }, golden);
        for (const [index, turn] of golden.turns.entries()) {
            const body = await page.evaluate(({ text, reply }) => say(text, reply), turn);
            const shown = list => list.map(item => item.role + '：' + item.content.trimEnd()).filter(text => text.length > 7);
            assert.deepEqual(shown(body.messages), shown(turn.messages), `prompt of turn ${index + 1}`);
            const last = await page.evaluate(() => ({ content: qa.chatHistory.at(-1).content, sent: qa.chatHistory.at(-2).content, variables: qa.chatHistory.at(-1).tavernVars?.[0] }));
            assert.deepEqual(plain(last.variables), turn.variables, `variables of turn ${index + 1}`);
            assert.equal(last.content, turn.content);
            assert.equal(last.sent, turn.sent, 'a template typed by the player runs once and is replaced by its result');
        }
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 二、测试卡：一个记账脚本，一个用酒馆各种功能的脚本，一块状态栏。
const ledger = `
const 读 = id => getVariables({ type: 'message', message_id: id }).金币 ?? 0;
initializeGlobal('账本', { 读 });
eventOn(tavern_events.MESSAGE_RECEIVED, async id => {
    const before = id > 1 ? 读(id - 2) : 0, text = getChatMessages(id)[0].message, hit = /<金币>([+-]\\d+)<\\/金币>/.exec(text);
    await insertOrAssignVariables({ 金币: before + Number(hit?.[1] || 0) }, { type: 'message', message_id: id });
    await setChatMessages([{ message_id: id, message: text.replace(hit?.[0] || '', '').trimEnd() + '\\n\\n<状态栏/>' }]);
});
eventOn(getButtonEvent('加钱'), () => insertOrAssignVariables({ 金币: 读('latest') + 100 }, { type: 'message' }));
eventOn(getButtonEvent('问一句'), async () => { const answer = await SillyTavern.callGenericPopup('要继续吗？', SillyTavern.POPUP_TYPE.CONFIRM); updateVariablesWith(table => ({ ...table, 回答: answer }), { type: 'chat' }); });
updateVariablesWith(table => ({ ...table, 次数: (table.次数 || 0) + 1 }), { type: 'script' });
`;
const tools = `
await waitGlobalInitialized('账本');
window.parent.试验 = async () => {
    const book = getCharWorldbookNames('current').primary, result = { 名字: getScriptName(), 书名: book };
    await updateWorldbookWith(book, entries => entries.map(entry => entry.name === '关着的' ? { ...entry, enabled: true, content: '【新开的】' + entry.content } : entry));
    result.条目 = (await getLorebookEntries(book)).map(entry => [entry.comment, entry.enabled, entry.type]);
    result.管道 = await triggerSlash('/setvar key=数 5 | /addvar key=数 3 | /getvar 数');
    result.宏 = substitudeMacros('{{char}}看着{{user}}，{{getvar::数}}');
    await updateTavernRegexesWith(list => list.map(item => item.script_name === '改称呼' ? { ...item, enabled: false } : item), { type: 'character' });
    result.正则 = getTavernRegexes({ type: 'character' }).map(item => [item.script_name, item.enabled]);
    result.自己请求 = await generateRaw({ user_input: '只回一个字', ordered_prompts: [{ role: 'system', content: '【裁判】{{user}}' }, 'user_input'] });
    result.自定义宏 = substitudeMacros('{{相加::2::{{getvar::数}}}}');
    result.网页 = [new showdown.Converter().makeHtml('**粗** 字').trim(), formatAsDisplayedMessage('*看* <script>1</script>').trim()];
    await SillyTavern.getContext().accountStorage.setItem('试', '1');
    const store = window.parent.SillyTavern.libs.localforage;
    await store.setItem('存', { 值: 1 });
    result.存储 = [(await store.getItem('存')).值, store.config().name];
    result.不支持 = await createWorldbook('新书').then(() => '', error => error.message);
    return result;
};
window.parent.事件楼层 = [];
for (const name of [tavern_events.GENERATION_STARTED, tavern_events.MESSAGE_SENT, tavern_events.MESSAGE_RECEIVED]) eventOn(name, () => { window.parent.事件楼层.push(name + ' ' + getLastMessageId() + ' ' + $('#send_textarea', window.parent.document).val()); });
eventOn(tavern_events.CHAT_COMPLETION_SETTINGS_READY, data => { data.temperature = 0.3; data.reasoning_effort = 'low'; });
// 世界书载入时临时加一条、去掉一条，只在这一轮有效。
eventOn(tavern_events.WORLDINFO_ENTRIES_LOADED, lore => {
    lore.characterLore = lore.characterLore.filter(entry => entry.comment !== '要拿掉的');
    lore.characterLore.push({ ...lore.characterLore[0], uid: 900, comment: '临时加的', content: '【临时加的】' });
});
eventOn(tavern_events.WORLD_INFO_ACTIVATED, entries => { window.parent.触发过 = entries.map(entry => entry.world + '/' + entry.comment).sort(); });
SillyTavern.macros.register('相加', { unnamedArgs: 2, handler: ({ unnamedArgs: [a, b] }) => String(Number(a) + Number(b)) });
injectPrompts([{ id: '提醒', position: 'in_chat', depth: 1, role: 'system', content: '【注入】记得关灯', should_scan: true }]);
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, data => { data.chat.push({ role: 'system', content: '【脚本加的】{{get_message_variable::金币}}' }); });
`;
const panel = `<div id="栏">载入中</div><button id="去">去集市</button><script>
$(async () => {
    await waitGlobalInitialized('账本');
    const floor = getCurrentMessageId(), show = () => $('#栏').text('第' + floor + '楼 金币 ' + (getVariables({ type: 'message', message_id: floor }).金币 ?? 0) + ' 账本 ' + window.parent.账本.读(floor) + ' 上层 ' + window.parent.TavernHelper.getVariables({ type: 'message', message_id: floor }).金币);
    show();
    $('#去').on('click', () => triggerSlash('/setinput 去集市'));
});
</script><div style="height:300px"></div>`;
const entry = (id, comment, content, more = {}) => ({ id, keys: more.keys || [], secondary_keys: [], comment, content, constant: !more.keys, selective: false, insertion_order: 100 + id, enabled: more.enabled !== false, position: 'before_char', use_regex: true, extensions: { position: 0, depth: 4, probability: 100, useProbability: true, role: 0 } });
const regex = (scriptName, findRegex, replaceString, more) => ({ id: scriptName, scriptName, findRegex, replaceString, trimStrings: [], placement: [2], disabled: false, markdownOnly: false, promptOnly: false, runOnEdit: true, substituteRegex: 0, minDepth: null, maxDepth: null, ...more });
const card = {
    spec: 'chara_card_v3', spec_version: '3.0',
    data: {
        name: '守夜人', description: '守着灯塔。', personality: '', scenario: '', first_mes: '门开着。', alternate_greetings: [], mes_example: '', system_prompt: '', post_history_instructions: '', creator_notes: '', tags: [], creator: '', character_version: '1',
        extensions: {
            regex_scripts: [regex('状态栏', '<状态栏/>', `${fence}html\n<body>${panel}</body>\n${fence}`, { markdownOnly: true }), regex('状态栏不发送', '/\\s*<状态栏\\/>/g', '', { promptOnly: true }), regex('改称呼', '/灯塔/g', '塔楼', { promptOnly: true })],
            tavern_helper: { scripts: [
                { type: 'script', id: 'ledger', name: '记账', enabled: true, content: ledger, button: { enabled: true, buttons: [{ name: '加钱', visible: true }, { name: '问一句', visible: true }, { name: '藏起来的', visible: false }] }, data: {} },
                { type: 'folder', name: '文件夹', enabled: true, scripts: [{ type: 'script', id: 'tools', name: '工具', enabled: true, content: tools }] },
                { type: 'script', id: 'broken', name: '坏的', enabled: true, content: 'throw new Error("故意出错")' }
            ], variables: {} }
        },
        character_book: { name: '灯塔手册', entries: [entry(1, '常驻', '灯塔有三层。'), entry(2, '关着的', '地下室的门', { enabled: false }), entry(3, '靠注入触发', '【被注入带出来】{{相加::1::2}}层', { keys: ['关灯'] }), entry(4, '要拿掉的', '【要拿掉的】')] }
    }
};
async function scripts(browser) {
    const context = await newContext(browser, { init: [fakeSite], persistFiles: true });
    await stubs(context);
    try {
        let page = await openApp(context);
        await prepare(page);
        // 平台自己的卡不会启动这套环境，也不会多问。
        await page.evaluate(() => importCard({ data: { name: '平台卡', description: '简介', personality: '人设', first_mes: '嗨', extensions: { rp_hub_watermark: 'rp-hub' } } }));
        assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.tavern-root-frame').length, qa.tavernScriptStatus, qa.globalConfirmModal.show]), [0, 'off', false]);

        // 第一次打开先问；不运行时照常聊天，模板和脚本都不起作用。
        await page.evaluate(async card => { await importCard(card); await until(() => qa.globalConfirmModal.show); }, card);
        assert.match(await page.evaluate(() => qa.globalConfirmModal.title + qa.globalConfirmModal.message), /运行「守夜人」自带的脚本吗？这张卡带了 3 个脚本/);
        await page.evaluate(() => press('不运行'));
        assert.ok(!(await page.evaluate(() => say('你好', '你好。'))).messages.some(item => /脚本加的|注入/.test(item.content)));
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).tavernVars), undefined);

        // 在编辑页打开，脚本立刻开始工作。
        await page.evaluate(async () => { qa.currentView = 'characters'; await wait(150); await qa.editCharacter(qa.characters.findIndex(item => item.name === '守夜人')); await wait(200); qa.editorTab = 'tavern'; });
        await page.getByRole('switch', { name: '运行这张卡的脚本' }).dispatchEvent('click');
        await page.evaluate(async () => { await ready(); qa.closeCharacterEditor(); qa.currentView = 'chat'; });
        assert.deepEqual(await page.evaluate(() => qa.tavernButtons.map(item => item.name)), ['加钱', '问一句']);
        assert.ok(await page.evaluate(() => qa.tavernScripts.logs.some(item => item.where.includes('坏的') && item.text.includes('故意出错'))), 'one broken script does not stop the others');

        // 一轮：注入、触发世界书、脚本加的消息、变量宏，以及回复处理。
        const first = await page.evaluate(() => say('我捡到了钱', '她笑了。“给你。”，然后转身。\n<金币>+10</金币>')), sent = first.messages.map(item => item.content);
        assert.ok(sent.some(text => text.includes('【注入】记得关灯')));
        assert.ok(sent.some(text => text.includes('【被注入带出来】3层')), 'injected text takes part in the world book scan, and a macro added by a script works in the book');
        assert.ok(sent.some(text => text.includes('【脚本加的】')));
        assert.ok(sent.some(text => text.includes('【临时加的】')) && !sent.some(text => text.includes('【要拿掉的】')), 'a script can add and remove entries for one turn');
        assert.deepEqual(await page.evaluate(() => guest().触发过), ['灯塔手册/临时加的', '灯塔手册/常驻', '灯塔手册/靠注入触发']);
        assert.equal(await page.evaluate(() => qa.worldInfo.filter(item => item.tavern).length), 4, 'the book itself is not changed');
        assert.ok(sent.some(text => text.includes('塔楼有三层')) || sent.some(text => text.includes('灯塔有三层')));
        const coins = () => page.evaluate(() => qa.chatHistory.filter(item => item.role === 'assistant').map(item => item.tavernVars?.[0]?.金币 ?? null));
        assert.deepEqual(await coins(), [null, null, 10]);
        assert.deepEqual(await page.evaluate(() => guest().事件楼层), ['generation_started 2 我捡到了钱', 'message_sent 3 ', 'message_received 4 '], 'events see the same floors and input box as in SillyTavern');
        assert.deepEqual([first.temperature, first.reasoning_effort], [0.3, 'low'], 'a script can change request settings at the last step');
        assert.match(await page.evaluate(() => qa.chatHistory.at(-1).content), /然后转身。\n\n<状态栏\/>$/);

        // 状态栏：读得到自己那一楼的变量，也能用脚本放在上层页面的东西；高度跟着内容，按钮能往输入框填字。
        const frame = page.frameLocator('[data-chat-index="4"] iframe');
        await frame.getByText('第4楼 金币 10 账本 10 上层 10').waitFor();
        await page.waitForFunction(() => parseInt(document.querySelector('[data-chat-index="4"] iframe').style.height) > 300);
        await frame.getByRole('button', { name: '去集市' }).click();
        await page.waitForFunction(() => qa.userInput === '去集市');

        // 脚本按钮改变量，界面跟着刷新；下一轮接着算，发给模型的是新数值。
        await page.evaluate(() => qa.pressTavernButton(qa.tavernButtons[0]));
        await page.waitForFunction(() => qa.chatHistory.at(-1).tavernVars[0].金币 === 110);
        const second = await page.evaluate(() => say('再来', '<金币>-5</金币>花掉一些。'));
        assert.ok(second.messages.some(item => item.content.includes('【脚本加的】110')), 'variable macros use the latest values');
        assert.ok(!second.messages.some(item => item.content.includes('<状态栏/>')));
        assert.deepEqual(await coins(), [null, null, 110, 105]);

        // 重新生成按上一楼重新算；删掉一轮，变量跟着退回。
        await page.evaluate(async () => { answers.push('<金币>+1</金币>换个说法。'); qa.regenerateMessage(qa.chatHistory.length - 1); await wait(200); press('确认'); await wait(300); await until(() => !qa.isConversationBusy); });
        assert.deepEqual(await coins(), [null, null, 110, 111]);
        await page.evaluate(async () => { const count = qa.chatHistory.length; qa.deleteMessage(count - 2); await wait(200); press('确认'); await until(() => qa.chatHistory.length === count - 2 && !qa.toasts.some(item => item.message.includes('失败'))); await wait(300); });
        assert.deepEqual(await coins(), [null, null, 110]);

        // 世界书、正则、斜杠命令、自己请求模型。
        const result = await page.evaluate(async () => { answers.push('好'); return guest().试验(); });
        assert.deepEqual(result, { 名字: '工具', 书名: '灯塔手册', 条目: [['常驻', true, 'constant'], ['关着的', true, 'constant'], ['靠注入触发', true, 'selective'], ['要拿掉的', true, 'constant']], 管道: '8', 宏: '守夜人看着林夏，8', 正则: [['状态栏', true], ['状态栏不发送', true], ['改称呼', false]], 自己请求: '好', 自定义宏: '10', 网页: ['<p><strong>粗</strong> 字</p>', '<p><em>看</em> </p>'], 存储: [1, 'rp-tavern-scripts'], 不支持: '本软件暂不支持 新建世界书' });
        assert.deepEqual(await page.evaluate(() => bodies.at(-1).messages.map(item => item.role + item.content)), ['system【裁判】林夏', 'user只回一个字', 'system【脚本加的】110']);
        assert.ok((await page.evaluate(() => say('看看地下室', '嗯。'))).messages.some(item => item.content.includes('【新开的】地下室的门')));

        // 脚本弹窗盖住全部，系统返回键能关；离开聊天页就收起来。
        await page.evaluate(() => { qa.pressTavernButton(qa.tavernButtons[1]); });
        await page.waitForFunction(() => document.querySelector('.tavern-root-frame').classList.contains('is-full'));
        await page.evaluate(async () => { qa.currentView = 'settings'; await wait(50); });
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.tavern-root-frame')).visibility), 'hidden');
        await page.evaluate(() => { qa.currentView = 'chat'; });
        await page.frameLocator('.tavern-root-frame').getByText('是', { exact: true }).click();
        await page.waitForFunction(() => !document.querySelector('.tavern-root-frame').classList.contains('is-visible') && guest().SillyTavern.getContext().chatMetadata.variables.回答 === 1);

        // 这台设备放不下时要告诉玩家，不能悄悄丢掉。
        await page.evaluate(async () => {
            const original = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) { if (String(key).startsWith('rp-tavern-vars')) throw new DOMException('满了', 'QuotaExceededError'); return original.call(this, key, value); };
            guest().TavernHelper.insertOrAssignVariables({ 很多: 1 }, { type: 'chat' });
            await until(() => qa.toasts.some(item => item.message.includes('这台设备放不下')), '存不下的提示');
            Storage.prototype.setItem = original;
        });

        // 变量更新里的 JSON 不能被文风过滤弄坏。
        const json = '<UpdateVariable>\n<JSONPatch>[{"op":"replace","path":"/a","value":"甲"},{"op":"remove","path":"/b"}]</JSONPatch>\n</UpdateVariable>';
        await page.evaluate(text => say('继续', '她说“好。”，走了。\n' + text), json);
        assert.ok((await page.evaluate(() => qa.chatHistory.at(-1).content)).includes(json));

        // 重开软件：不再询问，变量、脚本自己的存档都在，能接着聊。
        const before = await coins();
        await page.evaluate(() => wait(900));
        await page.close();
        page = await openApp(context);
        await prepare(page);
        await page.evaluate(async () => { qa.currentView = 'chat'; await ready(); });
        assert.equal(await page.evaluate(() => qa.globalConfirmModal.show), false);
        assert.deepEqual(await page.evaluate(() => qa.chatHistory.filter(item => item.role === 'assistant').map(item => item.tavernVars?.[0]?.金币 ?? null)), before);
        assert.ok(await page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith('rp-tavern-scriptdata::') && key.endsWith('/ledger'))?.[1].includes('"次数":2')), 'a script keeps its own data between runs');
        await page.evaluate(() => say('我回来了', '<金币>+2</金币>欢迎。'));
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).tavernVars[0].金币), before.at(-1) + 2);

        // 切到平台卡，环境整个撤掉。
        await page.evaluate(async () => { await qa.selectCharacter(qa.characters.findIndex(item => item.name === '平台卡')); await until(() => qa.tavernScriptStatus === 'off'); });
        assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.tavern-root-frame').length, qa.tavernButtons.length]), [0, 0]);
    } finally { await context.close(); }
}

// 三、预设的脚本：改写请求、处理回复、登记工具，走的是和酒馆一样的入口。
const routed = `
const original = window.parent.fetch;
window.parent.fetch = async (input, init) => {
    if (!String(input).includes('/api/backends/chat-completions/generate')) return original(input, init);
    const body = JSON.parse(init.body);
    body.messages = [{ role: 'system', content: body.messages.filter(item => item.role === 'system').map(item => item.content).join('\\n') }, ...body.messages.filter(item => item.role !== 'system')];
    body.top_p = 0.5;
    const response = await original(input, { ...init, body: JSON.stringify(body) });
    const text = await response.text();
    return new Response(text.replaceAll('苹果', '梨子'), { status: response.status, headers: response.headers });
};
// 世界书触发之后换掉玩家那句话，预设里的宏要用换过的。
eventOn(tavern_events.WORLD_INFO_ACTIVATED, () => { const last = SillyTavern.chat.at(-1); if (last.is_user && last.mes === '换掉这句') last.mes = '已经换了'; });
SillyTavern.getContext().registerFunctionTool({ name: 'look_up', description: '查资料', parameters: { type: 'object', properties: { 词: { type: 'string' } } }, action: async ({ 词 }) => 词 + '：在二楼' });
`;
async function presets(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const preset = { ...golden.preset, prompts: golden.preset.prompts.map(item => item.identifier === 'main' ? { ...item, content: '【主提示】上一句：{{lastUserMessage}}' } : item), function_calling: true, extensions: { tavern_helper: { scripts: [{ type: 'script', id: 'route', name: '改写', enabled: true, content: routed }], variables: {} } } };
        await page.evaluate(async ({ preset }) => {
            await importCard({ spec: 'chara_card_v3', data: { name: '店主', description: '卖水果。', first_mes: '欢迎。', personality: '', scenario: '', mes_example: '', extensions: {}, character_book: { name: '价目', entries: [{ id: 1, keys: [], comment: '价钱', content: '苹果两块。', constant: true, enabled: true, insertion_order: 1, position: 'before_char', extensions: {} }] } } });
            qa.importPresets(file('带脚本.json', preset));
            await until(() => document.body.innerText.includes('已导入'));
            press('现在使用');
            await until(() => qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('带脚本'));
            press('运行');
            await wait(100);
            await ready();
        }, { preset });
        const tool = { choices: [{ message: { role: 'assistant', content: '', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'look_up', arguments: '{"词":"苹果"}' } }] }, finish_reason: 'tool_calls' }] };
        await page.evaluate(async tool => { answers.push(tool, '苹果在二楼。'); await say('苹果在哪'); }, tool);
        const requests = await page.evaluate(() => bodies.map(body => ({ roles: body.messages.map(item => item.role), top_p: body.top_p, tools: body.tools?.map(item => item.function.name), last: body.messages.at(-1).content })));
        assert.equal(requests.length, 2, 'the tool result is sent back once');
        assert.equal(requests[0].roles.filter(role => role === 'system').length, 1, 'the script merged the system messages');
        assert.equal(requests[0].top_p, 0.5);
        assert.deepEqual(requests[0].tools, ['look_up']);
        assert.equal(requests[1].last, '梨子：在二楼', 'the tool runs with the arguments the script let through');
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), '梨子在二楼。', 'the script also rewrites the reply');
        const swapped = await page.evaluate(async () => (await say('换掉这句', '好。')).messages[0].content);
        assert.match(swapped, /上一句：已经换了/, 'macros use what a script changed after the world book scan');
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-2).content), '已经换了');
        // 接口出错时，原来的说明要原样到玩家眼前。
        await page.evaluate(async () => { answers.push({ error: { message: '额度用完了' } }); await say('再问一次'); });
        assert.match(await page.evaluate(() => JSON.stringify(qa.chatHistory.at(-1))), /额度用完了/);
        // 关掉预设的脚本，请求恢复原样。
        await page.evaluate(async () => { qa.tavernScripts.allowPreset('带脚本', false); await until(() => qa.tavernScriptStatus === 'off'); await say('最后问一次', '苹果。'); });
        assert.equal(await page.evaluate(() => bodies.at(-1).top_p), undefined, 'the default value is not sent');
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), '苹果。');
    } finally { await context.close(); }
}

// 四、脚本直接改聊天页：加样式、补内容、接点击，软件里都要看得到，界面不能因此重新载入。
const painter = `
const page = window.parent.document;
$('head', page).append('<style id="卡样式">#chat .mes_text .选项{color:rgb(1, 2, 3)} .mes[is_user="true"] .mes_text{letter-spacing:2px} html[data-paper="night"] .mes_text .选项{color:rgb(4, 5, 6)}</style>');
window.parent.见过 = [];
// 和许多卡一样，先等别的脚本就绪，再把接口挂到上层页面给界面用。
waitGlobalInitialized('底座').then(() => { window.parent.桥 = '桥搭好了'; });
eventOn(tavern_events.CHARACTER_MESSAGE_RENDERED, id => {
    const text = $('#chat .mes[mesid="' + id + '"] .mes_text', page);
    window.parent.见过.push([id, text.length, text.find('.custom-选项').length]);
    text.append('<em class="脚注" onclick="alert(1)">第' + id + '楼</em>');
    text[0].append(Object.assign(page.createElement('script'), { type: 'text/plain', textContent: '1' }));
    // 酒馆的图片目录：存进去，拿到地址，当图片用；这一楼的附加数据直接改，靠 saveChat 存下来。
    fetch('/api/images/upload', { method: 'POST', headers: SillyTavern.getRequestHeaders(), body: JSON.stringify({ image: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGNkYPj/n4GBgYGJAQoAHxcCAk+Uzr4AAAAASUVORK5CYII=', format: 'png', ch_name: '画匠', filename: '小图' + id }) }).then(response => response.json()).then(({ path }) => {
        text.append($('<img class="插图">').attr('src', path));
        (SillyTavern.chat[id].extra ||= {}).pic = path;
        return SillyTavern.saveChat();
    });
});
page.addEventListener('click', event => {
    const button = event.target.closest('#chat .选项'), box = page.querySelector('#send_textarea');
    if (!button || !box.getClientRects().length) return;
    box.value = (box.value ? box.value + '，' : '') + button.textContent;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    button.classList.add('选中');
    button.parentElement.querySelector('small').textContent = '已放进输入框';
});
`;
async function chatPage(browser) {
    const context = await newContext(browser, { init: [fakeSite], persistFiles: true });
    await stubs(context);
    try {
        let page = await openApp(context);
        await prepare(page);
        let opened = 0;
        page.on('request', request => { if (/tavern\/page\.html/.test(request.url())) opened++; });
        const board = `<!doctype html><html><body><p id="楼">…</p><p id="桥"></p><div style="height:120px"></div><script>document.getElementById('楼').textContent = '我在第' + frameElement.closest('.mes').getAttribute('mesid') + '楼'; frameElement.classList.add('认出自己'); document.getElementById('桥').textContent = parent.桥 || '桥还没搭好';</script></body></html>`;
        await page.evaluate(async card => { await importCard(card); await until(() => qa.globalConfirmModal.show); press('运行'); await ready(); qa.currentView = 'chat'; }, { spec: 'chara_card_v3', data: { name: '画匠', description: '画画。', first_mes: '开场。', personality: '', scenario: '', mes_example: '', extensions: {
            regex_scripts: [regex('选项', '/\\[选择\\](.+?)\\[\\/选择\\]/g', '<nav class="选择区"><button type="button" class="选项">$1</button><small></small></nav>', { markdownOnly: true }), regex('页眉', '/【(.+?)】/g', '<header class="页眉"><%= "" %>$1</header>', { markdownOnly: true }),
                regex('面板', '<面板/>', `${fence}html\n${board}\n${fence}`, { markdownOnly: true, maxDepth: 1 })],
            tavern_helper: { scripts: [{ type: 'script', id: 'painter', name: '画', enabled: true, content: painter }, { type: 'script', id: 'base', name: '底座', enabled: true, content: "/* 冒充 MagVarUpdate/artifact/bundle.js 一类的底座，载入要一会儿 */ await new Promise(resolve => setTimeout(resolve, 400)); await insertOrAssignVariables({ stat_data: { 金币: 1 } }, { type: 'message', message_id: 0 }); eventOn('mag_invoke_mvu', () => {}); initializeGlobal('底座', {}); initializeGlobal('Mvu', {});" }], variables: {} } } } });
        // 慢慢写：写到一半时脚本就看得到已经写出来的部分，和酒馆一样；里面的模板每算好一次，只重画这一条。
        await page.evaluate(() => { window.pace = 150; window.writing = say('你好', '【钟楼】\n\n她抬起头。\n\n' + '风很大，纸被吹得满地都是。'.repeat(6) + '\n\n[选择]去集市[/选择]\n\n<面板/>'); });
        await page.waitForFunction(() => /她抬起头/.test(guest().document.querySelector('#chat .mes[mesid="2"] .mes_text')?.textContent) && !qa.chatHistory[2].content.includes('<面板'));
        assert.deepEqual(await page.evaluate(async () => {
            const original = qa.messageUsesWideLayout, drawn = new Set();
            qa.messageUsesWideLayout = message => { drawn.add(qa.chatHistory.findIndex(item => item.id === message.id)); return original(message); };
            await until(() => qa.chatHistory[2].content.includes('<面板'));
            qa.messageUsesWideLayout = original;
            return [...drawn].filter(index => index !== 2);
        }), [], 'only the floor being written is drawn again');
        await page.evaluate(async () => { await writing; window.pace = 0; });
        const row = '[data-chat-index="2"] .markdown-body ';
        await page.locator(row + '.脚注').getByText('第2楼').waitFor();
        assert.deepEqual(await page.evaluate(() => guest().见过), [[2, 1, 1]], 'the floor is already in the chat page when the script is told about it');
        assert.deepEqual(await page.evaluate(row => [document.querySelector(row + '.脚注').hasAttribute('onclick'), document.querySelectorAll(row + 'script').length], row), [false, 0], 'what a script wrote carries no code into the app');
        const color = () => page.evaluate(row => getComputedStyle(document.querySelector(row + '.选项')).color, row);
        assert.equal(await color(), 'rgb(1, 2, 3)');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-chat-index="1"] .markdown-body p')).letterSpacing), '2px');
        assert.notEqual(await page.evaluate(() => { const box = document.createElement('div'); box.className = 'mes_text markdown-body'; box.innerHTML = '<button class="选项">外面</button>'; document.body.append(box); const value = getComputedStyle(box.firstChild).color; box.remove(); return value; }), 'rgb(1, 2, 3)', 'card styles stay inside the chat');
        assert.equal(await page.locator(row + 'header.页眉').innerText(), '钟楼', 'a header survives next to a whole page');
        await page.frameLocator(row + 'iframe').getByText('我在第2楼').waitFor();
        await page.waitForFunction(row => document.querySelector(row + 'iframe').classList.contains('认出自己') && document.querySelector(row + 'iframe').offsetHeight > 120, row);

        // 脚本存的图片：软件里显示得出来，地址记在这一楼上。
        await page.waitForFunction(row => document.querySelector(row + '.插图')?.naturalWidth === 2, row);
        await page.waitForFunction(() => qa.chatHistory[2].tavernExtra?.pic === '/user/images/画匠/小图2.png');
        assert.deepEqual(await page.evaluate(async () => { const response = await guest().fetch('/user/images/画匠/小图2.png'), version = await guest().fetch('/version').then(item => item.json()); return [response.status, (await response.blob()).type, version.pkgVersion]; }), [200, 'image/png', '1.19.1']);

        // 点击转给脚本，它改的内容原地更新，界面还是原来那个。
        const before = opened;
        await page.evaluate(row => { document.querySelector(row + 'iframe').contentWindow.还是我 = true; qa.userInput = '先等等'; }, row);
        await page.waitForTimeout(250);
        await page.locator(row + '.选项').click();
        await page.waitForFunction(() => qa.userInput === '先等等，去集市');
        await page.locator(row + 'small').getByText('已放进输入框').waitFor();
        assert.equal(await page.evaluate(row => document.querySelector(row + '.选项').classList.contains('选中'), row), true);
        assert.deepEqual([await page.evaluate(row => document.querySelector(row + 'iframe').contentWindow.还是我, row), opened], [true, before], 'the page keeps running');
        await page.evaluate(() => { guest().document.documentElement.dataset.paper = 'night'; });
        await page.waitForFunction(row => getComputedStyle(document.querySelector(row + '.选项')).color === 'rgb(4, 5, 6)', row);

        // 只对最近几条生效的正则：旧楼保持脚本改好的样子，脚本要求重排时才收起面板；每轮只载入一次界面。
        await page.evaluate(() => { qa.userInput = ''; return say('再来', '她点头。\n\n<面板/>'); });
        await page.frameLocator('[data-chat-index="4"] iframe').getByText('我在第4楼').waitFor();
        assert.equal(opened, before + 1);
        assert.deepEqual([await page.locator(row + 'iframe').count(), await page.locator(row + '.脚注').count()], [1, 1]);
        await page.evaluate(() => guest().SillyTavern.getContext().updateMessageBlock(2));
        await page.waitForFunction(row => !document.querySelector(row + 'iframe') && !document.querySelector(row + '.脚注') && document.querySelector(row + '.选项'), row);
        await page.locator(row + '.选项').click();
        await page.waitForFunction(() => qa.userInput === '去集市');

        // “接着写”什么也没写出来：内容没变，脚本给这一楼加的东西也还在。
        await page.evaluate(async () => { qa.userInput = ''; answers.push(''); await guest().SillyTavern.getContext().generate('continue').catch(() => {}); await until(() => !qa.isConversationBusy); await wait(300); });
        assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('[data-chat-index="4"] .脚注').length, qa.chatHistory[4].content.startsWith('她点头。')]), [1, true]);
        await page.frameLocator('[data-chat-index="4"] iframe').getByText('我在第4楼').waitFor();

        // 重新打开软件：脚本都装好了才打开界面，界面用得到脚本挂在上层页面的东西。
        await page.evaluate(() => wait(900));
        assert.deepEqual(page.errors, []);
        await page.close();
        page = await openApp(context);
        await prepare(page);
        await page.evaluate(async () => { qa.currentView = 'chat'; await ready(); });
        await page.frameLocator('[data-chat-index="4"] iframe').getByText('桥搭好了').waitFor();
        await page.locator(row + '.选项').click();
        await page.locator(row + '.选项.选中').waitFor();

        // 离开聊天页再回来，脚本改过的样子还在；关掉脚本后全部撤走。
        await page.evaluate(async () => { qa.currentView = 'settings'; await wait(200); qa.currentView = 'chat'; });
        await page.locator(row + '.选项.选中').waitFor();
        await page.evaluate(async () => { qa.tavernScripts.allowCard(qa.currentCharacter, false); await until(() => qa.tavernScriptStatus === 'off'); });
        await page.waitForFunction(row => !document.querySelector(row + '.脚注') && !document.getElementById('tavern-chat-css') && !document.documentElement.dataset.paper, row);
        // 不让运行时，界面照平台原来的办法显示；这张卡的代码在那里找不到酒馆的楼层，会报错，不算数。
        page.errors.length = 0;
        // 删掉这张卡，它存的图片也一起清掉。
        const stored = () => page.evaluate(() => new Promise((resolve, reject) => { const task = indexedDB.open('rp-tavern-scripts'); task.onerror = () => reject(task.error); task.onsuccess = () => { const keys = task.result.transaction('files').objectStore('files').getAllKeys(); keys.onsuccess = () => { task.result.close(); resolve(keys.result); }; }; }));
        assert.deepEqual(await stored(), ['/user/images/画匠/小图2.png', '/user/images/画匠/小图4.png']);
        await page.evaluate(async () => { const count = qa.characters.length; qa.currentView = 'characters'; qa.deleteCharacter(qa.characters.findIndex(item => item.name === '画匠')); await wait(250); press('确认'); await until(() => qa.characters.length < count); await wait(300); });
        assert.deepEqual(await stored(), []);
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 五、正文排版：每一段都和真酒馆的结果比结构，再看聊天里显示出来的样子。别的卡还用软件原来的规则。
async function typesetting(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const body = '[data-chat-index="0"] .markdown-body';
        assert.deepEqual(await page.evaluate(() => { const html = qa.renderMarkdown('###普通卡\n\n“你好。”'); return [html.includes('###普通卡'), html.includes('<q>'), !!window.showdown]; }), [true, false, false], 'other cards keep the usual rules and load nothing');
        await page.evaluate(async ({ card }) => { await importCard(card); qa.currentView = 'chat'; await until(() => RPTavernMarkdown.ready); }, { card: { spec: 'chara_card_v3', data: { name: '木工', description: '做框。', first_mes: '###开场\n\n“欢迎。”', personality: '', scenario: '', mes_example: '', extensions: {
            regex_scripts: [regex('外框', '/<外框>([\\s\\S]+?)<\\/外框>/g', `<div class="木框"><style>.木框{border:3px solid rgb(139, 69, 19);white-space:pre-wrap;background-image:url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><path d="M0 0h4v4z"/></svg>')}</style>\n$1\n</div>`, { markdownOnly: true })]
        } } } });
        for (const [source, expected] of typeset) assert.equal(await page.evaluate(({ source, outline }) => (0, eval)(`(${outline})`)(DOMPurify.sanitize(RPTavernMarkdown.toHtml(source))), { source, outline: outline.toString() }), expected, source);
        await page.waitForFunction(body => document.querySelector(body + ' h3')?.innerText === '开场' && document.querySelector(body + ' q'), body);
        const colors = await page.evaluate(body => { const q = document.querySelector(body + ' q'); return [getComputedStyle(q).color, getComputedStyle(q.closest('p')).color, getComputedStyle(q, '::before').content]; }, body);
        assert.notEqual(colors[0], colors[1], 'speech stands out');
        assert.equal(colors[2], 'none', 'the quotation marks are not doubled');
        // 样式里内嵌图案的外框不能丢；没开文风过滤时，空行照原样发给模型。
        await page.evaluate(() => { qa.settings.styleFilterEnabled = false; });
        await page.evaluate(() => say('继续', '<外框>\n第一段\n\n“第二段”\n</外框>\n\n\n\n尾巴'));
        const box = page.locator('[data-chat-index="2"] .木框');
        await box.waitFor();
        assert.deepEqual(await box.evaluate(node => { const style = getComputedStyle(node); return [style.borderTopColor, style.borderTopWidth, style.backgroundImage.includes('svg'), node.innerText.trim(), node.querySelectorAll('q').length]; }), ['rgb(139, 69, 19)', '3px', true, '第一段\n\n“第二段”', 1]);
        const sent = await page.evaluate(() => say('再来', '好。'));
        assert.ok(sent.messages.some(item => item.content.includes('</外框>\n\n\n\n尾巴')), 'blank lines are sent as written');
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 六、环境重启、换聊天、界面自己换内容和铺满窗口。脚本和界面都用 window.top 找酒馆的主页面。
// 脚本和软件同一个域名、分开两个域名，各走一遍。
async function lifecycle(browser, guest) {
    const context = await newContext(browser, { init: [fakeSite], guest });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const script = `const home = window.top; home.计数 = (home.计数 || 0) + 1; home.document.body.dataset.记号 = '找到了'; eventOn(tavern_events.CHAT_CHANGED, id => { (home.换过 ||= []).push([id, SillyTavern.getContext().chatId === id, SillyTavern.chat.length]); });`;
        const board = `<!doctype html><html><body><p id="记号"></p><button id="发">发出去</button><button id="收">收起来</button><button id="铺">铺满</button><button id="还">还原</button><button id="存">存文件</button><button id="新">新聊天</button><div id="别处"></div><div style="height:150px"></div><script>
const on = (id, run) => document.getElementById(id).onclick = run, home = window.top, frame = window.frameElement;
document.getElementById('记号').textContent = home.document.body.dataset.记号;
$('#别处').load('https://cdn.jsdelivr.net/gh/someone/card/part.html');
on('发', () => { const box = top.document.querySelector('#send_textarea'); box.value = '界面发的'; box.dispatchEvent(new Event('input', { bubbles: true })); top.document.querySelector('#send_but').click(); });
on('收', () => { frame.dataset.full = frame.srcdoc; frame.style.height = '36px'; frame.srcdoc = '<button onclick="frameElement.srcdoc = frameElement.dataset.full">点开</button>'; });
let style; on('铺', () => { style = frame.getAttribute('style'); for (const [name, value] of [['position', 'fixed'], ['inset', '0'], ['width', '100vw'], ['height', '100dvh'], ['z-index', '2147483000']]) frame.style.setProperty(name, value, 'important'); });
on('还', () => frame.setAttribute('style', style));
on('存', () => { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['存档内容'], { type: 'text/plain' })); link.download = '../我的/存档.txt'; link.click(); URL.revokeObjectURL(link.href); });
on('新', () => triggerSlash('/newchat'));
</script></body></html>`;
        // 装成应用时才有的保存通道，在卡片环境启动之前就位。
        await page.evaluate(() => { window.saved = []; window.AndroidBridge = { isNativeApp: () => true, saveFile: (data, name, type) => { saved.push([new TextDecoder().decode(Uint8Array.from(atob(data), char => char.charCodeAt(0))), name, type]); return 'OK:/下载/' + name; } }; });
        await page.evaluate(async card => { await importCard(card); await until(() => qa.globalConfirmModal.show); press('运行'); await ready(); await say('你好', '<面板/>'); }, { spec: 'chara_card_v3', data: { name: '管家', description: '管事。', first_mes: '开场。', personality: '', scenario: '', mes_example: '', extensions: {
            regex_scripts: [regex('面板', '<面板/>', `${fence}html\n${board}\n${fence}`, { markdownOnly: true })], tavern_helper: { scripts: [{ type: 'script', id: 'home', name: '找主页面', enabled: true, content: script }], variables: {} }
        } } });
        const row = '[data-chat-index="2"] .markdown-body ', frame = page.locator(row + 'iframe'), panel = page.frameLocator(row + 'iframe'), press = name => panel.getByRole('button', { name }).click();
        const inside = (run, value) => page.frames().filter(item => /tavern\/root\.html/.test(item.url())).at(-1).evaluate(run, value);
        const until = async (check, label) => { for (const deadline = Date.now() + 15000; Date.now() < deadline; await page.waitForTimeout(40)) if (await check().catch(() => false)) return; throw new Error('等待超时：' + label); };
        await panel.getByText('找到了', { exact: true }).waitFor();
        assert.deepEqual([await inside(() => window.计数), await page.evaluate(() => document.body.dataset.记号 ?? null)], [1, null], 'window.top stays inside the tavern page');
        assert.equal(await page.evaluate(() => { try { return !!document.querySelector('.tavern-root-frame').contentWindow.document; } catch (_) { return false; } }), !guest, 'a separate domain keeps the scripts apart');

        // 界面运行时另外下载的内容，也找得到酒馆的主页面。
        await panel.getByText('外来的也找到了，模板已启用').waitFor();

        // 界面导出文件，走软件的保存通道，名字里的路径去掉。
        await press('存文件');
        await page.waitForFunction(() => saved.length);
        assert.deepEqual(await page.evaluate(() => saved), [['存档内容', '.._我的_存档.txt', 'text/plain']]);

        // 换一套预设，环境重开一份，已经显示着的界面要跟着接上。
        const other = { ...golden.preset, prompts: golden.preset.prompts.filter(item => !/<%/.test(item.content || '')) };
        await page.evaluate(async preset => { const old = document.querySelector('.tavern-root-frame'); qa.importPresets(file('换一套.json', preset)); await until(() => document.body.innerText.includes('已导入')); press('现在使用'); await until(() => document.querySelector('.tavern-root-frame') !== old && qa.tavernScriptStatus === 'ready'); qa.currentView = 'chat'; }, other);
        await panel.getByText('找到了', { exact: true }).waitFor();
        await press('发出去');
        await page.waitForFunction(() => qa.chatHistory.length === 5 && !qa.isConversationBusy);
        assert.equal(await page.evaluate(() => qa.chatHistory[3].content), '界面发的');

        // 收成一行，再点开。
        await press('收起来');
        await panel.getByRole('button', { name: '点开' }).waitFor();
        await page.waitForFunction(row => document.querySelector(row + 'iframe').offsetHeight < 60, row);
        await press('点开');
        await panel.getByText('外来的也找到了').waitFor();
        await page.waitForFunction(row => document.querySelector(row + 'iframe').offsetHeight > 150, row);
        // 铺满窗口时盖住输入框和顶栏，还原后回到气泡里。
        const size = () => frame.evaluate(node => { const box = node.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height), document.elementFromPoint(innerWidth / 2, innerHeight - 20) === node]; });
        await until(async () => (await size())[1] === await panel.locator('body').evaluate(node => node.scrollHeight), '高度跟上内容');
        const before = await size();
        await press('铺满');
        await page.waitForFunction(row => document.querySelector(row + 'iframe').getBoundingClientRect().height === innerHeight, row);
        assert.deepEqual(await size(), [390, 844, true]);
        await press('还原');
        await page.waitForFunction(({ row, height }) => Math.round(document.querySelector(row + 'iframe').getBoundingClientRect().height) === height && !document.querySelector('[data-tavern-spread]'), { row, height: before[1] });
        assert.deepEqual(await size(), before);

        // 新开聊天：旧的留在原来的分支，环境不重来，脚本收到“聊天已切换”。切回去也一样。
        const old = await page.evaluate(() => qa.chatHistory.map(item => item.content));
        await press('新聊天');
        await page.waitForFunction(() => qa.storyBranches.length === 2 && qa.chatHistory.length === 1 && !qa.storyBranchSwitching);
        await until(() => inside(() => window.换过?.length === 1), '脚本收到新聊天');
        await page.evaluate(() => say('新的一句', '<面板/>'));
        await panel.getByText('找到了', { exact: true }).waitFor();
        await page.evaluate(() => qa.switchStoryBranch('main'));
        await page.waitForFunction(() => qa.chatHistory.length === 5);
        await until(() => inside(() => window.换过?.length === 2), '脚本收到切回去');
        assert.deepEqual(await inside(() => [window.计数, window.换过.map(item => item.slice(1)), SillyTavern.getContext().chat.length]), [1, [[true, 1], [true, 5]], 5]);
        assert.deepEqual(await page.evaluate(() => qa.chatHistory.map(item => item.content)), old, 'the old chat is untouched');

        // 只有界面、没有脚本的卡：换到别的卡再换回来，界面也要接在酒馆环境上，不能落到软件自己的普通框里。
        await page.evaluate(async card => { await importCard(card); await until(() => qa.globalConfirmModal.show); press('运行'); await ready(); }, { spec: 'chara_card_v3', data: { name: '柜台', description: '摆着一块板。', first_mes: '<面板/>', personality: '', scenario: '', mes_example: '', extensions: {
            regex_scripts: [regex('面板', '<面板/>', `${fence}html\n${board}\n${fence}`, { markdownOnly: true })]
        } } });
        for (const name of ['管家', '柜台']) await page.evaluate(async name => { await qa.selectCharacter(qa.characters.findIndex(item => item.name === name)); await until(() => qa.currentCharacter.name === name); await ready(); qa.currentView = 'chat'; }, name);
        const counter = page.locator('[data-chat-index="0"] iframe');
        await page.waitForFunction(() => document.querySelector('[data-chat-index="0"] iframe')?.dataset.tavernPage);
        await counter.contentFrame().getByRole('button', { name: '发出去' }).click();
        await page.waitForFunction(() => qa.chatHistory.length === 3 && qa.chatHistory[1].content === '界面发的' && !qa.isConversationBusy);
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 七、预设自带的控制台：脚本用各种办法改预设，都要落到软件的预设里；平台自己的卡也能配着用。
async function consoles(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        // 悬浮球先藏着，过一会儿只改样式让它露出来；改写请求的脚本只认“给它看过的那一份”。
        const console_ = `const home = window.parent, $home = $('body', home.document);
$home.append('<button id="球" style="position:fixed;right:12px;top:200px;width:44px;height:44px;display:none">台</button>');
home.露出 = () => { home.document.getElementById('球').style.display = 'block'; };
eventOn(tavern_events.SETTINGS_UPDATED, () => { home.存过 = (home.存过 || 0) + 1; });
eventOn(tavern_events.GENERATE_AFTER_DATA, (data, dry) => { (home.演算 ||= []).push([dry, data.prompt.length]); });
eventOn(tavern_events.CHAT_COMPLETION_PROMPT_READY, data => { const rows = home.promptManager.messages.collection; home.条目 = [rows.map(row => row.identifier), rows.find(row => row.identifier === 'charDescription')?.collection[0].content, data.chat.some(message => '_from' in message)]; });
eventOn(tavern_events.GENERATION_ENDED, () => { home.流 = { ...SillyTavern.getContext().streamingProcessor }; });
let shown; eventOn(tavern_events.CHAT_COMPLETION_SETTINGS_READY, data => { shown = data; });
const send = home.fetch; home.fetch = function (input, init) { if (shown && JSON.stringify(shown) === init?.body) { const body = JSON.parse(init.body); body.messages.at(-1).content += '（改过）'; init = { ...init, body: JSON.stringify(body) }; } return send.call(this, input, init); };`;
        const prompt = (identifier, name, content) => ({ identifier, name, role: 'system', content, system_prompt: false, injection_position: 0, forbid_overrides: identifier === 'jia' });
        const preset = { temperature: 0.7, openai_max_tokens: 4000, stream_openai: true, continue_postfix: '', prompts: [{ identifier: 'main', name: '主提示', role: 'system', content: '主提示。', system_prompt: true }, prompt('jia', '甲', '甲的内容。'), prompt('yi', '乙', '乙的内容。'), prompt('bing', '丙', '丙的内容。'), { identifier: 'charDescription', name: '人设', system_prompt: true, marker: true }, { identifier: 'chatHistory', name: '聊天', system_prompt: true, marker: true }],
            prompt_order: [{ character_id: 100001, order: [['main', true], ['jia', true], ['yi', false], ['charDescription', true], ['chatHistory', true]].map(([identifier, enabled]) => ({ identifier, enabled })) }],
            extensions: { regex_scripts: [regex('选项', '<选项>([\\s\\S]*?)</选项>', `${fence}\n<!-- 作者先写了几行说明 -->\n<!DOCTYPE html><html><body><button id="选">$1</button><script>document.getElementById('选').onclick = () => triggerSlash('/setinput ' + document.getElementById('选').textContent);</script></body></html>\n${fence}`, { markdownOnly: true })],
                tavern_helper: { scripts: [{ type: 'script', id: 'console', name: '控制台', enabled: true, content: console_ }], variables: {} } } };
        // 平台自己的卡：开场白里带着自己的界面。
        await page.evaluate(async ({ card, preset }) => {
            await importCard(card);
            qa.importPresets(file('工具台.json', preset));
            await until(() => document.body.innerText.includes('已导入')); press('现在使用');
            await until(() => qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('工具台')); press('运行');
            await wait(100); await ready(); qa.currentView = 'chat';
        }, { preset, card: { data: { name: '平台的卡', description: '简介', personality: '平台的人设。', first_mes: `进来吧。\n\n${fence}html\n<!DOCTYPE html><html><body><p>自己的界面</p><script>parent.开过 = (parent.开过 || 0) + 1;</script></body></html>\n${fence}`, extensions: { rp_hub_watermark: 'x' } } } });
        const inside = run => page.evaluate(`(async () => (${run})(guest()))()`), names = () => page.evaluate(() => qa.presets.filter(item => item.group === '工具台').map(item => [item.name, item.enabled]));
        const saved = count => page.waitForFunction(count => (guest().存过 || 0) >= count, count);

        // 只改样式才露出来的悬浮球也看得见。
        await inside(home => home.露出());
        await page.waitForFunction(() => { const frame = document.querySelector('.tavern-root-frame'); return frame.classList.contains('is-visible') && /v ?44/.test(frame.style.clipPath); });

        // 一、直接改正在用的那一份，再要求保存。
        await inside(async home => { const live = home.SillyTavern.getContext().chatCompletionSettings; if (live !== home.SillyTavern.getContext().chatCompletionSettings) throw new Error('每次都是新的一份'); live.prompt_order.find(item => item.character_id === 100001).order.find(row => row.identifier === 'yi').enabled = true; home.SillyTavern.getContext().saveSettingsDebounced(); home.TavernHelper.builtin.promptManager.render(false); });
        await saved(1);
        assert.deepEqual(await names(), [['主提示', true], ['甲', true], ['乙', true], ['角色人设', true], ['聊天记录', true]]);
        // 二、酒馆助手整份换：改正文、加条目、记自己的设置。
        await inside(home => home.TavernHelper.updatePresetWith('in_use', value => { value.prompts.find(item => item.id === 'jia').content = '甲改过。'; value.prompts.push({ id: 'new', name: '新加的', enabled: true, role: 'system', position: { type: 'relative' }, content: '新加的内容。' }); value.extensions.我的 = { 档位: 3 }; return value; }));
        assert.deepEqual((await names()).at(-1), ['新加的', true]);
        // 三、预设管理器整份存：调顺序、把没用上的加进来、拿掉一条。
        await inside(async home => {
            const manager = home.SillyTavern.getContext().getPresetManager('openai'), name = manager.getSelectedPresetName(), copy = JSON.parse(JSON.stringify(manager.getCompletionPresetByName(name)));
            if (manager.readPresetExtensionField({ path: '我的.档位' }) !== 3) throw new Error('自己的设置读不回来');
            const slot = copy.prompt_order.find(item => item.character_id === 100001);
            slot.order = ['bing', 'main', 'jia', 'charDescription', 'chatHistory', 'new'].map(identifier => ({ identifier, enabled: true }));
            await manager.savePreset(name, copy, { skipUpdate: true });
        });
        assert.deepEqual((await names()).map(([name]) => name), ['丙', '主提示', '甲', '角色人设', '聊天记录', '新加的']);
        const body = await page.evaluate(() => say('你好', '「早。」她推开窗。\n\n<选项>去集市</选项>'));
        assert.deepEqual(body.messages.map(item => item.content).filter(text => /内容。|改过。|主提示。|平台的人设/.test(text)).join('\n').split('\n').map(text => text.replace('（改过）', '')), ['丙的内容。', '主提示。', '甲改过。', '平台的人设。', '新加的内容。'], 'the next request follows every change');
        assert.match(body.messages.at(-1).content, /（改过）$/, 'scripts may compare the sent request with the one they were shown');
        // 锁定等脚本没提到的属性不能丢。
        assert.equal(await page.evaluate(() => qa.presets.find(item => item.group === '工具台' && item.name === '甲').tavern.locked), true);
        // 四、玩家在「预设管理」里改的，脚本那边也跟上。
        const before = await inside(home => home.存过);
        await page.evaluate(() => { qa.presets.find(item => item.group === '工具台' && item.name === '丙').enabled = false; });
        await saved(before + 1);
        assert.equal(await inside(home => home.TavernHelper.getPreset('in_use').prompts.find(item => item.id === 'bing').enabled), false);
        // 脚本会查正则有没有授权：软件里开着就是授权过。
        assert.deepEqual(await inside(home => home.SillyTavern.getContext().extensionSettings.preset_allowed_regex.openai), ['工具台']);

        // 平台卡片自己的界面仍在平台的框里，只运行一份；预设换出来的界面放进酒馆环境，按钮能用。开头写着注释的整页也认得出来。
        await page.locator('[data-chat-index="2"] iframe[data-tavern-page]').contentFrame().getByRole('button', { name: '去集市' }).click();
        await page.waitForFunction(() => qa.userInput === '去集市');
        assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('[data-chat-index="0"] iframe').length, document.querySelectorAll('[data-chat-index="0"] iframe[data-tavern-page]').length, window.开过, guest().document.querySelectorAll('#chat iframe[srcdoc], #chat iframe[src]').length]), [1, 0, 1, 0]);

        // “只演算一遍”不能真的请求模型；“接着写”接在原来那条后面，脚本等得到它写完。
        const count = await page.evaluate(() => { qa.userInput = ''; return bodies.length; });
        await inside(home => home.SillyTavern.getContext().generate('normal', {}, true));
        assert.deepEqual([await page.evaluate(() => [bodies.length, qa.chatHistory.length]), (await inside(home => home.演算)).at(-1)[0]], [[count, 3], true]);
        assert.deepEqual(await inside(home => [home.流.isFinished, home.流.isStopped, home.SillyTavern.getContext().streamingProcessor]), [true, false, null]);
        // 有的脚本按条目的身份找位置（比如插在角色设定后面），试算和真发都要给得出；这个记号不能混进消息里。
        assert.deepEqual(await inside(home => home.条目), [['main', 'jia', 'charDescription', 'chatHistory', 'new'], '平台的人设。', false]);
        await page.evaluate(() => { answers.push('，风把纸吹了一地。'); });
        const last = await page.evaluate(() => qa.chatHistory.at(-1).content);
        await inside(home => home.SillyTavern.getContext().generate('continue', { automatic_trigger: true }));
        assert.equal(await page.evaluate(() => qa.chatHistory.at(-1).content), last + '，风把纸吹了一地。');
        assert.deepEqual(await page.evaluate(() => bodies.at(-1).messages.slice(-2).map(item => item.role)), ['assistant', 'system']);
        assert.equal(await page.evaluate(() => bodies.some(body => JSON.stringify(body).includes('_from'))), false);

        // 配置防抖要等约一秒。等到改动真正落库再重开，避免测试依赖浏览器速度。
        await page.waitForFunction(async () => (await RPHubStorage.getStoredValue('presets'))
            ?.find(item => item.group === '工具台' && item.name === '丙')?.enabled === false);
        assert.deepEqual(page.errors, []);
        await page.close();
        const again = await openApp(context);
        await prepare(again);
        await again.evaluate(async () => { qa.currentView = 'chat'; await ready(); });
        assert.deepEqual(await again.evaluate(() => [qa.presets.filter(item => item.group === '工具台').map(item => item.name + (item.enabled ? '' : '（关）')), guest().TavernHelper.getPreset('in_use').extensions.我的]), [['丙（关）', '主提示', '甲', '角色人设', '聊天记录', '新加的'], { 档位: 3 }]);
        assert.equal(await again.evaluate(() => window.开过), 1, 'starting the scripts must not reload the card\'s own page');
        assert.deepEqual(again.errors, []);
    } finally { await context.close(); }
}

// 八、脚本自己提问。只放一个脚本，不让其他脚本改写请求。
const ferryman = content => ({ spec: 'chara_card_v3', spec_version: '3.0', data: {
    name: '摆渡人', description: '负责夜间渡船。', first_mes: '【渡口】要过河吗？', personality: '', scenario: '', mes_example: '',
    extensions: { tavern_helper: { scripts: [{ type: 'script', id: 'ferry', name: '查船班', enabled: true, content }], variables: {} } }
} });
async function scriptPrompts(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        await page.evaluate(async card => {
            await importCard(card);
            await until(() => qa.globalConfirmModal.show);
            press('运行');
            await ready();
            qa.chatHistory.push(
                { id: 'q', role: 'user', content: '【旧问】今天还有船吗？' },
                { id: 's', role: 'system', content: '【系统】站点连接失败' },
                { id: 'a', role: 'assistant', content: '【旧答】还有最后一班。' },
                { id: 'h', role: 'user', content: '【隐藏】暂时不发', tavernHidden: true }
            );
        }, ferryman('window.parent.查船班 = options => generate({ ...options, should_stream: true });'));
        const input = '【新问】末班船几点开？\n请写明上船地点。';
        for (const [limit, expected] of [[undefined, ['渡口', '旧问', '旧答']], [0, []], [1, ['旧答']]]) {
            const messages = await page.evaluate(async options => {
                const before = bodies.length;
                await guest().查船班(options);
                if (bodies.length !== before + 1) throw new Error('脚本每次提问只应发出一个请求');
                return bodies.at(-1).messages;
            }, { user_input: input, max_chat_history: limit });
            const marks = messages.flatMap(item => Array.from(item.content.matchAll(/【(渡口|旧问|旧答|系统|隐藏|新问)】/g), match => match[1]));
            assert.deepEqual(marks, [...expected, '新问'], `max_chat_history=${limit}`);
            assert.ok(messages.some(item => item.role === 'user' && item.content.includes(input)), 'the entire question reaches the model');
        }
        assert.equal(await page.evaluate(() => qa.chatHistory.length), 5, 'a script question does not add a chat turn');

        // 前五轮已有合并总结。只要最近 14 条时，不能把前三轮又从总结里带回来。
        const result = await page.evaluate(async () => {
            const { uuid } = qa.currentCharacter;
            await importCard({ data: { name: '船工', first_mes: '你好。', extensions: { rp_hub_watermark: 'rp-hub' } } });
            const turns = Array.from({ length: 10 }, (_, i) => i + 1);
            await RPHubStorage.setScopedStoredValue('chat', uuid, turns.flatMap(turn => [
                { id: 'u' + turn, role: 'user', content: `提问${turn}。`, isSelf: true },
                { id: 'a' + turn, role: 'assistant', content: `原文${turn}。` }
            ]));
            const leaves = turns.slice(0, 5).map(turn => ({ id: 'm' + turn, no: turn, turn, classicMemory: true,
                summary: `总结${turn}。`, sourceUserIds: ['u' + turn], sourceAssistantIds: ['a' + turn] }));
            await RPHubStorage.replaceMemoryScopeList(uuid, [{ id: 'g', no: 6, turn: 5, turnStart: 1, turnEnd: 5,
                summary: '前五轮的总结', classicMemory: true, secondaryCompressed: true, sourceMemories: leaves,
                sourceUserIds: leaves.flatMap(item => item.sourceUserIds), sourceAssistantIds: leaves.flatMap(item => item.sourceAssistantIds) }]);
            Object.assign(qa.memorySettings, { enabled: true, mode: 'classic', summaryKeepFloors: 10 });
            await qa.selectCharacter(qa.characters.findIndex(card => card.uuid === uuid));
            await ready();
            const requests = [];
            for (const max_chat_history of [undefined, 14]) {
                await guest().查船班({ user_input: '再问一次', max_chat_history });
                requests.push(bodies.at(-1).messages.map(item => item.content).join('\n'));
            }
            return requests;
        });
        assert.match(result[0], /前五轮的总结[\s\S]*原文6。/);
        assert.doesNotMatch(result[1], /前五轮的总结|提问[123]。|原文[123]。/);
        assert.match(result[1], /提问4。[\s\S]*原文10。[\s\S]*再问一次/);
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 九、用 APP_READY 挡住启动，确认发送已在等脚本，再停止或切卡。不能等脚本载完才解除占用。
async function cancelScriptStartup(browser, switchCard) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const result = await page.evaluate(async ({ card, switchCard }) => {
            if (switchCard) await importCard({ data: { name: '船工', description: '船工', personality: '修船。', first_mes: '你好。', extensions: { rp_hub_watermark: 'rp-hub' } } });
            await importCard(card);
            await until(() => qa.globalConfirmModal.show);
            press('运行');
            await until(() => document.querySelector('.tavern-root-frame') && guest().放行);
            qa.userInput = '先问一句';
            await Vue.nextTick();
            let finished = false;
            const sent = qa.sendMessage().then(() => { finished = true; });
            await until(() => qa.isConversationBusy && qa.toasts.some(item => item.message.includes('等待卡片的脚本载入')));
            if (switchCard) await qa.selectCharacter(qa.characters.findIndex(item => item.name === '船工'));
            else qa.stopGeneration();
            await until(() => finished && !qa.isConversationBusy, switchCard ? '切卡后结束生成' : '停止等待脚本');
            await sent;
            if (!switchCard) { guest().放行(); await ready(); }
            const cancelled = bodies.length;
            await say('再问一句', '收到。');
            return [qa.currentCharacter.name, cancelled, bodies.length, qa.chatHistory.at(-1).content];
        }, { card: ferryman('eventOn(tavern_events.APP_READY, () => new Promise(resolve => { window.parent.放行 = resolve; }));'), switchCard });
        assert.deepEqual(result, [switchCard ? '船工' : '摆渡人', 0, 1, '收到。']);
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 十、平台卡配只有显示正则的酒馆预设。两楼文字相同，仅最新一楼应有按钮。
async function presetPage(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const replacement = `${fence}html
<!doctype html><html><body><button id="pick">上船</button><script>document.getElementById('pick').onclick = () => triggerSlash('/setinput 现在上船');</script></body></html>
${fence}`;
        const result = await page.evaluate(async replaceString => {
            await importCard({ data: { name: '轮渡', personality: '船长', first_mes: '【船票】', extensions: { rp_hub_watermark: 'rp-hub' } } });
            const rule = { id: 'ticket', scriptName: '船票按钮', placement: [2], findRegex: '/【船票】/g', replaceString, markdownOnly: true, maxDepth: 0 };
            qa.importPresets(file('上船预设.json', { prompts: [{ identifier: 'chatHistory', marker: true }], extensions: { regex_scripts: [rule] } }));
            await until(() => qa.globalConfirmModal.title.includes('已导入') && qa.globalConfirmModal.show);
            press('现在使用');
            await until(() => qa.globalConfirmModal.show && qa.globalConfirmModal.title.includes('脚本吗'));
            press('不运行');
            qa.currentView = 'chat';
            await until(() => document.querySelector('.tavern-page-wait'));
            const blocked = !document.querySelector('.executable-html-frame, .tavern-root-frame');
            qa.tavernScripts.allowPreset('上船预设', true);
            await ready();
            const button = () => document.querySelector('iframe.tavern-page-frame')?.contentDocument?.getElementById('pick');
            await until(button);
            button().click();
            await until(() => qa.userInput === '现在上船');
            await say('再来一张', '【船票】');
            await until(button);
            const shown = qa.chatHistory.map(row => qa.messageBody(row).html.includes('tavern-page-frame'));
            qa.setTavernOption('上船预设', 'useRegex', false);
            await until(() => qa.tavernScriptStatus === 'off' && !button());
            return [blocked, shown, qa.chatHistory.map(row => row.content)];
        }, replacement);
        assert.deepEqual(result, [true, [false, false, true], ['【船票】', '再来一张', '【船票】']]);
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 十一、脚本的悬浮东西只占它画出来的那几块。满屏的透明外壳、收着的面板、满屏的装饰都不能盖住聊天页，手指照样能滑、能点。
async function floating(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const script = `const home = window.parent, $home = $('body', home.document), cover = 'position:fixed;top:0;left:0;width:100vw;height:100vh;pointer-events:none;';
$home.append('<div id="外壳" style="' + cover + 'z-index:99999">'
    + '<div id="面板" style="position:absolute;top:10px;left:10px;right:10px;bottom:10px;opacity:0;pointer-events:auto;background:#fff">收着的面板</div>'
    + '<button id="小人" style="position:absolute;left:30px;top:300px;width:60px;height:60px;border:0;pointer-events:auto;background:rgb(255,0,0);box-shadow:0 4px 12px rgba(0,0,0,.4)">人</button>'
    + '<p style="position:absolute;left:120px;top:315px;width:120px;height:30px;margin:0">有一封信</p></div>'
    + '<div style="' + cover + 'background:linear-gradient(transparent,rgba(0,0,255,.1))"></div>');
$('#小人', home.document).on('click', () => { home.点过 = (home.点过 || 0) + 1; });
// 打包的脚本运行时才解开，里面给窗口换了短名字；找到的都要是这一页，不能跑到软件自己的页面上去。
const packed = mark => "(function(){var U=window,h=U.parent;try{if(U.top&&U.top!==U&&U.top.document)h=U.top}catch(e){}h.document.body.dataset." + mark + "='来过'})()";
(0, eval)(packed('解开一')); new Function(packed('解开二'))();
function inFrame(e) { return e.top !== e; }
function getY(e) { return e.top; }
home.坐标 = getY({ top: 12 });
// 开局页嵌在脚本搭建的界面里。它应该能找到酒馆，又能和它自己的上级通信。
const inner = '<script>parent.收件 = window.top.SillyTavern === parent.parent.酒馆 && window.top !== window.parent;</' + 'script>';
const outer = document.createElement('iframe');
window.酒馆 = home.SillyTavern;
outer.srcdoc = '<script>const f=document.createElement("iframe"); f.srcdoc=decodeURIComponent("' + encodeURIComponent(inner) + '"); document.documentElement.append(f);</' + 'script>';
document.body.append(outer);
home.嵌套 = () => outer.contentWindow.收件;`;
        await page.evaluate(async card => {
            await importCard(card);
            await until(() => qa.globalConfirmModal.show); press('运行'); await ready();
            qa.chatHistory = [qa.chatHistory[0], ...Array.from({ length: 30 }, (_, index) => ({ id: 'line-' + index, role: index % 2 ? 'assistant' : 'user', name: index % 2 ? '店主' : '林夏', content: '说了很长的一段话。'.repeat(8), isSelf: !(index % 2), skipReveal: true }))];
            qa.currentView = 'chat';
        }, { spec: 'chara_card_v3', data: { name: '店主', description: '卖水果。', first_mes: '欢迎。', extensions: { tavern_helper: { scripts: [{ type: 'script', id: 'floating', name: '悬浮', enabled: true, content: script }] } } } });
        const touch = await context.newCDPSession(page), list = '.chat-message-scroll';
        const swipe = async (x, from, to) => {
            await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] });
            for (let step = 1; step <= 10; step++) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + (to - from) * step / 10 }] }); await page.waitForTimeout(16); }
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(400);
        };
        const style = () => page.evaluate(() => document.querySelector('.tavern-root-frame').style.clipPath);
        const works = async label => {
            await page.evaluate(list => { const box = document.querySelector(list); box.scrollTop = 900; }, list);
            await page.waitForTimeout(150);
            const top = () => page.evaluate(list => Math.round(document.querySelector(list).scrollTop), list), before = await top(), clicks = await page.evaluate(() => guest().点过 || 0);
            await swipe(300, 620, 340);
            assert.ok(await top() - before > 100, `${label}：聊天页滑不动，${before} → ${await top()}，${await style()}`);
            await page.touchscreen.tap(60, 330);
            await page.waitForFunction(clicks => guest().点过 === clicks + 1, clicks);
        };
        await page.waitForFunction(() => /M30 300|M14 284/.test(document.querySelector('.tavern-root-frame').style.clipPath.replace(/M (-?\d+) (-?\d+)/g, 'M$1 $2')));
        await works('悬浮球露出来时');
        await page.waitForFunction(() => guest().嵌套?.() === true);
        assert.equal(await page.evaluate(() => guest().坐标), 12);
        assert.equal(await page.evaluate(() => guest().document.getElementById('mes_stop').offsetParent), null);
        const marks = body => [body.dataset.解开一, body.dataset.解开二];
        assert.deepEqual(await page.evaluate(`(${marks})(guest().document.body)`), ['来过', '来过']);
        assert.deepEqual(await page.evaluate(`(${marks})(document.body)`), [undefined, undefined], 'a packed script must not reach the app page');
        // 底下全是聊天内容，给阴影留一圈边；挪到输入栏旁边就不留，免得盖住按钮。
        const ball = () => page.evaluate(() => [...document.querySelector('.tavern-root-frame').style.clipPath.matchAll(/h ?(\d+) ?v ?(\d+)/g)].map(item => +item[1]).filter(width => width < 110 && width >= 60));
        assert.deepEqual(await ball(), [92]);
        await page.evaluate(() => { const bar = document.querySelector('.island-input').getBoundingClientRect(); guest().document.getElementById('小人').style.top = bar.top - 70 + 'px'; });
        await page.waitForFunction(() => /h ?60 ?v ?60/.test(document.querySelector('.tavern-root-frame').style.clipPath));
        await page.evaluate(() => { guest().document.getElementById('小人').style.top = '300px'; });
        await page.waitForFunction(() => /h ?92/.test(document.querySelector('.tavern-root-frame').style.clipPath));
        // 面板真的打开时整块都接手指，收回去就让开。
        await page.evaluate(() => { guest().document.getElementById('面板').style.opacity = '1'; });
        await page.waitForFunction(() => /h ?370/.test(document.querySelector('.tavern-root-frame').style.clipPath));
        await page.evaluate(() => { guest().document.getElementById('面板').style.opacity = '0'; });
        await page.waitForFunction(() => !/h ?370/.test(document.querySelector('.tavern-root-frame').style.clipPath));
        // 较旧的安卓系统浏览器不认 path()。
        await page.evaluate(() => { const supports = CSS.supports.bind(CSS); CSS.supports = (name, value) => name === 'clip-path' && /^path/.test(value) ? false : supports(name, value); dispatchEvent(new Event('resize')); });
        await page.waitForFunction(() => document.querySelector('.tavern-root-frame').style.clipPath.startsWith('polygon'));
        await works('旧系统的写法');
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

// 十二、设置保存要等本机文件写完。旧事务还没回读时，新的世界书开关不能抢写同一键。
async function worldbookSave(browser) {
    const context = await newContext(browser, { init: [fakeSite] });
    await stubs(context);
    try {
        const page = await openApp(context);
        await prepare(page);
        const testCard = ferryman('window.parent.可查船班 = true;');
        testCard.data.character_book = { name: '航线', entries: [
            { id: 11, keys: ['水位'], comment: '渡口', content: '北岸', enabled: true, extensions: {
                position: 7, outlet_name: 'dock', triggers: ['normal'], match_persona_description: true, custom: { version: 3 }
            } },
            { id: 12, keys: ['雨'], comment: '雨天', content: '迟发', enabled: true, extensions: { position: 1 } }
        ] };
        await page.evaluate(async card => {
            await importCard(card);
            await until(() => qa.globalConfirmModal.show);
            press('运行');
            await ready();
            await qa.saveConfigAndCardsNow();
        }, testCard);
        const result = await page.evaluate(async () => {
            const storage = window.RPHubStorage, files = window.RPLocalStore;
            const row = uid => qa.worldInfo.find(item => item.tavern?.uid === uid);
            const savedCard = async () => storage.readCharacter((await storage.readCharacterDirectory())[0]);
            const savedImage = async () => (await storage.getStoredValue('global_worldinfo')).find(item => item.comment === '自动生图')?.enabled;
            let libraryWrites = 0, held = false, release;
            const waitForMirror = new Promise(resolve => { release = resolve; });
            try {
                // 全局开关不依赖当前角色库能否写入。
                window.RPHubStorage = { ...storage, async saveCharacterLibrary() { libraryWrites++; throw Error('模拟角色写入失败'); } };
                qa.settings.independentImage.enabled = true;
                await Vue.nextTick();
                await qa.setAutoImageGen(true);
                const first = [await savedImage(), qa.settings.independentImage.enabled,
                    (await storage.getStoredValue('global_regex')).find(rule => rule.name === 'NAI画图正则')?.enabled];
                await qa.toggleAutoImageGen();
                const disabled = await savedImage();
                await qa.setWorldInfoEnabled(qa.worldInfo.find(item => item.comment === '自动生图'), true);
                const images = [...first, disabled, await savedImage(), libraryWrites];
                // 真写不进去时保留原值和失败提示，下一次保存仍可重试。
                const prior = new Set(qa.toasts);
                window.RPHubStorage = { ...storage, async commitStoredValueBatch() {
                    return { status: 'error', error: new DOMException('模拟空间不足', 'QuotaExceededError') };
                } };
                const failed = await qa.toggleAutoImageGen();
                const notices = qa.toasts.filter(item => !prior.has(item));
                const failure = [failed.config, await savedImage(), notices.some(item => item.message.includes('存储空间不足')),
                    notices.some(item => item.message.includes('自动生图已关闭'))];
                window.RPHubStorage = storage;
                await qa.setAutoImageGen(false);
                failure.push(await savedImage());

                // 脚本收到成功回执时直接读角色正文，不等下一轮自动保存。
                const helper = guest().TavernHelper, name = helper.getCharWorldbookNames('current').primary;
                await helper.setLorebookEntries(name, [{ uid: 11, enabled: false }]);
                const item = (await savedCard()).worldInfo.find(entry => entry.tavern?.uid === 11);
                const script = [item.enabled, item.tavern.outletName, item.tavern.triggers, item.tavern.matchPersonaDescription, item.tavern.extra?.custom?.version];

                window.RPLocalStore = { ...files, async saveBatch(rows) {
                    await files.saveBatch(rows);
                    if (!held && rows.some(([key]) => key === 'rp_hub_worldinfo')) {
                        held = true;
                        await waitForMirror;
                    }
                } };
                row(12).enabled = false;
                await Vue.nextTick();
                const firstWrite = qa.saveData({ saveMemories: false });
                await until(() => held, '第一笔配置进入文件镜像');
                const nextWrite = qa.setWorldInfoEnabled(row(11), true);
                await until(async () => (await savedCard()).worldInfo.find(entry => entry.tavern?.uid === 11).enabled, '新角色条目落盘');
                const during = await storage.getStoredValue('worldinfo');
                release();
                const before = await firstWrite, after = await nextWrite;
                const stored = await storage.getStoredValue('worldinfo');
                const flags = entries => [11, 12].map(id => entries.find(item => item.tavern?.uid === id).enabled);
                const ext = storage.cloneForStorage(JSON.parse('{"__proto__":{"v":3}}'));
                return { images, failure, script, during: flags(during), final: flags(stored), writes: [before.ok, after.ok],
                    extension: [Object.getPrototypeOf(ext) === Object.prototype, Object.hasOwn(ext, '__proto__'), ext.__proto__.v] };
            } finally {
                release();
                window.RPHubStorage = storage;
                window.RPLocalStore = files;
            }
        });
        assert.deepEqual(result, {
            images: [true, false, true, false, true, 0], failure: ['quota', true, true, false, false],
            script: [false, 'dock', ['normal'], true, 3],
            during: [false, false], final: [true, false], writes: [true, true], extension: [true, true, 3]
        });
        assert.deepEqual(page.errors, []);
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const results = await Promise.allSettled([templates(browser), scripts(browser), presets(browser), chatPage(browser), typesetting(browser), consoles(browser), lifecycle(browser), lifecycle(browser, 'https://cards.example.invalid/RP-Hub/'),
            scriptPrompts(browser), presetPage(browser), floating(browser), worldbookSave(browser), cancelScriptStartup(browser, false), cancelScriptStartup(browser, true)]), failed = results.filter(item => item.status === 'rejected');
        for (const item of failed) console.error(item.reason);
        if (failed.length) throw new Error(`${failed.length} of ${results.length} parts failed`);
        console.log('Tavern scripts, templates and pages passed');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
