const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '..'), web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(root, 'web'));
const freezeOff = process.argv.includes('--freeze-off');

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        await context.addInitScript(require('./mock-files.cjs'), { persistFiles: true });
        const page = await context.newPage(), posts = [], errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.hostname === 'history-images.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
                    'access-control-allow-methods': 'GET,POST,OPTIONS,HEAD' };
                if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (route.request().method() === 'POST') {
                    posts.push(route.request().postDataJSON());
                    return route.fulfill({ headers, json: { data: [{ url: 'https://history-images.test/saved.png' }] } });
                }
                if (url.pathname.endsWith('.png')) return route.fulfill({
                    headers, path: path.join(root, 'dist/app-icon.png'), contentType: 'image/png'
                });
                return route.fulfill({ headers, json: { data: [] } });
            }
            if (url.origin !== 'https://sta1n156.github.io') return route.abort();
            if (url.pathname.startsWith('/RP-Hub/_files/')) {
                const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/_files/'.length));
                let binary;
                try { binary = await page.evaluate(file => window.__qaNativeFiles[file]?.binary, relative); }
                catch (error) {
                    if (page.isClosed()) return;
                    if (!String(error.message).includes('Execution context was destroyed')) throw error;
                    return route.abort(); // Reload cancelled the old page's local image request.
                }
                return binary
                    ? route.fulfill({ contentType: 'image/png', body: Buffer.from(binary, 'base64') })
                    : route.fulfill({ status: 404 });
            }
            const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file, contentType: { '.html': 'text/html', '.js': 'application/javascript',
                '.css': 'text/css', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream' });
        });
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                __qa.showUserSetupModal = false; __qa.showAnnouncement = false; __qa.closeAnnouncement();
            });
        };
        const revealHistory = async () => {
            for (let attempt = 0; attempt < 5; attempt++) {
                await page.evaluate(() => {
                    let container = document.querySelector('[data-chat-index]')?.parentElement;
                    while (container && !/auto|scroll/.test(getComputedStyle(container).overflowY))
                        container = container.parentElement;
                    if (!container) throw new Error('Chat scroll container missing');
                    container.scrollTop = 0; container.dispatchEvent(new Event('scroll'));
                });
                await page.waitForTimeout(500);
                if (await page.locator('[data-chat-index="0"]').count()) break;
            }
            await page.waitForFunction(() => {
                const card = document.querySelector('[data-chat-index="0"] .generated-image-card');
                return card && ['history', 'done', 'frozen', 'failed'].includes(card.dataset.imageJobState);
            });
        };
        const oldImage = () => page.locator('[data-chat-index="0"] .generated-image-card').first();
        await page.goto('https://sta1n156.github.io/RP-Hub/'); await ready();
        const { albumBefore, photoFiles } = await page.evaluate(async freezeOff => {
            __qa.imageApi.add();
            for (const [name, value] of Object.entries({ protocol: 'openai', url: 'https://history-images.test/v1',
                model: 'fixture-image', key: 'TEST_ONLY', size: '1024x1024' })) __qa.imageApi.update(name, value);
            await __qa.imageApi.flush();
            __qa.settings.freezeGeneratedImagesExplicit = true;
            __qa.settings.freezeGeneratedImages = !freezeOff;
            const customRule = { name: 'Fixture image marker', enabled: true, placement: [2], markdownOnly: true,
                regex: /\[PIC:([^\]]+)\]/.source, flags: 'g',
                replacement: '<div class="generated-image-card" data-image-request="https://history-images.test/generate?tag=$1"><img alt=""><button type="button" class="generated-image-reroll">重新生成图片</button></div>' };
            __qa.characters = [{ uuid: 'history-scroll-test', name: 'History fixture', first_mes: '',
                worldInfo: [], regexScripts: [customRule], uiTemplates: [], avatar: 'assets/images/chenyue/welcome.webp' }];
            await RPHubStorage.saveCharacterLibrary(__qa.characters);
            const tags = ['silver tree, historical illustration', 'complete index', 'missing index',
                'invalid index', 'ambiguous image files', 'other branch only', 'stale index'];
            await RPHubStorage.setScopedStoredValue('chat', 'history-scroll-test', Array.from({ length: 40 }, (_, i) => ({
                id: 'history-' + i, role: 'assistant', shouldAnimate: false,
                content: tags[i] ? 'Old illustration: image###' + tags[i] + '###'
                    : i === 7 ? 'Missing custom picture.\n\n[PIC:silver grove, custom historical illustration]'
                        : 'Stored message ' + i + '. ' + 'Existing text. '.repeat(30)
            })));
            const owner = __qa.characters[0];
            RPLocalStore.assignFolders(__qa.characters);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 12;
            canvas.getContext('2d').fillRect(0, 0, 12, 12);
            const image = canvas.toDataURL('image/png');
            const photoFiles = {};
            for (let i = 1; i < tags.length; i++) {
                const request = new URL('https://history-images.test/generate');
                request.searchParams.set('tag', tags[i]);
                const scope = i === 5 ? owner.uuid + '__branch__other' : owner.uuid;
                const saved = await RPHubImageVault.remember(request.href, image,
                    { ...owner, identity: scope + '::m:history-' + i + '#0' });
                if (!saved.file || !window.__qaNativeFiles[saved.file]?.binary) throw new Error('Missing fixture album file');
                photoFiles[i] = saved.url;
                const index = saved.file.replace(/\/([a-f0-9]+)\.png$/, '/.索引/$1.json');
                if (index === saved.file || !window.__qaNativeFiles[index]) throw new Error('Missing fixture index');
                if (i === 2 || i === 4) RPLocalStore.call('remove', index);
                if (i === 3) RPLocalStore.call('writeText', index, '{broken');
                if (i === 4) RPLocalStore.call('writeImage', saved.file.replace(/\.png$/, '.webp'), image.split(',')[1]);
                if (i === 6) RPLocalStore.write(index, { file: saved.file.replace(/\.png$/, '-moved.png') });
            }
            await __qa.selectCharacter(0);
            __qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
            __qa.navigateWorkspace('chat'); __qa.toasts = [];
            const albumBefore = Object.fromEntries(Object.entries(window.__qaNativeFiles).filter(([name]) => name.startsWith('图片/')));
            return { albumBefore, photoFiles };
        }, freezeOff);
        await page.waitForFunction(() => document.querySelector('[data-chat-index="39"]'));
        assert.equal(await page.locator('[data-chat-index="0"]').count(), 0);
        assert.equal(posts.length, 0);
        await revealHistory();
        assert.equal(posts.length, 0, 'Scrolling to a stored image without a local copy must not create a billable request');
        assert.equal(await oldImage().getAttribute('data-image-job-state'), 'history');
        for (const [index, wanted] of [[1, 'frozen'], [2, 'frozen'], [3, 'frozen'], [4, 'history'], [5, 'history'], [6, 'frozen']]) {
            const target = page.locator('[data-chat-index="' + index + '"] .generated-image-card');
            await target.waitFor();
            await page.waitForFunction(i => {
                const node = document.querySelector('[data-chat-index="' + i + '"] .generated-image-card');
                return ['frozen', 'history', 'storage-error', 'failed'].includes(node?.dataset.imageJobState);
            }, index);
            assert.equal(await target.getAttribute('data-image-job-state'), wanted,
                'Album fixture ' + index + (freezeOff ? ' with image freeze disabled' : ''));
            if (wanted === 'frozen') {
                const src = await target.locator('img').evaluate(async image => { await image.decode(); return image.getAttribute('src'); });
                assert.equal(src, photoFiles[index], 'History must display the exact matching saved album file');
            }
        }
        assert.equal(posts.length, 0, 'Restoring exact local album files must not generate images');
        const albumAfter = await page.evaluate(() => Object.fromEntries(Object.entries(window.__qaNativeFiles)
            .filter(([name]) => name.startsWith('图片/'))));
        assert.deepEqual(albumAfter, albumBefore, 'Opening chat history must not modify the album or its indexes');
        // Continuing an old message may add a new image, but must not regenerate its existing token.
        await page.evaluate(() => {
            __qa.chatHistory[0].content += '\nimage###new tree, continuation illustration###';
        });
        await page.waitForFunction(() =>
            document.querySelectorAll('[data-chat-index="0"] .generated-image-card')[1]?.dataset.imageJobState === 'done');
        assert.equal(posts.length, 1);
        assert.match(posts[0].prompt, /continuation illustration/);
        await page.waitForFunction(() => document.querySelector('[data-chat-index="0"] .generated-image-card')?.dataset.imageJobState === 'history');
        assert.equal(await oldImage().getAttribute('data-image-job-state'), 'history');
        // Character regex cards also occupy historical slots when a saved reply is extended.
        await page.waitForFunction(() => document.querySelector('[data-chat-index="7"] .generated-image-card')?.dataset.imageJobState === 'history');
        await page.evaluate(() => {
            __qa.chatHistory[7].content += '\n\n[PIC:new grove, custom continuation illustration]';
        });
        await page.waitForFunction(() =>
            document.querySelectorAll('[data-chat-index="7"] .generated-image-card')[1]?.dataset.imageJobState === 'done');
        assert.equal(posts.length, 2, 'Extending a stored reply must only submit its new custom picture');
        assert.match(posts[1].prompt, /custom continuation illustration/);
        assert.equal(await page.locator('[data-chat-index="7"] .generated-image-card').first().getAttribute('data-image-job-state'), 'history');
        // The user can explicitly generate the missing historical image.
        await oldImage().getByRole('button', { name: '重新生成图片', exact: true }).click();
        await page.waitForFunction(() =>
            document.querySelector('[data-chat-index="0"] .generated-image-card')?.dataset.imageSaveState === 'saved');
        assert.equal(posts.length, 3, 'One explicit historical reroll must submit once');
        assert.match(posts[2].prompt, /historical illustration/);
        await page.waitForFunction(() =>
            document.querySelector('[data-chat-index="0"] .generated-image-card img')?.naturalWidth > 0);
        await page.evaluate(async () => {
            __qa.chatHistory.push({ id: 'new-reply', role: 'assistant',
                content: 'New reply image###fresh tree, current reply illustration###' });
            await Vue.nextTick();
        });
        await page.waitForFunction(() =>
            document.querySelector('[data-chat-index="40"] .generated-image-card')?.dataset.imageJobState === 'done');
        assert.equal(posts.length, 4, 'New replies must retain automatic generation');
        await page.waitForFunction(() => {
            const lastImage = document.querySelector('[data-chat-index="40"] .generated-image-card img');
            return lastImage?.src.includes('/_files/') && lastImage.naturalWidth > 0;
        });
        await page.evaluate(async () => {
            await RPHubStorage.setScopedStoredValue('chat', 'history-scroll-test',
                RPHubStorage.cloneForStorage(__qa.chatHistory));
            await RPLocalStore.flush();
            __qa.navigateWorkspace('characters');
        });
        await page.reload(); await ready();
        await page.evaluate(async () => { await __qa.selectCharacter(0); __qa.navigateWorkspace('chat'); });
        await revealHistory();
        assert.equal(posts.length, 4, 'Reopening stored history must reuse existing images');
        assert.equal(await oldImage().getAttribute('data-image-job-state'), 'frozen');
        const restoredSrc = await oldImage().locator('img').evaluate(async image => { await image.decode(); return image.getAttribute('src'); });
        assert.match(restoredSrc, /^\/RP-Hub\/_files\//);
        assert.deepEqual(errors, []);
        console.log('PASS album recovery, missing and ambiguous history, continuation, manual reroll and reload' + (freezeOff ? ' (freeze off)' : ''));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
