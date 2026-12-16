// Storage lab only. The main service sees its usual single `store`; staging and
// companion IndexedDBs stay native to the browser. One queue per bridge.
(function () {
    'use strict';
    const CHUNK = 49152;
    const utf8 = new TextEncoder();
    const decoder = new TextDecoder('utf-8', { fatal: true });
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
    async function get(send, key) {
        const info = await send({ op: 'get', key });
        if (info === null) return undefined;
        if (!Number.isSafeInteger(info?.bytes) || info.bytes <= 0) throw invalid();
        const bytes = new Uint8Array(info.bytes);
        for (let offset = 0; offset < bytes.length;) {
            const frame = offset === 0 && info.first !== undefined ? info.first : await send({ op: 'read' });
            const chunk = unbase64(frame); // Native verifies SHA-256 before the last reply.
            if (chunk.length !== Math.min(CHUNK, bytes.length - offset)) throw invalid();
            bytes.set(chunk, offset);
            offset += chunk.length;
        }
        await verify(bytes, info);
        return decode(bytes);
    }
    async function put(send, key, snapshot) {
        const bytes = await snapshot();
        await send({ op: 'put', key, bytes: bytes.length });
        for (let offset = 0; offset < bytes.length; offset += CHUNK)
            await send({ op: 'append', data: base64(bytes.subarray(offset, offset + CHUNK)) });
        await verify(bytes, await send({ op: 'seal' }));
        return key;
    }
    async function allKeys(send) {
        const keys = new Set();
        let after = null;
        for (;;) {
            const page = await send({ op: 'keys', after });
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
        if (!queues.has(call)) queues.set(call, { tail: Promise.resolve() });
        return queues.get(call);
    }
    function schedule(queue, job) {
        const result = queue.tail.then(job);
        queue.tail = result.then(() => {}, () => {}); // A rejected job must not poison subsequent transactions.
        return result;
    }
    async function nativeTransaction(call, write, work) {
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
        const tx = Object.assign(new Signals(), { db, mode });
        const pending = [];
        let cancelled = false, finishing = false, active = true;
        const aborted = () => error('AbortError', '实验库操作已取消');
        tx.abort = () => {
            if (finishing) throw error('InvalidStateError', '事务已结束或正在提交');
            cancelled = true;
        };
        function enqueue(operation, mutation = false) {
            if (!active || cancelled || finishing) throw error('TransactionInactiveError', '实验库事务已失效');
            if (mutation && !write) throw error('ReadOnlyError', '只读事务不能写入');
            const request = Object.assign(new Signals(), { source: store, transaction: tx, readyState: 'pending' });
            pending.push({ request, operation });
            return request;
        }
        const store = {
            name: 'store', transaction: tx,
            get(key) {
                checkKey(key);
                return enqueue(send => get(send, key));
            },
            count(key) {
                if (key === undefined) return enqueue(async send => (await allKeys(send)).length);
                checkKey(key);
                return enqueue(async send => {
                    const count = await send({ op: 'count', key });
                    if (count !== 0 && count !== 1) throw invalid();
                    return count;
                });
            },
            getAllKeys() {
                if (arguments.length) throw error('NotSupportedError', '实验库只支持完整键清单');
                return enqueue(allKeys);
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
            const result = await call(command);
            if (cancelled) throw aborted();
            return result;
        }
        let index = 0;
        async function drain() {
            while (index < pending.length) {
                const { request, operation } = pending[index];
                request.result = await operation(send);
                if (cancelled) throw aborted();
                pending[index++] = null; // Release the serialized value before the next record.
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
            if (cancelled) throw aborted();
            finishing = true;
        }
        async function run() {
            try {
                if (cancelled) throw aborted();
                await nativeTransaction(call, write, drain);
                tx.emit('complete');
            } catch (cause) {
                finishing = true;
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
            close() { closed = true; },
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
