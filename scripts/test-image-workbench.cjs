const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installBridge = require('./mock-files.cjs');

const root = path.resolve(__dirname, '..');
const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(root, 'web'));
const png = fs.readFileSync(path.join(root, 'dist/app-icon.png'));
const appUrl = 'https://sta1n156.github.io/RP-Hub/';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
const contentTypes = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const randomSeedFixture = 182507123;

async function run(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await context.addInitScript(installBridge, { skin });
    await context.addInitScript(seed => {
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = values => {
            if (values instanceof Uint32Array && values.length === 1) {
                values[0] = seed;
                return values;
            }
            return random(values);
        };
    }, randomSeedFixture);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [], requests = [];
    let output = 'base64';
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        const { hostname, pathname } = url;
        const method = request.method();
        if (hostname.endsWith('.test')) {
            if (method === 'OPTIONS') return route.fulfill({ headers: cors });
            requests.push({ url: url.href, auth: request.headers().authorization, method,
                body: method === 'POST' ? request.postDataJSON() : undefined });
            const json = data => route.fulfill({ headers: cors, json: data });
            if (pathname === '/v1/models') return json({ data: [{ id: 'openai-image-fixture' }] });
            if (hostname === 'openai.test' && pathname === '/v1/images/generations') {
                if (output === 'error') return route.fulfill({ headers: cors, status: 400,
                    json: { error: { message: 'fixture-openai tried https://other.test/error?token=OTHER_SECRET' } } });
                return json({ data: [output === 'url' ? { url: 'https://cdn.test/result.png' }
                    : { b64_json: png.toString('base64') }] });
            }
            if (hostname === 'novel.test' && pathname === '/proxy/ai/generate-image')
                return route.fulfill({ headers: cors, contentType: 'image/png', body: png });
            if (hostname === 'jobs.test' && pathname === '/api/jobs')
                return json({ id: 'job', status: 'queued', queuePosition: 2 });
            if (hostname === 'jobs.test' && pathname === '/api/jobs/job')
                return json({ status: 'done', imageUrl: '/result.png' });
            if (pathname === '/result.png') {
                if (hostname === 'cdn.test' && request.resourceType() === 'fetch') return route.abort('failed');
                return route.fulfill({ headers: cors, contentType: 'image/png', body: png });
            }
            return route.fulfill({ status: 404, headers: cors, json: { error: 'Unexpected image API path' } });
        }
        if (url.hostname === 'nai.sta1n.cn') return route.fulfill({ headers: cors, json: { data: { value: 0 } } });
        if (!url.href.startsWith(appUrl)) return route.abort();
        if (pathname.startsWith('/RP-Hub/_files/')) {
            const file = decodeURIComponent(pathname.slice('/RP-Hub/_files/'.length));
            const binary = await page.evaluate(name => __qaNativeFiles[name]?.binary, file);
            return route.fulfill(binary ? { body: Buffer.from(binary, 'base64'), contentType: contentTypes[path.extname(file)] }
                : { status: 404 });
        }
        const file = path.resolve(web, pathname.slice('/RP-Hub/'.length) || 'index.html');
        return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
            ? route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] || 'application/octet-stream' })
            : route.fulfill({ status: 404 });
    });
    const workbench = page.locator('#rpwb');
    const settings = async () => page.evaluate(() => __qa.openSettingsSection('image'));
    const openWorkbench = async () => {
        await page.evaluate(() => __qa.navigateWorkspace('image-workbench'));
        await workbench.waitFor();
    };
    const tab = name => workbench.getByRole('tab', { name, exact: true }).click();
    const selector = () => page.getByLabel('生图接口', { exact: true });
    const prompt = workbench.getByRole('textbox', { name: '正面提示词' });
    const generate = () => workbench.getByRole('button', { name: '生成图片', exact: true }).click();
    const status = workbench.locator('[data-rpwb-status-text]');
    const waitImage = () => page.waitForFunction(() => {
        const image = document.querySelector('#rpwb .rpwb-shot');
        return image?.naturalWidth > 0 && !document.querySelector('[data-rpwb-cancel]');
    });
    const selected = () => page.evaluate(() => __qa.imageApi.selectedId);
    const posts = () => requests.filter(item => item.method === 'POST');
    const addProvider = async ({ name, url, key, model, format }) => {
        await selector().selectOption('__add_image_provider__');
        await page.getByLabel('接口名称', { exact: true }).fill(name);
        await page.getByLabel('生图 API 地址', { exact: true }).fill(url);
        await page.getByLabel('接口格式', { exact: true }).selectOption(format);
        await page.locator('.secret-input input:visible').fill(key);
        if (model) await page.getByLabel('生图模型', { exact: true }).fill(model);
        return selected();
    };
    async function ready() {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __qa.showUserSetupModal = false;
            __qa.showAnnouncement = false;
        });
    }
    async function autoGenerate(text) {
        await page.evaluate(async text => {
            if (!__qa.characters.length) {
                __qa.characters = [{ uuid: 'workbench-fixture', name: '对照卡', first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }];
                await __qa.selectCharacter(0);
            }
            __qa.settings.freezeGeneratedImagesExplicit = true;
            __qa.settings.freezeGeneratedImages = false;
            __qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
            __qa.chatHistory = [{ id: text, role: 'assistant', content: 'image###' + text + '###', shouldAnimate: false }];
            __qa.navigateWorkspace('chat');
        }, text);
        const card = page.locator('.generated-image-card').last();
        await card.waitFor();
        await page.waitForFunction(() => ['done', 'failed', 'history'].includes(document.querySelector('.generated-image-card')?.dataset.imageJobState));
        assert.equal(await card.getAttribute('data-image-job-state'), 'done', await card.innerText());
    }

    try {
        await page.goto(appUrl); await ready(); await settings();
        const openai = await addProvider({ name: 'OpenAI 站', url: 'https://openai.test/v1', key: 'fixture-openai', model: 'openai-image-fixture', format: 'openai' });
        await page.getByRole('textbox', { name: '输出尺寸', exact: true }).fill('768 × 1152');
        await autoGenerate('chat openai');
        assert.equal(posts().at(-1).url, 'https://openai.test/v1/images/generations');
        await openWorkbench();
        await tab('连接');
        assert.equal(await selector().inputValue(), openai);
        assert.equal(await page.getByLabel('生图模型', { exact: true }).inputValue(), 'openai-image-fixture');
        await page.evaluate(() => {
            window.__nativeImage = [];
            window.RPHubAndroidApi = { supported: () => true, request(url, {apiKey, body, signal, operation}) {
                if (body) __nativeImage.push({ url, operation });
                return fetch(url, { method: body ? 'POST' : 'GET', body, signal,
                    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + apiKey } });
            } };
        });
        await page.getByRole('switch', { name: '生图安卓原生连接' }).check();
        await tab('生图');
        await workbench.locator('#rpwb-style').selectOption('custom');
        await workbench.getByRole('button', { name: /自定义画师串管理/ }).click();
        for (let count = 0; count < 10; count++) await workbench.getByRole('button', { name: /添加新画师串/ }).click();
        await workbench.getByRole('textbox', { name: '画师串名称', exact: true }).last().fill('生图台串');
        await workbench.getByRole('textbox', { name: '正面画师串', exact: true }).last().fill('charcoal ink');
        await workbench.getByRole('textbox', { name: '画师串负面词', exact: true }).last().fill('low contrast');
        await workbench.getByRole('button', { name: '生图台串', exact: true }).click();
        await prompt.fill('workbench openai'); await generate(); await waitImage();
        assert.deepEqual(posts().at(-1).body, { model: 'openai-image-fixture', n: 1, size: '768x1152', prompt: 'workbench openai, charcoal ink' });
        assert.equal(posts().at(-1).auth, 'Bearer fixture-openai');
        assert.deepEqual(await page.evaluate(() => __nativeImage), [{ url: 'https://openai.test/v1/images/generations', operation: 'image-generation' }]);
        const downloadPromise = page.waitForEvent('download');
        await workbench.getByRole('button', { name: '导出原图到设备' }).click();
        assert.match((await downloadPromise).suggestedFilename(), /\.png$/);
        await workbench.getByRole('button', { name: /插入聊天/ }).click();
        await page.waitForFunction(() => __qa.pendingChatImages.length === 1);
        output = 'url';
        await prompt.fill('workbench cross origin'); await generate(); await waitImage();
        assert.match(await status.innerText(), /1 张链接仅支持预览，无法导出原文件/);
        assert.equal(await workbench.getByRole('button', { name: '导出原图到设备' }).isDisabled(), true);
        assert.equal(requests.filter(item => item.url === 'https://cdn.test/result.png').some(item => item.auth), false);
        output = 'error';
        await prompt.fill('workbench rejected request'); await generate();
        await status.filter({ hasText: '地址已隐藏' }).waitFor();
        assert.doesNotMatch(await status.innerText(), /fixture-openai|OTHER_SECRET|other.test/);
        output = 'base64';

        await page.setViewportSize({ width: 360, height: 640 });
        const batchBefore = posts().length;
        await workbench.locator('[data-rpwb-count="12"]').click();
        assert.equal(await workbench.locator('[data-rpwb-count="12"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await workbench.locator('.rpwb-counts-row').evaluate(row => row.scrollWidth <= row.clientWidth + 1), true);
        await prompt.fill('workbench twelve images');
        await generate();
        await status.filter({ hasText: '生成完成，共 12 张。' }).waitFor();
        assert.equal(await workbench.locator('.rpwb-shot').count(), 12);
        const batch = posts().slice(batchBefore);
        assert.equal(batch.length, 12);
        assert.ok(batch.every(item => item.body.n === 1 && item.body.prompt.startsWith('workbench twelve images')));
        await workbench.locator('[data-rpwb-count="1"]').click();
        await page.setViewportSize({ width: 390, height: 844 });

        await tab('连接');
        const novel = await addProvider({ name: 'Novel 站', url: 'https://novel.test/proxy/ai/generate-image', key: 'fixture-novel', format: 'novelai' });
        await workbench.getByRole('switch', { name: '仅发送自定义负面词' }).locator('xpath=ancestor::label').click();
        await settings();
        assert.equal(await selector().inputValue(), novel);
        assert.equal(await page.getByRole('switch', { name: '仅发送自定义负面词' }).isChecked(), true);
        const advanced = page.locator('summary:visible').filter({ hasText: '高级生图参数' });
        await advanced.evaluate(summary => { summary.parentElement.open = true; });
        const settingsSeed = page.getByRole('textbox', { name: '种子', exact: true });
        assert.equal(await settingsSeed.inputValue(), '');
        await settingsSeed.fill('0');
        await settingsSeed.blur();
        const editor = page.locator('.custom-artist-editor-container:visible');
        await editor.getByRole('button', { name: /自定义画师串管理/ }).click();
        assert.equal(await editor.getByRole('textbox', { name: '画师串名称', exact: true }).count(), 11);
        assert.equal(await editor.getByRole('textbox', { name: '正面画师串', exact: true }).last().inputValue(), 'charcoal ink');
        const savedArtist = 'soft charcoal ink\\nsoft shadows';
        const renderedArtist = 'soft charcoal ink\nsoft shadows';
        await editor.getByRole('textbox', { name: '正面画师串', exact: true }).last().fill(savedArtist);
        await editor.getByRole('textbox', { name: '画师串名称', exact: true }).first().fill('备用串');
        await editor.getByRole('textbox', { name: '正面画师串', exact: true }).first().fill('watercolor');
        await editor.getByRole('button', { name: '备用串', exact: true }).click();
        await page.evaluate(() => __qa.navigateWorkspace('chat'));
        const picker = page.getByRole('dialog', { name: '切换画师串' });
        const openArtistPicker = async () => {
            await page.locator('.cb-root:not(.cb-clock-float) .cb-handle').click();
            await page.getByRole('button', { name: '画师串', exact: true }).click();
            await picker.waitFor();
        };
        await openArtistPicker();
        assert.equal(await picker.getByRole('button', { name: '备用串', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await picker.getByRole('region', { name: '自定义画师串' }).getByRole('button').count(), 2);
        await picker.getByRole('button', { name: 'GalGame风', exact: true }).click();
        await picker.waitFor({ state: 'hidden' });
        await openArtistPicker();
        assert.equal(await picker.getByRole('button', { name: 'GalGame风', exact: true }).getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => window.rphubHandleBack()), true);
        await picker.waitFor({ state: 'hidden' });
        assert.equal(await page.evaluate(() => __qa.currentView), 'chat');
        await openArtistPicker();
        await picker.getByRole('button', { name: '生图台串', exact: true }).click();
        await picker.waitFor({ state: 'hidden' });
        await autoGenerate('chat novel');
        assert.equal(posts().at(-1).url, 'https://novel.test/proxy/ai/generate-image');
        assert.equal(posts().at(-1).body.input, renderedArtist + '\nchat novel');
        assert.equal(posts().at(-1).body.parameters.seed, 0);
        await openWorkbench();
        await workbench.locator('#rpwb-size').selectOption('横图');
        await tab('参数');
        const workbenchSeed = workbench.getByRole('textbox', { name: '种子', exact: true });
        assert.equal(await workbenchSeed.inputValue(), '0');
        await workbenchSeed.fill('4294967296');
        await workbenchSeed.blur();
        assert.equal(await workbenchSeed.inputValue(), '0');
        await page.evaluate(async () => {
            for (const [name, value] of Object.entries({ steps: 22, scale: 8, cfg: 0.5, sampler: 'k_euler', noise_schedule: 'native' }))
                await __qa.setImageGenParam(name, value);
        });
        await workbench.getByRole('button', { name: '恢复默认', exact: true }).click();
        assert.equal(await workbench.locator('[data-rpwb-slider="steps"] input').inputValue(), '28');
        assert.equal(await workbench.locator('#rpwb-noise').inputValue(), 'karras');
        assert.equal(await workbenchSeed.inputValue(), '');
        await tab('生图');
        await prompt.fill('workbench novel\\nrainy window'); await generate(); await waitImage();
        const painted = posts().at(-1).body;
        assert.equal(painted.input, renderedArtist + '\nworkbench novel\nrainy window');
        assert.equal(painted.parameters.v4_prompt.caption.base_caption, painted.input);
        assert.equal(painted.parameters.negative_prompt, 'low contrast');
        assert.equal(painted.parameters.uncond_scale, 1);
        assert.equal(painted.parameters.seed, randomSeedFixture);
        assert.deepEqual([painted.parameters.width, painted.parameters.height], [1216, 832]);
        assert.deepEqual([painted.parameters.steps, painted.parameters.scale, painted.parameters.cfg_rescale, painted.parameters.sampler, painted.parameters.noise_schedule],
            [28, 6, 0, 'k_dpmpp_2m_sde', 'karras']);

        await tab('参数');
        await workbenchSeed.fill('4294967295');
        await workbenchSeed.blur();
        await tab('生图');
        await generate(); await waitImage();
        assert.equal(posts().at(-1).body.parameters.seed, 4294967295);
        await settings();
        await advanced.evaluate(summary => { summary.parentElement.open = true; });
        assert.equal(await settingsSeed.inputValue(), '4294967295');
        await autoGenerate('chat novel max seed');
        assert.equal(posts().at(-1).body.parameters.seed, 4294967295);
        await openWorkbench();
        await tab('连接');
        const jobs = await addProvider({ name: '任务站', url: 'https://jobs.test/api/jobs', key: 'fixture-jobs', format: 'jobs' });
        await tab('参数');
        assert.equal(await workbenchSeed.count(), 0);
        await tab('生图');
        await prompt.fill('workbench jobs'); await generate();
        await status.filter({ hasText: '排队中' }).waitFor();
        await workbench.getByRole('button', { name: '取消', exact: true }).click();
        await status.filter({ hasText: '已取消' }).waitFor();
        assert.equal(await workbench.locator('.rpwb-shot').count(), 0);
        await generate(); await waitImage();
        const job = posts().at(-1);
        assert.equal(job.url, 'https://jobs.test/api/jobs');
        assert.equal(job.body.token, 'fixture-jobs');
        assert.equal(job.body.tag, 'workbench jobs');
        assert.equal(job.body.artist, savedArtist);
        assert.equal(Object.hasOwn(job.body, 'seed'), false);
        assert.match(job.body.negative, /^low contrast,.*bad anatomy/);
        assert.ok(requests.some(item => item.url === 'https://jobs.test/api/jobs/job?token=fixture-jobs'));

        await page.evaluate(async () => {
            Object.assign(__qa.settings.workbenchImage, { count: 12, station: 'custom', sta1nKey: 'fixture-builtin',
                customUrl: 'https://jobs.test/', customKey: 'fixture-old-jobs', extension: 'retained' });
            await __qa.saveConfigNow();
        });
        await page.reload(); await ready(); await openWorkbench(); await tab('连接');
        assert.equal(await selector().inputValue(), jobs);
        assert.equal(await page.evaluate(() => __qa.imageApi.profiles.length), 4);
        assert.equal(await page.evaluate(() => __qa.imageApi.current.key), 'fixture-jobs');
        assert.deepEqual(await page.evaluate(() => [__qa.imageApi.profiles[0].key, __qa.settings.workbenchImage.count,
            __qa.settings.workbenchImage.extension, __qa.settings.workbenchImage.sharedConfigMigrated]), ['fixture-builtin', 12, 'retained', true]);
        assert.equal(await page.evaluate(() => __qa.settings.customImageArtists.at(-1).artists), savedArtist);
        assert.deepEqual(await page.evaluate(() => [__qa.settings.imageStyle, __qa.activeCustomArtist.name]), ['custom', '生图台串']);
        assert.equal(await page.evaluate(() => __qa.imageGenParams.seed), '4294967295');
        const migration = await page.evaluate(async () => {
            const legacy = { station: 'custom', sta1nKey: '', customUrl: 'https://restored.test/ai/generate-image', customKey: 'fixture-only-old' };
            const api = RPImageProviders.create(__qa.imageApi.profiles[0].url);
            const write = RPLocalFiles.writeTextIfChanged;
            try {
                RPLocalFiles.writeTextIfChanged = () => JSON.stringify({ ok: false, error: 'fixture disk full' });
                assertMigrationStaged(await api.load('', legacy));
            } finally { RPLocalFiles.writeTextIfChanged = write; }
            await api.load('', legacy);
            await api.load('', legacy);
            const imported = api.profiles.filter(item => item.url === legacy.customUrl);
            return [api.selectedId, imported.map(item => [item.key, item.protocol])];

            function assertMigrationStaged(saved) {
                if (saved || !api.ready || !api.error || api.profiles.some(item => item.url === legacy.customUrl))
                    throw new Error('A failed migration must keep the previously saved providers available');
            }
        });
        assert.deepEqual(migration, [jobs, [['fixture-only-old', 'novelai']]]);
        assert.deepEqual(errors, []);
        console.log('Passed ' + skin + ': 12 images, shared providers and artists, chat artist shortcut, OpenAI/native/URL, NovelAI seed, Jobs, reset, cancellation, download, attachment, legacy migration.');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['journal', 'classic']) await run(browser, skin);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
