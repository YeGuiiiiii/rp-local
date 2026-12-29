const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(__dirname, '../web'));
const origin = 'https://sta1n156.github.io';
const host = 'images.fixture.test';
const owner = 'image-owner';
const first = 'first-picture';
const reply = 'image###orchard, evening sky###';
const types = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'cache-control': 'no-store' };
const gate = () => { let open; const wait = new Promise(resolve => { open = resolve; }); return { open, wait }; };
const at = index => '[data-chat-index="' + index + '"] .generated-image-card';

async function check(browser, mode, scenario) {
    const native = mode === 'native';
    const deferred = ['switch-back', 'switch-branch', 'edited-away', 'opening-switch'].includes(scenario);
    const novelai = scenario === 'same-prompt-novelai';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const held = gate();
    const faults = [], images = [];
    let posts = 0, originalReads = 0;
    try {
        if (native) await context.addInitScript(installFileBridge, { skin: 'classic', persistFiles: true });
        await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER)));
        const page = await context.newPage();
        page.setDefaultTimeout(14000);
        page.on('pageerror', error => faults.push(error.message));
        await context.route('**/*', async route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.hostname === host) {
                if (request.method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
                if (request.method() === 'POST' && /\/(images\/generations|ai\/generate-image)$/.test(url.pathname)) {
                    const number = posts++;
                    assert.ok(images[number], 'unexpected fixture request ' + (number + 1));
                    if (deferred && number === 0) await held.wait;
                    if (scenario === 'failed-first' && number === 0) {
                        return route.fulfill({ headers: cors, status: 503, json: { error: { message: 'first attempt failed' } } });
                    }
                    if (novelai) return route.fulfill({ headers: cors, contentType: 'image/png', body: images[number] });
                    return route.fulfill({ headers: cors, json: { data: [{ url: 'https://' + host + '/image/' + number }] } });
                }
                if (url.pathname.startsWith('/image/')) {
                    if (request.resourceType() !== 'image') originalReads++;
                    return route.fulfill({ headers: cors, contentType: 'image/png', body: images[Number(url.pathname.split('/').pop())] });
                }
                return route.fulfill({ headers: cors, json: { data: [] } });
            }
            if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
            if (url.pathname.startsWith('/RP-Hub/_files/')) {
                const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/_files/'.length));
                let data;
                try { data = await page.evaluate(key => window.__qaNativeFiles?.[key]?.binary, relative); }
                catch (error) { if (error.message.includes('Execution context was destroyed')) return route.abort(); throw error; }
                return data ? route.fulfill({ contentType: 'image/png', body: Buffer.from(data, 'base64') }) : route.fulfill({ status: 404 });
            }
            const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
            return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
        });
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                qa.closeAnnouncement();
                qa.showUserSetupModal = false;
                qa.autoBackupConfig.enabled = false;
                window.openFixture = async (index = 0) => {
                    qa.navigateWorkspace('characters');
                    if (await qa.selectCharacter(index) !== true) throw new Error('could not open fixture character ' + index);
                    qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
                    qa.navigateWorkspace('chat');
                };
            });
        };
        await page.goto(origin + '/RP-Hub/');
        await ready();
        const freeze = !['same-prompt', 'same-prompt-novelai', 'switch-back'].includes(scenario);
        const fixtures = await page.evaluate(async ({ host, owner, freeze, novelai, scenario }) => {
            qa.imageApi.add();
            for (const [key, value] of Object.entries({ protocol: novelai ? 'novelai' : 'openai',
                url: 'https://' + host + (novelai ? '/ai/generate-image' : '/v1'), model: 'fixture-model', key: 'TEST_ONLY' })) qa.imageApi.update(key, value);
            await qa.imageApi.flush();
            qa.settings.freezeGeneratedImagesExplicit = true;
            qa.settings.freezeGeneratedImages = freeze;
            await RPHubStorage.setStoredValue('settings', qa.settings);
            qa.characters = [owner, 'other-card'].map(uuid => ({ uuid, name: uuid, first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            if (scenario === 'custom-stream') {
                qa.characters[0].regexScripts.push({ name: 'Custom image fixture', placement: [2], markdownOnly: true,
                    regex: 'PICTURE:(orchard)', replacement: '<div class="generated-image-card" data-image-request="https://' + host
                        + '/generate?tag=$1"><img alt=""></div>' });
            }
            await RPHubStorage.saveCharacterLibrary(qa.characters);
            if (scenario === 'switch-branch') {
                await RPHubStorage.setScopedStoredValue('chat', owner, Array.from({ length: 258 }, (_, i) => ({
                    id: 'prior-' + i, role: 'user', isSelf: true, content: 'Prior message ' + i,
                    ...(i === 0 && { customField: { keep: ['existing data'] } })
                })));
            }
            await openFixture();
            if (scenario === 'switch-branch') qa.storyBranches.push({ id: 'fixture-branch', name: 'Fixture branch', parentId: 'main' });
            return ['#347acc', '#2db458', '#f48826'].map(color => {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 18;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = color; ctx.fillRect(0, 0, 18, 18);
                return canvas.toDataURL('image/png').split(',')[1];
            });
        }, { host, owner, freeze, novelai, scenario });
        fixtures.forEach(value => images.push(Buffer.from(value, 'base64')));

        const append = (id, slots) => page.evaluate(({ id, slots, reply }) => {
            qa.chatHistory.push({ id: 'user-' + id, role: 'user', isSelf: true, content: 'Fixture input.', shouldAnimate: false });
            qa.chatHistory.push({ id, role: 'assistant', content: Array(slots).fill(reply).join('\n\n'), shouldAnimate: false });
            return qa.chatHistory.length - 1;
        }, { id, slots, reply });
        const decoded = (index, count = 1, localOnly = true) => page.waitForFunction(({ sel, count, localOnly }) => {
            const all = [...document.querySelectorAll(sel + ' img')];
            return all.length === count && all.every(img => img.naturalWidth && (!localOnly || /^(blob:|\/RP-Hub\/_files\/)/.test(img.getAttribute('src'))));
        }, { sel: at(index), count, localOnly });
        const state = (index, value) => page.waitForFunction(({ sel, value }) => document.querySelector(sel)?.dataset.imageJobState === value,
            { sel: at(index), value });
        const originals = async () => page.evaluate(async owner => {
            if (window.__qaNativeFiles) {
                return Object.entries(__qaNativeFiles).filter(([key, file]) => key.startsWith('图片/' + owner + '/') && file.binary)
                    .map(([key, file]) => ({ key, bytes: file.binary, index: JSON.parse(__qaNativeFiles[key.replace(/\/([^/]+)\.[^.]+$/, '/.索引/$1.json')]?.text || 'null') }));
            }
            const all = await new Promise((resolve, reject) => {
                const open = indexedDB.open('RPHubImageVaultV1', 1);
                open.onerror = () => reject(open.error);
                open.onsuccess = () => {
                    const db = open.result;
                    const tx = db.transaction('images', 'readonly');
                    tx.oncomplete = () => db.close();
                    const read = tx.objectStore('images').getAll();
                    read.onsuccess = () => resolve(read.result);
                    read.onerror = () => reject(read.error);
                };
            });
            return Promise.all(all.filter(row => row.b && row.owner === owner).map(async row => ({ key: row.k,
                bytes: btoa(String.fromCharCode(...new Uint8Array(await row.b.arrayBuffer()))), index: row.generation })));
        }, owner);
        const stored = () => page.evaluate(owner => RPHubStorage.getScopedStoredValue('chat', owner), owner);
        const waitForOrigin = index => page.waitForFunction(sel => {
            const card = document.querySelector(sel);
            if (!card?.__imageTask) return false;
            window.originCard = card;
            window.originTask = card.__imageTask;
            return true;
        }, at(index));
        const waitForSave = () => page.evaluate(async () => (await originTask.promise).status);

        if (scenario === 'custom-stream') {
            const index = await page.evaluate(() => {
                qa.isGenerating = true;
                qa.chatHistory.push({ id: 'custom-picture', role: 'assistant', content: 'PICTURE:orchard', shouldAnimate: false });
                return qa.chatHistory.length - 1;
            });
            await state(index, 'waiting-reply');
            for (const text of [' The sky changed.', ' Birds flew past.', ' The sun went down.']) {
                await page.evaluate(({ index, text }) => { qa.chatHistory[index].content += text; }, { index, text });
                await state(index, 'waiting-reply');
                assert.equal(posts, 0, 'Text fragments must not submit the same custom slot');
            }
            await page.evaluate(() => { qa.isGenerating = false; });
            await decoded(index);
            assert.equal(posts, 1, 'The completed custom slot is submitted once');
            assert.equal((await originals()).length, 1);
            assert.deepEqual(faults, []);
            console.log('PASS', mode, scenario, { posts, originalReads });
            return;
        }

        const posted = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).hostname === host);
        const index = scenario === 'opening-switch' ? await page.evaluate(reply => {
            qa.currentCharacter.first_mes = reply;
            qa.chatHistory = [{ role: 'assistant', content: reply, shouldAnimate: false }];
            return 0;
        }, reply) : await append(first, scenario.startsWith('same-prompt') ? 2 : 1);
        await waitForOrigin(index);
        await posted;
        if (deferred) {
            if (scenario === 'switch-branch') {
                await page.evaluate(() => qa.switchStoryBranch('fixture-branch', { notify: false }));
                assert.equal(await page.evaluate(async owner => (await RPHubStorage.getScopedStoredValue('branches', owner))?.activeBranchId, owner), 'fixture-branch');
                const baseline = await page.evaluate(owner => RPHubStorage.readChatBaseline('rp_hub_chat_' + owner), owner);
                assert.ok(baseline.directory?.parts > 1, 'must exercise the partitioned write path');
                held.open();
                assert.equal(await waitForSave(), 'done');
                const after = await page.evaluate(owner => RPHubStorage.readChatBaseline('rp_hub_chat_' + owner), owner);
                assert.equal(after.directory.revision, baseline.directory.revision);
                assert.equal(after.directory.seq, baseline.directory.seq + 1);
                assert.deepEqual((await stored())[0].customField, { keep: ['existing data'] });
                assert.ok((await stored())[index].imageVaultRerolls[0].revision);
                assert.equal(await page.evaluate(() => qa.chatHistory.some(row => row.id === 'first-picture')), false);
                await page.evaluate(() => qa.switchStoryBranch('main', { notify: false }));
                await decoded(index);
            } else {
                await page.evaluate(() => openFixture(1));
                await page.waitForFunction(() => !originCard.isConnected);
                if (scenario === 'edited-away') {
                    await page.evaluate(async ({ owner, index }) => {
                        const rows = await RPHubStorage.getScopedStoredValue('chat', owner);
                        rows[index].content = 'Edited reply. image###mountain, daylight###';
                        rows.push({ id: 'added-while-away', role: 'user', content: 'Keep this new row.', custom: { future: 7 } });
                        await RPHubStorage.setScopedStoredValue('chat', owner, rows);
                    }, { owner, index });
                } else {
                    await page.evaluate(() => openFixture());
                    await page.waitForFunction(sel => document.querySelector(sel)?.__imageTask === originTask, at(index));
                    // Leave a second time so the provider finishes with no originating view mounted.
                    await page.evaluate(() => openFixture(1));
                    await page.waitForFunction(sel => !document.querySelector(sel), at(index));
                    if (scenario === 'switch-back') await page.evaluate(async ({ owner, index }) => {
                        const rows = await RPHubStorage.getScopedStoredValue('chat', owner);
                        rows[index].content = 'New paragraph, same picture slot.\n\n' + rows[index].content;
                        rows[index].customField = { latest: true };
                        await RPHubStorage.setScopedStoredValue('chat', owner, rows);
                    }, { owner, index });
                }
                held.open();
                assert.equal(await waitForSave(), 'done');
                assert.equal((await originals()).length, 1);
                const rows = await stored();
                if (scenario === 'edited-away') {
                    assert.equal(rows[index].imageVaultRerolls, undefined);
                    assert.match(rows[index].content, /mountain, daylight/);
                    assert.deepEqual(rows.at(-1).custom, { future: 7 });
                    await page.evaluate(() => openFixture());
                    await state(index, 'history');
                } else {
                    assert.ok(rows[index].imageVaultRerolls[0].revision);
                    if (scenario === 'switch-back') {
                        assert.match(rows[index].content, /^New paragraph/);
                        assert.deepEqual(rows[index].customField, { latest: true });
                    }
                    await page.reload(); await ready();
                    await page.evaluate(() => openFixture());
                    await decoded(index);
                }
            }
            assert.equal(posts, 1);
        } else if (scenario.startsWith('same-prompt') || scenario === 'failed-first') {
            if (scenario === 'failed-first') await state(index, 'failed');
            else await decoded(index, 2);
            const later = await append('second-picture', 1);
            await decoded(later);
            assert.equal(posts, scenario === 'failed-first' ? 2 : 3);
            const files = await originals();
            assert.equal(files.length, scenario === 'failed-first' ? 1 : 3);
            assert.equal(new Set(files.map(file => file.bytes)).size, files.length);
            assert.ok(files.every(file => file.index));
        } else {
            assert.equal(await waitForSave(), 'done');
            await decoded(index);
            const [photo] = await originals();
            assert.ok(photo?.index);
            if (scenario === 'false-delete') await page.evaluate(target => {
                const remove = RPLocalFiles.remove;
                RPLocalFiles.remove = file => file === target ? JSON.stringify({ ok: true, value: false }) : remove(file);
            }, photo.key);
            await page.evaluate(() => qa.navigateWorkspace('image-management'));
            const album = page.locator('.shell-image-management');
            const hit = name => album.getByRole('button', { name, exact: true });
            await hit('打开相簿：' + owner).click();
            await hit('选择').click();
            await hit('第 1 张图片').click();
            const confirmation = page.waitForEvent('dialog').then(dialog => dialog.accept());
            await hit('删除').click(); await confirmation;
            if (scenario === 'false-delete') {
                await album.getByText('已删除 0 张，失败 1 张', { exact: true }).waitFor();
                assert.equal(await hit('第 1 张图片').getAttribute('aria-pressed'), 'true');
                assert.deepEqual(await originals(), [photo]);
            } else {
                await album.getByText('已删除 1 张', { exact: true }).waitFor();
                assert.deepEqual(await originals(), []);
                const reads = originalReads;
                await page.reload(); await ready();
                await page.evaluate(() => openFixture());
                await state(index, 'deleted');
                assert.deepEqual(await originals(), []);
                assert.equal(originalReads, reads, 'reading a deleted photo should not refetch the original');
                assert.equal(posts, 1, 'reading a deleted photo should not regenerate it');
                await page.locator(at(index) + ' .generated-image-reroll').click();
                await decoded(index);
                assert.equal(posts, 2);
                const [replacement] = await originals();
                assert.ok(replacement?.index && replacement.key !== photo.key);
            }
        }
        assert.deepEqual(faults, []);
        console.log('PASS', mode, scenario, { posts, originalReads });
    } catch (error) {
        console.error(mode, scenario, { posts, originalReads, faults });
        throw error;
    } finally {
        held.open();
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const cases = [['native', 'switch-back'], ['browser', 'switch-back'], ['native', 'opening-switch'], ['native', 'switch-branch'], ['native', 'edited-away'],
        ['native', 'same-prompt'], ['browser', 'same-prompt-novelai'], ['native', 'failed-first'], ['native', 'custom-stream'],
        ['native', 'false-delete'], ['native', 'delete-and-reopen'], ['browser', 'delete-and-reopen']];
    try {
        for (const [mode, scenario] of cases) {
            const filter = process.argv.slice(2);
            if (!filter.length || filter.includes(mode + ':' + scenario)) await check(browser, mode, scenario);
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
