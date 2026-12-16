// Exercise the actual callback API over the Edge -> MessagePort -> JVM SQLite bridge.
const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { run } = require('./browser.cjs');

run(async ({ home, page, stats, root }) => {
    await page.exposeFunction('dropSyntheticParts', () => {
        const db = new DatabaseSync(path.join(root, 'lab.db'));
        try {
            // A one-fragment key with no body is not a missing key. Also break a middle fragment.
            const remove = db.prepare('DELETE FROM parts WHERE k=? AND i=?');
            assert.equal(remove.run('key:0', 0).changes, 1);
            assert.equal(remove.run('middle', 1).changes, 1);
        } finally { db.close(); }
    });
    await home();
    const result = await page.evaluate(async () => {
        const check = (ok, label) => { if (!ok) throw Error(label); };
        const keys = Array.from({ length: 130 }, (_, i) => `key:${i}`);
        // The first and second 48 KiB boundaries cut through a CJK character and an emoji.
        const frame = 49152, prefix = (await RPLabStore.encode('')).indexOf(34) + 1;
        const large = 'x'.repeat(frame - prefix - 1) + '岚' + 'y'.repeat(frame - 3) + '🌿' + '山风🍃'.repeat(22000);
        await RPLabMigration.initialize();
        await RPLab.batch(true, async native => {
            for (let i = 0; i < keys.length; i++) await native.put({ nested: { i } }, keys[i]);
            await native.put(undefined, 'optional');
            await native.put(large, '💾');
            await native.put('private use', '\ue000'); // UTF-16 and UTF-8 sort differently.
            await RPLab.select('sqlite');
        });
        const db = await RPLab.openMain();
        check(db.isStorageLab, 'not using SQLite');
        function transaction(run, mode = 'readonly') {
            return new Promise((resolve, reject) => {
                const tx = db.transaction('store', mode);
                tx.onabort = () => reject(tx.error);
                const requests = run(tx.objectStore('store'), tx);
                tx.oncomplete = () => resolve(requests.map(req => req.result));
            });
        }
        const get = async key => (await transaction(store => [store.get(key)]))[0];
        const hits = () => db.readStats().cacheHits;

        // The first success appends two requests behind both already queued groups.
        const order = [];
        const values = await transaction(store => {
            const list = [];
            function add(req) {
                const i = list.push(req) - 1;
                req.onsuccess = () => {
                    order.push(i);
                    if (!i) { add(store.get('optional')); add(store.count('optional')); }
                };
            }
            for (let i = 0; i < 64; i++) add(i % 2 ? store.count(keys[i]) : store.get(keys[i]));
            return list;
        });
        check(order.length === 66 && order.every((n, i) => n === i), 'callbacks are not FIFO');
        check(values.slice(0, 64).every((v, i) => i % 2 ? v === 1 : v.nested.i === i), 'mixed group');
        check(values[64] === undefined && values[65] === 1, 'present undefined');

        const [listed, count, missing, absent, text, after] = await transaction(store => [store.getAllKeys(),
            store.count(), store.get('absent'), store.count('absent'), store.get('💾'), store.get('\ue000')]);
        const expected = [...keys, 'optional', '💾', '\ue000'].sort();
        check(listed.length === count && count === expected.length && listed.every((k, i) => expected[i] === k), 'paged keys');
        check(missing === undefined && absent === 0, 'missing value');
        check(text === large && after === 'private use', 'split UTF-8, continuation, or request following continuation');

        for (const [mode, abort] of [['readonly', false], ['readonly', true], ['readwrite', false]]) {
            let later = 0, rejected = false;
            try {
                await transaction((store, tx) => {
                    const first = mode === 'readonly' ? store.get(keys[0]) : store.delete(keys[1]);
                    const second = store.get(keys[1]);
                    first.onsuccess = () => { if (abort) tx.abort(); else throw Error('stop'); };
                    second.onsuccess = () => later++;
                    return [first, second];
                }, mode);
            } catch (err) { rejected = abort ? err.name === 'AbortError' : err.message === 'stop'; }
            check(rejected && !later && (await get(keys[1])).nested.i === 1, 'callback abort or queue recovery');
        }

        db.clearReadCache();
        await transaction(store => keys.slice(0, 128).map(key => store.get(key)));
        const first = await get(keys[0]); // Touch oldest before adding the 129th entry.
        first.nested.i = -1;
        await get(keys[128]);
        const before = hits();
        check((await get(keys[0])).nested.i === 0 && hits() === before + 1, 'shared object or wrong LRU victim');
        check((await get(keys[1])).nested.i === 1 && hits() === before + 1, 'oldest entry not evicted');

        // Enqueue reads on both sides of a write without awaiting any of the three first.
        const changed = { nested: { i: 999 } };
        const prior = get(keys[0]);
        const write = transaction(s => [s.put(changed, keys[0]), s.delete(keys[1]),
            s.put('z'.repeat(frame * 2 + 1), 'middle')], 'readwrite');
        changed.nested.i = -1;
        const read = transaction(s => [s.get(keys[0]), s.get(keys[1]), s.count(keys[1])]);
        const [old, , [saved, gone, remaining]] = await Promise.all([prior, write, read]);
        check(old.nested.i === 0 && saved.nested.i === 999 && gone === undefined && remaining === 0,
            'transaction order, snapshot at put(), or stale entry after delete');

        await dropSyntheticParts();
        for (const key of [keys[0], 'middle']) {
            let rejected = false;
            try { await get(key); } catch (err) { rejected = err.name.includes('Missing fragment'); }
            check(rejected, 'missing body not detected: ' + key);
        }
        check((await get(keys[2])).nested.i === 2, 'missing fragment poisoned later reads');
        db.close();
        return { count, callbacks: order.length, textBytes: new TextEncoder().encode(text).length };
    });
    assert.equal(stats.maxBatch, 32);
    assert.equal(stats.maxFrame, 49152);
    assert.equal(stats.maxWindow, 4 * 49152);
    assert.ok(stats.fallbackFrames >= 2);
    assert.ok(stats.fallbackBytes > 0 && stats.fallbackBytes <= stats.fallbackFrames * 6,
        'whole frames re-encoded instead of only split UTF-8 edge bytes');
    assert.ok(stats.op.readKeys >= 3 && stats.op.readMore >= 1);
    console.log(JSON.stringify({ ...result, ...stats }));
});
