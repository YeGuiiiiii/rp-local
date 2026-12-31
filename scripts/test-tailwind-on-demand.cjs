// 主界面使用打包时生成的样式；只有角色卡带来没生成过的样式名时才加载编译器。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const { newContext, openApp } = require('./app-fixture.cjs');
const { build, generate } = require('./build-tailwind.cjs');

// 收集办法与生成脚本不同：只取模板和脚本里写成 class 的字符串。两边对得上，才说明生成时没有漏掉。
function writtenClasses() {
    const web = path.join(__dirname, '../web'), files = [path.join(web, 'index.html')], names = new Set();
    const walk = folder => fs.readdirSync(folder, { withFileTypes: true }).forEach(entry => {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.(?:js|html)$/.test(entry.name)) files.push(file);
    });
    ['assets/js', 'assets/native', 'assets/themes'].forEach(folder => walk(path.join(web, folder)));
    const take = text => text.split(/\s+/).forEach(word => {
        const name = word.replace(/^[[({,]*['"`]/, '').replace(/['"`][\]}),]*$/, '').replace(/^[{(,]+|[}),:]+$/g, '');
        if (name && name.length < 120 && !name.includes('${')) names.add(name);
    });
    for (const file of files) {
        const text = fs.readFileSync(file, 'utf8').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/\\"/g, '"').replace(/\\n/g, ' ');
        for (const [, double, single, template] of text.matchAll(/(?:class|className)\s*[=:]\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g)) {
            const value = double ?? single ?? template;
            take(value);
            for (const [, quoted, literal] of value.matchAll(/'([^']*)'|`([^`]*)`/g)) take(quoted ?? literal);
        }
        for (const [, list] of text.matchAll(/classList\.(?:add|toggle|remove)\(([^)]*)\)/g)) take(list);
    }
    return [...names];
}

// 标准答案由编译器自己给：把它和主题的源码里出现过的词、常见数字都交给它，看哪些真的会生成样式。
async function compilerVocabulary() {
    const read = file => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
    const words = [...new Set((read('assets/vendor/tailwind.js') + ' ' + read('assets/js/tailwind-theme.js')).match(/[a-z][a-z0-9]*(?:-[a-z0-9]+)*/g))]
        .filter(word => word.length < 32 && !(word in {}) && word !== 'prototype');
    const accepted = async names => {
        const css = await generate(names, false), found = new Set();
        for (const [, name] of css.matchAll(/\.((?:\\[0-9a-f]{1,6}\s?|\\.|[^\s.#:[\]>+~,(){}\\])+)/gi)) {
            found.add(name.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_, hex, char) => hex ? String.fromCodePoint(parseInt(hex, 16)) : char));
        }
        return names.filter(name => found.has(name));
    };
    const vocabulary = new Set(await accepted(words));
    const samples = ['1', '4', '50', '100', '500', 'sm', 'xl', 'full', 'none', 'auto', 'red-500', '[3px]', '[red]', '1/2', 'center', 'start', 'in', 'col', 'x', 'cover', 'spin'];
    const roots = [];
    const candidates = words.filter(word => word.length <= 22 && !/\d/.test(word));
    for (let i = 0; i < candidates.length; i += 1500) {
        const batch = candidates.slice(i, i + 1500), hits = new Set(await accepted(batch.flatMap(root => samples.map(value => root + '-' + value))));
        roots.push(...batch.filter(root => samples.some(value => hits.has(root + '-' + value))));
    }
    const values = [...new Set([...words.filter(word => word.length <= 16), ...Array(101).keys(), 110, 125, 150, 180, 200, 300, 700, 900, 950, 1000,
        '0.5', '1.5', '2.5', '3.5', '1/2', '2/3', '3/4', '4/5', '5/6', '11/12', '10%', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl',
        'red-500/50', 'sm/6', '[14px]/[1.5]', '[url(https://a.b/c.png)]', '[length:var(--x)]'].map(String))];
    for (let i = 0; i < roots.length; i += 12) {
        for (const name of await accepted(roots.slice(i, i + 12).flatMap(root => values.map(value => root + '-' + value)))) vocabulary.add(name);
    }
    vocabulary.delete('com'); // 样式文件头里网址的一段
    return [...vocabulary];
}

(async () => {
    await build({ check: true });
    const vocabulary = compilerVocabulary();
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const openCard = async () => {
            const page = await openApp(await newContext(browser));
            await page.evaluate(async () => {
                qa.characters = [{ uuid: 'main', name: '测试卡', first_mes: '开场', worldInfo: [], regexScripts: [], uiTemplates: [] }];
                await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
                await qa.selectCharacter(0);
                qa.currentView = 'chat';
                window.add = async content => { qa.chatHistory.push({ id: 'row' + qa.chatHistory.length, role: 'assistant', skipReveal: true, content }); await wait(500); };
            });
            return page;
        };
        const page = await openCard();
        for (const view of ['characters', 'settings', 'settings-detail', 'advanced', 'image-management', 'image-workbench', 'backup', 'memory', 'presets', 'worldinfo', 'regex', 'uitemplates', 'tools', 'usage', 'cache', 'generator', 'chat']) {
            await page.evaluate(async view => { qa.currentView = view; await wait(120); }, view);
        }
        await page.evaluate(() => add('<div class="paper title text-box grid-item box3"><p class="cell p-4 text-sm">卡片自己起的名字</p></div>'));
        assert.equal(await page.evaluate(() => RPTailwind.compilerLoaded), false, 'the app and ordinary cards never load the compiler');
        const names = writtenClasses();
        assert.ok(names.length > 1500, 'the templates were read');
        assert.equal(await page.evaluate(async names => {
            const probe = document.body.appendChild(document.createElement('div'));
            probe.hidden = true;
            for (const name of names) {
                const item = document.createElement('i');
                item.setAttribute('class', name);
                probe.append(item);
                await null;
                if (RPTailwind.compilerLoaded) return name;
            }
            probe.remove();
            return null;
        }, names), null, 'every class written in the app is already generated');
        const accepted = await vocabulary;
        assert.ok(accepted.length > 4000, 'the compiler vocabulary was read');
        assert.deepEqual(await page.evaluate(names => {
            const generated = new Set();
            const collect = rules => { for (const rule of rules) { if (rule.selectorText) generated.add(rule.selectorText); if (rule.cssRules) collect(rule.cssRules); } };
            collect(document.getElementById('rp-tailwind').sheet.cssRules);
            const text = [...generated].join(' ');
            const missing = names.filter(name => !text.includes('.' + CSS.escape(name)) && !RPTailwind.needsCompiler(name));
            for (const prefix of ['md:', 'dark:hover:', '[&>p]:', 'data-[a=b]:', '!']) missing.push(...names.map(name => prefix + name)
                .filter(name => !text.includes('.' + CSS.escape(name)) && !RPTailwind.needsCompiler(name)));
            return missing.slice(0, 20);
        }, accepted), [], 'whatever the compiler can style on a card is recognised');
        await page.evaluate(() => add('<div class="bg-fuchsia-300 rounded-3xl card-style">卡片自带的样式名</div>'));
        await page.waitForFunction(() => getComputedStyle(document.querySelector('.card-style')).backgroundColor === 'rgb(240, 171, 252)');
        const placed = await page.evaluate(() => {
            const link = document.getElementById('rp-tailwind');
            return { compiler: RPTailwind.compilerLoaded, next: link.nextElementSibling.localName === 'style' && link.nextElementSibling.textContent.includes('fuchsia'),
                radius: getComputedStyle(document.querySelector('.card-style')).borderTopLeftRadius };
        });
        assert.deepEqual(placed, { compiler: true, next: true, radius: '24px' });
        assert.deepEqual(page.errors, []);
        await page.context().close();
        // 已经显示出来的卡片原地换样式名：自己起的名字不加载，编译器认得的要生效。
        const other = await openCard();
        assert.deepEqual(await other.evaluate(async () => {
            await add('<p>正文</p><div class="cell">卡片</div>');
            const row = document.querySelector('.cell');
            row.classList.add('paper-open');
            await wait(80);
            return [RPTailwind.compilerLoaded, getComputedStyle(row).borderTopLeftRadius];
        }), [false, '0px']);
        await other.evaluate(() => document.querySelector('.cell').classList.add('rounded-t-3xl'));
        await other.waitForFunction(() => getComputedStyle(document.querySelector('.cell')).borderTopLeftRadius === '24px');
        assert.deepEqual(other.errors, []);
        console.log('PASS bundled styles cover the app and card utilities still compile on demand');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
