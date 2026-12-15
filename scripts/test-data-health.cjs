const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'web/assets/js/data-health.js'), 'utf8');
let maxStringPiece = 0;
const sandbox = { window: {}, ArrayBuffer, Uint8Array, Date, setTimeout,
    JSON: { stringify(value) {
        assert.ok(value === null || typeof value !== 'object', 'health must not serialize whole objects');
        if (typeof value === 'string') { maxStringPiece = Math.max(maxStringPiece, value.length); assert.ok(value.length <= 8192); }
        return JSON.stringify(value);
    } } };
vm.createContext(sandbox); vm.runInContext(source, sandbox);
const health = sandbox.window.RPDataHealth;
const unwrap = (value, seen = new WeakMap()) => {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return value.toISOString();
    if (ArrayBuffer.isView(value)) return Array.from(value);
    if (value instanceof ArrayBuffer) return Array.from(new Uint8Array(value));
    const result = Array.isArray(value) ? [] : {}; seen.set(value, result);
    for (const key of Object.keys(value)) {
        const item = value[key];
        if (!Array.isArray(value) && (item === undefined || typeof item === 'function')) continue;
        result[key] = unwrap(item, seen) ?? (Array.isArray(value) && item === undefined ? null : item);
    }
    return result;
};
const size = value => Buffer.byteLength(JSON.stringify(unwrap(value ?? null)));
const contextSource = fs.readFileSync(path.join(root, 'web/assets/js/data-services.js'), 'utf8');
const start = contextSource.indexOf('    const buildTurnIndex = (messages) => {');
const end = contextSource.indexOf('\n    window.RPHubContextUtils =', start);
assert.ok(start > 0 && end > start);
const turnContext = {}; vm.createContext(turnContext);
vm.runInContext(contextSource.slice(start, end) + ';globalThis.build = buildTurnIndex;', turnContext);
const turnIndex = turnContext.build;

const fixtures = [null, undefined, true, false, 0, -0, NaN, Infinity, '中文😀', '\\"\b\f\n\r\t\u0000\ud800',
    'x'.repeat(8191) + '😀' + '中'.repeat(200000) + '\udfff',
    { unknown: { string: '保留', a: undefined, bool: false }, date: new Date('2026-12-15T00:00:00Z'),
        bytes: new Uint8Array([1, 2, 255]), raw: new Uint8Array([3, 4]).buffer, numbers: [NaN, Infinity, undefined],
        func() {}, '引号"和换行\n😀': '没有整体复制' },
    [new Float32Array([1, 2, 3]), new DataView(new Uint8Array([3, 4]).buffer)],
    { toJSON() { return { changed: true }; }, original: 'unwrap keeps data fields' }];
for (const fixture of fixtures) assert.equal(health.measure(fixture), size(fixture));
const cycle = {}; cycle.self = cycle;
assert.throws(() => health.measure(cycle), /结构异常/);
assert.throws(() => health.measure(new Date('invalid')), /Invalid time/);

const dataUrl = 'data:image/png;base64,QUJD+/==';
const cards = [
    { uuid: 'live', name: '第一张', avatar: dataUrl, unknown: { key: '扩展保留' },
        uiTemplates: [{ id: 'a', html: '模板😀', variableState: { x: 1 } }, { id: 'b', html: '模板😀', variableState: { x: 1 } }] },
    { uuid: 'other', name: '第二张', avatar: dataUrl, description: 'x'.repeat(8191) + '😀中'.repeat(40000),
        uiTemplates: [{ id: 'c', html: '不同模板' }] }
];
const globalTemplates = [{ id: 1, html: dataUrl, unknown: 5 }, { id: 2, html: dataUrl, unknown: 5 }];
const messages = [
    { role: 'assistant', renderedContent: '开场缓存' },
    { role: 'user', content: '第一问' },
    { role: 'assistant', renderedContent: '第一轮a', uiTemplateBlocks: { top: ['保留范围测试'] } },
    { role: 'assistant', renderedContent: '第一轮b' },
    { role: 'system', content: '中间非会话消息' },
    { role: 'user', content: '第二问', _preventContextMerge: true },
    { role: 'user', content: '替换pending', _preventContextMerge: true },
    { role: 'system' },
    { role: 'assistant', renderedContent: '第二轮a' },
    { role: 'assistant', renderedContent: '不配对', _preventContextMerge: true },
    { role: 'user', content: '第三问' },
    { role: 'assistant', renderedContent: '第三轮a' },
    { role: 'user', content: '未完成的末尾问' }
];
const logicalKey = key => key.replace(/^rp_hub_/, '');
const includeEntry = entry => !/^(auto_backup_(?!config)|memories_)/.test(logicalKey(entry.key));
const slimEntry = entry => {
    const key = logicalKey(entry.key);
    if (key.startsWith('chat_') && Array.isArray(entry.value)) return { ...entry, value: entry.value.map(message => {
        if (!message?.uiTemplateBlocks) return message;
        const { uiTemplateBlocks, ...rest } = message; return rest;
    }) };
    return entry;
};
const bucketOf = key => key.startsWith('chat_') ? '聊天' : key === 'characters' ? '角色卡' : '其他';
const plain = [
    { key: 'rp_hub_characters', value: cards },
    { key: 'rp_hub_chat_live__branch__main', value: messages },
    { key: 'rp_hub_chat_missing__branch__fork', value: [{ role: 'assistant', renderedContent: '孤立缓存' }] },
    { key: 'rp_hub_classic_memories_live', value: [{ id: 'm1', content: '未知字段', unknown: ['保留', 2] }, { id: 'm2' }] },
    { key: 'rp_hub_global_ui_templates', value: globalTemplates },
    { key: 'rp_hub_token_usage_history', value: [{ n: 4 }, { n: 3 }, { n: 2 }, { n: 1 }] },
    { key: 'rp_hub_auto_backup_20250101', value: { old: '历史快照保留识别' } },
    { key: 'rp_hub_memories_legacy', value: [{ old: true }] },
    { key: 'rp_hub_auto_backup_config', value: { enabled: true } }
];

// Reference uses the previous scan's full-value definitions, independent of the streaming reducer.
function reference(entries, keepFloors) {
    const r = { totalBytes: 0, backupTotalBytes: 0, backupCount: 0, duplicateUiCount: 0, duplicateUiBytes: 0,
        oldUiCacheCount: 0, oldUiCacheBytes: 0, orphanChatCount: 0, orphanChatBytes: 0,
        legacyBackupCount: 0, legacyBackupBytes: 0, duplicateUiTargets: [], oldUiCacheKeys: [], orphanChatKeys: [],
        legacyBackupKeys: [], characterSizes: [], buckets: {}, images: {}, items: [] };
    const duplicate = templates => {
        const seen = new Set(); let count = 0, bytes = 0;
        for (const template of templates || []) {
            const signature = JSON.stringify({ ...(template && typeof template === 'object' ? template : {}), id: undefined });
            if (seen.has(signature)) { count++; bytes += size(template); } else seen.add(signature);
        }
        return { count, bytes };
    };
    for (const entry of entries) {
        const logical = logicalKey(entry.key), value = unwrap(entry.value);
        r.totalBytes += size(value);
        const note = (templates, target) => { const d = duplicate(templates); if (d.count) { r.duplicateUiCount += d.count; r.duplicateUiBytes += d.bytes; r.duplicateUiTargets.push(target); } };
        if (logical === 'characters') value.forEach(card => note(card.uiTemplates, card.name));
        if (logical === 'global_ui_templates') note(value, '全局 UI 模板');
        if (logical.startsWith('chat_') && Array.isArray(value)) {
            const turns = turnIndex(value).turns, first = Math.max(1, turns.length - keepFloors + 1), kept = new Set();
            turns.filter(turn => turn.turn >= first).forEach(turn => turn.indexes.forEach(i => kept.add(i)));
            let old = 0;
            value.forEach((message, i) => { if (!kept.has(i) && message.role === 'assistant' && message.renderedContent?.length) {
                old++; r.oldUiCacheBytes += size(message.renderedContent);
            } });
            if (old) { r.oldUiCacheCount += old; r.oldUiCacheKeys.push(entry.key); }
            const owner = logical.slice(5).split('__branch__')[0];
            if (!['live', 'other'].includes(owner)) { r.orphanChatCount++; r.orphanChatBytes += size(value); r.orphanChatKeys.push(entry.key); }
        }
        if (logical === 'characters' || logical === 'global_ui_templates') {
            for (const text of JSON.stringify(value).match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g) || []) {
                let hash = 2166136261; for (const ch of text) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
                const key = text.length + ':' + hash.toString(36); r.images[key] ||= { count: 0, sampleLength: text.length }; r.images[key].count++;
            }
        }
        if (logical === 'token_usage_history' && value.length > 2) r.items.push({ id: 'token-usage', bytes: size(value.slice(2)), count: value.length - 2 });
        if (logical.startsWith('auto_backup_') && logical !== 'auto_backup_config') {
            r.legacyBackupCount++; r.legacyBackupBytes += size(value); r.legacyBackupKeys.push(logical);
        }
        if (!includeEntry(entry)) continue;
        const slim = slimEntry({ key: entry.key, value }), bytes = size(slim) + 1, bucket = bucketOf(logical);
        r.backupTotalBytes += bytes; r.backupCount++; r.buckets[bucket] ||= { bytes: 0, entries: 0 };
        r.buckets[bucket].bytes += bytes; r.buckets[bucket].entries++;
        if (logical === 'characters') for (const card of slim.value) r.characterSizes.push({ name: card.name, bytes: size(card), avatarBytes: Buffer.byteLength(card.avatar || '') });
    }
    return r;
}
const comparable = result => {
    const r = {};
    for (const key of ['totalBytes','backupTotalBytes','backupCount','duplicateUiCount','duplicateUiBytes','oldUiCacheCount','oldUiCacheBytes',
        'orphanChatCount','orphanChatBytes','legacyBackupCount','legacyBackupBytes','duplicateUiTargets','oldUiCacheKeys','orphanChatKeys','legacyBackupKeys','characterSizes']) r[key] = result[key];
    r.buckets = Object.fromEntries(result.bucketStat); r.images = Object.fromEntries(result.imageDataUrls);
    r.items = result.items.map(({ id, bytes, count }) => ({ id, bytes, count }));
    return JSON.parse(JSON.stringify(r));
};

async function browserStorage() {
    const { chromium } = require('./playwright.cjs');
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage();
        await page.route('**/*', route => route.fulfill({ body: '<!doctype html><body></body>', contentType: 'text/html' }));
        await page.goto('https://sta1n156.github.io/RP-Hub/health-test');
        for (const file of ['assets/vendor/vue.global.prod.js', 'assets/js/stream-import.js'])
            await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'web', file), 'utf8') });
        await page.addScriptTag({ content: contextSource.split('// --- Shared summary memory utilities ---')[0] });
        await page.addScriptTag({ content: source });
        const result = await page.evaluate(async () => {
            const storage = RPHubStorage;
            const pad = '中文😀'.repeat(22000);
            const messages = Array.from({ length: 80 }, (_, i) => ({ id: 'm-' + i, role: i % 2 ? 'assistant' : 'user',
                content: pad + i, ...(i % 2 ? { renderedContent: '缓存' + i } : {}), unknown: { index: i } }));
            await storage.setStoredValue('chat_bound', messages);
            await storage.saveCharacterLibrary([{ uuid: 'bound', name: '逐卡读取', avatar: '', uiTemplates: [] }]);
            const db = storage.getMainDb();
            const rawHeader = async () => new Promise((resolve, reject) => {
                const request = db.transaction('store', 'readonly').objectStore('store').get('rp_hub_chat_bound');
                request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
            });
            const before = await rawHeader();
            if (!(before.parts > 1)) throw new Error('fixture did not produce multiple chat parts');
            const get = IDBObjectStore.prototype.get, flat = Array.prototype.flat;
            const perTransaction = new WeakMap();
            let maximumPartsPerTransaction = 0, failed = false, fault = false, chunksRead = 0;
            const context = [];
            IDBObjectStore.prototype.get = function (key) {
                if (String(key).startsWith('__rp_chat__:')) {
                    if (fault) throw new DOMException('Injected readonly failure', 'AbortError');
                    chunksRead++;
                    const n = (perTransaction.get(this.transaction) || 0) + 1;
                    perTransaction.set(this.transaction, n); maximumPartsPerTransaction = Math.max(maximumPartsPerTransaction, n);
                }
                return get.apply(this, arguments);
            };
            Array.prototype.flat = () => { throw new Error('health must not join whole histories'); };
            let report;
            const scan = () => RPDataHealth.scan({ entries: storage.iterateStoredEntries(db, false, () => true, {
                backupParts: true, onRead: info => context.push(info)
            }), readCharacter: storage.readCharacter, activeOwners: new Set(['bound']), keepFloors: 3 });
            try {
                report = await scan();
                fault = true;
                try { await scan(); } catch (error) { failed = error.name === 'AbortError'; }
            } finally { IDBObjectStore.prototype.get = get; Array.prototype.flat = flat; }
            const after = await rawHeader();
            return { parts: before.parts, maximumPartsPerTransaction, chunksRead, failed,
                unchanged: JSON.stringify(before) === JSON.stringify(after), oldCacheCount: report.oldUiCacheCount,
                expectedOldCacheCount: 40 - 3, chunkContext: context.filter(info => info.part !== null).length };
        });
        assert.ok(result.parts > 1);
        assert.equal(result.maximumPartsPerTransaction, 1, 'read only one chat part per transaction');
        assert.equal(result.chunksRead, result.parts);
        assert.equal(result.failed, true, 'read failure reaches the caller');
        assert.equal(result.unchanged, true, 'health and its failure must not change the source directory');
        assert.equal(result.oldCacheCount, result.expectedOldCacheCount);
        assert.ok(result.chunkContext >= result.parts);
        console.log('PASS: real IndexedDB parts stay bounded, do not flatten histories, retain readonly error context and preserve source on AbortError');
    } finally { await browser.close(); }
}

(async () => {
    for (const keepFloors of [1, 2, 3, 20]) {
        let active = 0, maxActive = 0, reads = 0, groupReads = 0;
        const entries = async function* () {
            for (const entry of plain) {
                if (entry.key === 'rp_hub_characters') yield { key: entry.key, value: { rphubCardLibrary: 1, cards: cards.map((card, i) => ({ index: i })) } };
                else if (entry.key === 'rp_hub_chat_live__branch__main' || entry.key === 'rp_hub_classic_memories_live') yield {
                    key: entry.key, backupParts: async function* () {
                        for (let i = 0; i < entry.value.length; i += 3) { groupReads++; yield entry.value.slice(i, i + 3); }
                    }
                };
                else yield entry;
            }
        };
        const result = await health.scan({ entries: entries(), keepFloors, logicalKey, includeEntry, slimEntry, tokenUsageLimit: 2,
            bucketOf, activeOwners: new Set(['live', 'other']), readCharacter: async stub => {
                active++; maxActive = Math.max(maxActive, active); await Promise.resolve(); active--; reads++; return cards[stub.index];
            } });
        assert.deepEqual(comparable(result), reference(plain, keepFloors));
        assert.equal(reads, cards.length); assert.equal(maxActive, 1); assert.ok(groupReads > 4);
    }
    // Old array-format cards are supported without converting or rewriting the original record.
    const legacy = await health.scan({ entries: plain, logicalKey, includeEntry, slimEntry, keepFloors: 2,
        readCharacter: card => card, activeOwners: new Set(['live','other']), tokenUsageLimit: 2, bucketOf });
    assert.deepEqual(comparable(legacy), reference(plain, 2));
    const sourceBefore = JSON.stringify(plain);
    await assert.rejects(health.scan({ entries: [{ key: 'rp_hub_chat_bad', backupParts: async function* () { yield new Array(2); } }] }), /缺项/);
    await assert.rejects(health.scan({ entries: [{ key: 'rp_hub_chat_bad', backupParts: async function* () { yield []; throw new Error('StorageConflictError'); } }] }), /StorageConflictError/);
    assert.equal(JSON.stringify(plain), sourceBefore);
    assert.ok(maxStringPiece <= 8192);
    console.log('PASS: bounded JSON sizing, Unicode, legacy cards, cross-part turn retention, exact template/image reports, scopes and source preservation');
    if (process.argv.includes('--browser')) await browserStorage();
})().catch(error => { console.error(error); process.exitCode = 1; });
