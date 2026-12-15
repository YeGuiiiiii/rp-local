// Synthetic IndexedDB and file bridge; --measure accepts an older web tree for comparison.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const arg = process.argv.slice(2).find(v => !v.startsWith('--'));
const web = path.resolve(arg || path.join(__dirname, '../web'));
const measure = process.argv.includes('--measure');
const base = 'https://sta1n156.github.io/RP-Hub/';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFiles, { persistFiles: false });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const report = await page.evaluate(async measure => {
            const s = RPHubStorage;
            const db = s.getMainDb();
            const proto = IDBObjectStore.prototype;
            const { get, put } = proto;
            const body = '__rp_card__:', image = '__rp_card_image__:';
            let inflight = 0, peak = 0, rejectNext = false, directorySnapshots = 0;
            const writes = window.__cardIoWrites = [], reads = window.__cardIoReads = [];
            proto.get = function (key) {
                const req = get.call(this, key);
                if (String(key).startsWith(body) || String(key).startsWith(image)) {
                    reads.push(String(key).startsWith(body) ? 'body' : 'image');
                    peak = Math.max(peak, ++inflight);
                    req.addEventListener('success', () => { inflight--; });
                }
                return req;
            };
            proto.put = function (value, key) {
                const req = put.call(this, value, key);
                if (String(key).startsWith(body) || String(key).startsWith(image) || key === 'rp_hub_characters') writes.push(key);
                if (rejectNext && String(key).startsWith(body)) {
                    rejectNext = false;
                    this.transaction.abort();
                }
                return req;
            };
            const canvas = document.createElement('canvas');
            const raw = new Uint8Array(await (await fetch(canvas.toDataURL())).arrayBuffer());
            const bytes = RPHubCardUtils.injectPngTextChunk(raw, 'fixture', 'x'.repeat(180000));
            const avatar = await new Promise(resolve => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.readAsDataURL(new Blob([bytes], { type: 'image/png' }));
            });
            const cards = Array.from({ length: 12 }, (_, i) => ({
                uuid: `test-card-${i}`, createdAt: i + 1, name: `角色${i}`, avatar: i === 0 ? avatar : '',
                first_mes: '开场白', description: `描述${i}`, worldInfo: [], regexScripts: [],
                uiTemplates: [{ id: `ui-${i}`, name: '人物模板', htmlTemplate: '<div>模板</div>',
                    initialVariableState: { level: i }, variableState: { level: i + 2 } }],
                extension: { text: '卡体'.repeat(45000), foreign: [{ nested: `old-${i}` }] }
            }));
            await s.saveCharacterLibrary(cards);
            const directory = await s.readCharacterDirectory();
            const active = await s.readCharacter(directory[0], { forSession: true });
            const library = [active, ...directory.slice(1)];
            const stringify = JSON.stringify;
            JSON.stringify = function (value, ...args) {
                if (value?.rphubCardLibrary === 1) directorySnapshots++;
                return stringify(value, ...args);
            };
            writes.length = reads.length = 0;
            const mirrorStart = window.__qaTextWriteChunks.length;
            try {
                for (let i = 0; i < 5; i++) await s.saveCharacterLibrary(library);
                active.favoriteAt = 33;
                await s.saveCharacterLibrary(library);
            } finally { JSON.stringify = stringify; }
            const result = {
                unchangedBodyWrites: writes.filter(k => k.startsWith(body)).length,
                unchangedBodyReads: reads.length, directoryWrites: writes.filter(k => k === 'rp_hub_characters').length,
                unchangedMirrorChunks: window.__qaTextWriteChunks.length - mirrorStart, directorySnapshots,
            };
            peak = 0;
            const all = await s.getStoredValue('characters');
            result.fullLibraryPeakReads = peak;
            if (all.length !== 12 || all[0].favoriteAt !== 33 || all[0].avatar !== avatar || all[11].extension.foreign[0].nested !== 'old-11')
                throw Error('Legacy library no longer reconstructs the complete ordered cards');
            if (!measure) {
                const readBack = async () => s.readCharacter((await s.readCharacterDirectory())[0]);
                const check = (test, message) => { if (!test) throw Error(message); };
                const same = await Promise.all([readBack(), readBack()]);
                same[0].extension.foreign[0].nested = 'private';
                check(same[1].extension.foreign[0].nested === 'old-0', 'Concurrent reads shared mutable objects');
                active.extension.foreign[0].nested = 'new-0';
                rejectNext = true;
                const failed = await s.saveCharacterLibrary(library).then(() => false, () => true);
                check(failed && (await readBack()).extension.foreign[0].nested === 'old-0', 'Aborted edit leaked');
                await s.saveCharacterLibrary(library);
                check((await readBack()).extension.foreign[0].nested === 'new-0', 'Retry was incorrectly skipped');
                active.extension.foreign[0].nested = 'first';
                const first = s.saveCharacterLibrary(library);
                active.extension.foreign[0].nested = 'later';
                const second = s.saveCharacterLibrary(library);
                await Promise.all([first, second]);
                check((await readBack()).extension.foreign[0].nested === 'later', 'Queued edits were reordered');
                await new Promise((resolve, reject) => {
                    const tx = db.transaction('store', 'readwrite');
                    tx.objectStore('store').delete(body + active.uuid);
                    tx.objectStore('store').delete(image + active.uuid);
                    tx.oncomplete = resolve;
                    tx.onabort = () => reject(tx.error);
                });
                check(await readBack().then(() => false, e => e.name === 'StorageDataError'), 'A cached record masked data loss');
                await s.saveCharacterLibrary(library);
                check((await readBack()).avatar === avatar && (await readBack()).extension.foreign[0].nested === 'later', 'Missing records not repaired');
                const incomplete = await s.readCharacter(directory[0], { omitCover: true });
                check(await s.saveCharacterLibrary([incomplete]).then(() => false, e => e.name === 'StorageDataError'), 'Export projection saved as a full card');
                active.extension.text = '超'.repeat(2300000);
                await s.saveCharacterLibrary(library);
                writes.length = 0;
                await s.saveCharacterLibrary(library);
                check(writes.includes(body + active.uuid), 'An oversized card was retained for no-op detection');
                active.extension.text = 'small';
                await s.saveCharacterLibrary(library);
                s.setWritesPaused(true);
                s.setWritesPaused(false);
                writes.length = 0;
                await s.saveCharacterLibrary(library);
                check(writes.includes(body + active.uuid), 'Stale maintenance epoch skipped a required save');
                const medium = cards.slice(1, 4).map((card, i) => ({
                    ...card, extension: { text: '字'.repeat(800000), index: i }
                }));
                const batch = [(await s.readCharacterDirectory())[0], ...medium, ...directory.slice(4)];
                await s.saveCharacterLibrary(batch);
                writes.length = 0;
                await s.saveCharacterLibrary(batch);
                check(writes.filter(k => k.startsWith(body)).join() === body + medium[0].uuid,
                    'Aggregate byte budget should evict only the oldest of three medium records');
            }
            await s.setScopedStoredValue('chat', active.uuid, [{ id: 'line', role: 'assistant', content: '聊天正文' }]);
            window.__state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __state.characters = await s.readCharacterDirectory();
            __state.showUserSetupModal = false;
            window.AndroidBridge = { isNativeApp: () => true, saveFile: data => {
                window.__exported = new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0)));
            } };
            return result;
        }, measure);
        for (const mode of ['chat', 'ui', 'json']) {
            await page.evaluate(mode => {
                window.__exported = '';
                __cardIoReads.length = 0;
                __state.openCharacterExportModal(0);
                __state.confirmCharacterExport(mode === 'json' ? 'json' : 'chat');
                if (mode !== 'json') {
                    const panel = document.querySelector('#rphub-chat-export-panel');
                    panel.querySelector('[data-key="uiVariables"]').checked = mode === 'ui';
                    panel.querySelector('[data-act="ok"]').click();
                }
            }, mode);
            await page.waitForFunction(() => !!window.__exported, null, { timeout: 8000 });
            const { text, reads } = await page.evaluate(() => ({ text: __exported, reads: __cardIoReads }));
            report[mode + 'Reads'] = reads;
            if (mode === 'json') {
                const { data } = JSON.parse(text);
                assert.equal(data.name, '角色0');
                assert.equal(data.first_mes, '开场白');
                assert.equal(data.uiTemplates[0].htmlTemplate, '<div>模板</div>');
            } else {
                const [manifest, main] = text.split('\n').map(line => JSON.parse(line));
                assert.equal(main.messages[0].content, '聊天正文');
                if (mode === 'ui') assert.ok(manifest.uiVariables.templates.some(t => t.id === 'ui-0' && t.currentVariableState.level === 2));
                else assert.equal(manifest.uiVariables, undefined);
            }
        }
        assert.deepEqual(errors, []);
        console.log(JSON.stringify(report));
        if (!measure) {
            const favorite = await page.evaluate(async () => {
                const s = RPHubStorage;
                __state.characters[0] = await s.readCharacter(__state.characters[0], { forSession: true });
                const before = __state.characters[0];
                __cardIoWrites.length = 0;
                __state.toggleCharacterFavorite(0);
                await s.touchCharacterLastPlayed('nonexistent', 1); // wait for the library write queue
                const unfavorited = !(await s.readCharacterDirectory())[0].favoriteAt;
                __state.toggleCharacterFavorite(0);
                await s.touchCharacterLastPlayed('nonexistent', 1);
                const favorited = (await s.readCharacterDirectory())[0].favoriteAt > 33;
                return { unfavorited, favorited, writes: __cardIoWrites.filter(k => k.startsWith('__rp_card')),
                    retained: before === __state.characters[0] };
            });
            assert.deepEqual(favorite, { unfavorited: true, favorited: true, writes: [], retained: true });
            assert.equal(report.unchangedBodyWrites, 0);
            assert.equal(report.unchangedBodyReads, 0);
            assert.equal(report.unchangedMirrorChunks, 0);
            assert.equal(report.directoryWrites, 1);
            assert.equal(report.directorySnapshots, 0);
            assert.ok(report.fullLibraryPeakReads <= 2);
            assert.deepEqual(report.chatReads, []);
            assert.deepEqual(report.uiReads, ['body']);
            assert.deepEqual(report.jsonReads, ['body']);
        }
    } finally { await context.close(); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
