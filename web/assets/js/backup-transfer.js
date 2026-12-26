(function () {
    // A private token cannot collide with ordinary extension fields from IndexedDB.
    class BinaryChunks {
        constructor(source) { this.source = source; }
    }
    function yieldWriteTurn() {
        if (typeof MessageChannel !== 'function') return new Promise(resolve => setTimeout(resolve, 0));
        // A hidden WebView may throttle short timers. Yield via a posted task instead.
        return new Promise(resolve => {
            const { port1, port2 } = new MessageChannel();
            port1.onmessage = () => { port1.close(); port2.close(); resolve(); };
            port2.postMessage(null);
        });
    }
    const encodeBackupChunk = bytes => {
        if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
        let binary = '';
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        return btoa(binary);
    };
    function* jsonParts(value, ancestors = new Set(), strictDates = false) {
        if (value instanceof BinaryChunks) {
            yield '"'; yield value; yield '"';
        } else if (typeof value === 'string') {
            if (value.length <= 16384) { yield JSON.stringify(value); return; }
            yield '"';
            for (let offset = 0; offset < value.length; offset += 16384) yield JSON.stringify(value.slice(offset, offset + 16384)).slice(1, -1);
            yield '"';
        } else if (!value || typeof value !== 'object') {
            yield JSON.stringify(value) ?? 'null';
        } else {
            if (ancestors.has(value) || ancestors.size > 96) throw new Error('备份数据结构异常，未生成不完整备份');
            ancestors.add(value);
            // 分组导出绕过编辑缓存，不能让无效日期被 Date.toJSON 静默写成 null。
            if (strictDates && value instanceof Date && !Number.isFinite(value.getTime())) throw new Error('备份中含无效日期，已停止导出');
            if (typeof value.toJSON === 'function') yield* jsonParts(value.toJSON(), ancestors, strictDates);
            else if (Array.isArray(value)) {
                yield '[';
                for (let i = 0; i < value.length; i++) { if (i) yield ','; yield* jsonParts(value[i], ancestors, strictDates); }
                yield ']';
            } else {
                yield '{';
                let first = true;
                for (const key of Object.keys(value)) {
                    if (value[key] === undefined || typeof value[key] === 'function' || typeof value[key] === 'symbol') continue;
                    if (!first) yield ',';
                    first = false;
                    yield JSON.stringify(key) + ':';
                    yield* jsonParts(value[key], ancestors, strictDates);
                }
                yield '}';
            }
            ancestors.delete(value);
        }
    }
    async function writeBackup({ entries, total, readCharacter, transform = item => item, transformRaw, write, progress = () => {},
        companions = () => ({}), webStorage = () => ({}), profile = 'balanced', checkCancelled = () => {}, protection }) {
        const encoder = new TextEncoder();
        const chunkSize = ({ light: 65536, balanced: 262144, fast: 1048576 })[profile] || 262144;
        let buffer = '', written = 0, done = 0, count = 0, yieldedAt = Date.now();
        let lastReport = 0;
        const report = () => {
            const now = Date.now();
            if (now >= lastReport && now - lastReport < 80 && done !== total) return;
            lastReport = now;
            progress({ percent: total ? Math.min(99, done / total * 99) : 0,
                done, total, bytes: written, message: '正在导出备份' });
        };
        const flush = async () => {
            checkCancelled();
            if (!buffer) return;
            const text = buffer; buffer = '';
            const receipt = await write(text);
            // 旧回调可能返回数组长度；只复用显式的单块 UTF-8 字节回执。
            const bytes = receipt?.bytes;
            written += Number.isSafeInteger(bytes) && bytes >= text.length && bytes <= 3 * text.length
                ? bytes : encoder.encode(text).byteLength;
            report();
            if (Date.now() - yieldedAt >= 12) {
                await yieldWriteTurn();
                yieldedAt = Date.now();
            }
        };
        const append = async text => {
            while (text.length) {
                const size = Math.min(chunkSize - buffer.length, text.length);
                buffer += text.slice(0, size);
                text = text.slice(size);
                if (buffer.length === chunkSize) {
                    const tail = buffer.charCodeAt(buffer.length - 1);
                    const carry = tail >= 0xd800 && tail <= 0xdbff ? buffer.slice(-1) : '';
                    if (carry) buffer = buffer.slice(0, -1);
                    await flush();
                    buffer = carry;
                }
            }
        };
        // Legacy transforms expect JSON and may deep-clone it. The app trims raw entries first,
        // then encodes only the retained fields and writes each base64 block straight to the sink.
        const prepareValue = async (item, prepare, binary) => {
            const raw = transformRaw && prepare ? prepare(item, transformRaw) : item;
            const format = window.RPBackupFormat;
            const encoded = (binary ?? format.hasBinary(raw))
                ? await format.encodeBinary(raw, new WeakSet(), transformRaw ? source => new BinaryChunks(source) : undefined) : raw;
            return !transformRaw && prepare ? prepare(encoded, transform) : encoded;
        };
        const writeParts = async parts => {
            let batch = '';
            for (const part of parts) {
                if (part instanceof BinaryChunks) {
                    if (batch) { await append(batch); batch = ''; }
                    for await (const block of window.RPBackupFormat.base64Chunks(part.source)) await append(block);
                    continue;
                }
                batch += part;
                if (batch.length >= chunkSize) { await append(batch); batch = ''; }
            }
            if (batch) await append(batch);
        };
        const value = async (item, prepare) => writeParts(jsonParts(await prepareValue(item, prepare)));
        await append(protection ? '{"type":' + JSON.stringify(window.RPBackupFormat.protectionType) + ',"version":8,"exportedAt":'
            : '{"type":"rp-hub-complete-backup","__rphub_backup__":1,"version":8,"exportedAt":');
        await value(new Date().toISOString());
        await append(',"entries":[');
        for await (const entry of entries) {
            checkCancelled();
            if (count++) await append(',');
            await append('{"key":'); await value(entry.key); await append(',"value":');
            if (entry.backupParts) {
                // 只有存储层生成的导出分组才走这里。仍写一个普通 v8 数组，不把分组信息写进文件。
                await append('[');
                let first = true;
                // 与整数组路径一致：任一分组含二进制，整项都使用同一编码规则。
                const groups = typeof entry.backupParts === 'function' ? entry.backupParts : () => entry.backupParts;
                const plain = entry.backupPlain === true;
                const hasBinary = window.RPBackupFormat.hasBinary;
                let binary = false;
                if (!plain) {
                    for await (const group of groups()) {
                        checkCancelled();
                        if (hasBinary(group)) { binary = true; break; }
                    }
                }
                for await (const group of groups()) {
                    checkCancelled();
                    // If an unexpected attachment is present, still encode it rather than exporting an empty object.
                    const rows = await prepareValue(group, (value, apply) => apply({ key: entry.key, value }).value,
                        binary || (plain && hasBinary(group)));
                    if (!Array.isArray(rows) || rows.length !== group.length) throw new Error('备份分组转换不完整');
                    function* rowParts() {
                        const ancestors = new Set([rows]);
                        for (const row of rows) {
                            if (!first) yield ',';
                            first = false;
                            yield* jsonParts(entry.key.startsWith('rp_hub_chat_') && window.RPLarge ? window.RPLarge.restore(row) : row, ancestors, true);
                        }
                    }
                    await writeParts(rowParts());
                }
                await append(']');
            } else if (entry.key === 'rp_hub_characters' && entry.value?.rphubCardLibrary === 1) {
                await append('[');
                for (const [index, card] of entry.value.cards.entries()) {
                    if (index) await append(',');
                    checkCancelled();
                    const full = await readCharacter(card);
                    await value(full, (item, apply) => apply({ key: entry.key, value: [item] }).value[0]);
                }
                await append(']');
            } else await value(entry.key.startsWith('rp_hub_chat_') && Array.isArray(entry.value) && window.RPLarge ? entry.value.map(window.RPLarge.restore) : entry.value, (item, apply) => apply({ key: entry.key, value: item }).value);
            await append('}');
            done++; report();
        }
        checkCancelled();
        await append('],"databases":'); await value(await companions());
        await append(',"webStorage":{"localStorage":'); await value(await webStorage());
        await append('}');
        if (protection) {
            await append(',"recoveryFragments":[');
            let first = true;
            for await (const fragment of protection.fragments()) {
                checkCancelled();
                if (!first) await append(',');
                first = false;
                await value(fragment);
            }
            await append('],"recoveryReport":'); await value(protection.report());
        }
        await append('}'); await flush();
        progress({ percent: 100, done, total, bytes: written, message: '备份已写完' });
        return { count, bytes: written };
    }
    // Serialize a physical storage record without assembling large strings or binary fields in memory.
    async function* rawValueChunks(value) {
        const format = window.RPBackupFormat;
        const raw = format.hasBinary(value)
            ? await format.encodeBinary(value, new WeakSet(), source => new BinaryChunks(source)) : value;
        let buffer = '';
        for (const part of jsonParts(raw, new Set(), true)) {
            if (part instanceof BinaryChunks) {
                if (buffer) { yield buffer; buffer = ''; }
                for await (const block of format.base64Chunks(part.source)) yield block;
            } else {
                buffer += part;
                if (buffer.length >= 32768) { yield buffer; buffer = ''; }
            }
        }
        if (buffer) yield buffer;
    }

    window.RPBackupTransfer = Object.freeze({ writeBackup, rawValueChunks, yieldWriteTurn, encodeBackupChunk });
})();
