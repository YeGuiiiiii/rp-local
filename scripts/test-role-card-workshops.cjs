const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '..');
const web = path.resolve(process.argv[2] || path.join(root, 'web'));
const outputs = process.env.RPHUB_TEST_OUTPUT_DIR || path.join(root, 'verification', 'role-card-workshops');
const appOrigin = 'https://sta1n156.github.io';
const publicModel = '[公益]Gemini';
const paidModel = 'gemini-paid-fixture';
const mockHosts = ['cdn.sta1n.cn', 'api.sta1n.site', 'sta1n.ai', 'models.example.test'];
const cors = {
    'access-control-allow-origin': appOrigin,
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-allow-methods': 'GET,POST,OPTIONS'
};
const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png' };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

async function prepareApp(page, skin) {
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(theme => {
        window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        __qa.showUserSetupModal = false;
        __qa.autoBackupConfig.enabled = false;
        if (__qa.showConfirmModal && __qa.confirmMessage.includes('今天还没有确认成功的本地备份')) __qa.showConfirmModal = false;
        __qa.user.name = '工坊测试';
        RPThemePacks.set(theme);
    }, skin);
}

async function openApp(browser, width, skin, calls, errors) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    await context.addInitScript(() => {
        localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER));
        window.__receivedWorkshopSettings = 0;
        window.__libraryReplies = [];
        window.addEventListener('message', event => {
            if (event.data?.type === 'SYNC_SETTINGS') window.__receivedWorkshopSettings++;
            if (event.data?.type === 'RPHUB_ZILIN_LIBRARY_RESULT') {
                window.__libraryReplies.push({ keys: Object.keys(event.data), first: event.data.cards?.[0],
                    cardKeys: event.data.cardJson ? Object.keys(JSON.parse(event.data.cardJson).data) : null });
            }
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
    await prepareApp(page, skin);
    await page.evaluate(() => __qa.characters = []);
    return { context, page };
}

async function checkPolicy(frame, calls) {
    await frame.waitForFunction(() => typeof getSettingsApiProfile === 'function' && typeof fetchModels === 'function' && S.opt.apiProfiles?.length);
    const outcome = await frame.evaluate(async ({ publicModel, paidModel }) => {
        const prof = getSettingsApiProfile();
        const sta1n = 'https://cdn.sta1n.cn/v1';
        Object.assign(prof, { url: sta1n, key: 'fixture-only', models: [publicModel, paidModel] });
        renderSettingsAPI();
        const cached = document.querySelector('#api-model-list')?.textContent || '';
        const added = addModelToLibrary(publicModel, prof.id, true);
        const before = getCurrentModel();
        const selected = setCurrentModel(publicModel, prof.id);
        const selectionPreserved = getCurrentModel() === before;
        await fetchModels();
        const post = model => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model }) });
        const blocked = await fetch(sta1n + '/chat/completions', post(publicModel));
        const aliases = ['https://sta1n.ai', 'https://api.sta1n.site'];
        const aliasStatuses = await Promise.all(aliases.map(async origin => {
            const response = await fetch(new Request(origin + '/v1/embeddings', post(publicModel)));
            return response.status;
        }));
        const paid = await fetch(sta1n + '/chat/completions', post(paidModel));
        const otherProvider = await fetch('https://models.example.test/v1/chat/completions', post(publicModel));
        return { cached, added, selected, selectionPreserved, models: prof.models, blocked: blocked.status, aliasStatuses,
            message: (await blocked.json()).error.message, paid: paid.status, otherProvider: otherProvider.status,
            inheritedSettings: window.__receivedWorkshopSettings };
    }, { publicModel, paidModel });
    assert.ok(!outcome.cached.includes(publicModel) && outcome.cached.includes(paidModel));
    assert.equal(outcome.added, false);
    assert.equal(outcome.selected, false);
    assert.equal(outcome.selectionPreserved, true);
    assert.deepEqual(outcome.models, [paidModel]);
    assert.equal(outcome.blocked, 403);
    assert.deepEqual(outcome.aliasStatuses, [403, 403]);
    assert.match(outcome.message, /公益模型.*仅限 RP-Hub/);
    assert.equal(outcome.paid, 200);
    assert.equal(outcome.otherProvider, 200);
    assert.equal(outcome.inheritedSettings, 0);
    assert.deepEqual(calls, [
        { host: 'cdn.sta1n.cn', path: '/v1/chat/completions', model: paidModel },
        { host: 'models.example.test', path: '/v1/chat/completions', model: publicModel }
    ], 'A blocked request must never reach the network');
}

async function checkLibraryImport(page, frame, classic, back) {
    const drawer = frame.locator(classic ? '#sidebar-d' : '#sidebar-m');
    const entry = button(drawer, '从角色卡列表导入');
    const picker = frame.getByRole('dialog', { name: '从角色卡列表导入' });
    const status = picker.locator('#rp-library-status');
    const preview = frame.locator('#modal-imp-pv.open');
    const readName = '目标测试卡 · 测试窄屏时保留完整的角色卡名称和版本说明 · 世界的重启';
    const cover = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><desc>'
        + 'cover '.repeat(120) + '</desc><rect width="36" height="36" fill="purple"/></svg>').toString('base64');
    await frame.waitForFunction(() => S.loaded);
    await frame.evaluate(() => {
        const draft = emptyChar();
        draft.name = '工坊原稿';
        draft.description = '原稿内容必须保留';
        S.chars = [normChar(draft)];
        S.ci = 0;
        render();
    });
    if (!classic) await frame.locator('#menu-btn').click();
    await entry.click();
    await status.getByText('角色卡列表还没有卡片', { exact: true }).waitFor();
    assert.equal(await back(), true);
    await picker.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => __qa.currentView), 'zilin');

    await page.evaluate(async ({ name, avatar }) => {
        const rows = Array.from({ length: 46 }, (_, i) => ({ uuid: 'zilin-card-' + i,
            name: '目录样本 ' + i, createdAt: 100 + i }));
        rows.unshift({ uuid: 'zilin-favourite', name: '收藏样本', favoriteAt: 50 });
        rows.unshift({ uuid: 'zilin-target', name, description: '紫色封面识别词<!doctype html><html>测试简介</html>', personality: '本地设定', first_mes: '本地开场',
            creator_notes: '本地作者注释', createdAt: 1, avatar, worldInfo: [{ id: 'local-world', keys: ['世界'], content: '本地世界书' }],
            regexScripts: [{ id: 'local-regex', scriptName: '本地正则', name: '本地正则', findRegex: '原词', replaceString: '替换词' }],
            uiTemplates: [{ id: 'local-template', name: '本地模板', htmlTemplate: '<p>本地状态</p>', enabled: true }],
            apiKey: 'qa-not-portable-api-key', chatHistory: [{ content: 'qa-not-portable-chat' }] });
        await RPHubStorage.saveCharacterLibrary(rows);
        __qa.characters = await RPHubStorage.readCharacterDirectory();
        __qa.characterSearchQuery = 'APP 角色列表之前的搜索';
    }, { name: readName, avatar: cover });
    await entry.click();
    const rows = picker.locator('.rp-library-row');
    await rows.first().waitFor();
    assert.equal(await rows.count(), 40);
    assert.equal(await rows.first().innerText(), '收藏样本');
    const metadata = await frame.evaluate(() => window.__libraryReplies.at(-1));
    assert.deepEqual(Object.keys(metadata.first).sort(), ['name', 'summary', 'uuid']);
    assert.equal(metadata.cardKeys, null);
    await button(picker, '显示更多').click();
    assert.equal(await rows.count(), 48);
    assert.equal(await rows.filter({ hasText: readName }).innerText(), readName);
    assert.equal(await rows.filter({ hasText: /紫色封面识别词|<!doctype/ }).count(), 0);
    assert.equal(await rows.filter({ hasText: readName }).evaluate(row => row.scrollWidth === row.clientWidth), true);
    const search = picker.getByRole('searchbox', { name: '搜索角色卡' });
    await search.fill('不存在的搜索词');
    await status.getByText('没有符合搜索条件的角色卡', { exact: true }).waitFor();
    await search.fill('紫色封面识别词');
    await rows.filter({ hasText: readName }).click();
    await preview.getByText(readName, { exact: true }).waitFor();
    assert.equal(await button(preview, '覆盖当前').count(), 0);
    assert.deepEqual(await frame.evaluate(() => S.chars.map(char => char.name)), ['工坊原稿']);
    const selected = await frame.evaluate(() => window.__libraryReplies.at(-1));
    assert.ok(selected.cardKeys.includes('character_book'));
    assert.ok(!selected.cardKeys.includes('apiKey') && !selected.cardKeys.includes('chatHistory'));
    assert.equal(await back(), true);
    await picker.waitFor();
    assert.equal(await search.inputValue(), '紫色封面识别词');
    await rows.filter({ hasText: readName }).click();
    await button(preview, '导入为新角色').click();
    await frame.waitForFunction(name => CC()?.name === name, readName);
    const imported = await frame.evaluate(() => ({ names: S.chars.map(char => char.name), draft: S.chars[0]?.description,
        name: CC().name, first: CC().first_mes, avatar: CC().avatar, world: CC().worldInfo[0]?.content,
        regex: CC().regexScripts[0]?.replaceString, template: CC().uiTemplates[0]?.htmlTemplate, id: CC().id }));
    assert.deepEqual(imported, { id: imported.id, names: ['工坊原稿', readName], draft: '原稿内容必须保留',
        name: readName, first: '本地开场', avatar: cover, world: '本地世界书', regex: '替换词', template: '<p>本地状态</p>' });
    await frame.waitForFunction(async ({ id, name }) => (await CharDB.get(id))?.name === name
        && (await CharDB.getIndex()).ids.includes(id), { id: imported.id, name: readName });
    assert.equal(await page.evaluate(() => __qa.characters.find(char => char.uuid === 'zilin-target')?.name), readName);

    await frame.locator('#f-import').setInputFiles({ name: 'fixture.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ data: { name: '旧文件入口测试' } })) });
    await preview.getByText('旧文件入口测试', { exact: true }).waitFor();
    await button(preview, '覆盖当前').waitFor();
    await button(preview, '取消').click();
    await preview.waitFor({ state: 'hidden' });
}

async function checkLargeWorldbook(page, frame, back) {
    const total = 4_000;
    const tailIndex = total - 1;
    const tailTitle = '世界书末尾 4000';
    const tailExtension = { fixture: { keep: true, value: '保留末条扩展' } };
    const updatedContent = '编辑后的末尾内容';
    const entries = Array.from({ length: total }, (_, i) => ({
        comment: i === tailIndex ? tailTitle : '世界书条目 ' + (i + 1),
        keys: ['条目-' + (i + 1)],
        content: '这是一段大型世界书滚动测试内容。'.repeat(40) + (i + 1),
        groupId: i < 1000 ? 'large-world-group' : '',
        ...(i === tailIndex ? { extensions: tailExtension } : {})
    }));
    await frame.locator('[data-tab="world"]').click();
    await frame.evaluate(() => {
        CC().worldInfoGroups = [{ id: 'large-world-group', name: '大型分组', order: 1 }];
    });
    await frame.locator('#f-wi-import').setInputFiles({ name: 'large-worldbook.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ entries })) });
    const preview = frame.locator('#modal-imp-pv.open');
    await preview.getByText('4000条', { exact: true }).first().waitFor();
    await button(preview, '覆盖').click();
    await frame.waitForFunction(count => WI().length === count, total);

    const list = frame.locator('#wi-list');
    const rows = list.locator('.entry-row');
    const tail = () => list.locator('.entry-row[data-idx="' + tailIndex + '"]');
    const assertBounded = async () => {
        const mounted = await rows.count();
        assert.ok(mounted > 0 && mounted <= 75, 'Unexpected mounted worldbook rows: ' + mounted);
        return mounted;
    };
    const initialRows = await assertBounded();
    const group = list.locator('[data-action="toggle-wi-group"]');
    await group.click();
    assert.equal(await list.locator('.entry-row[data-idx="0"]').count(), 0);
    assert.ok(await list.locator('.entry-row[data-idx="1000"]').count());
    await group.click();
    assert.ok(await list.locator('.entry-row[data-idx="0"]').count());

    await list.hover();
    await page.mouse.wheel(0, 1800);
    await frame.waitForFunction(() => document.getElementById('wi-list').scrollTop > 0);
    let maxMounted = initialRows;
    for (const fraction of [0.15, 0.55, 0.9, 1]) {
        const visible = await list.evaluate(async (el, part) => {
            el.scrollTop = part * (el.scrollHeight - el.clientHeight);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const bounds = el.getBoundingClientRect();
            return [...el.querySelectorAll('.entry-row')].filter(row => {
                const rect = row.getBoundingClientRect();
                return rect.bottom > bounds.top && rect.top < bounds.bottom;
            }).map(row => Number(row.dataset.idx));
        }, fraction);
        assert.ok(visible.length && Math.abs(visible.at(-1) - total * fraction) < 20,
            'Scroll should show the entries near the requested position');
        maxMounted = Math.max(await assertBounded(), maxMounted);
    }
    await tail().getByText(tailTitle, { exact: true }).waitFor();
    await tail().click();
    const editor = frame.locator('#modal-wi.open');
    await editor.locator('#wi-e-content').fill(updatedContent);
    await editor.locator('[data-action="close-wi"]').first().click();
    const id = await frame.evaluate(async ({ tailIndex, updatedContent }) => {
        const id = CC().id;
        const deadline = performance.now() + 12000;
        while (performance.now() < deadline) {
            const card = await CharDB.get(id);
            if (card?.worldInfo?.[tailIndex]?.content === updatedContent) return id;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw new Error('The edited worldbook entry did not reach IndexedDB');
    }, { tailIndex, updatedContent });

    const search = frame.locator('#wi-search');
    await search.fill('"世界书条目 1234"');
    await frame.waitForFunction(() => document.getElementById('wi-search-count').textContent === '1/4000');
    assert.equal(await rows.count(), 1);
    assert.equal(await rows.first().getAttribute('data-idx'), '1233');
    await search.fill('');
    await frame.waitForFunction(() => document.getElementById('wi-search-count').textContent === '');
    await frame.evaluate(() => { S.opt.listViewMode = 'page'; renderWI(); });
    assert.equal(await rows.count(), 10);
    await list.locator('[data-action="wi-page-next"]').click();
    assert.equal(await rows.first().getAttribute('data-idx'), '10');
    await frame.evaluate(() => { S.opt.listViewMode = 'scroll'; renderWI(); });
    assert.equal(await back(), true);
    await page.reload();
    await prepareApp(page, 'vampire');
    await button(page, '在线入口').click();
    await button(page.getByRole('dialog', { name: '在线入口' }), '角色卡工坊').click();
    await button(page, '紫临工坊').click();
    await page.waitForFunction(() => __qa.currentView === 'zilin' && !__qa.isZilinLoading);
    const reopened = page.frames().find(candidate => candidate.url().includes('/cyn-workbench/index.html'));
    assert.ok(reopened && reopened !== frame);
    await reopened.waitForFunction(() => S.loaded && S.tab === 'world');
    assert.equal(await reopened.evaluate(() => CC().id), id);
    assert.deepEqual(await reopened.evaluate(i => ({ count: WI().length, title: WI()[i].comment,
        content: WI()[i].content, extensions: WI()[i].extensions }), tailIndex),
    { count: total, title: tailTitle, content: updatedContent, extensions: tailExtension });
    const restored = reopened.locator('#wi-list');
    await restored.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await restored.locator('.entry-row[data-idx="' + tailIndex + '"]').getByText(tailTitle, { exact: true }).waitFor();
    const reopenedRows = await restored.locator('.entry-row').count();
    assert.ok(reopenedRows > 0 && reopenedRows <= 75);
    console.log(JSON.stringify({ worldbookEntries: total, initialRows, maxMounted, reopenedRows }));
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
            await checkLibraryImport(page, frame, classic, back);
            if (!classic) {
                await checkPolicy(frame, calls);
                await checkLargeWorldbook(page, frame, back);
            }
            assert.equal(await back(), true);
            assert.equal(await page.evaluate(() => __qa.currentView), 'characters');
            await context.close();
        }
        assert.deepEqual(errors, []);
        console.log('PASS workshop chooser, local library selection and copy, original file import and settings, Zilin request policy and back navigation');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
