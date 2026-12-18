const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '..');
const web = path.join(root, 'web');
const outputs = process.env.RPHUB_TEST_OUTPUT_DIR || path.join(root, 'verification', 'role-card-workshops');
const appOrigin = 'https://sta1n156.github.io';
const publicModel = '[公益]Gemini';
const paidModel = 'gemini-paid-fixture';
const mockHosts = ['api.sta1n.site', 'sta1n.ai', 'models.example.test'];
const cors = {
    'access-control-allow-origin': appOrigin,
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-allow-methods': 'GET,POST,OPTIONS'
};
const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png' };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function openApp(browser, width, skin, calls, errors) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => {
        localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER));
        window.__receivedWorkshopSettings = 0;
        window.addEventListener('message', event => {
            if (event.data?.type === 'SYNC_SETTINGS') window.__receivedWorkshopSettings++;
        });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (mockHosts.includes(url.hostname)) {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
            if (url.pathname.endsWith('/models')) {
                return route.fulfill({ headers: cors, json: { data: [{ id: publicModel }, { id: paidModel }] } });
            }
            if (request.method() === 'POST') {
                calls.push({ host: url.hostname, path: url.pathname, model: request.postDataJSON().model });
                return route.fulfill({ headers: cors, json: { choices: [{ message: { content: '测试输出' } }] } });
            }
            return route.fulfill({ headers: cors, status: 404 });
        }
        if (url.origin !== appOrigin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
        const relative = url.pathname.slice('/RP-Hub/'.length) || 'index.html';
        const file = path.resolve(web, relative);
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
        return route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] });
    });
    await page.goto(appOrigin + '/RP-Hub/');
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(skin => {
        window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        __qa.showUserSetupModal = false;
        __qa.characters = [];
        __qa.user.name = '工坊测试';
        RPThemePacks.set(skin);
    }, skin);
    return { context, page };
}

async function checkPolicy(frame, calls) {
    await frame.waitForFunction(() => typeof getSettingsApiProfile === 'function' && typeof fetchModels === 'function' && S.opt.apiProfiles?.length);
    const outcome = await frame.evaluate(async ({ publicModel, paidModel }) => {
        const prof = getSettingsApiProfile();
        Object.assign(prof, { url: 'https://api.sta1n.site/v1', key: 'fixture-only', models: [publicModel, paidModel] });
        renderSettingsAPI();
        const cached = document.querySelector('#api-model-list')?.textContent || '';
        const added = addModelToLibrary(publicModel, prof.id, true);
        const before = getCurrentModel();
        const selected = setCurrentModel(publicModel, prof.id);
        const selectionPreserved = getCurrentModel() === before;
        await fetchModels();
        const post = model => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model }) });
        const blocked = await fetch('https://api.sta1n.site/v1/chat/completions', post(publicModel));
        const aliasBlocked = await fetch(new Request('https://sta1n.ai/v1/embeddings', post(publicModel)));
        const paid = await fetch('https://api.sta1n.site/v1/chat/completions', post(paidModel));
        const otherProvider = await fetch('https://models.example.test/v1/chat/completions', post(publicModel));
        return { cached, added, selected, selectionPreserved, models: prof.models, blocked: blocked.status, aliasBlocked: aliasBlocked.status,
            message: (await blocked.json()).error.message, paid: paid.status, otherProvider: otherProvider.status,
            inheritedSettings: window.__receivedWorkshopSettings };
    }, { publicModel, paidModel });
    assert.ok(!outcome.cached.includes(publicModel) && outcome.cached.includes(paidModel));
    assert.equal(outcome.added, false);
    assert.equal(outcome.selected, false);
    assert.equal(outcome.selectionPreserved, true);
    assert.deepEqual(outcome.models, [paidModel]);
    assert.equal(outcome.blocked, 403);
    assert.equal(outcome.aliasBlocked, 403);
    assert.match(outcome.message, /公益模型.*仅限 RP-Hub/);
    assert.equal(outcome.paid, 200);
    assert.equal(outcome.otherProvider, 200);
    assert.equal(outcome.inheritedSettings, 0);
    assert.deepEqual(calls, [
        { host: 'api.sta1n.site', path: '/v1/chat/completions', model: paidModel },
        { host: 'models.example.test', path: '/v1/chat/completions', model: publicModel }
    ], 'A blocked request must never reach the network');
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const errors = [];
    fs.mkdirSync(outputs, { recursive: true });
    try {
        for (const [width, skin] of [[360, 'vampire'], [1280, 'classic']]) {
            const calls = [];
            const { context, page } = await openApp(browser, width, skin, calls, errors);
            const classic = skin === 'classic';
            const picker = page.getByRole('dialog', { name: '角色卡工坊', exact: true });
            const workshops = page.locator('iframe[src*="character/index.html"], iframe[src*="cyn-workbench/index.html"]');
            const back = () => page.evaluate(() => window.rphubHandleBack());
            if (classic) {
                await button(page, '打开导航').click();
                await button(page.getByRole('dialog', { name: '应用导航' }), '角色卡工坊').click();
            } else {
                await button(page, '在线入口').click();
                const online = page.getByRole('dialog', { name: '在线入口' });
                assert.equal(await button(online, '生图台').count(), 1);
                await button(online, '角色卡工坊').click();
            }
            await picker.waitFor();
            assert.equal(await workshops.count(), 0);
            assert.equal(await page.evaluate(() => __qa.currentView), 'characters');
            const original = button(picker, '原版工坊');
            const zilin = button(picker, '紫临工坊');
            const left = await original.boundingBox();
            const right = await zilin.boundingBox();
            assert.ok(left.x + left.width <= right.x && Math.abs(left.y - right.y) < 2, 'Original workshop belongs on the left');
            assert.ok(left.x >= 0 && right.x + right.width <= width, 'The picker fits the viewport');
            await page.screenshot({ path: path.join(outputs, classic ? '桌面-角色卡工坊.png' : '手机-角色卡工坊.png') });
            await page.keyboard.press('Escape');
            await picker.waitFor({ state: 'hidden' });
            await button(page, '打开角色卡工坊').click();
            await picker.waitFor();
            assert.equal(await back(), true);
            await picker.waitFor({ state: 'hidden' });

            await button(page, '打开角色卡工坊').click();
            await original.click();
            const upstream = page.frameLocator('#rphub-original-workshop iframe');
            await upstream.locator('body').waitFor();
            assert.equal(await page.evaluate(() => __qa.currentView), 'generator');
            await page.waitForFunction(() => !__qa.isGeneratorLoading);
            assert.ok(await upstream.locator('body').evaluate(() => window.__receivedWorkshopSettings > 0));
            assert.equal(await upstream.locator('body').evaluate(() => typeof window.CYNModelPolicy), 'undefined');
            assert.equal(await back(), true);
            assert.equal(await back(), true);
            assert.equal(await page.evaluate(() => __qa.currentView), 'characters');

            const add = page.locator('.settings-create-button[title="添加角色卡"]:visible').first();
            await add.click();
            await page.getByRole('button', { name: /^生成角色卡/ }).click();
            await zilin.click();
            await page.waitForFunction(() => __qa.currentView === 'zilin' && !__qa.isZilinLoading);
            const frame = page.frames().find(frame => frame.url().includes('/cyn-workbench/index.html'));
            assert.ok(frame);
            if (!classic) await checkPolicy(frame, calls);
            assert.equal(await back(), true);
            assert.equal(await page.evaluate(() => __qa.currentView), 'characters');
            await context.close();
        }
        assert.deepEqual(errors, []);
        console.log('PASS workshop chooser, left and right layout, original settings handoff, Zilin request policy and return navigation');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
