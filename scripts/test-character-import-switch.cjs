// U161：新卡写库时切回旧卡、删卡，整个过程不刷新页面。
async function runCharacterImportSwitch(page) {
    return page.evaluate(async () => {
        const storage = window.RPHubStorage;
        const check = (ok, message) => { if (!ok) throw new Error(message); };
        const until = async (test, message) => {
            const end = performance.now() + 10000;
            while (!await test()) {
                check(performance.now() < end, message);
                await new Promise(resolve => setTimeout(resolve, 15));
            }
        };
        check(!qa.characters.length && !(await storage.readCharacterDirectory()).length, '仅在空白测试库中运行');
        qa.characterGridView = true;
        const old = 'u161-old', other = 'u161-other', text = '旧聊天正文，逐字保留。';
        const index = id => qa.characters.findIndex(card => card.uuid === id);
        const active = id => qa.currentCharacter?.uuid === id && qa.switchingCharacterIndex === -1;
        const open = async id => {
            await qa.selectCharacter(index(id));
            await until(() => active(id), '无法切回 ' + id);
        };
        const verify = async (...expected) => {
            const directory = await storage.readCharacterDirectory();
            for (const list of [qa.characters, directory]) {
                check(list.length === expected.length && expected.every(id => list.some(card => card.uuid === id)), '角色目录不一致');
            }
            for (const stub of directory) {
                const card = await storage.readCharacter(stub);
                check(card.personality === card.name + '的人设', '角色正文错误 ' + stub.name);
                if (![old, other].includes(card.uuid)) check(card.tavern?.spec === 'chara_card_v3', '酒馆卡数据缺失');
            }
            const chat = await storage.getScopedStoredValue('chat', old);
            check(chat.length === 1 && chat[0].content === text, '旧聊天原文已变化');
            if (active(old)) check(qa.chatHistory[0]?.content === text, '当前聊天不是旧卡原文');
        };
        await storage.saveCharacterLibrary([old, other].map(uuid => ({
            uuid, name: uuid, personality: uuid + '的人设', first_mes: '旧开场', regexScripts: [], worldInfo: [], uiTemplates: []
        })));
        await storage.setScopedStoredValue('chat', old, [{ id: 'old-line', role: 'user', content: text }]);
        qa.characters = await storage.readCharacterDirectory();
        await open(other);

        const importCard = name => {
            const data = { name, description: name + '的人设', first_mes: name + '的开场', extensions: {} };
            const file = new File([JSON.stringify({ spec: 'chara_card_v3', data })], name + '.json', { type: 'application/json' });
            qa.importCharacter({ target: { files: [file], value: '' } });
        };
        const duringImport = async (name, action) => {
            let id, release, saving;
            const gate = new Promise(resolve => { release = resolve; });
            window.RPHubStorage = { ...storage, saveCharacterLibrary(list, options) {
                const added = list.find(card => card.name === name);
                if (!added) return storage.saveCharacterLibrary(list, options);
                id = added.uuid;
                saving = gate.then(() => storage.saveCharacterLibrary(list, options));
                return saving;
            } };
            try {
                const before = qa.currentCharacter.uuid;
                importCard(name);
                await until(() => id && index(id) >= 0, '未进入新卡保存阶段');
                check(qa.currentCharacter?.uuid === before, '新卡在写入成功前就替换了当前角色');
                await action(id);
                return id;
            } finally {
                window.RPHubStorage = storage;
                release();
                await saving;
            }
        };
        const confirm = async () => {
            check(qa.showConfirmModal, '未出现删卡确认框');
            qa.handleConfirm();
            // 和 runConfirmCallback 一样让出一帧，确保确认回调先开始执行。
            await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
        };
        const remove = async id => { qa.deleteCharacter(index(id)); await confirm(); };
        const deleted = id => until(async () => index(id) < 0 && qa.switchingCharacterIndex === -1
            && !(await storage.readCharacterDirectory()).some(card => card.uuid === id), '删除未落盘 ' + id);

        // 文件读完但第一次写入失败，不能留下悬空的当前角色、开场白或最近角色标记。
        window.RPHubStorage = { ...storage, saveCharacterLibrary(cards, options) {
            if (cards.some(card => card.name === '酒馆甲')) return Promise.reject(new Error('模拟首次保存失败'));
            return storage.saveCharacterLibrary(cards, options);
        } };
        try {
            importCard('酒馆甲');
            await until(() => qa.toasts.some(toast => toast.message.includes('模拟首次保存失败')), '未收到写入失败提示');
            check(active(other) && qa.chatHistory[0]?.content === '旧开场', '失败后当前角色和聊天未恢复');
            check(await storage.getStoredValue('last_active_char_id') === other, '失败后最近角色指向了未保存的新卡');
            check(!qa.showAutoImageGenModal, '失败后仍在询问新卡的生图设置');
            await verify(old, other);
        } finally { window.RPHubStorage = storage; }

        let switching;
        const first = await duringImport('酒馆甲', () => { switching = open(old); });
        await switching;
        await verify(old, other, first);
        check(!qa.showAutoImageGenModal, '对上一张卡的询问挡住了新会话');
        const second = await duringImport('酒馆乙', remove);
        await deleted(second);
        await verify(old, other, first);

        await open(first);
        await remove(first);
        await until(() => index(first) < 0, '已导入的角色未删除');
        await open(old);
        await verify(old, other);

        // 切换还在读卡时删除当前卡，后到的读取不能再覆盖相邻卡或让整个卡组一直忙碌。
        importCard('交接');
        await until(() => qa.currentCharacter?.name === '交接' && qa.switchingCharacterIndex === -1, '无法进入交接测试卡');
        const source = qa.currentCharacter.uuid;
        qa.showAutoImageGenModal = false;
        let releaseRead, reading = false;
        const readingGate = new Promise(resolve => { releaseRead = resolve; });
        window.RPHubStorage = { ...storage, async readCharacter(card, options) {
            if (card.uuid === old) { reading = true; await readingGate; }
            return storage.readCharacter(card, options);
        } };
        try {
            switching = qa.selectCharacter(index(old));
            await until(() => reading, '未进入切换读取阶段');
            await remove(source);
        } finally {
            window.RPHubStorage = storage;
            releaseRead();
        }
        await switching;
        await deleted(source);
        check(active(old), '删除旧卡后卡组未恢复');
        await verify(old, other);

        importCard('酒馆丙');
        await until(() => qa.currentCharacter?.name === '酒馆丙' && qa.switchingCharacterIndex === -1, '无法激活新角色');
        const third = qa.currentCharacter.uuid;
        qa.showAutoImageGenModal = false;
        qa.navigateWorkspace('characters');
        await Vue.nextTick();
        qa.toggleBatchDeleteMode();
        for (const id of [other, third]) qa.toggleCharacterSelection(index(id));
        qa.batchDeleteCharacters();
        await confirm();
        await deleted(third);
        await open(old);
        await verify(old);

        // 删除排在当前卡前面的另一张卡，只改变目录下标，不应让当前卡丢失记忆基线。
        importCard('前卡');
        await until(() => qa.currentCharacter?.name === '前卡' && qa.switchingCharacterIndex === -1, '未进入前卡');
        const preceding = qa.currentCharacter.uuid;
        importCard('后卡');
        await until(() => qa.currentCharacter?.name === '后卡' && qa.switchingCharacterIndex === -1, '未进入后卡');
        const selected = qa.currentCharacter.uuid;
        await until(() => qa.classicMemoryLoad.status === 'ready', '当前卡记忆未就绪');
        await remove(preceding);
        await deleted(preceding);
        check(active(selected) && qa.classicMemoryLoad.status === 'ready', '删其他卡后当前记忆状态丢失');
        // 卡在配置真正落库前切走。放行后，旧配置也不能把最近角色的索引改回去。
        let resume, pending;
        const hold = new Promise(resolve => { resume = resolve; });
        window.RPHubStorage = { ...storage, commitStoredValueBatch: async command => {
            if (command.configDelta && !pending) {
                pending = true;
                await hold;
            }
            return storage.commitStoredValueBatch(command);
        } };
        try {
            const saving = qa.saveConfigNow();
            await until(() => pending, '没有进入配置保存');
            await open(old);
            resume();
            check((await saving).ok, '旧卡设置保存失败');
            check(await storage.getStoredValue('last_active_char') === index(old)
                && await storage.getStoredValue('last_active_char_id') === old, '延迟保存把最近角色写回旧卡');
        } finally {
            resume();
            window.RPHubStorage = storage;
        }
        await verify(old, selected);
        return 'PASS U161 酒馆卡导入、切换、单删和批删后目录与旧聊天一致';
    });
}

module.exports = { runCharacterImportSwitch };

if (require.main === module) (async () => {
    const assert = require('node:assert/strict');
    const { chromium } = require('./playwright.cjs');
    const { newContext, openApp } = require('./app-fixture.cjs');
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await openApp(await newContext(browser, { web: process.argv[2] }));
        const result = await runCharacterImportSwitch(page);
        assert.deepEqual(page.errors, []);
        console.log(result);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
