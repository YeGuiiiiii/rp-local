// Real IndexedDB, synthetic histories, no external requests. Pass the old web tree and --measure to compare.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv.slice(2).find(x => !x.startsWith('--')) || path.join(__dirname, '../web'));
const measure = process.argv.includes('--measure');
const site = 'https://sta1n156.github.io/RP-Hub/';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        await context.addInitScript(installFiles, { persistFiles: false });
        let sent;
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin === 'https://chat.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization',
                    'access-control-allow-methods': 'GET, POST, OPTIONS' };
                if (route.request().method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (!url.pathname.endsWith('/chat/completions')) return route.abort();
                sent = JSON.stringify(route.request().postDataJSON().messages);
                return route.fulfill({ headers, contentType: 'text/event-stream',
                    body: 'data: {"choices":[{"delta":{"content":"分页后的回复"}}]}\n\ndata: [DONE]\n\n' });
            }
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            if (!measure && file === path.join(web, 'assets/js/app.js')) {
                const source = fs.readFileSync(file, 'utf8');
                const marker = '        const uiSnapshotPreferenceKey = ';
                assert.ok(source.includes(marker));
                return route.fulfill({ contentType: 'application/javascript',
                    body: source.replace(marker, '        window.saveChatForTest = saveChatHistoryNow;\n' + marker) });
            }
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.text().includes('[聊天] 历史面板读取失败')) errors.push(m.text()); });
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const report = await page.evaluate(async measure => {
            window.s = RPHubStorage;
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.closeAnnouncement();
            qa.memorySettings.enabled = false;
            const proto = IDBObjectStore.prototype, { get, put } = proto;
            const key = 'rp_hub_chat_paged';
            const chunk = k => String(k).startsWith('__rp_chat__:');
            window.reset = () => { window.io = { gets: 0, parts: [], peak: 0, writes: 0, changed: [], dirs: 0, puts: 0 }; };
            let active = 0;
            proto.get = function (k) {
                const req = get.call(this, k);
                if (chunk(k)) {
                    io.gets++;
                    io.parts.push([Number(k.split(':').at(-1)), this.transaction.mode]);
                    io.peak = Math.max(io.peak, ++active);
                    req.addEventListener('success', () => --active);
                }
                return req;
            };
            proto.put = function (v, k) {
                io.puts++;
                if (chunk(k)) { io.writes++; io.changed.push(Number(k.split(':').at(-1))); }
                if (k === key) io.dirs++;
                return put.call(this, v, k);
            };
            reset();
            const cards = ['paged', 'other'].map(uuid => ({ uuid, name: uuid, first_mes: '开场白', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await s.setStoredValue('characters', cards);
            qa.characters = await s.readCharacterDirectory();
            window.panel = i => '<p>面板-' + i + '-' + '正文'.repeat(i === 0 ? 263000 : 24000) + '</p>';
            const rows = Array.from({ length: 400 }, (_, i) => ({
                id: 'line-' + i, role: i % 2 ? 'user' : 'assistant', content: i === 2 ? '旧楼索引唯一词' : '楼层 ' + i,
                isSelf: Boolean(i % 2), shouldAnimate: true,
                extra: { nested: [i, { media: 'rphub://local/' + i }] },
                ...(i % 2 ? {} : { uiTemplateBlocks: { bottom: [panel(i)], ext: { color: '青', code: i } } })
            }));
            window.total = rows.length;
            await s.setScopedStoredValue('chat', 'paged', rows);
            const { directory } = await s.readChatBaseline(key);
            reset();
            await s.setScopedStoredValue('chat', 'paged', rows);
            const noop = io;
            reset();
            await qa.selectCharacter(0);
            const resident = () => qa.chatHistory.filter(r => typeof r.uiTemplateBlocks?.bottom?.[0] === 'string').length;
            const result = { parts: directory.parts, noop, opening: io, resident: resident(), total: qa.chatHistory.length };
            if (measure) return result;
            reset();
            const tail = await s.readChatPage('paged', { limit: 3 });
            result.tail = [io.gets, tail.total, tail.start, ...tail.value.map(row => row.id)];
            reset();
            const crossing = await s.readChatPage('paged', { start: directory.sizes[0] - 1, limit: 2, expected: tail.version });
            result.crossing = [io.gets, JSON.stringify(crossing.value) === JSON.stringify(rows.slice(crossing.start, crossing.start + 2))];
            return result;
        }, measure);
        console.log(JSON.stringify(report));
        // The list first shows 20 rows and then grows, reading one more page. Count reads only after that.
        const readsSettled = () => page.evaluate(async () => {
            for (let seen = -1, since = performance.now(); performance.now() - since < 500;) {
                if (io.gets !== seen) { seen = io.gets; since = performance.now(); }
                await new Promise(resolve => setTimeout(resolve, 30));
            }
        });
        assert.equal(report.total, 400);
        if (measure) return;
        assert.ok(report.parts >= 4);
        assert.equal(report.noop.puts, 0, 'unchanged save wrote a chunk, directory or mirror revision');
        assert.equal(report.opening.peak, 1);
        assert.equal(report.resident, 10);
        assert.deepEqual(report.tail, [1, 400, 397, 'line-397', 'line-398', 'line-399']);
        assert.deepEqual(report.crossing, [2, true]);
        await page.evaluate(() => { reset(); qa.chatFind.open(); qa.chatFind.query = '旧楼索引唯一词'; });
        await page.waitForFunction(() => !qa.chatFind.busy && qa.chatFind.hits.length === 1);
        await page.evaluate(() => qa.chatFind.locate(0));
        await page.waitForFunction(() => qa.chatHistory[2].uiTemplateBlocks.bottom[0] === panel(2));
        assert.deepEqual(await page.evaluate(() => [qa.chatFind.hits[0].index, io.gets,
            qa.displayedChatMessages.some(m => m.index === 2 && m.msg.uiTemplateBlocks.bottom[0] === panel(2))]), [2, 1, true]);
        // Bring the oversized saved panel itself into view while staying in the search window.
        const large = page.locator('[data-chat-index="0"] .ui-template-render');
        await large.evaluate(node => {
            const box = qa.chatContainer;
            box.scrollTop += node.getBoundingClientRect().top - box.getBoundingClientRect().top - 140;
        });
        await page.waitForFunction(() => document.querySelector('[data-chat-index="0"] .ui-template-render p')?.textContent.startsWith('面板-0-'));
        assert.equal(await large.locator('button[data-rphub-large-chat-ui]').count(), 0);
        await page.evaluate(() => qa.chatFind.close());
        await page.waitForFunction(() => !qa.chatHistory[2].uiTemplateBlocks.bottom[0]);
        await readsSettled();
        const leave = await page.evaluate(async () => {
            reset();
            s.setWritesPaused(true);
            s.setWritesPaused(false);
            await qa.selectCharacter(1);
            return [qa.currentCharacter?.uuid, io.writes, io.dirs, io.gets];
        });
        assert.deepEqual(leave, ['other', 0, 0, 0]);
        await page.evaluate(async () => { await qa.selectCharacter(0); await qa.chatFloor.jump(3); });
        await page.waitForFunction(() => qa.chatHistory[2].uiTemplateBlocks.bottom[0] === panel(2));
        const edited = await page.evaluate(async () => {
            reset();
            qa.editMessage(2);
            qa.chatHistory[2].editMessageContent = '第一段已修改';
            await qa.saveEditMessage(2);
            const first = io;
            reset();
            qa.chatHistory[6].extra.nested[1].media = 'rphub://local/z';
            qa.chatHistory.push({ id: 'new', role: 'assistant', isSelf: false, content: '追加' });
            await qa.saveData();
            const second = io;
            reset();
            const rows = await s.getScopedStoredValue('chat', 'paged');
            await RPLocalStore.flush();
            const index = RPLocalStore.read('个人数据/文件索引.json');
            const dir = RPLocalStore.read(index.rp_hub_chat_paged).value;
            const mirror = dir.sizes.flatMap((_, part) => RPLocalStore.read(index[`__rp_chat__:${dir.revision}:${part}`]).value);
            return { first, second, length: rows.length, text: rows[2].content, appended: rows.at(-1).content,
                mirror: mirror.length === rows.length && rows.every((r, i) => JSON.stringify(r) === JSON.stringify(mirror[i])),
                intact: rows.every((r, i) => i === total || (r.extra.nested[1].media === 'rphub://local/' + (i === 6 ? 'z' : i)
                    && (i % 2 || r.uiTemplateBlocks.bottom[0] === panel(i) && r.uiTemplateBlocks.ext.code === i))) };
        });
        console.log(JSON.stringify(edited));
        assert.equal(edited.length, 401);
        assert.equal(edited.text, '第一段已修改');
        assert.equal(edited.appended, '追加');
        assert.ok(edited.intact);
        assert.ok(edited.mirror, 'file bridge did not retain exact UI panels');
        assert.equal(edited.first.writes, 1);
        assert.deepEqual(edited.first.parts.filter(([, mode]) => mode === 'readwrite'), [[0, 'readwrite']]);
        assert.equal(edited.second.writes, 2);
        await page.evaluate(() => {
            window.AndroidBridge = { isNativeApp: () => true, saveFile: data => {
                const output = new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0)));
                const rows = JSON.parse(output.split('\n')[1]).messages;
                window.exportOK = rows.length === total + 1 && rows[2].content === '第一段已修改'
                    && rows.every((r, i) => i === total || i % 2 || (r.uiTemplateBlocks.bottom[0] === panel(i)
                        && r.uiTemplateBlocks.ext.code === i && r.extra.nested[1].media === 'rphub://local/' + (i === 6 ? 'z' : i)));
            } };
            qa.openCharacterExportModal(0);
            qa.confirmCharacterExport('chat');
            document.querySelector('#rphub-chat-export-panel [data-act="ok"]').click();
        });
        await page.waitForFunction(() => window.exportOK !== undefined);
        assert.equal(await page.evaluate(() => exportOK), true);
        const result = await page.evaluate(async () => {
            const key = 'rp_hub_chat_imported';
            const list = Array.from({ length: 257 }, (_, i) => ({ id: String(i), content: 'A' + i, extra: { v: i } }));
            await s.setScopedStoredValue('chat', 'imported', list, { clone: false });
            const old = await s.readChatPage('imported', { limit: 2 });
            list[0].content = 'B0';
            const captured = s.snapshotChatHistory('imported', list);
            list[0].content = 'C0'; list[2].extra.v = 30;
            await s.setScopedStoredValue('chat', 'imported', captured, { clone: false });
            const stored = await s.getScopedStoredValue('chat', 'imported');
            let stale;
            try { await s.readChatPage('imported', { before: old.start, limit: 2, expected: old.version }); }
            catch (e) { stale = e.name; }
            const db = s.getMainDb();
            const raw = (callback) => new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
                callback(tx.objectStore('store'));
            });
            const dir = (await s.readChatBaseline(key)).directory;
            const legacy = { ...dir };
            delete legacy.edge; delete legacy.sizes;
            await raw(store => store.put(legacy, key));
            const legacyPage = await s.readChatPage('imported', { start: 255, limit: 10 });
            await raw(store => { store.put(dir, key); store.delete('__rp_chat__:' + dir.revision + ':0'); });
            let missing;
            try { await s.readChatPage('imported', { start: 0, limit: 1 }); } catch (e) { missing = e.name; }
            return [old.total, old.start, stored[0].content, stored[2].extra.v, Object.isFrozen(list[0]), Object.isFrozen(list[2].extra),
                stale, legacyPage.value.map(r => r.id), missing];
        });
        assert.deepEqual(result, [257, 255, 'B0', 2, false, false, 'StorageConflictError', ['255', '256'], 'StorageDataError']);
        await page.evaluate(async () => {
            qa.chatFloor.exitWindow();
            await Vue.nextTick();
            await qa.chatFloor.jump(349);
        });
        await page.waitForFunction(() => qa.chatHistory[348].uiTemplateBlocks.bottom[0] === panel(348));
        await readsSettled();
        const branch = await page.evaluate(async () => {
            reset();
            await qa.createStoryBranch(2);
            return [qa.chatHistory.length, qa.chatHistory[2].content, qa.chatHistory[0].uiTemplateBlocks.bottom[0] === panel(0), io.parts];
        });
        assert.deepEqual(branch, [3, '第一段已修改', true, [[0, 'readonly']]]);
        const answer = await page.evaluate(async () => {
            await qa.switchStoryBranch('main');
            Object.assign(qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'fixture', model: 'mock', stream: true, uiTemplateEnabled: false });
            qa.userInput = '继续之前的话题';
            await Vue.nextTick();
            await qa.sendMessage();
            return qa.chatHistory.at(-1).content;
        });
        assert.equal(answer, '分页后的回复');
        for (const text of ['第一段已修改', '楼层 252', '追加', '继续之前的话题']) assert.ok(sent.includes(text), 'model context omitted: ' + text);
        assert.ok(!sent.includes('面板-0-'));
        // Start the jump inside the directory put callback. Its read queues behind the
        // write, while the active view still has the previous page version and offsets.
        const race = await page.evaluate(async () => {
            const proto = IDBObjectStore.prototype, put = proto.put;
            qa.chatHistory[0].extra.nested[0] = 'during-save';
            let jumped = false;
            proto.put = function (v, key) {
                const req = put.call(this, v, key);
                if (!jumped && key === 'rp_hub_chat_paged') {
                    jumped = true;
                    qa.chatFloor.jump(151);
                }
                return req;
            };
            try {
                await s.setScopedStoredValue('chat', 'paged', s.snapshotChatHistory('paged', qa.chatHistory), { clone: false });
            } finally { proto.put = put; }
            return jumped;
        });
        assert.ok(race);
        await page.waitForFunction(() => qa.chatHistory[150].uiTemplateBlocks.bottom[0] === panel(150)
            && qa.displayedChatMessages.some(row => row.index === 150));
        const queued = await page.evaluate(async () => {
            const proto = IDBObjectStore.prototype, put = proto.put;
            const read = async options => (await s.readChatPage('paged', { ...options, limit: 1 })).value[0];
            const saveWhileCommitting = async onNextSave => {
                let attached = false, nextSave;
                proto.put = function (value, key) {
                    const request = put.call(this, value, key);
                    if (!attached && key === 'rp_hub_chat_paged') {
                        attached = true;
                        request.addEventListener('success', () => { nextSave = onNextSave(); }, { once: true });
                    }
                    return request;
                };
                try {
                    const first = await saveChatForTest();
                    if (!nextSave) throw new Error('Second save was not queued before commit completed');
                    return [first, await nextSave];
                } finally { proto.put = put; }
            };
            const history = qa.chatHistory;
            const tail = history.at(-1), original = tail.content;
            const early = history[8], late = history[302];
            history[8] = late;
            history[302] = early;
            tail.content = '前一笔写入';
            const replaced = await saveWhileCommitting(() => {
                tail.content = '排队后的正文';
                return saveChatForTest();
            });
            const moved = [(await read({ start: 8 })).uiTemplateBlocks.bottom[0] === panel(302),
                (await read({ start: 302 })).uiTemplateBlocks.bottom[0] === panel(8)];
            const replacedText = (await read({})).content;

            history[8] = early;
            history[302] = late;
            tail.content = original;
            await saveChatForTest();
            tail.content = '撤回前的正文';
            const reverted = await saveWhileCommitting(() => {
                tail.content = original;
                return saveChatForTest();
            });
            return { replaced, moved, replacedText, reverted, restored: (await read({})).content === original };
        });
        assert.deepEqual(queued, {
            replaced: [true, true], moved: [true, true], replacedText: '排队后的正文',
            reverted: [true, true], restored: true
        });
        const shortening = await page.evaluate(async () => {
            const snapshot = rows => s.snapshotChatHistory('paged', rows);
            const save = payload => s.setScopedStoredValue('chat', 'paged', payload, { clone: false });
            const initial = qa.chatHistory;
            const before = await s.readChatPage('paged', { limit: 1 });
            const stale = snapshot(initial);
            const next = initial.slice(0, -4);
            next[4].content = '两处改动';
            next[200].extra.larger = '扩'.repeat(420000);
            const payload = snapshot(next);
            await save(payload);
            let conflict;
            try { await save(stale); } catch (e) { conflict = e.name; }
            const changed = await s.getScopedStoredValue('chat', 'paged');
            const after = await s.readChatPage('paged', { limit: 1 });
            const short = next.slice(0, 5);
            const proxy = Vue.reactive(short);
            const current = Vue.computed(() => proxy[0].uiTemplateBlocks.bottom[0]);
            const deferred = current.value === null;
            await save(snapshot(short));
            const stored = await s.getScopedStoredValue('chat', 'paged');
            return [initial.length, before.total, conflict, after.total, changed[4].content, changed[200].extra.larger.length,
                changed.every((r, i) => i % 2 || r.uiTemplateBlocks.bottom[0] === panel(i)),
                deferred, current.value === panel(0), stored.length, stored[0].uiTemplateBlocks.bottom[0] === panel(0)];
        });
        assert.deepEqual(shortening, [403, 403, 'StorageConflictError', 399, '两处改动', 420000, true, true, true, 5, true]);
        assert.deepEqual(errors, []);
        console.log('PASS: paged chat IO, old floor search, release, edit, append and jump during commit');
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
