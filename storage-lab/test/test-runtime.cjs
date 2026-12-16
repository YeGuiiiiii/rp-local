// Actual RP web service and v8 exporter, isolated synthetic data. The JVM bridge
// here includes Edge, Playwright and pipe overhead; these are not phone timings.
const assert = require('node:assert/strict');

// This helper runs in the page, on both the original and candidate APK. Discover
// the one lab port with an untimed source query, not by counting unrelated window
// traffic. The desktop harness also uses a second JS port for its native end.
async function installTimer() {
    if (window !== top || location.origin !== 'https://storage-lab.invalid') throw Error('Not a lab page');
    const proto = MessagePort.prototype, send = proto.postMessage;
    let labPort;
    try {
        proto.postMessage = function (text, ...args) {
            if (text === '{"op":"source"}') labPort = this;
            return send.call(this, text, ...args);
        };
        await RPLab.current();
    } finally { proto.postMessage = send; }
    if (!labPort) throw Error('Lab bridge not found');
    const utf8 = new TextEncoder();
    const round = n => Number(n.toFixed(2));
    // UTF-8 application messages, including JSON/Base64; excludes OS transport
    // overhead. Do not retain or report keys, arguments, frames or response text.
    const size = text => typeof text === 'string' ? (/[^\x00-\x7f]/.test(text) ? utf8.encode(text).length : text.length)
        : text?.byteLength || 0;
    const names = new Set(['source', 'select', 'staging', 'begin', 'commit', 'rollback', 'keys',
        'count', 'get', 'read', 'readBatch', 'getBatch', 'readMore', 'readKeys', 'fetch',
        'put', 'append', 'seal', 'delete']);
    const opName = text => {
        if (typeof text !== 'string') return 'binary';
        if (text.startsWith(':')) return 'append';
        if (text.startsWith('~')) return 'writeWindow';
        const name = /"op":"([A-Za-z]+)"/.exec(text.slice(0, 96))?.[1];
        return names.has(name) ? name : 'other';
    };
    window.__labTime = async (work, clear = false) => {
        const db = window.RPHubStorage?.getMainDb();
        await db?.idle?.();
        if (clear) await db?.clearReadCache?.();
        const before = { ...db?.readStats?.() };
        const sample = { roundTrips: 0, toNativeBytes: 0, toWebBytes: 0, op: {} };
        let sent = 0;
        // Some WebViews run the bridge's promise continuations before dispatching
        // the next event listener. Count in the actual handler, before it resumes
        // the transaction; otherwise the final reply can fall outside the sample.
        const receive = labPort.onmessage;
        if (typeof receive !== 'function') throw Error('Lab bridge receiver not found');
        try {
            labPort.onmessage = function (event) {
                if (sample.roundTrips < sent) {
                    sample.roundTrips++;
                    sample.toWebBytes += size(event.data);
                }
                return receive.call(this, event);
            };
            proto.postMessage = function (text, ...args) {
                if (this === labPort) {
                    const op = opName(text);
                    sample.op[op] = (sample.op[op] || 0) + 1;
                    sample.toNativeBytes += size(text);
                    sent++;
                }
                return send.call(this, text, ...args);
            };
            const started = performance.now();
            const value = await work();
            await db?.idle?.();
            sample.ms = round(performance.now() - started);
            if (sent !== sample.roundTrips) throw Error(`Incomplete lab bridge measurement: ${sent} sent, ${sample.roundTrips} received`);
            const after = db?.readStats?.();
            if (after) {
                sample.debug = {};
                for (const key of ['decodedBytes', 'decodedMs', 'hashMs', 'cacheHits', 'bridgeMs']) {
                    if (Number.isFinite(after[key]) && Number.isFinite(before[key]))
                        sample.debug[key] = round(after[key] - before[key]);
                }
            }
            return { value, sample };
        } finally {
            proto.postMessage = send;
            labPort.onmessage = receive;
        }
    };
}

async function migrate(direction) {
    const { value, sample } = await window.__labTime(() => RPLabMigration[direction]());
    if (!sample.roundTrips || !sample.toNativeBytes || !sample.toWebBytes) throw Error('Missing migration evidence');
    return { ...value, transfer: sample };
}

async function seed() {
    const s = RPHubStorage;
    const png = document.createElement('canvas').toDataURL();
    const bytes = Uint8Array.from(atob(png.split(',')[1]), c => c.charCodeAt(0));
    const cover = RPHubCardUtils.injectPngTextChunk(bytes, 'fixture', 'a'.repeat(130000));
    const avatar = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([cover], { type: 'image/png' }));
    });
    const card = { uuid: 'lab', name: '实验角色', avatar, first_mes: '开场白', createdAt: 1700000000000,
        worldInfo: [{ comment: '城门', content: '向北' }], regexScripts: [],
        uiTemplates: [{ id: 'panel', name: '面板', htmlTemplate: '<div>模板</div>', variableState: { value: 7 } }],
        extension: { nested: [true, null, '🪻'], text: '原卡扩展'.repeat(12000) } };
    await s.saveCharacterLibrary([card]);
    const rows = Array.from({ length: 576 }, (_, i) => ({
        id: 'row-' + i, role: i % 2 ? 'user' : 'assistant', content: '原始楼层-' + i,
        extra: { nested: [i, { media: `rphub://local/${i}` }] },
        ...([2, 348, 574].includes(i) ? { uiTemplateBlocks: {
            bottom: [`<p>面板-${i}-${'层'.repeat(20000)}</p>`], ext: { index: i }
        } } : {})
    }));
    const fork = RPHubStoryBranches.getStoryBranchScopeId('lab', 'side');
    await s.setScopedStoredValue('chat', 'lab', rows);
    await s.setScopedStoredValue('chat', fork, [...rows.slice(0, 3), { id: 'alternate', role: 'user', content: '分支独有' }]);
    await s.setScopedStoredValue('branches', 'lab', { version: 1, activeBranchId: 'main', branches: [
        { id: 'main', name: '主线', floorCount: rows.length },
        { id: 'side', name: '侧线', parentId: 'main', forkFloor: 3, floorCount: 4 }
    ] });
    await s.replaceMemoryScopeList('lab', [1, 2, 3].map(turn => ({
        id: `m-${turn}`, classicMemory: true, turn, no: turn, summary: '记忆-' + turn,
        sourceAssistantText: 'x'.repeat(730000) + turn, extension: { tags: ['旧字段', turn] }
    })));
    await s.replaceMemoryScopeList(fork, [{ id: 'side-memory', turn: 1, summary: '分支记忆' }]);
    await s.setStoredValue('memory_settings', { enabled: false, memoryApiKey: 'synthetic-redaction-test' });
    // The old restore path can leave genuine Blob/Date values in the main store.
    await new Promise((resolve, reject) => {
        const tx = s.getMainDb().transaction('store', 'readwrite');
        tx.objectStore('store').put({ date: new Date(1700000000000), optional: undefined,
            image: new Blob([cover], { type: 'image/png' }) }, 'rp_hub_lab_plugin');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
    });
    const keys = await s.listStorageKeys();
    return { coverBytes: cover.length, separateCover: keys.some(k => k.startsWith('__rp_card_image__:')),
        chatParts: keys.filter(k => k.startsWith('__rp_chat__:')).length,
        memoryParts: keys.filter(k => k.startsWith('__rp_mem__:')).length };
}

async function measure() {
    const s = RPHubStorage, samples = {}, medianMs = {};
    async function time(key, fn, check) {
        const readings = [];
        let result;
        for (let n = 0; n < 6; n++) {
            // First call after page startup, then five consecutive repeats. Clear
            // only the optional lab read cache, never WebView or OS disk caches.
            const { value, sample } = await window.__labTime(fn, n === 0);
            if (!check(value)) throw Error('分页、按需读取或封面与样本不符: ' + key);
            readings.push(sample);
            result = value;
        }
        const [first, ...warm] = readings;
        const median = field => warm.map(item => item[field]).sort((a, b) => a - b)[2];
        medianMs[key] = median('ms');
        samples[key] = { first, warm, medianMs: medianMs[key], medianRoundTrips: median('roundTrips') };
        return result;
    }
    await time('cardAndCover', async () => s.readCharacter((await s.readCharacterDirectory())[0]),
        card => card.avatar.length >= 65536);
    const tail = await time('last20', () => s.readChatPage('lab', { limit: 20 }),
        t => t.start === 556 && t.value.at(-1).id === 'row-575');
    await time('acrossPage', () => s.readChatPage('lab', { start: 255, limit: 2, expected: tail.version }),
        range => range.value.map(row => row.id).join() === 'row-255,row-256');
    await time('historyWindow', () => s.getScopedStoredValue('chat', 'lab', { chatWindow: 20 }),
        rows => rows.length === 576 && s.isPendingChatPanel(rows[2].uiTemplateBlocks));
    await time('deferredMemory', () => s.readMemoryState('lab', { deferChunks: true }),
        memory => memory.length === 3 && memory.deferred);
    return { medianMs, samples };
}

async function verifyAndExport(edited) {
    const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
    const s = RPHubStorage, db = s.getMainDb();
    const check = (ok, text) => { if (!ok) throw Error(text); };
    const digest = async value => {
        const bytes = new TextEncoder().encode(JSON.stringify(value));
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    };
    const fork = 'lab__branch__side';
    const card = await s.readCharacter((await s.readCharacterDirectory())[0]);
    const rows = await s.getScopedStoredValue('chat', 'lab');
    const branches = await s.getScopedStoredValue('branches', 'lab');
    const side = await s.getScopedStoredValue('chat', fork);
    const memories = (await s.readMemoryState('lab')).list;
    const sideMemory = (await s.readMemoryState(fork)).list;
    const plugin = await s.getStoredValue('lab_plugin');
    check(rows.length === 576 && rows[2].content === (edited ? '第三楼已编辑' : '原始楼层-2'), '主线编辑状态错位');
    check(rows.every((r, i) => r.id === `row-${i}` && r.extra.nested[1].media === `rphub://local/${i}`), '楼层扩展或图片引用丢失');
    check([2, 348, 574].every(i => rows[i].uiTemplateBlocks.bottom[0] === `<p>面板-${i}-${'层'.repeat(20000)}</p>`), '楼层面板丢失');
    check(card.extension.nested[2] === '🪻' && card.uiTemplates[0].variableState.value === 7, '角色扩展或模板丢失');
    check(branches.branches[1].parentId === 'main' && side[2].content === '原始楼层-2'
        && side[3].content === '分支独有' && sideMemory[0].summary === '分支记忆', '分支数据不一致');
    check(memories[1].summary === (edited ? '原生更新' : '记忆-2') && memories[2].extension.tags[0] === '旧字段', '记忆回读失败');
    check(plugin.date instanceof Date && plugin.date.getTime() === 1700000000000 && Object.hasOwn(plugin, 'optional')
        && plugin.optional === undefined && plugin.image instanceof Blob && plugin.image.type === 'image/png', '插件值类型变化');

    // Keep the entire 245 manual backup path, substituting only the destination file.
    const oldBridge = window.AndroidBridge, chunks = [];
    let finished = 0;
    window.AndroidBridge = { isNativeApp: () => true, createBackupFileToDownloads: () => 'OK:fixture',
        writeBackupChunk: (_, text) => { chunks.push(Uint8Array.from(atob(text), c => c.charCodeAt(0))); return 'OK'; },
        finishBackupWrite: () => { finished++; return 'OK'; }, abortBackupWrite: () => 'OK' };
    state.backupScope = { chat: true, summary: true, uiRuntime: true, tokenUsage: true, localData: true, secrets: false };
    let transfer;
    try { ({ sample: transfer } = await window.__labTime(() => state.exportAllData())); }
    finally { window.AndroidBridge = oldBridge; }
    const backupMs = transfer.ms;
    check(finished === 1, state.backupTask?.error || '备份未完成');
    const file = new Blob(chunks), raw = JSON.parse(await file.text());
    check(raw.version === 8 && !raw.entries.some(e => e.key.startsWith('__rp_')), '导出格式或分块展开错误');
    const values = new Map(RPBackupFormat.normalizePackage(raw).entries.map(entry => [entry.key, entry.value]));
    check(values.get('rp_hub_memory_settings').memoryApiKey === '', '导出未脱敏');
    check(values.get('rp_hub_lab_plugin').image.__rphub_bin__ === card.avatar.split(',')[1], '备份二进制内容变化');
    const checksum = await digest([card, rows, branches, side, memories, sideMemory]);
    check(await digest([values.get('rp_hub_characters')[0], values.get('rp_hub_chat_lab'), values.get('rp_hub_branches_lab'),
        values.get('rp_hub_chat_' + fork), values.get('rp_hub_classic_memories_lab'),
        values.get('rp_hub_classic_memories_' + fork)]) === checksum, 'v8 回读与当前角色、聊天、分支或记忆不一致');
    await db.idle?.();
    return { sqlite: !!db.isStorageLab, checksum, backupMs, backupBytes: file.size, chunks: chunks.length, transfer };
}

async function edit() {
    const s = RPHubStorage;
    const history = s.bindChatDisplay('lab', await s.getScopedStoredValue('chat', 'lab', { chatWindow: 20 }));
    const before = (await s.readChatBaseline('rp_hub_chat_lab')).directory;
    const oldVersion = before.revision + ':' + before.seq;
    const reveal = start => s.resolveChatPanels('lab', history, { start, end: start + 1, current: () => true, release() {} });
    await reveal(2);
    if (!history[2].uiTemplateBlocks.bottom[0].startsWith('<p>面板-2-')) throw Error('旧楼面板没有恢复');
    history[2].content = '第三楼已编辑';
    const snapshot = s.snapshotChatHistory('lab', history);
    const { sample: transfer } = await window.__labTime(() => s.setScopedStoredValue('chat', 'lab', snapshot, { clone: false }));
    const editMs = transfer.ms;
    const after = (await s.readChatBaseline('rp_hub_chat_lab')).directory;
    if (after.revision !== before.revision || after.seq !== before.seq + 1) throw Error('单楼编辑未走增量保存');
    await reveal(348);
    if (!history[348].uiTemplateBlocks.bottom[0].startsWith('<p>面板-348-')) throw Error('保存后跳楼丢失面板');
    let staleChat;
    try { await s.readChatPage('lab', { start: 0, limit: 3, expected: oldVersion }); }
    catch (e) { staleChat = e.name; }
    const base = await s.readMemoryState('lab');
    const next = base.copyList();
    next[1].summary = '原生更新';
    const result = await s.commitMemoryState(base, next);
    if (result.status !== 'committed') throw result.error || Error('记忆未提交');
    const staleMemory = (await s.commitMemoryState(base, [])).status;
    return { editMs, staleChat, staleMemory, transfer };
}

// Separate sample after the ordinary v8 checks. Test only this disposable lab
// key; never overwrite an existing record. All reads wait for transaction end.
async function mediaProbe() {
    const db = RPHubStorage.getMainDb(), key = '__rp_card_image__:perf';
    if (!db.isStorageLab) throw Error('Media probe requires the isolated SQLite backend');
    function request(write, work) {
        return new Promise((resolve, reject) => {
            const tx = db.transaction('store', write ? 'readwrite' : 'readonly');
            const req = work(tx.objectStore('store'));
            tx.oncomplete = () => resolve(req.result);
            tx.onabort = () => reject(tx.error || Error('Media transaction aborted'));
        });
    }
    const count = () => request(false, store => store.count(key));
    if (await count()) throw Error('The isolated media fixture key already exists');
    const png = document.createElement('canvas').toDataURL();
    const bytes = Uint8Array.from(atob(png.split(',')[1]), c => c.charCodeAt(0));
    const cover = RPHubCardUtils.injectPngTextChunk(bytes, 'fixture', '0123456789abcdef'.repeat(131072));
    const avatar = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([cover], { type: 'image/png' }));
    });
    const payload = { uuid: 'perf', avatar };
    const put = () => request(true, store => store.put(payload, key));
    const get = () => request(false, store => store.get(key));
    const { sample: write } = await window.__labTime(put);
    try {
        const first = await window.__labTime(get, true);
        if (first.value?.avatar !== avatar || !first.sample.roundTrips) throw Error('First media read failed');
        first.value.avatar = ''; // A cached read must return an independent object.
        const repeat = await window.__labTime(get);
        if (repeat.value?.avatar !== avatar) throw Error('Repeated media read failed');
        return { coverBytes: cover.length, dataUrlBytes: avatar.length, write, first: first.sample, repeat: repeat.sample };
    } finally {
        await request(true, store => store.delete(key));
        if (await count()) throw Error('Temporary media fixture still present');
    }
}

module.exports = { seed, installTimer, measure, verifyAndExport, edit, mediaProbe, migrate };
if (require.main === module) require('./browser.cjs').run(async ({ page, home, app, stats, reopen }) => {
    await home();
    await page.evaluate(() => RPLabMigration.initialize());
    await app();
    const fixture = await page.evaluate(seed);
    assert.ok(fixture.separateCover && fixture.coverBytes > 65536 && fixture.chatParts >= 3 && fixture.memoryParts >= 2);
    await page.evaluate(installTimer);
    const { medianMs: idbMedianMs, samples: idbSamples } = await page.evaluate(measure);
    const original = await page.evaluate(verifyAndExport, false);
    assert.equal(original.sqlite, false);
    await home();
    await page.evaluate(installTimer);
    const forward = await page.evaluate(migrate, 'forward');
    await reopen();
    await app();
    await page.evaluate(installTimer);
    const { medianMs: sqliteMedianMs, samples: sqliteSamples } = await page.evaluate(measure);
    const migrated = await page.evaluate(verifyAndExport, false);
    assert.equal(migrated.sqlite, true);
    assert.equal(migrated.checksum, original.checksum);
    const edits = await page.evaluate(edit);
    assert.equal(edits.staleChat, 'StorageConflictError');
    assert.equal(edits.staleMemory, 'conflict');
    const changed = await page.evaluate(verifyAndExport, true);
    assert.notEqual(changed.checksum, original.checksum);
    const media = await page.evaluate(mediaProbe);
    assert.ok(media.coverBytes > 2 * 1024 * 1024);
    await home();
    await page.evaluate(installTimer);
    const back = await page.evaluate(migrate, 'back');
    await reopen();
    await app();
    await page.evaluate(installTimer);
    const returned = await page.evaluate(verifyAndExport, true);
    assert.equal(returned.sqlite, false);
    assert.equal(returned.checksum, changed.checksum);
    // browser.cjs supplies only the database port. With the temporary Android
    // writer gone, the lab must reject export instead of claiming a download.
    const missingFilePort = await page.evaluate(async () => {
        const view = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        if (window.AndroidBridge || window.RPLabFiles) throw Error('Expected no lab file writer');
        const panel = view.streamImportPanel;
        panel.close();
        await Vue.nextTick();
        await view.exportAllData();
        const { active, error, percent, locked } = view.backupTask;
        if (!active || !error.includes('下载目录') || percent === 100) throw Error('Missing file port did not fail visibly');
        if (locked || view.isExportingAllData || RPStorageOperations.current()) throw Error('Export lock leaked');
        const { operation, stage, kind } = RPStorageOperations.diagnostics().at(-1);
        panel.close();
        await Vue.nextTick();
        if (panel.isOpen) throw Error('Failed export dialog cannot be dismissed');
        return { operation, stage, kind };
    });
    assert.deepEqual(missingFilePort, { operation: 'export', stage: 'create-output', kind: 'output' });
    // A writer-backed retry must still read and export the entire edited archive.
    const retried = await page.evaluate(verifyAndExport, true);
    assert.equal(retried.checksum, returned.checksum);
    assert.ok((stats.op.append > 0 || stats.op.writeWindow > 0)
        && (stats.op.read > 0 || stats.op.readBatch > 0) && stats.maxFrame <= 49152);
    console.log(JSON.stringify({ fixture, forward, back, idbMedianMs, sqliteMedianMs, original, migrated, edits, changed,
        returned, missingFilePort, media, idbSamples, sqliteSamples, stats }));
});
