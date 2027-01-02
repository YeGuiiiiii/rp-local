(function () {
    'use strict';
    const cardKey = 'rp_hub_characters';
    const chatPrefix = 'rp_hub_chat_';
    const memoryBody = 'rp_hub_classic_memories_';
    const memoryState = 'rp_hub_b1_memory_state_';
    const localPrefix = '__ls__:';
    const readLimit = 4000;
    const mime = 'application/json';
    const maxBufferedBytes = 32 * 1048576;
    const object = value => value && typeof value === 'object' && !Array.isArray(value);
    const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
    const validFolder = name => typeof name === 'string' && !!name && name !== '.' && name !== '..' && !/[\/:]/.test(name);
    const skipPreference = key => /^(?:rphub-image-freeze::|__qa_|rphub_(?:import_trace|heap_marks|restore_peak|embedding_cache))/.test(key)
        || /^(?:rp_hub_|silly_tavern_)auto_backup_(?!config$)/.test(key)
        || ['rphub-web-error', 'roleplay_hub_update_id', 'rphub.bootAttempts', 'rphub.sessionBootPending',
            'rphub-rolling-backup', 'rp_hub_cloud_backup', 'rp-compact-last', 'rp-compact-discard'].includes(key)
        || key === window.RPReleaseNotes?.marker || /api.?key|secret|token|password/i.test(key);

    function bounded(signal, start, stop) {
        signal.throwIfAborted();
        return new Promise((resolve, reject) => {
            let settled = false;
            const finish = (fn, value) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                signal.removeEventListener('abort', cancel);
                fn(value);
            };
            const interrupt = error => {
                finish(reject, error);
                stop?.();
            };
            const cancel = () => interrupt(signal.reason);
            const timer = setTimeout(() => interrupt(new DOMException('数据库读取超时', 'TimeoutError')), readLimit);
            signal.addEventListener('abort', cancel, { once: true });
            try { start(value => finish(resolve, value), error => finish(reject, error), () => settled); }
            catch (error) { finish(reject, error); }
        });
    }

    async function openReader(name, store, signal, report) {
        let db;
        try {
            db = await bounded(signal, (resolve, reject, settled) => {
                let absent = false;
                const request = indexedDB.open(name);
                request.onupgradeneeded = () => {
                    // Opening an absent database is allowed to discover its absence, never to create it.
                    absent = true;
                    request.transaction.abort();
                };
                request.onerror = () => absent ? resolve(null) : reject(request.error);
                request.onsuccess = () => {
                    const database = request.result;
                    if (settled()) database.close();
                    else resolve(database);
                };
            });
        } catch (error) {
            signal.throwIfAborted();
            report('database', name);
        }
        if (db && !db.objectStoreNames.contains(store)) {
            report('store', name);
            db.close(); db = null;
        }
        const close = () => { db?.close(); db = null; };
        if (db) db.onversionchange = close;
        const read = async (issue, operation) => {
            signal.throwIfAborted();
            if (!db) return undefined;
            let tx;
            try {
                return await bounded(signal, (resolve, reject) => {
                    tx = db.transaction(store, 'readonly');
                    const request = operation(tx.objectStore(store));
                    request.onsuccess = () => resolve(request.result);
                    request.onerror = () => reject(request.error);
                    tx.onabort = () => reject(tx.error);
                }, () => { try { tx?.abort(); } catch (_) {} });
            } catch (error) {
                signal.throwIfAborted();
                report(issue, name);
                if (error?.name === 'TimeoutError' || error?.name === 'InvalidStateError') close();
                return undefined;
            }
        };
        return { name, close, get: key => read('read', table => table.get(key)), keys: () => read('index', table => table.getAllKeys()) };
    }

    function openOutput(fileName) {
        const bridge = window.AndroidBridge;
        if (bridge?.isNativeApp?.()) {
            if (!['createBackupFileToDownloads', 'writeBackupChunk', 'finishBackupWrite', 'abortBackupWrite']
                .every(method => typeof bridge[method] === 'function')) {
                throw new Error('当前安装无法写入下载目录，请使用支持数据保护导出的安装包');
            }
            const token = String(bridge.createBackupFileToDownloads(fileName, mime) || '');
            if (!token.startsWith('OK:') || token.length <= 3) throw new Error(token.startsWith('ERR:') && token.length > 4
                ? token.slice(4) : '无法在下载目录创建文件，请检查剩余空间后重试');
            const id = token.slice(3), encoder = new TextEncoder();
            return {
                write(text) {
                    const bytes = encoder.encode(text);
                    if (bridge.writeBackupChunk(id, window.RPBackupTransfer.encodeBackupChunk(bytes)) !== 'OK') {
                        throw new Error('下载目录写入失败，请检查剩余空间后重试');
                    }
                    return { bytes: bytes.length };
                },
                finish() {
                    const result = String(bridge.finishBackupWrite(id) || '');
                    if (result !== 'OK' && !result.startsWith('OK:')) throw new Error('文件保存失败，请检查剩余空间后重试');
                    return { location: result.slice(3) || '系统下载目录', saved: true };
                },
                abort: () => bridge.abortBackupWrite(id),
            };
        }
        if (window.showSaveFilePicker) {
            return window.showSaveFilePicker({ suggestedName: fileName,
                types: [{ description: 'JSON 备份', accept: { [mime]: ['.json'] } }] })
                .then(async file => {
                    const writer = await file.createWritable();
                    return { write: text => writer.write(text), abort: () => writer.abort(),
                        finish: async () => { await writer.close(); return { location: file.name, saved: true }; } };
                });
        }
        const chunks = [];
        let bytes = 0;
        const encoder = new TextEncoder();
        return {
            write(text) {
                const size = encoder.encode(text).length;
                bytes += size;
                if (bytes > maxBufferedBytes) throw new Error('备份较大，请用安卓应用或支持「另存为」的浏览器导出');
                chunks.push(text);
                return { bytes: size };
            },
            finish() {
                const link = document.createElement('a');
                const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
                link.href = url; link.download = fileName;
                link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
                chunks.length = 0;
                return { location: fileName, saved: false };
            },
            abort: () => { chunks.length = 0; },
        };
    }

    // Check each detached value before appending it to the output stream. The v8 writer supports JSON and binary fields.
    function serializable(value, parents = new Set()) {
        if (typeof value === 'bigint') return false;
        if (typeof value === 'number') return Number.isFinite(value);
        if (!value || typeof value !== 'object') return true;
        if (value instanceof Date) return Number.isFinite(value.getTime());
        if (value instanceof Blob || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return true;
        if (parents.has(value) || parents.size > 88 || (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)) return false;
        parents.add(value);
        const valid = Object.keys(value).every(key => serializable(value[key], parents));
        parents.delete(value);
        return valid;
    }

    async function exportData({ signal, progress = () => {}, snapshot, sink }) {
        const storage = window.RPHubStorage;
        const layout = storage?.protectionLayout;
        if (!layout || !window.RPBackupTransfer || !window.RPBackupFormat) throw new Error('导出组件未加载，请重新打开应用后重试');
        const fileName = 'RP本地版-数据保护-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
        const issues = [], readers = [], brokenGroups = [];
        let issueCount = 0, fragmentCount = 0, mirrorReads = 0, cardsSaved = 0;
        const report = (reason, key, part) => {
            if (snapshot) throw new Error('自动备份的数据不完整：' + key);
            issueCount++;
            if (issues.length < 200) issues.push({ reason, key, part });
        };
        const checkCancelled = () => signal.throwIfAborted();
        const yieldTurn = window.RPBackupTransfer.yieldWriteTurn;
        const open = async (name, store) => {
            const reader = await openReader(name, store, signal, report);
            readers.push(reader);
            return reader;
        };
        const attempt = (name, read) => {
            checkCancelled();
            try { return read(); }
            catch (_) { report('file-read', name); return undefined; }
        };
        const mirror = snapshot ? null : window.RPLocalMirrorRead;
        let output;
        try {
            // Open the browser picker during the click gesture. No source is written during export.
            output = sink || await openOutput(fileName);
            progress({ message: '正在检查数据库和本机副本' });
            const emptyReader = { get: () => undefined, keys: () => [] };
            // 已经写回并核对过、只是还没删掉的备用库是旧内容，不能把之后删除的聊天带出来。
            let discardedCopy = false;
            try { discardedCopy = localStorage.getItem('rp-compact-discard') === '1'; } catch (_) {}
            const opened = snapshot
                ? [{ value: snapshot.main }, { value: emptyReader }, { value: snapshot.moments || emptyReader }, { value: emptyReader }]
                : await Promise.allSettled([open(layout.main, 'store'), open(layout.legacy, 'store'), open('sf_moments_db', 'moments'),
                    discardedCopy ? emptyReader : open(layout.compactCopy, 'store')]);
            checkCancelled();
            // 压缩存储没做完时，正式库可能只写回了一部分，完整的一份在备用库里。
            const [main, legacy, moments, compactCopy] = opened.map(item => {
                if (item.status === 'rejected') throw item.reason;
                return item.value;
            });
            const savedInventory = mirror && attempt('文件索引', mirror.inventory);
            if (savedInventory != null && !object(savedInventory)) report('file-index', '文件索引');
            const inventory = object(savedInventory) ? savedInventory : {};
            const savedCards = mirror && attempt('角色卡索引', mirror.cardIndex);
            if (savedCards != null && !Array.isArray(savedCards)) report('file-index', cardKey);
            const mirrorCards = Array.isArray(savedCards) ? savedCards : [];
            const diskCards = new Map(mirrorCards.filter(card => card?.uuid && validFolder(card.storageFolder)).map(card => [card.uuid, card]));
            const mirrorReader = {
                name: '本机副本',
                async get(key) {
                    if (typeof inventory[key] !== 'string' || !owns(inventory, key)) return undefined;
                    const record = attempt(key, () => mirror.entry(inventory[key]));
                    if (record?.key === key && owns(record, 'value')) { mirrorReads++; return record.value; }
                    report('missing-file', key);
                },
            };
            const [mainKeys, oldKeys, copyKeys] = await Promise.all([main.keys(), legacy.keys(), compactCopy.keys()]);
            const byKey = new Map();
            const addKeys = (source, keys) => {
                for (const raw of keys || []) {
                    const logical = storage.getStorageLogicalKey(raw);
                    if (typeof raw !== 'string' || !logical || !(raw === layout.storageKey(logical) || raw === layout.legacyStorageKey(logical))) continue;
                    if (/^auto_backup_(?!config$)|^memories_/.test(logical)) continue;
                    const key = layout.storageKey(logical);
                    if (!byKey.has(key)) byKey.set(key, []);
                    const candidates = byKey.get(key), item = { source, raw };
                    if (source === main && raw === key) candidates.unshift(item);
                    else candidates.push(item);
                }
            };
            addKeys(main, mainKeys); addKeys(compactCopy, copyKeys); addKeys(mirrorReader, Object.keys(inventory)); addKeys(legacy, oldKeys);

            const preferenceNames = new Set(Object.keys(inventory).filter(key => key.startsWith(localPrefix)).map(key => key.slice(localPrefix.length)));
            const preferences = snapshot ? await snapshot.preferences() : null;
            if (snapshot) {
                for (const key of Object.keys(preferences)) preferenceNames.add(key);
            } else attempt('浏览器偏好', () => {
                for (let i = 0; i < localStorage.length; i++) preferenceNames.add(localStorage.key(i));
            });
            const readCover = folder => mirror && validFolder(folder) ? attempt('角色卡封面', () => mirror.cover(folder)) : undefined;
            const fullCard = value => object(value) && value.rphubCardStub !== 1 && serializable(value);

            async function* cardGroups() {
                const catalogs = [...(byKey.get(cardKey) || [])];
                // A failed key listing can coexist with readable individual records.
                if (!catalogs.some(item => item.source === main)) catalogs.unshift({ source: main, raw: cardKey });
                let source = mirrorReader, directory;
                for (const item of catalogs) {
                    const value = await item.source.get(item.raw);
                    directory = Array.isArray(value) ? value : value?.rphubCardLibrary === 1 && Array.isArray(value.cards) ? value.cards : undefined;
                    if (directory) { source = item.source; break; }
                    if (value !== undefined) report('invalid-directory', cardKey);
                }
                const fromMirror = directory === undefined;
                directory ??= mirrorCards;
                const seen = new Set();
                for (const header of directory) {
                    checkCancelled();
                    const id = header?.uuid;
                    if (!object(header) || (id && seen.has(id))) { report('invalid-card', cardKey); continue; }
                    if (id) seen.add(id);
                    const diskHeader = diskCards.get(id);
                    const folder = diskHeader?.storageFolder || header.storageFolder;
                    let body = fromMirror ? undefined : header;
                    if (header.rphubCardStub === 1 && id) body = await source.get(layout.cardBodyKey(header));
                    if (!fullCard(body) || (id && body.uuid !== id)) {
                        body = mirror && validFolder(folder) ? attempt(cardKey, () => mirror.card(folder)) : undefined;
                        if (!fullCard(body) || !id || (body.uuid && body.uuid !== id)) { report('missing-card', cardKey, id); continue; }
                        body.uuid = id;
                        mirrorReads++;
                    }
                    if (body.avatar?.rphubCardImage === 1) {
                        const coverWasMissing = body.avatar.rphubCoverMissing === 1;
                        const image = !fromMirror && header.rphubCardStub === 1 ? await source.get(layout.cardImageKey(header)) : undefined;
                        const avatar = image?.uuid === id ? image?.avatar : undefined;
                        const disk = typeof avatar !== 'string' ? readCover(folder) : undefined;
                        body.avatar = typeof avatar === 'string' ? avatar : typeof disk === 'string' ? disk : '';
                        if (!body.avatar) {
                            if (!snapshot || !coverWasMissing) report('missing-cover', cardKey, id);
                            body.avatar = typeof header.avatar === 'string' ? header.avatar : '';
                        }
                    }
                    for (const field of ['name', 'favoriteAt', 'createdAt', 'lastPlayedAt', 'importedName', 'storageFolder', 'rphubDirectoryActivityOrder']) {
                        if (owns(header, field)) body[field] = header[field];
                    }
                    if (!serializable(body)) { report('invalid-card', cardKey, id); continue; }
                    cardsSaved++;
                    if (cardsSaved % 12 === 1) {
                        progress({ message: '正在导出角色卡', cards: cardsSaved });
                        await yieldTurn();
                    }
                    yield [body];
                }
            }

            async function findEntry(key) {
                for (const { source, raw } of byKey.get(key) || []) {
                    const value = await source.get(raw);
                    if (value === undefined) continue;
                    if (serializable(value)) return { source, raw, value };
                    report('invalid-record', key);
                }
            }

            async function groupReader(record, parts) {
                const { source, raw, value: header } = record;
                const stamp = storage.storageContentKey(header);
                const copy = source === mirrorReader ? undefined : await mirrorReader.get(raw);
                const sameCopy = !!copy && serializable(copy) && storage.storageContentKey(copy) === stamp;
                const valid = (rows, index) => {
                    if (!Array.isArray(rows) || (header.sizes && rows.length !== header.sizes[index]) || !serializable(rows)) return false;
                    for (let i = 0; i < rows.length; i++) if (!owns(rows, i)) return false;
                    return true;
                };
                return async index => {
                    const partKey = parts.key(header, index);
                    const rows = await source.get(partKey);
                    if (valid(rows, index)) return rows;
                    if (sameCopy) {
                        const fallback = await mirrorReader.get(partKey);
                        if (valid(fallback, index)) return fallback;
                    }
                };
            }

            const memoryDeleted = meta => meta?.schema === 1 && meta.deleted === true && /^[a-f0-9]{32}$/.test(meta.revision);
            const memoryBodies = new Set();
            async function* entries() {
                const cards = cardGroups();
                const first = await cards.next();
                if (!first.done) yield { key: cardKey, backupPlain: true, backupParts: async function* () { yield first.value; yield* cards; } };
                let scanned = 0;
                for (const key of byKey.keys()) {
                    checkCancelled();
                    if (key === cardKey || key.startsWith(memoryState)) continue;
                    if (++scanned % 12 === 1) { progress({ message: '正在导出聊天、记忆与设置', scanned, cards: cardsSaved }); await yieldTurn(); }
                    const record = await findEntry(key);
                    const body = key.startsWith(memoryBody);
                    if (body) {
                        memoryBodies.add(key);
                        const stateKey = memoryState + key.slice(memoryBody.length);
                        // An older mirror tombstone must not hide a newer, readable primary body.
                        const mainState = await main.get(stateKey);
                        const state = mainState ?? (record?.source === main ? undefined : (await findEntry(stateKey))?.value);
                        if (memoryDeleted(state)) { yield { key: stateKey, value: state }; continue; }
                    }
                    if (!record) { report('missing-record', key); continue; }
                    const { value: header } = record;
                    const parts = layout.chunkLayout(header);
                    if (!parts) {
                        if (body || key.startsWith(chatPrefix)) {
                            if (!Array.isArray(header)) { report('invalid-record', key); continue; }
                            yield { key, backupPlain: true, backupParts: function* () {
                                for (let i = 0; i < header.length; i += 64) yield header.slice(i, i + 64);
                            } };
                        } else yield { key, value: header };
                        continue;
                    }
                    if (!parts.valid || header.parts > 100000) { report('invalid-directory', key); continue; }
                    const readGroup = await groupReader(record, parts);
                    let length = 0, missing = false;
                    for (let i = 0; i < header.parts; i++) {
                        const rows = await readGroup(i);
                        if (rows) length += rows.length;
                        else { report('missing-part', key, i + 1); missing = true; }
                    }
                    if (missing || length !== header.length) {
                        if (!missing) report('invalid-length', key);
                        if (length) brokenGroups.push({ key, header, readGroup });
                        continue;
                    }
                    yield { key, backupPlain: true, backupParts: async function* () {
                        let count = 0;
                        for (let i = 0; i < header.parts; i++) {
                            const rows = await readGroup(i);
                            if (!rows) throw new Error('导出时存档读取发生变化，请重试');
                            count += rows.length;
                            yield rows;
                        }
                        const latest = await record.source.get(record.raw);
                        if (count !== header.length || !latest || !serializable(latest)
                            || storage.storageContentKey(latest) !== storage.storageContentKey(header)) {
                            throw new Error('导出时存档发生变化，请重试');
                        }
                    } };
                }
                for (const key of byKey.keys()) {
                    if (!key.startsWith(memoryState)) continue;
                    const body = memoryBody + key.slice(memoryState.length);
                    if (memoryBodies.has(body)) continue;
                    const state = (await findEntry(key))?.value;
                    if (memoryDeleted(state)) {
                        // Recreate a tombstone only on explicit custom restore; a missing body alone is not a deletion.
                        yield { key, value: state };
                    } else report('missing-record', body);
                }
                for (const name of preferenceNames) {
                    if (!name || name.startsWith(localPrefix) || skipPreference(name)) continue;
                    const value = snapshot ? preferences[name] : attempt('浏览器偏好', () => localStorage.getItem(name));
                    const key = localPrefix + name;
                    const saved = typeof value === 'string' ? value : await mirrorReader.get(key);
                    if (typeof saved === 'string') yield { key, value: saved };
                }
            }

            let momentsCount = 0, incompleteMoments = [];
            async function companions() {
                const list = await moments.get('list');
                if (list === undefined) return {};
                if (!Array.isArray(list)) { report('invalid-record', '名场面手记'); return {}; }
                const kept = [];
                for (const row of list) {
                    if (object(row) && serializable(row)) kept.push({ k: row.id || 'm_' + kept.length, v: row });
                    else report('invalid-record', '名场面手记');
                }
                if (!kept.length) return {};
                if (kept.length !== list.length) { incompleteMoments = kept; return {}; }
                momentsCount = kept.length;
                return { sf_moments_db: { moments: kept } };
            }
            const result = await window.RPBackupTransfer.writeBackup({ entries: entries(), profile: 'light', checkCancelled,
                transformRaw: window.RPBackupFormat.redactEntry, companions,
                progress: info => progress({ message: '正在写入可读取的存档', ...info, cards: cardsSaved }),
                write: text => output.write(text), protection: {
                    async *fragments() {
                        for (const { key, header, readGroup } of brokenGroups) {
                            for (let i = 0; i < header.parts; i++) {
                                const rows = await readGroup(i);
                                if (!rows) continue;
                                fragmentCount++;
                                yield { key, part: i + 1, parts: header.parts, revision: header.revision, value: rows };
                            }
                        }
                        for (const { k, v } of incompleteMoments) {
                            fragmentCount++;
                            yield { key: '名场面手记', id: k, value: v };
                        }
                    },
                    report: () => ({ issueCount, issues, fragmentCount, mirrorReads, cardsSaved }),
                } });
            if (!result.count && !fragmentCount && !momentsCount) throw new Error('暂时没有读到可导出的数据，请复制启动诊断后加群反馈');
            checkCancelled();
            progress({ message: '正在确认文件已写入' });
            const receipt = await output.finish();
            output = null;
            return { ...receipt, ...result, fileName, issueCount, fragmentCount, cardsSaved, mirrorReads };
        } finally {
            for (const reader of readers) reader.close();
            if (output) { try { await output.abort(); } catch (_) {} }
        }
    }

    window.RPStartupDataProtection = Object.freeze({ exportData, skipPreference, serializable });
})();
