const assert = require('node:assert/strict');
const { run } = require('./browser.cjs');

run(async ({ home, page, reopen, stats }) => {
    await home();
    await page.click('#seed');
    await page.waitForFunction(() => !document.getElementById('move').hidden);
    const result = await page.evaluate(async () => {
        const { forward, inspect } = RPLabMigration;
        const original = await inspect();
        const source = await RPLab.browser('RPHubDB');
        const tx = (mode, schedule) => new Promise((resolve, reject) => {
            const tr = source.transaction('store', mode);
            const request = schedule(tr.objectStore('store'));
            tr.oncomplete = () => resolve(request.result);
            tr.onabort = () => reject(tr.error);
        });
        const failures = [];
        async function refuse(fn, reason) {
            try { await fn(); throw Error('错误切换到不完整副本'); }
            catch (err) { if (!err.message.includes(reason)) throw err; failures.push(err.message); }
            if (await RPLab.current() !== 'RPHubDB' || (await RPLab.batch(false, n => n.keys())).length)
                throw Error('迁移失败但实际已切换或有已提交的残留');
        }
        const dir = await tx('readonly', s => s.get('rp_hub_chat_lab-245'));
        for (const [key, reason] of [[`__rp_chat__:${dir.revision}:1`, '块缺失'], ['__rp_card_image__:lab-245', '封面缺失']]) {
            const value = await tx('readonly', s => s.get(key));
            await tx('readwrite', s => s.delete(key));
            await refuse(forward, reason);
            await tx('readwrite', s => s.put(value, key));
        }
        await refuse(() => forward((stage, count) => { if (stage === '正在回读' && count === 2) throw Error('模拟取消'); }), '模拟取消');
        await refuse(() => forward((stage, count) => {
            if (stage === '正在回读' && count === 1) source.transaction('store', 'readwrite').objectStore('store').put(1, 'added');
        }), '清单发生变化');
        await tx('readwrite', s => s.delete('added'));
        await tx('readwrite', s => s.put(new Map([[1, 2]]), 'unsupported'));
        await refuse(forward, '不支持');
        await tx('readwrite', s => s.delete('unsupported'));
        const broken = 'rp_hub_b1_memory_state_missing';
        await tx('readwrite', s => s.put({ schema: 1, deleted: false, revision: 'a'.repeat(32) }, broken));
        await refuse(forward, '记忆版本与正文不匹配');
        await tx('readwrite', s => s.delete(broken));
        source.close();
        return { original, failures, retry: await forward() };
    });
    assert.equal(result.failures.length, 6);
    assert.deepEqual(result.retry, result.original);
    await reopen();
    const back = await page.evaluate(async () => {
        if (await RPLab.current() !== 'sqlite') throw Error('未保存切换状态');
        for (const stopAt of [3, 7]) {
            let stopped = false;
            try { await RPLabMigration.back((stage, done) => { if (done === stopAt) throw Error('取消回迁'); }); }
            catch (e) { stopped = e.message === '取消回迁'; }
            if (!stopped || await RPLab.current() !== 'sqlite') throw Error('错误使用未完成的回迁副本');
            const staged = (await indexedDB.databases()).filter(db => db.name.startsWith('RPHubReturn_'));
            if (staged.length !== 1) throw Error('重复创建暂存副本');
            const db = await RPLab.browser(staged[0].name);
            const count = await new Promise((ok, fail) => {
                const req = db.transaction('store').objectStore('store').count();
                req.onsuccess = () => ok(req.result);
                req.onerror = () => fail(req.error);
            });
            db.close();
            if (count) throw Error('回迁取消后仍有临时记录');
        }
        return RPLabMigration.back();
    });
    assert.deepEqual(back, result.original);
    await reopen();
    const name = await page.evaluate(() => RPLab.current());
    assert.match(name, /^RPHubReturn_[a-f0-9]{32}$/);
    const missing = await page.evaluate(async name => {
        await new Promise((resolve, reject) => {
            // Only the newly generated return database in this disposable, synthetic test context.
            if (!/^RPHubReturn_[a-f0-9]{32}$/.test(name)) throw Error('意外副本名');
            const req = indexedDB.deleteDatabase(name);
            req.onsuccess = resolve;
            req.onerror = () => reject(req.error);
        });
        let refused = false;
        try { await RPLab.openMain(); } catch { refused = true; }
        return refused && !(await indexedDB.databases()).some(db => db.name === name);
    }, name);
    assert.ok(missing);
    console.log(JSON.stringify({ ...result, back, missing, maxFrame: stats.maxFrame }));
});
