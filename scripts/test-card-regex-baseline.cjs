'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = path.join(__dirname, '../web');
const vue = fs.readFileSync(path.join(web, 'assets/vendor/vue.global.prod.js'), 'utf8');
const imageName = 'NAI画图正则';

function engine(root) {
    const assets = path.join(root, 'assets/js');
    const app = fs.readFileSync(path.join(assets, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
    const start = app.indexOf('        const replaceMatched =');
    const next = app.indexOf('        const memoryCitationLabels =', start);
    assert.ok(start >= 0 && next > start, 'Cannot find the real chat regex executor');
    const context = vm.createContext({ URL, URLSearchParams, TextEncoder, TextDecoder, RPHubBuiltinContent: { imageStyleArtists: [] } });
    context.window = context;
    vm.runInContext(vue, context, { filename: 'vue.global.prod.js' });
    context.document = { currentScript: { src: 'https://fixture.invalid/assets/js/core-utils.js' } };
    vm.runInContext(fs.readFileSync(path.join(assets, 'core-utils.js'), 'utf8'), context, { filename: 'core-utils.js' });
    return vm.runInContext([
        'const { computed, ref } = Vue;\nconst regexScripts = ref([]), tavernPresetScripts = ref([]);',
        'const cardUtils = window.RPHubCardUtils;\nconst { getImageTagRegex } = window.RPHubUtils;',
        'const replaceUserNamePlaceholder = text => text.replaceAll("{{user}}", "玩家");',
        'const filterBlockedStyleText = text => text, getStyleFilteredContent = text => text;',
        'const escapeXmlAttribute = text => text.replaceAll("&", "&amp;").replaceAll(\'"\', "&quot;");',
        app.slice(start, next),
        '({ apply: processRegex, set(rules) { regexScripts.value = rules.map(rule =>',
        '    cardUtils.normalizeImportedRegexScript(rule, { fallbackScope: "character", systemNames: ["NAI画图正则"] })); },',
        '    moveLastFirst() { regexScripts.value.unshift(regexScripts.value.pop()); } })'
    ].join('\n'), context, { filename: 'app-regex.js' });
}

const rule = (regex, replacement, options = {}) => ({ name: regex, regex, replacement, placement: [2], ...options });
const display = { role: 'assistant', isDisplay: true };
const prompt = { role: 'assistant', isPrompt: true };
const fence = String.fromCharCode(96).repeat(3);
const fencedExample = fence + 'json\n{"label":"alpha"}\n' + fence;
const cases = [
    ['role gating', [rule('alpha', 'beta')], 'alpha', { ...display, role: 'user' }, 'alpha'],
    ['system substitution', [rule('alpha', 'beta')], 'alpha {{user}}', { ...prompt, role: 'system' }, 'alpha 玩家'],
    ['disabled rule', [rule('alpha', 'beta', { disabled: true })], 'alpha', display, 'alpha'],
    ['plain default applies only to display', [rule('alpha', 'beta')], 'alpha', prompt, 'alpha'],
    ['prompt rule invisible', [rule('alpha', 'beta', { promptOnly: true })], 'alpha', display, 'alpha'],
    ['inclusive upper depth', [rule('alpha', 'beta', { promptOnly: true, maxDepth: 0 })], 'alpha', { ...prompt, depth: 0 }, 'beta'],
    ['after upper depth', [rule('alpha', 'beta', { promptOnly: true, maxDepth: 0 })], 'alpha', { ...prompt, depth: 1 }, 'alpha'],
    ['before lower depth', [rule('alpha', 'beta', { promptOnly: true, minDepth: 2 })], 'alpha', { ...prompt, depth: 1 }, 'alpha'],
    ['inclusive lower depth', [rule('alpha', 'beta', { promptOnly: true, minDepth: 2 })], 'alpha', { ...prompt, depth: 2 }, 'beta'],
    ['import alias, pattern flags and capture', [{ scriptName: 'facade', findRegex: '/^(alpha)$/i', replaceString: '<p>$1</p>', placement: [2] }], 'Alpha', display, '<p>Alpha</p>'],
    ['protected fence', [rule('alpha', 'beta')], 'alpha\n' + fencedExample + '\nalpha', display, 'beta\n' + fencedExample + '\nbeta'],
    ['explicit paired tag', [rule('<state>(.+?)</state>', '<b>$1</b>')], 'one <state>a</state> two <state>b</state>', display, 'one <b>a</b> two <b>b</b>'],
    ['missing producer tag stays text', [rule('<state>(.+?)</state>', '<b>$1</b>')], 'one a two b', display, 'one a two b'],
    ['whole message wrapper', [rule('^([\\s\\S]+)$', '<section>$1</section>')], 'one <b>two</b>', display, '<section>one <b>two</b></section>']
];

function ordinary(test) {
    for (const [name, rules, input, opts, expected] of cases) {
        test.set(rules);
        assert.equal(test.apply(input, opts), expected, name);
    }
    test.set([rule('alpha', 'beta'), rule('beta', 'gamma')]);
    assert.equal(test.apply('alpha', display), 'gamma');
    test.moveLastFirst();
    assert.equal(test.apply('alpha', display), 'beta', 'Dragging a rule changes the next reply in the new order');
}

const local = engine(web);
ordinary(local);
if (process.argv[2]) ordinary(engine(path.resolve(process.argv[2])));

const imageRule = rule('image###(.*?)###', '<div data-image-request="https://image.invalid/generate?tag=$1&model=test"></div>',
    { name: imageName, scope: 'global', markdownOnly: true });
const codeExample = String.fromCharCode(96) + 'image###example###' + String.fromCharCode(96);
local.set([imageRule, rule('alpha', 'image###a&b+%?#+###')]);
assert.equal(local.apply('alpha ' + codeExample, display),
    '<div data-image-request="https://image.invalid/generate?tag=a%26b%2B%25%3F%23%2B&model=test"></div> ' + codeExample);
assert.equal(local.apply('image###unchanged###', prompt), 'image###unchanged###');
console.log('PASS RP-Hub regex order, display vs prompt, roles, depth, import aliases, protected markup, and App image URL');
