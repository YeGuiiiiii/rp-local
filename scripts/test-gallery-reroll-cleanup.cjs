const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '..', 'web'));
const origin = 'https://sta1n156.github.io';
const settingName = '重新生图后删除图库旧图';

async function check(browser, native, skin) {
    const context = await browser.newContext({ viewport: { width: 430, height: 890 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', '999999'));
    if (native) await context.addInitScript(installFiles, { skin, persistFiles: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let jobs = 0, pngs = [], result = 'ok', hold;
    const prompts = [];
    await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === 'https://reroll.test') {
            const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
                'access-control-allow-methods': 'OPTIONS,GET,POST' };
            if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
            if (route.request().method() === 'POST') {
                const count = ++jobs;
                prompts.push(route.request().postDataJSON().prompt);
                if (hold) await hold.promise;
                if (result === 'failure') return route.fulfill({ headers, status: 400, json: { error: { message: 'Fixture error' } } });
                const data = result === 'invalid' ? 'AAAA' : pngs[(count - 1) % pngs.length].split(',')[1];
                return route.fulfill({ headers, json: { data: [{ b64_json: data }] } });
            }
            return route.fulfill({ headers, json: { data: [] } });
        }
        if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
        if (url.pathname.startsWith('/RP-Hub/_files/')) {
            const name = decodeURIComponent(url.pathname.slice('/RP-Hub/_files/'.length));
            const file = await page.evaluate(name => window.__qaNativeFiles?.[name], name).catch(error => {
                if (page.isClosed() || /Execution context was destroyed/.test(error.message)) return null;
                throw error;
            });
            return file?.binary
                ? route.fulfill({ body: Buffer.from(file.binary, 'base64'), contentType: 'image/png' })
                : route.fulfill({ status: 404, body: '' });
        }
        const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
            return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file, contentType: { '.js': 'application/javascript', '.html': 'text/html',
            '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream' });
    });

    const setup = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(skin => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showConfirmModal = false;
            qa.autoBackupConfig.enabled = false;
            qa.closeAnnouncement();
            RPThemePacks.set(skin);
        }, skin);
    };
    const settings = async () => {
        await page.evaluate(() => { qa.navigateWorkspace('settings'); qa.openSettingsSection('image'); });
        return page.getByRole('button', { name: new RegExp(settingName) });
    };
    const chat = () => page.evaluate(async () => {
        await qa.selectCharacter(0);
        qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
        qa.navigateWorkspace('chat');
    });
    const card = (position = 0) => page.locator('[data-chat-index="0"] .generated-image-card').nth(position);
    const reroll = () => card().getByRole('button', { name: '重新生成图片', exact: true }).click();
    const waitForPhoto = () => page.waitForFunction(() => {
        const card = document.querySelector('[data-chat-index="0"] .generated-image-card');
        return !card?.classList.contains('is-rerolling') && card?.dataset.imageSaveState === 'saved'
            && card.querySelector('img')?.naturalWidth > 0;
    });
    const takeInventory = () => page.evaluate(async () => {
        if (RPLocalStore.available) {
            return Object.fromEntries(Object.entries(window.__qaNativeFiles).filter(([file]) => file.startsWith('图片/')));
        }
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open('RPHubImageVaultV1', 1);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const records = await new Promise((resolve, reject) => {
            const request = db.transaction('images').objectStore('images').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return Object.fromEntries(await Promise.all(records.map(async record => [record.k,
            { owner: record.owner, binary: btoa(String.fromCharCode(...new Uint8Array(await record.b.arrayBuffer()))) }])));
    });
    const added = (from, to) => Object.keys(to).filter(key => !(key in from));
    const photo = (inventory, paths) => paths.map(key => inventory[key]).find(file => file.binary);
    const assertRetained = (before, after, removed = []) => {
        for (const key of Object.keys(before)) {
            if (removed.includes(key)) assert.equal(after[key], undefined, key);
            else assert.deepEqual(after[key], before[key], key);
        }
    };
    try {
        await page.goto(origin + '/RP-Hub/');
        await setup();
        pngs = await page.evaluate(async () => {
            const paint = color => {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 12;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, 12, 12);
                return canvas.toDataURL('image/png');
            };
            const colors = ['#dd4488', '#338adf', '#22aa66', '#f8bf22'].map(paint);
            qa.imageApi.add();
            for (const [name, value] of Object.entries({ protocol: 'openai', url: 'https://reroll.test/v1',
                model: 'fixture-image', key: 'TEST_ONLY', size: '1024x1024' })) qa.imageApi.update(name, value);
            await qa.imageApi.flush();
            qa.settings.freezeGeneratedImages = true;
            qa.settings.freezeGeneratedImagesExplicit = true;
            qa.characters = ['Gallery fixture', 'Other fixture'].map((name, index) => ({ uuid: 'fixture-' + index, name,
                first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await RPHubStorage.saveCharacterLibrary(qa.characters);
            const tags = ['silver tree', 'red fox, sunset'];
            await RPHubStorage.setScopedStoredValue('chat', 'fixture-0', [{ id: 'message-0', role: 'assistant',
                content: ['This conversation has two saved pictures.', ...tags.map(tag => 'image###' + tag + '###')].join('\n') }]);
            const seed = (char, tag, identity, image) => {
                const request = new URL('https://reroll.test/generate');
                request.searchParams.set('tag', tag);
                return RPHubImageVault.remember(request.href, image, { ...char, identity });
            };
            await seed(qa.characters[0], tags[0], 'fixture-0::m:message-0#0', colors[2]);
            await seed(qa.characters[0], tags[1], 'fixture-0::m:message-0#1', colors[3]);
            await seed(qa.characters[1], tags[0], 'fixture-1::m:other#0', colors[2]);
            await seed(qa.characters[0], tags[0], 'fixture-0__branch__fork::m:message-0#0', colors[2]);
            return colors;
        });
        const toggle = await settings();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
        await chat();
        await waitForPhoto();
        const initial = await takeInventory();
        const readRow = () => page.evaluate(async () => (await RPHubStorage.getScopedStoredValue('chat', 'fixture-0'))[0]);
        const initialRow = await readRow();

        await reroll();
        await waitForPhoto();
        const afterOff = await takeInventory();
        const firstReroll = added(initial, afterOff);
        assert.equal(firstReroll.length, native ? 2 : 1);
        assertRetained(initial, afterOff);
        assert.equal(photo(afterOff, firstReroll).binary, pngs[0].split(',')[1]);
        assert.equal(jobs, 1);
        assert.equal((await readRow()).content, initialRow.content);
        assert.ok(prompts[0].startsWith('silver tree'));

        const enabled = await settings();
        await enabled.click();
        assert.equal(await enabled.getAttribute('aria-pressed'), 'true');
        const persisted = () => page.evaluate(async () => (await RPHubStorage.getStoredValue('settings'))?.removeOldGalleryImageOnReroll);
        for (let attempt = 0; attempt < 40 && await persisted() !== true; attempt++) await page.waitForTimeout(50);
        assert.equal(await persisted(), true);
        await chat();
        await waitForPhoto();
        await reroll();
        await page.waitForFunction(() => qa.toasts.some(toast => toast.message === '已重新生成图片'));
        await waitForPhoto();
        // Old gallery cleanup runs after both the file and the chat link have been written.
        for (let attempt = 0; attempt < 40 && (await takeInventory())[firstReroll[0]]; attempt++) await page.waitForTimeout(50);
        const afterOn = await takeInventory();
        const secondReroll = added(afterOff, afterOn);
        assert.equal(secondReroll.length, native ? 2 : 1);
        assertRetained(afterOff, afterOn, firstReroll);
        assert.equal(photo(afterOn, secondReroll).binary, pngs[1].split(',')[1]);
        assert.equal(jobs, 2);
        assert.equal(prompts[1], prompts[0]);
        assert.equal((await readRow()).content, initialRow.content);

        await page.evaluate(() => qa.navigateWorkspace('album'));
        await page.getByRole('button', { name: '打开相簿：Gallery fixture', exact: true }).click();
        await page.waitForFunction(() => document.querySelectorAll('.shell-photo-cell').length === 4);
        assert.equal(await persisted(), true);
        await page.reload();
        await setup();
        const reopened = await page.evaluate(async () => ({ active: qa.settings.removeOldGalleryImageOnReroll,
            stored: (await RPHubStorage.getStoredValue('settings'))?.removeOldGalleryImageOnReroll }));
        assert.deepEqual(reopened, { active: true, stored: true });
        await chat();
        await waitForPhoto();
        assertRetained(afterOn, await takeInventory());
        assert.equal(jobs, 2);

        result = 'failure';
        await reroll();
        await waitForPhoto();
        assert.equal(jobs, 3);
        assert.deepEqual(await takeInventory(), afterOn, 'A failed render must keep every previous picture');

        result = 'invalid';
        await reroll();
        await waitForPhoto();
        assert.equal(jobs, 4);
        assert.deepEqual(await takeInventory(), afterOn, 'Undecodable new bytes must not trigger old image removal');

        result = 'ok';
        const beforeLinkFailure = await readRow();
        await page.evaluate(() => {
            const put = IDBObjectStore.prototype.put;
            window.qaRestoreChatPut = () => { IDBObjectStore.prototype.put = put; };
            IDBObjectStore.prototype.put = function(value, key) {
                if (key === 'rp_hub_chat_fixture-0') throw new DOMException('Fixture chat write failed', 'QuotaExceededError');
                return put.apply(this, arguments);
            };
        });
        await reroll();
        await page.waitForFunction(() => qa.toasts.some(toast => toast.message === '新图已存入相册，已保留聊天原图'));
        await waitForPhoto();
        await page.evaluate(() => qaRestoreChatPut());
        assert.deepEqual(await readRow(), beforeLinkFailure);
        assert.equal(await page.evaluate(() => qa.chatHistory[0].imageVaultRerolls[0].revision), beforeLinkFailure.imageVaultRerolls[0].revision);
        const beforeSwitch = await takeInventory();
        assertRetained(afterOn, beforeSwitch);
        assert.equal(added(afterOn, beforeSwitch).length, native ? 2 : 1, 'New file remains available in the album');

        hold = {};
        hold.promise = new Promise(resolve => { hold.release = resolve; });
        const requestStarted = page.waitForRequest(request => request.url().startsWith('https://reroll.test/')
            && request.method() === 'POST', { timeout: 10000 });
        await reroll();
        await requestStarted;
        await page.evaluate(() => qa.selectCharacter(1));
        hold.release();
        hold = null;
        const previousRevision = beforeLinkFailure.imageVaultRerolls[0].revision;
        let nextRevision;
        for (let tries = 0; tries < 60; tries++) {
            nextRevision = (await readRow()).imageVaultRerolls?.[0]?.revision;
            if (nextRevision && nextRevision !== previousRevision) break;
            await page.waitForTimeout(50);
        }
        assert.ok(nextRevision && nextRevision !== previousRevision, 'The saved image must link to the original chat after switching');
        const afterSwitch = await takeInventory();
        assertRetained(beforeSwitch, afterSwitch);
        assert.equal(photo(afterSwitch, added(beforeSwitch, afterSwitch)).binary, pngs[1].split(',')[1]);
        assert.equal((await readRow()).content, initialRow.content);
        await chat();
        await waitForPhoto();
        assert.equal(jobs, 6);
        if (native) {
            await page.evaluate(() => {
                window.qaWriteImage = RPLocalFiles.writeImage;
                RPLocalFiles.writeImage = () => JSON.stringify({ ok: false, error: 'Fixture disk full' });
            });
            await reroll();
            await page.waitForFunction(() => qa.toasts.some(toast => toast.message === '写入相册失败，未重新生图'));
            await waitForPhoto();
            await page.evaluate(async () => {
                RPLocalFiles.writeImage = window.qaWriteImage;
                await RPLocalStore.flush();
            });
            assert.equal(jobs, 7);
            assert.deepEqual(await takeInventory(), afterSwitch, 'A native write failure must retain the old image and index');
            await page.evaluate(() => {
                window.qaWriteText = RPLocalFiles.writeText;
                RPLocalFiles.writeText = (path, ...args) => path.startsWith('图片/') && path.includes('/.索引/')
                    ? JSON.stringify({ ok: false, error: 'Fixture index error' }) : qaWriteText(path, ...args);
            });
            await reroll();
            await page.waitForFunction(() => qa.toasts.some(toast => toast.message === '写入索引失败，未重新生图'));
            await waitForPhoto();
            await page.evaluate(() => { RPLocalFiles.writeText = qaWriteText; });
            assert.equal(jobs, 8);
            assert.deepEqual(await takeInventory(), afterSwitch, 'A native index failure must not publish the candidate file');
        }
        assert.deepEqual(errors, []);
        console.log('PASS gallery reroll, persistence, failed response and switched character: ' + (native ? 'file bridge' : 'browser'));
    } finally {
        hold?.release();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await check(browser, false, 'journal');
        await check(browser, true, 'classic');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
