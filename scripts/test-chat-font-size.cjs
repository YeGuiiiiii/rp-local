const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const mockFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';
const cssUrl = 'https://font-fixture.invalid/prose.css';
const plain = '这一楼是普通聊天正文。';
const replies = [
    ['user', '玩家的文字。'],
    ['assistant', '<section style="border:1px solid #555;padding:8px;font:600 15px/21px serif !important">'
        + '<p id="inline-prose">卡片正文 <small id="sub-prose" style="font-size:80%">比例小字</small></p></section>'],
    ['assistant', '<style>@import url("' + cssUrl + '");</style><div class="imported-card" style="border:2px solid #444">'
        + '<p id="imported-prose">外链样式正文</p></div>'],
    ['assistant', ['~~~html', '<div id="independent-panel" style="font-size:13px">独立面板</div>', '~~~'].join('\n')]
];
const selectors = {
    plain: '[data-chat-index="0"] .markdown-body > p', user: '[data-chat-index="1"] .markdown-body > p',
    inline: '#inline-prose', sub: '#sub-prose', imported: '#imported-prose'
};

async function exercise(browser, skin, layout, reload) {
    const context = await browser.newContext({ viewport: { width:390, height:844 },
        isMobile:true, hasTouch:true, reducedMotion:'reduce', serviceWorkers:'block' });
    try {
        await context.addInitScript(mockFiles, { skin:null });
        let imports = 0;
        await context.route('**/*', route => {
            const href = route.request().url();
            if (href === cssUrl) {
                imports++;
                return route.fulfill({ contentType:'text/css', headers:{ 'Access-Control-Allow-Origin':'*' },
                    body:'@layer prose { .imported-card { border:2px solid #444; padding:9px; '
                        + 'background:rgb(8, 16, 24); font-size:clamp(12px, 12px + .25rem, 20px); } }' });
            }
            if (!href.startsWith(site)) return route.abort();
            const file = path.resolve(web, new URL(href).pathname.slice('/RP-Hub/'.length) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
            return route.fulfill({ path:file });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.fontQA = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                fontQA.showUserSetupModal = false;
                fontQA.closeAnnouncement();
                fontQA.backupUi.config.enabled = false;
                fontQA.memorySettings.enabled = false;
            });
        };
        await page.goto(site);
        await ready();
        await page.evaluate(async ({ skin, layout, plain, replies }) => {
            RPThemePacks.set(skin);
            RPThemePacks.setLayout(layout);
            const fixture = { uuid:'chat-font-qa', name:'字号测试', first_mes:plain, avatar:RPHubUtils.defaultAvatar,
                description:'', regexScripts:[], worldInfo:[], uiTemplates:[] };
            fontQA.characters = [fixture];
            await RPHubStorage.setStoredValue('characters', [fixture]);
            await fontQA.selectCharacter(0);
            fontQA.chatHistory.push(...replies.map(([role,content]) => ({ role,content,isSelf:role === 'user',skipReveal:true })));
        }, { skin, layout, plain, replies });
        assert.equal(await page.evaluate(() => fontQA.uiLayout), layout);
        await page.waitForFunction(() => {
            const card = document.querySelector('.imported-card');
            return card && getComputedStyle(card).backgroundColor === 'rgb(8, 16, 24)';
        });
        const panel = page.frameLocator('[data-chat-index="4"] iframe').locator('#independent-panel');
        await panel.waitFor();
        const inspect = () => page.evaluate(selectors => {
            const style = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
                const element = document.querySelector(selector);
                return [key, parseFloat(getComputedStyle(element).fontSize)];
            }));
            const card = getComputedStyle(document.querySelector('.imported-card'));
            const inline = getComputedStyle(document.querySelector('#inline-prose'));
            return { ...style, padding:card.padding, background:card.backgroundColor, line:parseFloat(inline.lineHeight),
                appSize:getComputedStyle(document.documentElement).fontSize };
        }, selectors);
        const baseline = await inspect();
        assert.deepEqual(baseline, { plain:14, user:14, inline:15, sub:12, imported:16,
            padding:'9px', background:'rgb(8, 16, 24)', line:21, appSize:'16px' });
        const clickSize = async value => {
            await page.evaluate(() => fontQA.openSettingsSection('reading'));
            const label = page.locator('label:visible').filter({ hasText:/^对话字体大小$/ });
            await label.locator('..').locator('button.ui-select-trigger').click();
            await page.getByRole('option',{ name:value + 'px', exact:true }).click();
            await page.waitForFunction(value => {
                const preview = [...document.querySelectorAll('p')].find(el => el.textContent.trim() === '对话文字预览' && el.getClientRects().length);
                return preview && Math.abs(parseFloat(getComputedStyle(preview).fontSize) - value) < 0.05;
            }, value);
            await page.evaluate(() => fontQA.navigateWorkspace('chat'));
            await page.getByText(plain,{exact:true}).waitFor();
            await page.waitForFunction(value => getComputedStyle(document.querySelector('[data-chat-index="0"] .markdown-body > p')).fontSize === value + 'px', value);
        };
        for (const chosen of [20, 12, 14]) {
            await clickSize(chosen);
            const after = await inspect();
            assert.equal(after.plain, chosen);
            assert.equal(after.user, chosen);
            for (const key of ['inline','sub','imported','line']) {
                assert.ok(Math.abs(after[key] - baseline[key] * chosen / 14) < 0.08,
                    skin + '/' + layout + ': ' + key + ' at ' + chosen + ' gives ' + after[key]);
            }
            assert.equal(after.padding, baseline.padding);
            assert.equal(after.background, baseline.background);
            assert.equal(after.appSize, baseline.appSize);
            assert.equal(await panel.evaluate(el => getComputedStyle(el).fontSize), '13px');
        }
        assert.equal(imports, 1, 'changing font size does not fetch the card stylesheet again');
        if (reload) {
            await clickSize(20);
            const saved = await page.evaluate(async () => {
                const deadline = Date.now() + 8000;
                do {
                    if ((await RPHubStorage.getStoredValue('settings'))?.fontSize === 20) {
                        await window.RPLocalStore.flush();
                        return true;
                    }
                    await new Promise(resolve => setTimeout(resolve, 50));
                } while (Date.now() < deadline);
                return false;
            });
            assert.equal(saved, true, 'the settings autosave persisted the new size');
            await page.reload();
            await ready();
            assert.equal(await page.evaluate(() => fontQA.settings.fontSize), 20);
            await page.evaluate(() => fontQA.selectCharacter(0));
            await page.getByText(plain,{exact:true}).waitFor();
            assert.equal(await page.locator(selectors.plain).evaluate(el => getComputedStyle(el).fontSize), '20px');
        }
        assert.deepEqual(errors, []);
        console.log('PASS ' + skin + '/' + layout + ': 14 → 20 → 12 → 14, card CSS scales, iframe and interface stay unchanged' + (reload ? ', persists after reload' : ''));
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel:'msedge', headless:true });
    try {
        for (const [skin, layout] of [['classic','classic'],['classic','modern'],['ink','reader'],['chenyue','modern'],['winter','modern']]) {
            await exercise(browser, skin, layout, layout === 'reader');
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
