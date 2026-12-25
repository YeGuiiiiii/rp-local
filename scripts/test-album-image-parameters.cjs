const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deflateSync, crc32 } = require('node:zlib');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || process.env.RPHUB_TEST_WEB_DIR || path.join(__dirname, '../web'));
const origin = 'https://sta1n156.github.io';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

function chunk(type, payload) {
    const block = Buffer.alloc(12 + payload.length);
    block.writeUInt32BE(payload.length);
    block.write(type, 4);
    payload.copy(block, 8);
    block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4);
    return block;
}
function textChunk(kind, key, value) {
    const bytes = Buffer.from(value);
    const header = Buffer.from(key + (kind === 'iTXt' ? '\0\x01\x00\x00\x00' : kind === 'zTXt' ? '\0\x00' : '\0'));
    return chunk(kind, Buffer.concat([header, kind === 'tEXt' ? bytes : deflateSync(bytes)]));
}
function png(text, padded = false) {
    const width = padded ? 1440 : 96, height = padded ? 720 : 48, stride = width * 3 + 1;
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
    const pixels = Buffer.alloc(stride * height);
    for (let y = 0; y < height; y++) {
        pixels.fill(Buffer.from([55, 74 + (y % 90), 127]), y * stride + 1, (y + 1) * stride);
    }
    const padding = padded ? [chunk('rpAd', Buffer.alloc(220 * 1024))] : [];
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
        ...padding, chunk('IDAT', deflateSync(pixels)), ...text, chunk('IEND', Buffer.alloc(0))]);
}
const sd = '红叶, riso print\nNegative prompt: washed out\nSteps: 18, Sampler: Euler a, Schedule type: Karras, CFG scale: 5.5, Seed: 9007199254741028, Size: 96x48, Model: fixture-model, API Key: fixture-ignore';
const oldPng = png([textChunk('tEXt', 'parameters', sd)]);
const returned = png([
    textChunk('zTXt', 'parameters', 'A'.repeat(150 * 1024)),
    textChunk('tEXt', 'Software', 'NovelAI'),
    textChunk('iTXt', 'Comment', JSON.stringify({ seed: 831, steps: 21, sampler: 'k_euler', model: 'fixture-returned',
        v4_prompt: { caption: { base_caption: '站点内嵌提示' } }, uc: 'embedded negative', token: 'fixture-ignore' }))
], true);
const rerolled = png([], true);
const dataUrl = buffer => 'data:image/png;base64,' + buffer.toString('base64');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function check(browser, native, skin) {
    const context = await browser.newContext({ viewport: { width: 320, height: 670 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '999999'));
    if (native) await context.addInitScript(installFiles, { skin, persistFiles: true });
    const page = await context.newPage();
    const errors = [], visionPosts = [], imagePosts = [];
    let rejectVision = false, holdVision;
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (['https://fixture-vision.test', 'https://fixture-novel.test'].includes(url.origin)) {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, body: '' });
            if (request.method() !== 'POST') return route.fulfill({ headers: cors, json: { data: [] } });
            if (url.hostname === 'fixture-vision.test') {
                assert.equal(url.pathname, '/v1/chat/completions');
                visionPosts.push(request.postDataJSON());
                if (holdVision) await holdVision.promise;
                if (rejectVision) return route.fulfill({ headers: cors, status: 400, json: { error: { message: 'image inputs not supported' } } });
                return route.fulfill({ headers: cors, json: { choices: [{ message: { role: 'assistant', content: JSON.stringify({
                    description: '冷色网印，横向构图。', prompt: 'wide composition, blue-green tones, risograph print'
                }) } }] } }).catch(() => {});
            }
            imagePosts.push(request.postDataJSON());
            if (imagePosts.length === 1) return route.fulfill({ headers: cors, status: 400, json: { error: { message: 'steps 固定 24' } } });
            return route.fulfill({ headers: cors, contentType: 'image/png', body: imagePosts.length === 2 ? returned : rerolled });
        }
        if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
        if (url.pathname.startsWith('/RP-Hub/_files/')) {
            const name = decodeURIComponent(url.pathname.slice('/RP-Hub/_files/'.length));
            const file = await page.evaluate(name => window.__qaNativeFiles?.[name], name);
            if (!file?.binary) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ body: Buffer.from(file.binary, 'base64'), contentType: name.endsWith('.webp') ? 'image/webp' : 'image/png' });
        }
        const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file, contentType: { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css',
            '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream' });
    });

    const boot = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(skin => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.autoBackupConfig.enabled = false;
            qa.closeAnnouncement();
            RPThemePacks.set(skin);
            window.AndroidBridge ||= {};
            window.AndroidBridge.copyText = text => { window.qaCopied = text; };
        }, skin);
    };
    const waitForChatImage = () => page.waitForFunction(() => {
        const el = document.querySelector('.generated-image-card');
        return el?.querySelector('img')?.naturalWidth > 0 && el.dataset.imageJobState === 'frozen' && !el.classList.contains('is-rerolling');
    });
    const openAlbum = async () => {
        await page.evaluate(() => qa.navigateWorkspace('album'));
        await button(page, '打开相簿：参数样图').click();
    };
    const openDetails = async index => {
        await page.locator('.shell-photo-cell').nth(index).click();
        await button(page, '生图参数').click();
        const dialog = page.getByRole('dialog', { name: '生图参数' });
        await dialog.waitFor();
        await dialog.getByText('正在读取本地参数…').waitFor({ state: 'hidden' });
        return dialog;
    };
    const closeDetails = async () => {
        await page.keyboard.press('Escape');
        await button(page, '关闭大图').click();
    };

    try {
        await page.goto(origin + '/RP-Hub/');
        await boot();
        await page.evaluate(async legacy => {
            const card = { uuid: 'album-params', name: '参数样图', storageFolder: '参数样图', first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] };
            qa.characters = [card];
            await RPHubStorage.saveCharacterLibrary(qa.characters);
            qa.settings.freezeGeneratedImages = true;
            qa.settings.freezeGeneratedImagesExplicit = true;
            await qa.setImageGenParam('steps', 28);
            await qa.setImageGenParam('seed', '');
            qa.imageApi.add();
            for (const [key, value] of Object.entries({ protocol: 'novelai', url: 'https://fixture-novel.test/ai/generate-image',
                model: 'nai-diffusion-4-5-full', key: 'fixture-novel-only' })) qa.imageApi.update(key, value);
            qa.settings.imageModel = 'nai-diffusion-4-5-full';
            await qa.imageApi.flush();
            const provider = qa.createCustomApiProvider();
            qa.updateCustomApiProvider(provider, 'name', '看图测试站');
            qa.updateCustomApiProvider(provider, 'apiUrl', 'https://fixture-vision.test/v1');
            qa.settings.apiKey = 'fixture-vision-only';
            qa.settings.model = 'fixture-vision-model';
            const tag = 'silver tree, bright sky, warm colors';
            await RPHubStorage.setScopedStoredValue('chat', card.uuid, [{ id: 'm-params', role: 'assistant', content: 'image###' + tag + '###' }]);
            const old = await (await fetch(legacy)).blob();
            const canvas = document.createElement('canvas');
            canvas.width = 96; canvas.height = 48;
            const ctx = canvas.getContext('2d'); ctx.fillStyle = '#40545f'; ctx.fillRect(0, 0, 96, 48);
            const webp = canvas.toDataURL('image/webp');
            if (!webp.startsWith('data:image/webp;')) throw new Error('The test needs a WebP encoder');
            const request = 'https://fixture-novel.test/gen?tag=' + encodeURIComponent(tag);
            // This test seeds one earlier app image without a new record and one raw legacy PNG.
            await RPHubImageVault.remember(request, webp, { ...card, identity: card.uuid + '::m:m-params#0' });
            if (RPLocalStore.available) {
                await RPLocalStore.saveImage('original-legacy', old, card);
            } else {
                const db = await new Promise((resolve, reject) => {
                    const open = indexedDB.open('RPHubImageVaultV1', 1);
                    open.onsuccess = () => resolve(open.result); open.onerror = reject;
                });
                await new Promise((resolve, reject) => {
                    const tx = db.transaction('images', 'readwrite');
                    tx.objectStore('images').put({ k: 'raw-legacy.png', owner: card.uuid, b: old });
                    tx.oncomplete = resolve; tx.onabort = reject;
                });
                db.close();
            }
            await qa.selectCharacter(0);
            qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
            qa.navigateWorkspace('chat');
        }, dataUrl(oldPng));
        await waitForChatImage();
        await button(page, '重新生成图片').click();
        await waitForChatImage();
        assert.equal(imagePosts.length, 2);
        const sent = imagePosts[1];
        assert.equal(imagePosts[0].parameters.steps, 28);
        assert.equal(sent.parameters.steps, 24);
        assert.ok(Number.isInteger(sent.parameters.seed) && sent.parameters.seed >= 0 && sent.parameters.seed <= 0xffffffff);
        await page.evaluate(() => qa.setImageGenParam('seed', '11'));
        await button(page, '重新生成图片').click();
        await waitForChatImage();
        assert.equal(imagePosts.length, 3);
        assert.equal(imagePosts[2].parameters.seed, 11);
        assert.equal(Object.hasOwn(imagePosts[2].parameters, 'steps'), false);

        await openAlbum();
        await page.waitForFunction(() => document.querySelectorAll('.shell-photo-cell').length === 4);
        const shapes = [];
        let legacyWebp = -1, richIndex = -1;
        for (let index = 0; index < 4; index++) {
            const dialog = await openDetails(index);
            const groups = dialog.locator('.shell-photo-parameter-fields');
            const count = await groups.count();
            if (!count) {
                assert.match(await dialog.innerText(), /没有可读取的生图参数/);
                legacyWebp = index;
            } else if (count === 2) {
                richIndex = index;
                const embedded = await groups.nth(0).innerText();
                const request = await groups.nth(1).innerText();
                assert.match(embedded, /站点内嵌提示/);
                assert.match(embedded, /种子\s+831/);
                assert.match(request, new RegExp('种子\\s+' + sent.parameters.seed));
                assert.match(request, /步数\s+24/);
                assert.ok(request.includes(sent.input));
                const mime = await page.locator('.shell-photo-stage img').evaluate(async image => (await (await fetch(image.src)).blob()).type);
                assert.equal(mime, 'image/webp', 'PNG must have been compressed while its embedded parameters still show');
                await button(dialog, '复制App 请求记录').click();
                const copied = await page.evaluate(() => window.qaCopied);
                assert.match(copied, /^App 请求记录 · NovelAI\n/);
                assert.match(copied, /步数：24/);
                assert.doesNotMatch(copied + embedded + request, /fixture-(?:ignore|novel-only|vision-only)|authorization/i);
                const preview = process.env.RPHUB_ALBUM_PARAMS_SCREENSHOT;
                if (native && preview) {
                    fs.mkdirSync(path.dirname(preview), { recursive: true });
                    await page.screenshot({ path: preview, animations: 'disabled' });
                }
            } else {
                const fields = await groups.nth(0).innerText();
                if (await button(dialog, '复制图片内嵌参数').count()) {
                    assert.match(fields, /红叶, riso print/);
                    assert.match(fields, /9007199254741028/);
                    assert.match(fields, /washed out/);
                } else {
                    assert.match(fields, /种子\s+11/);
                    assert.doesNotMatch(fields, /步数|831|fixture-returned/);
                }
            }
            shapes.push(count);
            await closeDetails();
        }
        assert.deepEqual(shapes.sort(), [0, 1, 1, 2]);
        assert.equal(visionPosts.length, 0, 'Reading album details never calls the site');

        let dialog = await openDetails(native ? richIndex : legacyWebp);
        await button(dialog, '看图反推').click();
        assert.equal(visionPosts.length, 0, 'The vision tab waits for the user to start');
        assert.match(await dialog.innerText(), /看图测试站（fixture-vision\.test），使用 fixture-vision-model/);
        await button(dialog, '开始反推').click();
        await dialog.getByText('wide composition, blue-green tones, risograph print', { exact: true }).waitFor();
        assert.equal(visionPosts.length, 1);
        const { model, messages } = visionPosts[0];
        assert.equal(model, 'fixture-vision-model');
        assert.equal(messages.length, 1);
        assert.equal(messages[0].content.length, 2);
        const sentImage = messages[0].content[1];
        assert.equal(sentImage.type, 'image_url');
        assert.match(sentImage.image_url.url, /^data:image\/jpeg;base64,/);
        if (native) {
            const size = await page.evaluate(async src => {
                const image = new Image(); image.src = src; await image.decode();
                return [image.naturalWidth, image.naturalHeight];
            }, sentImage.image_url.url);
            assert.deepEqual(size, [1280, 640]);
            const preview = process.env.RPHUB_ALBUM_VISION_SCREENSHOT;
            if (preview) await page.screenshot({ path: preview, animations: 'disabled' });
        }
        await button(dialog, '复制提示词').click();
        assert.equal(await page.evaluate(() => window.qaCopied), 'wide composition, blue-green tones, risograph print');
        rejectVision = true;
        await button(dialog, '开始反推').click();
        await dialog.getByText(/当前模型或站点未接受图片/).waitFor();
        assert.equal(visionPosts.length, 2);

        rejectVision = false;
        holdVision = {};
        holdVision.promise = new Promise(resolve => { holdVision.release = resolve; });
        const isVisionPost = req => req.url().includes('fixture-vision.test/') && req.method() === 'POST';
        const pending = page.waitForRequest(isVisionPost);
        await button(dialog, '开始反推').click();
        await pending;
        assert.equal(await page.evaluate(() => window.rphubHandleBack()), true);
        await dialog.waitFor({ state: 'hidden' });
        await button(page, '生图参数').click();
        holdVision.release();
        dialog = page.getByRole('dialog', { name: '生图参数' });
        await button(dialog, '看图反推').click();
        assert.equal(await dialog.getByText('wide composition, blue-green tones, risograph print', { exact: true }).count(), 0);
        await closeDetails();

        await page.reload();
        await boot();
        await openAlbum();
        await page.waitForFunction(() => document.querySelectorAll('.shell-photo-cell').length === 4);
        dialog = await openDetails(richIndex);
        assert.match(await dialog.innerText(), /站点内嵌提示/);
        assert.match(await dialog.innerText(), new RegExp('种子\\s+' + sent.parameters.seed));
        assert.deepEqual(errors, []);
        assert.equal(imagePosts.length, 3, 'Album navigation and reload must not generate images');
        console.log('PASS album embedded and request parameters, WebP, retry/reroll, copy and explicit vision: ' + (native ? 'file bridge / classic' : 'browser / modern'));
    } finally {
        holdVision?.release();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await check(browser, false, 'vampire');
        await check(browser, true, 'classic');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
