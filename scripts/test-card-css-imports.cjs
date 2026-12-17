const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const origin = 'https://sta1n156.github.io';
const entry = '/RP-Hub/';
const css = 'https://card-style-fixture.invalid';
const sharedPath = '/styles/shared.css';
const childPath = '/styles/parts/child.css';
const imagePath = '/styles/img/pixel.svg';
const pixel = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="red"/></svg>';
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const asRule = (marker, body) => ({ name: marker, regex: marker, flags: 'g', replacement: '<style>' + body + '</style>\n\n',
    scope: 'character', placement: [2], markdownOnly: true, disabled: false });
const card = { data: {
    name: 'Imported CSS fixture', first_mes: 'Opening', extensions: { regex_scripts: [
        asRule('CSS_OK_MARKER', '@import url("' + css + sharedPath + '");\n'
            + '@import url("' + css + '/screen.css") screen and (min-width: 300px);\n'
            + '@import url("' + css + '/print.css") print;\n'
            + '@import url("' + css + '/layered.css") layer(fixture.components) supports(display: grid) screen;\n'
            + '@import url("' + css + '/unsupported.css") supports(display: never-a-display-value);\n'
            + '.css-fixture-probe { --fixture-inline: kept; }'),
        asRule('CSS_FAIL_MARKER', '@import url("' + css + '/denied.css") layer(base);\n'
            + '@import url("fixture-unsupported:never");\n'
            + '@layer fallback { .css-fixture-probe { --fixture-fallback-order: kept; } }\n'
            + '@layer base { .css-fixture-probe { --fixture-fallback-order: misplaced; } }\n'
            + '.css-fixture-probe { --fixture-inline: fallback; }')
    ] }
} };
const sheets = new Map([
    [sharedPath, '@import "./parts/child.css";\n'
        + '.css-fixture-probe { --fixture-shared: loaded; --fixture-nested-order: parent; '
        + '--fixture-order: first; --fixture-layer-order: plain; }'],
    [childPath, '@import "../shared.css";\n'
        + '.css-fixture-probe { --fixture-nested: loaded; --fixture-nested-order: child; '
        + 'background-image: url(../img/pixel.svg); }'],
    ['/screen.css', '.css-fixture-probe { --fixture-order: screen; }'],
    ['/print.css', '.css-fixture-probe { --fixture-order: print; --fixture-print: leaked; }'],
    ['/layered.css', '@keyframes fixture-turn { from { opacity: .9; } to { opacity: 1; } } '
        + '.css-fixture-probe { --fixture-supported: grid; --fixture-layer-order: layered; animation: fixture-turn 1s; }'],
    ['/unsupported.css', '.css-fixture-probe { --fixture-unsupported: leaked; }']
]);
const propertyNames = ['shared', 'nested', 'nested-order', 'order', 'print', 'inline', 'supported', 'unsupported', 'layer-order', 'fallback-order'];
const emptyStyles = Object.fromEntries(propertyNames.map(name => [name, '']));
const probe = text => '<div class="css-fixture-probe">' + text + '</div>';
const fence = ['```html', '<!doctype html><html><body><button id="css-frame">Open panel</button></body></html>', '```'].join('\n');
const repeated = 'CSS_OK_MARKER\n\n' + probe('Styled A');
const replies = [
    ['css-a', repeated],
    ['css-b', 'CSS_OK_MARKER\n\n' + probe('Styled B') + '\n\n' + fence],
    ['css-a-again', repeated],
    ['css-missing', 'CSS_FAIL_MARKER\n\n' + probe('Failed style keeps this reply')],
    ['css-outside', probe('Unstyled neighbouring message')]
];

async function exercise(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const requests = new Map();
    let releaseShared;
    const sharedResponse = new Promise(resolve => { releaseShared = resolve; });
    try {
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin === css) {
                requests.set(url.pathname, (requests.get(url.pathname) || 0) + 1);
                const headers = { 'access-control-allow-origin': '*' };
                if (url.pathname === '/denied.css') return route.fulfill({ status: 404, headers, body: 'not found' });
                if (url.pathname === imagePath) return route.fulfill({ status: 200, headers, contentType: 'image/svg+xml', body: pixel });
                if (!sheets.has(url.pathname)) return route.abort();
                if (url.pathname === sharedPath) await sharedResponse;
                return route.fulfill({ status: 200, headers, contentType: 'text/css', body: sheets.get(url.pathname) });
            }
            if (url.origin !== origin || !url.pathname.startsWith(entry)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice(entry.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
            return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin + entry);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(fixture => {
            window.__qaStyle = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            __qaStyle.showUserSetupModal = false;
            __qaStyle.showAnnouncement = false;
            __qaStyle.importCharacter({ target: { value: 'fixture', files: [new File([JSON.stringify(fixture)], 'css-fixture.json', { type: 'application/json' })] } });
        }, card);
        await page.waitForFunction(name => __qaStyle.currentCharacter?.name === name, card.data.name);
        await page.evaluate(rows => {
            __qaStyle.chatHistory = [...__qaStyle.chatHistory, ...rows.map(([id, content]) => ({ id, content, role: 'assistant' }))];
        }, replies);
        await page.locator('[data-chat-index] .css-fixture-probe').first().waitFor();
        const frame = page.frameLocator('[data-chat-index] iframe');
        await frame.locator('#css-frame').waitFor();
        await frame.locator('#css-frame').evaluate(button => { button.textContent = 'Open panel (still mounted)'; });
        await page.locator('[data-chat-index] iframe').evaluate(element => { window.__cssOriginalFrame = element; });
        const probes = text => page.locator('[data-chat-index] .css-fixture-probe').filter({ hasText: text });
        const probeIn = text => probes(text).first();
        const values = text => probeIn(text).evaluate((node, names) => {
            const computed = getComputedStyle(node);
            return Object.fromEntries(names.map(name => [name, computed.getPropertyValue('--fixture-' + name).trim()]));
        }, propertyNames);
        assert.deepEqual(await values('Styled A'), { ...emptyStyles, inline: 'kept' }, 'Local CSS works while imports are pending');
        const fallbackStyles = { ...emptyStyles, inline: 'fallback', 'fallback-order': 'kept' };
        assert.deepEqual(await values('Failed style keeps this reply'), fallbackStyles, 'Pending import preserves layer order and inline text');
        releaseShared();
        await page.waitForFunction(() => {
            const replies = [...document.querySelectorAll('[data-chat-index] .css-fixture-probe')]
                .filter(node => /^Styled [AB]$/.test(node.textContent));
            return replies.length === 3 && replies.every(node => getComputedStyle(node).getPropertyValue('--fixture-shared').trim() === 'loaded');
        }, null, { timeout: 7000 });
        for (const name of ['Styled A', 'Styled B']) {
            assert.deepEqual(await values(name), { ...emptyStyles, shared: 'loaded', nested: 'loaded', 'nested-order': 'parent',
                order: 'screen', inline: 'kept', supported: 'grid', 'layer-order': 'plain' },
            'Imports preserve nesting, declaration order, media and feature conditions, and layer precedence');
            assert.equal(await probeIn(name).evaluate(node => getComputedStyle(node).backgroundImage), 'url("' + css + imagePath + '")',
                'A nested stylesheet resolves relative assets from its own URL');
        }
        const animation = text => probeIn(text).evaluate(node => getComputedStyle(node).animationName);
        const animationA = await animation('Styled A');
        const animationB = await animation('Styled B');
        assert.match(animationA, /^rphub-inline-style-\d+-animation-\d+$/);
        assert.match(animationB, /^rphub-inline-style-\d+-animation-\d+$/);
        assert.notEqual(animationA, animationB, 'Reusing imported CSS must not share keyframe names across messages');
        const repeatedScopes = await probes('Styled A').evaluateAll(nodes => nodes.map(node => node.closest('[data-rphub-css-scope]').dataset.rphubCssScope));
        assert.equal(new Set(repeatedScopes).size, 2, 'Even identical cached replies have separate mounted stylesheet scopes');
        assert.deepEqual(await values('Failed style keeps this reply'), fallbackStyles, 'Failed import preserves layer order and inline text');
        assert.deepEqual(await values('Unstyled neighbouring message'), emptyStyles, 'Imported styles stay inside their message');
        assert.equal(await page.locator('[data-chat-index] iframe').evaluate(element => element === window.__cssOriginalFrame), true);
        assert.equal(await frame.locator('#css-frame').textContent(), 'Open panel (still mounted)', 'Import hydration must not restart an iframe');
        assert.equal(requests.get(sharedPath), 1, 'Two messages and an import cycle reuse the top-level stylesheet request');
        assert.equal(requests.get(childPath), 1, 'Two messages reuse the nested stylesheet request');
        assert.ok(requests.get(imagePath) > 0, 'The browser requested the image at the resolved URL');
        assert.equal(requests.get('/denied.css'), 1, 'The unavailable stylesheet was actually requested');
        assert.deepEqual(errors, []);
        console.log(skin + ': isolated nested imports, relative assets, conditional cascade, shared fetch, visible fallback, and live iframe passed');
    } finally {
        releaseShared();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-background-networking'] });
    try {
        for (const skin of ['classic', 'dieqi', 'chenyue']) await exercise(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
