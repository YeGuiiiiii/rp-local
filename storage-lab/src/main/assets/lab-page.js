(() => {
    'use strict';
    const el = id => document.getElementById(id);
    const report = el('report');
    let active, busy = false, cancel = false;
    const controls = ['seed', 'open', 'move', 'check'];

    async function refresh() {
        active = await RPLab.current();
        const fresh = active === 'fresh', web = active === 'RPHubDB', native = active === 'sqlite';
        el('state').textContent = fresh ? '尚未创建副本' : web ? '网页源副本' : native ? '原生副本' : '回迁副本';
        el('hint').textContent = fresh ? '从一份合成存档开始，不读取正式应用的数据。'
            : web ? '先打开角色库查看样本，再返回这里迁移。'
            : native ? '可以编辑聊天，再把修改回迁到一份新的网页副本。' : '回迁已完成。打开角色库，核对编辑后的内容。';
        el('seed').hidden = !fresh;
        el('open').hidden = el('check').hidden = fresh;
        el('move').hidden = !web && !native;
        el('move').textContent = web ? '复制并切换到原生库' : '回迁到新的网页副本';
    }

    // Synthetic, valid 245 directory and media keys. Never merge a sample into an existing library.
    async function seed(db) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 192;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#1c6558'; ctx.fillRect(0, 0, 192, 192);
        ctx.fillStyle = '#fff4d8'; ctx.font = '84px serif'; ctx.fillText('岚', 54, 126);
        const avatar = canvas.toDataURL();
        const uuid = 'lab-245', revision = crypto.randomUUID().replaceAll('-', '');
        const card = { uuid, name: '岚', first_mes: '这份存档只在实验室里。', worldInfo: [], regexScripts: [], uiTemplates: [] };
        const rows = Array.from({ length: 360 }, (_, i) => ({ id: 'l' + i, role: i % 2 ? 'assistant' : 'user',
            content: `第 ${i + 1} 楼 · ` + '山风穿过松林。'.repeat(18), extension: { floor: i + 1, image: 'rphub://local/sample' } }));
        await new Promise((resolve, reject) => {
            const tx = db.transaction('store', 'readwrite');
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error || Error('副本已有数据，未写入样本'));
            const store = tx.objectStore('store');
            const count = store.count();
            count.onsuccess = () => {
                if (count.result) { tx.abort(); return; }
                store.add({ rphubCardLibrary: 1, cards: [{ uuid, name: card.name, avatar, rphubCardStub: 1 }] }, 'rp_hub_characters');
                store.add({ ...card, avatar: { rphubCardImage: 1 }, extension: { note: '保留此字段' } }, '__rp_card__:' + uuid);
                store.add({ uuid, avatar }, '__rp_card_image__:' + uuid);
                store.add({ rphubChat: 1, revision, seq: 1, parts: 2, sizes: [256, 104], length: rows.length }, 'rp_hub_chat_' + uuid);
                store.add(rows.slice(0, 256), `__rp_chat__:${revision}:0`);
                store.add(rows.slice(256), `__rp_chat__:${revision}:1`);
                store.add([{ id: 'm1', classicMemory: true, turn: 1, summary: '穿过松林' }], 'rp_hub_classic_memories_' + uuid);
                store.add({ version: 1, activeBranchId: 'main', branches: [
                    { id: 'main', name: '主线', floorCount: rows.length },
                    { id: 'b1', name: '另一条山路', parentId: 'main', forkFloor: 4, floorCount: 4 }
                ] }, 'rp_hub_branches_' + uuid);
                store.add(rows.slice(0, 4), `rp_hub_chat_${uuid}__branch__b1`);
            };
        });
    }

    async function run(work, moving = false) {
        if (busy) return;
        busy = true; cancel = false;
        controls.forEach(id => { el(id).disabled = true; });
        report.dataset.error = 'false';
        report.textContent = '正在检查…';
        el('cancel').hidden = !moving;
        try {
            const result = await work((stage, done, total) => {
                if (cancel) throw Error('已取消复制，原副本继续使用');
                if (stage === '提交') el('cancel').hidden = true;
                report.textContent = `${stage} · ${done} / ${total}`;
            });
            report.textContent = result ? `核对通过 · ${result.records} 条记录 · ${(result.bytes / 1024).toFixed(1)} KiB` : '';
        } catch (err) {
            report.dataset.error = 'true'; report.textContent = err.message;
        } finally {
            el('cancel').hidden = true;
            try { await refresh(); }
            catch (err) { el('state').textContent = '无法确认副本'; report.textContent = err.message; return; }
            controls.forEach(id => { el(id).disabled = false; });
            busy = false;
        }
    }
    const m = RPLabMigration;
    el('seed').onclick = () => run(async () => { await m.initialize(seed); return m.inspect(); });
    el('open').onclick = () => location.assign('index.html');
    el('move').onclick = () => run(active === 'sqlite' ? m.back : m.forward, true);
    el('check').onclick = () => run(m.inspect);
    el('cancel').onclick = () => { cancel = true; };
    run(() => {});
})();
