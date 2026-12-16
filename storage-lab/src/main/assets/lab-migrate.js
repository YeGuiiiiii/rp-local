(function () {
    'use strict';
    const { browser, batch, source, select } = RPLab;
    const ensure = (ok, text) => { if (!ok) throw Error(text); };
    const snapshot = async value => {
        const bytes = await RPLabStore.encode(value);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        return { bytes: bytes.length, hash: btoa(String.fromCharCode(...hash)) };
    };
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
            get: key => request(false, store => store.get(key)),
            keys: () => request(false, store => store.getAllKeys()),
            put: (value, key) => request(true, store => store.add(value, key))
        };
    }

    // Check actual references in addition to comparing opaque values. A perfect copy of
    // an already truncated archive must not be promoted as a successful recovery.
    async function validate(read, keys, check = () => {}) {
        const library = await read('rp_hub_characters');
        if (library !== undefined && !Array.isArray(library)) {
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
        for (const key of keys) {
            if (key.startsWith('rp_hub_b1_memory_state_')) {
                const meta = await read(key);
                const body = key.replace('rp_hub_b1_memory_state_', 'rp_hub_classic_memories_');
                ensure(meta?.schema === 1 && /^[a-f0-9]{32}$/.test(meta.revision) && typeof meta.deleted === 'boolean'
                    && keys.includes(body) !== meta.deleted, '记忆版本与正文不匹配');
            }
            const chat = key.startsWith('rp_hub_chat_');
            if (!chat && !key.startsWith('rp_hub_classic_memories_')) continue;
            const dir = await read(key);
            if (Array.isArray(dir)) continue;
            ensure(dir?.[chat ? 'rphubChat' : 'rphubMemory'] === 1 && /^[0-9a-f]{32}$/.test(dir.revision)
                && Number.isSafeInteger(dir.parts) && dir.parts >= 1 && dir.parts <= keys.length
                && Number.isSafeInteger(dir.length) && dir.length > 0, '聊天或记忆目录不完整');
            if (dir.sizes !== undefined) ensure(Array.isArray(dir.sizes) && dir.sizes.length === dir.parts, '分块索引错误');
            let count = 0;
            for (let i = 0; i < dir.parts; i++) {
                check();
                const part = await read(`${chat ? '__rp_chat__:' : '__rp_mem__:'}${dir.revision}:${i}`);
                ensure(Array.isArray(part) && (!dir.sizes || dir.sizes[i] === part.length), `第 ${i + 1} 块缺失或条数错误`);
                count += part.length;
            }
            ensure(count === dir.length, '分块总条数错误');
        }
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
            const value = await from.get(key);
            const expected = await snapshot(value);
            manifest.set(key, expected.hash);
            bytes += expected.bytes;
            await to.put(value, key);
            progress?.('正在复制', manifest.size, keys.length);
        }
        // The Android host runs only one top-level document; no app writer runs on this page.
        // Re-check the browser side as well: its transactions are deliberately short.
        const verify = async store => {
            const after = await store.keys();
            ensure(after.length === keys.length && after.every((key, i) => key === keys[i]), '复制时记录清单发生变化');
            for (let i = 0; i < keys.length; i++) {
                const key = keys[i];
                ensure((await snapshot(await store.get(key))).hash === manifest.get(key), '记录内容在复制时改变或回读校验失败');
                progress?.(store === to ? '正在回读' : '正在复核源库', i + 1, keys.length);
            }
        };
        await verify(to);
        await validate(to.get, keys, () => progress?.('正在检查引用', keys.length, keys.length));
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
                for (const key of keys) bytes += (await snapshot(await current.get(key))).bytes;
                await validate(current.get, keys);
                return { records: keys.length, bytes };
            } finally { db?.close(); }
        });
    }
    window.RPLabMigration = Object.freeze({ initialize, forward, back, inspect });
})();
