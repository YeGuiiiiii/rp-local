const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';

async function testLayout(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFileBridge, { skin, persistFiles: false });
        await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '99999999'));
        let posts = 0;
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (route.request().method() === 'POST') posts++;
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            const qa = window.draftQA = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.backupUi.config.enabled = false;
            qa.characters = [{ uuid: 'draft-fixture', name: '草稿回放', first_mes: '开场', worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await qa.selectCharacter(0);
            qa.rphubEnterNewline = true;
            qa.chatHistory = Array.from({ length: 12 }, (_, i) => ({
                id: 'draft-history-' + i, role: i % 2 ? 'assistant' : 'user', isSelf: i % 2 === 0,
                content: '原有消息 ' + i, skipReveal: true, shouldAnimate: false
            }));
        });
        assert.equal(await page.evaluate(() => draftQA.classicUi), skin === 'classic');
        const field = page.locator('.input-island textarea');
        const send = page.locator('.input-island .island-send');
        await field.focus();
        assert.equal(await send.isDisabled(), true);
        await field.fill('正在转写');
        assert.equal(await send.isDisabled(), false);
        const replaced = await field.evaluate(async el => {
            const qa = draftQA;
            const oldBody = qa.messageBody;
            let bodies = 0;
            qa.messageBody = (...args) => { bodies++; return oldBody(...args); };
            try {
                for (const text of ['正在转写一句', '正在转成一句话', '正在转写一句较长的话', '刚才说的话已转成文字']) {
                    el.value = text;
                    el.setSelectionRange(text.length, text.length);
                    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: text }));
                    await Vue.nextTick();
                    if (qa.userInput !== text || document.activeElement !== el || el.selectionStart !== text.length) {
                        throw new Error('A committed replacement lost its text, caret, or focus');
                    }
                }
                return { bodies, sameRef: qa.inputBox === el, shown: qa.displayedChatMessages.length };
            } finally { qa.messageBody = oldBody; }
        });
        assert.deepEqual(replaced, { bodies: 0, sameRef: true, shown: 12 }, 'Draft changes should not cause existing messages to reevaluate');

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(() => {
            const qa = draftQA;
            const body = qa.messageBody;
            const rows = [...qa.chatContainer.querySelectorAll('[data-chat-index]')];
            let calls = 0;
            qa.messageBody = (...args) => { calls++; return body(...args); };
            window.readNavigationResult = () => {
                qa.messageBody = body;
                return {
                    calls,
                    draft: qa.userInput,
                    rowsKept: rows.every(row => row.parentElement === qa.chatContainer && qa.messageElements.includes(row))
                };
            };
        });
        const trigger = page.locator('.chat-view-root .app-nav-trigger--chat');
        const menu = page.locator(skin === 'classic' ? '#app-navigation-panel' : '#shell-chat-menu');
        await trigger.press('Enter');
        await page.waitForFunction(() => draftQA.isNavigationOpen && document.activeElement.closest('[aria-modal="true"]'));
        await field.evaluate(element => element.focus({ preventScroll: true }));
        assert.equal(await menu.evaluate(element => element.contains(document.activeElement)), true, 'Focus stays in the open menu');
        const controls = menu.locator('button:enabled:visible');
        await controls.first().focus();
        await page.keyboard.press('Shift+Tab');
        assert.equal(await controls.last().evaluate(element => element === document.activeElement), true);
        await page.keyboard.press('Tab');
        assert.equal(await controls.first().evaluate(element => element === document.activeElement), true);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !draftQA.isNavigationOpen && document.activeElement.matches('.app-nav-trigger--chat'));

        const quick = page.getByRole('button', { name: '快捷面板', exact: true });
        const ball = page.locator('.chat-view-root .cb-root');
        await ball.waitFor({ state: 'visible' });
        await quick.press('Enter');
        await page.waitForFunction(() => document.activeElement.matches('.chat-quick-close'));
        await ball.waitFor({ state: 'hidden' });
        await page.keyboard.press('Escape');
        await ball.waitFor({ state: 'visible' });
        assert.equal(await quick.getAttribute('aria-expanded'), 'false');
        assert.equal(await quick.evaluate(element => element === document.activeElement), true);
        assert.deepEqual(await page.evaluate(() => readNavigationResult()), {
            calls: 0, draft: '刚才说的话已转成文字', rowsKept: true
        }, 'Menus keep the chat message render, refs and draft isolated');
        await page.emulateMedia({ reducedMotion: null });

        const composition = await field.evaluate(async el => {
            const qa = draftQA;
            const before = qa.userInput;
            el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
            el.value = '中文还在组字';
            el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }));
            qa.flushChatInput();
            const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
            el.dispatchEvent(enter);
            await Vue.nextTick();
            const stillDrafting = qa.userInput === before && !enter.defaultPrevented;
            el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: el.value }));
            await Vue.nextTick();
            return { stillDrafting, committed: qa.userInput };
        });
        assert.deepEqual(composition, { stillDrafting: true, committed: '中文还在组字' });
        await field.press('End');
        await field.press('Enter');
        assert.equal(await field.inputValue(), '中文还在组字\n');
        assert.equal(await page.evaluate(() => draftQA.userInput), '中文还在组字\n');

        await field.evaluate(async el => {
            el.value = '粘贴草稿\n'.repeat(14) + '📖';
            el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
            await Vue.nextTick();
        });
        await page.waitForFunction(() => document.querySelector('.input-island textarea').style.height === '180px');
        assert.match(await page.evaluate(() => draftQA.userInput), /📖$/);
        await field.fill('   ');
        assert.equal(await send.isDisabled(), true);
        await field.fill('');
        await page.waitForFunction(() => !document.querySelector('.input-island textarea').style.height);
        assert.deepEqual(await page.evaluate(() => draftQA.chatHistory.map(item => item.content)),
            Array.from({ length: 12 }, (_, i) => '原有消息 ' + i));
        assert.deepEqual(errors, []);
        assert.equal(posts, 0);
        console.log('PASS ' + skin + ': menu focus and message isolation, draft isolation, IME, caret, newline, paste and send readiness');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['journal', 'classic']) await testLayout(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
