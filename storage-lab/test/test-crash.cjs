// Run after compiling Store.java and SqliteHarness.java; see ../README.md.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');

function open(root) {
    const classpath = process.env.RPLAB_CLASSPATH;
    if (!classpath) throw Error('Set RPLAB_CLASSPATH to the compiled classes and test JARs');
    const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
    const child = spawn(java, [`-Djava.io.tmpdir=${os.tmpdir()}`, '-cp', classpath,
        'com.rphub.local.storage_lab.SqliteHarness', path.resolve(root)], { windowsHide: true });
    const pending = [];
    let error, stderr = '';
    function fail(e) {
        error ??= e;
        for (const op of pending.splice(0)) op.reject(error);
    }
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stderr.setEncoding('utf8').on('data', text => { stderr = (stderr + text).slice(-4096); });
    const exit = new Promise(resolve => child.once('close', (code, signal) => {
        fail(Error(`JVM exit ${code ?? signal}: ${stderr}`));
        resolve(code);
    }));
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
        const op = pending.shift();
        if (!op) return fail(Error('Unsolicited harness reply'));
        try {
            const reply = JSON.parse(line);
            if (reply.error) throw Error(reply.error);
            op.resolve(reply.value);
        } catch (e) { op.reject(e); }
    });
    return {
        call(request) {
            return new Promise((resolve, reject) => {
                if (error) return reject(error);
                const line = JSON.stringify(request) + '\n';
                pending.push({ resolve, reject });
                child.stdin.write(line);
            });
        },
        async close() {
            child.stdin.end();
            if ((await exit) !== 0) throw error;
        },
        async kill() {
            if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
            await exit;
        }
    };
}
module.exports = { open };

const chunk = 49152;
const windowBytes = 4 * chunk;
const chat = 'rp_hub_chat_测试🌿';
const image = '__rp_card_image__:测试🌿';
const extra = 'rp_hub_chat_extra';
const digest = data => createHash('sha256').update(data).digest('hex');
const begin = db => db.call({ op: 'begin', write: true });

async function legacyPut(db, key, data) {
    await db.call({ op: 'put', key, bytes: data.length });
    for (let i = 0; i < data.length; i += chunk) {
        await db.call({ op: 'append', data: data.subarray(i, i + chunk).toString('base64') });
    }
    const meta = await db.call({ op: 'seal' });
    assert.equal(meta.bytes, data.length);
    assert.equal(meta.sha256, digest(data));
}

function writeWindow(key, value, offset) {
    const frame = value.subarray(offset, offset + windowBytes);
    const request = { op: 'writeWindow', key, bytes: value.length, offset };
    return key === chat ? { ...request, data: frame.toString('utf8') }
        : { ...request, base64: true, data: frame.toString('base64') };
}

async function put(db, key, value) {
    for (let offset = 0; offset < value.length; offset += windowBytes) {
        const reply = await db.call(writeWindow(key, value, offset));
        if (offset + windowBytes < value.length) assert.equal(reply, null);
        else assert.deepEqual(reply, { bytes: value.length, sha256: digest(value) });
    }
}

async function check(db, pair) {
    assert.equal(await db.call({ op: 'test.check' }), 'ok');
    await db.call({ op: 'begin', write: false });
    const keys = [];
    while (true) {
        const page = await db.call({ op: 'keys', after: keys.at(-1) ?? null });
        if (!page.length) break;
        keys.push(...page);
        assert.ok(keys.length <= pair.size);
    }
    assert.deepEqual(keys.sort(), [...pair.keys()].sort());
    for (const [key, expected] of pair) {
        const meta = await db.call({ op: 'get', key });
        assert.equal(meta.bytes, expected.length);
        assert.equal(meta.sha256, digest(expected));
        for (let i = 0; i < expected.length;) {
            const bytes = Buffer.from(await db.call({ op: 'read' }), 'base64');
            assert.ok(bytes.length && bytes.length <= chunk);
            assert.ok(bytes.equals(expected.subarray(i, i + bytes.length)), `invalid content for ${key}`);
            i += bytes.length;
        }
    }
    await db.call({ op: 'commit' });
}

async function readBatch(db, items, version) {
    const raw = await db.call(items ? { op: 'readBatch', items, version } : { op: 'readMore' });
    const split = raw.indexOf('\n');
    assert.ok(raw.startsWith('!') && split > 1);
    const header = JSON.parse(raw.slice(1, split));
    assert.ok(typeof header.version === 'string' && header.version);
    if (version !== undefined) assert.equal(header.version, version);
    return { ...header, text: raw.slice(split + 1) };
}

async function checkFastReads(db, sqlite, pair, changedChat) {
    const { DatabaseSync } = require('node:sqlite');
    const hits = [image, extra].map(key => ({ key, known: digest(pair.get(key)) }));
    const first = await readBatch(db, hits);
    assert.equal(first.text, '');
    assert.deepEqual(first.items, hits.map(({ key, known }) => ({ same: true, sha256: known, bytes: pair.get(key).length })));
    const original = await readBatch(db, [{ key: chat }], first.version);
    assert.ok(Buffer.from(original.text).equals(pair.get(chat)));

    // A local commit changes the snapshot even though SQLite's data_version ignores our own writes.
    await begin(db);
    await put(db, chat, changedChat);
    await db.call({ op: 'commit' });
    await assert.rejects(readBatch(db, hits, first.version), /Read snapshot changed/);
    const changed = await readBatch(db, [{ key: chat, known: digest(pair.get(chat)) }]);
    assert.ok(Buffer.from(changed.text).equals(changedChat));

    // Restore valid bytes via another connection, without reopening the JVM or changing its write counter.
    const external = new DatabaseSync(sqlite);
    try {
        external.exec('BEGIN IMMEDIATE');
        assert.equal(external.prepare('UPDATE parts SET payload=? WHERE k=? AND i=0').run(pair.get(chat), chat).changes, 1);
        assert.equal(external.prepare('UPDATE records SET n=?,sha=? WHERE k=?').run(pair.get(chat).length, digest(pair.get(chat)), chat).changes, 1);
        external.exec('COMMIT');
    } finally { external.close(); }
    await assert.rejects(readBatch(db, hits, changed.version), /Read snapshot changed/);

    // Four full fragments alone are not evidence that the claimed 2 GiB exists.
    // Reject the catalog before the first reply can cause a matching JS allocation.
    const badSize = new DatabaseSync(sqlite);
    try {
        const setLength = badSize.prepare('UPDATE records SET n=? WHERE k=?');
        assert.equal(setLength.run(0x7fffffff, extra).changes, 1);
        await assert.rejects(readBatch(db, [{ key: extra }]), /Invalid record extent/);
        assert.equal(setLength.run(pair.get(extra).length, extra).changes, 1);
    } finally { badSize.close(); }

    // Leave a large value unfinished after readMore, then cancel. Neither its buffered
    // fragments nor its transaction may leak into a fresh read on the same connection.
    const items = [{ key: chat }, { key: extra }];
    const firstWindow = await readBatch(db, items);
    const secondWindow = await readBatch(db, null, firstWindow.version);
    const expected = Buffer.concat([pair.get(chat), pair.get(extra)]);
    const prefix = Buffer.from(firstWindow.text + secondWindow.text);
    assert.ok(prefix.length > pair.get(chat).length && prefix.length < expected.length);
    assert.ok(prefix.equals(expected.subarray(0, prefix.length)));
    await db.call({ op: 'rollback' });
    const retry = await readBatch(db, items);
    let text = retry.text;
    while (Buffer.byteLength(text) < expected.length) {
        const more = await readBatch(db, null, retry.version);
        assert.ok(more.text.length);
        assert.equal(more.items[0].sha256, digest(pair.get(extra)));
        text += more.text;
    }
    assert.ok(Buffer.from(text).equals(expected));
    await check(db, pair);
}

async function main() {
    const { DatabaseSync } = require('node:sqlite');
    const root = fs.mkdtempSync(path.join(process.argv[2] || os.tmpdir(), 'crash-'));
    const sqlite = path.join(root, 'lab.db');
    const sample = n => new Map([[image, Buffer.alloc(windowBytes * 2 + 1, n)],
        [chat, Buffer.from(JSON.stringify([{ text: '角色台词', extra: { n, avatar: image } }]))]]);
    const old = sample(1), next = sample(2);
    let db = open(root);
    const stage = async (pair, write = put) => {
        await begin(db);
        for (const [key, value] of pair) await write(db, key, value);
    };
    try {
        await begin(db);
        await db.call({ op: 'select', source: 'RPHubDB' });
        await db.call({ op: 'commit' });
        await stage(old, legacyPut);
        await db.call({ op: 'select', source: 'sqlite' });
        await db.call({ op: 'commit' });
        await check(db, old);

        // The original per-frame protocol still rolls back an interrupted media replacement.
        await begin(db);
        await legacyPut(db, chat, next.get(chat));
        await db.call({ op: 'put', key: image, bytes: next.get(image).length });
        await db.call({ op: 'append', data: next.get(image).subarray(0, chunk).toString('base64') });
        await db.kill();
        db = open(root);
        await check(db, old);

        // Roll back the preceding UTF-8 record too if a valid second payload has a bad offset.
        const startReplacement = async () => {
            await begin(db);
            await put(db, chat, next.get(chat));
            assert.equal(await db.call(writeWindow(image, next.get(image), 0)), null);
        };
        const second = writeWindow(image, next.get(image), windowBytes);
        await startReplacement();
        await assert.rejects(db.call({ ...second, offset: windowBytes - 1 }), /Invalid write position/);
        await check(db, old);

        // The second full window was accepted, but the last byte and commit never arrive.
        await startReplacement();
        assert.equal(await db.call(second), null);
        await db.kill();
        db = open(root);
        await check(db, old);

        // JVM halts without finally/close, immediately before or after SQLite COMMIT.
        for (const [point, code, expected] of [['before', 81, old], ['after', 82, next]]) {
            await stage(next);
            await db.call({ op: 'test.haltAtCommit', point });
            await assert.rejects(db.call({ op: 'commit' }), new RegExp(`JVM exit ${code}:`));
            db = open(root);
            await check(db, expected);
        }

        // A concurrent reader in rollback journal mode lets staging succeed but blocks COMMIT.
        const reader = new DatabaseSync(sqlite, { readOnly: true });
        try {
            reader.exec('BEGIN; SELECT count(*) FROM records');
            await stage(old);
            await assert.rejects(db.call({ op: 'commit' }), /SQLITE_BUSY/);
        } finally { reader.close(); }
        await check(db, next);

        // Trigger a real SQLite write error, never fill a host volume. The retry uses the same connection.
        const limit = await db.call({ op: 'test.limit', enabled: true });
        const replacement = sample(3);
        const large = Buffer.alloc(chunk * 9 + 29, 83); // Requires at least two readMore calls.
        const writeLarge = async () => {
            await stage(replacement);
            await put(db, extra, large);
            await db.call({ op: 'commit' });
        };
        await assert.rejects(writeLarge(), /SQLITE_FULL/);
        await check(db, next);
        assert.ok(await db.call({ op: 'test.limit', enabled: false }) > limit);
        await writeLarge();
        await db.close();
        db = open(root);
        replacement.set(extra, large);
        await check(db, replacement);
        await checkFastReads(db, sqlite, replacement, old.get(chat));
        await db.close();

        // Mutate only the process-created fixtures, without changing lengths or the SHA-256 records.
        const damage = new DatabaseSync(sqlite);
        try {
            const { file } = damage.prepare('SELECT file FROM records WHERE k=?').get(image);
            assert.match(file, /^[a-f0-9]{32}\.blob$/);
            const location = path.join(root, 'media', file);
            const bytes = fs.readFileSync(location);
            assert.ok(bytes.equals(replacement.get(image)));
            bytes[Math.floor(bytes.length / 2)] ^= 1;
            fs.writeFileSync(location, bytes);
            const { payload } = damage.prepare('SELECT payload FROM parts WHERE k=? AND i=2').get(extra);
            payload[Math.floor(payload.length / 2)] ^= 1;
            assert.equal(damage.prepare('UPDATE parts SET payload=? WHERE k=? AND i=2').run(payload, extra).changes, 1);
        } finally { damage.close(); }
        db = open(root);
        for (const key of [image, extra]) {
            await assert.rejects(readBatch(db, [{ key, known: digest(replacement.get(key)) }]), /Checksum mismatch/);
            await db.call({ op: 'begin', write: false });
            const meta = await db.call({ op: 'get', key });
            assert.equal(meta.bytes, replacement.get(key).length);
            await assert.rejects(async () => {
                for (let i = 0; i < meta.bytes; i += chunk) await db.call({ op: 'read' });
            }, /Checksum mismatch/);
        }
        // Corruption in a bad row must not poison the connection or an intact row.
        await db.call({ op: 'begin', write: false });
        await db.call({ op: 'get', key: chat });
        assert.ok(Buffer.from(await db.call({ op: 'read' }), 'base64').equals(replacement.get(chat)));
        await db.call({ op: 'commit' });
        await db.close();
        // Verify losing the catalog cannot cause a sweep of the remaining media.
        const detached = fs.mkdtempSync(path.join(root, 'missing-'));
        const catalog = fs.mkdtempSync(path.join(root, 'catalog-'));
        for (const dir of [detached, catalog]) {
            const media = path.join(dir, 'media');
            fs.cpSync(path.join(root, 'media'), media, { recursive: true });
            const names = fs.readdirSync(media);
            assert.equal(names.filter(name => name.endsWith('.blob')).length, 1);
            if (dir === catalog) {
                const copy = path.join(dir, 'lab.db');
                fs.copyFileSync(sqlite, copy);
                const broken = new DatabaseSync(copy);
                try { broken.exec('DROP TABLE records'); } finally { broken.close(); }
            }
            db = open(dir);
            await assert.rejects(begin(db), /media preserved/);
            assert.deepEqual(fs.readdirSync(media), names);
            for (const name of names)
                assert.deepEqual(fs.readFileSync(path.join(media, name)), fs.readFileSync(path.join(root, 'media', name)));
        }
        console.log(JSON.stringify({ root, limit, midFileKill: 'old', beforeCommit: 'old',
            protocol: 'writeWindow', badOffset: 'rolled back', legacyMidFileKill: 'old',
            afterCommitWithoutReply: 'new', SQLITE_BUSY: 'old', SQLITE_FULL: 'old', retry: 'new',
            known: 'verified', staleLocal: 'rejected', staleExternal: 'rejected', readMoreAfterCancel: 'ok',
            bogusSize: 'rejected before first window', corruptMedia: 'rejected', corruptPart: 'rejected', intact: 'ok',
            databaseLost: 'preserved', catalogLost: 'preserved' }));
    } finally { await db.kill(); }
}

if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
