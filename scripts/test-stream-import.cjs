const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const installFileBridge = require('./mock-files.cjs');
const root = path.resolve(__dirname, '..');
const web = path.join(root, 'web');
const output = path.join(root, 'verification', 'stream-import-1.05');
fs.mkdirSync(output, { recursive: true });
const transferEvidence = process.env.RPHUB_TEST_OUTPUT_DIR || path.join(root, '.impeccable/review/backup-2.9.005');
fs.mkdirSync(transferEvidence, { recursive: true });
const revision = '0123456789abcdef0123456789abcdef';
const fixture = () => ({
  type: 'rp-hub-complete-backup', version: 8, entries: [
    { key: 'rp_hub_characters', value: [{ uuid: 'stream-new', name: '流式测试卡', description: '中文与转义🌙"\\\n',
      worldInfo: [{ content: '世界书', keys: ['雨'] }], regexScripts: [{ name: '脚本', enabled: false }],
      uiTemplates: [{ name: '面板', enabled: false, htmlTemplate: '<div>保留</div>' }] }] },
    { key: 'rp_hub_chat_stream-new', value: [{ role: 'assistant', content: '聊天正文', id: 'stream-msg' }] },
    { key: 'rp_hub_classic_memories_stream-new', value: [{ classicMemory: true, turn: 1, summary: '记忆正文' }] },
    { key: 'rp_hub_b1_memory_state_stream-new', value: { schema: 1, revision, deleted: false } },
    { key: 'rp_hub_classic_memories_deleted', value: [{ summary: '不应复活' }] },
    { key: 'rp_hub_b1_memory_state_deleted', value: { schema: 1, revision, deleted: true } },
    { key: 'rp_hub_story_branches_stream-new', value: { activeBranchId: 'main', branches: [{ id: 'main' }] } },
    { key: 'rp_hub_stream_binary', value: { image: { __rphub_bin__: 'AQID', __rphub_type__: 'Blob', __rphub_mime__: 'image/png' } } },
    { key: '__ls__:stream-pref', value: 'entry-wins' },
    { key: '__ls__:rphub-image-freeze::stream-new', value: '{"m:stream-msg#0":{"tag":"entry","url":"https://example.invalid/entry.png"}}' },
    { key: 'rp_hub_stream_probe', value: 'first' },
    { key: 'rp_hub_stream_probe', value: 'last' },
    { key: 'rp_hub_preset_groups', value: ['STA1N官方分组', '流式恢复的空组'] },
  ],
  databases: {
    RPHubDB: { store: [{ k: 'rp_hub_stream_probe', v: 'duplicate-database-must-not-win' }] },
    sf_moments_db: { moments: [{ k: 'list', v: [{ content: '名场面正文' }] }] },
  }, webStorage: { localStorage: {
    'stream-pref': 'web-fallback',
    'rphub-ui-pack': 'chenyue',
    'rphub-image-freeze::stream-new': '{"m:stream-msg#0":{"tag":"web","url":"https://example.invalid/web.png"}}',
    'rphub-image-freeze::stream-new__branch__alt': '{"m:branch-msg#0":{"tag":"branch","url":"https://example.invalid/branch.png"}}'
  } },
});
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => {
    Object.defineProperty(Object, 'hasOwn', { value: undefined, configurable: true, writable: true });
  });
  await context.addInitScript(installFileBridge);
  const page = await context.newPage();
  const errors = [];
  let workerMode = '';
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://sta1n156.github.io') return route.abort();
    const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
    if (url.pathname.endsWith('/__qa_native_backup__'))
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(fixture()) });
    if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return route.fulfill({ status: 404, body: '' });
    if (file.endsWith('stream-import-worker.js') && workerMode) {
      const prefix = workerMode === 'native-url' ? 'self.fetch = () => Promise.reject(new Error("Worker cannot access Android file URLs"));\n'
        : workerMode === 'crash' ? 'throw new Error("injected worker failure");\n'
        : workerMode === 'hang' ? 'Blob.prototype.arrayBuffer = () => new Promise(() => {});\n'
          : workerMode === 'slow' ? 'const originalRead = Blob.prototype.arrayBuffer; Blob.prototype.arrayBuffer = async function () { await new Promise(resolve => setTimeout(resolve, 1000)); return originalRead.call(this); };\n' : '';
      return route.fulfill({ contentType: 'application/javascript', body: prefix + fs.readFileSync(file, 'utf8') });
    }
    return route.fulfill({ path: file, contentType: ({ '.js': 'application/javascript', '.html': 'text/html', '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream' });
  });
  async function ready() {
    await page.waitForFunction(() => window.__rpDataReady || window.__rpDataError);
    const error = await page.evaluate(() => {
      window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
      __qa.showUserSetupModal = false;
      return window.__rpDataError;
    });
    assert.equal(error, undefined);
    await page.waitForFunction(() => !document.querySelector('.entry-transition'));
  }
  async function backup() {
    await page.evaluate(() => { __qa.navigateWorkspace('settings'); __qa.navigateWorkspace('backup'); });
    await page.getByText('导入备份', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: '流式导入 JSON', exact: true }).count(), 0);
    await page.getByLabel('选择备份文件', { exact: true }).waitFor({ state: 'attached' });
    assert.equal(await page.getByLabel('选择备份文件', { exact: true }).count(), 1, 'JSON and ZIP share one backup picker');
  }
  // Only freeze at the final Worker event for tests that inject faults into the staged database.
  async function holdAtValidation() {
    await page.evaluate(() => {
      const Native = window.Worker;
      window.Worker = class extends Native {
        constructor(...args) {
          super(...args); window.Worker = Native;
          this.addEventListener('message', event => {
            if (event.data.type === 'complete') __qa.streamImportPanel.pause();
          });
        }
      };
    });
    await page.getByLabel(/同时覆盖名场面手记/).check();
    await page.getByRole('button', { name: '确认恢复', exact: true }).click();
    await page.waitForFunction(() => __qa.streamImportPanel.state.paused && __qa.streamImportPanel.state.summary);
  }
  async function stage(data = fixture(), phase = 'confirm') {
    if (await page.evaluate(() => __qa.streamImportPanel?.state.paused)) await page.evaluate(() => __qa.streamImportPanel.cancel());
    const buffer = Buffer.from(typeof data === 'string' ? data : JSON.stringify(data));
    await page.getByLabel('选择流式导入文件').setInputFiles({ name: 'fixture.json', mimeType: 'application/json', buffer });
    await page.waitForFunction(() => __qa.streamImportPanel.state.phase === 'confirm');
    assert.equal(await page.getByLabel(/同时覆盖名场面手记/).isChecked(), false);
    if (phase === 'hold') return holdAtValidation();
    if (phase === 'failed') await page.getByRole('button', { name: '确认恢复', exact: true }).click();
    await page.waitForFunction(phase => __qa.streamImportPanel?.state.phase === phase, phase, { timeout: 60000 });
  }
  async function unchanged() {
    const result = await page.evaluate(async () => {
      const inventory = RPLocalStore.read('个人数据/文件索引.json') || {};
      return {
        sentinel: await RPHubStorage.getStoredValue('stream_probe'),
        cards: (await RPHubStorage.getStoredValue('characters')).map(card => card.uuid),
        preference: localStorage.getItem('stream-pref'),
        freeze: [
          localStorage.getItem('rphub-image-freeze::stream-new'),
          localStorage.getItem('rphub-image-freeze::stream-new__branch__alt'),
          localStorage.getItem('rphub-image-freeze::unrelated-scope')
        ],
        freezeMirrors: [
          !!inventory['__ls__:rphub-image-freeze::stream-new'],
          !!inventory['__ls__:rphub-image-freeze::stream-new__branch__alt'],
          !!inventory['__ls__:rphub-image-freeze::unrelated-scope']
        ],
        moments: await new Promise((resolve, reject) => {
          const r = indexedDB.open('sf_moments_db', 1);
          r.onsuccess = () => { const db = r.result; const tx = db.transaction('moments'); const q = tx.objectStore('moments').get('list'); q.onsuccess = () => { db.close(); resolve(q.result); }; q.onerror = () => reject(q.error); };
        }),
      };
    });
    assert.deepEqual(result, {
      sentinel: 'old', cards: ['stream-old'], preference: 'old-pref',
      freeze: ['old-main-freeze', 'old-branch-freeze', 'keep-unrelated-freeze'],
      freezeMirrors: [true, true, true], moments: [{ content: '原名场面' }]
    });
  }
  try {
    await page.goto('https://sta1n156.github.io/RP-Hub/');
    await ready();
    await page.evaluate(async () => {
      await RPHubStorage.setStoredValue('characters', [{ uuid: 'stream-old', name: '原角色' }]);
      await RPHubStorage.setStoredValue('stream_probe', 'old');
      localStorage.setItem('stream-pref', 'old-pref');
      localStorage.setItem('rphub-image-freeze::stream-new', 'old-main-freeze');
      localStorage.setItem('rphub-image-freeze::stream-new__branch__alt', 'old-branch-freeze');
      localStorage.setItem('rphub-image-freeze::unrelated-scope', 'keep-unrelated-freeze');
      await RPLocalStore.flush();
      await new Promise((resolve, reject) => {
        const r = indexedDB.open('sf_moments_db', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('moments');
        r.onsuccess = () => {
          const db = r.result; const tx = db.transaction('moments', 'readwrite');
          tx.objectStore('moments').put([{ content: '原名场面' }], 'list');
          tx.oncomplete = () => { db.close(); resolve(); }; tx.onabort = () => reject(tx.error);
        };
      });
    });
    const navigation = [];
    for (const parent of ['settings', 'advanced', 'chat']) {
      for (const view of ['backup', 'presets', 'regex', 'worldinfo', 'tools', 'uitemplates', 'usage', 'memory', 'generator', 'square', 'lighthouse', 'novel', 'cache', 'patchlist']) {
        await page.evaluate(({ parent, view }) => {
          __qa.navigateWorkspace('characters'); __qa.navigateWorkspace(parent); __qa.navigateWorkspace(view);
        }, { parent, view });
        const back = page.locator('.management-view:visible,.h-full:visible').getByRole('button', { name: /^(返回|返回本地版)$/ }).first();
        if (await back.count()) await back.click(); else await page.evaluate(() => __qa.shellGoBack());
        if (['generator', 'square', 'novel'].includes(view)) {
          assert.equal(await page.evaluate(() => __qa.currentView), view, 'Embedded pages ask for a second back');
          await page.evaluate(() => __qa.shellGoBack());
        }
        assert.equal(await page.evaluate(() => __qa.currentView), parent, parent + ' -> ' + view);
        navigation.push(parent + '/' + view);
      }
    }
    await page.evaluate(() => {
      __qa.navigateWorkspace('advanced'); __qa.navigateWorkspace({ view: 'regex', scope: 'global' });
      __qa.openSettingsSection('api'); __qa.shellGoBack();
    });
    assert.deepEqual(await page.evaluate(() => ({ view: __qa.currentView, scope: __qa.resourceScope })), { view: 'regex', scope: 'global' });
    await backup();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(transferEvidence, 'backup-options-390.png') });
    // Hold a real storage transaction open to exercise a slow full export.
    await page.evaluate(() => {
      window.__holdExport = true;
      const store = RPHubStorage.getMainDb().transaction('store', 'readwrite').objectStore('store');
      const keepOpen = () => { store.get('rp_hub_stream_probe').onsuccess = () => { if (__holdExport) keepOpen(); }; };
      keepOpen();
      window.__exportChunks = [];
      window.AndroidBridge = {
        isNativeApp: () => true, createBackupFile: () => 'OK:test-stream', createBackupFileToDownloads: () => 'OK:test-stream',
        writeBackupChunk: (token, base64) => { __exportChunks.push(base64); return 'OK'; },
        finishBackupWrite: () => { window.__fullExport = true; return 'OK'; },
        abortBackupWrite: () => {}
      };
    });
    await page.getByRole('button', { name: '立即备份', exact: true }).click();
    const exportBar = page.getByRole('region', { name: '导出备份', exact: true });
    await exportBar.getByRole('progressbar').waitFor();
    await page.screenshot({ path: path.join(transferEvidence, 'export-wait-390.png'), animations: 'disabled' });
    await page.evaluate(() => { __qa.shellGoBack(); __qa.navigateWorkspace('characters'); });
    assert.equal(await page.evaluate(() => __qa.currentView), 'characters', '导出过程中可以切换页面');
    await page.evaluate(() => { __holdExport = false; });
    await page.waitForFunction(() => !__qa.isExportingAllData && window.__fullExport);
    const fullExport = await page.evaluate(() => JSON.parse(new TextDecoder().decode(Uint8Array.from(
      __exportChunks.map(part => atob(part)).join(''), char => char.charCodeAt(0)))));
    assert.equal(fullExport.entries.find(entry => entry.key === 'rp_hub_characters').value[0].uuid, 'stream-old');
    assert.equal(fullExport.databases.RPHubDB, undefined);
    assert.equal(fullExport.entries.some(entry => entry.key.startsWith('__ls__:rphub-image-freeze::')), false,
      'The entries export channel must exclude disposable image-freeze mappings');
    assert.equal(Object.keys(fullExport.webStorage.localStorage).some(key => key.startsWith('rphub-image-freeze::')), false,
      'The webStorage export channel must exclude the same mappings');
    assert.equal(fullExport.entries.find(entry => entry.key === '__ls__:stream-pref')?.value, 'old-pref');
    assert.equal(fullExport.webStorage.localStorage['stream-pref'], 'old-pref');
    await exportBar.getByText('文件已写完，暂未能核对目录', { exact: true }).waitFor();
    await exportBar.getByRole('button', { name: '关闭备份提示', exact: true }).click();
    assert.equal(await page.evaluate(() => document.getElementById('app').inert), false);
    await page.evaluate(async () => {
      AndroidBridge.finishBackupWrite = () => 'ERR:磁盘已满';
      AndroidBridge.abortBackupWrite = () => { window.__abortedExport = true; };
      await __qa.exportAllData();
    });
    assert.equal(await page.evaluate(() => window.__abortedExport), true, '最终完成写入失败也应中止不完整文件');
    assert.ok((await page.evaluate(() => __qa.backupTask.error)).includes('磁盘已满'));
    await exportBar.getByRole('button', { name: '关闭备份提示', exact: true }).click();
    await page.evaluate(() => { delete window.AndroidBridge; __qa.navigateWorkspace('backup'); });
    await stage(fixture(), 'hold');
    await page.evaluate(() => { __qa.shellGoBack(); __qa.navigateWorkspace('characters'); });
    assert.equal(await page.evaluate(() => __qa.currentView), 'backup', '返回和切页不得中断等待确认的导入');
    assert.equal(await page.getByRole('dialog', { name: '导入备份' }).count(), 1, '读文件起使用独立弹窗');
    assert.equal(await page.evaluate(() => document.getElementById('app').inert), true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('.stream-import-dialog')), true, '焦点保持在弹窗内');
    assert.deepEqual(await page.evaluate(() => JSON.parse(JSON.stringify(__qa.streamImportPanel.state.summary))), { records: 12, cards: 1, messages: 1, memories: 1, hasMoments: true });
    assert.equal(await page.locator('.stream-import-dialog .transfer-summary span').filter({ hasText: '将覆盖名场面手记' }).isVisible(), true);
    await unchanged();
    await page.getByRole('button', { name: '取消', exact: true }).click();
    workerMode = 'native-url';
    await page.evaluate(() => __qa.streamImportPanel.startUrl(
      'https://sta1n156.github.io/RP-Hub/__qa_native_backup__', 'native.json', 100));
    await holdAtValidation();
    assert.equal(await page.evaluate(() => __qa.streamImportPanel.state.summary.records), 12);
    workerMode = '';
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await unchanged();
    await page.getByRole('button', { name: '关闭导入弹窗', exact: true }).click();
    const normalBuffer = Buffer.from(JSON.stringify(fixture()));
    await page.locator('input[type=file][accept*=".zip"]').first().setInputFiles({ name: 'normal.json', mimeType: 'application/json', buffer: normalBuffer });
    await page.waitForFunction(() => __qa.streamImportPanel.state.phase === 'confirm');
    assert.equal(await page.getByRole('dialog', { name: '导入备份', exact: true }).count(), 1, '普通JSON入口也使用受保护的逐段导入');
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await stage('{"type":"rp-hub-complete-backup","entries":[', 'failed');
    await unchanged();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '重新选择', exact: true }).click();
    await (await chooser).setFiles({ name: 'retry.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture())) });
    await page.waitForFunction(() => __qa.streamImportPanel.state.phase === 'confirm');
    await page.getByRole('button', { name: '取消', exact: true }).click();
    const invalid = fixture();
    invalid.entries.find(item => item.key === 'rp_hub_b1_memory_state_stream-new').value.revision = 'broken';
    await stage(invalid, 'failed'); await unchanged();
    workerMode = 'crash';
    await stage(fixture(), 'failed'); workerMode = '';
    await unchanged();
    const larger = fixture();
    workerMode = 'slow';
    larger.entries[0].value[0].description = 'x'.repeat(5 * 1048576);
    const buffer = Buffer.from(JSON.stringify(larger));
    await page.getByLabel('选择流式导入文件').setInputFiles({ name: 'pause.json', mimeType: 'application/json', buffer });
    await page.getByRole('button', { name: '确认恢复', exact: true }).click();
    await page.waitForFunction(() => __qa.streamImportPanel.state.read > 0);
    await page.getByRole('button', { name: '暂停', exact: true }).click();
    await page.evaluate(() => { for (let i = 0; i < 3; i++) __qa.shellGoBack(); });
    assert.equal(await page.evaluate(() => __qa.currentView), 'backup', '暂停时连续返回不得离开数据页');
    await page.waitForTimeout(250);
    const read = await page.evaluate(() => __qa.streamImportPanel.state.read);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => __qa.streamImportPanel.state.read), read);
    await page.locator('.transfer-mascot').evaluate(image => image.decode());
    await page.screenshot({ path: path.join(transferEvidence, 'import-paused-390.png'), animations: 'disabled' });
    await page.getByRole('button', { name: '继续', exact: true }).click();
    await page.getByRole('button', { name: '取消', exact: true }).click();
    workerMode = '';
    await unchanged();
    for (const failure of ['decode', 'quota', 'cancel', 'rollback']) {
      await stage(fixture(), 'hold');
      const message = await page.evaluate(async failure => {
        const db = await RPStreamImport.database();
        const sessions = await new Promise((resolve, reject) => {
          const tx = db.transaction('restore_sessions');
          const q = tx.objectStore('restore_sessions').getAll();
          tx.oncomplete = () => { db.close(); resolve(q.result); };
          tx.onabort = () => { db.close(); reject(tx.error); };
        });
        const s = sessions.find(s => s.state === 'complete');
        const controller = new AbortController();
        const original = Storage.prototype.setItem;
        if (['quota', 'rollback'].includes(failure)) Storage.prototype.setItem = function (key, value) {
          if (key === 'stream-pref' && (value === 'entry-wins' || failure === 'rollback')) throw new DOMException('injected quota', 'QuotaExceededError');
          return original.call(this, key, value);
        };
        try {
          await RPStreamImport.apply(s.id, {
            beforeApply: async () => {}, signal: controller.signal,
            restoreValue: value => { if (failure === 'decode' && value === 'last') throw new Error('injected decode'); return value; },
            progress: () => { if (failure === 'cancel') controller.abort(); },
          });
          return 'unexpected success';
        } catch (error) {
          if (failure === 'rollback') {
            if (!error.recoveryRequired) throw new Error('Missing recovery-required state');
            Storage.prototype.setItem = original;
            await RPStreamImport.recover(RPHubStorage.getMainDb());
            RPHubStorage.setWritesPaused(false); RPLocalStore.setWebWritesPaused(false);
          }
          return error.message;
        } finally { Storage.prototype.setItem = original; }
      }, failure);
      assert.notEqual(message, 'unexpected success', failure);
      if (failure === 'quota') {
        assert.match(message, /localStorage.*配额不足/);
        assert.match(message, /阶段=localStorage-write/);
      }
      if (failure === 'rollback') {
        assert.match(message, /原数据恢复未完成/);
        assert.match(message, /存储诊断：阶段=localStorage-write/);
        assert.doesNotMatch(message, /原数据未改动/);
      }
      await unchanged();
    }
    await page.evaluate(() => __qa.streamImportPanel.cancel());
    // Reopen after a simulated process death between companion writes and the main commit.
    await page.evaluate(async () => {
      const db = await RPStreamImport.database();
      const tx = db.transaction('restore_sessions', 'readwrite');
      tx.objectStore('restore_sessions').put({ id: 'crash-journal', state: 'applying', web: [],
        oldWeb: [{ key: 'stream-pref', value: 'old-pref' }], hasMoments: true, oldMoments: [{ content: '原名场面' }] });
      try { await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); }); }
      finally { db.close(); }
      // A cancelled run is settled. Simulate the interrupted run's own UI trace alongside its journal.
      const traceKey = 'rphub_import_trace_v1';
      const trace = JSON.parse(localStorage.getItem(traceKey) || '[]');
      trace.push({ tag: 'phase:ready->applying', phase: 'ready', t: Date.now(), why: 'crash-journal' });
      localStorage.setItem(traceKey, JSON.stringify(trace));
      localStorage.setItem('stream-pref', 'interrupted-new');
      await new Promise(resolve => {
        const req = indexedDB.open('sf_moments_db', 1);
        req.onsuccess = () => {
          const moments = req.result, tx = moments.transaction('moments', 'readwrite');
          tx.objectStore('moments').put([{ content: '中断时的新名场面' }], 'list');
          tx.oncomplete = () => { moments.close(); resolve(); };
        };
      });
    });
    await page.reload(); await ready(); await unchanged();
    await page.getByText('上次导入没有正常结束', { exact: true }).waitFor();
    await page.getByRole('button', { name: '关闭导入弹窗', exact: true }).click();
    await backup();
    await stage();
    for (const [skin, theme] of [['journal','day'],['vampire','night'],['classic','day'],['classic','night']]) {
      await page.getByRole('button', { name: '取消', exact: true }).click();
      await page.evaluate(() => __qa.shellGoBack());
      await page.evaluate(({skin,theme}) => { RPThemePacks.set(skin); RPHubThemeKit.setScheme(theme); }, {skin,theme});
      await backup();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(transferEvidence, `backup-options-${skin}-${theme}-390.png`), fullPage: true, animations: 'disabled' });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `backup overflow ${skin}/${theme}`);
      await stage();
      for (const [width, height] of [[360,640],[390,844],[844,390],[1280,900]]) {
        await page.setViewportSize({ width, height });
        if (skin === 'classic') assert.equal(await page.locator('.transfer-mascot').count(), 0);
        else await page.locator('.transfer-mascot').evaluate(image => image.decode());
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(transferEvidence, `import-${skin}-${theme}-${width}.png`), fullPage: true });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${width}/${skin}/${theme}`);
        const box = await page.locator('.stream-import-dialog').boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= height, '弹窗适应短屏并独立滚动');
        await page.getByRole('button', { name: '确认恢复', exact: true }).scrollIntoViewIfNeeded();
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => __qa.currentView), 'backup', 'Escape 不打断等待确认');
      }
    }
    // Exercise the real confirmation, commit, reload and native-file synchronization.
    // Hold only the success reload callback so the ephemeral skip message can be asserted first.
    await page.evaluate(() => {
      const originalApply = RPStreamImport.apply;
      RPStreamImport.apply = async (...args) => {
        const result = await originalApply(...args);
        window.__imageFreezeApplyResult = result;
        return result;
      };
      const originalSetTimeout = window.setTimeout;
      window.setTimeout = (callback, delay, ...args) => {
        if (delay === 300 && String(callback).includes('clearPatchCacheBeforeReload')) {
          window.__imageFreezeSuccessReload = callback;
          return 0;
        }
        return originalSetTimeout(callback, delay, ...args);
      };
    });
    await page.getByLabel(/同时覆盖名场面手记/).check();
    await page.getByRole('button', { name: '确认恢复', exact: true }).click();
    await page.waitForFunction(() => __qa.streamImportPanel?.state.phase === 'success');
    const success = await page.evaluate(() => ({
      message: __qa.streamImportPanel.state.message,
      result: window.__imageFreezeApplyResult
    }));
    assert.deepEqual(success.result, { imageFreezeSkipped: 2 });
    assert.equal(success.message, '导入完成，已跳过 2 个生图固定缓存作用域，正在重新打开');
    const appliedReload = page.waitForEvent('load');
    await page.evaluate(() => window.__imageFreezeSuccessReload());
    await appliedReload;
    await ready();
    const restored = await page.evaluate(async () => {
      const get = key => RPHubStorage.getStoredValue(key);
      const binary = await get('stream_binary');
      return {
        cards: (await get('characters')).map(card => ({ uuid: card.uuid, worldInfo: card.worldInfo, regexScripts: card.regexScripts, uiTemplates: card.uiTemplates })),
        chat: await get('chat_stream-new'), memory: await get('classic_memories_stream-new'),
        deleted: await get('classic_memories_deleted'), meta: await get('b1_memory_state_stream-new'),
        deletedState: await RPHubStorage.readMemoryState('deleted'),
        probe: await get('stream_probe'), pref: localStorage.getItem('stream-pref'), skin: RPThemePacks.current,
        presetGroups: await get('preset_groups'),
        freeze: [
          localStorage.getItem('rphub-image-freeze::stream-new'),
          localStorage.getItem('rphub-image-freeze::stream-new__branch__alt'),
          localStorage.getItem('rphub-image-freeze::unrelated-scope')
        ],
        freezeMirrors: (() => {
          const inventory = RPLocalStore.read('个人数据/文件索引.json') || {};
          return [
            !!inventory['__ls__:rphub-image-freeze::stream-new'],
            !!inventory['__ls__:rphub-image-freeze::stream-new__branch__alt'],
            !!inventory['__ls__:rphub-image-freeze::unrelated-scope']
          ];
        })(),
        binary: binary.image instanceof Blob ? Array.from(new Uint8Array(await binary.image.arrayBuffer())) : null,
        files: Object.values(__qaNativeFiles).filter(file => file.text?.includes('流式测试卡')).length,
      };
    });
    assert.equal(restored.cards[0].uuid, 'stream-new'); assert.equal(restored.cards[0].uiTemplates[0].htmlTemplate, '<div>保留</div>');
    assert.equal(restored.chat[0].content, '聊天正文'); assert.equal(restored.memory[0].summary, '记忆正文');
    assert.equal(restored.deleted, undefined);
    assert.equal(restored.deletedState.deleted, true);
    assert.equal(restored.meta.deleted, false);
    assert.match(restored.meta.revision, /^[a-f0-9]{32}$/);
    assert.notEqual(restored.meta.revision, revision);
    assert.equal(restored.probe, 'last'); assert.equal(restored.pref, 'entry-wins');
    assert.equal(restored.skin, 'chenyue', 'Restored skin preference must apply after reload');
    assert.deepEqual(restored.presetGroups, ['STA1N官方分组', '流式恢复的空组']);
    assert.deepEqual(restored.freeze, [null, null, 'keep-unrelated-freeze'],
      'Only backup-mentioned image-freeze scopes may be cleared');
    assert.deepEqual(restored.freezeMirrors, [false, false, true],
      'Successful recovery must remove matching local-file mirrors without touching unrelated scopes');
    assert.deepEqual(restored.binary, [1, 2, 3]); assert.ok(restored.files > 0);

    // Simulate process death after the main commit but before the post-commit mirror cleanup.
    const recoveryKey = 'rphub-image-freeze::stream-new__branch__recovery';
    await page.evaluate(async recoveryKey => {
      const stage = await RPStreamImport.database();
      try {
        const tx = stage.transaction('restore_sessions', 'readwrite');
        tx.objectStore('restore_sessions').put({
          id: 'post-commit-freeze', state: 'applying',
          web: [{ key: recoveryKey, value: null }],
          oldWeb: [{ key: recoveryKey, value: 'old-before-import' }], hasMoments: false
        });
        await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
      } finally { stage.close(); }
      const main = await RPHubStorage.initDB();
      const tx = main.transaction('store', 'readwrite');
      tx.objectStore('store').put(true, '__rp_restore_commit__:post-commit-freeze');
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
      localStorage.setItem(recoveryKey, 'stale-after-commit');
      await RPLocalStore.flush();
    }, recoveryKey);
    await page.reload(); await ready();
    const postCommit = await page.evaluate(recoveryKey => ({
      value: localStorage.getItem(recoveryKey),
      mirrored: !!(RPLocalStore.read('个人数据/文件索引.json') || {})['__ls__:' + recoveryKey]
    }), recoveryKey);
    assert.deepEqual(postCommit, { value: null, mirrored: false },
      'Committed recovery must finish both localStorage and local-file mirror deletion after restart');
    const closeRecovery = page.getByRole('button', { name: '关闭导入弹窗', exact: true });
    if (await closeRecovery.count() && await closeRecovery.isVisible()) await closeRecovery.click();
    await backup();
    const JSZip = require(path.join(web, 'assets/vendor/jszip.min.js'));
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify({ databases: [{ name: 'RPHubDB', stores: [
      { store: 'store', records: 1, chunks: ['data/part.jsonl'] }
    ] }] }));
    zip.file('data/part.jsonl', JSON.stringify({ k: 'rp_hub_zip_probe', v: 'ZIP恢复成功' }) + '\n');
    const zipPicker = page.locator('input[type=file][accept*=".zip"]').first();
    const zipFile = { name: 'backup.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) };
    await zipPicker.setInputFiles(zipFile);
    await page.waitForFunction(() => !!__qa.backupTask.confirm);
    assert.equal(await page.evaluate(() => RPStorageOperations.current()?.kind), 'import');
    await page.locator('.stream-import-dialog').getByRole('button', { name: '取消', exact: true }).click();
    await page.waitForFunction(() => !__qa.backupTask.locked && !RPStorageOperations.current());
    assert.equal(await zipPicker.inputValue(), '');
    assert.equal(await page.evaluate(async () => (await RPHubStorage.getStoredValue('zip_probe')) == null), true);
    await page.getByRole('button', { name: '关闭备份弹窗', exact: true }).click();
    await zipPicker.setInputFiles(zipFile);
    await page.waitForFunction(() => !!__qa.backupTask.confirm);
    await page.evaluate(() => { __qa.shellGoBack(); __qa.navigateWorkspace('characters'); });
    assert.equal(await page.evaluate(() => __qa.currentView), 'backup');
    const zipReload = page.waitForEvent('load');
    await page.getByRole('button', { name: '确认导入', exact: true }).click();
    await zipReload; await ready();
    assert.equal(await page.evaluate(() => RPHubStorage.getStoredValue('zip_probe')), 'ZIP恢复成功');
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ navigation, cancelledAndFailedImportsPreservedData: true,
      transactionRollback: ['decode', 'quota', 'cancel'], failedRollbackRetainsRecoveryJournal: true, interruptedImportRecovered: true,
      imageFreezeExportChannelsFiltered: true, imageFreezeRollbackVerified: true, imageFreezeSuccess: success,
      imageFreezePostCommitRecovery: postCommit, restored, errors }, null, 2));
    console.log('Streaming import, rollback, recovery, navigation and responsive checks passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
