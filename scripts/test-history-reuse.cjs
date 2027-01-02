'use strict';

// 直接取应用里的清理、文风和裁剪函数。每步以不复用结果的完整计算作对照。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../web/assets', name + '.js'), 'utf8');
const app = read('js/app'), data = read('js/data-services');
const section = (source, start, end) => {
    const a = source.indexOf('const ' + start + ' ='), b = source.indexOf('const ' + end + ' =', a);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
};
const ctx = vm.createContext({ URL, TextEncoder, TextDecoder, RPHubBuiltinContent: { imageStyleArtists: [] } });
ctx.window = ctx;
vm.runInContext(read('vendor/vue.global.prod'), ctx);
vm.runInContext(read('js/core-utils'), ctx);
const api = vm.runInContext([
    'const { ref, reactive, watch } = Vue, cardUtils = RPHubCardUtils, { parseCot, getImageTagRegex } = RPHubUtils;',
    'const chatHistory = ref([]), user = { name: "旅人" }, isAutoImageGenEnabled = ref(false), settings = reactive({ styleFilterEnabled: true });',
    'const counts = { clean: 0, style: 0 };',
    section(data, 'findUiTemplateUpdateBlock', 'parseUiTemplateUpdates'),
    section(data, 'getMessageSourceIndexes', 'buildConversationTurnSnapshot').replace('const getPostprocessedChatMessages =', 'const postprocessChatHistory ='),
    section(app, 'blockedStyleSentencePattern', 'buildConversationTurnSnapshot').replace('const removedFragments = [];', 'counts.style++; const removedFragments = [];'),
    section(app, 'stripUiTemplateContextInjection', 'buildUiTemplateContextSystemPrompt'),
    section(app, 'stripDisabledImageGenContext', 'replaceMatched').replace('let text = parseCot(', 'counts.clean++; let text = parseCot('),
    section(app, 'scriptHistory', 'scriptInjections'),
    '({ settings, chatHistory, isAutoImageGenEnabled, counts, cleanHistoryRow, cleanHistoryText, getPostprocessedChatMessages, postprocessChatHistory, filterBlockedStyleText, scriptHistory })'
].join('\n'), ctx);

const rows = api.chatHistory.value;
for (let i = 0; i < 10000; ++i) rows.push({ role: i % 2 ? 'assistant' : 'user', content: '第' + i + '条。' });
const run = () => {
    const result = api.getPostprocessedChatMessages(rows);
    for (const r of rows) api.cleanHistoryRow(r, r.content, false, false);
    return result;
};
const original = run();
assert.equal(api.counts.clean, 10000);
assert.equal(api.counts.style, 5000);
original[1].content = '本轮附加的提示';
original[1]._sourceIndexes[0] = 0;
rows.push({ role: 'user', content: '继续。' }, { role: 'assistant', content: '继续前行。' });
const next = run();
assert.equal(next[1].content, '第1条。');
assert.equal(next[1]._sourceIndexes[0], 1);
assert.equal(api.counts.clean, 10002);
assert.equal(api.counts.style, 5001);

rows.splice(20);
const parts = ['极其亮。', ' <think>甲</think>乙 ', '丙\n\n\n丁[M22]', '风箱。<Update>上扬</Update>',
    '图像image###abc###', '<image>甲</image>', '<next_response>甲</next_response>乙',
    '正文<ui_template_updates>{"updates":[]}</ui_template_updates>', '{{user}}', '“风箱。”'];
let seed = 156;
const pick = max => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % max;
for (let i = 0; i < 1000; ++i) {
    const row = rows[pick(rows.length)];
    row.role = ['assistant', 'user', 'system'][pick(3)];
    row.content = parts[pick(parts.length)];
    row.tavernHidden = !!pick(2);
    row._preventContextMerge = !!pick(2);
    if (pick(5) === 0) rows.reverse();
    api.settings.styleFilterEnabled = !!pick(2);
    api.isAutoImageGenEnabled.value = !!pick(2);
    const opts = { separateRows: !!pick(2) };
    const expected = api.postprocessChatHistory(rows, opts);
    for (const r of expected) if (r.role === 'assistant') r.content = api.filterBlockedStyleText(r.content);
    assert.deepEqual(api.getPostprocessedChatMessages(rows, opts), expected);
    for (const r of rows) {
        const text = pick(3) ? r.content : '展开宏后' + i;
        const args = [text, !!pick(2), !!pick(2)];
        assert.equal(api.cleanHistoryRow(r, ...args), api.cleanHistoryText(...args));
    }
    const limit = [undefined, -1, 0, 1, 3, 14][pick(6)];
    const script = api.scriptHistory({ max_chat_history: limit, user_input: '本次问题' });
    const visible = rows.filter(r => r.role !== 'system' && !r.tavernHidden);
    const selected = visible.slice(Math.max(0, visible.length - (limit ?? visible.length)));
    assert.equal(script.truncated, visible.length > limit);
    assert.equal(script.history.length, selected.length + 1);
    selected.forEach((r, j) => assert.equal(script.history[j], r));
    assert.equal(script.history.at(-1).content, '本次问题');
}
rows.length = 0;
assert.equal(api.scriptHistory({ max_chat_history: -1 }).truncated, true);
const repeated = Array.from({ length: 10000 }, (_, i) => ({ role: 'user', content: '问', _sourceIndexes: [i] }));
const merged = api.postprocessChatHistory(repeated);
assert.equal(merged.length, 1);
assert.deepEqual([...merged[0]._sourceIndexes], repeated.map((_, i) => i));
assert.deepEqual(repeated[0]._sourceIndexes, [0]);
console.log('PASS 10000 楼追加仅清理新增的 2 楼，文风仅计算新增的 1 条回复。1000 轮改写、隐藏、重排、切换设置及脚本裁剪与全量计算一致。');
