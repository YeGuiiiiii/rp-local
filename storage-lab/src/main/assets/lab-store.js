// Storage lab only. The main service sees its usual single `store`; staging and
// companion IndexedDBs stay native to the browser. One queue per bridge.
(function () {
    'use strict';
    const CHUNK = 49152;
    const utf8 = new TextEncoder();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const wireDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const queues = new WeakMap();
    const error = (name, message) => Object.assign(new Error(message), { name });
    const invalid = () => error('StorageDataError', '实验库存档或传输数据不完整');
    const unsupported = () => error('DataCloneError', '实验库不支持此数据类型，已停止复制');
    const types = new Map([Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array,
        Int32Array, Uint32Array, Float32Array, Float64Array, DataView, window.BigInt64Array,
        window.BigUint64Array].filter(Boolean).map(type => [type.name, type]));

    function checkKey(key) {
        if (typeof key !== 'string' || !key || key.length > 1024 || /[\0\uD800-\uDFFF]/u.test(key)
            || utf8.encode(key).length > 1024) throw error('DataError', '实验库记录键无效');
        return key;
    }

    function base64(bytes) {
        let text = '';
        for (let i = 0; i < bytes.length; i += 8192)
            text += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return btoa(text);
    }
    function unbase64(text) {
        if (typeof text !== 'string') throw invalid();
        const raw = atob(text), bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        return bytes;
    }

    // Capture at put(), not when the native queue eventually drains. Keep ordinary
    // JSON unchanged inside the envelope. Only exceptional nodes have metadata,
    // indexed by JSON traversal order, so even user-defined marker keys round-trip.
    function capture(value) {
        const special = [], buffers = [], seen = new WeakMap(), bufferIds = new WeakMap();
        function bufferId(buffer) {
            if (!(buffer instanceof ArrayBuffer) || buffer.resizable) throw unsupported();
            if (!bufferIds.has(buffer)) {
                bufferIds.set(buffer, buffers.length);
                buffers.push(new Uint8Array(buffer.slice(0)));
            }
            return bufferIds.get(buffer);
        }
        let position = 0;
        const body = JSON.stringify(value, function (key, item) {
            const n = position++, raw = this[key]; // Date.toJSON runs before the replacer.
            if (raw === undefined) {
                special.push([n, Object.hasOwn(this, key) ? 'undefined' : 'hole']);
            } else if (typeof raw === 'number' && (!Number.isFinite(raw) || Object.is(raw, -0))) {
                special.push([n, 'number', Object.is(raw, -0) ? '-0' : String(raw)]);
            } else if (typeof raw === 'bigint') {
                special.push([n, 'bigint', String(raw)]);
            } else if (typeof raw === 'symbol' || typeof raw === 'function') {
                throw unsupported();
            } else if (raw === null || typeof raw !== 'object') {
                return raw;
            } else if (seen.has(raw)) {
                special.push([n, 'ref', seen.get(raw)]);
            } else {
                seen.set(raw, n);
                if (raw instanceof Date) special.push([n, 'date', String(raw.getTime())]);
                else if (raw instanceof Blob) {
                    if (raw.constructor !== Blob) throw unsupported(); // File carries additional metadata.
                    special.push([n, 'blob', buffers.length, raw.type]);
                    buffers.push(raw);
                } else if (raw instanceof ArrayBuffer) special.push([n, 'buffer', bufferId(raw)]);
                else if (ArrayBuffer.isView(raw)) {
                    const type = raw.constructor.name;
                    if (types.get(type) !== raw.constructor) throw unsupported();
                    special.push([n, 'view', bufferId(raw.buffer), type, raw.byteOffset,
                        raw instanceof DataView ? raw.byteLength : raw.length]);
                } else {
                    const proto = Object.getPrototypeOf(raw);
                    if (raw !== item || Object.getOwnPropertySymbols(raw).length) throw unsupported();
                    if (Array.isArray(raw)) {
                        if (Object.keys(raw).some(k => String(k >>> 0) !== k || Number(k) >= raw.length)) throw unsupported();
                    } else if (proto === null) special.push([n, 'dict']);
                    else if (proto !== Object.prototype) throw unsupported();
                    return raw;
                }
            }
            return null;
        });
        return async () => {
            const binary = [];
            for (const data of buffers)
                binary.push(base64(data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data));
            return utf8.encode(`[1,${JSON.stringify(special)},${JSON.stringify(binary)},${body}]`);
        };
    }

    async function encode(value) { return capture(value)(); }
    function decode(bytes) {
        const packet = JSON.parse(decoder.decode(bytes));
        if (!Array.isArray(packet) || packet.length !== 4 || packet[0] !== 1) throw invalid();
        const [, special, binary, body] = packet;
        if (!Array.isArray(special) || !Array.isArray(binary)) throw invalid();
        if (!special.length) return body;
        const buffers = binary.map(unbase64), seen = new Map();
        let position = 0, next = 0;
        const hole = Symbol('hole');
        function restore(value) {
            const n = position++;
            if (special[next]?.[0] === n) {
                const [, kind, a, b, c, d] = special[next++];
                if (kind !== 'dict' && value !== null) throw invalid();
                switch (kind) {
                    case 'undefined': return undefined;
                    case 'hole': return hole;
                    case 'number': return Number(a);
                    case 'bigint': return BigInt(a);
                    case 'ref':
                        if (!seen.has(a)) throw invalid();
                        return seen.get(a);
                    case 'date': value = new Date(Number(a)); break;
                    case 'blob':
                        if (!buffers[a]) throw invalid();
                        value = new Blob([buffers[a]], { type: b }); break;
                    case 'buffer': value = buffers[a].buffer; break;
                    case 'view': {
                        const Type = types.get(b);
                        if (!Type) throw invalid();
                        value = new Type(buffers[a].buffer, c, d); break;
                    }
                    case 'dict': Object.setPrototypeOf(value, null); break;
                    default: throw invalid();
                }
                if (kind !== 'dict') { seen.set(n, value); return value; }
            }
            if (value && typeof value === 'object') {
                seen.set(n, value);
                for (const key of Object.keys(value)) {
                    const item = restore(value[key]);
                    if (item !== hole) value[key] = item;
                    else if (Array.isArray(value)) delete value[key];
                    else throw invalid();
                }
            }
            return value;
        }
        const result = restore(body);
        if (next !== special.length || result === hole) throw invalid();
        return result;
    }

    async function verify(bytes, receipt) {
        if (receipt?.bytes !== bytes.length || !window.crypto?.subtle) throw invalid();
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const hex = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
        if (receipt.sha256 !== hex) throw invalid();
    }
    // This cache never exposes a mutable object. A hit saves bridge traffic only:
    // Store still checks the actual file/SQL fragments and their hash before replying.
    function readCache() {
        const entries = new Map();
        let total = 0;
        function drop(key) {
            total -= entries.get(key)?.bytes || 0;
            entries.delete(key);
        }
        return {
            clear() { entries.clear(); total = 0; },
            get: key => entries.get(key),
            remember(key, record) {
                drop(key);
                if (!record || record.bytes > 3 * 1024 * 1024) return;
                entries.set(key, record);
                total += record.bytes;
                while (total > 4 * 1024 * 1024 || entries.size > 128) drop(entries.keys().next().value);
            }
        };
    }
    function checkVersion(ctx, version) {
        if (typeof version !== 'string' || !version || version.length > 128) throw invalid();
        if (ctx.version && ctx.version !== version) throw error('StorageConflictError', '读取期间副本已变化，请重试');
        ctx.version = version;
    }

    // One reply contains a prefix of the requested keys. Only the last value can
    // span further windows. Frame lengths measure UTF-16 code units on both ends.
    function unpack(text, queries, cached, ctx, partial) {
        if (typeof text !== 'string' || !text.startsWith('!')) throw invalid();
        const split = text.indexOf('\n');
        if (split < 2 || split > 8192) throw invalid();
        const { items, version } = JSON.parse(text.slice(1, split));
        if (ctx) checkVersion(ctx, version);
        if (!Array.isArray(items) || !items.length || items.length > (partial ? 1 : queries.length)) throw invalid();
        let pos = split + 1, remaining = 4 * CHUNK;
        const records = items.map((meta, i) => {
            if (!partial && queries[i].count) {
                if (meta !== 0 && meta !== 1) throw invalid();
                return meta;
            }
            if (meta === null && !partial) return null;
            if (!Number.isSafeInteger(meta?.bytes) || meta.bytes < 1 || meta.bytes > 0x7fffffff
                || !/^[0-9a-f]{64}$/.test(meta.sha256)) throw invalid();
            const { bytes, sha256, frames } = meta;
            if (meta.same === true) {
                const hit = cached[i];
                if (partial || frames || !hit || hit.bytes !== bytes || hit.sha256 !== sha256) throw invalid();
                return { ...hit, hit: true };
            }
            if (!Array.isArray(frames) || !frames.length || frames.length > 4) throw invalid();
            const record = partial || { bytes, sha256, data: new Uint8Array(bytes), offset: 0 };
            if (record.bytes !== bytes || record.sha256 !== sha256) throw invalid();
            for (const frame of frames) {
                if (remaining < CHUNK || record.offset >= bytes) throw invalid();
                const size = Math.min(CHUNK, bytes - record.offset);
                const end = record.offset + size;
                // An edge may split a code point. Only the leading/trailing 1–3
                // bytes need Base64; encode the text directly into its final slot.
                const pieces = Array.isArray(frame) ? frame : [frame];
                if (!pieces.length || pieces.length > 3) throw invalid();
                for (const length of pieces) {
                    if (!Number.isInteger(length) || !length || length > CHUNK || length < -65536) throw invalid();
                    const part = text.slice(pos, pos + Math.abs(length));
                    pos += Math.abs(length);
                    if (length < 0) {
                        const chunk = unbase64(part);
                        if (!chunk.length || record.offset + chunk.length > end) throw invalid();
                        record.data.set(chunk, record.offset);
                        record.offset += chunk.length;
                    } else {
                        const { read, written } = utf8.encodeInto(part, record.data.subarray(record.offset, end));
                        if (read !== length) throw invalid();
                        record.offset += written;
                    }
                }
                if (record.offset !== end) throw invalid();
                remaining -= size;
            }
            if (record.offset < bytes && (i !== items.length - 1 || remaining >= CHUNK)) throw invalid();
            return record;
        });
        if (pos !== text.length) throw invalid();
        return records;
    }

    async function readGroup(send, queries, ctx) {
        const cached = queries.map(q => !q.count && ctx?.cache.get(q.key));
        const command = ctx ? { op: 'readBatch', version: ctx.version, items: queries.map((q, i) =>
            cached[i] ? { ...q, known: cached[i].sha256 } : q) } : { op: 'fetch', items: queries };
        const records = unpack(await send(command), queries, cached, ctx);
        const last = records.at(-1);
        while (last?.offset < last?.bytes) unpack(await send({ op: 'readMore' }), queries, cached, ctx, last);
        const start = performance.now();
        await Promise.all(records.map(r => r?.data && !r.hit ? verify(r.data, r) : undefined));
        if (ctx) ctx.stats.hashMs += performance.now() - start;
        return records.map((record, i) => {
            if (queries[i].count) return record;
            ctx?.cache.remember(queries[i].key, record);
            if (!record) return null;
            const t = performance.now();
            const value = decode(record.data);
            if (ctx) {
                ctx.stats.decodedBytes += record.bytes;
                ctx.stats.decodedMs += performance.now() - t;
                if (record.hit) ctx.stats.cacheHits++;
            }
            return { value, bytes: record.bytes, sha256: record.sha256 };
        });
    }
    async function getVerified(send, key) {
        return (await readGroup(send, [{ key }]))[0];
    }
    async function get(send, key) { return (await getVerified(send, key))?.value; }
    async function putEncoded(send, key, bytes) {
        let receipt;
        for (let offset = 0; offset < bytes.length; offset += CHUNK * 4) {
            const chunk = bytes.subarray(offset, offset + CHUNK * 4);
            const command = { op: 'writeWindow', key, bytes: bytes.length, offset };
            try { command.data = wireDecoder.decode(chunk); }
            catch (split) { command.data = base64(chunk); command.base64 = true; }
            receipt = await send(command);
            if (offset + chunk.length < bytes.length && receipt !== null) throw invalid();
        }
        await verify(bytes, receipt);
        return receipt;
    }
    async function put(send, key, snapshot) {
        await putEncoded(send, key, await snapshot());
        return key;
    }
    async function allKeys(send, ctx) {
        const keys = new Set();
        let after = null;
        for (;;) {
            const result = await send(ctx ? { op: 'readKeys', after, version: ctx.version } : { op: 'keys', after });
            if (ctx) checkVersion(ctx, result?.version);
            const page = ctx ? result.keys : result;
            if (!Array.isArray(page)) throw invalid();
            if (!page.length) return [...keys].sort(); // IDB strings sort by UTF-16, SQLite may sort by UTF-8.
            for (const key of page) {
                if (keys.has(key)) throw invalid();
                keys.add(checkKey(key));
            }
            after = page[page.length - 1];
        }
    }

    function queueFor(call) {
        if (typeof call !== 'function') throw new TypeError('缺少实验库存储桥');
        if (!queues.has(call)) queues.set(call, { tail: Promise.resolve(), cache: readCache(),
            stats: { decodedBytes: 0, decodedMs: 0, hashMs: 0, cacheHits: 0, bridgeMs: 0 } });
        return queues.get(call);
    }
    function schedule(queue, job) {
        const result = queue.tail.then(job);
        queue.tail = result.then(() => {}, () => queue.cache.clear()); // A rejection must not poison the queue.
        return result;
    }
    async function nativeTransaction(call, write, work) {
        if (write) queueFor(call).cache.clear();
        await call({ op: 'begin', write });
        try {
            const result = await work();
            await call({ op: 'commit' });
            return result;
        } catch (cause) {
            try { await call({ op: 'rollback' }); }
            catch (failure) { console.error('实验库回滚失败', failure); }
            throw cause;
        }
    }

    // Migration may await reads from another database between operations. Keep
    // that explicit scope separate from the IDB-like auto-completing API.
    async function batch(call, write, work) {
        if (typeof write !== 'boolean' || typeof work !== 'function') throw new TypeError('实验库批量操作参数无效');
        return schedule(queueFor(call), () => nativeTransaction(call, write, async () => {
            let open = true, tail = Promise.resolve();
            function step(fn) {
                if (!open) throw error('TransactionInactiveError', '批量操作已结束');
                tail = tail.then(fn);
                tail.catch(() => {}); // Re-throw at the barrier even if work did not await this request.
                return tail;
            }
            const session = {
                get(key) {
                    checkKey(key);
                    return step(() => get(call, key));
                },
                getVerified(key) {
                    checkKey(key);
                    return step(() => getVerified(call, key));
                },
                putEncoded(bytes, key) {
                    if (!write) throw error('ReadOnlyError', '只读事务不能写入');
                    checkKey(key);
                    if (!(bytes instanceof Uint8Array) || !bytes.length) throw invalid();
                    return step(() => putEncoded(call, key, bytes));
                },
                put(value, key) {
                    if (!write) throw error('ReadOnlyError', '只读事务不能写入');
                    checkKey(key);
                    const snapshot = capture(value);
                    return step(() => put(call, key, snapshot));
                },
                keys: () => step(() => allKeys(call))
            };
            try { return await work(session); }
            finally { open = false; await tail; }
        }));
    }

    // Dispatch request callbacks ourselves: a thrown success handler must abort
    // the native transaction, not merely be logged by DOM dispatchEvent().
    class Signals {
        constructor() { this.listeners = new Map(); this.error = null; }
        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, new Set());
            this.listeners.get(type).add(fn);
        }
        removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
        emit(type, target = this) {
            const event = { type, target, currentTarget: this };
            // Each request and transaction emits its terminal event only once.
            for (const fn of [this['on' + type], ...(this.listeners.get(type) || [])]) {
                if (typeof fn !== 'function') continue;
                try { fn.call(this, event); }
                catch (cause) {
                    if (type === 'success') throw cause;
                    console.error('实验库存储回调失败', cause);
                }
            }
        }
    }

    function transaction(db, queue, call, mode) {
        const write = mode === 'readwrite';
        const ctx = write ? null : { version: null, cache: queue.cache, stats: queue.stats };
        const tx = Object.assign(new Signals(), { db, mode });
        const pending = [];
        let cancelled = false, finishing = false, active = true;
        const aborted = () => error('AbortError', '实验库操作已取消');
        tx.abort = () => {
            if (finishing) throw error('InvalidStateError', '事务已结束或正在提交');
            cancelled = true;
        };
        function enqueue(operation, mutation = false, query) {
            if (!active || cancelled || finishing) throw error('TransactionInactiveError', '实验库事务已失效');
            if (mutation && !write) throw error('ReadOnlyError', '只读事务不能写入');
            const request = Object.assign(new Signals(), { source: store, transaction: tx, readyState: 'pending' });
            pending.push({ request, operation, query });
            return request;
        }
        const store = {
            name: 'store', transaction: tx,
            get(key) {
                checkKey(key);
                return enqueue(send => get(send, key), false, { key });
            },
            count(key) {
                if (key === undefined) return enqueue(async send => (await allKeys(send, ctx)).length);
                checkKey(key);
                return enqueue(async send => {
                    const count = await send({ op: 'count', key });
                    if (count !== 0 && count !== 1) throw invalid();
                    return count;
                }, false, { key, count: true });
            },
            getAllKeys() {
                if (arguments.length) throw error('NotSupportedError', '实验库只支持完整键清单');
                return enqueue(send => allKeys(send, ctx));
            },
            put(value, key) {
                checkKey(key);
                const snapshot = capture(value);
                return enqueue(send => put(send, key, snapshot), true);
            },
            delete(key) {
                const range = typeof IDBKeyRange !== 'undefined' && key instanceof IDBKeyRange;
                if (!range) checkKey(key);
                return enqueue(async send => {
                    const keys = range ? (await allKeys(send)).filter(k => key.includes(k)) : [key];
                    for (const item of keys) await send({ op: 'delete', key: item });
                }, true);
            }
        };
        tx.objectStore = name => {
            if (name !== 'store') throw error('NotFoundError', '没有这个实验库表');
            return store;
        };

        async function send(command) {
            if (cancelled) throw aborted();
            const start = performance.now();
            const result = await call(command);
            queue.stats.bridgeMs += performance.now() - start;
            if (cancelled) throw aborted();
            return result;
        }
        let index = 0;
        function grouped() {
            const queries = [];
            let cost = 0, knownBytes = 0;
            for (let i = index; i < pending.length && queries.length < 32; i++) {
                const q = pending[i].query;
                if (!q) break;
                cost += JSON.stringify(q).length + 80; // digest, comma and envelope
                if (!q.count) knownBytes += ctx.cache.get(q.key)?.bytes || 0;
                if (queries.length && (cost > 64000 || knownBytes > CHUNK * 4)) break;
                queries.push(q);
            }
            return queries;
        }
        async function succeed(value) {
            if (cancelled) throw aborted();
            const { request } = pending[index];
            pending[index++] = null;
            request.result = value;
            request.readyState = 'done';
            active = true;
            request.emit('success');
            await Promise.resolve();
            active = false;
            if (cancelled) throw aborted();
            // The stream importer pumps reads while an IndexedDB staging request is pending.
            if (index % 16 === 0 && index < pending.length)
                await new Promise(resolve => setTimeout(resolve, 0));
        }
        async function drain() {
            while (index < pending.length) {
                const { operation, query } = pending[index];
                if (ctx && query) {
                    const queries = grouped();
                    const results = await readGroup(send, queries, ctx);
                    for (let i = 0; i < results.length; i++)
                        await succeed(queries[i].count ? results[i] : results[i]?.value);
                } else await succeed(await operation(send));
            }
            if (cancelled) throw aborted();
            finishing = true;
        }
        async function run() {
            try {
                if (cancelled) throw aborted();
                if (write) await nativeTransaction(call, true, drain);
                else await drain();
                tx.emit('complete');
            } catch (cause) {
                finishing = true;
                queue.cache.clear();
                if (!write) {
                    // A multi-window response may still own the native snapshot.
                    try { await call({ op: 'rollback' }); }
                    catch (failure) { console.error('实验库读取中止失败', failure); }
                }
                tx.error = cause || aborted();
                for (let i = index; i < pending.length; i++) {
                    const { request } = pending[i];
                    request.readyState = 'done';
                    request.error = i === index ? tx.error : aborted();
                    request.emit('error');
                }
                if (!cancelled) tx.emit('error', pending[index]?.request || tx);
                tx.emit('abort');
            }
        }
        // Do not allow another open() on this bridge to interleave a second BEGIN.
        queueMicrotask(() => { active = false; });
        schedule(queue, run);
        return tx;
    }

    function create(call) {
        const queue = queueFor(call);
        let closed = false;
        const db = {
            name: 'RPHubDB', version: 2, isStorageLab: true,
            objectStoreNames: { contains: name => name === 'store' },
            close() { closed = true; queue.cache.clear(); },
            clearReadCache: () => queue.cache.clear(),
            readStats: () => ({ ...queue.stats }),
            idle: () => queue.tail,
            transaction(names, mode = 'readonly') {
                if (closed) throw error('InvalidStateError', 'database is closing');
                if (!(names === 'store' || (Array.isArray(names) && names.length === 1 && names[0] === 'store')))
                    throw error('NotFoundError', '实验库只包含主存储表');
                if (mode !== 'readonly' && mode !== 'readwrite') throw new TypeError('实验库事务类型无效');
                return transaction(db, queue, call, mode);
            }
        };
        return db;
    }
    window.RPLabStore = Object.freeze({ create, encode, decode, batch });
})();
