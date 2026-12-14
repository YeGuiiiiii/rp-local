(function () {
    function* jsonParts(value, ancestors = new Set(), strictDates = false) {
        if (typeof value === 'string') {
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
    async function writeBackup({ entries, total, readCharacter, transform = item => item, write, progress = () => {},
        companions = () => ({}), webStorage = () => ({}), profile = 'balanced' }) {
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
            if (!buffer) return;
            const text = buffer; buffer = '';
            const receipt = await write(text);
            // 旧回调可能返回数组长度；只复用显式的单块 UTF-8 字节回执。
            const bytes = receipt?.bytes;
            written += Number.isSafeInteger(bytes) && bytes >= text.length && bytes <= 3 * text.length
                ? bytes : encoder.encode(text).byteLength;
            report();
            if (Date.now() - yieldedAt >= 12) {
                await new Promise(resolve => setTimeout(resolve, 0));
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
        const value = async (item, prepare = value => value) => {
            const encoded = window.RPBackupFormat.hasBinary(item) ? await window.RPBackupFormat.encodeBinary(item) : item;
            let batch = '';
            for (const part of jsonParts(prepare(encoded))) {
                batch += part;
                if (batch.length >= chunkSize) { await append(batch); batch = ''; }
            }
            if (batch) await append(batch);
        };
        await append('{"type":"rp-hub-complete-backup","__rphub_backup__":1,"version":8,"exportedAt":');
        await value(new Date().toISOString());
        await append(',"entries":[');
        for await (const entry of entries) {
            if (count++) await append(',');
            await append('{"key":'); await value(entry.key); await append(',"value":');
            if (entry.backupParts) {
                // 只有存储层生成的导出分组才走这里。仍写一个普通 v8 数组，不把分组信息写进文件。
                await append('[');
                let first = true;
                // 与整数组路径一致：任一分组含二进制，整项都使用同一编码规则。
                const groups=typeof entry.backupParts==='function'?entry.backupParts:()=>entry.backupParts;
                let binary=false;
                for await (const group of groups()) if(window.RPBackupFormat.hasBinary(group)){binary=true;break;}
                for await (const group of groups()) {
                    const encoded = binary ? await window.RPBackupFormat.encodeBinary(group) : group;
                    const rows = transform({ key: entry.key, value: encoded }).value;
                    if (!Array.isArray(rows) || rows.length !== group.length) throw new Error('备份分组转换不完整');
                    let batch = '';
                    const ancestors = new Set([rows]);
                    for (const row of rows) {
                        if (!first) batch += ',';
                        first = false;
                        for (const part of jsonParts(entry.key.startsWith('rp_hub_chat_') && window.RPLarge ? window.RPLarge.restore(row) : row, ancestors, true)) {
                            batch += part;
                            if (batch.length >= chunkSize) { await append(batch); batch = ''; }
                        }
                    }
                    if (batch) await append(batch);
                }
                await append(']');
            } else if (entry.value?.rphubCardLibrary === 1) {
                await append('[');
                for (const [index, card] of entry.value.cards.entries()) {
                    if (index) await append(',');
                    const full = await readCharacter(card);
                    await value(full, encoded => transform({ key: entry.key, value: [encoded] }).value[0]);
                }
                await append(']');
            } else await value(entry.key.startsWith('rp_hub_chat_') && Array.isArray(entry.value) && window.RPLarge ? entry.value.map(window.RPLarge.restore) : entry.value, encoded => transform({ key: entry.key, value: encoded }).value);
            await append('}');
            done++; report();
        }
        await append('],"databases":'); await value(await companions());
        await append(',"webStorage":{"localStorage":'); await value(await webStorage());
        await append('}}'); await flush();
        progress({ percent: 100, done, total, bytes: written, message: '备份已写完' });
        return { count, bytes: written };
    }
    window.RPBackupTransfer = Object.freeze({ writeBackup });
})();
