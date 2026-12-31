const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const root = path.resolve(__dirname, '..');
const web = path.join(root, 'web');
const output = path.join(root, '.impeccable/review/independent-image-count');
fs.mkdirSync(output, { recursive: true });

const contentTypes = {
    '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
    '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json'
};
const sourceFor = (id, count = 4) => [
    `第一段 ${id}：雨停之后，主角走进空旷的车站。`,
    `第二段 ${id}：候车厅的钟指向午夜，远处传来脚步声。`,
    `第三段 ${id}：她推开旧木门，看见庭院里的一棵银树。`,
    `第四段 ${id}：天亮以前，他们终于在桥头再次相见。`,
    ...Array.from({ length: Math.max(0, count - 4) }, (_, index) =>
        `第 ${index + 5} 段 ${id}：行人沿河尝试寻找留在石阶的线索。`)
].join('\n\n');

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const report = { emptyStates: [], counts: [], abnormal: null, pageErrors: [] };
    try {
        for (const skin of [null, 'journal']) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
            await context.addInitScript(installFiles, { skin });
            const page = await context.newPage();
            page.on('pageerror', error => report.pageErrors.push(`empty-${skin || 'classic'}: ${error.message}`));
            await context.route('**/*', route => {
                const url = new URL(route.request().url());
                if (url.origin !== 'https://sta1n156.github.io') return route.abort();
                const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
                if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                    return route.fulfill({ status: 404, body: '' });
                }
                return route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] || 'application/octet-stream' });
            });
            await page.goto('https://sta1n156.github.io/RP-Hub/');
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                __qa.showUserSetupModal = false;
                __qa.showAnnouncement = false;
                __qa.closeAnnouncement();
                __qa.characters = [];
                __qa.characterSearchQuery = '';
                __qa.navigateWorkspace('characters');
            });
            const emptyButton = page.getByRole('button', { name: '打开角色卡工坊', exact: true });
            await emptyButton.waitFor();
            await emptyButton.click();
            const workshops = page.getByRole('dialog', { name: '角色卡工坊', exact: true });
            await workshops.getByRole('button', { name: '紫临工坊', exact: true }).click();
            await page.waitForFunction(() => __qa.currentView === 'zilin');
            assert.match(await page.evaluate(() => __qa.zilinUrl), /cyn-workbench\/index\.html/);

            await page.evaluate(() => {
                __qa.characters = [{ uuid: `empty-${RPThemePacks.current}`, name: '检索保留卡', description: '',
                    first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [],
                    avatar: 'assets/images/chenyue/welcome.webp' }];
                __qa.characterSearchQuery = '肯定检索不到的角色名';
                __qa.navigateWorkspace('characters');
            });
            const searchButton = page.getByRole('button', { name: '打开生图台', exact: true });
            await searchButton.waitFor();
            assert.equal(await page.getByRole('button', { name: '打开角色卡工坊', exact: true }).count(), 0,
                'Search misses must retain the original image-workbench action');
            await searchButton.click();
            await page.waitForFunction(() => __qa.currentView === 'image-workbench');
            await page.evaluate(() => { __qa.navigateWorkspace('settings'); __qa.openSettingsSection('image'); });
            await page.locator('summary').filter({ hasText: '独立模型配图' }).click();
            const layoutSection = page.locator('details').filter({ hasText: '独立模型配图' });
            assert.equal(await layoutSection.getByRole('button', { name: '获取模型', exact: true }).count(), 1,
                'Every layout template must expose the independent-image model fetch button');
            const countControl = layoutSection.getByText('每次配图张数', { exact: true }).locator('..').locator('select');
            assert.deepEqual(await countControl.locator('option').evaluateAll(options => options.map(option => Number(option.value))),
                Array.from({ length: 12 }, (_, index) => index + 1));
            const autoCount = page.locator('label:visible', { hasText: '期望生图数量' }).locator('..').getByRole('button');
            await autoCount.click();
            await page.getByRole('option', { name: '12 张', exact: true }).click();
            const automatic = await page.evaluate(() => ({
                count: __qa.settings.imageGenCount,
                rule: __qa.worldInfo.find(entry => entry.comment === '自动生图')?.content,
                prompt: RPHubBuiltinContent.prompts.buildNextResponsePrompt({
                    autoImageGenEnabled: true, imageGenCount: __qa.settings.imageGenCount
                })
            }));
            assert.equal(automatic.count, 12);
            assert.match(automatic.rule, /每次回复都必须将12张图片/);
            assert.match(automatic.prompt, /插入12张图片/);
            report.emptyStates.push({ skin: await page.evaluate(() => RPThemePacks.current), empty: 'workshops → zilin', searchMiss: 'image-workbench',
                independentModelButton: true, automaticImages: automatic.count });
            await context.close();
        }

        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
        await context.addInitScript(installFiles, { skin: 'journal', persistFiles: false });
        const page = await context.newPage();
        const writerRequests = [], imagePosts = [], modelRequests = [];
        let currentReply = [];
        page.on('pageerror', error => report.pageErrors.push(`images: ${error.message}`));
        await context.route('**/*', async route => {
            const request = route.request(), url = new URL(request.url());
            const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization',
                'access-control-allow-methods': 'GET,POST,HEAD,OPTIONS' };
            if (url.hostname === 'writer-count.test') {
                if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (url.pathname === '/v1/models' && request.method() === 'GET') {
                    modelRequests.push({ authorization: request.headers().authorization });
                    return route.fulfill({ headers, json: { data: [
                        { id: 'fixture-writer' },
                        { id: 'fixture-writer-pro' },
                        { id: 'text-embedding-3-small' }
                    ] } });
                }
                if (url.pathname === '/v1/chat/completions' && request.method() === 'POST') {
                    writerRequests.push({ body: request.postDataJSON(), authorization: request.headers().authorization });
                    return route.fulfill({ headers, json: { choices: [{ message: { content: JSON.stringify(currentReply) } }] } });
                }
                return route.fulfill({ headers, status: 404, json: { error: { message: 'unexpected writer endpoint' } } });
            }
            if (url.hostname === 'images-count.test') {
                if (request.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (url.pathname === '/v1/images/generations' && request.method() === 'POST') {
                    const body = request.postDataJSON();
                    imagePosts.push({ body, authorization: request.headers().authorization });
                    return route.fulfill({ headers, json: { data: [{ url: `https://images-count.test/result-${imagePosts.length}.png` }] } });
                }
                if (url.pathname.endsWith('.png')) {
                    return route.fulfill({ headers, path: path.join(root, 'dist/app-icon.png'), contentType: 'image/png' });
                }
                return route.fulfill({ headers, status: 404, json: { error: { message: 'unexpected image endpoint' } } });
            }
            if (url.origin !== 'https://sta1n156.github.io') return route.abort();
            // Saved pictures are read back from the local folder; without them every card turns into a load failure.
            if (url.pathname.startsWith('/RP-Hub/_files/')) {
                return route.fulfill({ path: path.join(root, 'dist/app-icon.png'), contentType: 'image/png' });
            }
            const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                return route.fulfill({ status: 404, body: '' });
            }
            return route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] || 'application/octet-stream' });
        });
        await page.goto('https://sta1n156.github.io/RP-Hub/');
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __qa.showUserSetupModal = false;
            __qa.showAnnouncement = false;
            __qa.closeAnnouncement();
            __qa.imageApi.add();
            for (const [name, value] of Object.entries({ protocol: 'openai', url: 'https://images-count.test/v1',
                model: 'fixture-image', key: 'IMAGE_TEST_KEY', size: '1024x1024' })) __qa.imageApi.update(name, value);
            await __qa.imageApi.flush();
            Object.assign(__qa.settings.independentImage, { enabled: true, providerId: '', url: 'https://writer-count.test/v1',
                key: 'WRITER_TEST_KEY', model: 'fixture-writer', count: 4, instruction: '' });
            __qa.settings.freezeGeneratedImagesExplicit = true;
            __qa.settings.freezeGeneratedImages = false;
            __qa.characters = [{ uuid: 'independent-count-test', name: '独立配图数量测试', description: '', first_mes: '',
                worldInfo: [], regexScripts: [], uiTemplates: [], avatar: 'assets/images/chenyue/welcome.webp' }];
            await __qa.selectCharacter(0);
            // Independent insertion and original prompt generation are mutually exclusive. Enable only
            // the display renderer here; do not enable the original auto-image world-book entry.
            __qa.regexScripts.find(item => item.name === 'NAI画图正则').enabled = true;
            __qa.worldInfo.find(item => item.comment === '自动生图').enabled = false;
            __qa.navigateWorkspace('chat');
        });

        const originalImageGenCount = await page.evaluate(() => __qa.settings.imageGenCount);
        await page.evaluate(() => __qa.openSettingsSection('image'));
        await page.locator('summary').filter({ hasText: '独立模型配图' }).click();
        const countControl = page.locator('label.settings-label', { hasText: '每次配图张数' })
            .locator('..').locator('select');
        await countControl.selectOption('12');
        assert.equal(await countControl.inputValue(), '12');
        assert.equal(await page.evaluate(() => __qa.settings.independentImage.count), 12);
        assert.equal(await page.evaluate(() => __qa.settings.imageGenCount), originalImageGenCount,
            'Independent image count must not overwrite the original auto-image count');

        const independentSection = page.locator('details').filter({ hasText: '独立模型配图' });
        await independentSection.getByRole('button', { name: '获取模型', exact: true }).click();
        const modelDialog = page.getByRole('dialog', { name: '选择模型', exact: true });
        await modelDialog.waitFor();
        assert.equal(await modelDialog.getByRole('button', { name: 'text-embedding-3-small', exact: true }).count(), 0,
            'Embedding models must not be offered for image prompting');
        await modelDialog.getByRole('button', { name: 'fixture-writer-pro', exact: true }).click();
        await modelDialog.waitFor({ state: 'detached' });
        assert.equal(await page.evaluate(() => __qa.settings.independentImage.model), 'fixture-writer-pro');
        assert.equal(await independentSection.locator('input[placeholder="deepseek-chat"]').inputValue(), 'fixture-writer-pro');
        assert.equal(modelRequests.length, 1);
        assert.equal(modelRequests[0].authorization, 'Bearer WRITER_TEST_KEY');
        report.settingsBinding = { uiValue: 12, independentImageCount: 12, originalImageGenCount,
            fetchedModels: 2, selectedModel: 'fixture-writer-pro', modelRequestAuthorized: true };
        await page.evaluate(() => __qa.navigateWorkspace('chat'));

        for (const count of [1, 2, 4, 12]) {
            const id = `count-${count}`;
            const source = sourceFor(id, count);
            currentReply = Array.from({ length: count }, (_, index) => ({
                after: `P${String(index + 1).padStart(2, '0')}`,
                prompt: `${id}, illustration ${index + 1}, silver tree, cinematic light`
            }));
            const writerBefore = writerRequests.length, imageBefore = imagePosts.length;
            await page.evaluate(async ({ id, source, count }) => {
                __qa.settings.independentImage.count = count;
                __qa.chatHistory = [{ id, role: 'assistant', content: source, shouldAnimate: false }];
                __qa.toasts = [];
                await Vue.nextTick();
            }, { id, source, count });
            assert.equal(await page.locator('.generated-image-card').count(), 0);
            await page.getByRole('button', { name: '独立模型配图', exact: true }).click();
            await page.waitForFunction(expected => {
                const content = __qa.chatHistory[0]?.content || '';
                const markers = content.match(/image###/g) || [];
                const cards = [...document.querySelectorAll('.generated-image-card')];
                return markers.length === expected && cards.length === expected
                    && cards.every(card => card.dataset.imageJobState === 'done');
            }, count, { timeout: 15000 });
            assert.equal(writerRequests.length, writerBefore + 1);
            const writer = writerRequests.at(-1);
            assert.equal(writer.authorization, 'Bearer WRITER_TEST_KEY');
            assert.equal(writer.body.model, 'fixture-writer-pro');
            assert.match(writer.body.messages[0].content, new RegExp(`只输出恰好 ${count} 条的 JSON 数组`));
            const userParagraphs = JSON.parse(writer.body.messages[1].content);
            assert.equal(userParagraphs.length, Math.max(4, count));
            const newPosts = imagePosts.slice(imageBefore);
            assert.equal(newPosts.length, count, `${count} markers must create ${count} billable image requests`);
            assert.equal(new Set(newPosts.map(item => item.body.prompt)).size, count);
            for (const item of newPosts) {
                assert.equal(item.authorization, 'Bearer IMAGE_TEST_KEY');
                assert.equal(item.body.n, 1);
            }
            const sentPrompts = newPosts.map(item => item.body.prompt);
            for (const choice of currentReply) assert.ok(sentPrompts.some(prompt => prompt.includes(choice.prompt)), choice.prompt);
            const cardStates = await page.locator('.generated-image-card').evaluateAll(cards =>
                cards.map(card => card.dataset.imageJobState));
            report.counts.push({ requested: count, writerReplies: currentReply.length,
                markers: count, cards: cardStates.length, imagePosts: newPosts.length, cardStates });
        }

        const abnormalId = 'count-abnormal';
        const abnormalSource = sourceFor(abnormalId);
        currentReply = [1, 2].map(index => ({ after: `P0${index}`,
            prompt: `${abnormalId}, incomplete illustration ${index}, silver tree` }));
        const imageBefore = imagePosts.length, writerBefore = writerRequests.length;
        await page.evaluate(async source => {
            __qa.settings.independentImage.count = 13;
            __qa.chatHistory = [{ id: 'count-abnormal', role: 'assistant', content: source, shouldAnimate: false }];
            __qa.toasts = [];
            await Vue.nextTick();
        }, abnormalSource);
        await page.getByRole('button', { name: '独立模型配图', exact: true }).click();
        await page.getByRole('status').filter({ hasText: '文字模型没有返回 12 条配图提示词，原回复未修改' }).waitFor();
        assert.equal(await page.evaluate(() => __qa.chatHistory[0].content), abnormalSource);
        assert.equal(await page.locator('.generated-image-card').count(), 0);
        assert.equal(writerRequests.length, writerBefore + 1);
        assert.match(writerRequests.at(-1).body.messages[0].content, /只输出恰好 12 条的 JSON 数组/);
        assert.equal(imagePosts.length, imageBefore, 'A short writer reply must not create a partial image batch');
        report.abnormal = { configured: 13, requested: 12, writerReplies: 2, markersWritten: 0, imagePostsAdded: 0, originalPreserved: true };
        assert.deepEqual(report.pageErrors, []);
        fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report, null, 2));
        console.log('PASS empty-state routing and independent-image count chain');
        await context.close();
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
