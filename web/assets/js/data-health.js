(function () {
    'use strict';

    // Match the persisted JSON view without constructing a second copy of a card or history.
    // String pieces end on complete surrogate pairs, so UTF-8 sizes also match JSON.stringify.
    function* stringParts(value) {
        yield '"';
        for (let start = 0; start < value.length;) {
            let end = Math.min(start + 8192, value.length);
            const last = value.charCodeAt(end - 1), next = value.charCodeAt(end);
            if (end < value.length && last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) end--;
            yield JSON.stringify(value.slice(start, end)).slice(1, -1);
            start = end;
        }
        yield '"';
    }
    function* jsonParts(value, ancestors = new Set(), omitRootId = false) {
        if (typeof value === 'string') { yield* stringParts(value); return; }
        if (value === null || typeof value !== 'object') { yield JSON.stringify(value) ?? 'null'; return; }
        if (value instanceof Date && !omitRootId) { yield* stringParts(value.toISOString()); return; }
        if (ancestors.has(value) || ancestors.size >= 96) throw new Error('体检数据结构异常，请检查原始存档');
        ancestors.add(value);
        try {
            const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : null;
            // A template signature uses {...template, id: undefined}; even an unusual array
            // template therefore has object keys at its root, while nested arrays stay arrays.
            const array = !omitRootId && (Array.isArray(value) || ArrayBuffer.isView(value) || bytes);
            if (array) {
                // unwrapForStorage stores typed arrays as ordinary arrays and a DataView as [].
                const source = bytes || value, length = Number(source.length) || 0;
                yield '[';
                for (let i = 0; i < length; i++) {
                    if (i) yield ',';
                    yield* jsonParts(source[i], ancestors);
                }
                yield ']';
            } else {
                yield '{';
                let first = true;
                for (const key of Object.keys(value)) {
                    if (omitRootId && key === 'id') continue;
                    const item = value[key];
                    if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue;
                    if (!first) yield ',';
                    first = false;
                    yield* stringParts(key);
                    yield ':';
                    yield* jsonParts(item, ancestors);
                }
                yield '}';
            }
        } finally { ancestors.delete(value); }
    }
    const utf8Bytes = text => {
        let count = 0;
        for (let i = 0; i < text.length; i++) {
            const ch = text.charCodeAt(i);
            if (ch < 0x80) count++;
            else if (ch < 0x800) count += 2;
            else if (ch >= 0xd800 && ch <= 0xdbff && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) {
                count += 4; i++;
            } else count += 3;
        }
        return count;
    };
    const measure = value => {
        let bytes = 0;
        for (const text of jsonParts(value ?? null)) bytes += utf8Bytes(text);
        return bytes;
    };
    const measureWithYield = async (value, pause) => {
        let bytes = 0, steps = 0;
        for (const text of jsonParts(value ?? null)) {
            bytes += utf8Bytes(text);
            if (++steps % 128 === 0 || text.length >= 4096) await pause();
        }
        return bytes;
    };
    const fingerprint = async (value, pause) => {
        let a = 2166136261, b = 5381, bytes = 0, steps = 0;
        for (const text of jsonParts(value && typeof value === 'object' ? value : {}, new Set(), true)) {
            bytes += utf8Bytes(text);
            for (let i = 0; i < text.length; i++) {
                const ch = text.charCodeAt(i);
                a = Math.imul(a ^ ch, 16777619) >>> 0;
                b = Math.imul(b, 33) ^ ch;
            }
            if (++steps % 128 === 0 || text.length >= 4096) await pause();
        }
        return bytes + ':' + a + ':' + (b >>> 0);
    };
    const sameTemplate = async (left, right, pause) => {
        const parts = item => jsonParts(item && typeof item === 'object' ? item : {}, new Set(), true);
        const a = parts(left), b = parts(right);
        let steps = 0;
        while (true) {
            const x = a.next(), y = b.next();
            if (x.done || y.done) return x.done === y.done;
            if (x.value !== y.value) return false;
            if (++steps % 128 === 0 || x.value.length >= 4096) await pause();
        }
    };
    const duplicateTemplates = async (templates, pause) => {
        let removedCount = 0, savedBytes = 0;
        if (!Array.isArray(templates)) return { removedCount, savedBytes };
        const seen = new Map();
        for (const template of templates) {
            const key = await fingerprint(template, pause), candidates = seen.get(key);
            let same = false;
            if (candidates) for (const previous of candidates) {
                if (await sameTemplate(previous, template, pause)) { same = true; break; }
            }
            // A hash match is only an index; exact token comparison decides whether content matches.
            if (same) {
                removedCount++; savedBytes += await measureWithYield(template, pause);
            } else if (candidates) candidates.push(template);
            else seen.set(key, [template]);
        }
        return { removedCount, savedBytes };
    };
    const base64Code = ch => (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122)
        || (ch >= 48 && ch <= 57) || ch === 43 || ch === 47 || ch === 61;
    const noteImages = async (value, images, pause, ancestors = new Set()) => {
        if (typeof value === 'string') {
            const headers = /data:image\/[a-zA-Z0-9.+-]+;base64,/g;
            let header;
            while ((header = headers.exec(value))) {
                let end = headers.lastIndex;
                while (end < value.length && base64Code(value.charCodeAt(end))) {
                    end++;
                    if ((end & 8191) === 0) await pause();
                }
                if (end === headers.lastIndex) continue;
                let hash = 2166136261;
                for (let i = header.index; i < end; i++) {
                    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619) >>> 0;
                    if ((i & 8191) === 0) await pause();
                }
                const length = end - header.index, key = length + ':' + hash.toString(36);
                const info = images.get(key) || { count: 0, sampleLength: length };
                info.count++; images.set(key, info);
                headers.lastIndex = end;
            }
            return;
        }
        if (!value || typeof value !== 'object' || value instanceof Date || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return;
        if (ancestors.has(value) || ancestors.size >= 96) throw new Error('体检图片引用结构异常');
        ancestors.add(value);
        try {
            if (Array.isArray(value)) {
                for (const item of value) await noteImages(item, images, pause, ancestors);
            } else for (const key of Object.keys(value)) {
                const item = value[key];
                if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue;
                await noteImages(key, images, pause, ancestors); await noteImages(item, images, pause, ancestors);
            }
        } finally { ancestors.delete(value); }
    };
    // Equivalent to buildTurnIndex's last K paired turns, using numeric cache totals only.
    // Non-conversation messages break a merge but do not discard its pending user group.
    const retentionCounter = keep => {
        const turns = [];
        let current = null, pending = false, count = 0, bytes = 0;
        const finishGroup = () => {
            if (!current) return;
            if (current.role === 'user') pending = true;
            else if (pending) {
                turns.push({ count: current.count, bytes: current.bytes });
                if (turns.length > keep) turns.shift();
                pending = false;
            }
            current = null;
        };
        return {
            add(message, cacheSize) {
                if (!message || typeof message !== 'object') return;
                const role = message.role;
                const cached = role === 'assistant' && typeof message.renderedContent === 'string' && message.renderedContent.length > 0;
                const size = cached ? cacheSize : 0;
                if (cached) { count++; bytes += size; }
                if (role !== 'user' && role !== 'assistant') { finishGroup(); return; }
                const preventMerge = message._preventContextMerge === true;
                if (!current || current.role !== role || current.preventMerge || preventMerge) {
                    finishGroup(); current = { role, preventMerge, count: 0, bytes: 0 };
                }
                if (cached) { current.count++; current.bytes += size; }
            },
            finish() {
                finishGroup();
                return { count: count - turns.reduce((n, turn) => n + turn.count, 0),
                    bytes: bytes - turns.reduce((n, turn) => n + turn.bytes, 0) };
            }
        };
    };
    const entrySize = (key, valueBytes) => measure({ key, value: null }) - 4 + valueBytes;

    async function scan({ entries, readCharacter, includeEntry = () => true, slimEntry = entry => entry,
        logicalKey = key => String(key).replace(/^rp_hub_/, ''), keepFloors = 3,
        activeOwners = new Set(), tokenUsageLimit = 1000, bucketOf = () => '其他', onProgress = () => {} }) {
        const result = { totalBytes: 0, duplicateUiCount: 0, duplicateUiBytes: 0, duplicateUiTargets: [],
            oldUiCacheCount: 0, oldUiCacheBytes: 0, oldUiCacheKeys: [], imageDataUrls: new Map(),
            orphanChatKeys: [], orphanChatBytes: 0, orphanChatCount: 0,
            backupTotalBytes: 0, backupCount: 0, bucketStat: new Map(), characterSizes: [],
            legacyBackupCount: 0, legacyBackupBytes: 0, legacyBackupKeys: [], items: [] };
        const keep = Math.max(1, Math.min(20, Math.round(Number(keepFloors) || 3)));
        let yieldedAt = Date.now();
        const pause = async () => {
            if (Date.now() - yieldedAt >= 12) {
                await new Promise(resolve => setTimeout(resolve, 0)); yieldedAt = Date.now();
            }
        };
        const checkpoint = async detail => {
            await onProgress(detail);
            await pause();
        };
        const measureAsync = value => measureWithYield(value, pause);
        const noteCache = async (counter, row) => counter.add(row, row?.role === 'assistant'
            && typeof row.renderedContent === 'string' && row.renderedContent.length > 0 ? await measureAsync(row.renderedContent) : 0);
        const noteTemplates = async (templates, target) => {
            const duplicates = await duplicateTemplates(templates, pause);
            if (duplicates.removedCount) {
                result.duplicateUiCount += duplicates.removedCount;
                result.duplicateUiBytes += duplicates.savedBytes;
                result.duplicateUiTargets.push(target);
            }
        };
        for await (const entry of entries) {
            const key = entry.key, logical = logicalKey(key), included = includeEntry(entry);
            await checkpoint({ key, phase: 'entry' });
            let valueBytes = 0, backupValueBytes = 0;
            const chat = logical.startsWith('chat_');
            const retention = chat ? retentionCounter(keep) : null;
            const characterLibrary = logical === 'characters' && (Array.isArray(entry.value)
                || (entry.value?.rphubCardLibrary === 1 && Array.isArray(entry.value.cards)));
            if (characterLibrary || entry.backupParts) {
                valueBytes = 2; backupValueBytes = 2;
                let rowCount = 0;
                const groups = characterLibrary ? async function* () { yield Array.isArray(entry.value) ? entry.value : entry.value.cards; }
                    : (typeof entry.backupParts === 'function' ? entry.backupParts : async function* () { yield* entry.backupParts; });
                for await (const group of groups()) {
                    if (!Array.isArray(group)) throw new Error('体检分块格式异常');
                    for (let i = 0; i < group.length; i++) {
                        if (!Object.prototype.hasOwnProperty.call(group, i)) throw new Error('体检分块有缺项');
                        const row = characterLibrary ? await readCharacter(group[i]) : group[i];
                        if (rowCount++) { valueBytes++; backupValueBytes++; }
                        valueBytes += await measureAsync(row);
                        if (retention) await noteCache(retention, row);
                        if (characterLibrary) {
                            await noteTemplates(row?.uiTemplates, row?.name || '未命名角色');
                            await noteImages(row, result.imageDataUrls, pause);
                        }
                        if (included) {
                            const transformed = slimEntry({ key, value: [row] });
                            if (!Array.isArray(transformed.value) || transformed.value.length !== 1) throw new Error('体检备份范围转换不完整');
                            const slim = transformed.value[0], size = await measureAsync(slim);
                            backupValueBytes += size;
                            if (characterLibrary && slim && typeof slim === 'object') result.characterSizes.push({
                                name: String(slim.name || slim.characterName || '未命名角色'), bytes: size,
                                avatarBytes: utf8Bytes(typeof slim.avatar === 'string' ? slim.avatar : '')
                            });
                        }
                        await checkpoint({ key, phase: characterLibrary ? 'character' : 'row', row: rowCount });
                    }
                }
            } else {
                const value = entry.value;
                valueBytes = await measureAsync(value);
                if (chat && Array.isArray(value)) for (const message of value) await noteCache(retention, message);
                if (logical === 'global_ui_templates') {
                    await noteTemplates(value, '全局 UI 模板'); await noteImages(value, result.imageDataUrls, pause);
                }
                if (logical === 'token_usage_history' && Array.isArray(value) && value.length > tokenUsageLimit) {
                    let excessBytes = 2;
                    for (let i = tokenUsageLimit; i < value.length; i++) {
                        if (i > tokenUsageLimit) excessBytes++;
                        excessBytes += await measureAsync(value[i]);
                    }
                    result.items.push({ id: 'token-usage', label: '用量记录超限',
                        detail: `保留最近 ${tokenUsageLimit} 条，可清理 ${value.length - tokenUsageLimit} 条。`,
                        bytes: excessBytes, count: value.length - tokenUsageLimit, cleanable: true, action: 'trim-token-usage' });
                }
                if (included) backupValueBytes = await measureAsync(slimEntry(entry).value);
            }
            result.totalBytes += valueBytes;
            if (retention) {
                const old = retention.finish();
                if (old.count) {
                    result.oldUiCacheCount += old.count; result.oldUiCacheBytes += old.bytes;
                    result.oldUiCacheKeys.push(key);
                }
            }
            if (chat) {
                const owner = String(logical.slice(5)).split('__branch__')[0];
                if (owner && !activeOwners.has(owner)) {
                    result.orphanChatCount++; result.orphanChatBytes += valueBytes; result.orphanChatKeys.push(key);
                }
            }
            if (logical.startsWith('auto_backup_') && logical !== 'auto_backup_config') {
                result.legacyBackupCount++; result.legacyBackupBytes += valueBytes; result.legacyBackupKeys.push(logical);
            }
            if (included) {
                const bytes = entrySize(key, backupValueBytes) + 1, name = bucketOf(logical);
                result.backupTotalBytes += bytes; result.backupCount++;
                const bucket = result.bucketStat.get(name) || { bytes: 0, entries: 0 };
                bucket.bytes += bytes; bucket.entries++; result.bucketStat.set(name, bucket);
            }
        }
        return result;
    }
    window.RPDataHealth = Object.freeze({ scan, measure });
})();
