const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const site = 'https://sta1n156.github.io/RP-Hub/';

async function replay(browser, skin, defaultFolder) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
        await context.addInitScript(installFiles, { skin, persistFiles: false });
        await context.addInitScript(defaultPath => {
            const now = new Date();
            const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(i => String(i).padStart(2, '0')).join('-');
            const broken = { id: 'broken', name: 'rp-hub-autobackup-' + day + '-0600.json', size: 44,
                time: now.getTime(), isTreeDoc: true, text: '{"type":"rp-hub-complete-backup","entries":[' };
            const old = { id: 'unrelated', name: '旧版备份.json', size: 200, time: now.getTime() - 90000000, isTreeDoc: true };
            const qa = window.__managed = { day, files: [broken, old], receipt: null, folder: 'content://qa/tree/primary%3ARPBackups',
                picked: 0, opened: 0, downloads: 0, chosen: 0, aborted: 0, finished: 0, mode: '', pending: null,
                pauseShortTimers: false, hiddenWrites: 0 };
            const schedule = window.setTimeout.bind(window);
            window.setTimeout = (callback, delay, ...args) => qa.pauseShortTimers && Number(delay || 0) <= 4
                ? 0 : schedule(callback, delay, ...args);
            const begin = name => {
                if (qa.pending) throw Error('a second file was opened');
                if (qa.files.some(f => f.name === name)) return 'ERR:备份文件已存在，请更换文件名';
                qa.pending = { name, blocks: [] };
                return 'OK:mock-stage';
            };
            window.AndroidBridge = {
                isNativeApp: () => true, getBackupFolder: () => qa.folder, getDefaultBackupFolderPath: () => defaultPath,
                getLatestManagedBackup: () => JSON.stringify(qa.receipt), listBackupFiles: () => qa.mode === 'permission'
                    ? 'ERR:无法读取所选备份目录，请重新授权或更换目录' : JSON.stringify(qa.files.map(({ text, ...rest }) => rest)),
                prepareBackupFileRead: id => id,
                backupOutputInfo: () => JSON.stringify({ target: qa.pending?.external ? 'picker'
                    : qa.folder ? 'folder' : defaultPath.includes('/Download/') ? 'downloads' : 'appBackups' }),
                deleteBackupFile: (id, isTreeDoc) => {
                    const index = qa.files.findIndex(row => row.id === id && row.isTreeDoc === isTreeDoc);
                    if (index < 0) return false;
                    qa.files.splice(index, 1);
                    return true;
                },
                chooseBackupFolder: () => { qa.chosen++; qa.folder = 'content://qa/tree/primary%3ANewBackups'; window.rphubBackupFolderChanged(qa.folder); },
                createBackupFile: () => 'ERR:managed backup used the legacy writer',
                createManagedBackupFile: name => {
                    qa.opened++;
                    if (qa.mode === 'permission') return 'ERR:无法访问备份目录，请重新授权或更换位置';
                    return begin(name);
                },
                createBackupFileToDownloads: () => { qa.downloads++; return 'ERR:wrong destination'; },
                beginPickerSave: name => {
                    qa.picked++;
                    const token = begin(name).slice(3);
                    qa.pending.external = true;
                    queueMicrotask(() => window.rphubPickerSaveReady(token));
                },
                writeBackupChunk: (_token, base64) => {
                    if (qa.mode === 'full') return 'ERR:ENOSPC';
                    if (qa.pauseShortTimers && qa.hiddenWrites++ === 0) {
                        // Force the writer to take a scheduling turn even for this small fixture.
                        const after = performance.now() + 18;
                        while (performance.now() < after) { /* simulated chunk I/O */ }
                    }
                    qa.pending.blocks.push(Uint8Array.from(atob(base64), ch => ch.charCodeAt(0)));
                    if (qa.mode === 'cancel') window.__qa.backupTask.cancelExport();
                    return 'OK';
                },
                abortBackupWrite: () => { qa.aborted++; qa.pending = null; },
                finishBackupWrite: () => {
                    if (qa.mode === 'finish') return 'ERR:完成备份写入失败';
                    const written = qa.pending;
                    const decoder = new TextDecoder();
                    const text = written.blocks.map(block => decoder.decode(block, { stream: true })).join('') + decoder.decode();
                    const size = written.blocks.reduce((sum, block) => sum + block.length, 0);
                    qa.pending = null;
                    qa.finished++;
                    if (written.external) return 'OK';
                    const id = qa.folder ? 'backup-' + qa.finished : 'content://media/external/downloads/' + qa.finished;
                    const time = Date.now();
                    qa.files.push({ id, name: written.name, size, time, isTreeDoc: !!qa.folder, text });
                    qa.receipt = { id, name: written.name, size, time, modified: time, folder: qa.folder };
                    return 'OK:' + JSON.stringify(qa.receipt);
                }
            };
            if (window.RPLocalFiles) window.RPLocalFiles.prepareBackupFileRead = id => id;
        }, defaultFolder);
        const page = await context.newPage();
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(site)) return route.abort();
            if (url.pathname.endsWith('/__rphub_backup_read__')) {
                const text = await page.evaluate(id => window.__managed.files.find(f => f.id === id)?.text, url.searchParams.get('t'));
                return text ? route.fulfill({ contentType: 'application/json', body: text }) : route.fulfill({ status: 404, body: '' });
            }
            const p = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return p.startsWith(web + path.sep) && fs.existsSync(p) && fs.statSync(p).isFile()
                ? route.fulfill({ path: p }) : route.abort();
        });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const truncated = await page.evaluate(async () => {
            const api = window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            api.showAnnouncement = false; api.showUserSetupModal = false; api.showConfirmModal = false;
            const original = { nested: ['你好🌔', { unknown: 199 }] };
            const card = { uuid: 'backup-card', name: '备份测试卡', first_mes: '开场白', custom: original };
            await RPHubStorage.setStoredValue('characters', [card]);
            api.characters = await RPHubStorage.readCharacterDirectory();
            await RPHubStorage.setScopedStoredValue('chat', 'backup-card', [
                { id: 'm0', role: 'user', content: '较早的提问' },
                { id: 'm1', role: 'assistant', name: '备份测试卡', content: '测试旧聊天🙂', metadata: original }
            ]);
            Object.assign(api.autoBackupConfig, { enabled: true, triggerMode: 'remind', lastBackupDate: window.__managed.day, lastRemindDate: '' });
            await api.maybeRemindDailyBackup();
            const reminded = api.autoBackupConfig.lastRemindDate === window.__managed.day;
            api.showConfirmModal = false;
            await api.selectCharacter(0);
            api.navigateWorkspace('backup');
            return { reminded, latest: api.backupUi.latest, days: api.backupOverdueDays };
        });
        assert.deepEqual(truncated, { reminded: true, latest: null, days: -1 }, skin + ': dated truncated output is not counted');
        const backup = page.locator('.backup-page:visible');
        await backup.getByText('保存到：自定义目录：RPBackups', { exact: true }).waitFor();
        const exportBar = page.getByRole('region', { name: '导出备份' });
        const closeExport = () => exportBar.getByRole('button', { name: '关闭备份提示' }).click();
        await page.evaluate(() => {
            const writer = window.RPBackupTransfer;
            const gate = new Promise(resolve => { window.__managed.startWriting = resolve; });
            window.RPBackupTransfer = { ...writer, writeBackup: async options => {
                window.RPBackupTransfer = writer;
                await gate;
                return writer.writeBackup(options);
            } };
        });
        await backup.getByRole('button', { name: '立即备份' }).click();
        await exportBar.getByRole('progressbar', { name: '备份进度' }).waitFor();
        await page.waitForFunction(() => !!__managed.pending);
        assert.equal(await page.getByRole('dialog', { name: '导出备份' }).count(), 0);
        await page.evaluate(() => window.rphubHandleBack());
        assert.equal(await page.evaluate(() => __qa.currentView), 'chat', 'native back can leave the backup screen');
        assert.equal(await exportBar.isVisible(), true, 'progress persists on another page');
        const draft = page.locator('textarea.island-input:visible');
        await draft.fill('备份期间继续写草稿');
        await page.getByText('备份进行中，完成后可发送和生成').waitFor();
        if (skin === 'chenyue' && process.env.RPHUB_TEST_OUTPUT_DIR) {
            fs.mkdirSync(process.env.RPHUB_TEST_OUTPUT_DIR, { recursive: true });
            await page.screenshot({ path: path.join(process.env.RPHUB_TEST_OUTPUT_DIR, 'backup-in-chat.png'), animations: 'disabled' });
        }
        assert.equal(await page.getByTitle('发送', { exact: true }).isDisabled(), true, 'send is paused');
        assert.equal(await page.getByTitle('重新生成', { exact: true }).isDisabled(), true, 'regeneration is paused');
        await page.evaluate(async () => {
            await __qa.sendMessage();
            await __qa.regenerateMessage(__qa.chatHistory.length - 1);
            __managed.pauseShortTimers = true;
            __managed.startWriting();
        });
        try {
            await exportBar.getByText('备份完成，可在「数据与备份」查看').waitFor({ timeout: 6000 });
            assert.ok(await page.evaluate(() => __managed.hiddenWrites), 'backup finishes without short timers');
        } finally { await page.evaluate(() => { __managed.pauseShortTimers = false; }); }
        assert.equal(await draft.inputValue(), '备份期间继续写草稿');
        assert.equal(await page.getByTitle('发送', { exact: true }).isEnabled(), true);
        assert.equal(await page.getByTitle('重新生成', { exact: true }).isEnabled(), true);
        assert.equal(await page.evaluate(() => __qa.backupUiBusy), false, 'result bar does not block update checks');
        const inspect = await page.evaluate(() => {
            const qa = window.__managed, api = window.__qa;
            const file = qa.files.find(f => f.id === qa.receipt.id);
            return { fileId: file.id, latest: api.backupUi.latest.id, opened: qa.opened, picked: qa.picked,
                downloads: qa.downloads, files: qa.files.length, record: JSON.parse(file.text).entries.find(e => e.key === 'rp_hub_chat_backup-card').value.find(m => m.id === 'm1') };
        });
        assert.equal(inspect.opened, 1);
        assert.equal(inspect.picked + inspect.downloads, 0);
        assert.equal(inspect.files, 3);
        assert.equal(inspect.fileId, inspect.latest);
        assert.equal(inspect.record.content, '测试旧聊天🙂');
        assert.deepEqual(inspect.record.metadata, { nested: ['你好🌔', { unknown: 199 }] });
        await closeExport();
        await page.evaluate(() => __qa.navigateWorkspace('backup'));
        await backup.getByRole('button', { name: '查看文件' }).click();
        const row = backup.locator('.backup-file.is-latest');
        await row.getByText('已核对写入', { exact: false }).waitFor();
        await row.getByRole('button', { name: /的操作$/ }).click();
        const previous = await page.evaluate(() => RPHubStorage.getScopedStoredValue('chat', 'backup-card'));
        await row.getByRole('button', { name: '查看内容并恢复' }).click();
        const importDialog = page.getByRole('dialog', { name: '导入备份' });
        await importDialog.getByRole('button', { name: '确认恢复所选' }).waitFor();
        assert.match(await importDialog.innerText(), /文件内容已读取/);
        assert.deepEqual(await page.evaluate(() => RPHubStorage.getScopedStoredValue('chat', 'backup-card')), previous,
            skin + ': preview must not write data');
        await importDialog.getByRole('button', { name: '取消', exact: true }).click();
        await importDialog.getByRole('button', { name: '关闭导入弹窗' }).click();

        const savedFile = await page.evaluate(() => window.__managed.files.find(f => f.id === window.__managed.receipt.id));
        for (const mode of ['full', 'finish', 'cancel']) {
            await page.evaluate(mode => { window.__managed.mode = mode; }, mode);
            await backup.getByRole('button', { name: '立即备份' }).click();
            await exportBar.getByRole('button', { name: '重试备份' }).waitFor();
            const outcome = await page.evaluate(() => ({ pending: window.__managed.pending, aborted: window.__managed.aborted,
                previous: window.__managed.files.find(f => f.id === window.__qa.backupUi.latest?.id),
                total: window.__managed.files.length, locked: window.RPStorageOperations.current() }));
            assert.equal(outcome.pending, null, mode);
            assert.equal(outcome.locked, null, mode);
            assert.equal(outcome.total, 3, mode);
            assert.deepEqual(outcome.previous, savedFile, mode + ': keep the last backed-up contents');
            await closeExport();
        }
        await page.evaluate(() => { window.__managed.mode = 'permission'; });
        await backup.getByRole('button', { name: '立即备份' }).click();
        await exportBar.getByRole('button', { name: '更换目录', exact: true }).click();
        assert.equal(await page.evaluate(() => window.__managed.chosen), 1);
        assert.equal(await page.evaluate(() => window.__managed.downloads + window.__managed.picked), 0,
            'missing permission cannot send the user to an unrequested destination');
        await page.evaluate(() => { window.__managed.mode = ''; });
        await backup.getByRole('button', { name: '立即备份' }).click();
        await exportBar.getByText('备份完成，可在「数据与备份」查看').waitFor();
        await closeExport();
        await backup.locator('summary').filter({ hasText: '备份内容' }).click();
        await backup.getByRole('button', { name: '另存到其他位置' }).click();
        await exportBar.getByText('备份已导出', { exact: true }).waitFor();
        await closeExport();
        const final = await page.evaluate(async () => {
            const qa = window.__managed, api = window.__qa;
            const current = qa.files.find(f => f.id === qa.receipt.id);
            current.size -= 1;
            await api.backupUi.refresh();
            return { picked: qa.picked, finished: qa.finished, previous: qa.files.find(f => f.name.startsWith('RP本地版-数据备份-') && f.id === 'backup-1'), latest: api.backupUi.latest };
        });
        assert.equal(final.picked, 1);
        assert.equal(final.finished, 3);
        assert.deepEqual(final.previous, savedFile);
        assert.equal(final.latest, null, 'a file shortened after saving loses its verified status');

        await page.evaluate(async () => {
            __qa.isGenerating = true;
            try { await __qa.exportAllData('folder'); }
            finally { __qa.isGenerating = false; }
        });
        assert.equal(await page.evaluate(() => __managed.finished), 3, 'backup does not compete with an existing reply');
        const shared = defaultFolder.includes('/Download/');
        await page.evaluate(shared => {
            const qa = window.__managed;
            qa.folder = '';
            const expired = { name: 'rp-hub-autobackup-2025-01-01.json', size: 100, time: 1, isTreeDoc: false };
            qa.files = [{ ...expired, id: 'expired' }, { ...expired, id: 'manual', name: '手动保留.json' }];
            if (shared) qa.files.push({ ...expired, id: 'legacy', legacy: true });
            Object.assign(__qa.autoBackupConfig, { retentionDays: 3, maxCopies: 2 });
            window.rphubBackupFolderChanged('');
        }, shared);
        const expected = shared ? defaultFolder : '应用备份文件夹（随应用卸载移除）';
        await backup.getByText('保存到：' + expected, { exact: true }).waitFor();
        if (shared) {
            assert.equal(await backup.locator('.backup-file').filter({ hasText: 'rp-hub-autobackup-2025-01-01.json' }).count(), 2);
            assert.equal(await backup.locator('.backup-file').filter({ hasText: '旧版应用目录' }).count(), 1);
        }
        await page.evaluate(() => __qa.performDailyAutoBackup(true));
        await exportBar.getByText('每日备份已保存', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => __managed.finished), 4);
        assert.deepEqual(await page.evaluate(() => __managed.files.filter(row => row.time === 1).map(row => row.id)),
            shared ? ['manual', 'legacy'] : ['manual'], 'rotate only expired daily backups in the active folder');
        assert.equal(await page.evaluate(() => __qa.backupUi.latest?.isTreeDoc), false);
        assert.equal(await page.evaluate(() => RPStorageOperations.current()), null);
        await closeExport();
        await page.evaluate(async () => { __managed.mode = 'permission'; await __qa.performDailyAutoBackup(true); });
        const failureAlert = page.getByRole('alertdialog', { name: '自动备份失败' });
        await failureAlert.getByText(/备份目录/).waitFor();
        await failureAlert.getByRole('button', { name: '知道了' }).click();
        await failureAlert.waitFor({ state: 'hidden' });
        assert.equal(await page.evaluate(() => __managed.finished), 4, 'the failing daily backup did not publish a new file');
        if (shared) {
            await page.evaluate(async () => { __managed.mode = ''; await __qa.exportAllData('folder'); });
            const notice = page.locator('.toast-item').filter({ hasText: '已保存到' + defaultFolder });
            await notice.last().waitFor({ timeout: 2500 });
            assert.equal(await page.locator('.toast-item').filter({ hasText: 'content://media/' }).count(), 0);
        }
        assert.deepEqual(errors, []);
        console.log('PASS ' + skin + ': one-click save across pages, short timers held, chat draft and generation lock, verified output, restore preview, cancellation, write failures, new folder, save as');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        await replay(browser, 'classic', '手机存储/Download/RP本地版/数据备份');
        await replay(browser, 'dieqi', '/storage/emulated/0/Download/RP本地版/数据备份');
        await replay(browser, 'chenyue', '/storage/emulated/0/Android/data/com.rphub.local2/files/backups');
    }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
