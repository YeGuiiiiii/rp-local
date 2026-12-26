import { upgrade, database, listDatabases, deleteStagingDatabase, resultOf, completed, rangeOf, saveSession, removeSession, each, StagingSink, validate, formatStorageError, momentsRank } from './storage.mjs';
import { profile, profiles } from './profiles.mjs';
import { verifyChunks, decodeChat } from './cloud.mjs';

const generateUUID = () => window.RPHubUtils?.generateUUID?.() ?? crypto.randomUUID();
const readSession = (db, id) => resultOf(db.transaction('restore_sessions').objectStore('restore_sessions').get(id));
const commitKey = id => '__rp_restore_commit__:' + id;
const webText = value => String(value ?? '');
const IMAGE_FREEZE_LS_PREFIX = 'rphub-image-freeze::';
const isImageFreezeCacheKey = key => String(key || '').startsWith(IMAGE_FREEZE_LS_PREFIX);
const cancelled = signal => {
    if (signal?.aborted) throw new DOMException('导入已取消', 'AbortError');
};
export async function stageEntries(entries, { limits = profile() } = {}) {
    // [rphub 2.9.147] 暂存写进独立库，不再落到正式库 RPHubDB。
    const db = await database(), id = generateUUID().replace(/-/g, '');
    const sink = new StagingSink(db, id), encoder = new TextEncoder();
    try {
        await saveSession(db, { id, state: 'reading' });
        let index = 0;
        for await (const entry of entries) {
            const array = Array.isArray(entry.value) || !!entry.value?.[Symbol.asyncIterator];
            let part = 0;
            const write = async value => {
                const bytes = encoder.encode(JSON.stringify(value)).length;
                const maxBytes = entry.key === 'rp_hub_characters'
                    ? Math.min(128 * 1048576, Math.max(profiles.at(-1).unitBytes, limits.unitBytes))
                    : limits.unitBytes;
                if (bytes > maxBytes) throw new Error('单条云端数据超过 ' + maxBytes / 1048576 + ' MB，原数据未改动');
                sink.emit({ kind: 'unit', source: 'entries', entry: index, part: part++, value, bytes });
                await sink.flush();
            };
            if (array) { for await (const value of entry.value) await write(value); }
            else await write(entry.value);
            sink.emit({ kind: 'record', source: 'entries', entry: index++, key: entry.key, hasValue: true, array, count: part });
            await sink.flush();
        }
        const result = await validate(db, id, 'entries', async () => {}, limits.collectionBytes);
        await saveSession(db, { id, ...result, source: 'entries', state: 'complete' });
        return id;
    } catch (error) {
        try { await removeSession(db, id); }
        catch (cleanupError) { console.warn('清理导入暂存失败:', cleanupError); }
        if (error && error.name !== 'AbortError') {
            const friendly = formatStorageError(error);
            if (friendly && friendly !== error.message) error.message = friendly;
        }
        throw error;
    }
    finally { db.close(); }
}
async function momentsDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('sf_moments_db', 1);
        let settled = false;
        const timer = setTimeout(() => { settled = true; reject(new Error('名场面数据库打开超时')); }, 15000);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains('moments')) req.result.createObjectStore('moments');
        };
        req.onsuccess = () => { clearTimeout(timer); if (settled) req.result.close(); else resolve(req.result); };
        req.onerror = () => { clearTimeout(timer); reject(req.error); };
        req.onblocked = () => { settled = true; clearTimeout(timer); reject(new Error('名场面数据库被其他页面占用')); };
    });
}
async function writeMoments(value) {
    const db = await momentsDb();
    try {
        const tx = db.transaction('moments', 'readwrite');
        const store = tx.objectStore('moments');
        if (value === undefined) store.delete('list');
        else store.put(value, 'list');
        window.RPHubStorage?.invalidateRollingBackup(store);
        await completed(tx);
    } finally { db.close(); }
}
function annotateApplyError(error, stage, layer, key = '') {
    if (!error || typeof error !== 'object') return error;
    if (!error.importDiagnostics) {
        error.importDiagnostics = {
            stage, layer, key: String(key || ''),
            rawName: String(error.name || 'Error'),
            rawMessage: String(error.message || error || ''),
        };
    }
    return error;
}
async function formatApplyError(error) {
    const detail = error?.importDiagnostics;
    if (!detail) return formatStorageError(error);
    let estimate = '未获取';
    try {
        const value = await navigator.storage?.estimate?.();
        if (Number.isFinite(value?.quota) && value.quota > 0)
            estimate = `已用 ${Number(value.usage) || 0} / 配额 ${value.quota} 字节`;
    } catch (_) {}
    const rawName = String(detail.rawName || 'Error');
    const rawMessage = String(detail.rawMessage || '').slice(0, 300);
    const isDisk = /disk full|ENOSPC/i.test(rawMessage);
    const isQuota = rawName === 'QuotaExceededError' || /quota/i.test(rawMessage);
    let headline = '正式恢复数据失败';
    if (isDisk) headline = '系统报告磁盘写入失败';
    else if (detail.layer === 'localStorage') {
        headline = isQuota
            ? '浏览器偏好存储（localStorage）配额不足；这不是运行内存结论，也不代表手机整盘已满'
            : '浏览器偏好存储（localStorage）写入失败';
    } else if (detail.stage === 'indexeddb-commit') {
        headline = isQuota
            ? 'IndexedDB 正式恢复事务提交失败：浏览器报告存储配额不足'
            : 'IndexedDB 正式恢复事务提交失败';
    } else if (detail.layer === 'IndexedDB') {
        headline = isQuota
            ? 'IndexedDB 正式数据写入失败：浏览器报告存储配额不足'
            : 'IndexedDB 正式数据写入失败';
    }
    const recovery = error.recoveryRequired
        ? '原数据恢复未完成，请重新打开软件继续恢复'
        : '失败发生在主事务提交前，原数据已恢复';
    const original = rawName + (rawMessage && rawMessage !== rawName ? '：' + rawMessage : '');
    return `${headline}。${recovery}。（存储诊断：阶段=${detail.stage}；存储层=${detail.layer}`
        + `；key=${detail.key || '未记录'}；原始异常=${original}；WebView ${estimate}）`;
}
function writeWeb(items) {
    for (const { key, value } of items) {
        try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
            if (localStorage.getItem(key) !== value) throw new Error('偏好设置写入失败：' + key);
        } catch (error) {
            throw annotateApplyError(error, 'localStorage-write', 'localStorage', key);
        }
    }
}
async function discardPreparedCards(main, session) {
    if (!session.cardRevision) return;
    const tx = main.transaction('store', 'readwrite'), store = tx.objectStore('store');
    for (const prefix of ['__rp_card__:', '__rp_card_image__:']) {
        const start = prefix + session.cardRevision + ':';
        store.delete(IDBKeyRange.bound(start, start + '\uffff'));
    }
    await completed(tx);
}
async function recoverSession(main, session) {
    const key = commitKey(session.id);
    const committed = session.state === 'applied' || await resultOf(main.transaction('store').objectStore('store').get(key));
    if (session.state === 'applying' || session.state === 'applied') {
        if (committed && session.imageProviders)
            await window.RPImageProviders.persistConfig(session.imageProviders);
        const items = committed ? session.web : session.oldWeb;
        if (!committed && session.hasMoments) await writeMoments(session.oldMoments);
        writeWeb(items);
        for (const { key, value } of items) {
            if (value === null) await window.RPLocalStore?.remove('__ls__:' + key);
            else await window.RPLocalStore?.save('__ls__:' + key, value);
        }
    }
    if (!committed) await discardPreparedCards(main, session);
}

export async function recover(main, dbList) {
    // 会话与暂存数据在独立库里；恢复动作只碰正式库的 store。
    if (dbList === undefined) dbList = await listDatabases();
    let hasStagingDb = !Array.isArray(dbList) || dbList.some(item => item?.name === 'RPHubStagingDB');
    if (hasStagingDb) {
        let stage = null;
        try {
            stage = await database();
        } catch (stageError) {
            const existingKeys = await window.RPHubStorage.readStorageKeys(main);
            if (existingKeys.some(key => key.startsWith('__rp_restore_commit__:'))) {
                const failure = new Error(formatStorageError(stageError));
                failure.cause = stageError;
                throw failure;
            }
            console.warn('清理暂存库失败，已跳过：', stageError);
            await deleteStagingDatabase();
            hasStagingDb = false;
        }
        if (stage) {
            window.RPLocalStore?.setWebWritesPaused(true);
            try {
                const sessions = await resultOf(stage.transaction('restore_sessions').objectStore('restore_sessions').getAll());
                for (const session of sessions) {
                    await recoverSession(main, session);
                    await removeSession(stage, session.id);
                }
            } finally {
                window.RPLocalStore?.setWebWritesPaused(false);
                stage.close();
            }
        }
    }
    const keys = await window.RPHubStorage.readStorageKeys(main);
    const markers = keys.filter(key => key.startsWith('__rp_restore_commit__:'));
    if (markers.length) {
        const tx = main.transaction('store', 'readwrite');
        markers.forEach(key => tx.objectStore('store').delete(key));
        await completed(tx);
    }
    // 老版本把暂存表建在正式库里，那些行还占着逻辑空间；新代码不再读它们，顺手清空。
    //   注意：IndexedDB 删行不会立刻缩小文件，但至少让「压缩存储」重写时不再搬这几张废表。
    const legacy = ['restore_sessions', 'restore_units', 'restore_records', 'restore_web', 'restore_companions']
        .filter(name => main.objectStoreNames.contains(name));
    if (legacy.length) {
        try {
            const tx = main.transaction(legacy, 'readwrite');
            legacy.forEach(name => tx.objectStore(name).clear());
            await completed(tx);
        } catch (error) { /* 清不掉不影响使用 */ }
    }
    // 暂存库已清空：整库删掉，把空间还给系统（这是本版的核心目的）。
    if (hasStagingDb) await deleteStagingDatabase();
}
async function prepareExtras(db, session) {
    const web = new Map(), skippedImageFreeze = new Set();
    const markImageFreeze = key => {
        if (!isImageFreezeCacheKey(key)) return false;
        // null 复用现有恢复日志：提交后同时删除 localStorage 与本机镜像；提交前失败仍由 oldWeb 还原。
        // 只处理备份实际涉及的作用域，分批导入不会清掉其它角色或分支的固定记录。
        web.set(key, null);
        skippedImageFreeze.add(key);
        return true;
    };
    await each(db, 'restore_web', rangeOf(session.id), item => {
        if (!markImageFreeze(item.key)) web.set(item.key, webText(item.value));
    });
    for (const record of session.plan.filter(item => item.key.startsWith('__ls__:'))) {
        const key = record.key.slice(7);
        if (markImageFreeze(key)) continue;
        const unit = await resultOf(db.transaction('restore_units').objectStore('restore_units')
            .get([session.id, session.source, record.entry, 0]));
        if (record.array) throw new Error('偏好设置格式错误：' + record.key);
        if (!unit) throw new Error('暂存记录不完整：' + record.key);
        web.set(key, webText(unit.value));
    }
    if ([...web].reduce((total, [key, value]) => total + (key.length + (value === null ? 0 : value.length)) * 2, 0) > 16 * 1048576)
        throw new Error('偏好设置体积超过 16 MB');
    let priority = Infinity, bytes = 0, parts = 0, moments;
    const maxMomentsBytes = Math.max(32 * 1048576, Number(session.unitBytes) || 0);
    // 快速模式和自定义选导都须明确授权；保留旧暂存及云恢复的兼容路径。
    const guarded = session.mode === 'quick' || session.selective;
    if (!guarded || session.includeMoments === true) await each(db, 'restore_companions', rangeOf(session.id), item => {
        const rank = momentsRank(item);
        if (rank < 0 || rank > priority) return;
        if (rank < priority) { priority = rank; bytes = 0; parts = 0; moments = []; }
        parts++;
        bytes += item.bytes;
        if (bytes > maxMomentsBytes) return;
        const record = item.value;
        const value = record && typeof record === 'object' && Object.prototype.hasOwnProperty.call(record, 'v') ? record.v : record;
        if ((record?.k ?? record?.key) === 'list' && Array.isArray(value)) {
            for (const moment of value) moments.push(moment);
        } else moments.push(value);
    });
    if (guarded && session.includeMoments === true && (session.selective || session.moments || moments || session.summary?.hasMoments)
        && (!moments || priority !== session.moments?.rank || bytes !== session.moments.bytes || parts !== session.moments.parts))
        throw new Error('名场面手记暂存不完整，请重新导入');
    if (bytes > maxMomentsBytes)
        throw new Error('名场面数据超过 ' + maxMomentsBytes / 1048576 + ' MB，请切换读取档位或拆分备份');
    return {
        web: [...web].map(([key, value]) => ({ key, value })),
        moments,
        imageFreezeSkipped: skippedImageFreeze.size,
    };
}
async function prepareCharacters(main, stage, session, restoreValue, signal, progress) {
    const record = session.plan.find(item => item.key === 'rp_hub_characters');
    if (!record) return null;
    await discardPreparedCards(main, session);
    session.cardRevision = generateUUID().replace(/-/g, '');
    await saveSession(stage, session);
    const cards = [], ids = new Set();
    for (let part = 0; part < record.count; part++) {
        cancelled(signal);
        const unit = await resultOf(stage.transaction('restore_units').objectStore('restore_units')
            .get([session.id, session.source, record.entry, part]));
        const card = restoreValue(unit?.value);
        // [rphub 2.9.036] 原先这条在 validate() 里靠回扫 62MB 分片来查，现在挪到真正用到的地方。
        if (!card || typeof card !== 'object' || Array.isArray(card))
            throw new Error('角色卡内容不是对象，原数据未改动');
        if (card.rphubCardStub === 1 || card.avatar?.rphubCardImage === 1)
            throw new Error('备份缺少完整角色卡内容，原数据未改动');
        const uuid = card.uuid || generateUUID();
        if (ids.has(uuid)) throw new Error('角色卡标识重复，原数据未改动');
        ids.add(uuid);
        const summary = { ...await window.RPHubStorage.toCharacterStub(card), uuid,
            rphubCardRevision: session.cardRevision };
        cards.push(summary);
        window.RPLocalStore?.assignFolders(cards, false);
        Object.assign(card, { uuid, importedName: summary.importedName, storageFolder: summary.storageFolder });
        const suffix = session.cardRevision + ':' + uuid;
        const tx = main.transaction('store', 'readwrite'), store = tx.objectStore('store');
        if (typeof card.avatar === 'string' && card.avatar.startsWith('data:') && card.avatar.length >= 65536) {
            store.put({ uuid, storageFolder: card.storageFolder, avatar: card.avatar }, '__rp_card_image__:' + suffix);
            card.avatar = { rphubCardImage: 1 };
        }
        store.put(card, '__rp_card__:' + suffix);
        await completed(tx);
        progress?.(part + 1);
    }
    return { rphubCardLibrary: 1, cards };
}
export async function apply(id, options) {
    const main = await window.RPHubStorage.initDB(), stage = await database();
    let retain = false;
    try {
        return await applySession(main, stage, id, options);
    } catch (error) {
        retain = !!error?.recoveryRequired;
        // 恢复未完成时绝不能套用「原数据未改动」或「已取消」的普通错误提示。
        if (retain && (error.committed || !error.importDiagnostics)) throw error;
        if (error && error.name !== 'AbortError') {
            const friendly = error.importDiagnostics ? await formatApplyError(error) : formatStorageError(error);
            if (friendly && friendly !== error.message) {
                // DOMException.message is read-only in WebView. Assigning the friendly
                // text silently fails, so preserve the cause on a writable Error.
                const failure = new Error(friendly);
                failure.name = error.name || 'Error';
                failure.cause = error;
                failure.importDiagnostics = error.importDiagnostics;
                failure.recoveryRequired = !!error.recoveryRequired;
                throw failure;
            }
        }
        throw error;
    } finally {
        try { if (!retain) await removeSession(stage, id); }
        catch (error) { retain = true; console.warn('清理导入暂存失败:', error); }
        finally { stage.close(); }
        if (!retain) {
            try {
                const tx = main.transaction('store', 'readwrite');
                tx.objectStore('store').delete(commitKey(id));
                await completed(tx);
            } catch (error) { console.warn('清理导入提交标记失败:', error); }
            await deleteStagingDatabase();
        }
    }
}

// 默认备份的空字段是脱敏占位。保留本机整组连接，禁止把本机密钥拼到导入地址上。
function retainLocalConnections(key, incoming, local) {
    if (!incoming || !local || typeof incoming !== 'object' || typeof local !== 'object'
        || Array.isArray(incoming) || Array.isArray(local)) return;
    const keep = (fields, target = incoming, source = local) => {
        for (const field of fields) {
            if (Object.prototype.hasOwnProperty.call(source, field)) target[field] = source[field];
            else delete target[field];
        }
    };
    if (key === 'rp_hub_novel_library') {
        const incomingProviders = incoming.globalSettings?.providers;
        const localProviders = local.globalSettings?.providers;
        if (Array.isArray(incomingProviders) && Array.isArray(localProviders)) {
            const byId = new Map(localProviders.filter(provider => provider?.id && provider.apiKey).map(provider => [provider.id, provider]));
            for (const provider of incomingProviders) {
                const saved = byId.get(provider?.id);
                if (provider?.apiUrl && !provider.apiKey && saved?.apiUrl === provider.apiUrl) provider.apiKey = saved.apiKey;
            }
        }
        return;
    }
    if (key === 'rp_hub_memory_settings') {
        if (!incoming.memoryApiKey && local.memoryApiKey) {
            keep(['memoryApiKey', 'memoryApiUrl', 'memoryApiProviderId', 'classicModel', 'embeddingModel', 'embeddingApiProviderId']);
        }
        return;
    }
    const hasMain = obj => obj.apiKey || Object.values(obj.apiProviderKeys || {}).some(Boolean);
    const retainMain = !hasMain(incoming) && hasMain(local);
    if (retainMain) {
        keep(['apiUrl', 'apiKey', 'apiProviderId', 'apiProviderKeys', 'customApiUrl', 'customApiProviders',
            'apiProviderModels', 'model']);
    }
    // 模板允许回退到主接口密钥，主接口保留时同时保留模板路由。
    if (!incoming.uiTemplateApiKey && (retainMain || local.uiTemplateApiKey)) {
        keep(['uiTemplateApiKey', 'uiTemplateApiUrl', 'uiTemplateProviderId', 'uiTemplateModel']);
    }
    const work = local.workbenchImage;
    if ((work?.sta1nKey || work?.customKey) && !incoming.workbenchImage?.sta1nKey && !incoming.workbenchImage?.customKey) {
        incoming.workbenchImage = { ...incoming.workbenchImage };
        keep(['sta1nKey', 'customKey', 'customUrl', 'station', 'sharedConfigMigrated'], incoming.workbenchImage, work);
    }
}

async function applySession(main, stage, id, { beforeApply, restoreValue, signal, progress, onCommitted, mode, includeMoments }) {
    const session = await readSession(stage, id);
    if (session?.state !== 'complete') throw new Error('暂存数据不可用，请重新选择文件');
    const quick = session.mode === 'quick';
    if (('mode' in session && !quick) || (mode !== undefined && mode !== session.mode)
        || (includeMoments !== undefined && includeMoments !== session.includeMoments)
        || (session.dataProtection && !session.selective)
        || (quick && (session.selective !== false || typeof session.includeMoments !== 'boolean'))
        || ((quick || session.selective) && session.includeMoments !== true && (session.moments || session.summary?.hasMoments)))
        throw new Error('导入授权与暂存清单不一致，请重新选择文件');
    const deleted = new Set(session.deleted);
    const records = session.plan.filter(item => !item.key.startsWith('__ls__:')
        && item.key !== '__rp_local_mirror_revision'
        && !item.key.startsWith('__rp_restore_commit__:')
        && !item.key.startsWith('rp_hub_b1_memory_state_') && !deleted.has(item.key));
    const cardCount = session.plan.find(item => item.key === 'rp_hub_characters')?.count || 0;
    const totalWork = cardCount + records.length + 1;
    const extras = await prepareExtras(stage, session);
    if (quick && !session.plan.length && extras.moments === undefined) throw new Error('备份没有可用的主库条目');
    cancelled(signal);
    await beforeApply();
    await window.RPLocalStore?.flush();
    window.RPHubStorage.setWritesPaused(true);
    window.RPLocalStore?.setWebWritesPaused(true);
    let journal, committed = false, recoveryRequired = false;

    const readRecordValue = async record => {
        cancelled(signal);
        const prefix = [session.id, session.source, record.entry];
        const incomplete = () => new Error('暂存记录不完整：' + record.key);
        if (!record.array) {
            const unit = await resultOf(stage.transaction('restore_units').objectStore('restore_units')
                .get([...prefix, 0]));
            cancelled(signal);
            if (!unit) throw incomplete();
            return restoreValue(unit.value);
        }
        const value = [];
        const appendOne = unit => {
            cancelled(signal);
            if (!Object.prototype.hasOwnProperty.call(unit, 'value')) throw incomplete();
            if (unit.part !== value.length || value.length >= record.count) throw incomplete();
            value.push(restoreValue(unit.value));
            cancelled(signal);
        };
        const append = unit => {
            if (!Object.prototype.hasOwnProperty.call(unit, 'rows')) return appendOne(unit);
            if (!record.key.startsWith('rp_hub_chat_') || unit.part !== value.length
                || !Array.isArray(unit.rows) || !unit.rows.length || unit.rows.length > 128) throw incomplete();
            for (const row of unit.rows) appendOne(row);
        };
        const range = rangeOf(...prefix);
        const size = record.maxPartBytes;
        const pageSize = Number.isSafeInteger(size) && size > 0 ? Math.min(128, Math.floor(2 * 1048576 / size)) : 0;
        // 旧暂存、空数组和超预算分片走游标；即使 count 为零，也要检查是否有多余分片。
        if (!pageSize) {
            await each(stage, 'restore_units', range, append);
        } else {
            const tx = stage.transaction('restore_units');
            const store = tx.objectStore('restore_units');
            let failure;
            const readPage = bounds => {
                const request = store.getAll(bounds, pageSize);
                request.onsuccess = () => {
                    try {
                        const page = request.result;
                        for (const unit of page) append(unit);
                        // 满页时继续查到范围末尾，不以声明的 count 截断，防止漏检多余片。
                        if (page.length === pageSize) {
                            readPage(IDBKeyRange.bound([...prefix, page[page.length - 1].part], range.upper, true));
                        }
                    } catch (error) { failure = error; tx.abort(); }
                };
            };
            readPage(range);
            try { await completed(tx); } catch (error) { throw failure || error; }
        }
        cancelled(signal);
        if (value.length !== record.count) throw incomplete();
        return value;
    };

    try {
        const settingsRecord = records.find(item => item.key === 'rp_hub_settings');
        const settings = settingsRecord && await readRecordValue(settingsRecord);
        const imageProviders = Object.prototype.hasOwnProperty.call(settings ?? {}, 'imageProviderBackup')
            ? window.RPImageProviders.validateConfig(settings.imageProviderBackup) : undefined;
        if (settings && typeof settings === 'object') {
            delete settings.imageProviderBackup;
            if (imageProviders) settings.imageGenKey = imageProviders.profiles.find(item => item.id === 'builtin').key;
            // Older archives do not identify the provider that owned this key.
            else delete settings.imageGenKey;
        }
        const oldCardKeys = cardCount || session.plan.some(item => item.key === 'rp_hub_characters')
            ? (await window.RPHubStorage.readStorageKeys(main))
            .filter(key => key.startsWith('__rp_card__:') || key.startsWith('__rp_card_image__:')) : [];
        const characters = await prepareCharacters(main, stage, session, restoreValue, signal,
            done => progress?.(done, totalWork, '正在整理角色卡 ' + done + ' / ' + cardCount));
        const snapshot = {
            id, state: 'applying', web: extras.web, cardRevision: session.cardRevision, imageProviders,
            oldWeb: extras.web.map(({ key }) => ({ key, value: localStorage.getItem(key) })),
            hasMoments: extras.moments !== undefined,
        };
        if (snapshot.hasMoments) {
            const moments = await momentsDb();
            try { snapshot.oldMoments = await resultOf(moments.transaction('moments').objectStore('moments').get('list')); }
            finally { moments.close(); }
        }
        await saveSession(stage, snapshot);
        journal = snapshot;
        cancelled(signal);
        if (journal.hasMoments) await writeMoments(extras.moments.map(value => restoreValue(value)));
        cancelled(signal);

        await new Promise((resolve, reject) => {
            const tx = main.transaction('store', 'readwrite', { durability: 'strict' });
            const store = tx.objectStore('store');
            const marker = commitKey(id);
            let failure, index = 0, commitPending = false, activeWriteKey = '';
            const fail = error => {
                failure ||= error;
                try { tx.abort(); } catch (_) {}
            };
            const abort = () => fail(new DOMException('导入已取消', 'AbortError'));
            const settle = error => {
                signal?.removeEventListener('abort', abort);
                if (error) reject(error); else resolve();
            };
            tx.oncomplete = () => settle();
            tx.onabort = () => {
                const error = failure || tx.error || new Error('导入事务失败');
                if (!failure && error.name !== 'AbortError') {
                    annotateApplyError(error,
                        commitPending ? 'indexeddb-commit' : 'indexeddb-write',
                        'IndexedDB', commitPending ? marker : activeWriteKey);
                }
                settle(error);
            };
            store.fail = fail;
            signal?.addEventListener('abort', abort, { once: true });

            const next = () => {
                cancelled(signal);
                if (index === records.length) {
                    window.RPHubStorage?.invalidateRollingBackup(store);
                    writeWeb(extras.web);
                    try { store.put(true, marker); }
                    catch (error) {
                        throw annotateApplyError(error, 'indexeddb-commit-marker', 'IndexedDB', marker);
                    }
                    commitPending = true;
                    return;
                }
                const record = records[index];
                let ready = false, value, error;
                const load = record.key === 'rp_hub_characters' ? Promise.resolve(characters)
                    : record === settingsRecord ? Promise.resolve(settings) : readRecordValue(record);
                load.then(result => { value = result; ready = true; }, failure => { error = failure; ready = true; });
                // Keep the transaction active while reading one record from the separate staging database.
                const pump = () => {
                    const readyToWrite = ready;
                    const protect = readyToWrite && !imageProviders && (record === settingsRecord || record.key === 'rp_hub_memory_settings'
                        || record.key === 'rp_hub_novel_library');
                    const request = store.get(protect ? record.key : marker);
                    request.onsuccess = () => {
                        try {
                            cancelled(signal);
                            if (!readyToWrite) { pump(); return; }
                            if (error) throw error;
                            if (protect) retainLocalConnections(record.key, value, request.result);
                            for (const entry of window.RPHubStorage.prepareRestoredMemoryEntries([{ key: record.key, value }])) {
                                activeWriteKey = entry.key;
                                try { window.RPHubStorage.putStoredRecord(store, entry.value, entry.key); }
                                catch (writeError) {
                                    throw annotateApplyError(writeError, 'indexeddb-write', 'IndexedDB', entry.key);
                                }
                            }
                            index++;
                            progress?.(cardCount + index, totalWork);
                            next();
                        } catch (error) { fail(error); }
                    };
                };
                pump();
            };
            const beginWrites = () => {
                store.delete('__rp_local_mirror_revision');
                oldCardKeys.forEach(key => store.delete(key));
                for (const key of deleted) {
                    for (const entry of window.RPHubStorage.prepareRestoredMemoryEntries([
                        { key: key.replace('rp_hub_classic_memories_', 'rp_hub_b1_memory_state_'),
                            value: { schema: 1, revision: generateUUID().replace(/-/g, ''), deleted: true } }
                    ])) store.put(entry.value, entry.key);
                    window.RPHubStorage.deleteStoredRecord(store, key);
                }
                next();
            };
            try {
                if (session.dataProtection && characters) {
                    const ids = new Set(characters.cards.map(card => card.uuid));
                    const request = store.get('rp_hub_characters');
                    request.onsuccess = () => {
                        try {
                            const current = request.result;
                            const cards = Array.isArray(current) ? current : current?.cards;
                            if (current != null && (!Array.isArray(cards) || cards.some(card => !ids.has(card?.uuid)))) {
                                throw new Error('本机还有未包含在保护文件中的角色卡。请取消勾选角色卡，或在空的应用数据环境恢复');
                            }
                            beginWrites();
                        } catch (error) { fail(error); }
                    };
                } else beginWrites();
            } catch (error) { fail(error); }
        });
        committed = true;
        onCommitted?.();
        // [rphub 2.9.043] 收尾两件事：写本机文件副本、回收暂存库。文案说明「只需一次」。
        progress?.(totalWork - 1, totalWork, '正在写入本机存档（只需一次，之后启动更快）');
        await (window.RPHubStorage.syncLocalFiles?.() ?? null);
        await recoverSession(main, journal);
        progress?.(totalWork, totalWork);
        return { imageFreezeSkipped: extras.imageFreezeSkipped };
    } catch (error) {
        if (committed) {
            recoveryRequired = true;
            // DOMException.message 只读；直接赋值可能抛出 TypeError，进而误删恢复日志与提交标记。
            const failure = new Error('本机存档保存未完成，请重新打开软件继续恢复：' + (error?.message || String(error)));
            failure.cause = error;
            failure.recoveryRequired = true;
            failure.committed = true;
            failure.importDiagnostics = error?.importDiagnostics;
            throw failure;
        }
        try {
            if (journal) await recoverSession(main, journal);
            else await discardPreparedCards(main, session);
        } catch (rollbackError) {
            recoveryRequired = true;
            const failure = new Error('恢复原数据未完成，请重新打开软件自动恢复：' + (rollbackError?.message || String(rollbackError)));
            failure.cause = rollbackError;
            failure.recoveryRequired = true;
            failure.importDiagnostics = rollbackError?.importDiagnostics;
            throw failure;
        }
        throw error;
    } finally {
        if (!committed && !recoveryRequired) {
            window.RPHubStorage.setWritesPaused(false);
            window.RPLocalStore?.setWebWritesPaused(false);
        }
    }
}
window.RPStreamImport = { upgrade, database, listDatabases, recover, apply, stageEntries, readSession, removeSession, profile, profiles, verifyChunks, decodeChat };
