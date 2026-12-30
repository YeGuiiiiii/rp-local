// Synthetic conversations distinguish saved top/bottom templates from regex-created message body frames.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv.slice(2).find(value => !value.startsWith('--')) || path.join(__dirname, '../web'));
const baseline = process.argv.includes('--baseline');
const site = 'https://sta1n156.github.io/RP-Hub/';

async function verifyVisiblePanelBudget(page) {
    await page.evaluate(() => {
        const fence = String.fromCharCode(96).repeat(3);
        qa.chatHistory = Array.from({ length: 14 }, (_, i) => {
            const assistant = [2, 9, 10].includes(i);
            return { id: 'budget-' + i, role: assistant ? 'assistant' : 'user', isSelf: !assistant, skipReveal: true,
                content: i === 2 ? [fence + 'html', '<input id="legacy-draft" aria-label="草稿">', fence].join('\n') : '记录 ' + i };
        });
    });
    await page.locator('[data-chat-index="2"]').waitFor();
    await page.evaluate(() => scrollToSlot(2, '.markdown-body'));
    const draft = page.locator('[data-chat-index="2"]').frameLocator('.markdown-body iframe').locator('#legacy-draft');
    await draft.fill('未提交的草稿');

    const initial = await page.evaluate(async () => {
        const box = qa.chatContainer;
        window.legacyBudgetFrame = box.querySelector('[data-chat-index="2"] .markdown-body iframe');
        const labels = ['heavy', 'next-a', 'next-b'];
        const original = RPLarge;
        const panels = labels.map(label => '<div data-budget-panel="' + label
            + '" style="height:80px">' + label + '</div>');
        panels[0] = original.pack(panels[0] + '<!--' + 'x'.repeat(525000) + '-->');
        const trace = window.panelBudgetTrace = [];
        let frame = 0;
        const tick = () => { frame++; if (trace.length < panels.length) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        window.RPLarge = { ...original, expand(value) {
            const i = panels.indexOf(value);
            const html = original.expand(value);
            if (i === 0) {
                // Make the first mount consume the whole budget even on a fast machine.
                const until = performance.now() + 9;
                while (performance.now() < until) { /* synthetic main thread work */ }
            }
            if (i >= 0) trace.push({ label: labels[i], frame });
            return html;
        } };
        window.restoreBudgetFixture = () => { window.RPLarge = original; };
        qa.chatHistory[9].uiTemplateBlocks = { bottom: panels.slice(1) };
        qa.chatHistory[10].uiTemplateBlocks = { top: panels.slice(0, 1) };
        await Vue.nextTick();
        const placeholders = [...box.querySelectorAll('.ui-template-render .rphub-ui-lazy')];
        const viewport = box.getBoundingClientRect();
        const first = placeholders[0].getBoundingClientRect();
        const last = placeholders.at(-1).getBoundingClientRect();
        box.scrollTop += (first.top + last.bottom - viewport.top - viewport.bottom) / 2;
        const visible = placeholders.filter(el => {
            const rect = el.getBoundingClientRect();
            return rect.top < viewport.bottom && rect.bottom > viewport.top;
        }).length;
        window.budgetAnchor = [...box.querySelectorAll('[data-chat-index]')]
            .find(el => el.getBoundingClientRect().bottom > viewport.top + 8);
        return { visible, packed: panels[0].startsWith('<!--RPLZ238:'),
            focused: document.activeElement === legacyBudgetFrame,
            offset: budgetAnchor.getBoundingClientRect().top - viewport.top };
    });
    assert.equal(initial.visible, 3, 'All three waiting panels must start in the viewport');
    assert.equal(initial.packed, true, 'Exercise expansion of an actual packed large panel');
    assert.equal(initial.focused, true);
    await page.locator('[data-budget-panel="next-a"]').waitFor();
    await page.locator('[data-budget-panel="next-b"]').waitFor();
    const after = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        restoreBudgetFixture();
        const box = qa.chatContainer;
        return { mounts: panelBudgetTrace, sameIframe: box.contains(legacyBudgetFrame),
            focused: document.activeElement === legacyBudgetFrame,
            offset: budgetAnchor.getBoundingClientRect().top - box.getBoundingClientRect().top };
    });
    assert.equal(after.mounts[0].label, 'heavy');
    assert.deepEqual(after.mounts.slice(1).map(mount => mount.label).sort(), ['next-a', 'next-b']);
    const mountFrames = after.mounts.map(mount => mount.frame - after.mounts[0].frame);
    assert.equal(mountFrames[1], 1, 'The next visible panel must mount in the following frame: ' + mountFrames);
    assert.ok(mountFrames[2] <= 2, 'The last visible panel must keep making progress');
    assert.ok(Math.abs(after.offset - initial.offset) <= 2, 'Keep the reader\'s scroll anchor');
    assert.equal(after.sameIframe && after.focused, true);
    await page.evaluate(() => scrollToSlot(2, '.markdown-body'));
    assert.equal(await draft.inputValue(), '未提交的草稿');
    return mountFrames;
}

async function verifyPanelWaitsForGesture(page) {
    await page.evaluate(() => {
        qa.chatHistory = Array.from({ length: 4 }, (_, i) => ({ id: 'gesture-' + i, role: 'assistant', skipReveal: true,
            content: ('测试大面板附近的正文。第 ' + i + ' 楼。\n\n').repeat(30) }));
    });
    await page.locator('[data-chat-index="1"] .markdown-body p').first().waitFor();
    const point = await page.evaluate(() => {
        scrollToSlot(1, '.markdown-body');
        const bounds = qa.chatContainer.getBoundingClientRect();
        return { x: Math.round(bounds.left + bounds.width / 2), y: Math.round(bounds.top + 300), id: 0 };
    });
    const cdp = await page.context().newCDPSession(page);
    try {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await page.evaluate(() => {
            const medium = RPLarge.pack('<section data-gesture-panel="medium" style="height:80px">面板内容</section><!--'
                + 'x'.repeat(380000) + '-->');
            qa.chatHistory[1].uiTemplateBlocks = { top: [medium, '<div data-gesture-panel="light">轻面板</div>'] };
        });
        // The scheduler has run while the touch is held because the tiny neighbor is already live.
        await page.locator('[data-gesture-panel="light"]').waitFor();
        assert.equal(await page.locator('[data-gesture-panel="medium"]').count(), 0);
        assert.equal(await page.locator('[data-chat-index="1"] [data-panel-status="waiting"]').count(), 1);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.locator('[data-gesture-panel="medium"]').waitFor();
    } finally { await cdp.detach(); }
}

async function test(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true,
        hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.route('**/*', route => {
            const url = route.request().url();
            if (!url.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(new URL(url).pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const classic = await page.evaluate(async withOldBehavior => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.memorySettings.enabled = false;
            qa.settings.chatRenderMessageLimit = 20;
            qa.settings.chatBallEnabled = true;
            qa.characters = ['active', 'other'].map(uuid => ({ uuid, name: uuid, first_mes: uuid + ' 开局',
                worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            window.block = (label, large = false) => '<div class="html-card-container ui-template-frame-container">'
                + '<iframe title="' + label + '" class="executable-html-frame ui-template-iframe" sandbox '
                + 'style="height:72px" srcdoc="&lt;p&gt;' + label + '&lt;/p&gt;"></iframe></div>'
                + (large ? '<!--' + 'x'.repeat(525000) + '-->' : '');
            const posts = [];
            for (let index = 0; index < 72; index++) {
                const role = index % 2 ? 'user' : 'assistant';
                const panel = [24, 28, 30, 32, 34, 36, 70].includes(index);
                const blocks = panel ? { bottom: [block('large-' + index, true)] } : null;
                posts.push({ id: 'row-' + index, role, isSelf: role === 'user', skipReveal: true,
                    content: '合成记录 ' + index,
                    ...(blocks ? { uiTemplateBlocks: blocks } : {}) });
            }
            posts[56].uiTemplateBlocks = { bottom: [block('light-a'), block('light-b')] };
            posts[70].uiTemplateBlocks = { top: [block('latest-top', true)], bottom: [block('latest-bottom', true)] };
            if (!withOldBehavior) {
                const fence = String.fromCharCode(96).repeat(3);
                const line = String.fromCharCode(10);
                posts[34].content += [line, fence + 'html', '<p id="body-fallback">正文面板已恢复</p><!--'
                    + 'x'.repeat(525000) + '-->', fence].join(line);
            }
            qa.chatHistory = posts;
            window.scrollToSlot = (index, selector = null) => {
                const box = qa.chatContainer;
                const row = box.querySelector('[data-chat-index="' + index + '"]');
                const node = selector ? row.querySelector(selector) : row;
                box.scrollTop += node.getBoundingClientRect().top - box.getBoundingClientRect().top - 136;
            };
            return qa.classicUi;
        }, baseline);
        assert.equal(classic, skin === 'classic');
        await page.addStyleTag({ content: '[data-chat-index] { min-height: 180px; }' });
        const row = n => page.locator('[data-chat-index="' + n + '"]');
        const scrollTo = (n, selector) => page.evaluate(([i, slot]) => scrollToSlot(i, slot), [n, selector]);
        const framesInSlot = (n, placement = 'bottom') => row(n).locator('.ui-template-message-block-' + placement + ' iframe');
        const titles = n => framesInSlot(n).evaluateAll(frames => frames.map(frame => frame.title));
        await row(70).waitFor();
        await scrollTo(70);
        await row(56).locator('.rphub-ui-lazy').first().waitFor({ state: 'attached' });
        if (baseline) {
            assert.equal(await row(70).getByRole('button', { name: '加载此楼大型面板' }).count(), 2);
        } else {
            await framesInSlot(70, 'top').waitFor();
            await framesInSlot(70).waitFor();
            assert.equal(await row(70).getByRole('button', { name: /大型面板/ }).count(), 0);
            assert.equal(await row(70).frameLocator('iframe[title="latest-bottom"]').locator('p').textContent(), 'latest-bottom');
        }

        // Initially offscreen ordinary legacy templates have no associated active template. Each restores once.
        await scrollTo(56, '.ui-template-message-block-bottom');
        await framesInSlot(56).first().waitFor();
        const restored = await titles(56);
        if (baseline) {
            assert.deepEqual(restored, ['light-a', 'light-b', 'light-a', 'light-b']);
            console.log(JSON.stringify({ skin, baseline: true, originallyTwo: 2, restored: restored.length, latestManualButtons: 2 }));
            return;
        }
        assert.deepEqual(restored, ['light-a', 'light-b']);
        await scrollTo(70);
        await row(56).locator('.rphub-ui-lazy').first().waitFor({ state: 'attached' });
        assert.equal(await framesInSlot(56).count(), 0);
        await scrollTo(56, '.ui-template-message-block-bottom');
        await framesInSlot(56).last().waitFor();
        assert.deepEqual(await titles(56), ['light-a', 'light-b']);

        // The modal leaves the keyboard closed until requested and returns focus to its opener.
        const tools = page.getByRole('button', { name: /^聊天工具/ });
        const openFloorPicker = async () => {
            await tools.tap();
            await page.getByRole('button', { name: '定位楼层', exact: true }).tap();
        };
        await openFloorPicker();
        const picker = page.getByRole('dialog', { name: '定位楼层' });
        await picker.waitFor();
        assert.equal(await picker.evaluate(el => [el.matches(':modal'), document.activeElement?.getAttribute('aria-label')].join('|')),
            'true|关闭定位楼层');
        await page.keyboard.press('Escape');
        await picker.waitFor({ state: 'hidden' });
        assert.equal(await tools.evaluate(el => el === document.activeElement), true);

        await openFloorPicker();
        const field = picker.getByLabel('目标楼层', { exact: true });
        const go = picker.getByRole('button', { name: '跳转', exact: true });
        await field.fill('999');
        assert.equal(await field.getAttribute('aria-invalid'), 'true');
        assert.equal(await go.isDisabled(), true);
        await field.press('Enter');
        assert.equal(await picker.isVisible(), true);
        await field.fill('２９');
        assert.match(await picker.locator('.cf-floor-preview').textContent(), /第 29 楼/);
        await field.press('Enter');
        await picker.waitFor({ state: 'hidden' });
        await row(24).waitFor();
        assert.equal(await page.evaluate(() => qa.chatFloor.windowed), true);
        await scrollTo(24, '.ui-template-message-block-bottom');
        await framesInSlot(24).waitFor();
        const loadedHeight = await row(24).locator('.ui-template-render').evaluate(el => el.getBoundingClientRect().height);
        for (const i of [28, 30, 32, 34, 36]) {
            await scrollTo(i, '.ui-template-message-block-bottom');
            await framesInSlot(i).waitFor();
        }
        const holder = row(24).locator('.rphub-ui-lazy');
        await holder.waitFor({ state: 'attached' });
        assert.ok(Math.abs(await holder.evaluate(el => el.getBoundingClientRect().height) - loadedHeight) <= 2);
        assert.equal(await framesInSlot(24).count(), 0);
        const liveAfterScroll = await page.locator('.ui-template-render iframe[title^="large-"]').count();
        assert.ok(liveAfterScroll < 6, 'old template frames should not all stay active after scrolling');
        const bodyFrame = row(34).locator('.markdown-body iframe[data-rphub-msg-frame-token]');
        await bodyFrame.waitFor();
        assert.ok((await bodyFrame.getAttribute('srcdoc')).length >= 512 * 1024);
        await scrollTo(24, '.ui-template-message-block-bottom');
        await framesInSlot(24).waitFor();
        assert.deepEqual(await titles(24), ['large-24']);
        await bodyFrame.waitFor({ state: 'detached' });
        await scrollTo(34, '.markdown-body');
        await row(34).frameLocator('.markdown-body iframe').locator('#body-fallback').waitFor();
        await scrollTo(24, '.ui-template-message-block-bottom');

        // A damaged snapshot reports only its own failure. A new valid block can still use the same host.
        await page.evaluate(() => { qa.chatHistory[24].uiTemplateBlocks.bottom = [
            '<!--RPLZ238:525000:400:@@@@-->', block('intact-neighbor')]; });
        const retry = row(24).getByRole('button', { name: '重试', exact: true });
        await retry.waitFor();
        const progress = await retry.evaluate(button => {
            button.focus({ preventScroll: true });
            button.click();
            return { disabled: button.getAttribute('aria-disabled'), text: button.closest('.chat-panel-status').textContent };
        });
        assert.equal(progress.disabled, 'true');
        assert.match(progress.text, /正在重试/);
        await page.waitForFunction(() => document.activeElement?.textContent === '重试'
            && document.activeElement?.getAttribute('aria-disabled') == null
            && document.activeElement?.closest('[data-panel-status="failed"]'));
        await row(24).locator('iframe[title="intact-neighbor"]').waitFor();
        await page.evaluate(() => { qa.chatHistory[24].uiTemplateBlocks.bottom[0] = block('replacement'); });
        await row(24).locator('iframe[title="replacement"]').waitFor();
        assert.deepEqual(await titles(24), ['replacement', 'intact-neighbor']);
        const retainedRows = await page.evaluate(() => qa.chatHistory.length);
        assert.equal(retainedRows, 72);
        await page.evaluate(() => qa.selectCharacter(1));
        await page.waitForFunction(() => qa.currentCharacter?.uuid === 'other' && !document.querySelector('.ui-template-render iframe'));
        const mountFrames = await verifyVisiblePanelBudget(page);
        await verifyPanelWaitsForGesture(page);
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ skin, restored: restored.length, automaticLargeLatest: 2,
            recoveryInHistoryWindow: true, liveAfterScroll, retainedRows, mountFrames, heavyPanelWaitedForTouchEnd: true }));
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await test(browser, 'journal');
        if (!baseline) await test(browser, 'classic');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
