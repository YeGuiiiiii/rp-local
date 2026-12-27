const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const root = 'https://sta1n156.github.io/RP-Hub/';
const api = 'https://images.fixture.test';
const mime = 'application/octet-stream';
const owners = ['album-old', 'album-new'];
const scope = ['album-old__branch__original', 'album-new__branch__mapped'];
const tags = ['orchard, evening sky', 'removed, winter', 'portrait, lantern', 'coast, tower'];
const revisions = ['original-photo', 'removed-photo', undefined, 'other-photo'];
const types = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

function png(red, padded = false) {
    function chunk(type, content) {
        const value = Buffer.concat([Buffer.from(type), content]);
        const length = Buffer.alloc(4), crc = Buffer.alloc(4);
        length.writeUInt32BE(content.length);
        crc.writeUInt32BE(zlib.crc32(value));
        return Buffer.concat([length, value, crc]);
    }
    const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
        ...(padded ? [chunk('tEXt', Buffer.concat([Buffer.from('Fixture\0'), Buffer.alloc(280000, 65)]))] : []),
        chunk('IDAT', zlib.deflateSync(Buffer.from([0, red, 100, 150]))), chunk('IEND', Buffer.alloc(0))]);
}

const slot = (owner, index) => ({ uuid: owners[owner], storageFolder: owners[owner],
    identity: scope[owner] + '::m:reply-' + index + '#0', revision: revisions[index] });
const errorOf = page => page.getByRole('region', { name: '角色相册备份' }).getByRole('alert');

async function device(browser, native) {
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    if (native) await context.addInitScript(installFileBridge, { skin: 'classic' });
    await context.addInitScript(({ native, mime }) => {
        if (window.top !== window) return;
        localStorage.setItem('rphub-layout118', '1');
        localStorage.setItem('rphub-ui-pack', 'classic');
        localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER));
        window.showSaveFilePicker = undefined;
        if (!native) return;
        const bridge = window.__qaAlbumBridge = { chunks: [], status: '', fail: false, cancel: false };
        window.AndroidBridge = {
            isNativeApp: () => true,
            beginPickerSave(filename, type) {
                Object.assign(bridge, { filename, type, chunks: [], status: '' });
                if (bridge.cancel) { window.rphubPickerSaveCancelled(); return; }
                if (type !== mime || !filename.endsWith('.rpalbum')) throw new Error('Wrong album picker request');
                window.rphubPickerSaveReady('fixture-album');
            },
            writeBackupChunk(token, encoded) {
                if (token !== 'fixture-album' || bridge.fail && bridge.chunks.length >= 2) return 'ERR:测试空间不足';
                bridge.chunks.push(encoded);
                return 'OK';
            },
            finishBackupWrite() { bridge.status = 'finished'; return 'OK'; },
            abortBackupWrite() { bridge.status = 'aborted'; },
        };
    }, { native, mime });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const faults = [], remote = [];
    page.on('pageerror', error => faults.push(error.message));
    await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === api) {
            if (route.request().method() === 'POST' || url.pathname.startsWith('/photo')) remote.push(url.pathname);
            return route.fulfill({ status: 410, headers: { 'access-control-allow-origin': '*' } });
        }
        if (!url.href.startsWith(root)) return route.abort();
        const name = decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html';
        if (name.startsWith('_files/')) {
            const base64 = await page.evaluate(key => window.__qaNativeFiles?.[key]?.binary, name.slice('_files/'.length));
            return base64 ? route.fulfill({ contentType: 'image/png', body: Buffer.from(base64, 'base64') }) : route.fulfill({ status: 404 });
        }
        const file = path.resolve(web, name);
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
        return route.fulfill({ path: file, contentType: types[path.extname(file)] || mime });
    });
    const ready = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.autoBackupConfig.enabled = false;
        });
    };
    await page.goto(root);
    await ready();
    if (fs.existsSync(path.join(web, 'review.html'))) await page.getByRole('button', { name: '打开审卡台' }).waitFor();
    return { context, page, native, ready, faults, remote };
}

async function seed(page, ownerIndexes, chats, freeze) {
    await page.evaluate(async ({ ownerIndexes, owners, scope, chats, freeze, api }) => {
        if (!qa.imageApi.current?.key) qa.imageApi.add();
        for (const [key, value] of Object.entries({ protocol: 'openai', url: api + '/v1', model: 'fixture-model', key: 'FIXTURE_ONLY' })) {
            qa.imageApi.update(key, value);
        }
        await qa.imageApi.flush();
        qa.settings.freezeGeneratedImagesExplicit = true;
        qa.settings.freezeGeneratedImages = freeze;
        await RPHubStorage.setStoredValue('settings', qa.settings);
        qa.characters = ownerIndexes.map(i => ({ uuid: owners[i], storageFolder: owners[i], name: 'Fixture v' + (i + 1),
            first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
        await RPHubStorage.saveCharacterLibrary(qa.characters);
        for (const i of ownerIndexes) {
            const id = i ? 'mapped' : 'original';
            await RPHubStorage.setScopedStoredValue('branches', owners[i], { activeBranchId: id,
                branches: [{ id: 'main', name: '主线' }, { id, name: '同名分支' }] });
            if (chats[i]) await RPHubStorage.setScopedStoredValue('chat', scope[i], chats[i]);
        }
    }, { ownerIndexes, owners, scope, chats, freeze, api });
}

async function saveFixture(page, card, index, bytes, seed, deleted = false) {
    await page.evaluate(async ({ source, api, owner, tag, seed, deleted }) => {
        const request = api + '/generate?' + new URLSearchParams({ tag });
        const identity = RPHubImageVault.scopedIdentity(owner, tag);
        const stem = await RPHubImageVault.albumStem(identity);
        const blob = new Blob([Uint8Array.from(atob(source), value => value.charCodeAt(0))], { type: 'image/png' });
        const generation = { request: { kind: 'openai', fields: { prompt: tag, seed, apiKey: 'SHOULD_NOT_BE_EXPORTED' } } };
        let saved;
        if (deleted && RPLocalStore.available) {
            // Delete a legacy file when its index cannot be written. The fallback must travel too.
            const name = stem + '.png', bridge = RPLocalFiles, write = bridge.writeText;
            RPLocalStore.call('writeImage', '图片/' + owner.storageFolder + '/' + name, source);
            bridge.writeText = (path, text) => path.includes('/.索引/') ? '{"ok":false,"error":"test full"}' : write(path, text);
            try {
                if (!await RPLocalStore.removeAlbumImage(owner, name)) throw new Error('Failed to prepare native deletion');
            } finally { bridge.writeText = write; }
            return;
        }
        if (RPLocalStore.available) saved = await RPLocalStore.saveImage(identity, blob, owner, { generation });
        else {
            const url = URL.createObjectURL(blob);
            try { saved = await RPHubImageVault.saveGenerated(request, url, owner, { verify: true, request: generation.request }); }
            finally { URL.revokeObjectURL(url); }
        }
        if (!saved?.url && saved?.blob?.size !== blob.size) throw new Error('Could not save fixture photo');
        if (deleted && !await RPHubImageVault.removeAlbumPhoto(owner, identity)) throw new Error('Failed to prepare deletion');
    }, { source: bytes.toString('base64'), api, owner: slot(card, index), tag: tags[index], seed, deleted });
}

const readSlot = (page, card, index) => page.evaluate(async ({ owner, tag, api }) => {
    const stem = await RPHubImageVault.albumStem(RPHubImageVault.scopedIdentity(owner, tag));
    const entries = [];
    for await (const item of RPHubImageVault.albumEntries([owner])) {
        if (RPLocalStore.albumName(item.name, item.deleted).stem !== stem) continue;
        entries.push({ deleted: !!item.deleted, bytes: item.bytes, ...(!item.deleted && { seed: item.generation?.request?.fields?.seed }) });
    }
    const blob = await RPHubImageVault.resolve(api + '/generate?' + new URLSearchParams({ tag }), owner);
    if (!blob) return { entries, original: null };
    const reader = new FileReader();
    const original = await new Promise((resolve, reject) => {
        reader.onerror = reject; reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(blob);
    });
    return { entries, original };
}, { owner: slot(card, index), tag: tags[index], api });

async function migrate(page, strategy, fail) {
    await page.evaluate(() => {
        qa.navigateWorkspace('characters');
        window.albumCandidateScan = qa.openVersionMigration(0);
    });
    await page.waitForFunction(() => !qa.migrateBusy);
    await page.evaluate(({ strategy, fail, target }) => {
        qa.migrateTargetUuid = target;
        qa.migrateStrategy = strategy;
        if (fail) {
            qa.migrateKeepOld = false;
            const bridge = RPLocalFiles, write = bridge.writeImage;
            bridge.writeImage = (name, data) => name.startsWith('图片/' + target + '/') ? '{"ok":true,"value":false}' : write(name, data);
            window.undoAlbumFault = () => { bridge.writeImage = write; };
        }
    }, { strategy, fail, target: owners[1] });
    await page.getByRole('button', { name: '开始迁移', exact: true }).click();
    await page.getByText('迁移结果', { exact: true }).waitFor();
    const result = await page.evaluate(() => ({ ...qa.migrateReport.images, skippedBranches: qa.migrateReport.skippedBranches,
        deletePrompt: qa.showConfirmModal, cardCount: qa.characters.length }));
    if (fail) await page.evaluate(() => { undoAlbumFault(); qa.closeVersionMigration(); });
    return result;
}

async function openChat(device, index) {
    const { page } = device;
    await page.reload();
    await device.ready();
    await page.evaluate(async index => {
        qa.navigateWorkspace('characters');
        if (await qa.selectCharacter(index) !== true) throw new Error('Could not open the fixture card');
        qa.worldInfo.find(item => item.comment === '自动生图').enabled = true;
        qa.navigateWorkspace('chat');
    }, index);
    await page.waitForFunction(() => {
        const pic = document.querySelector('[data-chat-index="0"] .generated-image-card img');
        const hidden = document.querySelector('[data-chat-index="1"] .generated-image-card');
        return pic?.naturalWidth === 1 && /^(blob:|\/RP-Hub\/_files\/)/.test(pic.getAttribute('src'))
            && hidden?.dataset.imageJobState === 'deleted';
    });
}

async function checkAlbumParameters(page) {
    await page.evaluate(() => qa.navigateWorkspace('album'));
    await page.getByRole('button', { name: '打开相簿：Fixture v2' }).click();
    const photos = page.locator('.shell-photo-cell');
    await photos.first().waitFor();
    for (let index = 0, count = await photos.count(); index < count; index++) {
        await photos.nth(index).click();
        await page.getByRole('button', { name: '生图参数', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: '生图参数' });
        await dialog.waitFor();
        await dialog.getByText('正在读取本地参数…').waitFor({ state: 'hidden' });
        const matches = /种子\s+100\b/.test(await dialog.innerText());
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: '关闭大图', exact: true }).click();
        if (matches) return;
    }
    throw new Error('The restored photo does not show its generation parameters in the album');
}

async function exportAlbum(device) {
    const { page, native } = device;
    await page.evaluate(() => qa.navigateWorkspace('backup'));
    const button = page.getByRole('button', { name: '导出相册备份', exact: true });
    if (native) {
        await page.evaluate(() => { __qaAlbumBridge.cancel = true; });
        await button.click();
        await page.waitForFunction(() => !qa.backupUi.album.busy);
        assert.equal(await errorOf(page).count(), 0, 'cancelling the save picker is silent');
        await page.evaluate(() => { __qaAlbumBridge.cancel = false; __qaAlbumBridge.fail = true; });
        await button.click();
        await errorOf(page).filter({ hasText: '测试空间不足' }).waitFor();
        assert.equal(await page.evaluate(() => __qaAlbumBridge.status), 'aborted');
        await page.evaluate(() => { __qaAlbumBridge.fail = false; });
        await button.click();
        await page.waitForFunction(() => __qaAlbumBridge.status === 'finished' && !qa.backupUi.album.busy);
        const chunks = (await page.evaluate(() => __qaAlbumBridge.chunks)).map(chunk => Buffer.from(chunk, 'base64'));
        assert.ok(chunks.length > 4 && chunks.every(chunk => chunk.length <= 256 * 1024));
        return Buffer.concat(chunks);
    }
    const pending = page.waitForEvent('download');
    await button.click();
    const download = await pending;
    assert.match(download.suggestedFilename(), /\.rpalbum$/);
    return fs.readFileSync(await download.path());
}

const upload = (page, bytes) => page.getByLabel('选择相册备份文件').setInputFiles({ name: 'fixture.rpalbum', mimeType: mime, buffer: bytes });
async function restore(page, bytes) {
    await upload(page, bytes);
    await page.getByRole('button', { name: '恢复相册', exact: true }).click();
    await page.waitForFunction(() => !qa.backupUi.album.busy && qa.backupUi.album.status.startsWith('恢复图片'));
    return page.evaluate(() => qa.backupUi.album.status);
}

function damagePhoto(archive, seed) {
    const damaged = Buffer.from(archive);
    for (let pos = Buffer.byteLength('RP-LOCAL-ALBUM/1\n'); pos + 8 <= damaged.length;) {
        const metaBytes = damaged.readUInt32LE(pos), photoBytes = damaged.readUInt32LE(pos + 4);
        if (!metaBytes) break;
        const start = pos + 8 + metaBytes;
        const entry = JSON.parse(damaged.subarray(pos + 8, start).toString());
        if (entry.owner === owners[1] && entry.generation?.request?.fields?.seed === seed) {
            damaged[start + 16] ^= 1;
            return damaged;
        }
        pos = start + photoBytes + 4;
    }
    throw new Error('Cannot find target entry in fixture archive');
}

async function exercise(browser, native) {
    const source = await device(browser, native);
    let destination;
    try {
        const images = tags.map((_, index) => png(21 + index, native && index === 0));
        const messages = tags.map((tag, i) => ({ id: 'reply-' + i, role: 'assistant', content: '旧版正文\nimage###' + tag + '###',
            ...(revisions[i] && { imageVaultRerolls: { 0: { tag, revision: revisions[i] } } }), customField: { keep: ['custom'] } }));
        const retained = messages.map((row, i) => ({ ...row, content: row.content.replace('旧版正文', '现有新版正文')
            .replace(i === 3 ? tags[i] : 'unmatched-placeholder', 'different scene'),
            ...(i === 3 && { imageVaultRerolls: { 0: { tag: 'different scene', revision: 'different-revision' } } }) }));
        await seed(source.page, [0, 1], [messages, native ? null : retained], native);
        for (const [i, image] of images.entries()) await saveFixture(source.page, 0, i, image, 100 + i, i === 1);
        await source.page.reload();
        await source.ready();
        if (native) {
            const failed = await migrate(source.page, 'overwrite', true);
            assert.equal(failed.failed, 3);
            assert.equal(failed.cardCount, 2);
            assert.ok(!failed.deletePrompt);
            assert.equal((await readSlot(source.page, 1, 0)).original, null, 'a staged index alone is not a saved photo');
            await source.page.evaluate(async ({ owner, target, tag, image }) => {
                const stem = await RPHubImageVault.albumStem(RPHubImageVault.scopedIdentity(owner, tag));
                // Older migration copied the old filename into the new folder without an index.
                RPLocalStore.call('writeImage', '图片/' + target + '/' + stem + '.png', image);
            }, { owner: slot(0, 0), target: owners[1], tag: tags[0], image: images[0].toString('base64') });
        }
        const moved = await migrate(source.page, 'skip', false);
        assert.equal(moved.failed, 0);
        assert.equal(moved.skippedBranches, 1);
        assert.equal(moved.linked, native ? 3 : 2);
        assert.equal(moved.deleted, native ? 0 : 1);
        if (!native) assert.equal((await readSlot(source.page, 1, 3)).original, null, 'skip did not link a changed prompt');
        const targetChat = await source.page.evaluate(scope => RPHubStorage.getScopedStoredValue('chat', scope), scope[1]);
        assert.deepEqual(targetChat.map(({ content, customField }) => ({ content, customField })),
            (native ? messages : retained).map(({ content, customField }) => ({ content, customField })));
        assert.equal((await readSlot(source.page, 0, 0)).original, images[0].toString('base64'));
        await openChat(source, 1);
        const migrated = await readSlot(source.page, 1, 0);
        assert.deepEqual(migrated.entries, [{ deleted: false, bytes: images[0].length, seed: 100 }]);
        assert.equal(migrated.original, images[0].toString('base64'));
        console.log('PASS mapped branch, skip text, local chat preview and parameters (' + (native ? 'native retry' : 'browser') + ')');

        const archive = await exportAlbum(source);
        assert.ok(!archive.includes('SHOULD_NOT_BE_EXPORTED') && !archive.includes('FIXTURE_ONLY'));
        if (native) assert.ok(archive.length > 512 * 1024, 'archive actually spans multiple chunks per photo');
        destination = await device(browser, !native);
        const page = destination.page;
        await page.evaluate(() => qa.navigateWorkspace('backup'));
        await upload(page, archive);
        await errorOf(page).filter({ hasText: '没有匹配的角色卡' }).waitFor();
        await seed(page, [1], [null, targetChat], !native);
        await upload(page, archive.subarray(0, -4));
        await errorOf(page).filter({ hasText: '不完整或已损坏' }).waitFor();
        assert.deepEqual(await readSlot(page, 1, 0), { entries: [], original: null });

        const existing = png(201);
        await saveFixture(page, 1, 2, existing, 901);
        if (native) await saveFixture(page, 1, 3, existing, 902, true);
        if (native) {
            assert.match(await restore(page, damagePhoto(archive, 100)), /失败 1 项/);
        } else {
            await page.evaluate(() => {
                const write = RPLocalFiles.writeText;
                RPLocalFiles.writeText = (name, text) => name.includes('/.索引/') && text.includes('"seed":100')
                    ? '{"ok":false,"error":"fixture full"}' : write(name, text);
                window.undoAlbumFault = () => { RPLocalFiles.writeText = write; };
            });
            assert.match(await restore(page, archive), /失败 1 项/);
            await page.evaluate(() => undoAlbumFault());
        }
        assert.deepEqual(await readSlot(page, 1, 0), { entries: [], original: null });
        const recovered = await restore(page, archive);
        assert.match(recovered, /恢复图片 1 张/);
        assert.match(recovered, /角色未匹配/);
        assert.doesNotMatch(recovered, /失败/);
        assert.match(await restore(page, archive), /恢复图片 0 张 · 删除记录 0 条/);
        await openChat(destination, 0);
        const restored = await readSlot(page, 1, 0);
        assert.deepEqual(restored.entries, [{ deleted: false, bytes: images[0].length, seed: 100 }]);
        assert.equal(restored.original, images[0].toString('base64'));
        const conflict = await readSlot(page, 1, 2);
        assert.equal(conflict.original, existing.toString('base64'));
        assert.equal(conflict.entries[0].seed, 901);
        assert.equal((await readSlot(page, 1, 1)).entries[0].deleted, true);
        if (native) assert.deepEqual(await readSlot(page, 1, 3), { entries: [{ deleted: true, bytes: 0 }], original: null });
        await checkAlbumParameters(page);
        if (native) {
            // Removing a browser copy restored from an Android file must also block re-import.
            assert.equal(await page.evaluate(async ({ owner, tag }) => {
                const stem = await RPHubImageVault.albumStem(RPHubImageVault.scopedIdentity(owner, tag));
                return RPHubImageVault.removeAlbumPhoto(owner, 'rp-album-file:' + JSON.stringify([owner.uuid, stem]));
            }, { owner: slot(1, 0), tag: tags[0] }), true);
            await page.evaluate(() => qa.navigateWorkspace('backup'));
            assert.match(await restore(page, archive), /恢复图片 0 张 · 删除记录 0 条/);
            assert.deepEqual(await readSlot(page, 1, 0), { entries: [{ deleted: true, bytes: 0 }], original: null });
        }
        assert.deepEqual(source.remote.concat(destination.remote), [], 'must not contact the provider to find these pictures');
        assert.deepEqual(source.faults.concat(destination.faults), []);
        console.log('PASS picker, original bytes, unmatched cards, truncated/corrupt files, write failure, conflicts and retry ('
            + (native ? 'native to browser' : 'browser to native') + ')');
    } finally {
        await destination?.context.close();
        await source.context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try { for (const native of [true, false]) await exercise(browser, native); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
