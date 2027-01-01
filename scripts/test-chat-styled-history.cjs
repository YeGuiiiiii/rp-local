const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';
const external = 'https://history-fixture.invalid/floor.css';

async function exercise(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true,
        hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.route('**/*', route => {
            const url = route.request().url();
            if (url === external) return route.fulfill({ contentType: 'text/css',
                headers: { 'Access-Control-Allow-Origin': '*' }, body: '.story { outline:2px solid rgb(5,6,7); }' });
            if (!url.startsWith(site)) return route.abort();
            const file = path.resolve(web, new URL(url).pathname.slice('/RP-Hub/'.length) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(9000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.memorySettings.enabled = false;
            qa.settings.chatRenderMessageLimit = 80;
            qa.characters = ['styled', 'other'].map(uuid => ({ uuid, name: uuid, first_mes: uuid + ' 开场',
                worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            qa.chatHistory = [{ id: 'width-fixture', role: 'assistant', skipReveal: true, content: '<style>'
                + '.markdown-body:has(.full-band){border:1px solid #544;padding-inline:17px}'
                + '.full-band{background:#ecc;box-sizing:border-box;width:calc(100% + 34px);margin-inline:-17px;max-width:none}'
                + '.fallback-width{background:#ace;width:1400px}</style>'
                + '<section class="full-band">卡片作者设定的通栏</section><div class="fallback-width">无最大宽度的对照</div>' }];
        });
        const band = page.locator('.markdown-body.card-prose .full-band');
        await band.waitFor();
        const width = await band.evaluate(band => {
            const paper = band.closest('.markdown-body');
            const base = paper.getBoundingClientRect();
            const rect = band.getBoundingClientRect();
            return { left: rect.left - base.left, right: base.right - rect.right,
                fallback: paper.querySelector('.fallback-width').getBoundingClientRect().width,
                contentWidth: paper.clientWidth - 34, overflow: paper.scrollWidth - paper.clientWidth };
        });
        assert.ok(width.left >= 0 && width.left <= 2 && width.right >= 0 && width.right <= 2, JSON.stringify(width));
        assert.ok(width.fallback <= width.contentWidth + 1, 'Keep the default cap on a wide card block without its own max-width');
        assert.equal(width.overflow, 0);
        await page.evaluate(css => {
            qa.chatHistory = Array.from({ length: 50 }, (_, i) => {
                const extra = i === 5 ? '<details><summary>可展开</summary><p>保留展开状态</p></details>'
                    : i === 6 ? '<input aria-label="面板状态" value="原值">' : '';
                const style = (i === 7 ? '@import url("' + css + '");' : '')
                    + '.story{min-height:276px;padding:17px; color:rgb(' + (40 + i) + ',12,16);font-size:14px}';
                return { id: 'story-' + i, role: 'assistant', skipReveal: true, content:
                    '<style>' + style + '</style><section class="story">' + extra
                    + ('<p>回翻第 ' + (i + 1) + ' 楼的正文，在旧书页中寻找一句能记住的话。</p>').repeat(5) + '</section>' };
            });
            window.rowAt = i => qa.chatContainer?.querySelector('[data-chat-index="' + i + '"]');
            window.place = i => {
                const box = qa.chatContainer;
                box.scrollTop += rowAt(i).getBoundingClientRect().top - box.getBoundingClientRect().top - 128;
            };
            window.offsetOf = i => rowAt(i).getBoundingClientRect().top - qa.chatContainer.getBoundingClientRect().top;
            return qa.chatFloor.jump(1);
        }, external);
        await page.waitForFunction(() => Math.abs(offsetOf(0) - 88) < 70 && rowAt(8)?.querySelector('.story'));
        const before = await page.evaluate(() => {
            place(8);
            rowAt(5).querySelector('details').open = true;
            const input = rowAt(6).querySelector('input');
            input.value = '保留原输入';
            input.focus({ preventScroll: true });
            const range = document.createRange();
            range.selectNodeContents(rowAt(8).querySelector('.story p'));
            document.getSelection().removeAllRanges();
            document.getSelection().addRange(range);
            const early = rowAt(2).getBoundingClientRect().height;
            place(47);
            return { height: early, offset: offsetOf(47), scrollHeight: qa.chatContainer.scrollHeight, text: document.getSelection().toString() };
        });
        await page.waitForFunction(() => rowAt(2).hasAttribute('data-parked-history') && !rowAt(2).querySelector('style')
            && qa.chatContainer.querySelectorAll('[data-parked-history]').length >= 20);
        const away = await page.evaluate(() => ({
            height: rowAt(2).getBoundingClientRect().height, offset: offsetOf(47), scrollHeight: qa.chatContainer.scrollHeight,
            sheets: qa.chatContainer.querySelectorAll('.markdown-body style').length,
            parked: qa.chatContainer.querySelectorAll('[data-parked-history]').length,
            protected: [5, 6, 7, 8].map(i => !rowAt(i).hasAttribute('data-parked-history')),
            open: rowAt(5).querySelector('details').open, input: rowAt(6).querySelector('input').value,
            text: document.getSelection().toString(), count: qa.chatHistory.length
        }));
        assert.ok(before.height > 250 && Math.abs(away.height - before.height) <= 1, 'Placeholder keeps the measured floor height');
        assert.ok(Math.abs(away.offset - before.offset) <= 2, 'Offscreen removal preserves the visible anchor');
        assert.ok(Math.abs(away.scrollHeight - before.scrollHeight) <= 2, 'A batch does not change total scroll geometry');
        assert.equal(away.count, 50);
        assert.ok(away.sheets < 25);
        assert.deepEqual(away.protected, [true, true, true, true]);
        assert.equal(away.open, true);
        assert.equal(away.input, '保留原输入');
        assert.match(before.text, /第 9 楼/);
        assert.equal(away.text, before.text);
        await page.evaluate(() => {
            document.getSelection().removeAllRanges();
            document.activeElement?.blur();
            // This floor is in the expanded normal window and its shell has been reclaimed.
            return qa.chatFloor.jump(3);
        });
        // 跳到的那一楼立刻恢复，相邻的晚一帧。
        await page.waitForFunction(() => [2, 3, 7].every(i => rowAt(i)?.querySelector('.story')) && offsetOf(2) >= 70 && offsetOf(2) < 160);
        const restored = await page.evaluate(() => ({
            color: getComputedStyle(rowAt(2).querySelector('.story')).color,
            adjacent: getComputedStyle(rowAt(3).querySelector('.story')).color,
            imported: getComputedStyle(rowAt(7).querySelector('.story')).outlineColor,
            content: rowAt(2).querySelector('.story').textContent,
            height: rowAt(2).getBoundingClientRect().height
        }));
        assert.deepEqual([restored.color, restored.adjacent, restored.imported], ['rgb(42, 12, 16)', 'rgb(43, 12, 16)', 'rgb(5, 6, 7)']);
        assert.match(restored.content, /第 3 楼/);
        assert.ok(Math.abs(restored.height - before.height) <= 1);

        await page.setViewportSize({ width: 480, height: 844 });
        await page.evaluate(() => { qa.settings.fontSize = 20; place(45); });
        await page.waitForFunction(() => rowAt(2).hasAttribute('data-parked-history'));
        await page.evaluate(() => qa.chatFloor.jump(3));
        await page.waitForFunction(() => {
            const text = rowAt(2)?.querySelector('.story');
            return text && getComputedStyle(text).fontSize === '20px' && Math.abs(offsetOf(2) - 88) < 60;
        });
        const edited = page.locator('[data-chat-index="2"]');
        await edited.locator('button[title="编辑"]').click();
        const draft = edited.locator('.message-edit-group textarea');
        await draft.waitFor();
        assert.match(await draft.inputValue(), /第 3 楼/);
        await edited.getByRole('button', { name: '取消', exact: true }).click();
        await page.locator('.island-input').waitFor();
        assert.equal(await edited.locator('.story').count(), 1);
        await page.evaluate(() => place(46));
        await page.waitForFunction(() => rowAt(2).hasAttribute('data-parked-history'));
        await page.evaluate(() => { qa.chatFind.open(); qa.chatFind.query = '第 3 楼的正文'; });
        await page.waitForFunction(() => qa.chatFind.hits.length === 1);
        await page.evaluate(() => qa.chatFind.locate(0));
        await page.waitForFunction(() => rowAt(2).matches('.cf-highlight:not([data-parked-history])') && rowAt(2).querySelector('.story'));
        await page.evaluate(() => qa.selectCharacter(1));
        await page.waitForFunction(() => qa.currentCharacter.uuid === 'other' && !qa.chatContainer.querySelector('[data-parked-history],.story'));
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({ skin, parked: away.parked, mountedSheets: away.sheets,
            heightDelta: away.height - before.height, anchorDelta: away.offset - before.offset, totalHeightDelta: away.scrollHeight - before.scrollHeight }));
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await exercise(browser, 'journal');
        await exercise(browser, 'classic');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
