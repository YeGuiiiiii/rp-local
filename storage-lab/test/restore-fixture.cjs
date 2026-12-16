// Serialized by both Playwright and test-android's evaluate(). Keep the page
// functions self-contained: the real success callback destroys the old page.
// Call without arguments just AFTER export, then with { prepared, expected }
// after a restore. A failed restore must leave the intervening edit intact.
async function inspectFixture(options) {
    if (window !== top || location.origin !== 'https://storage-lab.invalid' || !window.__rpDataReady)
        throw Error('Not a ready lab page');
    const check = (ok, message) => { if (!ok) throw Error(message); };
    const preparing = options === undefined;
    const { prepared, expected } = options || {};
    if (!preparing) check(prepared && ['success', 'failed'].includes(expected), 'Missing expected restore result');
    const view = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
    const panel = view.streamImportPanel;
    if (preparing && panel.isOpen) {
        check(panel.canClose && !view.backupTask.error, 'Previous transfer unfinished or failed');
        panel.close();
        await Vue.nextTick();
    }
    check(!panel.busy && !panel.external && !RPStorageOperations.current(), 'Transfer still active');
    const s = RPHubStorage, db = s.getMainDb();
    const fresh = async () => { await db.idle?.(); db.clearReadCache?.(); };
    await fresh();
    const source = await RPLab.current(), sqlite = !!db.isStorageLab;
    check(source === (sqlite ? 'sqlite' : db.name), 'Lab source and actual main database disagree');
    if (!preparing) check(source === prepared.source && sqlite === prepared.sqlite, 'Restore switched main database');
    const hash = async value => {
        const bytes = new TextEncoder().encode(JSON.stringify(value));
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    };
    const keys = await s.listStorageKeys();
    check(!keys.some(k => k.startsWith('__rp_restore_commit__:')), 'Unexpected pending restore marker');
    check(keys.filter(k => k.startsWith('__rp_card_image__:')).length === 1
        && keys.filter(k => k.startsWith('__rp_card__:')).length === 1, 'Missing or orphaned lab card records');
    // Hash one large pressure record at a time. Never return any payload to CDP.
    const padding = [];
    for (const key of keys.filter(k => k.startsWith('rp_hub_lab_padding_')).sort()) {
        const value = await s.getStoredValue(key.slice('rp_hub_'.length));
        check(value !== undefined, 'Missing padding record');
        padding.push([key, await hash(value)]);
    }
    const paddingCount = padding.length, paddingChecksum = await hash(padding);
    const fork = 'lab__branch__side';
    const directory = await s.readCharacterDirectory();
    check(directory.length === 1 && directory[0].uuid === 'lab', 'Not the isolated U64 fixture');
    const card = await s.readCharacter(directory[0]);
    const rows = await s.getScopedStoredValue('chat', 'lab');
    const branches = await s.getScopedStoredValue('branches', 'lab');
    const side = await s.getScopedStoredValue('chat', fork);
    const { list: memories, revision: mainRevision } = await s.readMemoryState('lab', { migrate: false });
    const { list: sideMemory, revision: sideRevision } = await s.readMemoryState(fork, { migrate: false });
    check(rows.length === 576 && rows[2].id === 'row-2' && branches.branches.length === 2 && side.length === 4
        && memories.length === 3 && sideMemory.length === 1, 'Incomplete U64 fixture');
    const plugin = await s.getStoredValue('lab_plugin');
    const typedPlugin = plugin.date instanceof Date;
    // v8 JSON serializes Date to ISO, omits undefined and explicitly wraps Blob.
    check((typedPlugin ? plugin.date.getTime() === 1700000000000 : plugin.date === new Date(1700000000000).toISOString())
        && Object.hasOwn(plugin, 'optional') === typedPlugin && plugin.optional === undefined, 'Unexpected plugin fields');
    check(plugin.image instanceof Blob && plugin.image.type === 'image/png', 'Plugin binary was not restored');
    const data = new Uint8Array(await plugin.image.arrayBuffer());
    const cover = atob(card.avatar.split(',')[1]);
    check(data.length > 65536 && data.length === cover.length && data.every((b, i) => b === cover.charCodeAt(i)),
        'Plugin binary and card cover differ');
    check((await s.getStoredValue('memory_settings')).memoryApiKey === 'synthetic-redaction-test',
        'Redacted backup replaced local connection data');
    // Same logical digest as test-runtime.cjs, independent of regenerated revisions.
    const digest = history => hash([card, history, branches, side, memories, sideMemory]);
    const checksum = await digest(rows);
    const versions = async () => hash([directory[0].rphubCardRevision, mainRevision, sideRevision,
        (await s.readChatBaseline('rp_hub_chat_lab')).directory]);
    const result = { source, sqlite, checksum, paddingCount, paddingChecksum, typedPlugin };
    if (preparing) {
        rows[2].content = 'lab-restore-' + crypto.randomUUID();
        const sentinelChecksum = await digest(rows);
        await s.setScopedStoredValue('chat', 'lab', rows);
        await fresh();
        check(checksum !== sentinelChecksum && await digest(await s.getScopedStoredValue('chat', 'lab')) === sentinelChecksum,
            'Intervening edit was not saved');
        return { ...result, sentinelChecksum, sentinelVersions: await versions() };
    }
    check(checksum === (expected === 'success' ? prepared.checksum : prepared.sentinelChecksum),
        'Unexpected logical data after ' + expected + ' restore');
    check(paddingCount === prepared.paddingCount && paddingChecksum === prepared.paddingChecksum, 'Padding changed');
    check(typedPlugin === (expected === 'failed' && prepared.typedPlugin), 'Plugin type does not match restore outcome');
    check((await versions() === prepared.sentinelVersions) === (expected === 'failed'), 'Unexpected restore revisions');
    return result;
}

// For fault injection only, export with localData: true and set
// localStorage.setItem('lab-pref', 'incoming') BEFORE creating that backup.
async function restoreFixture({ url, bytes, injectQuota = false }) {
    if (window !== top || location.origin !== 'https://storage-lab.invalid' || !window.__rpDataReady
        || !url || new URL(url, location.href).origin !== location.origin || !Number.isSafeInteger(bytes) || bytes <= 0)
        throw Error('Expected a nonempty, same-origin lab backup');
    const panel = document.getElementById('app').__vue_app__._container._vnode.component.setupState.streamImportPanel;
    if (panel.busy || panel.external || RPStorageOperations.current()) throw Error('Transfer still active');
    if (injectQuota) {
        if (localStorage.getItem('lab-pref') !== 'incoming') throw Error('Export the synthetic preference first');
        localStorage.setItem('lab-pref', 'original');
    }
    // Original 245 backup-list path. It fetches the real file as a stream and
    // transfers ownership to the original worker; no whole-file copy or parser here.
    await panel.startUrl(url, 'fixture.json', bytes);
    await Vue.nextTick();
    if (panel.state.phase !== 'confirm' || panel.state.includeMoments) throw Error('Quick restore not ready');
    const original = window.setTimeout, setItem = Storage.prototype.setItem;
    let quotaHits = 0;
    const began = performance.now();
    try {
        // The real client writes preferences after queueing main-store records,
        // before its commit marker. Allow the rollback to write the old value.
        if (injectQuota) Storage.prototype.setItem = function (key, value) {
            if (this === localStorage && key === 'lab-pref' && value === 'incoming') {
                quotaHits++;
                throw new DOMException('injected quota', 'QuotaExceededError');
            }
            return setItem.call(this, key, value);
        };
        // As in test-stream-import.cjs, hold only the app's successful reload
        // until the driver records the result. No changes to the import itself.
        window.setTimeout = (fn, delay, ...args) => {
            if (delay === 300 && String(fn).includes('clearPatchCacheBeforeReload')) {
                window.__labRestoreReload = fn;
                return 0;
            }
            return original(fn, delay, ...args);
        };
        await panel.quickRestore();
    } finally {
        if (injectQuota) Storage.prototype.setItem = setItem;
        window.setTimeout = original;
    }
    const elapsedMs = Math.round(performance.now() - began);
    const state = panel.state;
    const { phase, committed } = state;
    if (!['success', 'failed', 'recovery'].includes(phase)) throw Error('Restore has no terminal result: ' + phase);
    if (phase === 'success' && (!committed || !window.__labRestoreReload || state.bytes !== bytes))
        throw Error('Restore completion or backup size mismatch');
    if (phase === 'failed' && committed) throw Error('Failed import already committed');
    if (phase !== 'recovery' && RPStorageOperations.current()) throw Error('Import lock not released');
    const category = phase === 'success' ? null : RPStorageOperations.classifyError(state.error);
    const stage = phase === 'success' ? 'complete' : state.summary ? 'apply-data' : 'read-file';
    if (injectQuota && (phase !== 'failed' || committed || stage !== 'apply-data' || category !== 'quota'
        || !state.error.includes('阶段=localStorage-write') || localStorage.getItem('lab-pref') !== 'original' || quotaHits !== 1))
        throw Error(`Expected one pre-commit quota failure: ${phase}, ${stage}, ${category}, hits=${quotaHits}`);
    return { phase, committed, bytes: state.bytes, elapsedMs, category, stage, warning: !!state.storageWarning, quotaHits };
}

function reloadRestore() {
    if (typeof window.__labRestoreReload !== 'function') throw Error('Missing success reload');
    // Do not let a polling driver mistake the departing page for the new one.
    window.__rpDataReady = false;
    setTimeout(window.__labRestoreReload, 0);
}

module.exports = { prepareRestore: inspectFixture, restoreFixture, reloadRestore, verifyRestore: inspectFixture };
