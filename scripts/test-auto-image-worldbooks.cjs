const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await newContext(browser, { web: process.argv[2], persistFiles: true });
        const requests = [];
        await context.route('https://chat.invalid/v1/chat/completions', route => {
            const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization',
                'access-control-allow-methods': 'POST, OPTIONS' };
            if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
            requests.push(route.request().postDataJSON());
            return route.fulfill({ headers, json: { choices: [{ message: { content: '好。' }, finish_reason: 'stop' }] } });
        });
        let page = await openApp(context);
        await page.evaluate(async () => {
            const provider = qa.createCustomApiProvider();
            qa.updateCustomApiProvider(provider, 'apiUrl', 'https://chat.invalid/v1');
            Object.assign(qa.settings, { apiKey: 'fixture', model: 'fixture',
                stream: false, uiTemplateEnabled: false, imageGenCount: 7 });
            qa.characters = ['风铃', '晴空'].map((name, index) => ({ uuid: 'image-books-' + index, name,
                first_mes: '午后。', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await qa.selectCharacter(0);
            if (!qa.imageBooks.enabled) await qa.imageBooks.toggle();
        });

        // 从聊天接口收到的完整请求检查重复注入、遗留提醒及被误开的条目。
        const send = async (input, expected = []) => {
            const before = requests.length;
            await page.evaluate(async value => {
                qa.currentView = 'chat';
                qa.userInput = value;
                await Vue.nextTick();
                await qa.sendMessage();
            }, input);
            await page.waitForFunction(() => !qa.isConversationBusy);
            assert.equal(requests.length, before + 1, input);
            const text = requests[before].messages.map(message => message.content).join('\n');
            const tags = Array.from(text.matchAll(/〔配图·([^〕]+)〕/g), match => match[1]);
            assert.deepEqual(tags.sort(), expected.sort(), input);
            return text;
        };
        const custom = async (input, expected) => {
            const text = await send(input, expected);
            assert.doesNotMatch(text, /<auto_image_gen>|每次回复都必须将\d+张图片|生成并插入\d+张图片/, input);
        };
        const importBook = (name, data) => page.evaluate(async ({ name, data }) => {
            const file = new File([typeof data === 'string' ? data : JSON.stringify(data)], name, { type: 'application/json' });
            await qa.imageBooks.importFile({ target: { files: [file], value: '' } });
            return qa.imageBooks.selectedId;
        }, { name, data });
        const members = () => page.evaluate(() => qa.imageBooks.entries.map(entry => entry.enabled));
        const select = id => page.evaluate(value => qa.imageBooks.select(value), id);
        const toggle = () => page.evaluate(() => qa.imageBooks.toggle());

        const initial = await send('使用内置规则');
        assert.match(initial, /<auto_image_gen>/);
        assert.match(initial, /生成并插入7张图片/);
        const first = await importBook('甲.json', [
            { comment: '常驻', content: '〔配图·甲〕', enabled: true, constant: true },
            { comment: '停用', content: '〔配图·停用〕', enabled: false, constant: true },
            { comment: '指定场景', content: '〔配图·码头〕', enabled: true, keys: ['渡口'], scanDepth: 1 }
        ]);
        assert.ok(first);
        await custom('街道上', ['甲']);
        await custom('去渡口', ['甲', '码头']);
        await toggle();
        await custom('渡口暂停配图', []);
        assert.deepEqual(await members(), [true, false, true]);
        await toggle();
        await custom('渡口恢复配图', ['甲', '码头']);

        await toggle();
        const second = await importBook('乙.json', { entries: {
            0: { uid: 0, comment: '双条件', key: ['灯塔'], keysecondary: ['夜晚'], selective: true,
                selectiveLogic: 3, scanDepth: 1, position: 0, content: '〔配图·乙{{char}}〕' },
            1: { uid: 1, comment: '关闭', keysecondary: [], disable: true, constant: true, content: '〔配图·关闭〕' }
        } });
        assert.ok(second && first !== second);
        assert.equal(await page.evaluate(() => qa.imageBooks.enabled), false, '导入新组沿用关闭状态');
        await toggle();
        await custom('白天去灯塔', []);
        await custom('夜晚去灯塔', ['乙风铃']);
        assert.equal(await importBook('损坏.json', '{'), second);
        assert.equal(await page.evaluate(() => qa.imageBooks.groups.length), 2);
        await page.evaluate(() => qa.selectCharacter(1));
        await custom('夜晚登上灯塔', ['乙晴空']);
        await select(first);
        await custom('回到渡口', ['甲', '码头']);

        await page.evaluate(async () => { await qa.saveConfigAndCardsNow(); await RPLocalStore.flush(); });
        assert.deepEqual(page.errors, []);
        await page.close();
        page = await openApp(context);
        assert.equal(await page.evaluate(() => qa.imageBooks.selectedId), first);
        assert.deepEqual(await members(), [true, false, true]);
        await custom('重开后到渡口', ['甲', '码头']);
        await select('');
        assert.match(await send('切回内置'), /生成并插入7张图片/);
        await page.evaluate(() => {
            qa.editWorldInfo(qa.worldInfo.findIndex(entry => entry.comment === '自动生图'));
            qa.editingWorldInfo.data.content = '〔配图·内置手改〕';
            qa.saveWorldInfo();
            qa.settings.imageGenCount = 3;
        });
        await select(second);
        await custom('夜晚再访灯塔', ['乙晴空']);
        await select('');
        await send('保留手改', ['内置手改']);

        const large = Array.from({ length: 2001 }, (_, i) => ({ comment: '条目' + i, constant: true,
            enabled: i === 2000, content: '〔配图·大组' + i + '〕' }));
        await importBook('大组.json', { entries: large });
        assert.equal(await page.evaluate(() => qa.imageBooks.entries.length), large.length);
        await custom('验证最后一项', ['大组2000']);
        assert.deepEqual(page.errors, []);
        console.log('PASS automatic image worldbook groups, saved choices, Tavern and large books, %d chat requests', requests.length);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
