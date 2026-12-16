// Dedicated disposable emulator only. The normal run expects a fresh lab;
// --check-upgrade <prior-run.json> reopens its returned copy after an APK upgrade.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { seed, installTimer, measure, verifyAndExport, edit, mediaProbe, migrate } = require('./test-runtime.cjs');
const serial = process.env.RP_TEST_EMULATOR;
assert.match(serial || '', /^emulator-\d+$/);
const pkg = 'com.rphub.local.storage_lab';
const adb = (...args) => execFileSync(process.env.RPLAB_ADB || 'adb', ['-s', serial, ...args],
    { encoding: 'utf8', timeout: 30000, windowsHide: true }).trim();
const base = 'https://storage-lab.invalid/RP-Hub/';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, port, seq = 0;
function disconnect() {
    socket?.close();
    if (port) adb('forward', '--remove', 'tcp:' + port);
    port = null;
}
async function connect() {
    const pid = adb('shell', 'pidof', pkg);
    assert.match(pid, /^\d+$/);
    port = adb('forward', 'tcp:0', 'localabstract:webview_devtools_remote_' + pid);
    for (let i = 0; i < 80; i++) {
        const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()).catch(() => []);
        const tab = tabs.find(t => t.url === base + 'lab.html');
        if (tab) {
            socket = new WebSocket(tab.webSocketDebuggerUrl);
            await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
            return;
        }
        await wait(250);
    }
    throw Error('Lab startup failed');
}
async function evaluate(fn, ...args) {
    const expression = `(${fn})(...${JSON.stringify(args)})`;
    const id = ++seq;
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Lab command timed out')), 120000);
        socket.onmessage = event => {
            const message = JSON.parse(event.data);
            if (message.id !== id) return;
            clearTimeout(timer);
            const details = message.result?.exceptionDetails;
            if (message.error || details) reject(Error(details?.exception?.description || JSON.stringify(details || message.error)));
            else resolve(message.result.result.value);
        };
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
}
async function ready(app) {
    for (let i = 0; i < 100; i++) {
        if (await evaluate(isApp => isApp ? window.__rpDataReady && !document.querySelector('.entry-transition')
            : !!window.RPLabMigration && document.readyState === 'complete', app).catch(() => false)) return;
        await wait(250);
    }
    throw Error('Lab page not ready: ' + await evaluate(() => [location.href, document.body.innerText.slice(0, 200)]));
}
async function go(app) {
    await evaluate(file => { location.assign(file); }, app ? 'index.html' : 'lab.html');
    await ready(app);
}
async function start(restart) {
    if (restart) {
        disconnect();
        adb('shell', 'am', 'force-stop', pkg);
    }
    adb('shell', 'am', 'start', '-W', '-n', pkg + '/.MainActivity');
    await connect();
    await ready(false);
    return evaluate(() => RPLab.current());
}
async function checkUpgrade(reportPath) {
    const prior = JSON.parse(readFileSync(reportPath, 'utf8').replace(/^\uFEFF/, ''));
    assert.match(prior.changed?.checksum || '', /^[a-f0-9]{64}$/);
    assert.equal(prior.returned?.checksum, prior.changed.checksum, 'Prior run did not verify the returned copy');
    assert.equal(prior.returned.sqlite, false);
    const pointer = await start(false);
    assert.match(pointer, /^RPHubReturn_[a-f0-9]{32}$/, 'Upgrade must reopen the returned copy');
    // The previous app left the native copy intact. Read every old record through
    // the new protocol, without switching authority away from the returned DB.
    const native = await evaluate(() => RPLab.batch(false, async db => {
        const keys = await db.keys();
        let bytes = 0;
        for (const key of keys) bytes += (await db.getVerified(key)).bytes;
        return { records: keys.length, bytes };
    }));
    assert.deepEqual(native, { records: prior.back.records, bytes: prior.back.bytes });
    await go(true);
    assert.equal(await evaluate(() => RPHubStorage.getMainDb().name), pointer);
    await evaluate(installTimer);
    const returned = await evaluate(verifyAndExport, true);
    assert.equal(returned.sqlite, false);
    assert.equal(returned.checksum, prior.changed.checksum, 'Upgrade changed the previously verified data');
    console.log(JSON.stringify({ upgrade: 'passed', source: 'RPHubReturn', native, priorChecksum: prior.changed.checksum, returned }));
}
async function run() {
    assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
    if (process.argv.length === 4 && process.argv[2] === '--check-upgrade') return checkUpgrade(process.argv[3]);
    assert.equal(process.argv.length, 2, 'Usage: test-android.cjs [--check-upgrade <prior-run.json>]');
    assert.equal(await start(false), 'fresh', 'Only test a fresh, isolated lab');
    const device = await evaluate(() => navigator.userAgent);
    await evaluate(() => RPLabMigration.initialize());
    await go(true);
    const fixture = await evaluate(seed);
    assert.ok(fixture.separateCover && fixture.coverBytes > 65536 && fixture.chatParts >= 3 && fixture.memoryParts >= 2);
    await evaluate(installTimer);
    const { medianMs: idbMedianMs, samples: idbSamples } = await evaluate(measure);
    const original = await evaluate(verifyAndExport, false);
    assert.equal(original.sqlite, false);
    console.error('Web source verified', idbMedianMs);
    await go(false);
    // Suspend between writing the media + pointer and committing that transaction.
    // Force-stop only the isolated lab process; reopening must find neither change.
    await evaluate(() => new Promise((resolve, reject) => {
        RPLab.batch(true, async native => {
            await native.put({ image: 'sample'.repeat(25000) }, '__rp_card_image__:interrupted');
            await RPLab.select('sqlite');
            resolve(true);
            await new Promise(() => {});
        }).catch(reject);
    }));
    assert.equal(await start(true), 'RPHubDB');
    assert.deepEqual(await evaluate(() => RPLab.batch(false, native => native.keys())), []);
    await evaluate(installTimer);
    const forward = await evaluate(migrate, 'forward');
    assert.equal(await start(true), 'sqlite');
    await go(true);
    await evaluate(installTimer);
    const { medianMs: sqliteMedianMs, samples: sqliteSamples } = await evaluate(measure);
    const migrated = await evaluate(verifyAndExport, false);
    assert.equal(migrated.sqlite, true);
    assert.equal(migrated.checksum, original.checksum);
    console.error('SQLite verified', sqliteMedianMs);
    const edits = await evaluate(edit);
    assert.equal(edits.staleChat, 'StorageConflictError');
    assert.equal(edits.staleMemory, 'conflict');
    const changed = await evaluate(verifyAndExport, true);
    assert.notEqual(original.checksum, changed.checksum);
    const media = await evaluate(mediaProbe);
    assert.ok(media.coverBytes > 2 * 1024 * 1024);
    // The completed v8 progress sheet gets Back before the announcement, even when covered.
    assert.equal(await evaluate(() => document.getElementById('app').__vue_app__._container._vnode.component.setupState.backupTask.active), true);
    adb('shell', 'input', 'keyevent', '4');
    for (let n = 0; n < 24; n++) {
        if (await evaluate(() => !document.getElementById('app').__vue_app__._container._vnode.component.setupState.backupTask.active)) break;
        await wait(100);
    }
    const notice = await evaluate(async () => {
        const view = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        if (view.backupTask.active) throw Error('Back did not dismiss the completed export');
        view.showUserSetupModal = false;
        await Vue.nextTick(); // The first-run announcement is opened by the setup watcher.
        view.openAnnouncement();
        await Vue.nextTick();
        return view.showAnnouncement;
    });
    assert.equal(notice, true);
    adb('shell', 'input', 'keyevent', '4');
    for (let n = 0; n < 24; n++) {
        if (await evaluate(() => !document.getElementById('app').__vue_app__._container._vnode.component.setupState.showAnnouncement)) break;
        await wait(100);
    }
    await evaluate(async () => {
        const view = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        if (view.showAnnouncement) throw Error('Back did not close announcement');
        view.currentView = 'characters';
        view.settings.temperature = 0.683;
        view.saveConfigNow();
    });
    adb('shell', 'input', 'keyevent', '4');
    await ready(false);
    const savedOnBack = await evaluate(() => RPLab.batch(false, async db => (await db.get('rp_hub_settings')).temperature));
    assert.equal(savedOnBack, 0.683);
    await evaluate(installTimer);
    const back = await evaluate(migrate, 'back');
    assert.match(await start(true), /^RPHubReturn_[a-f0-9]{32}$/);
    await go(true);
    await evaluate(installTimer);
    const returned = await evaluate(verifyAndExport, true);
    assert.equal(returned.sqlite, false);
    assert.equal(returned.checksum, changed.checksum);
    console.log(JSON.stringify({ device, fixture, idbMedianMs, sqliteMedianMs, forward, back, original, migrated,
        edits, changed, returned, interrupted: 'rolled back', savedOnBack, media, idbSamples, sqliteSamples }));
}
module.exports = { adb, start, go, evaluate, ready, disconnect };
if (require.main === module) run().finally(disconnect).catch(err => { console.error(err); process.exitCode = 1; });
