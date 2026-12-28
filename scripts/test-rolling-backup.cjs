const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const skin = process.argv[3] || '';
const site = 'https://sta1n156.github.io/RP-Hub/';
const chatKey = 'rp_hub_chat_rolling-fixture';
const deletedKey = 'rp_hub_rolling_example_remove';
const edited = '更新后可从复制目录恢复 😀';

function installMock() {
    localStorage.setItem('rp-local-release-shown', '99999999');
    const clock = Date.now;
    let offset = 0;
    Date.now = () => clock() + offset;
    const files = new Map(), counters = new Map();
    let picked = new Map(), output, input;
    const mock = window.rollingMock = {
        files, counters, holdAppend: false, holdIndexAppend: false, rejectIndex: false, denyAccess: false,
        advance(ms) { offset += ms; document.dispatchEvent(new Event('visibilitychange')); },
        copy(omit) {
            picked = new Map(files);
            const snapshot = this.snapshot();
            if (omit === 'index') picked.delete(snapshot.name);
            if (omit === 'part') picked.delete(snapshot.records[0][2]);
        },
        release() { this.resumeAppend?.(); this.resumeAppend = null; },
        snapshot() {
            const indexes = [...files.keys()].filter(name => name.startsWith('rp-s')).sort();
            const name = indexes.at(-1);
            return { name, indexes, records: name ? JSON.parse(files.get(name)).records : [], names: [...files.keys()] };
        }
    };
    const original = window.addEventListener;
    window.addEventListener = function (event, listener, ...options) {
        if (event !== 'message' || listener.name !== 'install' || !listener.toString().includes('portName')) {
            return original.call(this, event, listener, ...options);
        }
        const { port1, port2 } = new MessageChannel();
        const encode = new TextEncoder();
        port2.onmessage = async event => {
            const request = JSON.parse(event.data);
            const { op, id, name } = request;
            counters.set(op, (counters.get(op) || 0) + 1);
            let value = true;
            try {
                if (op === 'authorize' && mock.denyAccess) throw new Error('模拟存储权限未授权');
                if (op === 'list') value = [...(request.picked ? picked : files)].map(([key, text]) => [key, encode.encode(text).length]);
                if (op === 'writeStart') output = { name, text: '' };
                if (op === 'append') {
                    if (mock.holdAppend || (mock.holdIndexAppend && output.name.startsWith('rp-s'))) {
                        mock.holdAppend = false;
                        mock.holdIndexAppend = false;
                        await new Promise(resolve => { mock.resumeAppend = resolve; });
                    }
                    output.text += request.text;
                }
                if (op === 'finish') {
                    if (mock.rejectIndex && output.name.startsWith('rp-s')) throw new Error('模拟索引写入失败');
                    const bytes = encode.encode(output.text);
                    if (request.bytes !== bytes.length) throw new Error('UTF-8 bytes differ');
                    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
                    files.set(output.name, output.text);
                    output = null;
                    value = { bytes: bytes.length, sha: Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') };
                }
                if (op === 'abort') output = null;
                if (op === 'remove') files.delete(name);
                if (op === 'readStart') {
                    const text = (request.picked ? picked : files).get(name);
                    if (text === undefined) throw new Error('Missing file');
                    input = { bytes: encode.encode(text), offset: 0 };
                    if (request.sha) {
                        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input.bytes));
                        const hash = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
                        if (hash !== request.sha) throw new Error('Digest differs');
                    }
                }
                if (op === 'readNext') {
                    if (input.offset === input.bytes.length) value = null;
                    else {
                        value = btoa(String.fromCharCode(...input.bytes.slice(input.offset, input.offset + 4096)));
                        input.offset += Math.min(4096, input.bytes.length - input.offset);
                    }
                }
                if (op === 'readClose') input = null;
                port2.postMessage(JSON.stringify({ id, ok: true, value }));
            } catch (error) { port2.postMessage(JSON.stringify({ id, ok: false, error: error.message })); }
        };
        // Give the application a fake port with the same messages as the Android-owned port.
        queueMicrotask(() => listener({ isTrusted: true, source: null, data: 'rphub-rolling-backup', ports: [port1] }));
    };
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 850 } });
        await context.addInitScript(installMock);
        if (skin) await context.addInitScript(skin => { localStorage.setItem('rphub-layout118', '1'); localStorage.setItem('rphub-ui-pack', skin); }, skin);
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(site)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.abort();
        });
        const page = await context.newPage();
        await page.goto(site);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        const sizes = await page.evaluate(async () => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = false;
            qa.showAnnouncement = false;
            qa.backupUi.config.enabled = false;
            const storage = window.RPHubStorage;
            await storage.saveCharacterLibrary([{ uuid: 'rolling-fixture', name: '增量备份角色', storageFolder: 'rolling-fixture',
                description: '测试角色', worldInfo: [], regexScripts: [], preservedField: { enabled: true } }]);
            const chat = Array.from({ length: 300 }, (_, index) => ({ id: 'row-' + index,
                role: index % 2 ? 'assistant' : 'user', content: '楼层 ' + index + ' 📖', extra: { n: index } }));
            await storage.setScopedStoredValue('chat', 'rolling-fixture', chat);
            await storage.setScopedStoredValue('rolling_example', 'remove', { caught: true });
            await storage.setScopedStoredValue('rolling_example', 'binary', { data: new Blob(['真实附件📖'], { type: 'text/plain' }) });
            await storage.setStoredValue('novel_library', { version: 1, currentBookId: 'rolling-book',
                globalSettings: { providers: [{ id: 'fixture', name: '测试站', apiKey: 'qa-local-secret' }], activeProviderId: 'fixture' },
                books: [{ id: 'rolling-book', title: '原小说标题', novel: { title: '原小说标题' }, characters: [], chapters: [] }] });
            localStorage.setItem('rphub-test-rolling-preference', '保存外观偏好');
            localStorage.setItem('example_api_key', 'qa-local-secret');
            localStorage.setItem('rp_hub_cloud_backup', JSON.stringify({ key: 'qa-local-secret', expiresAt: Date.now() + 60000 }));
            qa.currentView = 'backup';
            rollingMock.holdAppend = true;
            return (await storage.readChatBaseline('rp_hub_chat_rolling-fixture')).directory.sizes;
        });
        assert.equal(sizes.length, 2);
        if (skin) assert.equal(await page.evaluate(() => RPThemePacks.current), skin);
        const failureAlert = page.getByRole('alertdialog', { name: '自动备份失败' });
        const toggle = page.getByRole('switch', { name: '增量自动备份' });
        await page.evaluate(() => { rollingMock.denyAccess = true; });
        await toggle.evaluate(element => element.click());
        await page.waitForFunction(() => rollingMock.counters.get('authorize') === 1 && !qa.backupUi.rolling.state.action);
        assert.equal(await toggle.isChecked(), false);
        assert.equal(await page.evaluate(() => rollingMock.files.size), 0);
        await page.evaluate(() => { rollingMock.denyAccess = false; });
        await toggle.evaluate(element => element.click());
        await page.waitForFunction(() => qa.backupUi.rolling.state.enabled);
        await page.getByLabel('自动备份间隔').selectOption('15');
        assert.equal(await page.evaluate(() => qa.backupUi.rolling.state.minutes), 15);
        // Make the first round due even if initial configuration saves were still finishing.
        await page.evaluate(() => rollingMock.advance(16 * 60000));
        await page.waitForFunction(() => !!rollingMock.resumeAppend);
        assert.equal(await page.getByRole('status', { name: '正在写入自动备份' }).count(), 1);
        const appends = await page.evaluate(() => {
            qa.isGenerating = true;
            rollingMock.release();
            return rollingMock.counters.get('append');
        });
        await page.waitForFunction(() => !qa.backupUi.rolling.state.writing);
        assert.equal(await page.evaluate(() => qa.backupCapturingData), false);
        assert.equal(await page.evaluate(() => rollingMock.counters.get('append')), appends);
        assert.equal(await failureAlert.count(), 0, 'suspending for a reply is not a backup failure');
        // Leave the first set of blocks on disk but stop just before publishing its index.
        const restoreButton = page.getByRole('button', { name: '从自动备份目录恢复' });
        const openButton = page.getByRole('button', { name: '查看目录', exact: true });
        await page.evaluate(() => { rollingMock.holdIndexAppend = true; qa.isGenerating = false; });
        await page.waitForFunction(() => rollingMock.resumeAppend && rollingMock.snapshot().names.some(name => name.startsWith('rp-b')));
        assert.equal(await page.evaluate(() => rollingMock.snapshot().name), undefined);
        for (const button of [restoreButton, openButton]) {
            await button.click();
            assert.equal(await page.evaluate(() => qa.backupUi.rolling.state.action), '',
                'Opening the backup directory must not interrupt the first snapshot before it has an index');
            await page.getByText('首份自动备份正在进行，出现「最近写入」后再查看或恢复').last().waitFor({ timeout: 4000 });
        }
        assert.equal(await page.evaluate(() => rollingMock.counters.get('abort') || 0), 0);
        await page.evaluate(() => { rollingMock.release(); });
        await page.waitForFunction(() => qa.backupUi.rolling.state.lastAt > 0);
        await page.getByText(/^最近写入 /).waitFor();
        const first = await page.evaluate(() => rollingMock.snapshot());
        const firstChat = first.records.find(([key]) => key === chatKey);
        assert.ok(firstChat && first.records.some(([key]) => key === deletedKey));
        assert.equal(first.records.filter(([key]) => key.startsWith('__rp_chat__:')).length, 2);
        assert.equal(await page.evaluate(() => [...rollingMock.files.values()].some(text => text.includes('qa-local-secret'))), false);

        const listBefore = await page.evaluate(() => rollingMock.counters.get('list'));
        await page.evaluate(() => rollingMock.advance(14 * 60000));
        assert.equal(await page.evaluate(() => rollingMock.counters.get('list')), listBefore);
        await page.evaluate(() => rollingMock.advance(61000));
        await page.waitForFunction(count => rollingMock.counters.get('list') > count, listBefore);
        await page.waitForTimeout(400);
        assert.deepEqual(await page.evaluate(() => rollingMock.snapshot()), first);

        const novel = await context.newPage();
        await novel.goto(site + 'novel/index.html');
        await novel.waitForFunction(() => document.querySelector('#app')?.__vue_app__?._container?._vnode?.component?.setupState?.currentBookId);
        await novel.evaluate(async () => {
            const vm = document.querySelector('#app').__vue_app__._container._vnode.component.setupState;
            vm.novel.title = '从小说页独立保存';
            await vm.saveData();
        });
        await novel.close();
        await page.evaluate(async text => {
            const storage = window.RPHubStorage;
            const chat = await storage.getScopedStoredValue('chat', 'rolling-fixture');
            chat[chat.length - 1] = { ...chat.at(-1), content: text };
            await storage.setScopedStoredValue('chat', 'rolling-fixture', chat);
            await storage.deleteScopedStoredValue('rolling_example', 'remove');
            qa.navigateWorkspace('settings');
            void qa.showVueConfirmModal('先完成当前确认', '这是备份之外的操作。');
            rollingMock.rejectIndex = true;
            rollingMock.advance(16 * 60000);
        }, edited);
        await page.waitForFunction(() => qa.backupUi.rolling.state.error.includes('模拟索引写入失败'));
        await page.getByRole('heading', { name: '先完成当前确认' }).waitFor();
        assert.equal(await failureAlert.count(), 0, 'an automatic backup must not replace the current confirmation');
        await page.getByRole('button', { name: '取消', exact: true }).click();
        await failureAlert.getByText('模拟索引写入失败', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => qa.currentView), 'settings');
        await failureAlert.getByRole('button', { name: '知道了', exact: true }).click();
        await failureAlert.waitFor({ state: 'hidden' });
        await page.evaluate(() => qa.navigateWorkspace('backup'));
        const interrupted = await page.evaluate(() => rollingMock.snapshot());
        assert.equal(interrupted.name, first.name);
        assert.ok(first.names.every(name => interrupted.names.includes(name)), 'old snapshot and all its blocks survive a failed publish');
        const writesAfterFailure = await page.evaluate(() => rollingMock.counters.get('writeStart'));
        await page.evaluate(() => { rollingMock.rejectIndex = false; rollingMock.advance(16 * 60000); });
        await page.waitForFunction(name => rollingMock.snapshot().name !== name && rollingMock.snapshot().indexes.length === 1, first.name);
        await page.waitForFunction(() => !qa.backupUi.rolling.state.error);
        const latest = await page.evaluate(() => rollingMock.snapshot());
        assert.notEqual(latest.records.find(row => row[0] === 'rp_hub_novel_library')[2],
            first.records.find(row => row[0] === 'rp_hub_novel_library')[2]);
        const oldParts = new Map(first.records.filter(([key]) => key.startsWith('__rp_chat__:')).map(row => [row[0], row[2]]));
        assert.equal(latest.records.filter(([key, , name]) => oldParts.get(key) === name).length, 1);
        assert.equal(latest.records.some(([key]) => key === deletedKey), false);
        assert.equal(await page.evaluate(() => rollingMock.counters.get('writeStart')), writesAfterFailure + 1);
        assert.equal(latest.names.length, latest.records.length + 1);
        assert.equal(await failureAlert.count(), 0, 'a successful retry must not reopen the failure alert');

        await toggle.evaluate(element => element.click());
        await page.waitForFunction(() => !qa.backupUi.rolling.state.enabled);
        for (const [omit, notice] of [
            ['index', '所选目录只有备份分块，缺少索引'],
            ['part', '所选目录的备份索引无效或数据分块不齐']
        ]) {
            await page.evaluate(omit => rollingMock.copy(omit), omit);
            await restoreButton.click();
            await page.getByText(notice, { exact: false }).first().waitFor({ timeout: 4000 });
            assert.equal(await page.getByRole('heading', { name: '选择要导入的内容' }).count(), 0);
        }
        await page.evaluate(async () => {
            rollingMock.copy();
            const storage = window.RPHubStorage;
            await storage.deleteScopedStoredValue('chat', 'rolling-fixture');
            await storage.deleteScopedStoredValue('rolling_example', 'binary');
            await storage.deleteStoredValue('novel_library');
        });
        await restoreButton.click();
        await page.getByRole('heading', { name: '选择要导入的内容' }).waitFor();
        await page.getByRole('button', { name: '确认恢复所选' }).click();
        await page.waitForFunction(async ({ expected, key }) => {
            const storage = window.RPHubStorage;
            const chat = await storage?.getScopedStoredValue('chat', 'rolling-fixture', { migrate: false });
            if (chat?.length !== 300 || chat.at(-1).content !== expected) return false;
            const record = await storage.getScopedStoredValue('rolling_example', 'binary');
            const library = await storage.getStoredValue('novel_library', { migrate: false });
            return record?.data instanceof Blob && (await record.data.text()) === '真实附件📖'
                && localStorage.getItem(key) === '保存外观偏好' && library?.books?.some(book => book.title === '从小说页独立保存');
        }, { expected: edited, key: 'rphub-test-rolling-preference' });
        console.log('PASS first-backup folder guard, incomplete-folder notices, permission denial, chat priority, failed publish alert across pages, incremental writes and copied-folder restore');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
