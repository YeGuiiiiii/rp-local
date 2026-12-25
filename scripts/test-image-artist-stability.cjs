const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const mockFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const skin = process.argv[3] || 'vampire';
const appUrl = 'https://sta1n156.github.io/RP-Hub/';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' };
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };

async function run(browser) {
    const context = await browser.newContext({ viewport: { width: 430, height: 860 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(mockFiles, { skin });
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '999999'));
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const errors = [], posts = [], pngs = {};
    let phase = 'setup', releaseSlow, startSlow;
    const slowResult = new Promise(resolve => { releaseSlow = resolve; });
    const slowStarted = new Promise(resolve => { startSlow = resolve; });
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.hostname === 'artist-probe.test') {
            if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors });
            if (request.method() === 'POST' && ['/api/jobs', '/ai/generate-image', '/v1/images/generations'].includes(url.pathname)) {
                const protocol = url.pathname === '/ai/generate-image' ? 'novelai' : url.pathname === '/v1/images/generations' ? 'openai' : 'jobs';
                const body = request.postDataJSON();
                const { model } = body;
                const tag = body.tag || body.input || body.prompt;
                const artist = protocol === 'jobs' ? body.artist : tag;
                const negative = body.negative ?? body.parameters?.negative_prompt;
                const hasA = artist?.includes('artist:probe_A'), hasB = artist?.includes('artist:probe_B');
                const bucket = hasA && hasB ? 'mixed' : hasA ? 'A' : hasB ? 'B' : artist?.includes('dishwasher1910') ? 'vertical' : 'other';
                const id = 'fixture-' + (posts.length + 1);
                posts.push({ phase, protocol, id, tag, bucket, model, negativeFromA: negative?.includes('negative_A'), negativeFromB: negative?.includes('negative_B') });
                if (hasA && tag === 'slow waterfall, fog') {
                    startSlow();
                    await slowResult;
                }
                if (protocol === 'novelai') return route.fulfill({ headers: cors, contentType: 'image/png', body: pngs[bucket] });
                if (protocol === 'openai') return route.fulfill({ headers: cors, json: { data: [{ b64_json: pngs[bucket].toString('base64') }] } });
                return route.fulfill({ headers: cors, json: { id, status: 'done', imageUrl: '/image/' + id + '.png' } });
            }
            const post = posts.find(x => url.pathname === '/image/' + x.id + '.png');
            if (post) return route.fulfill({ headers: cors, contentType: 'image/png', body: pngs[post.bucket] });
            return route.fulfill({ headers: cors, status: 404, body: '' });
        }
        if (!url.href.startsWith(appUrl)) return route.abort();
        const relative = url.pathname.slice('/RP-Hub/'.length);
        if (relative.startsWith('_files/')) {
            const name = decodeURIComponent(relative.slice('_files/'.length));
            const binary = await page.evaluate(name => window.__qaNativeFiles?.[name]?.binary, name);
            return route.fulfill(binary ? { body: Buffer.from(binary, 'base64'), contentType: mime[path.extname(name)] }
                : { status: 404, body: '' });
        }
        const file = path.resolve(web, relative || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file, contentType: mime[path.extname(file)] || 'application/octet-stream' });
    });
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    const selectArtist = async name => {
        await page.locator('.cb-root:not(.cb-clock-float) .cb-handle').click();
        await button(page, '画师串').click();
        const panel = page.getByRole('dialog', { name: '切换画师串' });
        await button(panel, name).click();
        await panel.waitFor({ state: 'hidden' });
    };
    const emitMessage = (id, tag, append = false) => page.evaluate(async ({ id, tag, append }) => {
        const row = { id, role: 'assistant', content: '配图测试正文。\n\nimage###' + tag + '###\n\n配图测试结束。', shouldAnimate: false };
        if (append) qa.chatHistory.push(row); else qa.chatHistory = [row];
        await Vue.nextTick();
    }, { id, tag, append });
    const saved = index => page.waitForFunction(index => {
        const el = document.querySelector('[data-chat-index="' + index + '"] .generated-image-card');
        const image = el?.querySelector('img');
        return !el?.classList.contains('is-rerolling') && image?.naturalWidth > 0 && /_files\//.test(image.getAttribute('src') || '');
    }, index);
    const displayed = index => page.waitForFunction(index => {
        const el = document.querySelector('[data-chat-index="' + index + '"] .generated-image-card');
        return ['done', 'frozen'].includes(el?.dataset.imageJobState) && !el.classList.contains('is-rerolling') && el.querySelector('img')?.naturalWidth > 0;
    }, index);
    const inspect = index => page.evaluate(async index => {
        const ui = document.querySelector('[data-chat-index="' + index + '"] .generated-image-card');
        const image = ui?.querySelector('img');
        const artist = ui?.dataset.imageRequest ? new URL(ui.dataset.imageRequest, location.href).searchParams.get('artist') : '';
        const selected = qa.activeCustomArtist.name;
        const colorMap = { '225,35,50': 'A', '35,190,85': 'B', '40,80,210': 'vertical', '225,200,35': 'mixed', '110,36,155': 'other' };
        let shown = '';
        if (image?.getAttribute('src') && image.naturalWidth) {
            const pixels = await createImageBitmap(await (await fetch(image.src)).blob());
            const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
            const ctx = canvas.getContext('2d'); ctx.drawImage(pixels, 0, 0, 1, 1); pixels.close();
            shown = colorMap[[...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',')] || 'unknown';
        }
        return { selected, style: qa.settings.imageStyle, state: ui?.dataset.imageJobState, cardArtist: artist?.includes('artist:probe_A')
            ? 'A' : artist?.includes('artist:probe_B') ? 'B' : artist?.includes('dishwasher1910') ? 'vertical' : 'other', shown };
    }, index);

    try {
        await page.goto(appUrl);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const paints = await page.evaluate(async () => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.closeAnnouncement();
            qa.showUserSetupModal = false;
            qa.autoBackupConfig.enabled = false;
            qa.imageApi.add();
            qa.imageApi.update('url', 'https://artist-probe.test');
            qa.imageApi.update('key', 'probe-dummy-key');
            qa.imageApi.update('protocol', 'jobs');
            await qa.imageApi.flush();
            qa.settings.customImageArtists = [
                { name: '测试 A', artists: 'artist:probe_A, ink lines', negative: 'negative_A', selected: true },
                { name: '测试 B', artists: 'artist:probe_B, soft paint', negative: 'negative_B', selected: false }
            ];
            qa.settings.imageStyle = 'custom';
            qa.settings.imageModel = 'nai-diffusion-4-5-full';
            qa.settings.freezeGeneratedImagesExplicit = true;
            qa.settings.freezeGeneratedImages = false;
            qa.characters = [{ uuid: 'artist-probe', name: '画师测试卡', first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await qa.selectCharacter(0);
            qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
            qa.navigateWorkspace('chat');
            return Object.fromEntries(Object.entries({ A: 'rgb(225,35,50)', B: 'rgb(35,190,85)', vertical: 'rgb(40,80,210)',
                other: 'rgb(110,36,155)', mixed: 'rgb(225,200,35)' }).map(([label, fill]) => {
                const canvas = document.createElement('canvas'); canvas.width = canvas.height = 24;
                const ctx = canvas.getContext('2d'); ctx.fillStyle = fill; ctx.fillRect(0, 0, 24, 24);
                return [label, canvas.toDataURL('image/png').split(',')[1]];
            }));
        });
        for (const [name, base64] of Object.entries(paints)) pngs[name] = Buffer.from(base64, 'base64');

        phase = 'automatic-A';
        await emitMessage('m-off', 'silver trees, cloudy sky');
        await saved(0);
        const original = await inspect(0);
        assert.equal(await page.locator('.generated-image-card').first().getAttribute('data-rpl-auto-image'), '1');
        assert.equal(original.shown, 'A');
        assert.equal(posts.at(-1).bucket, 'A');

        phase = 'switch-to-B-freeze-off';
        await selectArtist('测试 B');
        const initialSwitch = await inspect(0);
        assert.equal(initialSwitch.selected, '测试 B');
        await emitMessage('m-new', 'new pavilion, cool evening', true);
        await saved(1);
        if (posts.some(x => x.phase === phase && x.tag === 'silver trees, cloudy sky')) await saved(0);
        const refreshed = await inspect(0);
        const freshB = await inspect(1);

        phase = 'explicit-reroll-B';
        await page.evaluate(() => { qa.settings.freezeGeneratedImages = true; });
        // A card can still hold a previously rendered URL when the user taps reroll.
        await page.evaluate(() => {
            const card = document.querySelector('[data-chat-index="0"] .generated-image-card');
            const stale = new URL(card.dataset.imageRequest);
            stale.searchParams.set('artist', 'artist:probe_A');
            stale.searchParams.set('negative', 'negative_A');
            card.dataset.imageRequest = stale.href;
        });
        const reroll = button(page.locator('[data-chat-index="0"] .generated-image-card'), '重新生成图片');
        await reroll.click();
        await displayed(0);
        const rerolledB = await inspect(0);
        assert.equal(posts.find(x => x.phase === phase)?.negativeFromB, true);

        phase = 'fixed-old-photo';
        await page.evaluate(() => { qa.settings.freezeGeneratedImages = true; });
        await selectArtist('测试 A');
        await displayed(0);
        const olderFixed = await inspect(0);
        assert.equal(posts.filter(request => request.phase === phase).length, 0);
        await emitMessage('m-fixed-new', 'fixed new, gray balcony', true);
        await saved(2);
        const newWhileFixed = await inspect(2);

        assert.equal(posts.filter(request => request.phase === phase).length, 1);
        phase = 'workbench-B';
        await selectArtist('测试 B');
        await page.evaluate(() => qa.navigateWorkspace('image-workbench'));
        const workbench = page.locator('#rpwb');
        await workbench.getByRole('textbox', { name: '正面提示词' }).fill('workbench, muted cloud');
        await button(workbench, '生成图片').click();
        await page.waitForFunction(() => {
            const img = document.querySelector('#rpwb .rpwb-shot');
            return img?.naturalWidth > 0 && !document.querySelector('[data-rpwb-cancel]');
        });

        phase = 'V5-model-change';
        const styleChanges = await page.evaluate(async () => {
            const retries = {};
            for (const style of ['r18', 'lolita25d', 'anime', 'galgame', 'custom']) {
                qa.settings.imageModel = 'nai-diffusion-4-5-full';
                qa.settings.imageStyle = style;
                await Vue.nextTick();
                qa.settings.imageModel = 'nai-diffusion-5-full';
                const v5 = qa.settings.imageStyle;
                qa.settings.imageModel = 'nai-diffusion-4-5-full';
                retries[style] = { v5, backOnV45: qa.settings.imageStyle };
            }
            return retries;
        });
        await page.evaluate(async () => {
            qa.settings.imageStyle = 'r18'; await Vue.nextTick();
            qa.settings.imageModel = 'nai-diffusion-5-full'; await Vue.nextTick();
        });
        await workbench.getByRole('textbox', { name: '正面提示词' }).fill('V5 fallback, slow night');
        await button(workbench, '生成图片').click();
        await page.waitForFunction(() => {
            const img = document.querySelector('#rpwb .rpwb-shot');
            return img?.naturalWidth > 0 && !document.querySelector('[data-rpwb-cancel]');
        });
        const fallbackOption = workbench.locator('#rpwb-style option:checked');
        assert.match(await fallbackOption.textContent(), /V5 暂用韩漫小清新风/);
        assert.equal(await fallbackOption.isDisabled(), true);
        await workbench.locator('#rpwb-style').selectOption('galgame');
        await page.evaluate(() => { qa.settings.imageModel = 'nai-diffusion-4-5-full'; });
        assert.equal(await workbench.locator('#rpwb-style').inputValue(), 'galgame');
        const v5Sent = posts.find(x => x.phase === 'V5-model-change');
        assert.equal(v5Sent.bucket, 'vertical');
        assert.equal(v5Sent.negativeFromB, false);
        assert.equal(refreshed.shown, 'B');
        assert.equal(refreshed.selected, '测试 B');
        assert.equal(refreshed.cardArtist, 'B');
        assert.equal(posts.find(x => x.phase === 'switch-to-B-freeze-off' && x.tag === 'silver trees, cloudy sky').bucket, 'B');
        assert.equal(freshB.shown, 'B');
        assert.equal(rerolledB.shown, 'B');
        assert.equal(olderFixed.shown, 'B');
        assert.equal(newWhileFixed.shown, 'A');
        const originalGalleryPhoto = await page.evaluate(() => Object.values(window.__qaNativeFiles)
            .filter(item => item.text).some(item => {
                try {
                    const record = JSON.parse(item.text);
                    return record?.generation?.request?.fields?.artist?.includes('artist:probe_A')
                        && record.generation.request.fields.prompt === 'silver trees, cloudy sky'
                        && !!window.__qaNativeFiles[record.file]?.binary;
                } catch (_) { return false; }
            }));
        assert.equal(originalGalleryPhoto, true, 'Regenerating a floor must retain its earlier gallery image and parameters');
        for (const style of ['r18', 'lolita25d', 'anime']) assert.deepEqual(styleChanges[style], { v5: style, backOnV45: style });
        const otherProtocols = {};
        for (const [i, protocol] of ['novelai', 'openai'].entries()) {
            phase = 'fresh-chat-' + protocol;
            await page.evaluate(async protocol => {
                qa.settings.imageModel = 'nai-diffusion-4-5-full';
                qa.settings.imageStyle = 'custom';
                qa.selectCustomArtist(1);
                qa.imageApi.update('url', protocol === 'novelai' ? 'https://artist-probe.test/ai/generate-image' : 'https://artist-probe.test/v1');
                qa.imageApi.update('protocol', protocol);
                qa.imageApi.update('model', protocol === 'openai' ? 'fixture-openai-image' : '');
                await qa.imageApi.flush();
                qa.navigateWorkspace('chat');
            }, protocol);
            await emitMessage('m-protocol-' + protocol, 'protocol test, ' + protocol, true);
            await saved(3 + i);
            const result = await inspect(3 + i);
            otherProtocols[protocol] = result;
            assert.equal(result.shown, 'B');
            assert.equal(posts.find(x => x.phase === phase && x.protocol === protocol)?.bucket, 'B');
        }
        phase = 'late-A';
        await page.evaluate(() => {
            qa.chatHistory = [];
            qa.settings.freezeGeneratedImages = false;
            qa.selectCustomArtist(0);
            qa.imageApi.update('url', 'https://artist-probe.test');
            qa.imageApi.update('protocol', 'jobs');
        });
        const requestA = page.waitForRequest(request => request.url().endsWith('/api/jobs')
            && request.method() === 'POST' && request.postDataJSON().tag === 'slow waterfall, fog'
            && request.postDataJSON().artist?.includes('artist:probe_A'));
        await emitMessage('m-late', 'slow waterfall, fog');
        await requestA;
        await slowStarted;
        phase = 'fast-B';
        await selectArtist('测试 B');
        await emitMessage('m-fast', 'different scene, foreground', true);
        await saved(0);
        const oldTerminated = page.waitForResponse(response => response.url().endsWith('/api/jobs')
            && response.request().method() === 'POST' && response.request().postDataJSON().tag === 'slow waterfall, fog'
            && response.request().postDataJSON().artist?.includes('artist:probe_A'));
        releaseSlow();
        await oldTerminated;
        await page.waitForLoadState('networkidle');
        assert.equal((await inspect(0)).shown, 'B');
        assert.equal(posts.find(item => item.phase === 'fast-B' && item.tag === 'slow waterfall, fog')?.bucket, 'B');
        console.log(JSON.stringify({ skin, original, refreshed, freshB, rerolledB, olderFixed, newWhileFixed,
            styleChanges, otherProtocols, lateOldResponse: 'did not replace B', originalGalleryPhoto, errors }));
        assert.deepEqual(errors, []);
    } catch (error) {
        console.log(JSON.stringify({ skin, phase, posts, errors, browser: await page.evaluate(() => ({
            currentView: window.qa?.currentView,
            freeze: window.qa?.settings?.freezeGeneratedImages,
            toasts: window.qa?.toasts?.map(item => item.message),
            cards: Array.from(document.querySelectorAll('.generated-image-card')).map(el => ({
                state: el.dataset.imageJobState,
                src: el.querySelector('img')?.getAttribute('src')?.slice(0, 120),
                notice: el.querySelector('.generated-image-progress-label')?.textContent
            }))
        })).catch(() => null) }));
        throw error;
    } finally {
        releaseSlow();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await run(browser);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
