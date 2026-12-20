const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '..', 'web'));
const origin = 'https://sta1n156.github.io';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const scenario of ['overwrite', 'skip', 'write-failure']) {
            const strategy = scenario === 'skip' ? 'skip' : 'overwrite';
            const context = await browser.newContext({ viewport: { width: 412, height: 860 } });
            await context.route('**/*', route => {
                const url = new URL(route.request().url());
                if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
                const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
                if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                    return route.fulfill({ status: 404, body: '' });
                return route.fulfill({ path: file, contentType: { '.js': 'application/javascript',
                    '.css': 'text/css', '.html': 'text/html' }[path.extname(file)] || 'application/octet-stream' });
            });
            const page = await context.newPage();
            const ready = async () => {
                await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
                await page.evaluate(() => {
                    window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                    qa.showUserSetupModal = false;
                    qa.closeAnnouncement();
                });
            };
            await page.goto(origin + '/RP-Hub/');
            await ready();
            await page.evaluate(async ({ strategy, scenario }) => {
                const includeEmptySourceBranch = strategy === 'overwrite';
                const scope = RPHubStoryBranches.getStoryBranchScopeId;
                const runtime = mood => ({ variableState: { mood },
                    changeLog: [{ turn: 1, changes: { mood: { from: '初始', to: mood } } }] });
                const template = (id, name, type, scoped, topLevel = '当前界面') => ({
                    id, name, scope: type, htmlTemplate: '<p>{{mood}}</p>', enabled: true,
                    initialVariableState: { mood: '初始', ...(id === 'new-ui' ? { added: 42 } : {}) },
                    runtimeByCharacter: Object.fromEntries(scoped.map(([id, branch, mood]) => [scope(id, branch), runtime(mood)])),
                    ...runtime(topLevel)
                });
                const old = { uuid: 'old-card', name: '版本迁移验证 v1', first_mes: '', worldInfo: [], regexScripts: [],
                    uiTemplates: [template('old-ui', '角色面板', 'character', [
                        ['old-card', 'main', '旧主线'], ['old-card', 'old-route', '旧分支'],
                        ...(includeEmptySourceBranch ? [['old-card', 'empty-old', '空聊天源变量']] : [])
                    ], '旧分支'), template('legacy-ui', '旧格式面板', 'character', [], '旧主线旧格式')] };
                const current = { uuid: 'new-card', name: '版本迁移验证 v2', first_mes: '', worldInfo: [], regexScripts: [],
                    uiTemplates: [template('new-ui', '角色面板', 'character', [
                        ['new-card', 'main', '新版主线原值'], ['new-card', 'new-route', '新版同名原值'],
                        ['new-card', 'target-only', '新版独有分支'],
                        ...(includeEmptySourceBranch ? [['new-card', 'empty-target', '已有空源分支变量']] : [])
                    ]), template('new-legacy-ui', '旧格式面板', 'character', [], '新版旧格式初值')] };
                const global = template('global-ui', '角色面板', 'global', [
                    ['old-card', 'main', '全局旧主线'], ['old-card', 'old-route', '全局旧分支'],
                    ...(includeEmptySourceBranch ? [
                        ['old-card', 'empty-old', '全局空聊天源变量'], ['new-card', 'empty-target', '新版已有空源分支变量']
                    ] : []),
                    ['new-card', 'main', '全局新版主线原值'], ['new-card', 'target-only', '全局新版独有分支'],
                    ['another-card', 'main', '全局其他卡']
                ], '不可串入的全局顶层');
                qa.characters = [old, current];
                await RPHubStorage.saveCharacterLibrary(qa.characters);
                await RPHubStorage.setStoredValue('global_ui_templates', [global]);
                const branches = (id, route, more = []) => RPHubStorage.setScopedStoredValue('branches', id, {
                    activeBranchId: route, branches: [{ id: 'main', name: '主线' }, { id: route, name: '雨夜' }, ...more]
                });
                const chat = (id, branch, content) => RPHubStorage.setScopedStoredValue('chat', scope(id, branch), [
                    { id: id + branch, role: 'assistant', content, uiTemplateBlocks: { bottom: ['<p>历史 UI</p>'] } }
                ]);
                await branches(old.uuid, 'old-route', includeEmptySourceBranch ? [{ id: 'empty-old', name: '空源分支' }] : []);
                await branches(current.uuid, 'new-route', [
                    { id: 'target-only', name: '独有分支' },
                    ...(includeEmptySourceBranch ? [
                        { id: 'empty-target', name: '空源分支', floorCount: 7, messageCount: 7, wordCount: 99, updatedAt: 2222 }
                    ] : [])
                ]);
                await chat(old.uuid, 'main', '旧卡主线聊天');
                await chat(old.uuid, 'old-route', '旧卡分支聊天');
                if (strategy === 'skip') await chat(current.uuid, 'main', '保留新版主线聊天');
                await chat(current.uuid, 'target-only', '新版独有分支聊天');
                if (includeEmptySourceBranch) await chat(current.uuid, 'empty-target', '目标空源分支聊天保留');
            }, { strategy, scenario });
            await page.reload();
            await ready();
            await page.evaluate(async ({ strategy, scenario }) => {
                await qa.selectCharacter(strategy === 'skip' ? 1 : 0, false, { silent: strategy === 'skip' });
                await qa.openVersionMigration(0);
                qa.migrateTargetUuid = 'new-card';
                qa.migrateStrategy = strategy;
                if (scenario === 'write-failure') {
                    qa.migrateKeepOld = false;
                    window.RPHubStorage = Object.freeze({ ...RPHubStorage,
                        saveCharacterLibrary: async () => { throw new Error('Fixture write failure'); } });
                }
            }, { strategy, scenario });
            await page.getByRole('button', { name: '开始迁移', exact: true }).click({ timeout: 3000 });
            await page.getByText('迁移结果', { exact: true }).waitFor();
            if (scenario === 'write-failure') {
                await page.getByText('UI 变量或变更记录未完整写入，旧卡已保留。', { exact: true }).waitFor();
                const state = await page.evaluate(() => ({
                    keepSource: qa.characters.some(card => card.uuid === 'old-card'), deletePrompt: qa.showConfirmModal,
                    failed: qa.migrateReport.uiMigrationFailed
                }));
                assert.deepEqual(state, { keepSource: true, deletePrompt: false, failed: true });
                await context.close();
                console.log('PASS write failure is reported and the source card is retained');
                continue;
            }
            const snapshot = async () => page.evaluate(async () => {
                const directory = await RPHubStorage.getStoredValue('characters');
                const read = async id => (await RPHubStorage.readCharacter(directory.find(card => card.uuid === id))).uiTemplates;
                const [old, target, globals] = await Promise.all([read('old-card'), read('new-card'),
                    RPHubStorage.getStoredValue('global_ui_templates')]);
                return { old, target, global: globals[0], branches: await RPHubStorage.getScopedStoredValue('branches', 'new-card'),
                    savedMain: await RPHubStorage.getScopedStoredValue('chat', 'new-card'),
                    savedEmpty: await RPHubStorage.getScopedStoredValue('chat', 'new-card__branch__empty-target') };
            });
            const readRuntime = (template, card, branch = 'main') =>
                template.runtimeByCharacter[branch === 'main' ? card : card + '__branch__' + branch];
            const assertRuntime = (template, card, branch, mood, added) => {
                const entry = readRuntime(template, card, branch);
                assert.equal(entry?.variableState.mood, mood, card + ' / ' + branch + ' / ' + template.id);
                assert.equal(entry.changeLog[0].changes.mood.to, mood);
                if (added !== undefined) assert.equal(entry.variableState.added, added);
            };
            const saved = await snapshot();
            assertRuntime(saved.target[0], 'new-card', 'main', strategy === 'skip' ? '新版主线原值' : '旧主线');
            assertRuntime(saved.target[0], 'new-card', 'new-route', '旧分支', 42);
            assertRuntime(saved.target[0], 'new-card', 'target-only', '新版独有分支');
            assertRuntime(saved.old[0], 'old-card', 'old-route', '旧分支');
            assertRuntime(saved.global, 'new-card', 'new-route', '全局旧分支');
            assertRuntime(saved.global, 'new-card', 'main', strategy === 'skip' ? '全局新版主线原值' : '全局旧主线');
            assertRuntime(saved.global, 'another-card', 'main', '全局其他卡');
            if (strategy === 'overwrite') {
                assertRuntime(saved.target[0], 'new-card', 'empty-target', '已有空源分支变量');
                assertRuntime(saved.global, 'new-card', 'empty-target', '新版已有空源分支变量');
                assert.equal(saved.savedEmpty[0].content, '目标空源分支聊天保留');
                const preservedEmptyBranch = saved.branches.branches.find(branch => branch.id === 'empty-target');
                assert.deepEqual({ floorCount: preservedEmptyBranch.floorCount, messageCount: preservedEmptyBranch.messageCount,
                    wordCount: preservedEmptyBranch.wordCount, updatedAt: preservedEmptyBranch.updatedAt },
                    { floorCount: 7, messageCount: 7, wordCount: 99, updatedAt: 2222 },
                    'empty source does not reset target branch statistics');
            }
            if (strategy === 'overwrite') assertRuntime(saved.target[1], 'new-card', 'main', '旧主线旧格式');
            assert.equal(readRuntime(saved.target[1], 'new-card', 'new-route'), undefined);
            assert.equal(saved.savedMain[0].content, strategy === 'skip' ? '保留新版主线聊天' : '旧卡主线聊天');

            await page.reload();
            await ready();
            await page.evaluate(() => { qa.selectCharacter(1); });
            await page.waitForFunction(() => qa.currentCharacter?.uuid === 'new-card'
                && qa.switchingCharacterIndex < 0, null, { timeout: 12000 });
            const route = await page.evaluate(() => ({ mood: qa.currentCharacter.uiTemplates[0].variableState.mood,
                log: qa.currentCharacter.uiTemplates[0].changeLog[0]?.changes.mood.to,
                content: qa.chatHistory[0].content, historyPanel: qa.chatHistory[0].uiTemplateBlocks?.bottom[0] }));
            const main = await page.evaluate(() => {
                const runtime = qa.currentCharacter.uiTemplates[0].runtimeByCharacter?.['new-card'];
                return { mood: runtime?.variableState?.mood, log: runtime?.changeLog?.[0]?.changes?.mood?.to };
            });
            assert.deepEqual(route, { mood: '旧分支', log: '旧分支', content: '旧卡分支聊天', historyPanel: '<p>历史 UI</p>' });
            assert.equal(main.mood, strategy === 'skip' ? '新版主线原值' : '旧主线');
            await context.close();
            console.log('PASS UI state, change logs and snapshots by mapped branch, ' + strategy);
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
