const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.resolve(__dirname, '../web/assets/js/storage-operations.js'), 'utf8');
const MiB = 1048576;
const make = ({ bridge, estimate } = {}) => {
    const sandbox = { window: { RPLocalFiles: bridge }, navigator: { storage: estimate ? { estimate } : {} }, Date, console, setTimeout, clearTimeout };
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    return sandbox.window.RPStorageOperations;
};
const plain = value => JSON.parse(JSON.stringify(value));
(async () => {
    const s = make();
    assert.equal(s.current(), null);
    assert.throws(() => s.tryAcquire('anything'), /Unknown storage operation/);
    assert.throws(() => s.tryAcquire('__proto__'), /Unknown storage operation/);
    const first = s.tryAcquire('health');
    assert.ok(first);
    assert.equal(s.tryAcquire('export'), null, 'concurrent heavy operations must not acquire');
    assert.ok(s.busyMessage().includes('数据体检'));
    assert.equal(s.release({ ...first }), false, 'copied token must not unlock its owner');
    const snapshotCurrent = s.current(); snapshotCurrent.kind = 'export';
    assert.equal(s.current().kind, 'health', 'current returns a detached view');
    assert.equal(s.release(first), true);
    const second = s.tryAcquire('export');
    assert.equal(s.release(first), false, 'stale finally must not unlock a later owner');
    assert.equal(s.release(second), true);
    assert.equal(s.busyMessage(), '');
    assert.equal((await s.readSpace()).native, null, 'old bridge remains supported');
    const nativeInfo = { schema: 1, volumes: {
        database: { known: true, availableBytes: 700 * MiB, totalBytes: 10000 * MiB, path: '/must/not/leak' },
        mirror: { known: true, availableBytes: 500 * MiB, totalBytes: 10000 * MiB },
        downloads: { known: true, availableBytes: 100 * MiB, totalBytes: 10000 * MiB },
        appBackups: { known: true, availableBytes: 500 * MiB, totalBytes: 10000 * MiB }
    }, targets: { downloads: 'downloads', appBackups: 'appBackups', folder: 'downloads', picker: 'database' } };
    const withSpace = make({ bridge: {
        storageInfo: () => JSON.stringify({ ok: true, value: nativeInfo }),
        runtimeInfo: () => JSON.stringify({ ok: true, value: { version: '2.9.243-S', android: '15',
            webView: 'com.google.android.webview 143.0.7499.52', packageName: 'private-user-package' } }) },
        estimate: async () => ({ quota: 1000 * MiB, usage: 200 * MiB }) });
    const space = await withSpace.readSpace();
    assert.equal(space.native.targets.folder, null, 'never infer SAF capacity from a local volume');
    assert.equal(space.native.targets.picker, null);
    assert.equal(space.quota.availableBytes, 800 * MiB);
    assert.equal(space.runtime.appVersion, '2.9.243-S');
    assert.equal(space.runtime.webViewVersion, '143.0.7499.52');
    assert.equal(JSON.stringify(space).includes('/must/not/leak'), false);
    assert.equal(JSON.stringify(space).includes('private-user-package'), false);
    let budget = withSpace.assessSpace({ operation: 'export', target: 'downloads', outputBytes: 90 * MiB, snapshot: space });
    assert.equal(budget.status, 'low', 'new output plus reserve can exhaust the target');
    assert.equal(budget.neededBytes, 106 * MiB);
    budget = withSpace.assessSpace({ operation: 'export', target: 'appBackups', outputBytes: 200 * MiB, snapshot: space });
    assert.equal(budget.status, 'ok');
    assert.equal(budget.neededBytes, 216 * MiB, 'do not count existing live data a second time');
    budget = withSpace.assessSpace({ operation: 'export', target: 'downloads', snapshot: space });
    assert.equal(budget.status, 'unknown', 'missing output size is not zero');
    budget = withSpace.assessSpace({ operation: 'export', target: 'picker', outputBytes: MiB, snapshot: space });
    assert.equal(budget.status, 'unknown');
    assert.ok(budget.message.includes('无法可靠查询'));
    const unknownDownloadVolume = plain(space);
    unknownDownloadVolume.native.targets.downloads = null;
    budget = withSpace.assessSpace({ operation: 'export', target: 'downloads', outputBytes: MiB, snapshot: unknownDownloadVolume });
    assert.equal(budget.status, 'unknown', 'synthetic MediaStore targets must not inherit primary disk capacity');
    assert.equal(budget.availableBytes, null);
    assert.ok(budget.message.includes('无法可靠查询'));
    budget = withSpace.assessSpace({ operation: 'import', inputBytes: 200 * MiB, snapshot: space });
    assert.equal(budget.status, 'low');
    assert.equal(budget.neededBytes, 616 * MiB);
    assert.equal(budget.source, 'mirror');
    budget = withSpace.assessSpace({ operation: 'compact', inputBytes: 750 * MiB, snapshot: space });
    assert.equal(budget.status, 'low');
    assert.equal(budget.neededBytes, 766 * MiB);
    const malformed = make({ bridge: { storageInfo: () => '{oops' }, estimate: async () => { throw Error('denied'); } });
    assert.deepEqual(plain(await malformed.readSpace()).native, null);
    const invalid = { native: { schema: 1, volumes: { downloads: { known: true, availableBytes: NaN, totalBytes: Infinity } } } };
    assert.equal(s.assessSpace({ operation: 'export', outputBytes: 20, snapshot: invalid }).status, 'unknown');
    assert.equal(s.assessSpace({ operation: 'export', outputBytes: Number.MAX_SAFE_INTEGER, snapshot: space }).status, 'unknown');
    assert.equal(s.classifyError({ name: 'QuotaExceededError', message: 'secret-sk-key' }), 'quota');
    assert.match(s.formatError({ name: 'QuotaExceededError' }), /浏览器存储配额不足/);
    assert.match(s.formatError(Error('ENOSPC')), /磁盘已满/);
    assert.equal(s.classifyError(Error('手机可用存储空间不足或浏览器数据库底层无法打开')), 'database');
    assert.equal(s.classifyError(Error('写入暂存库超时（可能是设备存储空间不足）')), 'unknown');
    const stalled = make({ estimate: () => new Promise(() => {}) });
    assert.equal((await stalled.readSpace()).quota, null, 'stalled WebView quota service cannot block read-only backup');
    assert.ok(s.formatError({ name: 'AbortError' }).includes('事务已中止'));
    assert.ok(!s.formatError(Error('secret-sk-key')).includes('secret-sk-key'));
    const diagnostic = s.recordFailure({ name: 'AbortError', message: 'secret-sk-key\nprivate card',
        cause: { name: 'secret-key-name', message: '/private/path' } }, {
        operation: 'health', stage: 'scan-chat', kind: 'chat', part: 3, snapshot: space,
        key: 'rp_hub_chat_PRIVATE_CARD', content: 'do not record'
    });
    assert.equal(diagnostic.stage, 'scan-chat');
    assert.equal(diagnostic.name, 'AbortError');
    assert.equal(diagnostic.cause, 'Error');
    assert.equal(diagnostic.part, 3);
    assert.equal(diagnostic.space.native.volumes.database.availableBytes, 700 * MiB);
    assert.equal(diagnostic.runtime.webViewVersion, '143.0.7499.52');
    const serialized = JSON.stringify(diagnostic);
    for (const secret of ['secret', 'PRIVATE_CARD', '/private/path', '/must/not/leak', 'do not record'])
        assert.equal(serialized.includes(secret), false, 'diagnostics must exclude arbitrary user data');
    diagnostic.stage = 'mutated';
    assert.equal(s.diagnostics()[0].stage, 'scan-chat');
    const bad = s.recordFailure({ name: '/private/error' }, { operation: 'secret-key', stage: '/private/path', kind: 'card-name', part: -1 });
    assert.equal(bad.operation, 'unknown'); assert.equal(bad.stage, 'unknown'); assert.equal(bad.kind, 'unknown');
    let free = 35 * MiB;
    const session = { token: 'secret-token', bridge: { backupOutputInfo: token => JSON.stringify({
        target: 'picker', availableBytes: free, uri: 'private-location', token }) } };
    const opened = await withSpace.readSpace(session);
    assert.deepEqual(plain(opened.output), { target: 'picker', availableBytes: free });
    const realTarget = withSpace.assessSpace({ operation: 'export', target: 'downloads', outputBytes: 20 * MiB, snapshot: opened });
    assert.equal(realTarget.availableBytes, free);
    assert.equal(realTarget.status, 'low', 'actual file volume overrides the initially requested location');
    free = 0;
    const owner = withSpace.tryAcquire('export');
    const capture = withSpace.captureFailure(Error('ENOSPC private-location'), { operation: 'export', target: 'picker',
        snapshot: opened, progressBytes: 311, totalBytes: Number.MAX_SAFE_INTEGER + 1 }, session);
    session.token = ''; free = 10 * MiB;
    withSpace.release(owner);
    await capture;
    const record = withSpace.diagnostics().at(-1);
    assert.equal(record.active, 'export');
    assert.equal(record.beforeSpace.output.availableBytes, 35 * MiB);
    assert.equal(record.space.output.availableBytes, 0, 'sample before abort reclaims space');
    assert.equal(record.progressBytes, 311); assert.equal(record.totalBytes, null);
    assert.doesNotMatch(JSON.stringify(record), /secret-token|private-location/);
    assert.equal(s.readOutput({ token: 'a', bridge: { backupOutputInfo: () => '{' } }), null);
    assert.equal(s.readOutput({ token: 'a', bridge: { backupOutputInfo: () => { throw Error('provider unavailable'); } } }), null);
    const unknown = { ...space, output: { target: 'folder', availableBytes: null } };
    assert.equal(s.assessSpace({ operation: 'backup', target: 'appBackups', outputBytes: MiB, snapshot: unknown }).status, 'unknown');
    const invalidFields = s.recordFailure(Error('x'), { target: 'secret-key', progressBytes: -3, totalBytes: '5',
        snapshot: { output: { target: '/private/path', availableBytes: -7 } } });
    assert.equal(invalidFields.target, 'unknown'); assert.equal(invalidFields.space.output, null);
    assert.equal(invalidFields.progressBytes, null); assert.equal(invalidFields.totalBytes, null);
    for (let i = 0; i < 25; i++) s.recordFailure(Error('private'), { operation: 'export', stage: 'write-output' });
    assert.equal(s.diagnostics().length, 20, 'diagnostics are bounded and stay in memory');
    console.log('PASS: operation ownership, physical/quota budgets, unknown providers, old bridges and private diagnostics');
})().catch(error => { console.error(error); process.exitCode = 1; });
