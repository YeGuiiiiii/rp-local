'use strict';

// node scripts/test-directory-loading.cjs [对照提交，例如 d9f2ba6] [--bench]
// 使用仓库里的 Vue 与实际列表函数，只统计目录计算和大图转换，不含磁盘读取或页面绘制。
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = (file, rev) => rev
    ? execFileSync('git', ['show', rev + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
    : fs.readFileSync(path.join(root, file), 'utf8');
const Vue = vm.compileFunction(read('web/assets/vendor/vue.global.prod.js') + '\nreturn Vue;')();
function section(source, from, to) {
    const i = source.indexOf('const ' + from + ' ='), j = source.indexOf('const ' + to + ' =', i);
    assert.ok(i >= 0 && j > i, '找不到目录代码 ' + from);
    return source.slice(i, j);
}

function directory(rev) {
    const js = name => read('web/assets/js/' + name + '.js', rev);
    const app = js('app'), window = {}, urls = new Set();
    const counts = { sorted: 0, decoded: 0, grouped: 0, described: 0 };
    for (const name of ['preset-library', 'tavern-compat', 'tavern-preset']) vm.compileFunction(js(name), ['window'])(window);
    window.RPHubStorage = { characterPreviewUrl: card => card.avatar };
    const library = window.RPPresetLibrary, tavern = window.RPTavernPreset;
    const presetLibrary = { ...library, groupOf(item) { counts.grouped++; return library.groupOf(item); } };
    const RPTavernPreset = { ...tavern, describe(...args) { counts.described++; return tavern.describe(...args); } };
    const URL = {
        createObjectURL() { const url = 'blob:' + ++counts.decoded; urls.add(url); return url; },
        revokeObjectURL(url) { assert.ok(urls.delete(url)); }
    };
    const chars = Array.from({ length: 1000 }, (_, i) => ({
        name: '卡' + i, uuid: 'c' + i, get createdAt() { counts.sorted++; return i + 1; },
        get avatar() { return 'data:image/png;base64,' + Buffer.alloc(50000, i % 255).toString('base64'); }
    }));
    const entries = Array.from({ length: 5000 }, (_, i) => ({
        name: '条目' + i, group: '组' + (i % 50), enabled: true, content: '正文'
    }));
    const create = vm.compileFunction([
        'const { ref, computed, watch } = Vue, onBeforeUnmount = () => {};',
        'const characters = ref(chars), characterSearchQueryApplied = ref(""), characterDisplayLimit = ref(8);',
        'const CHARACTER_DISPLAY_PAGE_SIZE = 30, hasOpenedCharacterManager = ref(false), useCharacterDeck = ref(false);',
        'const getCharacterWICount = () => 0, getCharacterRegexCount = () => 0;',
        'const presets = ref(entries), presetGroupNames = ref(["空组"]), isTruncationEnabled = ref(false);',
        'const activePresetGroupName = ref(null), tavernPresets = Vue.shallowRef({}), activeTavernPreset = ref(null);',
        section(app, 'getCharacterFavoriteTime', 'resetChatRenderWindow'),
        section(app, 'normalizePresetRole', 'openPresetGroup'),
        section(app, 'savePresetGroup', 'togglePresetGroupEnabled'),
        'return { characters, displayedCharacters, hasOpenedCharacterManager, useCharacterDeck, loadMoreCharacters,',
        'characterSearchQueryApplied, presets, presetGroups, activePresetGroupName, isPresetGroupAllEnabled,',
        'activeTavernPreset, tavernPresets, isTruncationEnabled };'
    ].join('\n'), ['Vue', 'window', 'URL', 'chars', 'entries', 'presetLibrary', 'RPTavernPreset']);
    const state = create(Vue, window, URL, chars, entries, presetLibrary, RPTavernPreset);
    return { ...state, counts, urls };
}

// 只模拟可见性回调与生命周期，验证离屏、移除和旧内核回退路径。
function checkObserver() {
    const ui = read('web/assets/js/ui-components.js');
    const observed = new Set();
    let deliver;
    class Observer {
        constructor(fn) { deliver = fn; }
        observe(element) { observed.add(element); }
        unobserve(element) { observed.delete(element); }
    }
    const mount = ObserverClass => {
        const mounted = [], unmount = [];
        const create = vm.compileFunction([
            'const ref = Vue.ref, CharacterCover = {}, onBeforeUnmount = fn => unmount.push(fn);',
            section(ui, 'waitingCovers', 'CharacterDeck'),
            'return CharacterCard;'
        ].join('\n'), ['Vue', 'IntersectionObserver', 'unmount']);
        const Card = create({ ref: Vue.ref, onMounted: fn => mounted.push(fn) }, ObserverClass, unmount);
        const state = Card.setup({ deck: false });
        state.cardRoot.value = {};
        mounted.forEach(fn => fn());
        return { state, close: () => unmount.forEach(fn => fn()) };
    };
    const { state, close } = mount(Observer);
    assert.ok(observed.has(state.cardRoot.value));
    const send = isIntersecting => deliver([{ target: state.cardRoot.value, isIntersecting }]);
    send(false);
    assert.equal(state.showCover.value, false);
    send(true);
    assert.equal(state.showCover.value, true);
    assert.equal(observed.size, 0);
    close();
    mount(Observer).close();
    assert.equal(observed.size, 0);
    assert.equal(mount(undefined).state.showCover.value, true);
}

async function check(rev) {
    const d = directory(rev), metrics = { ...d.counts };
    if (!rev) assert.equal(metrics.sorted + metrics.decoded, 0);
    d.hasOpenedCharacterManager.value = true;
    d.loadMoreCharacters();
    const first = d.displayedCharacters.value;
    await Vue.nextTick();
    assert.equal(first.length, 38);
    assert.equal(first[0].uuid, 'c999');
    const seen = first.slice(0, 4).map(card => card.avatar);
    assert.equal(new Set(seen).size, 4);
    assert.equal(first[0].avatar, seen[0]);
    metrics.afterFour = d.counts.decoded;
    if (!rev) assert.equal(metrics.afterFour, 4);
    d.characterSearchQueryApplied.value = '卡999';
    await Vue.nextTick();
    assert.equal(d.urls.size, 1);
    d.characters.value.pop();
    await Vue.nextTick();
    assert.equal(d.urls.size, 0);
    if (!rev) {
        d.characterSearchQueryApplied.value = '';
        d.useCharacterDeck.value = true;
        await Vue.nextTick();
        assert.equal(d.displayedCharacters.value.length, 0);
        d.useCharacterDeck.value = false;
        // 两张图具有相同长度和相同首尾，不能互相覆盖。
        const data = 'data:image/png;base64,' + 'A'.repeat(70000);
        const other = data.slice(0, 100) + 'B' + data.slice(101);
        d.characters.value = [data, other].map((avatar, i) => ({ avatar, name: '卡', uuid: 't' + i }));
        const pair = d.displayedCharacters.value;
        assert.notEqual(pair[0].avatar, pair[1].avatar);
        d.characters.value[1].avatar = 'url';
        assert.equal(pair[0].avatar, 'url');
        assert.equal(d.urls.size, 1);
    }

    d.presets.value[0].tavern = { id: 'chatHistory', marker: true };
    d.tavernPresets.value = { 组0: { raw: { temperature: 0.5 } } };
    const group = name => d.presetGroups.value.find(g => g.key === name);
    assert.equal(group('空组'), undefined);
    d.counts.grouped = 0;
    for (let i = 0; i < 20; i++) {
        d.activePresetGroupName.value = '组' + i % 2;
        if (!(i % 2)) assert.equal(group('组0').tavernInfo.history, true);
        for (const row of d.presetGroups.value) d.isPresetGroupAllEnabled(row);
    }
    metrics.grouped = d.counts.grouped;
    metrics.described = d.counts.described;
    if (!rev) {
        assert.equal(metrics.grouped, 0);
        assert.equal(metrics.described, 1);
    }
    d.activePresetGroupName.value = '组0';
    d.presets.value[0].enabled = false;
    assert.equal(group('组0').tavernInfo.history, false);
    d.presets.value[0].content = '<% value %>';
    assert.equal(group('组0').tavernInfo.templates, true);
    d.activeTavernPreset.value = { name: '组0' };
    assert.equal(d.isPresetGroupAllEnabled(group('组0')), true);
    d.presets.value[1].enabled = false;
    assert.equal(d.isPresetGroupAllEnabled(group('组1')), false);
    d.presets.value[1].name = 'COT';
    d.isTruncationEnabled.value = true;
    assert.equal(d.isPresetGroupAllEnabled(group('组1')), true);
    d.presets.value[1].group = '移入';
    assert.deepEqual(group('移入').items.map(item => item.index), [1]);
    d.presets.value.reverse();
    assert.deepEqual(group('移入').items.map(item => item.index), [4998]);
    d.activePresetGroupName.value = '空组';
    assert.equal(group('空组').items.length, 0);
    console.log(rev || '工作区', '未开目录时读取排序字段、转 Blob，展开 20 次的分组查询、酒馆检查，38 张卡中使用 4 张后的累计转 Blob 次数', metrics);
}

function measure(rev) {
    const d = directory(rev), times = [];
    // 目录已建好时交替切换分组，按列表实际读取每组开关。预热一轮，取七轮中位数。
    for (let round = 0; round < 8; round++) {
        const start = performance.now();
        for (let i = 0; i < 20; i++) {
            d.activePresetGroupName.value = '组' + i % 2;
            for (const group of d.presetGroups.value) d.isPresetGroupAllEnabled(group);
        }
        if (round) times.push(performance.now() - start);
    }
    console.log(rev || '工作区', '20 次切组并读取开关，计算耗时中位数（ms）', times.sort((a, b) => a - b)[3].toFixed(3));
}

(async () => {
    const rev = process.argv.slice(2).find(arg => arg !== '--bench');
    if (rev) await check(rev);
    checkObserver();
    await check();
    if (process.argv.includes('--bench')) {
        if (rev) measure(rev);
        measure();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
