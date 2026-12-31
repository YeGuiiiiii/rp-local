(() => {
    'use strict';
    if (window !== window.top) return;

    const portName = 'rphub-rolling-backup';
    const preference = 'rphub-rolling-backup';
    const partName = /^rp-b[0-9a-f]{32}\.part$/;
    const indexName = /^rp-s([0-9]{13})-[0-9a-f]{32}\.json$/;
    const idShape = /^[0-9a-f]{32}$/;
    const shaShape = /^[0-9a-f]{64}$/;
    const type = 'rp-local-rolling-backup';
    const folder = '下载 / RP本地版 / 自动备份';
    const webKey = '__rolling_web';
    const momentsKey = '__rolling_moments';
    const indexLimit = 24 * 1048576;
    const readLimit = 256 * 1048576;
    const blockChars = 32768;
    const encoder = new TextEncoder();
    const uuid = () => window.RPHubUtils.generateUUID().replace(/-/g, '');
    const storageKey = key => typeof key === 'string' &&
        /^(?:(?:rp_hub_|silly_tavern_)(?!auto_backup_(?!config$)|memories_)|__rp_(?:chat|mem|card|card_image)__:)/.test(key);
    const allowedKey = key => key === webKey || key === momentsKey || storageKey(key);
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const reason = error => error?.message || '自动备份失败，请检查目录和剩余空间';
    const changed = () => Object.assign(new Error('备份期间有新存档，稍后继续更新'), { name: 'RollingSnapshotChanged' });

    function readConfig() {
        try {
            const value = JSON.parse(localStorage.getItem(preference));
            if (value && idShape.test(value.chain)) return {
                enabled: value.enabled === true, minutes: value.minutes === 15 ? 15 : 30,
                chain: value.chain, lastAt: Number.isSafeInteger(value.lastAt) && value.lastAt >= 0 ? value.lastAt : 0
            };
        } catch (_) {}
        return { enabled: false, minutes: 30, chain: '', lastAt: 0 };
    }
    let config = readConfig();
    let port, onPortReady;
    let nextId = 0;
    const pending = new Map();
    function install(event) {
        if (!event.isTrusted || event.source !== null || event.data !== portName || event.ports.length !== 1) return;
        port = event.ports[0];
        port.onmessage = ({ data }) => {
            let response;
            try { response = JSON.parse(data); } catch (_) { return; }
            pending.get(response?.id)?.(response);
        };
        window.removeEventListener('message', install);
        onPortReady?.();
    }
    window.addEventListener('message', install);

    function call(op, payload) {
        if (!port) return Promise.reject(new Error('安卓自动备份组件尚未就绪'));
        const id = String(++nextId);
        return new Promise((resolve, reject) => {
            const timeout = op === 'pick' || op === 'authorize' ? null : setTimeout(() => {
                pending.delete(id);
                reject(new Error('自动备份文件操作超时'));
            }, 60000);
            const done = () => { clearTimeout(timeout); pending.delete(id); };
            pending.set(id, response => {
                done();
                if (response.ok) resolve(response.value);
                else reject(new Error(response.error || '自动备份文件操作失败'));
            });
            try { port.postMessage(JSON.stringify({ ...payload, id, op })); }
            catch (error) { done(); reject(error); }
        });
    }

    async function readValue(file, picked, signal, limit) {
        if (file.bytes > limit) throw new Error('自动备份文件超出可读取大小');
        signal?.throwIfAborted();
        await call('readStart', { name: file.name, picked, bytes: file.bytes, sha: file.sha });
        let open = true;
        try {
            const decoder = new TextDecoder('utf-8', { fatal: true });
            const text = [];
            let bytesRead = 0;
            for (;;) {
                signal?.throwIfAborted();
                const block = await call('readNext');
                if (block === null) { open = false; break; }
                const bytes = typeof Uint8Array.fromBase64 === 'function' ? Uint8Array.fromBase64(block)
                    : Uint8Array.from(atob(block), char => char.charCodeAt(0));
                bytesRead += bytes.length;
                if (bytesRead > limit) throw new Error('自动备份文件超出可读取大小');
                text.push(decoder.decode(bytes, { stream: true }));
            }
            text.push(decoder.decode());
            return JSON.parse(text.join(''));
        } finally {
            if (open) await call('readClose').catch(() => {});
        }
    }

    async function listFiles(picked) {
        return new Map(await call('list', { picked }));
    }

    function unpackIndex(index, files, name) {
        if (index?.type === type && index.version !== 1) throw new Error('此目录由更新版本的自动备份功能生成，请升级应用后再打开');
        if (index?.type !== type || !idShape.test(index.chain) || index.at !== Number(indexName.exec(name)[1])
            || !Array.isArray(index.records)) return null;
        const records = new Map(), names = new Set();
        for (const row of index.records) {
            if (!Array.isArray(row) || row.length !== 5) return null;
            const [key, stamp, name, bytes, sha] = row;
            if (!allowedKey(key) || records.has(key) || typeof stamp !== 'string' || !partName.test(name) || names.has(name)
                || !Number.isSafeInteger(bytes) || bytes <= 0 || bytes > readLimit || !shaShape.test(sha)
                || !files.has(name) || (files.get(name) >= 0 && files.get(name) !== bytes)) return null;
            records.set(key, { stamp, name, bytes, sha });
            names.add(name);
        }
        return { at: index.at, chain: index.chain, records, names, name };
    }

    // 从新到旧。文件名里带着保存时间。
    const indexNames = files => [...files.keys()].filter(name => indexName.test(name)).sort().reverse();
    const savedAt = name => Number(indexName.exec(name)[1]);
    async function readManifest(files, name, picked, signal) {
        let index;
        try { index = await readValue({ name, bytes: files.get(name) }, picked, signal, indexLimit); }
        catch (error) {
            signal?.throwIfAborted();
            if (!(error instanceof SyntaxError)) throw error;
            return null;
        }
        return unpackIndex(index, files, name);
    }

    async function latest(files, picked, signal, idle = () => {}) {
        for (const name of indexNames(files)) {
            await idle();
            const manifest = await readManifest(files, name, picked, signal);
            if (manifest) return manifest;
        }
        return null;
    }

    // 只留最新一份时，误删或损坏过后半小时就会把好的那份盖掉。另外留两份旧的：
    // 最近一份满一天的，以及不满一天里最早的（到明天由它接替前者）。没变的分块几份共用。
    const DAY = 86400000;
    const olderToKeep = (files, manifest) => {
        const older = indexNames(files).filter(name => name !== manifest.name);
        return [older.find(name => manifest.at - savedAt(name) >= DAY),
            older.filter(name => manifest.at - savedAt(name) < DAY).at(-1)].filter(Boolean);
    };

    async function writeValue(name, value, idle, limit) {
        let bytes = 0;
        await idle(true);
        try {
            await call('writeStart', { name });
            for await (const chunk of window.RPBackupTransfer.rawValueChunks(value)) {
                for (let offset = 0; offset < chunk.length;) {
                    let end = Math.min(chunk.length, offset + blockChars);
                    const tail = chunk.charCodeAt(end - 1);
                    if (end < chunk.length && tail >= 0xd800 && tail <= 0xdbff) end--;
                    const text = chunk.slice(offset, end);
                    bytes += encoder.encode(text).length;
                    if (bytes > limit) throw new Error('自动备份单个数据文件超出可恢复大小');
                    await idle(true);
                    await call('append', { text });
                    offset = end;
                }
            }
            await idle(true);
            const result = await call('finish', { bytes });
            if (result?.bytes !== bytes || !shaShape.test(result.sha)) throw new Error('自动备份写入回执无效');
            return { ...result, name };
        } catch (error) {
            await call('abort').catch(() => {});
            throw error;
        }
    }

    function restoreStream(index, signal) {
        const pipe = new TransformStream();
        const writer = pipe.writable.getWriter();
        const get = async key => {
            const file = index.records.get(key);
            if (file) return readValue(file, true, signal, readLimit);
        };
        const abort = () => { writer.abort(signal.reason).catch(() => {}); };
        signal.addEventListener('abort', abort, { once: true });
        const snapshot = {
            main: { keys: () => index.records.keys(), get },
            moments: { get: () => get(momentsKey) },
            preferences: async () => (await get(webKey)) || {}
        };
        const sink = { write: text => writer.write(encoder.encode(text)), finish: () => writer.close(), abort() {} };
        window.RPStartupDataProtection.exportData({ signal, snapshot, sink })
            .catch(error => writer.abort(error).catch(() => {}))
            .finally(() => signal.removeEventListener('abort', abort));
        return pipe.readable;
    }

    function create({ blocked, preferences, restore, notify, onFailure, choose }) {
        const state = Vue.reactive({ available: !!port, enabled: config.enabled, minutes: config.minutes,
            lastAt: config.lastAt, writing: false, action: '', error: '', folder });
        let started = false, timer, job, controller;
        let due = config.lastAt ? config.lastAt + config.minutes * 60000 : Date.now();
        const staged = new Map(), keptBlocks = new Map();

        const save = options => {
            localStorage.setItem(preference, JSON.stringify(options));
            config = options;
            Object.assign(state, { enabled: config.enabled, minutes: config.minutes, lastAt: config.lastAt });
        };
        const schedule = () => {
            clearTimeout(timer);
            if (!started || !port || !config.enabled || document.hidden || job || state.action) return;
            timer = setTimeout(tick, Math.max(0, due - Date.now()));
        };
        const capture = async () => {
            const storage = window.RPHubStorage;
            const records = await storage.rollingInventory();
            const moment = await storage.readRollingMoments();
            if (moment.exists) records.set(momentsKey, { stamp: 'moments:' + (moment.revision || ''), read: async () => {
                const latest = await storage.readRollingMoments(true);
                return { changed: !latest.exists || latest.revision !== moment.revision, value: latest.value };
            } });
            const entries = Object.entries(preferences()).filter(([key, value]) => key !== preference && typeof value === 'string'
                && !window.RPStartupDataProtection.skipPreference(key)).sort(([a], [b]) => a < b ? -1 : Number(a !== b));
            if (entries.length) {
                const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(entries))));
                const stamp = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
                records.set(webKey, { stamp, read: () => ({ value: Object.fromEntries(entries) }) });
            }
            return records;
        };
        const trim = async (files, manifest, idle, signal) => {
            const kept = new Map([[manifest.name, manifest.names]]);
            let unreadable = false;
            for (const name of olderToKeep(files, manifest)) {
                await idle();
                if (!keptBlocks.has(name)) {
                    try { keptBlocks.set(name, (await readManifest(files, name, false, signal))?.names || null); }
                    catch (_) { signal.throwIfAborted(); unreadable = true; kept.set(name, new Set()); continue; }
                }
                if (keptBlocks.get(name)) kept.set(name, keptBlocks.get(name));
            }
            for (const name of [...keptBlocks.keys()]) if (!kept.has(name)) keptBlocks.delete(name);
            // An obsolete index must disappear before any of its blocks are unlinked.
            // A failed deletion stops the pass and leaves those blocks available to that index.
            for (const name of [...files.keys()].filter(name => indexName.test(name) && !kept.has(name))) {
                await idle();
                await call('remove', { name });
            }
            // 旧索引这次读不出来，分不清哪些分块是它的，先都留着。
            if (unreadable) return;
            const blocks = [...kept.values()];
            for (const name of [...files.keys()].filter(name => partName.test(name) && !blocks.some(names => names.has(name)))) {
                await idle();
                await call('remove', { name });
            }
        };
        async function update(signal) {
            const idle = async writing => {
                signal.throwIfAborted();
                while (document.hidden || blocked()) {
                    state.writing = false;
                    await delay(400);
                    signal.throwIfAborted();
                }
                if (writing) state.writing = true;
            };
            await idle();
            const chain = config.chain;
            const files = await listFiles(false);
            const previous = await latest(files, false, signal, idle);
            await idle();
            const inventory = await capture(), reusable = previous?.chain === chain ? previous.records : new Map();
            const same = !!(previous?.chain === chain && inventory.size === reusable.size
                && [...inventory].every(([key, record]) => reusable.get(key)?.stamp === record.stamp));
            let manifest = previous;
            if (!same) {
                const rows = [];
                for (const [key, record] of inventory) {
                    await idle();
                    const old = reusable.get(key), retry = staged.get(key);
                    const match = item => item?.stamp === record.stamp && files.get(item.name) === item.bytes;
                    let file = match(old) ? old : retry?.chain === chain && match(retry) ? retry : null;
                    if (!file) {
                        const item = record.read ? await record.read() : await window.RPHubStorage.readRollingRecord(record);
                        if (item.changed) throw changed();
                        if (!window.RPStartupDataProtection.serializable(item.value)) throw new Error('自动备份内有无法保存的数据：' + key);
                        const safe = window.RPBackupFormat.redactEntry({ key, value: item.value });
                        file = { ...await writeValue('rp-b' + uuid() + '.part', safe.value, idle, readLimit), stamp: record.stamp };
                        staged.set(key, { ...file, chain });
                    }
                    rows.push([key, record.stamp, file.name, file.bytes, file.sha]);
                }
                await idle();
                const verified = await capture();
                if (inventory.size !== verified.size || [...inventory].some(([key, record]) => record.stamp !== verified.get(key)?.stamp)) throw changed();
                const lastFile = [...files.keys()].filter(name => indexName.test(name)).sort().at(-1);
                const at = Math.max(Date.now(), lastFile ? Number(indexName.exec(lastFile)[1]) + 1 : 0);
                const name = 'rp-s' + String(at).padStart(13, '0') + '-' + uuid() + '.json';
                await writeValue(name, { type, version: 1, chain, at, records: rows }, idle, indexLimit);
                manifest = { name, at, names: new Set(rows.map(row => row[2])) };
            }
            staged.clear();
            state.writing = false;
            if (config.enabled && config.chain === chain && config.lastAt !== manifest.at) save({ ...config, lastAt: manifest.at });
            await trim(files, manifest, idle, signal);
        }
        function tick() {
            if (!started || job || state.action || !config.enabled || document.hidden) return;
            if (blocked()) { due = Date.now() + 2000; schedule(); return; }
            controller = new AbortController();
            const { signal } = controller;
            let retrySoon = false, failure = '';
            job = update(signal).then(() => { state.error = ''; }, error => {
                if (signal.aborted) return;
                if (error.name === 'RollingSnapshotChanged') { retrySoon = true; return; }
                state.error = failure = reason(error);
            }).finally(() => {
                if (!signal.aborted) due = Date.now() + (retrySoon ? 15000 : config.minutes * 60000);
                job = controller = null;
                state.writing = false;
                schedule();
                if (failure) onFailure?.(failure);
            });
        }
        const setEnabled = async enabled => {
            if (enabled === config.enabled || !port || state.action) return;
            try {
                if (enabled) {
                    state.action = 'authorize';
                    await job;
                    await call('authorize');
                }
                save({ ...config, enabled, chain: enabled || !config.chain ? uuid() : config.chain });
                state.error = '';
                staged.clear();
                if (enabled) due = Date.now();
                else controller?.abort();
            } catch (error) { notify(reason(error), 'error'); }
            finally { state.action = ''; schedule(); }
        };
        const setMinutes = minutes => {
            if (![15, 30].includes(minutes)) return;
            try {
                save({ ...config, minutes, chain: config.chain || uuid() });
                due = config.lastAt ? config.lastAt + minutes * 60000 : Date.now();
                schedule();
            } catch (error) { notify(reason(error), 'error'); }
        };
        const folderAction = async pick => {
            if (!port || state.action) return;
            if (job && !state.lastAt) {
                notify('首份自动备份正在进行，出现「最近写入」后再查看或恢复', 'info');
                return;
            }
            if (pick && blocked()) { notify('请等当前对话或存储操作结束后再恢复', 'info'); return; }
            state.action = pick ? 'restore' : 'open';
            controller?.abort();
            try {
                await job;
                await call(pick ? 'pick' : 'open');
                if (!pick) return;
                const files = await listFiles(true), found = [];
                for (const name of indexNames(files)) {
                    const manifest = await readManifest(files, name, true);
                    if (manifest) found.push(manifest);
                }
                let index = found[0];
                if (!index) {
                    const names = [...files.keys()];
                    if (names.some(name => indexName.test(name))) {
                        throw new Error('所选目录的备份索引无效或数据分块不齐，请重新复制整个「自动备份」文件夹。');
                    }
                    if (names.some(name => partName.test(name))) {
                        throw new Error('所选目录只有备份分块，缺少索引。请等首次备份完成，或复制整个「自动备份」文件夹。');
                    }
                    throw new Error('所选目录没有可恢复的自动备份，请选择完整的「自动备份」文件夹');
                }
                if (index.name !== indexNames(files)[0]) notify('最新一份自动备份的文件不齐，接下来是更早的一份', 'warning');
                const usable = found.filter(manifest => manifest.records.size);
                if (!usable.length) throw new Error('此自动备份没有可恢复的数据');
                const bytesOf = manifest => [...manifest.records.values()].reduce((sum, item) => sum + item.bytes, 0);
                index = usable[0];
                if (usable.length > 1 && choose) {
                    const count = (manifest, prefix) => [...manifest.records.keys()].filter(key => key.startsWith(prefix)).length;
                    const picked = await choose(usable.map(manifest => ({ time: manifest.at, bytes: bytesOf(manifest),
                        cards: count(manifest, '__rp_card__:'), chats: count(manifest, 'rp_hub_chat_') })));
                    if (picked < 0) return;
                    index = usable[picked];
                }
                const bytes = bytesOf(index);
                await restore('RP本地版-自动备份-' + new Date(index.at).toISOString().slice(0, 10) + '.json', bytes,
                    signal => restoreStream(index, signal));
            } catch (error) {
                if (error.message !== '已取消选择目录') notify(reason(error), 'error');
            } finally { state.action = ''; schedule(); }
        };
        onPortReady = () => { state.available = true; schedule(); };
        return {
            state, setEnabled, setMinutes, open: () => folderAction(false), restore: () => folderAction(true),
            start() { started = true; document.addEventListener('visibilitychange', schedule); schedule(); },
            stop() {
                started = false;
                clearTimeout(timer);
                document.removeEventListener('visibilitychange', schedule);
                controller?.abort();
            }
        };
    }

    window.RPRollingBackup = Object.freeze({ create, storageKey, tracksChanges: () => config.enabled });
})();
