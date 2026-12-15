// Use a synthetic IndexedDB and the compiled app; count requests before native mirroring.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const bridge = require('./mock-files.cjs');
const web = path.resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) || path.join(__dirname, '../web'));
const baseline = process.argv.includes('--baseline');
const base = 'https://sta1n156.github.io/RP-Hub/';

async function test(browser, skin) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
        await context.addInitScript(bridge, { skin, persistFiles: false });
        await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
                return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ path: file });
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const ready = async () => {
            await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
            await page.evaluate(() => {
                window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                qa.showUserSetupModal = false;
                qa.showAnnouncement = false;
            });
        };
        await page.goto(base);
        await ready();
        await page.evaluate(async () => {
            await RPHubStorage.setStoredValue('settings', { ...qa.settings, futureSetting: { nested: ['扩展😀', 42] } });
            await RPLocalStore.flush();
        });
        await page.reload();
        await ready();
        const counts = await page.evaluate(async baseline => {
            const store = window.RPHubStorage;
            window.onlyConfig = () => qa.saveData({ saveCharacters: false, saveMemories: false, saveChat: false });
            qa.presets.push({ name: '合成大预设', enabled: false, content: 'x'.repeat(256 * 1024) });
            await Vue.nextTick();
            const put = IDBObjectStore.prototype.put;
            const get = IDBObjectStore.prototype.get;
            window.reset = () => { window.metrics = { transactions: 0, keys: [], reads: [], bytes: 0 }; };
            reset();
            const transactions = new WeakSet();
            IDBObjectStore.prototype.put = function (value, key) {
                if (this.transaction.db === store.getMainDb() && key !== '__rp_local_mirror_revision') {
                    if (!transactions.has(this.transaction)) { transactions.add(this.transaction); metrics.transactions++; }
                    metrics.keys.push(key);
                    metrics.bytes += new TextEncoder().encode(JSON.stringify(value)).length;
                    if (key === window.rejectKey) throw new DOMException('synthetic quota', 'QuotaExceededError');
                }
                return put.call(this, value, key);
            };
            IDBObjectStore.prototype.get = function (key) {
                if (this.transaction.db === store.getMainDb()) metrics.reads.push(key);
                return get.call(this, key);
            };
            const measure = () => ({ transactions: metrics.transactions, writes: metrics.keys.length,
                reads: metrics.reads.length, bytes: metrics.bytes });
            const first = await onlyConfig();
            if (!first.ok || !metrics.keys.includes('rp_hub_presets')) throw Error('initial save missing');
            await RPLocalStore.flush();
            reset();
            const requests = [];
            for (let i = 0; i < 20; i++) {
                qa.settings.temperature = (i + 1) / 25;
                requests.push(onlyConfig());
            }
            const statuses = await Promise.all(requests);
            const burst = measure();
            if (!baseline && !statuses.every(s => s.ok)) throw Error('some callers did not see the committed state');
            const saved = await store.getStoredValue('settings');
            reset();
            const unchanged = await onlyConfig();
            return { burst, repeat: measure(), status: unchanged.config,
                last: saved.temperature, extra: saved.futureSetting, failures: statuses.filter(s => !s.ok).length };
        }, baseline);
        console.log(skin, JSON.stringify(counts));
        assert.equal(counts.last, 0.8);
        assert.deepEqual(counts.extra, { nested: ['扩展😀', 42] });
        if (baseline) return;
        assert.equal(counts.burst.writes, 1);
        assert.equal(counts.burst.transactions, 1);
        assert.equal(counts.status, 'unchanged');
        assert.deepEqual(counts.repeat, { transactions: 0, writes: 0, reads: 0, bytes: 0 });

        const queue = await page.evaluate(async () => {
            const storage = window.RPHubStorage;
            // Stall only the caller's receipt, after the first write and verification have completed.
            let gate;
            const holdNext = () => new Promise(resolve => { gate = resolve; });
            window.RPHubStorage = { ...storage, async commitStoredValueBatch(command) {
                const saved = await storage.commitStoredValueBatch(command);
                if (gate && command.writes.some(item => item.key === 'rp_hub_settings')) {
                    const issue = gate;
                    gate = null;
                    await new Promise(release => issue(release));
                }
                return saved;
            } };
            try {
                reset();
                const entered = holdNext();
                qa.settings.temperature = 0.21;
                const first = onlyConfig();
                const release = await entered;
                const trailing = [];
                for (let i = 0; i < 10; i++) {
                    qa.settings.temperature = (22 + i) / 100;
                    trailing.push(onlyConfig());
                    await Vue.nextTick();
                }
                release();
                const results = await Promise.all([first, ...trailing]);
                const writes = metrics.keys.slice();
                const last = (await storage.getStoredValue('settings')).temperature;
                const inflight = holdNext();
                qa.settings.temperature = 0.41;
                const writing = qa.saveConfigAndCardsNow();
                const releaseSecond = await inflight;
                qa.settings.temperature = 0.45;
                await Vue.nextTick();
                releaseSecond();
                await writing;
                window.dispatchEvent(new Event('pagehide'));
                return { successes: results.filter(r => r.ok).length, writes, last };
            } finally { window.RPHubStorage = storage; }
        });
        assert.deepEqual(queue, { successes: 11, writes: ['rp_hub_settings', 'rp_hub_settings'], last: 0.31 });
        await page.waitForFunction(async () => (await RPHubStorage.getStoredValue('settings')).temperature === 0.45);

        const rollback = await page.evaluate(async () => {
            const s = RPHubStorage;
            qa.settings.temperature = 0.56;
            qa.worldInfoSettings.scanDepth = 9;
            window.rejectKey = 'rp_hub_worldinfo_settings';
            const failed = await onlyConfig();
            window.rejectKey = null;
            const previous = (await s.getStoredValue('settings')).temperature;
            const retry = await onlyConfig();
            const recovered = (await s.getStoredValue('settings')).temperature;
            qa.settings.temperature = 0.87;
            const stale = onlyConfig();
            s.setWritesPaused(true);
            const paused = await onlyConfig();
            s.setWritesPaused(false);
            const conflict = await stale;
            const afterConflict = (await s.getStoredValue('settings')).temperature;
            reset();
            await onlyConfig();
            const reloaded = metrics.keys.includes('rp_hub_presets');
            await s.setStoredValue('worldinfo_settings', { scanDepth: 3 });
            await onlyConfig();
            const restored = (await s.getStoredValue('worldinfo_settings')).scanDepth;
            // Another writer changed a key that the local user has not edited.
            await new Promise((resolve, reject) => {
                const tx = s.getMainDb().transaction('store', 'readwrite');
                tx.objectStore('store').put([{ name: '外部改动' }], 'rp_hub_presets');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            qa.settings.temperature = 0.9;
            await onlyConfig();
            const external = (await s.getStoredValue('presets'))[0].name;
            return { failed: failed.config, previous, retried: retry.ok, recovered, paused: paused.config,
                conflict: conflict.config, afterConflict, reloaded, restored, external };
        });
        assert.deepEqual(rollback, { failed: 'quota', previous: 0.45, retried: true, recovered: 0.56,
            paused: 'StoragePausedError', conflict: 'StorageConflictError', afterConflict: 0.56,
            reloaded: true, restored: 9, external: '外部改动' });

        await page.evaluate(async () => {
            qa.characters = [{ uuid: 'io-card', name: '合成测试卡', first_mes: '开场', worldInfo: [], uiTemplates: [],
                regexScripts: [{ name: '测试开关', scope: 'character', enabled: true, regex: 'aaa', replacement: 'bbb' }] }];
            await qa.selectCharacter(0);
            await qa.saveConfigAndCardsNow();
            qa.navigateWorkspace('worldinfo');
            qa.showWorldInfoSettings = true;
            await Vue.nextTick();
            reset();
        });
        await page.locator('#worldinfo-scan-depth').evaluate(el => {
            el.value = '11';
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForFunction(async () => (await RPHubStorage.getStoredValue('worldinfo_settings')).scanDepth === 11);
        assert.deepEqual(await page.evaluate(() => metrics.keys), ['rp_hub_worldinfo_settings']);
        await page.evaluate(() => { reset(); qa.navigateWorkspace('regex'); });
        await page.locator('#regex-list .sortable-list-item').filter({ hasText: '测试开关' })
            .locator('input.settings-toggle-input').evaluate(el => el.click());
        await page.waitForFunction(async () => {
            const card = await RPHubStorage.readCharacter((await RPHubStorage.readCharacterDirectory())[0]);
            return card.regexScripts.some(r => r.name === '测试开关' && r.enabled === false);
        });
        const writes = await page.evaluate(() => metrics.keys);
        assert(!writes.some(k => /^(?:rp_hub_(?:chat_|classic_memories_|b1_memory_state_)|__rp_(?:chat|mem)__:)/.test(k)), writes);
        await page.evaluate(async () => {
            await onlyConfig();
            reset();
            qa.memorySettings.extraField = 'on hide';
            await Vue.nextTick();
            window.dispatchEvent(new Event('pagehide'));
            if (!metrics.keys.includes('rp_hub_memory_settings')) throw Error('pagehide did not flush memory settings');
        });
        await page.waitForFunction(async () => (await RPHubStorage.getStoredValue('memory_settings')).extraField === 'on hide');
        const imported = await page.evaluate(async () => {
            const s = RPHubStorage;
            qa.settings.temperature = 0.33;
            qa.memorySettings.extraField = 'old timer';
            await Vue.nextTick();
            s.setWritesPaused(true);
            s.setWritesPaused(false);
            await s.setStoredValue('settings', { temperature: 0.79 });
            await s.setStoredValue('memory_settings', { extraField: 'imported' });
            reset();
            window.dispatchEvent(new Event('pagehide'));
            await new Promise(resolve => setTimeout(resolve, 50));
            return { temperature: (await s.getStoredValue('settings')).temperature,
                extra: (await s.getStoredValue('memory_settings')).extraField,
                writes: metrics.keys.filter(k => /^rp_hub_(?:settings|memory_settings)$/.test(k)) };
        });
        assert.deepEqual(imported, { temperature: 0.79, extra: 'imported', writes: [] });
        assert.deepEqual(errors, []);
        console.log(`PASS ${skin}: config bursts, trailing edits, pagehide, quota retry, epoch, external edits, sliders and bound regex`);
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: process.env.RPHUB_BROWSER_CHANNEL || 'msedge', headless: true });
    try { for (const skin of ['journal', 'classic']) await test(browser, skin); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
