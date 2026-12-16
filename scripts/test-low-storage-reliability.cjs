const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');

const root = path.resolve(__dirname, '..');
const webArg = process.argv.slice(2).find(value => !value.startsWith('--'));
const web = path.resolve(webArg || path.join(root, 'web'));
const onlyReadonly = process.argv.includes('--readonly');
const base = 'https://sta1n156.github.io/RP-Hub/';
const owner = 'low-space-regression';
const output = process.env.RPHUB_TEST_OUTPUT_DIR;
const reports = [];

async function openFixture(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 },
        hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
    try {
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(base)) return route.abort();
            const relative = decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html';
            const file = path.resolve(web, relative);
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            const contentType = { '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css',
                '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' }[path.extname(file)];
            return route.fulfill({ path: file, ...(contentType ? { contentType } : {}) });
        });
        const page = await context.newPage();
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                state.showUserSetupModal = false;
                state.showAnnouncement = false;
                state.backupTask.active = false;
            });
        };
        await page.goto(base);
        await ready();
        await page.evaluate(async owner => {
            const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const storage = window.RPHubStorage;
            await storage.saveCharacterLibrary([{ uuid: owner, name: '合成低空间测试卡', first_mes: '开场内容😀',
                regexScripts: [], worldInfo: [], uiTemplates: [], futureCardField: { opaque: '卡片扩展字段' } }]);
            await storage.setStoredValue('settings', { ...state.settings, temperature: 0.2,
                apiKey: 'sk-audit-known-secret', uiTemplateApiKey: 'sk-template-secret',
                futureSettingsField: { opaque: '保留未知字段😀', number: 73 } });
            await storage.setStoredValue('chat_' + owner, [
                { id: 'audit-user', role: 'user', content: '合成用户正文', futureMessageField: { retained: true } },
                { id: 'audit-assistant', role: 'assistant', content: '合成回复正文😀' }
            ]);
            await storage.setStoredValue('memory_settings', { memoryApiKey: 'sk-memory-secret', enabled: false });
            await storage.setStoredValue('token_usage_history', [{ date: '2026-12-15', tokens: 12 }]);
            await storage.setStoredValue('health_abort_fixture', { marker: '原数据仍应可读😀' });
            localStorage.setItem('audit-local-state', '本地状态😀');
        }, owner);
        await page.reload();
        await ready();
        return { context, page };
    } catch (error) {
        await context.close();
        throw error;
    }
}

// The native output is simulated. IndexedDB, the compiled application and its
// storage/backup code are real, isolated browser instances with synthetic data.
async function readonlyBackup(browser, skin, daily, scoped = false) {
    const { context, page } = await openFixture(browser, skin);
    try {
        const result = await page.evaluate(async ({ owner, daily, scoped }) => {
            const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const storage = window.RPHubStorage;
            const raw = key => new Promise((resolve, reject) => {
                const request = storage.getMainDb().transaction('store', 'readonly').objectStore('store').get(key);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            const directoryBefore = JSON.stringify(await raw('rp_hub_characters'));
            const historyBefore = JSON.stringify(await storage.getStoredValue('chat_' + owner));
            if (scoped) {
                // Simulate the first save failing: settings are available only in the running page.
                await new Promise((resolve, reject) => {
                    const tx = storage.getMainDb().transaction('store', 'readwrite');
                    tx.objectStore('store').delete('rp_hub_settings');
                    tx.oncomplete = resolve;
                    tx.onabort = () => reject(tx.error);
                });
            }
            const persistedSettingsBefore = JSON.stringify(await raw('rp_hub_settings'));
            const stats = { created: 0, finished: 0, aborted: 0, settingsWriteAttempts: 0 };
            const chunks = [];
            const create = () => { stats.created++; return 'OK:readonly-output'; };
            window.AndroidBridge = { isNativeApp: () => true, createBackupFileToDownloads: create,
                createBackupFile: create,
                writeBackupChunk: (_token, base64) => {
                    chunks.push(Uint8Array.from(atob(base64), char => char.charCodeAt(0)));
                    return 'OK';
                },
                finishBackupWrite: () => { stats.finished++; return 'OK'; },
                abortBackupWrite: () => { stats.aborted++; return 'OK'; } };
            const oldBridge = typeof window.RPLocalFiles?.storageInfo !== 'function';
            state.settings.temperature = 0.375;
            state.backupScope = { chat: !scoped, summary: true, uiRuntime: true,
                tokenUsage: !scoped, localData: !scoped, secrets: false };
            const originalPut = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (value, key) {
                if (key === 'rp_hub_settings') {
                    stats.settingsWriteAttempts++;
                    throw new DOMException('Injected settings quota failure', 'QuotaExceededError');
                }
                return originalPut.apply(this, arguments);
            };
            try {
                if (daily) await state.performDailyAutoBackup(true);
                else await state.exportAllData();
            } finally { IDBObjectStore.prototype.put = originalPut; }
            const text = await new Blob(chunks).text();
            let parsed = null;
            try { if (stats.finished) parsed = JSON.parse(text); } catch (_) {}
            const entries = parsed?.entries || [];
            const settings = entries.find(entry => entry.key === 'rp_hub_settings')?.value;
            const cards = entries.find(entry => entry.key === 'rp_hub_characters')?.value;
            const memories = entries.find(entry => entry.key === 'rp_hub_memory_settings')?.value;
            return { version: window.RP_LOCAL_VERSION, daily, scoped, oldBridge, ...stats,
                directoryUnchanged: JSON.stringify(await raw('rp_hub_characters')) === directoryBefore,
                historyUnchanged: JSON.stringify(await storage.getStoredValue('chat_' + owner)) === historyBefore,
                persistedSettingsUnchanged: JSON.stringify(await raw('rp_hub_settings')) === persistedSettingsBefore,
                missingOnDisk: persistedSettingsBefore === undefined,
                settingsCount: entries.filter(entry => entry.key === 'rp_hub_settings').length,
                valid: parsed?.type === 'rp-hub-complete-backup' && parsed?.version === 8,
                temperature: settings?.temperature, settingsExtra: settings?.futureSettingsField,
                apiKey: settings?.apiKey, templateKey: settings?.uiTemplateApiKey, memoryKey: memories?.memoryApiKey,
                cardExtra: cards?.[0]?.futureCardField,
                messageExtra: entries.find(entry => entry.key === 'rp_hub_chat_' + owner)?.value?.[0]?.futureMessageField,
                hasChat: entries.some(entry => entry.key === 'rp_hub_chat_' + owner),
                hasTokenUsage: entries.some(entry => entry.key === 'rp_hub_token_usage_history'),
                hasLocal: entries.some(entry => entry.key === '__ls__:audit-local-state')
                    || Object.hasOwn(parsed?.webStorage?.localStorage || {}, 'audit-local-state'),
                error: String(state.backupTask.error || ''),
                lockAfter: window.RPStorageOperations?.current() || null };
        }, { owner, daily, scoped });
        reports.push({ case: 'readonly-backup', skin, ...result });
        const label = `${skin} ${daily ? 'daily' : 'manual'} ${scoped ? 'scoped' : 'full'}`;
        assert.equal(result.created, 1, label + ': readable data must remain exportable when settings cannot be written');
        assert.equal(result.finished, 1, label + ': completed output');
        assert.equal(result.valid, true, label + ': valid v8 JSON');
        assert.equal(result.settingsWriteAttempts, 0, label + ': export does not write settings');
        assert.equal(result.directoryUnchanged, true, label + ': source card directory preserved');
        assert.equal(result.historyUnchanged, true, label + ': source history preserved');
        assert.equal(result.persistedSettingsUnchanged, true, label + ': settings snapshot is read-only');
        assert.equal(result.missingOnDisk, scoped);
        assert.equal(result.settingsCount, 1, label + ': include settings once even if no disk record exists');
        assert.equal(result.temperature, 0.375, label + ': current in-memory settings exported');
        assert.deepEqual(result.settingsExtra, { opaque: '保留未知字段😀', number: 73 }, label + ': unknown settings fields survive');
        assert.deepEqual(result.cardExtra, { opaque: '卡片扩展字段' }, label + ': unknown card fields survive');
        assert.equal(result.apiKey, '', label + ': default main secret redacted');
        assert.equal(result.templateKey, '', label + ': default template secret redacted');
        assert.equal(result.memoryKey, '', label + ': default memory secret redacted');
        assert.equal(result.hasChat, !scoped, label + ': chat scope respected');
        assert.equal(result.hasTokenUsage, !scoped, label + ': token scope respected');
        assert.equal(result.hasLocal, !scoped, label + ': local state scope respected');
        if (!scoped) assert.deepEqual(result.messageExtra, { retained: true }, label + ': unknown history fields survive');
        assert.equal(result.lockAfter, null, label + ': lock released');
        assert.equal(result.oldBridge, true, label + ': older native bridge remains supported');
    } finally { await context.close(); }
}

async function operationCoordination(browser, skin) {
    const { context, page } = await openFixture(browser, skin);
    try {
        const result = await page.evaluate(async () => {
            const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const operations = window.RPStorageOperations;
            if (!operations) throw new Error('Missing storage operation coordinator');
            const stats = { created: 0, finished: 0, aborted: 0 };
            let writeFailure = false, reenter = false, firstWrite = true, nested = null;
            let closeFailure = false, accepted = 0, free = 0;
            const reentries = [];
            const create = () => { stats.created++; accepted = 0; free = 10 * 1048576; return 'OK:coordinated-output'; };
            window.AndroidBridge = { isNativeApp: () => true, createBackupFileToDownloads: create,
                backupOutputInfo: () => JSON.stringify({ target: 'downloads', availableBytes: free }),
                createBackupFile: create, writeBackupChunk: (_token, base64) => {
                    if (writeFailure && accepted) { free = 0; return 'ERR:ENOSPC injected output failure'; }
                    accepted += atob(base64).length;
                    if (reenter && firstWrite) {
                        firstWrite = false;
                        const snapshot = { active: operations.current()?.kind };
                        const before = state.dataHealthResult;
                        nested = Promise.all([state.scanDataHealth(), state.performDailyAutoBackup(true), state.compactStorage()])
                            .then(() => reentries.push({ ...snapshot, checking: state.isCheckingDataHealth,
                                compacting: state.isCompactingStorage, confirmation: state.showConfirmModal,
                                healthUnchanged: state.dataHealthResult === before }));
                    }
                    return 'OK';
                }, finishBackupWrite: () => {
                    if (closeFailure) return 'ERR:EACCES';
                    stats.finished++; return 'OK';
                }, abortBackupWrite: () => { free = 10 * 1048576; stats.aborted++; return 'OK'; } };
            const blocked = [];
            for (const kind of ['health', 'compact', 'import']) {
                const token = operations.tryAcquire(kind);
                if (!token) throw new Error('Fixture could not acquire ' + kind);
                const before = stats.created;
                state.backupTask.active = false;
                await state.exportAllData();
                state.backupTask.active = false;
                await state.performDailyAutoBackup(true);
                if (kind !== 'health') await state.scanDataHealth();
                if (kind !== 'compact') await state.compactStorage();
                blocked.push({ kind, created: stats.created - before, checking: state.isCheckingDataHealth,
                    compacting: state.isCompactingStorage, confirmation: state.showConfirmModal,
                    ownerPreserved: operations.current()?.kind === kind });
                operations.release(token);
            }
            reenter = true;
            state.backupTask.active = false;
            await state.exportAllData();
            await nested;
            const successfulExport = { created: stats.created, finished: stats.finished, error: state.backupTask.error,
                lock: operations.current() };
            reenter = false;
            const chunkBridge = window.AndroidBridge;
            window.AndroidBridge = { isNativeApp: () => true, saveFile: () => 'ERR:ENOSPC' };
            state.backupTask.active = false;
            await state.exportAllData();
            const oldFailure = { error: state.backupTask.error, percent: state.backupTask.percent, lock: operations.current() };
            window.AndroidBridge = chunkBridge;
            state.backupProfile = 'fast';
            const original = '测试😀'.repeat(260000);
            await window.RPHubStorage.setStoredValue('output_test', original);
            writeFailure = true;
            state.backupTask.active = false;
            await state.exportAllData();
            const failedExport = { error: String(state.backupTask.error || ''), lock: operations.current(), aborted: stats.aborted,
                accepted, warning: state.backupTask.storageWarning };
            writeFailure = false;
            closeFailure = true;
            state.backupTask.active = false;
            await state.exportAllData();
            const failedClose = { percent: state.backupTask.percent, error: state.backupTask.error, lock: operations.current(), accepted };
            closeFailure = false;
            state.backupTask.active = false;
            await state.exportAllData();
            return { blocked, reentries, successfulExport, oldFailure, failedExport, failedClose,
                sourceIntact: await window.RPHubStorage.getStoredValue('output_test') === original,
                recovered: { finished: stats.finished, lock: operations.current(), error: String(state.backupTask.error || '') },
                diagnostics: operations.diagnostics() };
        });
        reports.push({ case: 'operation-coordination', skin, ...result });
        for (const row of result.blocked) {
            assert.equal(row.created, 0, `${skin} ${row.kind}: conflicting export blocked before file creation`);
            assert.equal(row.checking, false, `${skin} ${row.kind}: conflicting health scan blocked`);
            assert.equal(row.compacting, false, `${skin} ${row.kind}: conflicting compaction blocked`);
            assert.equal(row.confirmation, false, `${skin} ${row.kind}: conflicting compaction does not prompt`);
            assert.equal(row.ownerPreserved, true, `${skin} ${row.kind}: owner retains lock`);
        }
        assert.equal(result.successfulExport.finished, 1);
        assert.equal(result.successfulExport.lock, null);
        assert.equal(result.reentries.length, 1);
        assert.equal(result.reentries[0].active, 'export');
        assert.equal(result.reentries[0].checking, false);
        assert.equal(result.reentries[0].compacting, false);
        assert.equal(result.reentries[0].confirmation, false);
        assert.equal(result.reentries[0].healthUnchanged, true);
        assert.match(result.failedExport.error, /存储|空间/);
        assert.equal(result.failedExport.lock, null, `${skin}: failed export releases lock`);
        assert.ok(result.failedExport.aborted >= 1, `${skin}: failed output session aborted`);
        assert.match(result.failedExport.warning, /空间/);
        assert.match(result.oldFailure.error, /空间/);
        assert.ok(result.oldFailure.percent < 100 && !result.oldFailure.lock);
        assert.ok(result.failedClose.percent < 100 && result.failedClose.error, 'failed close must not report completion');
        assert.equal(result.failedClose.lock, null);
        assert.equal(result.sourceIntact, true);
        const partial = result.diagnostics.find(row => row.stage === 'write-output');
        assert.equal(partial.target, 'downloads');
        assert.equal(partial.beforeSpace.output.availableBytes, 10 * 1048576);
        assert.equal(partial.space.output.availableBytes, 0);
        assert.ok(result.failedExport.accepted > 0);
        assert.equal(partial.progressBytes, result.failedExport.accepted);
        const close = result.diagnostics.find(row => row.stage === 'finish-output' && row.target === 'downloads');
        assert.equal(close.progressBytes, result.failedClose.accepted);
        assert.equal(close.category, 'permission');
        assert.equal(result.recovered.finished, 2, `${skin}: export can retry after failure`);
        assert.equal(result.recovered.error, '');
        assert.equal(result.recovered.lock, null);
        assert.ok(result.diagnostics.some(item => item.operation === 'export'), `${skin}: failed export has diagnostics`);
    } finally { await context.close(); }
}

async function abortedHealthScan(browser, skin) {
    const { context, page } = await openFixture(browser, skin);
    try {
        const result = await page.evaluate(async () => {
            const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const storage = window.RPHubStorage, operations = window.RPStorageOperations;
            const before = JSON.stringify(await storage.getStoredValue('health_abort_fixture'));
            const originalGet = IDBObjectStore.prototype.get;
            let aborted = 0;
            IDBObjectStore.prototype.get = function (key) {
                const request = originalGet.apply(this, arguments);
                if (key === 'rp_hub_health_abort_fixture' && !aborted++) this.transaction.abort();
                return request;
            };
            try { await state.scanDataHealth(); }
            finally { IDBObjectStore.prototype.get = originalGet; }
            const failure = { aborted, error: String(state.dataHealthError || ''), checking: state.isCheckingDataHealth,
                working: state.isAutoBackingUp, lock: operations?.current(), diagnostics: operations?.diagnostics() };
            const after = JSON.stringify(await storage.getStoredValue('health_abort_fixture'));
            await state.scanDataHealth();
            return { ...failure, sourceUnchanged: before === after,
                retried: !state.dataHealthError && !!state.dataHealthResult, retryLock: operations?.current() };
        });
        reports.push({ case: 'aborted-health', skin, ...result });
        assert.ok(result.aborted >= 1, `${skin}: real IndexedDB transaction was aborted`);
        assert.match(result.error, /数据库.*中止|事务.*中止/, `${skin}: abort explained in Chinese`);
        assert.equal(result.sourceUnchanged, true, `${skin}: diagnostic failure does not alter source`);
        assert.equal(result.checking, false);
        assert.equal(result.working, false);
        assert.equal(result.lock, null);
        assert.ok(result.diagnostics.some(item => item.operation === 'health' && item.name === 'AbortError'),
            `${skin}: aborted health request has typed diagnostics`);
        assert.equal(result.retried, true, `${skin}: failed scan can be retried`);
        assert.equal(result.retryLock, null);
    } finally { await context.close(); }
}

async function restoreCoordination(browser, skin) {
    const { context, page } = await openFixture(browser, skin);
    try {
        const result = await page.evaluate(async () => {
            const state = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            const ops = window.RPStorageOperations;
            const record = { id: 'test', name: 'synthetic.json', sizeBytes: 200 };
            const waitForJob = async (job, stage) => {
                let timer;
                try {
                    await Promise.race([job, new Promise((_, reject) => {
                        timer = setTimeout(() => reject(new Error(`${stage} stalled: ${state.globalConfirmModal.title} / ${state.backupTask.message} / ${ops.current()?.kind}`)), 5000);
                    })]);
                } finally { clearTimeout(timer); }
            };
            let reading, reads = 0;
            window.AndroidBridge = {
                isNativeApp: () => true,
                readBackupFileText() {
                    reads++;
                    reading = ops.current()?.kind;
                    return 'ERR:EACCES';
                }
            };
            const cancelJob = state.restoreAutoBackupRecord(record);
            const confirming = ops.current()?.kind;
            await state.scanDataHealth();
            const scanned = !!state.dataHealthResult?.checkedAt;
            state.globalConfirmModal.onCancel();
            await waitForJob(cancelJob, 'legacy cancel');
            const afterCancel = ops.current();
            const readJob = state.restoreAutoBackupRecord(record);
            state.globalConfirmModal.onConfirm();
            await waitForJob(readJob, 'legacy read');
            const afterRead = ops.current();
            const invalid = new File(['damaged'], 'broken.zip');
            const target = { files: [invalid], value: invalid.name };
            await waitForJob(state.importAllData({ target }), 'broken ZIP');
            const afterZip = ops.current(), zipError = !!state.backupTask.error;
            state.backupTask.active = false;
            await window.Vue.nextTick();
            const panel = state.streamImportPanel;
            const damaged = new File(['{"type":"rp-hub-complete-backup","entries":[{"key":"rp_hub_health_abort_fixture","value":"',
                'z'.repeat(2200000), '"}'], 'private-fixture.json');
            await panel.start({ target: { files: [damaged], value: damaged.name } });
            await waitForJob(panel.quickRestore(), 'truncated JSON');
            const failed = panel.state.phase, afterTruncation = ops.current();
            const intact = (await window.RPHubStorage.getStoredValue('health_abort_fixture')).marker === '原数据仍应可读😀';
            await panel.start({ target: { files: [damaged], value: damaged.name } });
            const retry = panel.state.phase;
            return { confirming, scanned, afterCancel, reads, reading, afterRead, afterZip, zipError,
                failed, afterTruncation, intact, retry, fileBytes: damaged.size, pickerReset: !target.value,
                diagnostics: ops.diagnostics() };
        });
        reports.push({ case: 'restore-coordination', skin, ...result });
        assert.equal(result.confirming, 'recovery');
        assert.equal(result.scanned, false, 'health cannot start during legacy restore');
        assert.equal(result.afterCancel, null);
        assert.equal(result.reads, 1);
        assert.equal(result.reading, 'recovery');
        assert.equal(result.afterRead, null);
        assert.equal(result.afterZip, null);
        assert.ok(result.zipError && result.pickerReset, 'failed ZIP allows selecting the same file again');
        assert.ok(result.diagnostics.some(row => row.operation === 'recovery' && row.category === 'permission'));
        assert.ok(result.diagnostics.some(row => row.operation === 'import' && row.stage === 'read-zip'));
        assert.equal(result.failed, 'failed');
        assert.equal(result.afterTruncation, null);
        assert.ok(result.intact);
        assert.equal(result.retry, 'confirm');
        const truncated = result.diagnostics.find(row => row.operation === 'import' && row.stage === 'read-file');
        assert.equal(truncated.progressBytes, result.fileBytes);
        assert.equal(truncated.totalBytes, result.fileBytes);
        assert.ok(truncated.beforeSpace?.measuredAt);
        assert.doesNotMatch(JSON.stringify(truncated), /private-fixture|health_abort_fixture/);
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['classic', 'journal']) {
            await readonlyBackup(browser, skin, false);
            await readonlyBackup(browser, skin, true);
            await readonlyBackup(browser, skin, false, true);
            if (!onlyReadonly) {
                await operationCoordination(browser, skin);
                await abortedHealthScan(browser, skin);
                await restoreCoordination(browser, skin);
            }
        }
        console.log(`PASS: ${reports.length} low-storage application scenarios; readonly snapshots, exact backup scopes, old bridges${onlyReadonly ? '' : ', operation coordination, disk failure recovery and aborted health diagnostics'}`);
    } finally {
        await browser.close();
        if (output) {
            fs.mkdirSync(output, { recursive: true });
            fs.writeFileSync(path.join(output, 'low-storage-reliability.json'), JSON.stringify({
                checkedAt: new Date().toISOString(), synthetic: true, web, reports
            }, null, 2));
        }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
