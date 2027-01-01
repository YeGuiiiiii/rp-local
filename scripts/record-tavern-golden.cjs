// 重录 tests/tavern-golden.json：把文件里的卡、预设、世界书和宏原样交给真酒馆跑一遍，把结果写回同一个文件。
// 酒馆升级后，或者在文件里加了新用例，就重录一次，再跑 test-tavern-compat.cjs 看有没有变化。
//
// 用法：用单独的数据目录启动酒馆（这里会往里导入测试卡、改设置，不要用平时玩的那份），里面至少要有一张角色卡，然后
//   TAVERN_URL=http://127.0.0.1:8123 node scripts/record-tavern-golden.cjs
// 提示词模板那一部分要装着并启用「提示词模板」插件才录得出来，单独录：
//   TAVERN_PLUGINS=1 TAVERN_URL=http://127.0.0.1:8123 node scripts/record-tavern-golden.cjs
// 只重录正文排版的那一部分：加上 TAVERN_ONLY=typeset。
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const outline = require('./tavern-outline.cjs');

const file = path.join(__dirname, '../tests/tavern-golden.json');
const url = process.env.TAVERN_URL;
if (!url) throw new Error('请用 TAVERN_URL 指定酒馆的地址');

async function openTavern(browser) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    page.setDefaultTimeout(9000);
    await page.goto(url);
    await page.waitForFunction(() => window.SillyTavern?.getContext?.()?.characters?.length > 0, null, { timeout: 20000 });
    // 酒馆偶尔会停在弹窗上，每一步都限时，超时就说停在哪。
    const step = async (name, run, value) => {
        let timer;
        const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('酒馆停在：' + name)), 12000); });
        try { return await Promise.race([page.evaluate(run, value), late]); }
        finally { clearTimeout(timer); }
    };
    await step('载入模块', async () => {
        window.app = await import('/script.js');
        window.chatPreset = await import('/scripts/openai.js');
        window.book = await import('/scripts/world-info.js');
        window.extensions = await import('/scripts/extensions.js');
        window.powerUser = await import('/scripts/power-user.js');
        window.wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        window.closeDialogs = answer => {
            for (const dialog of document.querySelectorAll('dialog[open]')) {
                const button = dialog.querySelector(answer);
                if (button) button.click();
                else dialog.close();
            }
        };
    });

    const loadPreset = async preset => {
        // 预设里没写的项目会沿用上一套，先恢复成默认值。
        await step('恢复默认', () => Object.assign(chatPreset.oai_settings, {
            new_chat_prompt: '[Start a new Chat]', new_example_chat_prompt: '[Example Chat]', wi_format: '{0}',
            scenario_format: '{{scenario}}', personality_format: '{{personality}}', squash_system_messages: false, names_behavior: 0
        }));
        await page.locator('#openai_preset_import_file').setInputFiles({ name: '标准预设.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(preset)) });
        await page.waitForTimeout(900);
        await step('关闭预设弹窗', () => closeDialogs('.popup-button-ok'));
        await page.waitForTimeout(700);
    };

    const loadCard = async (card, user, useRegex = true) => {
        const name = await step('导入卡', async card => {
            const form = new FormData();
            form.append('avatar', new File([JSON.stringify(card)], 'card.json', { type: 'application/json' }));
            form.append('file_type', 'json');
            const response = await fetch('/api/characters/import', { method: 'POST', headers: app.getRequestHeaders({ omitContentType: true }), body: form });
            return (await response.json()).file_name;
        }, card);
        await step('选中卡', async name => {
            await app.getCharacters();
            window.cardId = app.characters.findIndex(item => item.avatar === name + '.png');
            let done = false;
            const job = app.selectCharacterById(cardId).finally(() => { done = true; });
            while (!done) { closeDialogs('.popup-button-cancel'); await wait(80); }
            await job;
            await wait(150);
            closeDialogs('.no-button');
        }, name);
        await step('导入世界书', async () => {
            if (app.characters[cardId].data?.character_book?.entries?.length) await book.importEmbeddedWorldInfo(true);
            closeDialogs('.popup-button-ok');
        });
        await step('设置', ({ user, name, useRegex }) => {
            app.setUserName(user.name, { toastPersonaNameChange: false });
            powerUser.power_user.persona_description = user.persona || '';
            powerUser.power_user.persona_description_position = 0;
            extensions.extension_settings.character_allowed_regex = useRegex ? [name + '.png'] : [];
            extensions.extension_settings.preset_allowed_regex = { openai: useRegex ? [chatPreset.oai_settings.preset_settings_openai] : [] };
            Object.assign(chatPreset.oai_settings, { max_context_unlocked: true, openai_max_context: 200000 });
            const set = (id, value) => {
                const input = document.getElementById(id);
                if (input.type === 'checkbox') { if (input.checked !== value) input.click(); return; }
                input.value = value;
                input.dispatchEvent(new Event('input', { bubbles: true }));
            };
            set('world_info_depth', 2);
            set('world_info_budget', 100);
            set('world_info_recursive', true);
            set('world_info_match_whole_words', true);
            set('world_info_case_sensitive', false);
            set('world_info_include_names', true);
        }, { user, name, useRegex });
    };

    // 真正按一次发送。请求在页面里拦下，不会发出去，返回一句假回复。
    const send = (chat, user) => step('发送', async ({ chat, user }) => {
        for (const row of chat) app.chat.push({ name: row.role === 'user' ? user.name : app.characters[cardId].name, is_user: row.role === 'user', is_system: false, mes: row.text, extra: {}, send_date: '' });
        const original = window.fetch;
        let sent = null;
        window.fetch = async (input, init) => {
            if (!String(input?.url || input).includes('/api/backends/chat-completions/generate')) return original(input, init);
            sent = JSON.parse(init.body).messages;
            return new Response(JSON.stringify({ choices: [{ message: { content: '好' } }] }), { headers: { 'Content-Type': 'application/json' } });
        };
        try {
            Object.assign(chatPreset.oai_settings, { chat_completion_source: 'custom', custom_url: 'http://127.0.0.1:9/v1', custom_model: 'mock', stream_openai: false });
            app.setOnlineStatus('Valid');
            document.getElementById('send_textarea').value = '';
            const job = app.Generate('normal', {}, false).catch(() => {});
            for (let turn = 0; turn < 60 && !sent; turn++) await wait(100);
            await Promise.race([job, wait(1500)]);
        } finally { window.fetch = original; }
        if (!sent) throw new Error('酒馆没有发出请求');
        return sent.map(item => ({ role: item.role, ...(item.name ? { name: item.name } : {}), content: item.content }));
    }, { chat, user });
    return { step, loadPreset, loadCard, send };
}

// 条目正文以〔编号〕开头，按位置收集触发了哪些、先后如何。
async function scanBook(tavern, { timed, entries, trials }, index) {
    const name = `标准书${index}-${Date.now()}`, user = { name: '林夏' };
    const card = { spec: 'chara_card_v3', spec_version: '3.0', data: { name: '测试角色', description: '', personality: '', scenario: '', first_mes: '开场', mes_example: '', creator_notes: '', system_prompt: '',
        post_history_instructions: '', alternate_greetings: [], tags: [], creator: '', character_version: '', extensions: { world: name }, character_book: { name, entries } } };
    await tavern.loadCard(card, user, false);
    await tavern.step('清空持续与冷却', () => { SillyTavern.getContext().chatMetadata.timedWorldInfo = {}; });
    for (const trial of trials) {
        trial.hit = await tavern.step('触发世界书', async ({ chat, dry }) => {
            Math.random = () => 0.5;
            const lines = chat.map(([isUser, content]) => (isUser ? '林夏' : '测试角色') + ': ' + content).reverse();
            const result = await book.getWorldInfoPrompt(lines, 1e7, dry, { trigger: 'normal' });
            const ids = value => value.map(item => Number(/〔(\d+)〕/.exec(item)?.[1])).filter(Number.isFinite), lined = value => value ? value.split('\n') : [];
            const byDepth = Object.fromEntries(result.worldInfoDepth.map(item => [item.depth + '/' + item.role, ids(item.entries)]).filter(([, value]) => value.length).sort());
            const examples = place => result.worldInfoExamples.filter(item => item.position === place).map(item => item.content);
            const places = { 0: ids(lined(result.worldInfoBefore)), 1: ids(lined(result.worldInfoAfter)), 2: ids(result.anBefore || []), 3: ids(result.anAfter || []), 5: ids(examples(0)), 6: ids(examples(1)) };
            return { ...Object.fromEntries(Object.entries(places).filter(([, value]) => value.length)), ...(Object.keys(byDepth).length ? { 4: byDepth } : {}) };
        }, { chat: trial.chat, dry: !timed });
    }
}

// 提示词模板：同一张卡连着聊几轮，记下每轮发出的消息、这一楼的变量和改写后的正文。
async function recordTemplates(tavern, templates) {
    await tavern.loadPreset(templates.preset);
    await tavern.loadCard(templates.card, templates.user);
    await tavern.step('开新聊天', async () => { await app.doNewChat({ deleteCurrentChat: true }); closeDialogs('.popup-button-ok'); await wait(800); });
    for (const turn of templates.turns) Object.assign(turn, await tavern.step('发送', async ({ text, reply, user }) => {
        const original = window.fetch, before = app.chat.length;
        let sent = null;
        window.fetch = async (input, init) => {
            if (!String(input?.url || input).includes('/api/backends/chat-completions/generate')) return original(input, init);
            sent = JSON.parse(init.body).messages;
            return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply } }] }), { headers: { 'Content-Type': 'application/json' } });
        };
        try {
            Object.assign(chatPreset.oai_settings, { chat_completion_source: 'custom', custom_url: 'http://127.0.0.1:9/v1', custom_model: 'mock', stream_openai: false });
            app.setOnlineStatus('Valid');
            document.getElementById('send_textarea').value = text;
            await Promise.race([app.Generate('normal').catch(() => {}), wait(8000)]);
            for (let count = 0; count < 40 && app.chat.length < before + 2; count++) await wait(50);
            await wait(500);
        } finally { window.fetch = original; }
        const last = app.chat.at(-1);
        return { messages: sent.map(item => ({ role: item.role, content: item.content })), variables: last.variables?.[last.swipe_id ?? 0] ?? null, content: last.mes, sent: app.chat.at(-2).mes };
    }, { ...turn, user: templates.user }));
}

// 正文排版：同一段文字在酒馆里会变成什么结构。
async function recordTypeset(tavern, golden) {
    const html = await tavern.step('排版', sources => sources.map(source => app.messageFormatting(source, '测试角色', false, false, 1)), golden.typeset.map(([source]) => source));
    for (const [index, item] of golden.typeset.entries()) item[1] = await tavern.step('取结构', outline, html[index]);
}

(async () => {
    const golden = JSON.parse(fs.readFileSync(file, 'utf8')), before = JSON.stringify(golden);
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const tavern = await openTavern(browser);
        const version = await tavern.step('读版本', async () => (await (await fetch('/version')).json()).pkgVersion);
        if (process.env.TAVERN_PLUGINS) {
            if (!await tavern.step('找插件', async () => { for (let count = 0; count < 50 && !window.EjsTemplate; count++) await wait(100); return !!window.EjsTemplate; })) throw new Error('这份酒馆没有启用「提示词模板」插件');
            await recordTemplates(tavern, golden.templates);
            fs.writeFileSync(file, JSON.stringify(golden).replace(/\},\{"id":/g, '},\n{"id":').replace(/\},\{"chat":/g, '},\n{"chat":') + '\n');
            console.log(`SillyTavern ${version}：提示词模板 ${golden.templates.turns.length} 轮，${before === JSON.stringify(golden) ? '和原来一样' : '有变化'}`);
            return;
        }
        if (process.env.TAVERN_ONLY === 'typeset') {
            await recordTypeset(tavern, golden);
            fs.writeFileSync(file, JSON.stringify(golden).replace(/\},\{"id":/g, '},\n{"id":').replace(/\},\{"chat":/g, '},\n{"chat":') + '\n');
            console.log(`SillyTavern ${version}：正文排版 ${golden.typeset.length} 段，${before === JSON.stringify(golden) ? '和原来一样' : '有变化'}`);
            return;
        }
        golden.说明 = `SillyTavern ${version} 的真实输出，由 scripts/record-tavern-golden.cjs 录制；文字全部是编的。`;
        for (const [index, item] of golden.books.entries()) await scanBook(tavern, item, index);
        await tavern.loadPreset(golden.preset);
        await tavern.loadCard(golden.card, golden.prompt.user);
        golden.prompt.messages = await tavern.send(golden.prompt.chat, golden.prompt.user);
        // 宏在“开场、第一句、好”这三条聊天之后按顺序展开，变量会一路留下去。
        await tavern.loadCard(golden.card, golden.prompt.user);
        await tavern.send([{ role: 'user', text: '第一句' }], golden.prompt.user);
        const values = await tavern.step('展开宏', sources => {
            const context = SillyTavern.getContext();
            context.chatMetadata.variables = {};
            return sources.map(source => context.substituteParams(source));
        }, golden.macros.map(([source]) => source));
        golden.macros = golden.macros.map(([source], index) => [source, values[index]]);
        await recordTypeset(tavern, golden);
    } finally { await browser.close(); }
    fs.writeFileSync(file, JSON.stringify(golden).replace(/\},\{"id":/g, '},\n{"id":').replace(/\},\{"chat":/g, '},\n{"chat":') + '\n');
    console.log(`SillyTavern ${golden.说明.split(' ')[1]}：${golden.books.reduce((sum, item) => sum + item.trials.length, 0)} 次世界书、${golden.prompt.messages.length} 条消息、${golden.macros.length} 个宏，${before === JSON.stringify(golden) ? '和上次录的一样' : '有变化，请看这个文件的改动'}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
