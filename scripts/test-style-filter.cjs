'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../web/assets/js', file), 'utf8');

function section(source, from, to) {
    const start = source.indexOf('const ' + from + ' =');
    const end = source.indexOf('const ' + to + ' =', start);
    assert.ok(start >= 0 && end > start, 'Cannot find ' + from);
    return source.slice(start, end);
}

function engine(app) {
    const ctx = vm.createContext({
        URL, TextEncoder, TextDecoder, RPHubBuiltinContent: { imageStyleArtists: [] },
        settings: { styleFilterEnabled: true }, ref: value => ({ value })
    });
    ctx.window = ctx;
    vm.runInContext(read('core-utils.js'), ctx);
    ctx.cardUtils = ctx.RPHubCardUtils;
    const filter = vm.runInContext([
        section(read('data-services.js'), 'findUiTemplateUpdateBlock', 'stripUiTemplateUpdateBlock'),
        section(app, 'blockedStyleSentencePattern', 'styleFilteredContentCache'),
        'filterBlockedStyleText'
    ].join('\n'), ctx);
    return text => {
        const collect = [];
        return [filter(text, { collect }), collect];
    };
}

const app = read('app.js');
const current = engine(app);
// 同一条规则，按原来的全局替换执行，比较过滤结果和每条删除记录的顺序。
const legacy = engine(app.replace(section(app, 'removeBlockedStyleSentences', 'standaloneWordCountSentencePattern'), [
    'const original = new RegExp(blockedStyleSentencePattern.source, "g");',
    'const removeBlockedStyleSentences = (text, hits) => text.replace(original, match => { hits.push(match.trim()); return ""; });'
].join('\n')));

for (const [input, output, hits] of [
    ['留下。像雨，\n 又像雪！不是红,\r\n\t反倒像是蓝。末尾', '留下。末尾', ['像雨，\n 又像雪！', '不是红,\r\n\t反倒像是蓝。']],
    ['？!\n**一抹。】**指节发白！上扬', '？!\n', ['一抹。】', '指节发白！', '上扬']],
    ['“一抹。”极其亮。三个字。风箱。', '“一抹。”亮。', ['三个字。', '风箱。', '极其']],
    ['风箱。<Update>上扬</Update>`一抹`手术刀', '<Update>上扬</Update>`一抹`', ['风箱。', '手术刀']],
    ['不是红。\n而是蓝。指尖！发白', '不是红。\n而是蓝。指尖！发白', []]
]) assert.deepEqual(current(input), [output, hits]);

const parts = ['春风', '。', '！?', '\n', '\r\n', ' ', '”', '『', '』', '"', '**', '__', '，', ',', '🌱',
    '不是', '是', '而是', '又像', '像是', '像', '指尖', '发白', '一抹', '上扬', '极其', '3个字', '<Update>', '</Update>', '`'];
let seed = 155;
const pick = n => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor(seed / 0x100000000 * n);
};
for (let i = 0; i < 5000; i++) {
    const input = Array.from({ length: pick(60) }, () => parts[pick(parts.length)]).join('');
    assert.deepEqual(current(input), legacy(input), input);
}
console.log('Style filter fixtures and 5000 seeded comparisons passed.');

if (process.argv.includes('--bench')) {
    for (const [sample, count] of [['春风', 1], ['窗外的叶子在风里轻轻晃动，屋里传来翻书的声音。她收好行李，转身下楼。', 100]]) {
        const input = sample.repeat(Math.ceil(10000 / sample.length)).slice(0, 10000);
        assert.deepEqual(current(input), legacy(input));
        const measure = filter => {
            const samples = Array.from({ length: 7 }, () => {
                const start = performance.now();
                for (let i = 0; i < count; i++) filter(input);
                return (performance.now() - start) / count;
            });
            return samples.sort((a, b) => a - b)[3].toFixed(3);
        };
        console.log(sample.slice(0, 6), '每组', count, '次，7 组中位数（ms/次） 原扫描', measure(legacy), '句首扫描', measure(current));
    }
}
