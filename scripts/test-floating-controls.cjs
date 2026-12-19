const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const isPrivate = process.argv[3] === 's';
const base = 'https://sta1n156.github.io/RP-Hub/';
const reviewDownloads = fs.readFileSync(path.join(__dirname, '../native/com/rphub/app/ReviewDownloads.java'), 'utf8');
assert.match(reviewDownloads, /private static volatile boolean capture = false;/, 'review capture starts disabled');
assert.match(reviewDownloads, /encoded\.isEmpty\(\) \|\| !capture/, 'base64 PNG downloads obey the capture switch');
assert.match(reviewDownloads, /if \(!capture && !cardApi\) return false;/, 'the Plaza URL download route remains enabled');

async function runLayout(page, skin) {
    await page.evaluate(skin => RPThemePacks.set(skin), skin);
    await page.waitForFunction(skin => window.qa && document.documentElement.dataset.uiPack === skin, skin);
    await page.evaluate(async () => {
        qa.settings.chatBallEnabled = true;
        qa.settings.chatBallShape = 'clock-pill';
        await Vue.nextTick();
    });
    const clock = page.locator('.cb-clock-text');
    await clock.waitFor();
    assert.match((await clock.innerText()).trim(), /^\d{2}:\d{2}$/);
    for (const shape of ['clock-pill', 'clock-vertical', 'clock-glass']) {
        await page.evaluate(async shape => {
            qa.settings.chatBallShape = shape;
            await Vue.nextTick();
        }, shape);
        await page.waitForFunction(shape => document.querySelector('.cb-root')?.classList.contains('cb-shape-' + shape), shape);
        const text = page.locator('.cb-clock-text');
        await text.waitFor();
        assert.match((await text.innerText()).trim(), /^\d{2}(?::|\n)\d{2}$/);
        assert.ok(await page.locator('.cb-root').evaluate(element => element.getBoundingClientRect().width >= 44));
    }
    await page.locator('.cb-handle').click();
    await page.locator('.cb-menu').waitFor();
    await page.locator('.cb-handle').click();
    await page.evaluate(async () => { qa.navigateWorkspace('settings'); await Vue.nextTick(); });
    const pageClock = page.locator('.cb-clock-float');
    await pageClock.waitFor();
    assert.equal(await page.locator('.cb-root:not(.cb-clock-float)').isVisible(), false, 'the chat tool bubble stays hidden on non-chat pages');
    for (const shape of ['clock-pill', 'clock-vertical', 'clock-glass']) {
        await page.evaluate(async shape => {
            qa.settings.chatBallShape = shape;
            await Vue.nextTick();
        }, shape);
        await page.waitForFunction(shape => document.querySelector('.cb-clock-float')?.classList.contains('cb-shape-' + shape), shape);
        assert.match((await pageClock.locator('.cb-clock-text').innerText()).trim(), /^\d{2}(?::|\n)\d{2}$/);
    }
    const clockBefore = await pageClock.boundingBox();
    assert.ok(clockBefore);
    await page.mouse.move(clockBefore.x + clockBefore.width / 2, clockBefore.y + clockBefore.height / 2);
    await page.mouse.down();
    await page.mouse.move(clockBefore.x + clockBefore.width / 2, clockBefore.y + clockBefore.height / 2 + 28, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(30);
    const clockAfter = await pageClock.boundingBox();
    assert.ok(clockAfter && Math.abs(clockAfter.y - clockBefore.y) > 15, 'the clock can be dragged on non-chat pages');
    await pageClock.locator('[role="timer"]').click();
    assert.equal(await page.evaluate(() => qa.currentView), 'settings', 'tapping the clock does not navigate away');
    await page.evaluate(async () => { qa.navigateWorkspace('chat'); await Vue.nextTick(); });
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await context.addInitScript(installFiles, { skin: 'classic', persistFiles: false });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
        const requestUrl = new URL(route.request().url());
        if (!requestUrl.href.startsWith(base)) return route.abort();
        const relative = decodeURIComponent(requestUrl.pathname.slice('/RP-Hub/'.length) || 'index.html');
        const file = path.resolve(web, relative);
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
            return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file, contentType: ({
            '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css'
        })[path.extname(file)] || 'application/octet-stream' });
    });
    try {
        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async isPrivate => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showAnnouncement = false;
            const card = { uuid: 'floating-clock-fixture', name: '时钟测试卡', first_mes: '测试开场。',
                avatar: RPHubUtils.defaultAvatar, createdAt: 1, description: '', worldInfo: [], regexScripts: [], uiTemplates: [] };
            qa.characters = [card];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            if (isPrivate) {
                window.__reviewProbe = { capture: false, changes: [], saves: [], opens: 0 };
                window.AndroidBridge = {
                    isNativeApp: () => true,
                    setReviewCapture: value => { __reviewProbe.capture = !!value; __reviewProbe.changes.push(!!value); },
                    openReview: () => { __reviewProbe.opens++; },
                    saveFile: (base64, name, mime) => {
                        const capture = __reviewProbe.capture;
                        __reviewProbe.saves.push({ capture, name, mime });
                        if (capture) {
                            const relative = '图片/审核/' + name;
                            RPLocalFiles.writeImage(relative, base64);
                            setTimeout(() => window.rphubReceiveReviewDownload(relative, name), 0);
                        }
                        return 'OK:' + (capture ? 'review' : 'normal');
                    }
                };
            }
        }, isPrivate);

        await runLayout(page, 'classic');
        if (isPrivate) {
            await page.evaluate(async () => { qa.navigateWorkspace('settings'); await Vue.nextTick(); });
            const auditBubble = page.locator('.review-desk-bubble');
            await auditBubble.waitFor();
            await page.locator('.cb-clock-float').waitFor();
            const initialClock = await page.locator('.cb-clock-float').boundingBox();
            const initialAudit = await auditBubble.boundingBox();
            assert.ok(initialClock && initialAudit);
            assert.ok(initialClock.x + initialClock.width <= initialAudit.x || initialAudit.x + initialAudit.width <= initialClock.x,
                'the audit and clock bubbles start on separate sides');
            const before = await auditBubble.boundingBox();
            assert.ok(before);
            await page.mouse.move(before.x + 26, before.y + 26);
            await page.mouse.down();
            await page.mouse.move(before.x + 76, before.y + 84, { steps: 6 });
            await page.mouse.up();
            await page.waitForFunction(() => !!localStorage.getItem('rp-review-desk-bubble-v1'));
            const moved = await auditBubble.boundingBox();
            assert.ok(Math.abs(moved.x - before.x) > 20 || Math.abs(moved.y - before.y) > 20, 'review bubble is draggable');
            const opensBeforeDrag = await page.evaluate(() => __reviewProbe.opens);
            await page.waitForTimeout(20);
            assert.equal(await page.evaluate(() => __reviewProbe.opens), opensBeforeDrag, 'dragging does not open the desk');
            for (const side of ['left', 'right']) {
                await page.evaluate(async side => { qa.settings.chatBallSide = side; await Vue.nextTick(); }, side);
                await page.waitForFunction(side => {
                    const c = document.querySelector('.cb-clock-float')?.getBoundingClientRect();
                    const b = document.querySelector('.review-desk-bubble')?.getBoundingClientRect();
                    const atSide = side === 'left' ? c?.left <= 12 : c?.right >= innerWidth - 12;
                    return c && b && atSide
                        && (c.right <= b.left || b.right <= c.left || c.bottom <= b.top || b.bottom <= c.top);
                }, side, { timeout: 3000 }).catch(async error => {
                    const debug = await page.evaluate(() => {
                        const rect = selector => {
                            const r = document.querySelector(selector)?.getBoundingClientRect();
                            return r && { x: r.x, y: r.y, width: r.width, height: r.height };
                        };
                        return { view: qa.currentView, side: qa.settings.chatBallSide, enabled: qa.settings.chatBallEnabled,
                            shape: qa.chatBall.shape, ballX: qa.chatBall.x, ballY: qa.chatBall.y,
                            clock: rect('.cb-clock-float'), audit: rect('.review-desk-bubble') };
                    });
                    console.error('Clock and review bubble state:', side, JSON.stringify(debug));
                    throw error;
                });
                const clockSideBox = await page.locator('.cb-clock-float').boundingBox();
                const auditSideBox = await auditBubble.boundingBox();
                assert.ok(clockSideBox && auditSideBox);
                assert.ok(clockSideBox.x + clockSideBox.width <= auditSideBox.x
                    || auditSideBox.x + auditSideBox.width <= clockSideBox.x
                    || clockSideBox.y + clockSideBox.height <= auditSideBox.y
                    || auditSideBox.y + auditSideBox.height <= clockSideBox.y,
                'changing clock side keeps the audit bubble clear');
            }

            await page.evaluate(async () => { qa.navigateWorkspace('characters'); await Vue.nextTick(); });
            assert.equal(await page.locator('.review-desk-bubble').count(), 1, 'review entry remains available on card pages');
            assert.equal(await page.locator('[title="打开本地审卡台"]').count(), 0, 'square toolbar has no duplicate top button');
            assert.equal(await page.evaluate(() => __reviewProbe.capture), false, 'leaving Plaza turns off PNG capture');
            await page.evaluate(() => qa.openCharacterExportModal(0));
            const exportModal = page.locator('.choice-modal');
            await exportModal.getByRole('button', { name: /^导出角色卡 下载带头像的 PNG 角色卡文件$/ }).click();
            await page.waitForFunction(() => __reviewProbe.saves.length === 1);
            assert.equal(await page.evaluate(() => __reviewProbe.saves[0].capture), false, 'ordinary PNG export is saved normally');
            assert.equal(await page.evaluate(() => __reviewProbe.saves[0].mime), 'image/png');
            assert.equal(await page.evaluate(() => __reviewProbe.opens), 0, 'ordinary PNG export does not open the audit desk');

            await page.evaluate(() => qa.openCharacterExportModal(0));
            await exportModal.getByRole('button', { name: /^导入审核台 将当前角色卡送入本地审卡台$/ }).click();
            await page.waitForFunction(() => __reviewProbe.opens > 0 && __reviewProbe.saves.length === 2);
            assert.equal(await page.evaluate(() => __reviewProbe.saves[1].capture), true, 'separate review import enables capture for one PNG');
            assert.equal(await page.evaluate(() => __reviewProbe.capture), false, 'review capture is restored immediately after the PNG save call');
            assert.ok(await page.evaluate(() => __reviewProbe.changes.includes(true) && __reviewProbe.changes.at(-1) === false),
                'review capture opens for the save call and closes after it');
            await page.waitForFunction(() => __reviewProbe.capture === false, null, { timeout: 5000 });
            await page.evaluate(async () => { qa.navigateWorkspace('square'); await Vue.nextTick(); });
            assert.equal(await page.locator('.review-desk-bubble').count(), 1);
            assert.equal(await page.locator('[title="打开本地审卡台"]').count(), 0, 'Plaza has the shared floating entry only');
            assert.equal(await page.evaluate(() => __reviewProbe.capture), true, 'Plaza downloads still use the review capture');
            await page.evaluate(async () => { qa.navigateWorkspace('settings'); await Vue.nextTick(); });
            assert.equal(await page.evaluate(() => __reviewProbe.capture), false);
            await page.evaluate(async () => { qa.navigateWorkspace('chat'); await Vue.nextTick(); });
            assert.equal(await page.locator('.review-desk-bubble').count(), 0, 'review bubble stays off the main chat screen');
            assert.equal(await page.locator('.cb-root').count(), 1, 'the chat bubble stays on the chat screen');
        } else {
            assert.equal(await page.locator('.review-desk-bubble').count(), 0, 'formal edition has no audit entry');
            await page.evaluate(async () => { qa.navigateWorkspace('chat'); await Vue.nextTick(); });
            assert.equal(await page.locator('.cb-root').count(), 1);
        }

        await runLayout(page, 'chenyue');
        if (isPrivate) {
            assert.equal(await page.locator('.review-desk-bubble').count(), 0, 'review entry remains hidden on chat in the alternate layout');
            await page.evaluate(async () => { qa.navigateWorkspace('settings'); await Vue.nextTick(); });
            assert.equal(await page.locator('.review-desk-bubble').count(), 1, 'review entry remains available in the alternate layout');
        }
        assert.deepEqual(errors, []);
        console.log('PASS ' + (isPrivate ? 'S edition audit launcher, import route, plaza capture and clock styles' : 'formal edition clock styles'));
    } finally {
        await context.close();
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
