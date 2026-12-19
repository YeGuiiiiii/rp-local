
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const mockFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const first = '<style>.layer-card { box-shadow: inset 0 0 0 4px red; }</style><div id="opening" class="layer-card">序章</div>';
const layeredReply = [
    '<style>',
    '@layer base, accent;',
    '@layer accent { @media (min-width: 1px) { @supports (display: grid) { @layer chapter {',
    '@keyframes turn { from { opacity: .8; } to { opacity: 1; } }',
    '.layer-card { background: rgb(4, 5, 6); border-left: 2px solid; animation-name: turn; }',
    '} } } }',
    '@layer base { .layer-card { background: rgb(1, 2, 3); color: red; } }',
    '@layer { .layer-card { padding-left: 11px; } .message-content-wrapper + .layer-neighbor { background: red; } }',
    '.layer-card { color: rgb(7, 8, 9); }',
    'html:not([data-fixture-card-ready]) .layer-card { visibility: hidden; }',
    'html[data-fixture-card-ready] { --fixture-ready: yes; }',
    ':root[data-fixture-card-ready] .layer-card { --fixture-theme: yes; }',
    'body.fixture-card-ready > .layer-card { --fixture-body: yes; }',
    ':root { --fixture-local: yes; }',
    '</style><div id="layered-reply" class="layer-card">正文</div>'
].join('\n');
const nextReply = [
    '<style>',
    '@layer accent, base;',
    '@layer base { .layer-card { background: rgb(31, 32, 33); } }',
    '@layer accent { .layer-card { background: rgb(21, 22, 23); } }',
    '</style><div id="next-layered-reply" class="layer-card">下一楼</div>'
].join('\n');
const rule = (name, regex, replacement) => ({ name, regex, replacement, flags: 'g', placement: [2], markdownOnly: true });
const card = { data: {
    name: '消息层测试', first_mes: '[START]', extensions: { regex_scripts: [
        rule('开场样式', '^\\[START\\]$', first),
        rule('正文样式', '^\\[BODY\\]$', layeredReply),
        rule('下一楼样式', '^\\[NEXT\\]$', nextReply)
    ] }
} };

async function run() {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['classic', 'chenyue']) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
            try {
                await context.addInitScript(mockFiles, { skin, persistFiles: false });
                const page = await context.newPage();
                const errors = [];
                page.on('pageerror', error => errors.push(error.message));
                await context.route('**/*', route => {
                    const url = new URL(route.request().url());
                    if (!url.href.startsWith(base)) return route.abort();
                    const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
                    return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                        ? route.fulfill({ path: file }) : route.abort();
                });
                await page.goto(base);
                await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
                await page.evaluate(card => {
                    const root = document.getElementById('app');
                    const app = root.__vue_app__._container._vnode.component.setupState;
                    window.cssTestApp = app;
                    app.showUserSetupModal = app.showAnnouncement = false;
                    const file = new File([JSON.stringify(card)], 'sample.json', { type: 'application/json' });
                    app.importCharacter({ target: { value: 'fixture', files: [file] } });
                }, card);
                await page.locator('[data-chat-index] #opening').waitFor({ state: 'attached' });
                await page.evaluate(() => {
                    const chat = window.cssTestApp.chatHistory;
                    window.cssTestApp.chatHistory = [...chat,
                        { role: 'assistant', id: 'layered', content: '[BODY]' },
                        { role: 'assistant', id: 'next', content: '[NEXT]' },
                        { role: 'assistant', id: 'plain', content: '<div id="unaffected" class="layer-card p-4 border">普通消息</div>' }
                    ];
                });
                const unaffected = page.locator('[data-chat-index] #unaffected');
                await unaffected.waitFor({ state: 'attached' });
                await page.waitForFunction(() => getComputedStyle(document.getElementById('unaffected')).paddingLeft === '16px');
                const result = await page.evaluate(() => {
                    const read = id => {
                        const element = document.getElementById(id);
                        const style = getComputedStyle(element);
                        return {
                            background: style.backgroundColor, border: style.borderLeftWidth, color: style.color,
                            padding: style.paddingLeft, shadow: style.boxShadow, animation: style.animationName
                        };
                    };
                    const shell = document.getElementById('layered-reply').closest('.message-content-wrapper');
                    const neighbor = document.createElement('div');
                    neighbor.id = 'layer-neighbor';
                    neighbor.className = 'layer-neighbor';
                    shell.after(neighbor);
                    const result = { opening: read('opening'), body: read('layered-reply'), next: read('next-layered-reply'),
                        plain: read('unaffected'), neighbor: read('layer-neighbor'), rules: window.cssTestApp.currentCharacter.regexScripts.length };
                    const html = document.documentElement;
                    const body = document.body;
                    const readRootStyles = element => {
                        const style = getComputedStyle(element);
                        return {
                            visibility: style.visibility,
                            local: style.getPropertyValue('--fixture-local').trim(),
                            ready: style.getPropertyValue('--fixture-ready').trim(),
                            theme: style.getPropertyValue('--fixture-theme').trim(),
                            body: style.getPropertyValue('--fixture-body').trim()
                        };
                    };
                    const layered = document.getElementById('layered-reply');
                    const otherMessages = ['opening', 'next-layered-reply', 'unaffected'].map(id => document.getElementById(id));
                    result.beforeReady = readRootStyles(layered);
                    result.outsideBefore = [html, body, ...otherMessages].map(readRootStyles);
                    html.setAttribute('data-fixture-card-ready', '');
                    body.classList.add('fixture-card-ready');
                    result.afterReady = readRootStyles(layered);
                    result.outsideAfter = [html, body, ...otherMessages].map(readRootStyles);
                    html.removeAttribute('data-fixture-card-ready');
                    body.classList.remove('fixture-card-ready');
                    result.afterReset = readRootStyles(layered);
                    neighbor.remove();
                    return result;
                });
                assert.equal(result.rules, 3, skin);
                assert.notEqual(result.opening.shadow, 'none', skin);
                assert.equal(result.body.background, 'rgb(4, 5, 6)', skin);
                assert.equal(result.body.border, '2px', skin);
                assert.equal(result.body.color, 'rgb(7, 8, 9)', skin);
                assert.equal(result.body.padding, '11px', skin);
                assert.match(result.body.animation, /^rphub-inline-style-\d+-animation-\d+$/, skin);
                assert.equal(result.next.background, 'rgb(31, 32, 33)', skin);
                assert.equal(result.plain.background, 'rgba(0, 0, 0, 0)', skin);
                assert.equal(result.plain.border, '1px', skin);
                assert.equal(result.neighbor.background, 'rgba(0, 0, 0, 0)', skin);
                for (const message of [result.body, result.next, result.plain]) assert.equal(message.shadow, 'none', skin);
                const outside = { visibility: 'visible', local: '', ready: '', theme: '', body: '' };
                assert.deepEqual(result.beforeReady, { ...outside, visibility: 'hidden', local: 'yes' }, skin);
                assert.deepEqual(result.afterReady, { visibility: 'visible', local: 'yes', ready: 'yes', theme: 'yes', body: 'yes' }, skin);
                assert.deepEqual(result.afterReset, result.beforeReady, skin);
                for (const element of [...result.outsideBefore, ...result.outsideAfter]) assert.deepEqual(element, outside, skin);
                assert.deepEqual(errors, [], skin);
                console.log(skin + ': card import, @layer, document root conditions and message isolation passed');
            } finally {
                await context.close();
            }
        }
    } finally {
        await browser.close();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
