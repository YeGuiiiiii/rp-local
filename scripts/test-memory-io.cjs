// Real IndexedDB, synthetic records. Optional prior web directory prints the 244 comparison.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const baseline = process.argv.includes('--baseline');
const site = 'https://sta1n156.github.io/RP-Hub/';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
        });
        await context.addInitScript(() => {
            localStorage.setItem('rp-local-release-shown', '999999');
            const stats = window.__io = { gets: 0, puts: 0, headers: 0, checks: 0 };
            window.__resetIO = () => { for (const key in stats) stats[key] = 0; };
            for (const method of ['get', 'put', 'count']) {
                const original = IDBObjectStore.prototype[method];
                IDBObjectStore.prototype[method] = function (...args) {
                    const key = args[method === 'put' ? 1 : 0];
                    if (typeof key === 'string' && key.startsWith('__rp_mem__:')) {
                        stats[method === 'get' ? 'gets' : method === 'put' ? 'puts' : 'checks']++;
                    }
                    if (method === 'put' && key === 'rp_hub_classic_memories_io-a') stats.headers++;
                    return original.apply(this, args);
                };
            }
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                __qa.showUserSetupModal = false;
                __qa.closeAnnouncement();
            });
        };
        await page.goto(site);
        await ready();
        const parts = await page.evaluate(async () => {
            const s = RPHubStorage;
            const cards = ['io-a', 'io-b'].map(uuid => ({ uuid, name: uuid, first_mes: '', worldInfo: [], regexScripts: [], uiTemplates: [] }));
            await s.setStoredValue('characters', cards);
            await s.setStoredValue('memory_settings', { enabled: false, mode: 'classic' });
            const chat = [], memories = [];
            for (let turn = 1; turn <= 6; turn++) {
                chat.push({ id: 'u' + turn, role: 'user', content: 'question ' + turn },
                    { id: 'a' + turn, role: 'assistant', content: 'answer ' + turn });
                // Together these exceed the 16 MiB shared cache budget, one item per part.
                memories.push({ id: 'm' + turn, classicMemory: true, turn, no: turn, summary: 'summary ' + turn,
                    sourceUserIds: ['u' + turn], sourceAssistantIds: ['a' + turn],
                    sourceAssistantText: '存'.repeat(1500000) + turn, extension: { nested: ['keep', turn] } });
            }
            // Legacy fields are filled in the runtime view. A clean departure must not rewrite a legacy body.
            delete memories[0].no;
            await s.setScopedStoredValue('chat', 'io-a', chat);
            await s.replaceMemoryScopeList('io-a', memories);
            await s.replaceMemoryScopeList('io-b', [{ id: 'small', turn: 1, classicMemory: true, summary: 'small inline' }]);
            await s.setStoredValue('last_active_char', 0);
            await s.setStoredValue('last_active_char_id', 'io-a');
            return (await s.readStorageKeys(s.getMainDb())).filter(k => k.startsWith('__rp_mem__:')).length;
        });
        assert.equal(parts, 6);
        await page.reload();
        await ready();
        const stats = await page.evaluate(async () => {
            const cold = { ...__io, phase: __qa.classicMemoryLoad.status };
            __resetIO();
            const away = await __qa.selectCharacter(1);
            const leaving = { ...__io, away, inline: __qa.displayedClassicMemories[0]?.summary };
            __resetIO();
            await __qa.selectCharacter(0);
            const again = { ...__io };
            __resetIO();
            __qa.navigateWorkspace('memory');
            const loaded = await Promise.all([__qa.ensureCurrentCharacterMemories(), __qa.ensureCurrentCharacterMemories()]);
            const demand = { ...__io, loaded, count: __qa.memoryStats.activeTotal, legacyNo: __qa.displayedClassicMemories.at(-1).no };
            __qa.navigateWorkspace('chat');
            __resetIO();
            await __qa.selectCharacter(1);
            const clean = { ...__io };
            return { cold, leaving, again, demand, clean };
        });
        console.log('Memory IO', JSON.stringify(stats));
        assert.equal(stats.leaving.away, true);
        assert.equal(stats.leaving.inline, 'small inline');
        assert.deepEqual(stats.demand.loaded, [true, true]);
        assert.deepEqual([stats.demand.count, stats.demand.legacyNo], [6, 7]);
        if (baseline) return;
        assert.equal(stats.cold.phase, 'deferred');
        assert.equal(stats.cold.gets + stats.leaving.gets + stats.again.gets, 0);
        assert.equal(stats.cold.checks, parts);
        assert.equal(stats.demand.gets, parts);
        assert.equal(stats.leaving.puts + stats.leaving.headers + stats.clean.puts + stats.clean.headers, 0);

        const resume = await page.evaluate(async () => {
            await __qa.selectCharacter(0);
            await __qa.ensureCurrentCharacterMemories();
            RPHubStorage.setWritesPaused(true);
            RPHubStorage.setWritesPaused(false);
            __resetIO();
            const away = await __qa.selectCharacter(1);
            return { away, current: __qa.currentCharacter.uuid, writes: __io.puts + __io.headers };
        });
        assert.deepEqual(resume, { away: true, current: 'io-b', writes: 0 }, 'maintenance must not confuse a missing legacy number with an external edit');

        const changes = await page.evaluate(async () => {
            const s = RPHubStorage;
            const current = await s.readMemoryState('io-a');
            const work = current.list;
            work[3].extension.nested[0] = 'changed';
            __resetIO();
            const pending = s.commitMemoryState(current, work);
            work[3].extension.nested[0] = 'late mutation';
            const result = await pending;
            const changed = { ...__io, status: result.status, value: result.state.list[3].extension.nested[0] };
            __resetIO();
            const joint = await s.commitMemoryState(result.state, result.state.list, {
                expected: [{ key: 'rp_hub_io_side', value: undefined }],
                changes: [{ key: 'rp_hub_io_side', operation: 'set', value: 'committed' }]
            });
            const linked = { ...__io, status: joint.status, revisionChanged: joint.state.revision !== result.state.revision,
                extra: await s.getStoredValue('io_side') };
            const stale = await s.verifyMemoryState(result.state);
            const after = await s.readMemoryState('io-a');
            return { changed, linked, stale: stale.status, unknown: after.list.map(m => m.extension.nested[0]), no: after.list[0].no };
        });
        assert.equal(changes.changed.status, 'committed');
        assert.equal(changes.changed.puts, 1);
        assert.equal(changes.changed.gets, 0);
        assert.equal(changes.changed.value, 'changed');
        assert.equal(changes.linked.status, 'committed');
        assert.equal(changes.linked.revisionChanged, true);
        assert.equal(changes.linked.extra, 'committed');
        assert.equal(changes.linked.headers + changes.linked.puts, 0);
        assert.equal(changes.linked.checks, parts);
        assert.equal(changes.linked.gets, 0);
        assert.equal(changes.stale, 'conflict');
        assert.equal(changes.no, undefined);
        assert.deepEqual(changes.unknown, ['keep', 'keep', 'keep', 'changed', 'keep', 'keep']);
        console.log('Memory changes', JSON.stringify(changes));

        const edit = await page.evaluate(async () => {
            await __qa.selectCharacter(0);
            __resetIO();
            __qa.memorySettings.enabled = true;
            __qa.editMessage(11);
            __qa.chatHistory[11].editMessageContent = 'edited';
            await __qa.saveEditMessage(11);
            const gets = __io.gets;
            const state = await RPHubStorage.readMemoryState('io-a');
            const chat = await RPHubStorage.getScopedStoredValue('chat', 'io-a');
            return { gets, remaining: state.list.map(m => m.turn), unknown: state.list[3]?.extension.nested[0], last: chat.at(-1).content };
        });
        assert.deepEqual(edit, { gets: parts, remaining: [1, 2, 3, 4, 5], unknown: 'changed', last: 'edited' });
        const raced = await page.evaluate(async () => {
            __qa.memorySettings.enabled = false;
            await __qa.selectCharacter(1);
            await __qa.selectCharacter(0);
            const s = RPHubStorage;
            let release;
            const blocked = new Promise(resolve => { release = resolve; });
            window.RPHubStorage = { ...s, readMemoryState: async (scope, options) => {
                if (scope === 'io-a') await blocked;
                return s.readMemoryState(scope, options);
            } };
            const reloading = __qa.ensureCurrentCharacterMemories();
            await __qa.selectCharacter(1);
            release();
            const late = await reloading;
            window.RPHubStorage = s;
            return { late, current: __qa.currentCharacter.uuid, summary: __qa.displayedClassicMemories[0].summary };
        });
        assert.deepEqual(raced, { late: false, current: 'io-b', summary: 'small inline' });
        const rollback = await page.evaluate(async () => {
            await __qa.selectCharacter(0);
            const put = IDBObjectStore.prototype.put;
            let injected = false;
            IDBObjectStore.prototype.put = function (value, key) {
                if (!injected && key === 'rp_hub_branches_io-a' && value.activeBranchId !== 'main') {
                    injected = true;
                    throw new DOMException('Fixture: branch metadata write failed', 'QuotaExceededError');
                }
                return put.apply(this, arguments);
            };
            try { await __qa.createStoryBranch(); }
            finally { IDBObjectStore.prototype.put = put; }
            return { injected, phase: __qa.classicMemoryLoad.status, active: __qa.currentStoryBranch.id,
                branches: __qa.storyBranches.length, last: __qa.chatHistory.at(-1).content };
        });
        assert.deepEqual(rollback, { injected: true, phase: 'deferred', active: 'main', branches: 1, last: 'edited' });
        const failures = await page.evaluate(async () => {
            const s = RPHubStorage, phase = __qa.classicMemoryLoad.status;
            // Simulate a missing part only during the chosen read. The fixture remains intact for retry.
            const withoutPart = async (method, action) => {
                const original = IDBObjectStore.prototype[method];
                let blocked = false;
                IDBObjectStore.prototype[method] = function (key) {
                    if (!blocked && typeof key === 'string' && key.startsWith('__rp_mem__:')) {
                        blocked = true;
                        return original.call(this, '__missing_io_test__');
                    }
                    return original.apply(this, arguments);
                };
                try { return await action(); }
                finally { IDBObjectStore.prototype[method] = original; }
            };
            const badHeader = await withoutPart('count', () => s.readMemoryState('io-a', { deferChunks: true })
                .then(() => 'accepted', error => error.name));
            const failed = await withoutPart('get', () => __qa.ensureCurrentCharacterMemories());
            const failPhase = __qa.classicMemoryLoad.status;
            __qa.userInput = 'draft: retry once memory is restored';
            await Vue.nextTick();
            const before = __qa.chatHistory.length;
            await withoutPart('get', async () => {
                __qa.memorySettings.enabled = true;
                await __qa.sendMessage();
            });
            const draft = __qa.userInput, sent = __qa.chatHistory.length !== before;
            const retried = await __qa.ensureCurrentCharacterMemories();
            const after = await s.readMemoryState('io-a');
            const linked = await withoutPart('count', () => s.commitMemoryState(after, after.list, {
                expected: [{ key: 'rp_hub_io_side', value: 'committed' }],
                changes: [{ key: 'rp_hub_io_side', operation: 'set', value: 'recheck' }]
            }));
            return { phase, badHeader, failed, failPhase, draft, sent, retried, remaining: __qa.memoryStats.activeTotal,
                status: linked.status, committed: linked.committed, extra: await s.getStoredValue('io_side') };
        });
        assert.deepEqual(failures, { phase: 'deferred', badHeader: 'StorageDataError', failed: false,
            failPhase: 'error', draft: 'draft: retry once memory is restored', sent: false,
            retried: true, remaining: 5, status: 'committed_unverified', committed: true, extra: 'recheck' });
        const reflow = await page.evaluate(async () => {
            const s = RPHubStorage, name = 'split-after-edit';
            const rows = Array.from({ length: 9 }, (_, i) => ({ id: 'm' + i, summary: '文'.repeat(490000), ext: { n: i } }));
            await s.commitMemoryState(await s.readMemoryState(name), rows);
            const state = await s.readMemoryState(name);
            state.list[0].ext.n = 9;
            state.list[5].summary += '字'.repeat(330000);
            const saved = await s.commitMemoryState(state, state.list);
            const actual = await s.readMemoryState(name);
            return [saved.status, actual.list[0].ext.n, actual.list[5].summary.length, actual.list.length];
        });
        assert.deepEqual(reflow, ['committed', 9, 820000, 9]);
        assert.deepEqual(errors, []);
        console.log('PASS: cold/deferred reads, joined requests, bounded dirty writes, immediate edit, CAS, late switch, branch rollback, missing parts and retry');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
