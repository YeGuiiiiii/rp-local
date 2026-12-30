(function () {
    'use strict';
    const localPrefix = '__ls__:';
    const modernKey = key => key.startsWith('silly_tavern_') ? 'rp_hub_' + key.slice('silly_tavern_'.length) : key;
    const plainObject = value => value && typeof value === 'object' && !Array.isArray(value);
    const memoryStatePrefix = 'rp_hub_b1_memory_state_';
    const memoryBodyPrefix = 'rp_hub_classic_memories_';
    const protectionType = 'rp-hub-data-protection-backup';
    const redactSettings = value => {
        if (!plainObject(value)) return value;
        const safe = { ...value, apiKey: '', imageGenKey: '', uiTemplateApiKey: '' };
        if (plainObject(safe.apiProviderKeys)) {
            safe.apiProviderKeys = Object.fromEntries(Object.keys(safe.apiProviderKeys).map(id => [id, '']));
        }
        if (plainObject(safe.workbenchImage)) safe.workbenchImage = { ...safe.workbenchImage, sta1nKey: '', customKey: '' };
        delete safe.imageProviderBackup;
        return safe;
    };
    const redactMoyun = value => {
        if (Array.isArray(value)) return value.map(redactMoyun);
        if (!plainObject(value) || Object.getPrototypeOf(value) !== Object.prototype) return value;
        return Object.fromEntries(Object.entries(value).map(([name, child]) => {
            const secret = /^(?:authorization|proxyAuthorization|cookie|bearer|password|secret|clientSecret|accessToken|refreshToken|connectionCredentials|.*api[_-]?key|imageGenKey|naiKey)$/i.test(name)
                || (name === 'key' && (value.baseUrl || value.apiUrl || value.endpoint || value.provider));
            return [name, secret ? (typeof child === 'string' ? '' : {}) : redactMoyun(child)];
        }));
    };
    const redactEntry = entry => {
        const { key, value } = entry;
        if (key === 'rp_hub_settings') return { key, value: redactSettings(value) };
        if (key === 'rp_hub_novel_library' || key.startsWith('rp_hub_moyun_library_v20_')) return { key, value: redactMoyun(value) };
        if (key === 'rp_hub_memory_settings' && plainObject(value)) return { key, value: { ...value, memoryApiKey: '' } };
        if (key !== 'rp_hub_active_tools') return entry;
        const scrubTool = tool => {
            if (!plainObject(tool)) return tool;
            const safe = { ...tool };
            for (const field of ['apiKey', 'tavilyApiKey']) if (typeof safe[field] === 'string') safe[field] = '';
            if (plainObject(safe.data)) {
                safe.data = { ...safe.data };
                for (const field of ['apiKey', 'tavilyApiKey']) if (typeof safe.data[field] === 'string') safe.data[field] = '';
            }
            return safe;
        };
        if (Array.isArray(value)) return { key, value: value.map(scrubTool) };
        if (Array.isArray(value?.tools)) return { key, value: { ...value, tools: value.tools.map(scrubTool) } };
        return entry;
    };
    const hasBinary = (value, seen = new WeakSet()) => {
        if (!value || typeof value !== 'object') return false;
        if (value instanceof Blob || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return true;
        if (seen.has(value)) return false;
        seen.add(value);
        return Object.values(value).some(item => hasBinary(item, seen));
    };
    // Every non-final block must end on a triplet: v8 stores a single base64 string.
    const binaryBlock = 3 * 65536;
    const encodeBytes = bytes => {
        if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
        let text = '';
        for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384));
        return btoa(text);
    };
    async function* base64Chunks(value) {
        const view = value instanceof Blob ? null : value instanceof ArrayBuffer ? new Uint8Array(value)
            : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
        const length = view ? view.length : value.size;
        for (let i = 0; i < length; i += binaryBlock) {
            const bytes = view ? view.subarray(i, i + binaryBlock)
                : new Uint8Array(await value.slice(i, i + binaryBlock).arrayBuffer());
            yield encodeBytes(bytes);
        }
    }
    const encodeBlocks = async value => {
        const blocks = [];
        for await (const block of base64Chunks(value)) blocks.push(block);
        return blocks.join('');
    };
    const decodeBytes = block => {
        if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(block);
        const text = atob(block), bytes = new Uint8Array(text.length);
        for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        return bytes;
    };
    const decodeBinary = node => {
        const source = node.__rphub_bin__;
        const text = /[\t\n\f\r ]/.test(source) ? source.replace(/[\t\n\f\r ]/g, '') : source;
        const step = binaryBlock / 3 * 4;
        const buffer = node.__rphub_type__ === 'ArrayBuffer';
        const type = node.__rphub_mime__ || 'application/octet-stream';
        if (text.length <= step) {
            const bytes = decodeBytes(text);
            return buffer ? bytes.buffer : new Blob([bytes], { type });
        }
        // Independent decoders would otherwise accept padding in the middle of a corrupt field.
        const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
        if (text.indexOf('=') !== (padding ? text.length - padding : -1)) throw new Error('无效的二进制字段');
        const result = buffer ? new Uint8Array(Math.floor((text.length - padding) * 3 / 4)) : [];
        for (let i = 0; i < text.length; i += step) {
            const bytes = decodeBytes(text.slice(i, i + step));
            if (buffer) result.set(bytes, i / step * binaryBlock);
            else result.push(new Blob([bytes]));
        }
        return buffer ? result.buffer : new Blob(result, { type });
    };
    const encodeBinary = async (value, seen = new WeakSet(), encode = encodeBlocks) => {
        if (value === null || typeof value !== 'object') return value;
        if (value instanceof Date) return value.toISOString();
        if (value instanceof Blob || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
            return {
                __rphub_bin__: await encode(value),
                __rphub_type__: value instanceof Blob ? 'Blob' : 'ArrayBuffer',
                ...(value instanceof Blob ? { __rphub_mime__: value.type } : {})
            };
        }
        if (seen.has(value)) throw new Error('备份数据中存在循环引用，未生成不完整备份');
        seen.add(value);
        const out = Array.isArray(value) ? [] : {};
        for (const key of Object.keys(value)) {
            if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
            out[key] = await encodeBinary(value[key], seen, encode);
        }
        seen.delete(value);
        return out;
    };
    const prepareMemoryEntries = entries => {
        if (window.RPHubStorage?.prepareRestoredMemoryEntries) {
            return window.RPHubStorage.prepareRestoredMemoryEntries(entries);
        }
        const records = new Map(entries.map(entry => [entry.key, entry]));
        for (const entry of entries) {
            if (!entry.key.startsWith(memoryStatePrefix)) continue;
            const meta = entry.value;
            const scope = entry.key.slice(memoryStatePrefix.length);
            if (!scope || !plainObject(meta) || meta.schema !== 1
                || !/^[a-f0-9]{32}$/.test(meta.revision) || typeof meta.deleted !== 'boolean') {
                throw new Error('备份中的记忆版本记录损坏：' + scope);
            }
            const bodyKey = memoryBodyPrefix + scope;
            const body = records.get(bodyKey);
            if (meta.deleted) {
                // An empty main record also blocks lazy fallback to an old legacy database.
                records.set(bodyKey, { key: bodyKey, value: [] });
            } else if (!body || !Array.isArray(body.value)) {
                throw new Error('备份中的记忆版本记录缺少有效正文：' + scope);
            }
            // A restore is a new write intent. The 116 importer creates its own revision.
            records.delete(entry.key);
        }
        for (const entry of records.values()) {
            if (entry.key.startsWith(memoryBodyPrefix) && !Array.isArray(entry.value)) {
                throw new Error('备份中的记忆正文不是数组：' + entry.key.slice(memoryBodyPrefix.length));
            }
        }
        return [...records.values()];
    };
    const normalizePackage = data => {
        if (!plainObject(data)) throw new Error('备份文件不是有效的对象');
        if (data.type === protectionType) throw new Error('数据保护导出请使用「导入备份 → 自定义恢复」');
        let entries = [];
        const extraDatabases = plainObject(data.databases) ? data.databases : {};
        const webStorage = plainObject(data.webStorage) ? data.webStorage : {};
        let isPluginFormat = false;
        if (Array.isArray(data.entries) && (data.type === 'rp-hub-complete-backup' || data.__rphub_backup__)) {
            entries = data.entries.slice();
            // 桌面版 App 把 localStorage 单独放在 webStorage.localStorage，entries 里只有当
            // 「备份范围含本地数据」时才有对应的 __ls__: 条目。桌面端自己导入也走这条分支且不回填，
            // 所以本地版必须在这里补：否则 App 导出、范围又关掉了本地数据的包，localStorage 全丢。
            if (plainObject(webStorage.localStorage)) {
                const seenLs = new Set(entries
                    .filter(entry => plainObject(entry) && typeof entry.key === 'string'
                        && entry.key.startsWith(localPrefix))
                    .map(entry => entry.key));
                Object.entries(webStorage.localStorage).forEach(([key, value]) => {
                    const prefixed = localPrefix + key;
                    if (seenLs.has(prefixed)) return;
                    seenLs.add(prefixed);
                    entries.push({ key: prefixed, value: String(value ?? '') });
                });
            }
        } else if (data.__rphub_backup__ || Object.keys(extraDatabases).length) {
            isPluginFormat = true;
            const database = extraDatabases.RPHubDB || extraDatabases.main || extraDatabases.SillyTavernDB;
            const store = plainObject(database) && Object.prototype.hasOwnProperty.call(database, 'store') ? database.store : database;
            if (Array.isArray(store)) {
                entries = store.map(record => {
                    const key = record?.k ?? record?.key;
                    return { key: key === undefined ? undefined : String(key),
                        value: Object.prototype.hasOwnProperty.call(record || {}, 'v') ? record.v : record?.value };
                });
            } else if (plainObject(store)) {
                entries = Object.entries(store).map(([key, value]) => ({ key, value }));
            } else throw new Error('备份中缺少主数据库 store');
            if (plainObject(webStorage.localStorage)) {
                entries = entries.concat(Object.entries(webStorage.localStorage).map(([key, value]) => ({
                    key: localPrefix + key, value: String(value ?? '')
                })));
            }
        } else throw new Error('不是支持的 RP-Hub 全量备份格式');
        const result = new Map();
        entries.forEach((entry, index) => {
            if (!plainObject(entry) || typeof entry.key !== 'string' || !entry.key || entry.value === undefined) {
                throw new Error('备份条目不完整：第 ' + (index + 1) + ' 项缺少 key 或 value');
            }
            const key = entry.key.startsWith(localPrefix) ? entry.key : modernKey(entry.key);
            result.set(key, { key, value: entry.value });
        });
        return { entries: prepareMemoryEntries([...result.values()]), extraDatabases, webStorage, isPluginFormat };
    };
    window.RPBackupFormat = Object.freeze({ normalizePackage, prepareMemoryEntries, hasBinary, encodeBinary, decodeBinary,
        base64Chunks, protectionType, redactEntry, redactSettings });
})();
