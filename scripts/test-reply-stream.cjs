// 回复一小段一小段写出来时，写好的部分要原样留着：选中的字、点开的折叠、放着的界面都不能被冲掉，写完那一下也一样。
// 每写一段，页面上的内容都要和整条重新放一遍的完全相同；别的楼层不跟着重画。可以带一个 web 目录作参数，拿别的版本来比。
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));

const fakeChat = () => {
    const original = window.fetch, encoder = new TextEncoder();
    window.fetch = async (input, init = {}) => {
        const url = String(input?.url || input);
        if (!url.startsWith('https://') || url.startsWith(location.origin)) return original(input, init);
        if (!url.endsWith('/chat/completions')) return new Response('{"data":[]}', { headers: { 'Content-Type': 'application/json' } });
        return new Response(new ReadableStream({ start(controller) {
            window.write = delta => controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\n'));
            window.finish = () => { controller.enqueue(encoder.encode('data: [DONE]\n\n')); controller.close(); };
        } }), { headers: { 'Content-Type': 'text/event-stream' } });
    };
};
const prepare = page => page.evaluate(async () => {
    Object.assign(qa.settings, { apiUrl: 'https://chat.invalid/v1', apiKey: 'chat-key', model: 'fixture', stream: true });
    window.until = async (check, limit = 8000) => {
        const deadline = performance.now() + limit;
        while (!check()) { if (performance.now() > deadline) throw new Error('等待超时：' + check); await wait(20); }
    };
    window.last = () => qa.chatHistory.at(-1);
    window.row = () => [...document.querySelectorAll('[data-chat-index]')].at(-1);
    window.body = () => [...row().querySelectorAll('.message-content-wrapper .markdown-body')].find(node => !node.closest('.timeline-thinking-detail'));
    window.begin = async () => {
        window.write = null;
        qa.userInput = '继续';
        await wait(80);
        window.sending = qa.sendMessage();
        await until(() => window.write);
    };
    window.say = async (text, key = 'content') => {
        write({ [key]: text });
        await until(() => String(key === 'content' ? last().content : last().reasoning || '').endsWith(text));
        await wait(20);
    };
    window.end = async () => { finish(); await sending; await wait(150); };
    window.pick = (node, from, to) => { getSelection().setBaseAndExtent(node, from, node, to); return String(getSelection()); };
    // 样式编号每次排版都换新的，比之前先统一。
    window.tidy = html => { const names = []; return html.replace(/rphub-inline-style-\d+/g, name => '编号' + (names.includes(name) ? names.indexOf(name) : names.push(name) - 1)); };
    window.whole = live => { const box = document.createElement('div'); box.innerHTML = qa.messageBody(last(), live).html; return tidy(box.innerHTML); };
});
const seed = (page, card = {}) => page.evaluate(async card => {
    qa.characters = [{ uuid: 'stream-card', name: '店主', first_mes: '欢迎。', personality: '卖水果。', worldInfo: [], regexScripts: [], uiTemplates: [], ...card }];
    await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
    await qa.selectCharacter(0);
    qa.currentView = 'chat';
    await wait(300);
}, card);

// 各种写法逐段写出来，每一段都和整条重新放一遍的内容一致。
const sentence = '她把窗推开，风把桌上的纸吹得哗啦响。**你来得真早**，*坐吧*，又说了一句`小声的话`。';
const samples = {
    纯文字: ['窗外是很远的钟声。', '清晨的雾气散去以前，店铺刚刚开张。'.repeat(42), '改成**重点**，保留 &amp; 和 [M1]。'].join('\n\n'),
    排版: ['# 第一章\n\n' + sentence, sentence + '\n接着写一行。', '> 告示\n>\n> > 里层引用', '1. 市场\n2. 钟楼\n   - 三楼\n   - 四楼\n3. 回来', '- [ ] 没做\n- [x] 做了',
        '| 名字 | 价格 |\n|---|--:|\n| 桃子 | 三块 |\n| 李子 | 两块 |', '```js\nconst a = 1;\nconsole.log(a);\n```', '---', '<details><summary>点开看</summary>\n\n' + sentence + '\n\n</details>', '<b>粗</b>和<span style="color:#c33">红</span>，换行<br>之后。' + sentence].join('\n\n'),
    自带样式: '<style>@keyframes 浮{from{opacity:.4}} .头{background:#fde}.头 b{animation:浮 1s}.段{margin:6px 0}</style><div class="头"><b style="animation:浮 2s">清晨</b></div>'
        + Array.from({ length: 6 }, (_, index) => `<p class="段">第${index + 1}段。她把窗推开，远处的钟楼敲了七下。</p>`).join('\n'),
    中途才有样式: [sentence, '<style>.栏{border:1px solid #c9a}</style><div class="栏"><p>体力 80</p></div>', sentence, '<style>.尾{color:#855}</style><p class="尾">完</p>'].join('\n\n'),
    隐藏的模板: [sentence, '<template><p>看不见的内容，越写越长，越写越长</p></template>', sentence].join('\n\n'),
};
async function testSameContent(page) {
    for (const [name, text] of Object.entries(samples)) {
        await seed(page);
        const result = await page.evaluate(async text => {
            await begin();
            const size = Math.ceil(text.length / 24);
            for (let at = 0; at < text.length; at += size) {
                write({ content: text.slice(at, at + size) });
                await until(() => last().role === 'assistant' && last().content.length >= Math.min(text.length, at + size));
                await wait(10);
                const shown = body() ? tidy(body().innerHTML) : '', wanted = qa.messageBody(last(), true).text ? whole(true) : '';
                if (shown !== wanted) return { at, shown, wanted };
            }
            await end();
            return { shown: tidy(body().innerHTML), wanted: whole(false) };
        }, text);
        assert.equal(result.shown, result.wanted, `${name}：第 ${result.at ?? '最后'} 字处显示的内容和整条重排的不一样`);
    }
}

// 读者正在做的事不受影响。
async function testReaderKeepsPlace(page) {
    await seed(page);
    const first = await page.evaluate(async () => {
        await begin();
        await say('第一段写好了，读者正在看这里。\n\n');
        await say('<details><summary>点开看</summary>\n\n折叠里的内容。\n\n</details>\n\n');
        await say('```html\n<!DOCTYPE html><html><body>面板</body></html>\n```\n\n');
        await say('最后一段还在写，');
        window.kept = { paragraph: body().querySelector('p'), fold: body().querySelector('details'), frame: body().querySelector('iframe') };
        window.loads = 0;
        body().addEventListener('load', () => loads++, true);
        kept.fold.open = true;
        // 正在写的那一段里选中几个字。
        const writing = [...body().querySelectorAll(':scope > p')].at(-1).firstChild;
        return { picked: pick(writing, 2, 7), opened: kept.fold.open };
    });
    assert.deepEqual(first, { picked: '一段还在写', opened: true });
    const state = () => page.evaluate(() => ({ picked: String(getSelection()), paragraph: body().contains(kept.paragraph), fold: body().contains(kept.fold) && kept.fold.open,
        frame: body().contains(kept.frame), loads }));
    for (const text of ['又来了一句。', '再来一句，', '**重点**在这里。\n\n', '新的一段。\n\n- 一\n- 二\n']) await page.evaluate(text => say(text), text);
    await page.waitForTimeout(300);
    const during = await state();
    assert.equal(during.picked, '一段还在写', '写的过程中选中的字丢了');
    assert.ok(during.paragraph, '写好的段落被换掉了');
    assert.ok(during.fold, '点开的折叠又合上了');
    assert.ok(during.frame, '消息里的界面被重新放了一遍');
    assert.ok(during.loads <= 1, '消息里的界面重新载入了 ' + during.loads + ' 次');
    await page.evaluate(() => end());
    await page.waitForTimeout(300);
    const after = await state();
    assert.deepEqual({ ...after, loads: after.loads <= 1 }, { picked: '一段还在写', paragraph: true, fold: true, frame: true, loads: true }, '写完那一下丢了东西');
    assert.equal(await page.evaluate(() => qa.messageBody(last()).html.includes('新的一段')), true);
}

// 往上翻着看的时候，眼前的内容一动不动。
async function testScrollStaysPut(page) {
    await seed(page);
    const tops = await page.evaluate(async () => {
        await begin();
        for (let index = 0; index < 30; index++) await say(`第${index + 1}段。她把窗推开，风把桌上的纸吹得哗啦响，远处的钟楼敲了七下。\n\n`);
        const list = document.querySelector('.chat-message-scroll');
        list.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true }));
        const reading = [...body().querySelectorAll('p')][8];
        list.scrollTop += reading.getBoundingClientRect().top - 200;
        await wait(200);
        const tops = [], look = () => tops.push(Math.round([...body().querySelectorAll('p')][8].getBoundingClientRect().top));
        look();
        for (let index = 0; index < 8; index++) { await say('继续往下写，' + '写得很长。'.repeat(8) + '\n\n'); look(); }
        await end();
        look();
        return tops;
    });
    assert.ok(tops.every(top => top === tops[0]), '往上翻着看时内容跳动了：' + tops.join('、'));
}

// 思考过程点开着看，也是一样。
async function testThinking(page) {
    await seed(page);
    const result = await page.evaluate(async () => {
        await begin();
        await say('先想一下场景。\n\n', 'reasoning_content');
        await until(() => row().querySelector('.timeline-thinking-detail'));
        const detail = row().querySelector('.timeline-thinking-detail').closest('details');
        detail.open = true;
        await say('再想人物，', 'reasoning_content');
        const text = () => row().querySelector('.timeline-thinking-detail .markdown-body');
        const writing = [...text().querySelectorAll('p')].at(-1).firstChild, picked = pick(writing, 0, 4);
        await say('语气要轻。\n\n- 要点', 'reasoning_content');
        const during = String(getSelection());
        await say('正文开始。');
        await say('正文继续。');
        await end();
        return { picked, during, after: String(getSelection()), open: detail.isConnected && detail.open, list: !!text().querySelector('li') };
    });
    assert.deepEqual(result, { picked: '再想人物', during: '再想人物', after: '再想人物', open: true, list: true });
}

// 扩大到 100 楼后只回收远处的普通正文。可操作的折叠、选中文字和可见锚点应原样保留。
async function testPlainWindow(page) {
    await seed(page);
    const result = await page.evaluate(async () => {
        qa.settings.chatRenderMessageLimit = 100;
        qa.chatHistory = Array.from({ length: 100 }, (_, i) => ({
            id: 'plain-' + i, role: 'assistant', skipReveal: true,
            content: i === 4 ? '<details><summary>保留</summary>展开内容</details>' : '第' + (i + 1) + '楼。' + '店铺刚开门，街上还没有人。'.repeat(8)
        }));
        const box = qa.chatContainer;
        const at = i => box.querySelector('[data-chat-index="' + i + '"]');
        const offset = i => at(i).getBoundingClientRect().top - box.getBoundingClientRect().top;
        await qa.chatFloor.jump(1);
        await new Promise(resolve => requestAnimationFrame(resolve));
        await until(() => at(2)?.querySelector('.markdown-body p') && Math.abs(offset(0) - 88) < 90);
        const fold = at(4).querySelector('details');
        fold.open = true;
        const picked = pick(at(6).querySelector('p').firstChild, 0, 3);
        const height = at(2).getBoundingClientRect().height;
        box.scrollTop += offset(90) - 100;
        const top = offset(90), total = box.scrollHeight;
        await until(() => at(2).hasAttribute('data-parked-history') && box.querySelectorAll('[data-parked-history]').length > 35);
        const edge = box.getBoundingClientRect().top + 8;
        const first = [...box.querySelectorAll('[data-chat-index]')].find(node => node.getBoundingClientRect().bottom > edge);
        const stable = !at(2).querySelector('.markdown-body') && Math.abs(height - at(2).getBoundingClientRect().height) <= 1
            && Math.abs(offset(90) - top) <= 2 && Math.abs(box.scrollHeight - total) <= 2
            && RPLocalWorkspace.firstChatRow(box, edge) === first;
        const kept = fold.isConnected && fold.open && picked === '第7楼' && String(getSelection()) === picked;
        getSelection().removeAllRanges();
        await qa.chatFloor.jump(3);
        await until(() => at(2).querySelector('.markdown-body') && Math.abs(offset(2) - 88) < 70);
        return { stable, kept, restored: at(2).querySelector('.markdown-body').textContent.includes('第3楼。') };
    });
    assert.deepEqual(result, { stable: true, kept: true, restored: true });
}

// 别的代码往消息里加过东西时，照旧按完整内容重设，不会多出或漏掉。
async function testForeignChanges(page) {
    await seed(page);
    const result = await page.evaluate(async () => {
        await begin();
        await say('第一段。\n\n');
        await say('第二段。');
        body().prepend(Object.assign(document.createElement('i'), { textContent: '外来的' }));
        await say('接着写。\n\n');
        const first = [tidy(body().innerHTML), whole(true)];
        const words = body().querySelector('p').firstChild;
        words.replaceWith(Object.assign(document.createElement('font'), { textContent: 'translated' }));
        await say('第三段。');
        await end();
        return { first, text: body().innerText.replace(/\s+/g, ' ').trim() };
    });
    assert.equal(result.first[0], result.first[1]);
    assert.equal(result.text, 'translated 第二段。接着写。 第三段。');
}

// 关闭的剧情分支图不能随每次追加遍历全历史，重新打开要立即显示最新字数。
async function testClosedBranch(page) {
    await seed(page);
    const result = await page.evaluate(async () => {
        let reads = 0;
        const rows = Array.from({ length: 10001 }, (_, i) => ({
            id: 'count-' + i, role: i % 2 ? 'user' : 'assistant', content: '第' + i + '楼。', skipReveal: true
        }));
        const old = rows[1].content;
        Object.defineProperty(rows[1], 'content', { enumerable: true, configurable: true, get() { reads++; return old; } });
        qa.chatHistory = rows;
        await Vue.nextTick();
        await new Promise(requestAnimationFrame);
        reads = 0;
        for (let i = 0; i < 30; i++) {
            last().content += '正在写作。';
            await Vue.nextTick();
        }
        const closed = reads;
        qa.showStoryBranchModal = true;
        await until(() => document.querySelector('.story-route-node.is-current small'));
        const active = qa.storyRouteMap.nodes.find(node => node.isActive);
        qa.showStoryBranchModal = false;
        return { closed, floors: active.floorCount, correct: active.wordCount === rows.reduce((total, r) => total + r.content.length, 0) };
    });
    assert.deepEqual(result, { closed: 0, floors: 10001, correct: true });
}

// 写新回复时只重画正在写的那条；改名、改正则这些会牵动旧楼的变化，照样要传到每一条。
async function testOnlyWritingRow(page) {
    await seed(page);
    const result = await page.evaluate(async () => {
        qa.user.name = '林夏';
        qa.chatHistory = [qa.chatHistory[0], ...Array.from({ length: 12 }, (_, index) => ({ id: 'old-' + index, role: index % 2 ? 'assistant' : 'user', name: index % 2 ? '店主' : '旅人',
            content: index % 2 ? '{{user}}听见钟楼响了。' : '继续。', isSelf: !(index % 2), shouldAnimate: false, skipReveal: true }))];
        await wait(300);
        await begin();
        await say('第一段。');
        const original = qa.messageUsesWideLayout, drawn = {};
        qa.messageUsesWideLayout = message => { drawn[message.id] = (drawn[message.id] || 0) + 1; return original(message); };
        for (let index = 0; index < 8; index++) await say('再写一句，第' + index + '句。');
        qa.messageUsesWideLayout = original;
        const writing = last().id, others = Object.keys(drawn).filter(id => id !== writing);
        await end();
        const old = () => document.querySelector('[data-chat-index="2"] .markdown-body').innerText.trim(), seen = [old()];
        qa.user.name = '小夏';
        await wait(200);
        seen.push(old());
        qa.regexScripts.push({ id: 'tower', name: '钟楼', enabled: true, regex: '钟楼', flags: 'g', replacement: '高塔', placement: [1, 2] });
        await wait(200);
        seen.push(old());
        qa.regexScripts.at(-1).enabled = false;
        await wait(200);
        seen.push(old());
        return { others, own: drawn[writing] >= 8, seen };
    });
    assert.deepEqual(result.seen, ['林夏听见钟楼响了。', '小夏听见钟楼响了。', '小夏听见高塔响了。', '小夏听见钟楼响了。'], '旧楼没有跟着变');
    assert.deepEqual([result.others, result.own], [[], true], '写新回复时别的楼层也重画了');
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true }), failed = [];
    try {
        // 两套主题各有一份模板，都要走一遍。
        for (const [theme, pack] of [['经典', 'classic'], ['新版', 'journal']]) {
            const context = await newContext(browser, { web, init: [fakeChat] });
            await context.addInitScript(pack => { localStorage.setItem('rphub-layout118', '1'); localStorage.setItem('rphub-ui-pack', pack); }, pack);
            const page = await openApp(context);
            assert.equal(await page.evaluate(() => qa.classicUi), theme === '经典');
            await prepare(page);
            const tests = [testSameContent, testReaderKeepsPlace, testScrollStaysPut, testThinking, testForeignChanges, testOnlyWritingRow, testPlainWindow, testClosedBranch];
            for (const test of tests) {
                try { await test(page); } catch (error) {
                    failed.push(`${theme}主题 ${test.name}：${error.message}`);
                    // 没通过的那一项可能还写到一半，先收尾，别连累下一项。
                    await page.evaluate(() => qa.isConversationBusy ? end() : null);
                }
            }
            assert.deepEqual(page.errors, []);
            await context.close();
        }
        assert.deepEqual(failed, []);
        console.log(JSON.stringify({ sameContent: Object.keys(samples).length, readerKeepsPlace: true, scrollStaysPut: true, thinking: true, foreignChanges: true, onlyWritingRow: true, plainWindow: true, closedBranch: true, themes: 2 }));
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
