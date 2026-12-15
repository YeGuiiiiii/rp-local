const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const listeners = new Map();
const sandbox = {
    Vue: { ref: value => ({ value }), reactive: value => value,
        computed: read => ({ get value() { return read(); } }), watch() {}, onBeforeUnmount() {} },
    window: { RPThemePacks: { asset: () => '' },
        addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener() {} },
};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../web/assets/js/stream-import-ui.js'), 'utf8'), sandbox);
const task = {};
const panel = sandbox.window.RPStreamImportPanel.setup({ task });
const unload = () => {
    const event = { prevented: false, preventDefault() { this.prevented = true; } };
    listeners.get('beforeunload')(event);
    return event.prevented;
};
panel.state.phase = 'reading';
assert.equal(unload(), true, 'Browser navigation must still protect an unfinished import');
panel.state.phase = 'success';
assert.equal(unload(), false, 'A completed import must reload without asking to leave');
panel.state.phase = 'idle';
Object.assign(task, { active: true, locked: true, percent: 100 });
assert.equal(unload(), false, 'A completed ZIP import must reload without asking to leave');
Object.assign(task, { active: false, locked: false });
sandbox.window.AndroidBridge = { isNativeApp: () => true };
panel.state.phase = 'ready';
assert.equal(unload(), false, 'The Android app protects Back itself; native return must not open a leave dialog');
assert.equal(panel.handleBack(), true, 'Android Back must still be handled during confirmation');
assert.equal(panel.state.phase, 'ready', 'Android Back must not discard the prepared backup');
console.log('Import reload and Android return avoid the leave dialog; browser navigation and Back stay protected.');

const path = require('node:path');
const root = path.resolve(__dirname, '..');
const storageSource = fs.readFileSync(path.join(root, 'web/assets/js/storage-operations.js'), 'utf8');
const importSource = fs.readFileSync(path.join(root, 'web/assets/js/stream-import-ui.js'), 'utf8');

function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

function createRaceFixture(workerModes) {
    const stored = new Map();
    const cleanupIds = [];
    const cleanedIds = [];
    const oldCleanup = deferred();
    const workers = [];
    let generatedId = 0;
    const localStorage = {
        getItem: key => stored.has(key) ? stored.get(key) : null,
        setItem: (key, value) => stored.set(key, String(value)),
        removeItem: key => stored.delete(key),
    };
    const importApi = {
        profiles: [],
        profile: id => ({ id: id || 'light', unitBytes: 1024, chunkBytes: 256 }),
        database: async () => ({ close() {} }),
        removeSession: async (_db, id) => {
            cleanupIds.push(id);
            if (cleanupIds.length === 1) await oldCleanup.promise;
            cleanedIds.push(id);
        },
    };
    class FakeWorker {
        constructor() {
            this.mode = workerModes[workers.length] || 'hang';
            workers.push(this);
            setImmediate(() => this.onmessage?.({ data: { type: 'ready' } }));
        }
        postMessage(message) {
            if (message?.type !== 'import') return;
            this.sessionId = message.id;
            if (this.mode !== 'fail') return;
            setImmediate(() => this.onmessage?.({ data: {
                type: 'failed', message: 'Injected import read failure', part: 1,
            } }));
        }
        terminate() {}
    }
    const window = {
        RPThemePacks: { asset: () => '' },
        RPStreamImport: importApi,
        addEventListener() {},
        removeEventListener() {},
        location: { reload() {} },
    };
    const sandbox = {
        window,
        Vue: {
            ref: value => ({ value }), reactive: value => value,
            computed: read => ({ get value() { return read(); } }),
            watch() {}, onBeforeUnmount() {},
        },
        RPStreamImport: importApi,
        localStorage,
        navigator: { deviceMemory: 4, storage: { estimate: async () => ({ quota: 1024 ** 3, usage: 0 }) } },
        performance: require('node:perf_hooks').performance,
        crypto: { getRandomValues: bytes => bytes.fill(++generatedId) },
        Worker: FakeWorker,
        Blob,
        AbortController,
        URL: { createObjectURL: () => 'blob:test-worker', revokeObjectURL() {} },
        fetch: async url => String(url).startsWith('assets/js/stream-import-worker.js')
            ? { ok: true, text: async () => '' }
            : { ok: true, body: {} },
        setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
        console,
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(storageSource, context);
    vm.runInContext(importSource, context);
    const panel = window.RPStreamImportPanel.setup({
        task: { active: false }, profile: 'light', prepare: async () => {}, decode: value => value,
    });
    return { panel, operations: window.RPStorageOperations, cleanupIds, cleanedIds, oldCleanup, workers };
}

async function waitFor(predicate, message) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (predicate()) return;
        await new Promise(resolve => setImmediate(resolve));
    }
    assert.fail(message);
}

async function startImport(panel, name) {
    await panel.start({ target: { value: name, files: [{
        url: 'https://fixture.invalid/' + name, name, size: 128,
    }] } });
    return { completion: panel.quickRestore() };
}

async function verifyDelayedCleanupDoesNotReleaseRetry(firstAction) {
    const fixture = createRaceFixture(firstAction === 'fail' ? ['fail', 'hang'] : ['hang', 'hang']);
    const { panel, operations, cleanupIds, cleanedIds, oldCleanup, workers } = fixture;
    const { completion: firstRun } = await startImport(panel, firstAction + '-first.json');
    await waitFor(() => workers[0]?.sessionId, firstAction + ': first worker received its session');

    let firstCancel;
    if (firstAction === 'cancel') firstCancel = panel.cancel();
    await firstRun;
    await waitFor(() => cleanupIds.length === 1, firstAction + ': old staging cleanup started');
    const oldSessionId = cleanupIds[0];

    const { completion: retry } = await startImport(panel, firstAction + '-retry.json');
    await waitFor(() => workers[1]?.sessionId && panel.state.phase === 'reading',
        firstAction + ': retry is reading (workers=' + workers.length + ', phase=' + panel.state.phase
        + ', error=' + panel.state.error + ', lock=' + JSON.stringify(operations.current()) + ')');
    assert.equal(operations.current()?.kind, 'import', firstAction + ': retry owns the import lock');
    assert.equal(operations.tryAcquire('export'), null, firstAction + ': another storage operation stays blocked');

    oldCleanup.resolve();
    if (firstCancel) await firstCancel;
    await waitFor(() => cleanedIds.includes(oldSessionId), firstAction + ': old cleanup settled');
    assert.notEqual(panel.state.phase, 'failed', firstAction + ': retry has not been replaced by old work');
    assert.equal(operations.current()?.kind, 'import', firstAction + ': old cleanup cannot release the retry lock');
    assert.equal(operations.tryAcquire('compact'), null, firstAction + ': retry still excludes compaction');
    assert.notEqual(workers[1], workers[0], firstAction + ': retry has its own worker');
    assert.notEqual(oldSessionId, undefined, firstAction + ': the old session was staged');
    assert.notEqual(workers[1].sessionId, oldSessionId, firstAction + ': retry has its own session');

    await panel.cancel();
    await retry;
    assert.equal(panel.state.phase, 'cancelled', firstAction + ': retry can be cancelled');
    assert.equal(cleanupIds[1], workers[1].sessionId, firstAction + ': retry cleanup uses its session id');
    assert.notEqual(cleanupIds[1], oldSessionId, firstAction + ': retry cleanup targets its own session');
    assert.equal(operations.current(), null, firstAction + ': cancelling retry releases its own lock');
}

Promise.resolve()
    .then(() => verifyDelayedCleanupDoesNotReleaseRetry('fail'))
    .then(() => verifyDelayedCleanupDoesNotReleaseRetry('cancel'))
    .then(() => console.log('Delayed failure/cancel cleanup cannot release a fast retry; the retry remains locked and cancellable.'))
    .catch(error => { console.error(error); process.exitCode = 1; });
