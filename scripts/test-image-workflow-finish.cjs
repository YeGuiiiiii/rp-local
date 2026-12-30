const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('./playwright.cjs');
const installBridge = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const appUrl = 'https://sta1n156.github.io/RP-Hub/';
const api = 'https://u124.test';
const imageCdn = 'https://image-result-cdn.test';
const owner = 'workbench-chat', bulk = 'bulk-album', other = 'second-album';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-expose-headers': 'retry-after' };
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.webp': 'image/webp' };
const gate = () => {
    let release;
    const promise = new Promise(resolve => { release = resolve; });
    return { promise, release };
};

async function exercise(browser, native) {
    const context = await browser.newContext({ viewport: { width: 390, height: 740 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    if (native) await context.addInitScript(installBridge, { skin: 'classic', persistFiles: false });
    await context.addInitScript(() => {
        localStorage.setItem('rp-local-release-shown', '999999');
        const raw = window.fetch;
        window.originalPreviewReads = 0;
        window.fetch = function (source, options) {
            // Ignore the separate browsing thumbnail reader; count original-file reads only.
            if (String(source).includes('/preview.png') && options?.cache) window.originalPreviewReads++;
            return raw.call(this, source, options);
        };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [], posts = [], galleryReads = [];
    const jobsReads = [], cdnReads = [], throttledJobs = new Set();
    let jobsMode = 'normal', activeJobsReads = 0, maxJobsReads = 0;
    const remoteHold = gate(), thumbnailHold = gate();
    let albumHold = false, original, small;
    const readablePreviews = new Set();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin === imageCdn) {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors });
            cdnReads.push({ authorized: !!(request.headers().authorization || request.headers()['x-user-token']),
                redirected: url.pathname === '/redirected.png' });
            return route.fulfill({ status: 403, headers: cors });
        }
        if (url.origin === api) {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors });
            if (request.method() === 'POST') {
                const body = request.postDataJSON();
                posts.push(body);
                if (url.pathname === '/api/jobs') {
                    const position = Number(/^batch-original-([1-6])$/.exec(body.tag)?.[1]);
                    assert.ok(position, body.tag);
                    const id = 'batch-' + position + '-' + posts.length;
                    return route.fulfill({ headers: cors, json: { id, status: 'done',
                        ...(jobsMode === 'cdn' ? { imageUrl: imageCdn + '/original.png' } : {}) } });
                }
                if (url.pathname === '/ai/generate-image') return route.fulfill({ headers: cors, contentType: 'image/png', body: original });
                if (body.prompt.startsWith('cache pressure')) return route.fulfill({ status: 400, headers: cors, json: { error: 'Fixture failure' } });
                const target = body.prompt.startsWith('only preview')
                    ? (body.prompt.includes('button') ? '/preview-button.png' : '/preview.png') : '/owned.png';
                return route.fulfill({ headers: cors, json: { data: [{ url: api + target }] } });
            }
            const job = /^\/api\/jobs\/batch-([1-6])-([0-9]+)\/content$/.exec(url.pathname);
            if (job) {
                const position = Number(job[1]);
                const authorized = request.headers().authorization === 'Bearer FIXTURE_ONLY'
                    && request.headers()['x-user-token'] === 'FIXTURE_ONLY';
                activeJobsReads++;
                maxJobsReads = Math.max(maxJobsReads, activeJobsReads);
                try {
                    let status = 200;
                    if (position > 2 && !authorized) status = position === 3 ? 401 : 403;
                    else if (jobsMode === 'redirect') status = 302;
                    else if (jobsMode === 'long-limit' || activeJobsReads > 2) status = 429;
                    else if (position === 5 && !throttledJobs.has(job[2])) {
                        throttledJobs.add(job[2]);
                        status = 429;
                    }
                    jobsReads.push({ position, status, authorized });
                    if (status === 302) return await route.fulfill({ status, headers: { ...cors, location: imageCdn + '/redirected.png' } });
                    if (status !== 200) return await route.fulfill({ status, headers: { ...cors, 'retry-after': jobsMode === 'long-limit' ? '60' : '0' } });
                    await delay(120);
                    return await route.fulfill({ headers: cors, contentType: 'image/png', body: small });
                } finally { activeJobsReads--; }
            }
            const preview = ['/preview.png', '/preview-button.png'].includes(url.pathname);
            if (preview && request.resourceType() === 'fetch') {
                if (!readablePreviews.has(url.pathname)) return route.abort();
            }
            if (url.pathname === '/owned.png') await remoteHold.promise;
            return route.fulfill({ headers: cors, contentType: 'image/png', body: preview ? small : original });
        }
        if (!url.href.startsWith(appUrl)) return route.abort();
        const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/'.length));
        if (relative.startsWith('_files/')) {
            const file = relative.slice('_files/'.length);
            if (file.startsWith('图片/' + bulk + '/') || file.startsWith('图片/' + other + '/')) {
                galleryReads.push(file);
                if (albumHold && file.startsWith('图片/' + bulk + '/')) await thumbnailHold.promise;
            }
            const content = await page.evaluate(name => window.__qaNativeFiles?.[name]?.binary, file).catch(() => null);
            return route.fulfill(content ? { body: Buffer.from(content, 'base64'), contentType: types[path.extname(file)] }
                : { status: 404 }).catch(() => {});
        }
        const file = path.resolve(web, relative || 'index.html');
        return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
            ? route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' })
            : route.fulfill({ status: 404 });
    });

    const byId = (id, suffix = '') => page.locator('[data-chat-index="' + id + '"] .generated-image-card' + suffix);
    const saved = id => byId(id, '[data-image-save-state="saved"]').locator('img').evaluate(img => img.decode());
    const append = (...tags) => page.evaluate(tags => {
        const id = 'u124-' + qa.chatHistory.length;
        qa.chatHistory.push({ id, role: 'assistant', content: tags.map(tag => 'image###' + tag + '###').join('\n\n'), shouldAnimate: false });
        return qa.chatHistory.length - 1;
    }, tags);
    const navigate = view => page.evaluate(view => qa.navigateWorkspace(view), view);
    const cardBytes = id => byId(id).locator('img').evaluate(async img => {
        const blob = await (await fetch(img.getAttribute('src'))).blob();
        return { type: blob.type, b64: await new Promise(resolve => {
            const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(blob);
        }) };
    });
    try {
        await page.goto(appUrl);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const fixtures = await page.evaluate(async ({ api, owner, bulk, other, native }) => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.closeAnnouncement(); qa.showUserSetupModal = false; qa.autoBackupConfig.enabled = false;
            RPThemePacks.set(native ? 'classic' : 'journal');
            window.setFixtureProvider = async protocol => {
                const paths = { novelai: '/ai/generate-image', openai: '/v1', jobs: '/api/jobs' };
                for (const [key, value] of Object.entries({ protocol, url: api + paths[protocol],
                    key: 'FIXTURE_ONLY', model: 'fixture-model' })) qa.imageApi.update(key, value);
                await qa.imageApi.flush();
            };
            qa.imageApi.add(); await setFixtureProvider('openai');
            qa.settings.freezeGeneratedImagesExplicit = true; qa.settings.freezeGeneratedImages = true;
            qa.characters = [owner, bulk, other].map(uuid => ({ uuid, name: uuid, first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await RPHubStorage.saveCharacterLibrary(qa.characters);
            await qa.selectCharacter(0);
            qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
            qa.navigateWorkspace('chat');
            const canvas = document.createElement('canvas');
            canvas.width = 640; canvas.height = 480;
            const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(canvas.width, canvas.height);
            let random = 1;
            for (let i = 0; i < pixels.data.length; i += 4) {
                random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
                pixels.data.set([random >>> 24, random >>> 16 & 255, random >>> 8 & 255, 255], i);
            }
            ctx.putImageData(pixels, 0, 0);
            const original = canvas.toDataURL('image/png').split(',')[1];
            ctx.fillStyle = '#266ab9'; ctx.fillRect(0, 0, canvas.width, canvas.height);
            return { original, small: canvas.toDataURL('image/png').split(',')[1] };
        }, { api, owner, bulk, other, native });
        original = Buffer.from(fixtures.original, 'base64'); small = Buffer.from(fixtures.small, 'base64');
        assert.ok(original.length > 200 * 1024);

        const compressedRow = await append('compressed original');
        await byId(compressedRow, '[data-image-save-state="saving"]').waitFor();
        assert.match(await byId(compressedRow).innerText(), /正在存入角色相册/);
        remoteHold.release();
        await saved(compressedRow);
        const compressed = await cardBytes(compressedRow);
        assert.equal(compressed.type, 'image/webp');
        assert.ok(Buffer.from(compressed.b64, 'base64').length < original.length);

        await page.evaluate(() => qa.openSettingsSection('image'));
        const keep = page.getByRole('button', { name: /相册保留生图原文件/ });
        assert.equal(await keep.getAttribute('aria-pressed'), 'false');
        await keep.click();
        assert.equal(await keep.getAttribute('aria-pressed'), 'true');
        await page.evaluate(async () => { await setFixtureProvider('novelai'); await qa.setImageGenParam('seed', 42007); });
        await navigate('chat');
        const keptRow = await append('single token');
        await saved(keptRow);
        assert.deepEqual(await cardBytes(keptRow), { type: 'image/png', b64: fixtures.original });
        const firstRequest = posts.at(-1), firstUrl = await byId(keptRow).locator('img').getAttribute('src');
        await byId(keptRow).getByRole('button', { name: '重新生成图片', exact: true }).click();
        await page.waitForFunction(({ keptRow, firstUrl }) => {
            const card = document.querySelector('[data-chat-index="' + keptRow + '"] .generated-image-card');
            return card?.dataset.imageSaveState === 'saved' && !card.classList.contains('is-rerolling') && card.querySelector('img').getAttribute('src') !== firstUrl;
        }, { keptRow, firstUrl });
        assert.equal(firstRequest.parameters.seed, 42007);
        assert.equal(posts.at(-1).parameters.seed, 42007);
        assert.equal(posts.at(-1).input, firstRequest.input);
        assert.equal(await page.evaluate(keptRow => qa.chatHistory[keptRow].content, keptRow), 'image###single token###');
        assert.deepEqual(await cardBytes(keptRow), { type: 'image/png', b64: fixtures.original });

        await page.evaluate(() => setFixtureProvider('jobs'));
        const batchStart = posts.length;
        const batchRow = await append(...Array.from({ length: 6 }, (_, index) => 'batch-original-' + (index + 1)));
        const batchCards = byId(batchRow);
        const batchSelector = '[data-chat-index="' + batchRow + '"] .generated-image-card';
        const states = await page.waitForFunction(selector => {
            const cards = [...document.querySelectorAll(selector)];
            return cards.length === 6 && cards.every(card => ['saved', 'preview', 'failed'].includes(card.dataset.imageSaveState)
                && !card.classList.contains('is-generating') && !card.__imageTask)
                ? cards.map(card => card.dataset.imageSaveState) : false;
        }, batchSelector);
        assert.deepEqual(await states.jsonValue(), Array(6).fill('saved'));
        assert.equal(await page.evaluate(row => Object.keys(qa.chatHistory[row].imageVaultRerolls || {}).length, batchRow), 6);
        assert.equal(posts.length - batchStart, 6, 'Retrying the original must not submit a new job');
        assert.ok(maxJobsReads <= 2, 'Concurrent original reads for one provider must stay at two');
        assert.deepEqual(jobsReads.filter(read => read.status === 200 && read.authorized).map(read => read.position).sort(), [3, 4, 5, 6]);
        assert.deepEqual(jobsReads.filter(read => read.status === 429).map(read => read.position), [5]);
        if (native) {
            const exports = await batchCards.evaluateAll(async cards => {
                const bridge = window.AndroidBridge;
                const bytes = [];
                window.AndroidBridge = { ...bridge, saveImageToGallery: data => bytes.push(atob(data).length) };
                try {
                    for (const card of cards) await RPImageDownload.save(card.querySelector('img'));
                    return bytes;
                } finally { window.AndroidBridge = bridge; }
            });
            assert.deepEqual(exports, Array(6).fill(small.length));
            assert.equal(posts.length - batchStart, 6, 'Device export must use the completed pictures');
        }
        for (let position = 3; position <= 6; position++) {
            const card = batchCards.nth(position - 1);
            const src = await card.locator('img').getAttribute('src');
            await card.getByRole('button', { name: '重新生成图片', exact: true }).dispatchEvent('click');
            await page.waitForFunction(({ selector, position, src }) => {
                const card = document.querySelectorAll(selector)[position - 1];
                return card?.dataset.imageSaveState === 'saved' && !card.classList.contains('is-rerolling')
                    && card.querySelector('img').getAttribute('src') !== src;
            }, { selector: batchSelector, position, src });
            assert.equal(posts.at(-1).tag, 'batch-original-' + position);
        }
        assert.equal(posts.length - batchStart, 10);

        const retained = batchCards.nth(2);
        const retainedUrl = await retained.locator('img').getAttribute('src');
        for (const mode of ['long-limit', 'cdn', 'redirect']) {
            jobsMode = mode;
            const before = posts.length;
            const beforeReads = jobsReads.length;
            await retained.getByRole('button', { name: '重新生成图片', exact: true }).dispatchEvent('click');
            await page.waitForFunction(selector => {
                const card = document.querySelectorAll(selector)[2];
                return card && !card.classList.contains('is-rerolling');
            }, batchSelector);
            assert.equal(posts.length, before + 1);
            assert.equal(await retained.locator('img').getAttribute('src'), retainedUrl);
            if (mode === 'long-limit') {
                assert.deepEqual(jobsReads.slice(beforeReads).map(read => read.status), [401, 429]);
                assert.ok(await page.evaluate(() => qa.toasts.some(toast => toast.message === '图片下载失败（HTTP 429），已保留原图')));
            }
        }
        assert.deepEqual(cdnReads, [{ authorized: false, redirected: false }], 'CDN and redirects must never receive credentials');
        console.log('PASS', native ? 'native' : 'browser', 'six saved originals, one GET retry, rerolls, long limit and credential scope');

        await page.evaluate(() => setFixtureProvider('openai'));
        const previewRow = await append('only preview');
        await byId(previewRow, '[data-image-save-state="preview"]').waitFor();
        assert.match(await byId(previewRow).innerText(), /仅预览/);
        assert.equal(await page.evaluate(previewRow => qa.chatHistory[previewRow].imageVaultRerolls, previewRow), undefined);
        const pressure = await append(...Array.from({ length: 50 }, (_, i) => 'cache pressure ' + i));
        await page.waitForFunction(index => document.querySelectorAll('[data-chat-index="' + index + '"] [data-image-job-state="failed"]').length === 50, pressure);
        const count = posts.length;
        await byId(previewRow).evaluate(card => {
            const newCard = card.cloneNode(true);
            for (const name of ['imageJobState', 'imageSaveState', 'imageVaultTried']) delete newCard.dataset[name];
            newCard.querySelector('img').removeAttribute('src');
            card.replaceWith(newCard);
        });
        await byId(previewRow, '[data-image-job-state="frozen"][data-image-save-state="preview"]').waitFor();
        assert.equal(posts.length, count, 'Eviction and remount must not submit the same paid request again');
        await byId(previewRow).locator('img').evaluate(img => img.decode());
        await page.evaluate(() => {
            window.qaRecoveredExport = null;
            if (!window.AndroidBridge) window.AndroidBridge = {};
            window.AndroidBridge.saveImageToGallery = (bytes, name, mime) => { window.qaRecoveredExport = { bytes, name, mime }; };
        });
        assert.equal(await page.evaluate(() => qaRecoveredExport), null, 'Automatic role album saves never write to the device album');
        readablePreviews.add('/preview.png');
        const beforeExport = await page.evaluate(() => originalPreviewReads);
        await byId(previewRow).locator('img').evaluate(img => RPImageDownload.request(img));
        await page.getByRole('button', { name: '下载图片', exact: true }).click();
        await saved(previewRow);
        assert.equal(await page.evaluate(() => qaRecoveredExport.bytes), fixtures.small);
        assert.equal(await page.evaluate(() => originalPreviewReads) - beforeExport, 1, 'System export and repair reuse one source read');
        assert.equal(posts.length, count);
        const revision = await page.evaluate(i => qa.chatHistory[i].imageVaultRerolls[0].revision, previewRow);
        await page.evaluate(async ({ previewRow, revision }) => {
            const savedRow = await RPHubStorage.readChatPage(qa.currentCharacter.uuid, { start: previewRow, limit: 1 });
            if (savedRow.value?.[0]?.imageVaultRerolls?.[0]?.revision !== revision) throw Error('Preview repair was not persisted to the original row');
            await qa.selectCharacter(2);
            await qa.selectCharacter(0);
        }, { previewRow, revision });
        await saved(previewRow);
        assert.equal((await cardBytes(previewRow)).b64, fixtures.small);
        assert.equal(posts.length, count);
        const buttonRow = await append('only preview button');
        await byId(buttonRow, '[data-image-save-state="preview"]').waitFor();
        readablePreviews.add('/preview-button.png');
        await byId(buttonRow).getByRole('button', { name: '重试入册', exact: true }).click();
        await saved(buttonRow);
        assert.equal(posts.length, count + 1, 'Retry must fetch only existing results');
        console.log('PASS', native ? 'native' : 'browser', 'saved preview through long press and retry, original row reload, one original read');

        const currentChatUrl = await byId(keptRow).locator('img').getAttribute('src');
        await page.evaluate(async ({ native, bulk, other, b64 }) => {
            const groups = [[bulk, 98], [other, 1]];
            if (native) {
                for (const [id, amount] of groups) for (let i = 0; i < amount; i++)
                    RPLocalStore.call('writeImage', '图片/' + id + '/' + String(i).padStart(3, '0') + '.png', b64);
            } else {
                const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
                const db = await new Promise((resolve, reject) => {
                    const request = indexedDB.open('RPHubImageVaultV1', 1);
                    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
                });
                await new Promise((resolve, reject) => {
                    const tx = db.transaction('images', 'readwrite'), store = tx.objectStore('images');
                    for (const [id, amount] of groups) for (let i = 0; i < amount; i++)
                        store.put({ k: id + '/' + String(i).padStart(3, '0'), owner: id, b: blob, n: blob.size });
                    tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
                });
                db.close();
                window.qaPhotoReads = [];
                const get = IDBObjectStore.prototype.get;
                IDBObjectStore.prototype.get = function(key) {
                    if (this.name === 'images' && String(key).startsWith(bulk + '/')) qaPhotoReads.push(key);
                    return get.apply(this, arguments);
                };
            }
            window.AndroidBridge = { saveImageToGallery: (bytes, name, mime) => { window.qaExported = { bytes, name, mime }; } };
        }, { native, bulk, other, b64: fixtures.small });
        await page.evaluate(async () => { await qa.selectCharacter(1); qa.navigateWorkspace('image-management'); });
        const album = page.locator('.shell-image-management');
        await album.waitFor();
        if (!native) assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), currentChatUrl), false,
            'A detached chat image must release its browser object URL');
        const open = id => album.getByRole('button', { name: '打开相簿：' + id, exact: true }).click();
        const countReads = () => native ? galleryReads.filter(file => file.includes('/' + bulk + '/')).length : page.evaluate(() => qaPhotoReads.length);
        const grid = album.locator('.shell-photo-grid'), first = grid.getByRole('button', { name: '第 1 张图片', exact: true });
        if (native) {
            albumHold = true;
            const started = page.waitForRequest(request => request.url().includes('/' + bulk + '/'));
            await open(bulk);
            await started;
            assert.ok(await countReads() <= 2, 'At most two thumbnails can read their source at the same time');
            await album.getByRole('button', { name: '返回相簿列表' }).click();
            await open(other);
            albumHold = false; thumbnailHold.release();
            await first.locator('img').evaluate(img => img.decode());
            assert.equal(await grid.locator('button').count(), 1);
            assert.ok(await countReads() <= 2, 'No more source reads may start after leaving that album');
            await album.getByRole('button', { name: '返回相簿列表' }).click();
        }
        const beforeAlbum = await countReads();
        await open(bulk);
        await grid.getByRole('button', { name: '第 48 张图片', exact: true }).waitFor();
        assert.equal(await grid.locator('button').count(), 48);
        await first.locator('img').evaluate(img => img.decode());
        assert.equal(await first.locator('img').evaluate(img => img.naturalWidth), 224);
        assert.ok(await countReads() - beforeAlbum < 24, 'The first viewport must not read all 48 original files');
        await first.click();
        const viewer = page.getByRole('dialog', { name: '查看图片', exact: true });
        const full = viewer.locator('.shell-photo-stage img');
        await full.evaluate(img => img.decode());
        assert.equal(await full.evaluate(img => img.naturalWidth), 640);
        await viewer.getByRole('button', { name: '导出图片到设备', exact: true }).click();
        await page.waitForFunction(() => window.qaExported);
        const exported = await page.evaluate(() => qaExported);
        assert.equal(exported.mime, 'image/png');
        assert.equal(exported.bytes, fixtures.small, 'Device export must still use the stored full image bytes');
        const thumbUrl = await first.locator('img').getAttribute('src');
        await viewer.getByRole('button', { name: '关闭大图', exact: true }).click();
        await album.getByRole('button', { name: '加载更多图片', exact: true }).click();
        await grid.getByRole('button', { name: '第 96 张图片', exact: true }).scrollIntoViewIfNeeded();
        await grid.getByRole('button', { name: '第 96 张图片', exact: true }).locator('img').evaluate(img => img.decode());
        await album.getByRole('button', { name: '返回相簿列表' }).click();
        assert.equal(await page.evaluate(url => fetch(url).then(() => true, () => false), thumbUrl), false,
            'Leaving an album must release its thumbnail URL');
        assert.deepEqual(errors, []);
        console.log('PASS', native ? 'native' : 'browser', '98-photo album, lazy 224px thumbnails, clean unmount and byte-identical export');
    } finally {
        remoteHold.release(); thumbnailHold.release(); await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { await exercise(browser, false); await exercise(browser, true); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
