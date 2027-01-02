'use strict';

// node scripts/test-incremental-chat-memory.cjs [旧版本的 web 目录]
// 用源码中的分块、补录和召回逻辑。内存中的写入队列替代 IndexedDB，向量请求不联网。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function section(text, start, end) {
    const from = text.indexOf(start), to = text.indexOf(end, from);
    assert.ok(from >= 0 && to > from, '找不到 ' + start);
    return text.slice(from, to);
}

function load(web) {
    const read = file => fs.readFileSync(path.join(web, 'assets', file), 'utf8');
    const Vue = vm.compileFunction(read('vendor/vue.global.prod.js') + '\nreturn Vue;')();
    const window = {}, data = read('js/data-services.js'), app = read('js/app.js');
    vm.compileFunction(read('js/backup-format.js') + '\n' + section(data, '// --- Shared summary memory utilities ---',
        '// --- Context utilities ---'), ['window', 'Vue'])(window, Vue);
    const storage = vm.compileFunction([
        "const STORAGE_PREFIX = 'rp_hub_', generateUUID = () => 'a'.repeat(32);",
        section(data, 'const pendingChatPanels =', 'const putStoredRecord ='),
        'return { snapshotChatHistory, writeChatFull, updateChatParts, chatPartKey, chatDirectoryBaselines, sameStorableValue };'
    ].join('\n'), ['window', 'Vue'])(window, Vue);
    const memory = vm.compileFunction([
        'const { getSummarySources, summaryEmbeddingFingerprint, getSummaryEmbedding, cosineSimilarity, buildSummaryEmbeddingText, quantizeEmbeddingForStorage } = utils;',
        'const { chatHistory, classicMemories, setTimeout, performance, requestMemoryEmbeddings, yieldForChatPaint, getCurrentStoryBranchScopeId } = test;',
        "const MEMORY_MODE_ENHANCED = 'enhanced', memorySettings = { enabled: true, mode: MEMORY_MODE_ENHANCED };",
        "const getMemoryEmbeddingModel = () => 'demo', memoryEmbeddingConnection = { value: {} }, isCurrentMemoryEmbeddingConnection = () => true;",
        'const SUMMARY_EMBEDDING_BATCH_SIZE = 16, SUMMARY_RECALL_MIN_SIMILARITY = 0.5, SUMMARY_RECALL_LIMIT = 8, _classicExtractionEpoch = 1;',
        'const isSecondaryClassicMemory = item => !!item.secondaryCompressed, tryBeginMemoryIntent = () => ({});',
        'const commitMemoryTransform = (_, apply) => { classicMemories.value = apply(classicMemories.value); return { published: true }; };',
        section(app, 'const summarySourceKey =', 'const memoryOperationError ='),
        section(app, 'const embeddingSiteComparisons =', 'const extractKeywordToolTerms ='),
        'return { indexSummaryMemories, selectEnhancedMemories };'
    ].join('\n'), ['utils', 'test']);
    return { Vue, storage, utils: window.RPHubMemoryUtils, memory };
}

const median = times => times.sort((a, b) => a - b)[Math.floor(times.length / 2)].toFixed(2);

function checkChat({ Vue, storage }, current) {
    const key = 'rp_hub_chat_a', parts = new Map();
    const row = i => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', content: '同文'.repeat(200) + i,
        tavernVars: [{ turn: i }], extension: { version: 1, items: [i, '旧'] } });
    const history = Vue.ref(Array.from({ length: 5000 }, (_, i) => row(i)));
    const baseline = () => [...storage.chatDirectoryBaselines.values()].at(-1);
    const restored = () => {
        const directory = parts.get(key);
        return directory.sizes.flatMap((size, index) => {
            const rows = parts.get(storage.chatPartKey(directory, index));
            assert.equal(rows.length, size);
            return rows;
        });
    };
    const save = (commit = true, afterSnapshot) => {
        const writes = new Map(), publish = [], pending = [];
        const store = {
            put(value, name) { writes.set(name, structuredClone(value)); },
            get(name) { const request = { result: structuredClone(parts.get(name)) }; pending.push(() => request.onsuccess()); return request; },
            delete(name) { writes.set(name, undefined); },
            onChatCommit(task) { publish.push(task); },
            fail(error) { throw error; }
        };
        const snapshot = storage.snapshotChatHistory('a', history.value);
        afterSnapshot?.();
        if (parts.has(key)) storage.updateChatParts(store, key, snapshot, parts.get(key));
        else storage.writeChatFull(store, key, snapshot);
        for (const done of pending) done();
        if (commit) {
            for (const [name, value] of writes) value === undefined ? parts.delete(name) : parts.set(name, value);
            for (const done of publish) done();
        }
        return [...writes.keys()].filter(name => name !== key).length;
    };
    assert.equal(save(), 20);
    assert.equal(save(), 0);
    const old = baseline();
    history.value[123].extension.items[1] = '新';
    history.value[4111].tavernVars[0].turn++;
    history.value.push(row(5000));
    assert.equal(save(false), 3);
    assert.equal(baseline(), old, '事务未完成不能发布新基线');
    assert.equal(restored()[123].extension.items[1], '旧');
    assert.equal(save(), 3);
    assert.deepEqual(restored(), Vue.toRaw(history.value));
    const reused = baseline().filter((group, i) => group === old[i]).length;
    if (current) assert.equal(reused, 17);
    const snapshot = storage.snapshotChatHistory('a', history.value);
    assert.ok(Object.isFrozen(snapshot[123].extension.items));
    assert.throws(() => { snapshot[123].extension.items[1] = '错'; }, TypeError);
    history.value.splice(1500, 1, row(7777));
    history.value.pop();
    assert.equal(save(), 2);
    assert.deepEqual(restored(), Vue.toRaw(history.value));
    history.value[222].extension.items.push('已入队');
    assert.equal(save(true, () => history.value[222].extension.items.push('后续编辑')), 1);
    assert.equal(restored()[222].extension.items.at(-1), '已入队');
    assert.equal(save(), 1);
    assert.equal(restored()[222].extension.items.at(-1), '后续编辑');
    assert.equal(storage.sameStorableValue({ a: 1, b: 2, c: undefined }, { b: 2, a: 1 }), true);
    assert.equal(storage.sameStorableValue({ a: 1, b: 2 }, { a: 1, d: 2 }), false);
    const times = [];
    for (let i = 0; i < 10; i++) {
        history.value.push(row(6000 + i));
        const start = performance.now();
        assert.equal(save(), 1);
        if (i) times.push(performance.now() - start);
    }
    assert.deepEqual(restored(), Vue.toRaw(history.value));
    console.log('5000 楼同时改两页并追加，复用分块', reused, '，单次追加中位数（ms）', median(times));
}

async function checkMemory({ utils, memory }, current) {
    const packed = utils.quantizeEmbeddingForStorage([1, 0]);
    const make = i => {
        const item = { id: 'm' + i, classicMemory: true, turn: i + 1, summary: '新'.repeat(300) + i,
            sourceUserText: '甲'.repeat(600) + i, embeddingModel: 'demo', ...packed };
        return { ...item, embeddingInputFingerprint: utils.summaryEmbeddingFingerprint(item) };
    };
    const test = {
        classicMemories: { value: Array.from({ length: 5000 }, (_, i) => make(i)) },
        chatHistory: { value: [{ role: 'user', content: '问题' }] },
        getCurrentStoryBranchScopeId: () => 'a',
        requestMemoryEmbeddings: async inputs => { requests.push(inputs.length); return inputs.map(() => [1, 0]); },
        performance, setTimeout, yieldForChatPaint: () => Promise.resolve()
    };
    const requests = [], snapshot = { turns: [] };
    const { indexSummaryMemories, selectEnhancedMemories } = memory(utils, test);
    let timerRan = false;
    setTimeout(() => { timerRan = true; }, 0);
    assert.equal((await indexSummaryMemories(snapshot)).written, 0);
    const yieldedDuringScan = timerRan;
    assert.deepEqual(requests, []);
    const times = [];
    for (let i = 0; i < 6; i++) {
        const start = performance.now();
        const selected = await selectEnhancedMemories();
        if (i) times.push(performance.now() - start);
        assert.deepEqual(selected.map(item => item.id), Array.from({ length: 8 }, (_, n) => 'm' + n));
    }
    console.log('5000 条有效记忆，召回中位数（ms）', median(times), '，全有效扫描期间计时器执行', yieldedDuringScan);
    test.classicMemories.value[0].summary += '改';
    test.classicMemories.value[1].sourceUserText += '改';
    assert.equal((await selectEnhancedMemories())[0].id, 'm2');
    assert.equal((await indexSummaryMemories(snapshot)).written, 2);
    assert.equal(requests.at(-1), 2);
    assert.equal((await selectEnhancedMemories())[0].id, 'm0');
    const changed = memory(utils, { ...test, requestMemoryEmbeddings: async () => {
        test.classicMemories.value[0].summary += '请求中改写';
        test.classicMemories.value.splice(1, 1);
        return [[1, 0]];
    } });
    assert.equal((await changed.selectEnhancedMemories())[0].id, 'm2');
    requests.length = 0;
    for (let i = 1; i < 35; i++) test.classicMemories.value[i * 100].summary += '补录';
    assert.equal((await indexSummaryMemories(snapshot)).written, 35);
    assert.deepEqual(requests, [16, 16, 3]);
    if (!current) return;
    // 由假时钟确定触发让步与取消，不依赖测试机器的实际速度。
    let clock = 0, scope = 'a';
    const controller = new AbortController();
    const slow = memory(utils, { ...test, performance: { now: () => clock += 5 },
        getCurrentStoryBranchScopeId: () => scope,
        setTimeout: resume => { controller.abort(); resume(); },
        yieldForChatPaint: async () => { scope = 'b'; } });
    requests.length = 0;
    assert.ok((await slow.indexSummaryMemories(snapshot, controller.signal)).cancelled);
    scope = 'a';
    assert.deepEqual(await slow.selectEnhancedMemories(), []);
    assert.deepEqual(requests, []);
    const list = { value: Array.from({ length: 32 }, (_, i) => make(i)) };
    let scoring = false;
    const changedWhileScoring = memory(utils, { ...test, classicMemories: list,
        performance: { now: () => clock += 5 },
        requestMemoryEmbeddings: async () => { scoring = true; return [[1, 0]]; },
        yieldForChatPaint: async () => {
            if (!scoring) return;
            list.value = list.value.slice(1);
            list.value[0] = { ...list.value[0], summary: '评分中改写' };
        } });
    assert.deepEqual((await changedWhileScoring.selectEnhancedMemories()).map(item => item.id),
        Array.from({ length: 8 }, (_, n) => 'm' + (n + 2)));
}

(async () => {
    const run = async (web, current) => {
        const code = load(web);
        checkChat(code, current);
        await checkMemory(code, current);
    };
    if (process.argv[2]) await run(path.resolve(process.argv[2]), false);
    await run(path.join(__dirname, '../web'), true);
    console.log('PASS 聊天快照、局部修改、回滚、记忆指纹、补录与切换取消');
})().catch(error => { console.error(error); process.exitCode = 1; });
