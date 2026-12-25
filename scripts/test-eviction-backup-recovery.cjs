const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const root = path.resolve(__dirname, '..');
const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(root, 'web'));
const source = name => fs.readFileSync(path.join(web, 'assets', name), 'utf8');
const origin = 'https://sta1n156.github.io';
const start = origin + '/RP-Hub/';

async function openApp(browser, { persistFiles = false, injectInit = null, apiHandler = null, routeFilter = null, waitForReady = true } = {}) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await context.addInitScript(installFiles, { persistFiles, skin: null });
    if (typeof injectInit === 'function') await context.addInitScript(injectInit);
    const errors = [];
    await context.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) {
            if (typeof apiHandler === 'function') return apiHandler(route, request, url);
            return route.abort();
        }
        const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
        if (typeof routeFilter === 'function') {
            const handled = routeFilter(route, request, url, file);
            if (handled !== false) return handled;
        }
        return route.fulfill({ path: file });
    });
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(start);
    if (waitForReady) await ready(page);
    return { context, page, errors };
}

async function ready(page) {
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(() => {
        window.qa = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
        qa.showUserSetupModal = false;
        qa.closeAnnouncement();
    });
    await page.waitForFunction(() => qa.imageApi.ready);
}

// 1a) 完整应用层部分驱逐保护：RPHubDB 仅保留零散配置/新聊天且缺少 rp_hub_characters 时，
//     不得删除本机副本，自动找回角色卡与记忆并弹出提示，且真正删光全部角色卡时不误复活。
async function testPartialEvictionAndDeleteGuard(browser) {
    const { context, page, errors } = await openApp(browser, { persistFiles: true });
    try {
        const largeAvatar = 'data:image/png;base64,' + 'A'.repeat(70000);
        await page.evaluate(async largeAvatar => {
            const card = { uuid: 'evict-card', name: '防驱逐测试卡', description: '完整角色设定', avatar: largeAvatar };
            await RPHubStorage.saveCharacterLibrary([card]);
            await RPHubStorage.setScopedStoredValue('chat', 'evict-card', [
                { id: 'u-1', role: 'user', content: '第一轮提问' },
                { id: 'a-1', role: 'assistant', content: '第一轮回答' }
            ]);
            const largeMem = Array.from({ length: 6 }, (_, i) => ({
                id: 'mem-' + i,
                turn: i + 1,
                summary: '重要分块记忆-' + i + '-' + 'M'.repeat(200 * 1024),
                classicMemory: true,
                enabled: true,
                sourceAssistantIds: i === 0 ? ['a-1'] : ['a-extra-' + i]
            }));
            await RPHubStorage.replaceMemoryScopeList('evict-card', largeMem);
            await RPHubStorage.setScopedStoredValue('branches', 'evict-card', {
                activeBranchId: 'main',
                branches: [{ id: 'main', name: '主线' }]
            });
            await RPLocalStore.flush();
        }, largeAvatar);

        const preSnapshot = await page.evaluate(async () => {
            const fileCount = Object.keys(window.__qaNativeFiles).length;
            const db = RPHubStorage.getMainDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                const store = tx.objectStore('store');
                store.clear();
                store.put({ apiUrl: 'https://api.example.invalid/v1', theme: 'classic' }, 'rp_hub_settings');
                store.put([
                    { id: 'u-1', role: 'user', content: '第一轮提问' },
                    { id: 'a-1', role: 'assistant', content: '第一轮回答' },
                    { id: 'u-2', role: 'user', content: '驱逐后新增聊天内容' }
                ], 'rp_hub_chat_evict-card');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            return { fileCount };
        });
        assert.ok(preSnapshot.fileCount > 0, 'Local files must exist before eviction');

        await page.reload();
        await ready(page);

        const recovered = await page.evaluate(async () => {
            const dir = await RPHubStorage.readCharacterDirectory();
            const fullCard = dir[0] ? await RPHubStorage.readCharacter(dir[0]) : null;
            const chat = await RPHubStorage.getScopedStoredValue('chat', 'evict-card');
            const mem = await RPHubStorage.readMemoryState('evict-card');
            const branches = await RPHubStorage.getScopedStoredValue('branches', 'evict-card');
            const toastText = (qa.toasts || []).map(t => t.message || t.text || '').join('\n');
            return {
                cardCount: dir.length,
                cardUuid: dir[0]?.uuid,
                cardDesc: fullCard?.description,
                avatarLength: fullCard?.avatar?.length || 0,
                chatLength: chat?.length || 0,
                lastChat: chat?.at(-1)?.content || '',
                memLength: mem?.list?.length || 0,
                memFirstPrefix: mem?.list?.[0]?.summary?.slice(0, 8) || '',
                branchesCount: branches?.branches?.length || 0,
                nativeFileCount: Object.keys(window.__qaNativeFiles).length,
                toastText,
            };
        });

        assert.equal(recovered.cardCount, 1, 'Card must be restored from local mirror after partial eviction');
        assert.equal(recovered.cardUuid, 'evict-card');
        assert.equal(recovered.cardDesc, '完整角色设定');
        assert.equal(recovered.avatarLength, largeAvatar.length, 'Large avatar must be restored intact');
        assert.equal(recovered.chatLength, 3, 'Newer chat after eviction must be preserved without rollback');
        assert.equal(recovered.lastChat, '驱逐后新增聊天内容');
        assert.equal(recovered.memLength, 6, 'Classic memories must be recovered from local mirror');
        assert.equal(recovered.memFirstPrefix, '重要分块记忆-0');
        assert.equal(recovered.branchesCount, 1, 'Branches must be recovered from local mirror');
        assert.ok(recovered.nativeFileCount >= preSnapshot.fileCount, 'Partial eviction must never wipe surviving mirror files');
        assert.ok(recovered.toastText.includes('自动找回'), 'User must be notified when auto-recovery runs');

        await page.evaluate(async () => {
            await RPHubStorage.saveCharacterLibrary([]);
            await RPHubStorage.setStoredValue('settings', { apiUrl: 'https://api.example.invalid/v1' });
            await RPLocalStore.flush();
        });
        await page.reload();
        await ready(page);
        const afterRealDelete = await page.evaluate(async () => (await RPHubStorage.readCharacterDirectory()).length);
        assert.equal(afterRealDelete, 0, 'Intentional deletion of all cards must stay empty');
        assert.deepEqual(errors, []);
        console.log('PASS 1a: partial eviction mirror protection & auto-recovery (and real deletion guard)');
    } finally {
        await context.close();
    }
}

// 1b) >4MB 真实分块记忆目录（rphubMemory: 1 + __rp_mem__: 分片）在局部驱逐后的恢复验证
async function testChunkedMemoryPartialEviction(browser) {
    const context = await browser.newContext();
    await context.addInitScript(installFiles, { persistFiles: false, skin: null });
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
        let files = {};
        async function loadScripts() {
            await page.goto(origin + '/RP-Hub/chunked-eviction');
            await page.evaluate(saved => Object.assign(__qaNativeFiles, saved), files);
            for (const file of ['vendor/vue.global.prod.js', 'js/local-files.js', 'js/stream-import.js']) {
                await page.addScriptTag({ content: source(file) });
            }
            await page.addScriptTag({ content: source('js/data-services.js').split('// --- Shared summary memory utilities ---')[0] });
            await page.evaluate(() => RPHubStorage.initDB());
        }

        await loadScripts();
        const seeded = await page.evaluate(async () => {
            await RPHubStorage.saveCharacterLibrary([{ uuid: 'chunk-mem-card', name: '分块记忆驱逐卡' }]);
            const largeMem = Array.from({ length: 6 }, (_, i) => ({
                id: 'chunk-mem-' + i,
                turn: i + 1,
                summary: '超大记忆-' + i + '-' + 'Z'.repeat(900 * 1024),
                classicMemory: true,
                enabled: true
            }));
            await RPHubStorage.replaceMemoryScopeList('chunk-mem-card', largeMem);
            await RPHubStorage.setScopedStoredValue('chat', 'chunk-mem-card', [
                { id: 'u1', role: 'user', content: '你好' },
                { id: 'a1', role: 'assistant', content: '在的' }
            ]);
            await RPLocalStore.flush();
            const db = RPHubStorage.getMainDb();
            const keys = await RPHubStorage.readStorageKeys(db);
            const rawDir = await new Promise((resolve, reject) => {
                const req = db.transaction('store').objectStore('store').get('rp_hub_classic_memories_chunk-mem-card');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            return {
                rphubMemory: rawDir?.rphubMemory,
                memChunkKeys: keys.filter(k => k.startsWith('__rp_mem__:')).length,
                nativeKeys: Object.keys(__qaNativeFiles).length
            };
        });
        assert.equal(seeded.rphubMemory, 1, 'Seeded memory >4MB must create rphubMemory: 1 chunk directory');
        assert.ok(seeded.memChunkKeys >= 2, 'Seeded memory must create >=2 __rp_mem__: chunk keys');

        // 模拟局部驱逐：清掉 rp_hub_characters、rphubMemory 目录及 __rp_mem__ 分片，仅写回零散设置与新聊天
        files = await page.evaluate(async () => {
            const db = RPHubStorage.getMainDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                const store = tx.objectStore('store');
                store.clear();
                store.put({ theme: 'classic' }, 'rp_hub_settings');
                store.put([
                    { id: 'u1', role: 'user', content: '你好' },
                    { id: 'a1', role: 'assistant', content: '在的' },
                    { id: 'u2', role: 'user', content: '局部驱逐后的新增提问' }
                ], 'rp_hub_chat_chunk-mem-card');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            db.close();
            return __qaNativeFiles;
        });

        await loadScripts();
        const after = await page.evaluate(async () => {
            const cards = await RPHubStorage.readCharacterDirectory();
            const mem = await RPHubStorage.readMemoryState('chunk-mem-card');
            const chat = await RPHubStorage.getScopedStoredValue('chat', 'chunk-mem-card');
            return {
                cards: cards.length,
                memCount: mem?.list?.length || 0,
                memLastSummaryLen: mem?.list?.at(-1)?.summary?.length || 0,
                chatLen: chat?.length || 0,
                chatLast: chat?.at(-1)?.content || '',
                noticeCards: window.__rpLocalRecoveryNotice?.cards || 0
            };
        });

        assert.equal(after.cards, 1);
        assert.equal(after.memCount, 6, 'All 6 chunked memories must be restored from rphubMemory directory + __rp_mem__ shards');
        assert.ok(after.memLastSummaryLen > 900 * 1024);
        assert.equal(after.chatLen, 3);
        assert.equal(after.chatLast, '局部驱逐后的新增提问');
        assert.equal(after.noticeCards, 1);
        assert.deepEqual(errors, []);
        console.log('PASS 1b: >4MB rphubMemory chunked memories recover cleanly after partial eviction');
    } finally {
        await context.close();
    }
}

async function testInterruptedMirrorStartup(browser, partial) {
    const context = await browser.newContext();
    await context.addInitScript(installFiles, { persistFiles: false, skin: null });
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }));
    const page = await context.newPage();
    const cover = 'data:image/png;base64,' + 'A'.repeat(70000);
    const cards = [
        { uuid: 'mirror-first', name: '同名卡', avatar: cover, extension: { nested: ['完整卡体', 42] } },
        { uuid: 'mirror-second', name: '同名卡', description: '另一张卡', worldInfo: [{ comment: '设定', content: '世界书正文' }] }
    ];
    let files = {};
    const loadScripts = async () => {
        await page.goto(origin + '/RP-Hub/interrupted-mirror');
        await page.evaluate(saved => Object.assign(__qaNativeFiles, saved), files);
        for (const file of ['vendor/vue.global.prod.js', 'js/local-files.js', 'js/backup-format.js', 'js/stream-import.js']) {
            await page.addScriptTag({ content: source(file) });
        }
        await page.addScriptTag({ content: source('js/data-services.js').split('// --- Shared summary memory utilities ---')[0] });
    };
    try {
        await loadScripts();
        files = await page.evaluate(async ({ cards, partial }) => {
            await RPHubStorage.initDB();
            await RPHubStorage.saveCharacterLibrary(cards);
            await RPHubStorage.setScopedStoredValue('chat', cards[0].uuid, [{ role: 'user', content: '文件副本中的聊天' }]);
            await RPHubStorage.replaceMemoryScopeList(cards[1].uuid, Array.from({ length: 5 }, (_, i) => ({
                id: 'memory-' + i, turn: i + 1, summary: i + '：' + 'M'.repeat(920 * 1024), classicMemory: true
            })));
            await RPLocalStore.flush();
            const db = RPHubStorage.getMainDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                const store = tx.objectStore('store');
                store.clear();
                if (partial) store.put([{ role: 'user', content: '主库中更新的聊天' }], 'rp_hub_chat_' + cards[0].uuid);
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            return __qaNativeFiles;
        }, { cards, partial });
        const cardFiles = files => Object.fromEntries(Object.entries(files).filter(([key]) =>
            key.endsWith('/角色卡.json') || key.endsWith('/封面数据.json')));
        const savedCardFiles = cardFiles(files);
        const inventory = JSON.parse(files['个人数据/文件索引.json'].text);
        assert.ok(Object.keys(inventory).some(key => key.startsWith('__rp_mem__:')));

        const steps = partial ? ['chunk', 'directory', 'complete'] : ['second card', 'complete'];
        let recoveryRevision;
        for (const step of steps) {
            await loadScripts();
            const state = await page.evaluate(async step => {
                const originalPut = IDBObjectStore.prototype.put;
                const writes = [];
                IDBObjectStore.prototype.put = function (value, key) {
                    if (this.transaction.db.name === 'RPHubDB' && typeof key === 'string') {
                        const batch = key === 'rp_hub_characters' && Array.isArray(value);
                        const failure = step === 'second card' && key.startsWith('__rp_card__:') && value.uuid === 'mirror-second'
                            || step === 'chunk' && key.startsWith('__rp_mem__:') && key.endsWith(':1')
                            || step === 'directory' && key === 'rp_hub_characters';
                        if (batch || failure) {
                            writes.push(batch ? 'blocked array' : step);
                            throw new DOMException("Failed to execute 'put' on 'IDBObjectStore': Data cannot be cloned, out of memory.", 'DataCloneError');
                        }
                    }
                    return originalPut.call(this, value, key);
                };
                let error;
                try { await RPHubStorage.initDB(); }
                catch (failure) { error = failure.message; }
                const db = await new Promise((resolve, reject) => {
                    const request = indexedDB.open('RPHubDB');
                    request.onsuccess = () => resolve(request.result);
                    request.onerror = () => reject(request.error);
                });
                const get = key => new Promise((resolve, reject) => {
                    const request = db.transaction('store').objectStore('store').get(key);
                    request.onsuccess = () => resolve(request.result);
                    request.onerror = () => reject(request.error);
                });
                const directory = await get('rp_hub_characters');
                const revision = await get('__rp_local_mirror_recovery');
                const memoryComplete = !!(await get('rp_hub_classic_memories_mirror-second'));
                const keys = await RPHubStorage.readStorageKeys(db);
                db.close();
                return { error, writes, directory, revision, memoryComplete, keys, files: __qaNativeFiles };
            }, step);
            files = state.files;
            assert.deepEqual(cardFiles(files), savedCardFiles);
            if (step === 'complete') {
                assert.equal(state.error, undefined);
                assert.deepEqual(state.writes, []);
                assert.equal(state.revision, undefined);
                assert.equal(state.directory?.rphubCardLibrary, 1);
                assert.equal(state.directory.cards.length, 2);
                assert.equal(state.keys.filter(key => key.startsWith('__rp_card__:')).length, 2);
            } else {
                assert.deepEqual(state.writes, [step]);
                assert.match(state.error, /Data cannot be cloned, out of memory/);
                assert.equal(state.directory, undefined);
                assert.ok(state.revision);
                recoveryRevision ||= state.revision;
                assert.equal(state.revision, recoveryRevision);
                assert.equal(state.memoryComplete, step === 'directory');
            }
        }
        const result = await page.evaluate(async () => {
            const directory = await RPHubStorage.readCharacterDirectory();
            const [first, second] = await Promise.all(directory.map(card => RPHubStorage.readCharacter(card)));
            const chat = await RPHubStorage.getScopedStoredValue('chat', first.uuid);
            const memory = await RPHubStorage.readMemoryState(second.uuid);
            return { first, second, chat: chat[0].content, memory: memory.list.map(item => item.summary.length) };
        });
        assert.deepEqual(result.first.extension, cards[0].extension);
        assert.equal(result.first.avatar, cover);
        assert.deepEqual(result.second.worldInfo, cards[1].worldInfo);
        assert.notEqual(result.first.storageFolder, result.second.storageFolder);
        assert.equal(result.chat, partial ? '主库中更新的聊天' : '文件副本中的聊天');
        assert.deepEqual(result.memory, Array(5).fill(920 * 1024 + 2));
        console.log('PASS 1c: interrupted mirror recovery with ' + (partial ? 'partial' : 'empty') + ' database');
    } finally {
        await context.close();
    }
}

async function testLegacyStartupWithoutArrayPut(browser) {
    const { context, page, errors } = await openApp(browser, {
        persistFiles: true,
        injectInit: () => {
            if (!sessionStorage.getItem('reject-legacy-array-write')) return;
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (value, key) {
                if (this.transaction.db.name === 'RPHubDB' && key === 'rp_hub_characters' && Array.isArray(value))
                    throw new DOMException('Large legacy array cannot be cloned', 'DataCloneError');
                return put.call(this, value, key);
            };
        }
    });
    try {
        await page.evaluate(async () => {
            const db = RPHubStorage.getMainDb();
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                tx.objectStore('store').put([{ uuid: 'legacy-card', name: '旧目录', legacyExtension: { value: 73 } }], 'rp_hub_characters');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            sessionStorage.setItem('reject-legacy-array-write', '1');
        });
        await page.reload();
        await ready(page);
        const card = await page.evaluate(async () => {
            const [entry] = await RPHubStorage.readCharacterDirectory();
            return RPHubStorage.readCharacter(entry);
        });
        assert.equal(card.uuid, 'legacy-card');
        assert.equal(card.storageFolder, '旧目录');
        assert.deepEqual(card.legacyExtension, { value: 73 });
        assert.deepEqual(errors, []);
        console.log('PASS 1d: legacy array migrates through the app without an array put at startup');
    } finally {
        await context.close();
    }
}

async function testStartupWithPendingDatabaseList(browser) {
    const { context, page, errors } = await openApp(browser, {
        persistFiles: true,
        injectInit: () => {
            if (!sessionStorage.getItem('qa-hang-database-list')) return;
            window.qaDatabaseListCalls = 0;
            indexedDB.databases = () => {
                window.qaDatabaseListCalls++;
                return new Promise(() => {});
            };
        }
    });
    try {
        await page.evaluate(async () => {
            await RPHubStorage.saveCharacterLibrary([{ uuid: 'startup-list-card', name: '数据库清单测试卡' }]);
            await RPHubStorage.setScopedStoredValue('chat', 'startup-list-card', [{ role: 'user', content: '原聊天' }]);
            sessionStorage.setItem('qa-hang-database-list', '1');
        });
        await page.reload();
        await page.waitForFunction(() => window.__rpDataReady, null, { timeout: 12000 });
        const recovered = await page.evaluate(async () => ({
            listCalls: window.qaDatabaseListCalls,
            cards: (await RPHubStorage.readCharacterDirectory()).map(card => card.uuid),
            chat: (await RPHubStorage.getScopedStoredValue('chat', 'startup-list-card'))[0].content
        }));
        assert.deepEqual(recovered, { listCalls: 1, cards: ['startup-list-card'], chat: '原聊天' });
        assert.deepEqual(errors, []);
        console.log('PASS 1e: pending database list falls back to opening named databases and preserves the old data');
    } finally {
        await context.close();
    }
}

async function testStartupErrorAndDiagnostics(browser) {
    const { context, page, errors } = await openApp(browser, {
        waitForReady: false,
        injectInit: () => {
            const open = indexedDB.open.bind(indexedDB);
            window.qaMainOpenCalls = 0;
            indexedDB.open = (name, ...args) => {
                if (name !== 'RPHubDB') return open(name, ...args);
                const request = { error: new DOMException('测试专用错误原文', 'UnknownError') };
                if (++window.qaMainOpenCalls === 1) setTimeout(() => request.onerror?.(), 0);
                return request;
            };
            Object.defineProperty(navigator, 'clipboard', { value: {
                async writeText(text) { window.qaCopiedStartup = JSON.parse(text); }
            } });
        }
    });
    try {
        await page.waitForFunction(() => window.__rpDataError === true, null, { timeout: 6000 });
        assert.equal(await page.evaluate(() => window.qaMainOpenCalls), 1);
        const status = page.locator('.rphub-splash-status span');
        await status.filter({ hasText: '打开主数据库' }).waitFor();
        assert.match(await status.textContent(), /打开主数据库/);
        await page.getByRole('button', { name: '复制启动诊断' }).click();
        const copy = await page.evaluate(() => window.qaCopiedStartup.startup);
        assert.equal(copy.stage, '打开主数据库');
        assert.equal(copy.error, 'UnknownError');
        assert.equal('detail' in copy, false);
        assert.ok(!JSON.stringify(copy).includes('测试专用错误原文'));

        await page.evaluate(() => {
            window.__rpDataError = false;
            const now = Date.now.bind(Date);
            Date.now = () => now() + 26000;
            window.__rpBootStage = '恢复角色卡';
            window.__rpDbBoot = { stage: '恢复角色卡', current: 1, total: 3, since: Date.now() };
        });
        await page.waitForFunction(() => document.querySelector('.rphub-splash-status span')?.textContent.includes('恢复角色卡 1/3'));
        await page.evaluate(() => { window.__rpBootStage = '检查导入暂存'; });
        await page.waitForFunction(() => document.querySelector('.rphub-splash-status span')?.textContent.includes('检查导入暂存'));
        assert.deepEqual(errors, []);
        console.log('PASS 1f: single failed open, safe diagnostic copy, and live splash stage after 25 seconds');
    } finally {
        await context.close();
    }
}

// 2) 备份导出残档拦路闸：激活角色下记忆降级或主库缺 rp_hub_characters 时拦截手动与自动备份
async function testIncompleteBackupGate(browser) {
    const { context, page, errors } = await openApp(browser);
    try {
        await page.evaluate(async () => {
            await RPHubStorage.saveCharacterLibrary([{ uuid: 'gate-card', name: '闸门测试卡', description: 'desc' }]);
            await RPHubStorage.replaceMemoryScopeList('gate-card', [{ id: 'm1', turn: 1, summary: '正常记忆', classicMemory: true, enabled: true }]);
            await RPHubStorage.setStoredValue('last_active_char', 0);
            await RPHubStorage.setStoredValue('last_active_char_id', 'gate-card');
        });
        await page.reload();
        await ready(page);

        const activeUuid = await page.evaluate(() => qa.currentCharacter?.uuid);
        assert.equal(activeUuid, 'gate-card', 'Target character must be active before running gate checks');

        const gateResults = await page.evaluate(async () => {
            let pickerCalls = 0;
            window.showSaveFilePicker = async () => {
                pickerCalls++;
                return { createWritable: async () => ({ write() {}, close() {}, async abort() {} }) };
            };
            // Case A: classicMemoryLoad 处于 error 降级态
            Object.assign(qa.classicMemoryLoad, { status: 'error', error: '记忆读取失败，原记录已保留。' });
            await qa.exportAllData();
            const exportErrMem = qa.backupTask.error;
            qa.backupTask.active = false;
            await qa.performDailyAutoBackup(true);
            const autoToastMem = (qa.toasts || []).map(t => t.message || '').join('\n');
            const callsAfterCaseA = pickerCalls;

            // Case B: 主库缺少 rp_hub_characters 但内存列表非空
            Object.assign(qa.classicMemoryLoad, { status: 'ready', error: '' });
            const db = RPHubStorage.getMainDb();
            const savedChars = await new Promise((resolve, reject) => {
                const req = db.transaction('store').objectStore('store').get('rp_hub_characters');
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                tx.objectStore('store').delete('rp_hub_characters');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            qa.backupTask.error = '';
            await qa.exportAllData();
            const exportErrMissingChars = qa.backupTask.error;
            qa.backupTask.active = false;
            const callsAfterCaseB = pickerCalls;

            // Case C: 恢复 rp_hub_characters 后正常导出可通过
            await new Promise((resolve, reject) => {
                const tx = db.transaction('store', 'readwrite');
                tx.objectStore('store').put(savedChars, 'rp_hub_characters');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            qa.backupTask.error = '';
            await qa.exportAllData();
            const exportOkErr = qa.backupTask.error;
            return { pickerCalls, callsAfterCaseA, callsAfterCaseB, exportErrMem, autoToastMem, exportErrMissingChars, exportOkErr };
        });

        assert.equal(gateResults.callsAfterCaseA, 0, 'Blocked memory-error export must not open file picker');
        assert.equal(gateResults.callsAfterCaseB, 0, 'Blocked missing-characters export must not open file picker');
        assert.equal(gateResults.pickerCalls, 1, 'Only valid export opens file picker once');
        assert.ok(gateResults.exportErrMem.includes('记忆尚未读取成功'), 'Manual export must block when memory failed to load');
        assert.ok(gateResults.autoToastMem.includes('记忆尚未读取成功'), 'Auto backup must block when memory failed to load');
        assert.ok(gateResults.exportErrMissingChars.includes('缺少角色卡记录'), 'Manual export must block when rp_hub_characters is missing');
        assert.equal(gateResults.exportOkErr, '', 'Valid export must pass cleanly');
        assert.deepEqual(errors, []);
        console.log('PASS 2: incomplete backup gate blocks both manual export & auto-backup without false success');
    } finally {
        await context.close();
    }
}

// 3) 流式导入：Worker + Client 真实链路下 backing store 报错翻译成大白话中文 + 低空间预警 + recover() 容错
async function testImportStorageDiagnosticsAndRecovery(browser) {
    const { context, page, errors } = await openApp(browser, {
        injectInit: () => {
            try {
                Object.defineProperty(navigator, 'storage', {
                    configurable: true,
                    value: {
                        estimate: async () => ({ quota: 200 * 1048576, usage: 195 * 1048576 }),
                        persist: async () => true,
                        persisted: async () => true,
                    }
                });
            } catch (_) {}
            const origOpen = IDBFactory.prototype.open;
            IDBFactory.prototype.open = function (name) {
                if (name === 'RPHubStagingDB') {
                    const req = {
                        onerror: null, onsuccess: null, onupgradeneeded: null, onblocked: null,
                        error: new DOMException('Internal error opening backing store for indexedDB.open.', 'UnknownError')
                    };
                    setTimeout(() => { if (typeof req.onerror === 'function') req.onerror({ target: req }); }, 0);
                    return req;
                }
                return origOpen.apply(this, arguments);
            };
        },
        routeFilter: (route, _request, url, file) => {
            if (!url.pathname.endsWith('stream-import-worker.js')) return false;
            const workerHook = `
(() => {
    const origOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name) {
        if (name === 'RPHubStagingDB') {
            const req = {
                onerror: null, onsuccess: null, onupgradeneeded: null, onblocked: null,
                error: new DOMException('Internal error opening backing store for indexedDB.open.', 'UnknownError')
            };
            setTimeout(() => { if (typeof req.onerror === 'function') req.onerror({ target: req }); }, 0);
            return req;
        }
        return origOpen.apply(this, arguments);
    };
})();
`;
            return route.fulfill({
                contentType: 'application/javascript',
                body: workerHook + '\n' + fs.readFileSync(file, 'utf8')
            });
        }
    });
    try {
        assert.equal(await page.evaluate(() => window.__rpDataReady), true);

        const sampleBackup = JSON.stringify({
            type: 'rp-hub-complete-backup',
            __rphub_backup__: 1,
            version: 8,
            entries: [
                { key: 'rp_hub_characters', value: [{ uuid: 'imp-1', name: '导入测试卡', description: 'hello' }] }
            ],
            databases: {},
            webStorage: { localStorage: {} }
        });
        await page.evaluate(() => qa.navigateWorkspace('backup'));
        await page.locator('.backup-page:visible input[type=file]').first().setInputFiles({
            name: 'test-low-space.json',
            mimeType: 'application/json',
            buffer: Buffer.from(sampleBackup)
        });
        await page.waitForFunction(() => qa.streamImportPanel.state.phase === 'confirm' && !!qa.streamImportPanel.state.storageWarning, null, { timeout: 10000 });
        await page.getByRole('button', { name: '确认恢复', exact: true }).click();
        await page.waitForFunction(() => qa.streamImportPanel.state.phase === 'failed', { timeout: 10000 });
        await page.waitForFunction(() => !!qa.streamImportPanel.state.storageWarning, { timeout: 5000 });
        const result = await page.evaluate(() => ({
            phase: qa.streamImportPanel.state.phase,
            error: qa.streamImportPanel.state.error,
            warning: qa.streamImportPanel.state.storageWarning,
        }));
        assert.equal(result.phase, 'failed');
        assert.match(result.error, /无法打开导入暂存数据库.*重试.*原数据未改动.*backing store/i);
        assert.doesNotMatch(result.error, /手机可用存储空间不足|磁盘已满|2 GB/, 'A failed database open does not prove a full disk');
        assert.match(result.warning, /浏览器存储配额余量约 5 MB.*分批处理/, 'Low browser quota must produce an actionable warning');

        const clientFormat = await page.evaluate(async () => {
            let caught = '';
            try { await RPStreamImport.database(); }
            catch (err) { caught = err.message; }
            return caught;
        });
        assert.match(clientFormat, /无法打开导入暂存数据库.*重试.*backing store/i);

        const recoverOk = await page.evaluate(async () => {
            const origDbs = indexedDB.databases;
            indexedDB.databases = async () => [{ name: 'RPHubDB', version: 2 }, { name: 'RPHubStagingDB', version: 1 }];
            try {
                await RPStreamImport.recover(RPHubStorage.getMainDb());
                return true;
            } finally {
                indexedDB.databases = origDbs;
            }
        });
        assert.equal(recoverOk, true, 'recover() must tolerate unopenable staging DB when no commit marker exists');
        assert.deepEqual(errors, []);
        console.log('PASS 3: Worker + UI backing store error translation, storage warning & tolerant recover()');
    } finally {
        await context.close();
    }
}

// 4) 补录记忆幽灵 2/2 假进度与向量总数跳变修复
async function testBackfillSkipsEmptyTurnsCleanly(browser) {
    let summaryCalls = 0;
    const { context, page, errors } = await openApp(browser, {
        apiHandler: (route, request, url) => {
            if (url.pathname.endsWith('/chat/completions')) {
                summaryCalls++;
                return route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({ choices: [{ message: { content: '新增的第4轮总结内容。' } }] })
                });
            }
            if (url.pathname.endsWith('/embeddings')) {
                const payload = JSON.parse(request.postData() || '{}');
                const inputs = Array.isArray(payload.input) ? payload.input : [payload.input || ''];
                return route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({ data: inputs.map((_, index) => ({ index, embedding: [0.1, 0.2, 0.3, 0.4] })) })
                });
            }
            return route.abort();
        }
    });
    try {
        await page.evaluate(async () => {
            const card = { uuid: 'ghost-card', name: '幽灵轮次测试卡', description: 'd' };
            await RPHubStorage.saveCharacterLibrary([card]);
            await RPHubStorage.setStoredValue('last_active_char', 0);
            await RPHubStorage.setStoredValue('last_active_char_id', 'ghost-card');
            await RPHubStorage.setStoredValue('settings', {
                apiUrl: 'https://mock-api.invalid/v1',
                apiKey: 'sk-test-1234',
                model: 'test-model'
            });
            await RPHubStorage.setStoredValue('memory_settings', {
                enabled: true,
                mode: 'enhanced',
                classicModel: 'test-model',
                embeddingModel: 'test-emb',
                classicConcurrency: 1
            });
            await RPHubStorage.setScopedStoredValue('chat', 'ghost-card', [
                { id: 'u1', role: 'user', content: '第一轮正常问题' },
                { id: 'a1', role: 'assistant', content: '第一轮正常回答' },
                { id: 'u2', role: 'user', content: '第二轮未闭合think提问' },
                { id: 'a2', role: 'assistant', content: '<think>\n未闭合思考标签吞掉的正文' },
                { id: 'u3', role: 'user', content: '第三轮空回复提问' },
                { id: 'a3', role: 'assistant', content: '' }
            ]);
            await RPHubStorage.replaceMemoryScopeList('ghost-card', [
                {
                    id: 'mem-1',
                    no: 1,
                    turn: 1,
                    summary: '第一轮已有总结。',
                    classicMemory: true,
                    enabled: true,
                    sourceUserIds: ['u1'],
                    sourceAssistantIds: ['a1'],
                    sourceUserText: '第一轮正常问题',
                    sourceAssistantText: '第一轮正常回答',
                    embedding: [0.1, 0.2, 0.3, 0.4],
                    embeddingModel: 'test-emb'
                }
            ]);
        });
        await page.reload();
        await ready(page);

        assert.equal(await page.evaluate(() => qa.currentCharacter?.uuid), 'ghost-card');

        for (let attempt = 1; attempt <= 2; attempt++) {
            await page.evaluate(() => qa.startBatchMemoryExtraction());
            await page.waitForFunction(() => qa.memoryBackfillProgress.status === 'done', { timeout: 10000 });
            const snap = await page.evaluate(() => ({
                status: qa.memoryBackfillProgress.status,
                message: qa.memoryBackfillProgress.message,
                stages: qa.memoryBackfillProgress.stages.map(s => ({ key: s.key, current: s.current, total: s.total }))
            }));
            const summaryStage = snap.stages.find(s => s.key === 'summary');
            const vectorStage = snap.stages.find(s => s.key === 'vector');
            assert.equal(summaryCalls, 0, `Attempt ${attempt}: no summary API call should happen`);
            assert.equal(summaryStage.total, 0, `Attempt ${attempt}: empty/unclosed-cot turns must not create ghost 2/2 progress`);
            assert.equal(vectorStage.total, 1, `Attempt ${attempt}: vector total must not inflate with ghost turns`);
            assert.equal(vectorStage.current, 1);
            assert.ok(snap.message.includes('跳过 2 轮'), `Attempt ${attempt}: completion note should explain skipped 2 empty turns`);
        }

        await page.evaluate(async () => {
            const chat = await RPHubStorage.getScopedStoredValue('chat', 'ghost-card');
            chat.push({ id: 'u4', role: 'user', content: '第四轮有效问题' });
            chat.push({ id: 'a4', role: 'assistant', content: '第四轮有效回复内容' });
            qa.chatHistory = chat;
            await RPHubStorage.setScopedStoredValue('chat', 'ghost-card', chat);
            await qa.startBatchMemoryExtraction();
        });
        await page.waitForFunction(() => !qa.isActiveBatchExtracting && qa.memoryBackfillProgress.status === 'done', { timeout: 10000 });
        const afterReal = await page.evaluate(() => ({
            message: qa.memoryBackfillProgress.message,
            stages: qa.memoryBackfillProgress.stages.map(s => ({ key: s.key, current: s.current, total: s.total })),
            memCount: qa.memoryStats.activeTotal
        }));
        const realSummary = afterReal.stages.find(s => s.key === 'summary');
        const realVector = afterReal.stages.find(s => s.key === 'vector');
        assert.equal(summaryCalls, 1, 'Exactly one real uncovered turn must trigger one summary request');
        assert.equal(realSummary.current, 1);
        assert.equal(realSummary.total, 1);
        assert.equal(realVector.total, 2, 'Vector denominator must match actual valid summary count (2)');
        assert.equal(realVector.current, 2);
        assert.equal(afterReal.memCount, 2);
        assert.deepEqual(errors, []);
        console.log('PASS 4: backfill skips empty/unclosed-think turns cleanly without ghost 2/2 or vector shrink');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await testPartialEvictionAndDeleteGuard(browser);
        await testChunkedMemoryPartialEviction(browser);
        await testInterruptedMirrorStartup(browser, false);
        await testInterruptedMirrorStartup(browser, true);
        await testLegacyStartupWithoutArrayPut(browser);
        await testStartupWithPendingDatabaseList(browser);
        await testStartupErrorAndDiagnostics(browser);
        await testIncompleteBackupGate(browser);
        await testImportStorageDiagnosticsAndRecovery(browser);
        await testBackfillSkipsEmptyTurnsCleanly(browser);
        console.log('ALL STARTUP / EVICTION / BACKUP GATE / IMPORT DIAGNOSTIC / BACKFILL TESTS PASSED');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
