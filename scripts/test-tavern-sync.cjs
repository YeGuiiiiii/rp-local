'use strict';

// node scripts/test-tavern-sync.cjs [待测版本的 web 目录]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const read = file => fs.readFileSync(path.join(web, 'assets', file), 'utf8');
const Vue = vm.compileFunction(read('vendor/vue.global.prod.js') + '\nreturn Vue;')();
const lodash = require(path.join(web, 'assets/vendor/tavern/lodash.min.js'));

// 只取实际的同步函数，跳过页面、脚本启动和存盘。
function section(file, from, to) {
    const source = read('js/tavern-' + file + '.js');
    const start = source.indexOf(from), end = source.indexOf(to, start);
    assert.ok(start >= 0 && end > start, '找不到同步代码 ' + file + ' ' + from);
    return source.slice(start, end);
}
const createHost = vm.compileFunction([
    section('host', 'const isObject =', 'const ownBase ='),
    section('host', 'const keys =', 'const calls ='),
    'return { chatPatch, acceptChat }; }; return create;'
].join('\n'))();
const createGuest = vm.compileFunction(section('guest', 'const chat = [], rowKeys', 'let booted =')
    + 'return { chat, rowsByKey, applyChat, collectChat };', ['_']);
const createBridge = vm.compileFunction(section('bridge', 'const isObject =', 'const list =')
    + section('bridge', 'const applyChat =', 'const refresh =') + 'return applyChat;', ['chatHistory', 'Vue', 'app', 'user']);

const message = n => ({ role: n % 2 ? 'user' : 'assistant', content: '第' + n + '条' });
function session(count) {
    const history = Vue.ref(Array.from({ length: count }, (_, i) => message(i)));
    const applyChat = createBridge(history, Vue, { generateUUID: () => 'test', scheduleSave() {} }, {});
    const actions = { applyChat, getChat: () => history.value, rowOptions: () => ({ userName: '甲', charName: '乙' }) };
    const host = createHost({ toRaw: Vue.toRaw, actions }), state = { sent: new Map(), order: '' };
    return { history, state, patch: full => host.chatPatch(state, full), accept: patch => host.acceptChat(state, patch), ...createGuest(lodash) };
}

function check() {
    const { history, state, patch, accept, chat, rowsByKey, applyChat, collectChat } = session(3);
    const same = () => {
        assert.deepEqual(chat.map(row => row.mes), history.value.map(row => row.content));
        assert.equal(collectChat(false), null);
        assert.equal(patch(), null);
    };
    const first = patch(true);
    assert.equal(Object.keys(first.rows).length, 3);
    applyChat(first);
    same();
    history.value[1].content = '编辑';
    const edit = patch();
    assert.deepEqual(Object.keys(edit.rows), [first.order[1]]);
    applyChat(edit);
    same();
    history.value.push(message(3));
    applyChat(patch());
    same();
    history.value.splice(1, 1);
    applyChat(patch());
    same();
    history.value.splice(0, 1, message(4));
    applyChat(patch());
    same();
    for (const key of first.order.slice(0, 2)) {
        assert.ok(!state.sent.has(key));
        assert.ok(!rowsByKey.has(key));
    }

    // 仅调整顺序时脚本端不发补丁。之后替换一楼，才把新的顺序和内容一起传回。
    chat.reverse();
    assert.equal(collectChat(false), null);
    const old = [...rowsByKey.keys()];
    chat.splice(1, 1, { mes: '新楼', is_user: true });
    const replacement = collectChat(false);
    assert.equal(Object.keys(replacement.rows).length, 1);
    assert.equal(old.filter(key => !rowsByKey.has(key)).length, 1);
    accept(replacement);
    same();
    chat.splice(0, 1);
    const deletion = collectChat(false);
    assert.deepEqual(deletion.rows, {});
    accept(deletion);
    same();
}

// 计时不包含造数据、跨页面传输与绘制。预热一次后取五次中位数，只作对照。
function measure(count) {
    const times = {};
    const time = (name, run) => {
        const start = performance.now(), result = run();
        (times[name] ||= []).push(performance.now() - start);
        return result;
    };
    for (let i = 0; i < 6; i++) {
        const { history, patch, accept, chat, applyChat, collectChat } = session(count);
        applyChat(time('首次同步', () => patch(true)));
        assert.equal(time('脚本端无变化', () => collectChat(false)), null);
        history.value.at(-1).content += '改';
        applyChat(time('编辑一楼', () => patch()));
        for (const row of chat) row.mes += '批量改';
        const changes = collectChat(false);
        assert.equal(Object.keys(changes.rows).length, count);
        time('接收脚本批量编辑', () => accept(changes));
        assert.equal(patch(), null);
    }
    console.log(count + ' 楼，耗时中位数（ms）');
    for (const [name, samples] of Object.entries(times)) console.log(name, samples.slice(1).sort((a, b) => a - b)[2].toFixed(2));
}

check();
console.log('PASS 酒馆楼层双向同步、无变化、编辑、增删、同数量替换及重排');
measure(10000);
