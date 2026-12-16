(function () {
    'use strict';
    const { browser, batch, source, select } = RPLab;
    const ensure = (ok, text) => { if (!ok) throw Error(text); };
    const mismatch = '记录内容在复制时改变或回读校验失败';

    // The native session verifies the actual bytes on the wire in both directions.
    // Retain only its receipt, never an encoded buffer or a value between passes.
    async function transfer(from, to, key) {
        if (to.putEncoded) return to.putEncoded(await RPLabStore.encode(await from.get(key)), key);
        const record = await from.getVerified(key);
        ensure(record, mismatch);
        await to.put(record.value, key);
        return { bytes: record.bytes, sha256: record.sha256 };
    }

    async function readBack(store, key, expected) {
        const record = store.getVerified ? await store.getVerified(key) : { value: await store.get(key) };
        ensure(record, mismatch);
        // Check the reconstructed value as well: verified transport bytes alone cannot
        // detect a lossy decode, or a type change after IndexedDB structured cloning.
        const bytes = await RPLabStore.encode(record.value);
        if (expected || store.getVerified) {
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
            const sha256 = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
            if (store.getVerified) ensure(record.bytes === bytes.length && record.sha256 === sha256, mismatch);
            if (expected) ensure(expected.bytes === bytes.length && expected.sha256 === sha256, mismatch);
        }
        return { value: record.value, bytes: bytes.length };
    }
    function browserRecords(db) {
        function request(write, run) {
            return new Promise((resolve, reject) => {
                const tx = db.transaction('store', write ? 'readwrite' : 'readonly', { durability: 'strict' });
                const req = run(tx.objectStore('store'));
                tx.oncomplete = () => resolve(req.result);
                tx.onabort = () => reject(tx.error || Error('副本操作中止'));
            });
        }
        return {
            async get(key) {
                // A missing entry and a present entry containing undefined are different.
                const rows = await request(false, store => store.getAll(key, 1));
                ensure(rows.length === 1, mismatch);
                return rows[0];
            },
            keys: () => request(false, store => store.getAllKeys()),
            put: (value, key) => request(true, store => store.add(value, key))
        };
    }

    // Check actual references in addition to comparing opaque values. A perfect copy of
    // an already truncated archive must not be promoted as a successful recovery.
    async function validate(get, keys, check = () => {}) {
        // Visit referenced records during read-back; never retain the chunk bodies.
        const remaining = new Set(keys), owners = new Set();
        const memories = new Set(keys.filter(key => key.startsWith('rp_hub_classic_memories_')));
        const read = key => remaining.delete(key) ? get(key) : undefined;
        async function checkLibrary() {
            const library = await read('rp_hub_characters');
            if (Array.isArray(library)) return;
            ensure(library?.rphubCardLibrary === 1 && Array.isArray(library.cards), '角色目录损坏');
            const ids = new Set();
            for (const stub of library.cards) {
                check();
                ensure(stub?.uuid && !ids.has(stub.uuid), '角色目录缺少编号或编号重复');
                ids.add(stub.uuid);
                const suffix = (stub.rphubCardRevision ? stub.rphubCardRevision + ':' : '') + stub.uuid;
                const body = await read('__rp_card__:' + suffix);
                ensure(body?.uuid === stub.uuid && !body.rphubCardStub, '角色卡正文缺失');
                if (body.avatar?.rphubCardImage === 1) {
                    const cover = await read('__rp_card_image__:' + suffix);
                    ensure(cover?.uuid === stub.uuid && typeof cover.avatar === 'string' && cover.avatar.length, '角色卡封面缺失');
                }
            }
        }
        if (remaining.has('rp_hub_characters')) await checkLibrary();
        for (const key of keys) {
            if (key.startsWith('rp_hub_b1_memory_state_')) {
                const meta = await read(key);
                const body = key.replace('rp_hub_b1_memory_state_', 'rp_hub_classic_memories_');
                ensure(meta?.schema === 1 && /^[a-f0-9]{32}$/.test(meta.revision) && typeof meta.deleted === 'boolean'
                    && memories.has(body) !== meta.deleted, '记忆版本与正文不匹配');
            }
            const chat = key.startsWith('rp_hub_chat_');
            if (!chat && !key.startsWith('rp_hub_classic_memories_')) continue;
            const dir = await read(key);
            if (Array.isArray(dir)) continue;
            ensure(dir?.[chat ? 'rphubChat' : 'rphubMemory'] === 1 && /^[0-9a-f]{32}$/.test(dir.revision)
                && Number.isSafeInteger(dir.parts) && dir.parts >= 1 && dir.parts <= keys.length
                && Number.isSafeInteger(dir.length) && dir.length > 0, '聊天或记忆目录不完整');
            // 245 rewrites/deletes chunks in place using just the type and revision.
            // Sharing a revision across scopes would make editing one damage the other.
            const prefix = `${chat ? '__rp_chat__:' : '__rp_mem__:'}${dir.revision}:`;
            ensure(!owners.has(prefix), '多个目录共用同一组分块，已停止切换');
            owners.add(prefix);
            if (dir.sizes !== undefined) ensure(Array.isArray(dir.sizes) && dir.sizes.length === dir.parts, '分块索引错误');
            let count = 0;
            for (let i = 0; i < dir.parts; i++) {
                check();
                const part = await read(prefix + i);
                ensure(Array.isArray(part) && part.length > 0 && (!dir.sizes || dir.sizes[i] === part.length),
                    `第 ${i + 1} 块缺失或条数错误`);
                for (let j = 0; j < part.length; j++) ensure(Object.hasOwn(part, j), `第 ${i + 1} 块有缺项`);
                count += part.length;
            }
            ensure(count === dir.length, '分块总条数错误');
        }
        return remaining;
    }

    async function scan(read, keys, check) {
        // Plugin fields, orphaned records and future formats must be compared too.
        for (const key of await validate(read, keys, check)) await read(key);
    }

    async function copy(from, to, progress) {
        const keys = await from.keys();
        ensure(keys.length, '源库为空，请先在实验副本里生成数据');
        ensure(!(await to.keys()).length, '目标已经有数据，停止复制');
        ensure(keys.every(k => typeof k === 'string' && k && !k.startsWith('__rp_restore_commit__:')),
            '有未完成的恢复或不支持的键，请先回原副本核对');
        const manifest = new Map();
        let bytes = 0;
        for (const key of keys) {
            const receipt = await transfer(from, to, key);
            ensure(Number.isSafeInteger(receipt?.bytes) && receipt.bytes > 0 && /^[a-f0-9]{64}$/.test(receipt.sha256), mismatch);
            manifest.set(key, { bytes: receipt.bytes, sha256: receipt.sha256 });
            bytes += receipt.bytes;
            progress?.('正在复制', manifest.size, keys.length);
        }
        // The Android host runs only one top-level document; no app writer runs on this page.
        // Re-check the browser side as well: its transactions are deliberately short.
        const verify = async store => {
            const after = await store.keys();
            ensure(after.length === keys.length && after.every((key, i) => key === keys[i]), '复制时记录清单发生变化');
            let count = 0;
            const read = async key => {
                const { value } = await readBack(store, key, manifest.get(key));
                count++;
                progress?.(store === to ? '正在回读' : '正在复核源库', count, keys.length);
                return value;
            };
            if (store === to) await scan(read, keys, () => progress?.('正在检查引用', count, keys.length));
            else for (const key of keys) await read(key);
            ensure(count === keys.length, mismatch);
        };
        await verify(to);
        await verify(from);
        progress?.('提交', keys.length, keys.length);
        return { records: keys.length, bytes };
    }

    async function initialize(prepare) {
        return batch(true, async () => {
            ensure(await source() === 'fresh', '已初始化，保留当前副本');
            const db = await browser('RPHubDB', true);
            try {
                // The browser may have committed the sample before an interrupted first launch.
                if (prepare) {
                    const records = browserRecords(db);
                    if (!(await records.keys()).length) await prepare(db);
                    await validate(records.get, await records.keys());
                }
            } finally { db.close(); }
            await select('RPHubDB');
        });
    }
    async function forward(progress) {
        return batch(true, async native => {
            ensure(await source() === 'RPHubDB', '当前不是网页源副本');
            const db = await browser('RPHubDB');
            try {
                const report = await copy(browserRecords(db), native, progress);
                await select('sqlite');
                return report;
            } finally { db.close(); }
        });
    }
    async function back(progress) {
        return batch(true, async native => {
            ensure(await source() === 'sqlite', '当前不是原生副本');
            // The native transaction holds the authority lock. A cancelled or interrupted
            // attempt can only own this lab's unpromoted return area, never the source DB.
            const name = await RPLab.staging();
            ensure(/^RPHubReturn_[a-f0-9]{32}$/.test(name), '暂存标记损坏');
            const db = await browser(name, true);
            try {
                const reset = () => new Promise((resolve, reject) => {
                    if (db.name !== name) throw Error('暂存库不匹配');
                    const tx = db.transaction('store', 'readwrite');
                    tx.oncomplete = resolve;
                    tx.onabort = () => reject(tx.error);
                    tx.objectStore('store').clear();
                });
                await reset();
                let report;
                try { report = await copy(native, browserRecords(db), progress); }
                catch (err) {
                    if (await source() === 'sqlite' && await RPLab.staging() === name) await reset();
                    throw err;
                }
                await select(name);
                return report;
            } finally { db.close(); }
        });
    }
    async function inspect() {
        return batch(false, async native => {
            const name = await source();
            const db = name === 'sqlite' ? null : await browser(name);
            const current = db ? browserRecords(db) : native;
            try {
                const keys = await current.keys();
                let bytes = 0;
                await scan(async key => {
                    const record = await readBack(current, key);
                    bytes += record.bytes;
                    return record.value;
                }, keys);
                return { records: keys.length, bytes };
            } finally { db?.close(); }
        });
    }
    window.RPLabMigration = Object.freeze({ initialize, forward, back, inspect });
})();
