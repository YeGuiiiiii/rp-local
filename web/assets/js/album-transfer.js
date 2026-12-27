(function () {
    'use strict';
    // v1: magic, then [metadata length, image length, UTF-8 metadata, image, CRC32].
    // Integers are little endian. A [0, record count] footer distinguishes completed saves.
    const encode = new TextEncoder(), decode = new TextDecoder('utf-8', { fatal: true });
    const magic = encode.encode('RP-LOCAL-ALBUM/1\n');
    const maxPhoto = 32 * 1024 * 1024, maxMeta = 256 * 1024, maxEntries = 50000, chunkSize = 256 * 1024;
    const vault = () => window.RPHubImageVault;
    const parseName = (name, deleted) => window.RPLocalStore.albumName(name, deleted);
    const yieldTurn = () => window.RPBackupTransfer.yieldWriteTurn();
    const slotKey = (uuid, stem) => JSON.stringify([uuid, stem]);
    const fields = (...values) => {
        const result = new Uint8Array(values.length * 4), view = new DataView(result.buffer);
        values.forEach((value, i) => view.setUint32(i * 4, value, true));
        return result;
    };
    const table = Uint32Array.from({ length: 256 }, (_, k) => {
        for (let bit = 0; bit < 8; bit++) k = (k >>> 1) ^ (k & 1 ? 0xedb88320 : 0);
        return k;
    });
    const crc32 = (bytes, crc = 0xffffffff) => {
        for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
        return crc;
    };
    const normalize = (record, bytes) => {
        const deleted = record?.deleted === true;
        const info = parseName(record?.name, deleted);
        if (typeof record?.owner !== 'string' || !record.owner || record.owner.length > 256
            || /[\u0000-\u001f]/.test(record.owner) || !info || !Number.isSafeInteger(bytes)
            || (deleted ? bytes !== 0 : bytes < 1 || bytes > maxPhoto)) throw new Error('相册备份里的图片记录无效');
        const generation = window.RPImageParameters?.clean(record.generation);
        const savedAt = Number(record.savedAt);
        return { owner: record.owner, name: record.name, bytes, ...(deleted ? { deleted } : { type: info.type }),
            ...(generation && { generation }), ...(Number.isFinite(savedAt) && savedAt > 0 && { savedAt }) };
    };
    const sameType = (bytes, type) => {
        if (bytes.length < 12) return false;
        const text = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
        if (type === 'image/png') return bytes[0] === 137 && text(1, 3) === 'PNG' && bytes[4] === 13 && bytes[5] === 10;
        if (type === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        if (type === 'image/webp') return text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP';
        return type === 'image/gif' && ['GIF87a', 'GIF89a'].includes(text(0, 6));
    };
    async function openPhoto(entry) {
        if (entry.blob) return entry.blob.stream();
        if (!entry.url?.startsWith('/RP-Hub/_files/')) throw new Error('没有可读取的相册文件');
        const response = await fetch(entry.url, { cache: 'no-store' });
        if (!response.ok) throw new Error('相册文件无法读取');
        return response.body || (await response.blob()).stream();
    }
    async function readPhoto(entry) {
        if (entry.blob?.size === entry.bytes) {
            if (!sameType(new Uint8Array(await entry.blob.slice(0, 12).arrayBuffer()), entry.type)) throw new Error('相册图片格式不符');
            return entry.blob;
        }
        const stream = await openPhoto(entry);
        const reader = stream.getReader(), chunks = [];
        let count = 0;
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                count += value.byteLength;
                if (count > entry.bytes || count > maxPhoto) throw new Error('图片大小已变化');
                chunks.push(value);
            }
        } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        if (count !== entry.bytes) throw new Error('图片未读取完整');
        const blob = new Blob(chunks, { type: entry.type });
        if (!sameType(new Uint8Array(await blob.slice(0, 12).arrayBuffer()), entry.type)) throw new Error('相册图片格式不符');
        return blob;
    }
    async function writeArchive(owners, write, progress = () => {}) {
        const seen = new Set();
        let records = 0, photos = 0, size = 0, skipped = 0;
        const emit = async bytes => { await write(bytes); size += bytes.byteLength; };
        await emit(magic);
        for await (const raw of vault().albumEntries(owners)) {
            if (raw.ambiguous) { skipped++; continue; }
            const entry = normalize(raw, raw.bytes);
            const key = slotKey(entry.owner, parseName(entry.name, entry.deleted).stem);
            if (seen.has(key)) { skipped++; continue; }
            if (records >= maxEntries) throw new Error('超出单份相册备份的项目上限');
            seen.add(key);
            const meta = encode.encode(JSON.stringify(entry));
            if (meta.byteLength > maxMeta) throw new Error('单张图片的参数过大');
            await emit(fields(meta.byteLength, entry.bytes));
            await emit(meta);
            let crc = crc32(meta);
            if (!entry.deleted) {
                const reader = (await openPhoto(raw)).getReader();
                let read = 0;
                try {
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        read += value.byteLength;
                        if (read > entry.bytes) throw new Error('备份时图片大小发生变化，请重试');
                        for (let start = 0; start < value.byteLength; start += chunkSize) {
                            const part = value.subarray(start, start + chunkSize);
                            crc = crc32(part, crc);
                            await emit(part);
                            await yieldTurn();
                        }
                    }
                } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
                if (read !== entry.bytes) throw new Error('备份时图片未读取完整，请重试');
                photos++;
            }
            records++;
            await emit(fields((crc ^ 0xffffffff) >>> 0));
            progress({ records, photos, size });
            if (records % 16 === 0) await yieldTurn();
        }
        if (!records) throw new Error('角色相册中没有可备份的图片或删除记录');
        await emit(fields(0, records));
        return { records, photos, size, skipped };
    }

    async function* frames(file) {
        const take = (offset, length) => file.slice(offset, offset + length).arrayBuffer();
        const signature = new Uint8Array(await take(0, magic.length));
        if (signature.length !== magic.length || signature.some((byte, i) => byte !== magic[i])) throw new Error('请选择有效的 RP 相册备份');
        const seen = new Set();
        let offset = magic.length, count = 0;
        while (offset + 8 <= file.size) {
            const header = new DataView(await take(offset, 8));
            const metaSize = header.getUint32(0, true), photoSize = header.getUint32(4, true);
            offset += 8;
            if (!metaSize && photoSize === count && offset === file.size && count) return;
            if (!metaSize || metaSize > maxMeta || photoSize > maxPhoto || offset + metaSize + photoSize + 4 > file.size
                || count >= maxEntries) break;
            const meta = new Uint8Array(await take(offset, metaSize));
            let raw;
            try { raw = JSON.parse(decode.decode(meta)); }
            catch (_) { throw new Error('相册备份里的图片参数无效'); }
            if (raw?.bytes !== photoSize) throw new Error('相册备份里的图片长度不一致');
            const entry = normalize(raw, photoSize);
            const key = slotKey(entry.owner, parseName(entry.name, entry.deleted).stem);
            if (seen.has(key)) throw new Error('相册备份含重复图片记录');
            seen.add(key);
            offset += metaSize;
            yield { entry, meta, start: offset, end: offset + photoSize };
            count++;
            offset += photoSize + 4;
        }
        throw new Error('相册备份不完整或已损坏');
    }
    async function inspectArchive(file, owners) {
        const ids = new Set(owners.map(owner => owner.uuid));
        const summary = { photos: 0, matched: 0, unmatched: 0, deletions: 0, bytes: 0 };
        for await (const { entry } of frames(file)) {
            if (entry.deleted) summary.deletions++;
            else { summary.photos++; summary.bytes += entry.bytes; }
            if (ids.has(entry.owner)) summary.matched++;
            else summary.unmatched++;
            if ((summary.matched + summary.unmatched) % 32 === 0) await yieldTurn();
        }
        return summary;
    }
    async function verifyPhoto(file, { entry, meta, start, end }) {
        const expected = new DataView(await file.slice(end, end + 4).arrayBuffer()).getUint32(0, true);
        let crc = crc32(meta);
        for (let offset = start; offset < end; offset += chunkSize) {
            const chunk = new Uint8Array(await file.slice(offset, Math.min(end, offset + chunkSize)).arrayBuffer());
            if (offset === start && !sameType(chunk, entry.type)) throw new Error('相册图片格式不符');
            crc = crc32(chunk, crc);
            await yieldTurn();
        }
        if (((crc ^ 0xffffffff) >>> 0) !== expected) throw new Error('相册图片校验失败');
        return entry.deleted ? null : file.slice(start, end, entry.type);
    }
    async function inventory(owners) {
        const taken = new Set();
        for await (const entry of vault().albumEntries(owners)) {
            taken.add(slotKey(entry.owner, parseName(entry.name, entry.deleted).stem));
            if (taken.size % 32 === 0) await yieldTurn();
        }
        return taken;
    }
    async function restoreArchive(file, owners, progress = () => {}) {
        const byOwner = new Map(owners.map(owner => [owner.uuid, owner]));
        const taken = await inventory(owners);
        const result = { restored: 0, deleted: 0, skipped: 0, unmatched: 0, failed: 0 };
        for await (const frame of frames(file)) {
            const { entry } = frame;
            const owner = byOwner.get(entry.owner);
            if (!owner) result.unmatched++;
            else {
                const key = slotKey(owner.uuid, parseName(entry.name, entry.deleted).stem);
                if (taken.has(key)) result.skipped++;
                else try {
                    const blob = await verifyPhoto(file, frame);
                    const written = await vault().putAlbumEntry(owner, entry, () => blob);
                    if (!written) result.skipped++;
                    else if (entry.deleted) result.deleted++;
                    else result.restored++;
                    taken.add(key);
                } catch (_) { result.failed++; }
            }
            progress(result);
        }
        return result;
    }

    async function migrateAlbum(source, target, links) {
        const planned = new Map(), unresolved = new Set(), taken = await inventory([target]);
        const result = { copied: 0, skipped: 0, failed: 0, linked: 0, deleted: 0, missing: 0 };
        for (let i = 0; i < links.length; i++) {
            const link = links[i];
            const from = await vault().albumStem(link.from), to = await vault().albumStem(link.to);
            const targets = planned.get(from) || new Set();
            targets.add(to);
            planned.set(from, targets);
            if (link.required && !taken.has(slotKey(target.uuid, to))) unresolved.add(from);
            if ((i + 1) % 64 === 0) await yieldTurn();
        }
        const seen = new Set();
        for await (const raw of vault().albumEntries([source])) {
            const stem = parseName(raw.name, raw.deleted).stem;
            if (seen.has(stem)) { result.skipped++; continue; }
            seen.add(stem);
            const destinations = planned.get(stem);
            unresolved.delete(stem);
            if (raw.ambiguous) { result.failed++; continue; }
            for (const into of destinations || [stem]) {
                const key = slotKey(target.uuid, into);
                if (taken.has(key)) { result.skipped++; continue; }
                try {
                    const entry = normalize({ ...raw, owner: target.uuid, name: into + raw.name.slice(stem.length) }, raw.bytes);
                    if (!await vault().putAlbumEntry(target, entry, () => readPhoto(raw))) result.skipped++;
                    else if (entry.deleted) result.deleted++;
                    else { result.copied++; if (destinations) result.linked++; }
                    taken.add(key);
                } catch (_) { result.failed++; }
                await yieldTurn();
            }
        }
        result.missing = unresolved.size;
        return result;
    }

    window.RPAlbumTransfer = Object.freeze({ writeArchive, inspectArchive, restoreArchive, migrateAlbum });
})();
