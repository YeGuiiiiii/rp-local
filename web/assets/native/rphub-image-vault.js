/* Persistent image files are separate from the disposable browser image cache. */
(function () {
    'use strict';
    if (window.__rphubImageVaultLoaded) return;
    window.__rphubImageVaultLoaded = true;
    const local = () => window.RPLocalStore;
    const pending = new Map();
    const imageUrls = new WeakMap();
    const imageDownloadQueues = new Map();
    const imageDownloadsPerOrigin = 2;
    let database;
    const open = () => database ||= new Promise((resolve, reject) => {
        const request = indexedDB.open('RPHubImageVaultV1', 1);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore('images', { keyPath: 'k' });
            store.createIndex('g', 'g', { unique: false });
            store.createIndex('a', 'a', { unique: false });
            request.result.createObjectStore('meta', { keyPath: 'k' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => { database = null; reject(request.error); };
    });
    const transaction = async (mode, operation, withMeta = false) => {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(withMeta ? ['images', 'meta'] : 'images', mode);
            const request = operation(tx.objectStore('images'), withMeta ? tx.objectStore('meta') : null);
            tx.oncomplete = () => resolve(request?.result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('图片保存已中止'));
        });
    };
    const canonical = value => {
        const url = new URL(value, location.href);
        url.searchParams.delete('token');
        url.searchParams.delete('nocache');
        url.searchParams.sort();
        return url.href;
    };
    const legacyKey = value => {
        const url = new URL(value, location.href);
        const pairs = [...url.searchParams].filter(([name]) => name !== 'token' && name !== 'nocache');
        pairs.sort((a, b) => a[0].localeCompare(b[0]));
        return url.origin + url.pathname + '?' + pairs.map(pair => pair.join('=')).join('&');
    };
    const scopedIdentity = (owner, tag) => owner.identity + (owner.revision ? '\nreroll:' + owner.revision : '') + '\n' + tag;
    const identity = (request, owner) => owner?.identity
        ? scopedIdentity(owner, new URL(request, location.href).searchParams.get('tag') || '') : canonical(request);
    const releaseImage = image => {
        const active = imageUrls.get(image);
        if (active) URL.revokeObjectURL(active.url);
        imageUrls.delete(image);
    };
    function display(image, entry) {
        const active = imageUrls.get(image);
        if (entry.blob && active?.key === entry.key && image.getAttribute('src') === active.url) return false;
        releaseImage(image);
        const url = entry.blob ? URL.createObjectURL(entry.blob) : entry.url;
        if (entry.blob) imageUrls.set(image, { key: entry.key, url });
        if (image.getAttribute('src') === url) return false;
        image.src = url;
        return true;
    }
    const releaseDetached = root => {
        if (!root || root.isConnected || root.nodeType !== Node.ELEMENT_NODE) return;
        if (root.matches('img')) releaseImage(root);
        else root.querySelectorAll('img').forEach(releaseImage);
    };
    const deletedKey = key => 'album-deleted:' + key;
    // A native album backup contains only safe file names and opaque stems, never provider URLs.
    const albumKey = (uuid, stem) => 'rp-album-file:' + JSON.stringify([uuid, stem]);
    const albumStem = key => local().hash(key);
    const imageExt = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' };
    const browserAlbumName = async (key, photo) => photo?.albumName
        || (await albumStem(key)) + '.' + (imageExt[photo.b?.type] || '');
    async function browserMatch(keys, owner, exactOnly) {
        let reads;
        const candidates = owner?.uuid ? await Promise.all(keys.map(async key => [key, albumKey(owner.uuid, await albumStem(key))]))
            : keys.map(key => [key]);
        await transaction('readonly', (store, meta) => {
            reads = candidates.map(slot => slot.map(key => ({ photo: store.get(key), deletion: meta.get(deletedKey(key)) })));
        }, true);
        for (const slot of reads) {
            if (slot.some(({ deletion }) => deletion.result && (!deletion.result.owner || deletion.result.owner === owner?.uuid))) return { deleted: true };
            const matches = slot.map(({ photo }) => photo.result).filter(record => record?.b);
            const record = matches.find(item => item.owner === owner?.uuid) || (!exactOnly && matches[0]);
            if (record) return record;
        }
        return null;
    }
    async function compress(blob) {
        if (blob.size < 200 * 1024 || !/^image\/(png|jpeg)$/.test(blob.type)) return blob;
        let bitmap;
        try {
            bitmap = await createImageBitmap(blob);
            if (bitmap.width * bitmap.height > 20 * 1024 * 1024) return blob;
            const canvas = document.createElement('canvas');
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            canvas.getContext('2d').drawImage(bitmap, 0, 0);
            const output = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
            canvas.width = canvas.height = 0;
            return output && output.type === 'image/webp' && output.size < blob.size * 0.95 ? output : blob;
        } catch (_) { return blob; }
        finally { bitmap?.close(); }
    }
    async function collectGeneration(original, previous) {
        const parameters = window.RPImageParameters;
        if (!parameters) return null;
        const generation = parameters.clean(previous);
        if (generation?.embedded) return generation;
        const embedded = await parameters.readEmbedded(original).catch(() => null);
        return embedded ? { ...generation, embedded } : generation;
    }
    async function lookup(request, owner, { recoverUnindexed = false, exactOnly = false } = {}) {
        if (exactOnly && (!owner?.identity || !owner.uuid)) return null;
        const key = identity(request, owner);
        if (local()?.available) {
            const file = await local().findImage(key, owner, { recoverUnindexed: recoverUnindexed && !!owner?.identity && !!owner.uuid });
            if (file) return file;
        }
        const keys = new Set([key]);
        if (!owner?.revision && !exactOnly) { keys.add(canonical(request)); keys.add(legacyKey(request)); }
        const record = await browserMatch([...keys], owner, exactOnly);
        if (record?.deleted) return record;
        // Reading a chat does not copy an old URL record into the album.
        return record?.b ? { key: record.k, blob: record.b, bytes: record.b.size } : null;
    }
    const imageFailure = (imageStage, message) => Object.assign(new Error(message), { imageStage });
    const isHttpImage = url => url.protocol === 'https:' || url.protocol === 'http:';

    async function fetchImageResponse(source, options, auth) {
        const response = await fetch(source, options);
        if (!auth?.token || (response.status !== 401 && response.status !== 403)) return response;
        const url = new URL(source, location.href);
        if (!isHttpImage(url) || url.username || url.password || url.origin !== new URL(auth.endpoint).origin) return response;
        await response.body?.cancel().catch(() => {});
        // Only the configured provider receives the token, even if the original URL redirects.
        return fetch(url.href, { ...options, cache: 'no-store', redirect: 'error',
            headers: { 'x-user-token': auth.token, Authorization: 'Bearer ' + auth.token } });
    }

    function queueImageDownload(origin, download) {
        const queue = imageDownloadQueues.get(origin) || { active: 0, waiting: [] };
        imageDownloadQueues.set(origin, queue);
        return new Promise((resolve, reject) => {
            const start = async () => {
                queue.active++;
                try { resolve(await download()); }
                catch (error) { reject(error); }
                finally {
                    queue.active--;
                    const next = queue.waiting.shift();
                    if (next) void next();
                    else if (!queue.active) imageDownloadQueues.delete(origin);
                }
            };
            if (queue.active < imageDownloadsPerOrigin) void start();
            else queue.waiting.push(start);
        });
    }

    function imageRetryDelay(response) {
        const value = response.headers.get('Retry-After')?.trim();
        if (!value) return 1000;
        if (/^[0-9]+$/.test(value)) return Number(value) * 1000;
        const date = Date.parse(value);
        return Number.isNaN(date) ? 1000 : Math.max(0, date - Date.now());
    }

    async function readImageResponse(response) {
        const cap = 32 * 1024 * 1024;
        if (!response.ok) {
            void response.body?.cancel().catch(() => {});
            throw imageFailure('fetch', '图片下载失败（HTTP ' + response.status + '）');
        }
        if (Number(response.headers.get('content-length')) > cap) {
            void response.body?.cancel().catch(() => {});
            throw imageFailure('fetch', '图片文件超过 32 MB');
        }
        if (!response.body) {
            const blob = await response.blob();
            if (blob.size > cap) throw imageFailure('fetch', '图片文件超过 32 MB');
            return blob;
        }
        const reader = response.body.getReader(), parts = [];
        let size = 0, complete = false;
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) { complete = true; break; }
                size += value.byteLength;
                if (size > cap) throw imageFailure('fetch', '图片文件超过 32 MB');
                parts.push(value);
            }
            return new Blob(parts, { type: response.headers.get('content-type')?.split(';')[0] || '' });
        } finally {
            if (!complete) void reader.cancel().catch(() => {});
            reader.releaseLock();
        }
    }

    async function downloadOriginal(source, { generated, auth, reusePreview }) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 30000);
        try {
            const options = { cache: generated && !reusePreview ? 'no-store' : 'force-cache', signal: controller.signal };
            let response = await fetchImageResponse(source, options, auth);
            if (generated && (response.status === 429 || response.status === 503)) {
                const delay = imageRetryDelay(response);
                // Short transient limits are retried on the existing result URL, without a new generation.
                if (delay <= 5000) {
                    await response.body?.cancel().catch(() => {});
                    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
                    response = await fetchImageResponse(source, options, auth);
                }
            }
            return await readImageResponse(response);
        } catch (error) {
            if (error?.imageStage) throw error;
            throw imageFailure('fetch', controller.signal.aborted ? '下载图片超时' : '无法从站点读取图片文件');
        } finally {
            clearTimeout(timer);
        }
    }

    function store(request, source, owner, { verify = false, request: sent = null, generated = false,
        keepOriginal = false, auth, reusePreview = false, onStage = () => {} } = {}) {
        const key = identity(request, owner);
        if (pending.has(key)) return pending.get(key);
        const task = (async () => {
            // A successful generation may reuse its own saved revision. It must never
            // take the historical or legacy URL fallback used when restoring an old image.
            const saved = generated && !owner?.revision ? null : await lookup(request, owner, { exactOnly: generated })
                .catch(() => { throw imageFailure('index', '相册索引读取失败'); });
            if (saved) return saved;
            let original = source;
            if (!(source instanceof Blob)) {
                if (!source) throw imageFailure('fetch', '原图暂不可用');
                const url = new URL(source, location.href);
                const download = () => downloadOriginal(url.href, { generated, auth, reusePreview });
                onStage('fetch');
                original = await (generated && isHttpImage(url) ? queueImageDownload(url.origin, download) : download());
            }
            if (original.size > 32 * 1024 * 1024) throw imageFailure('fetch', '图片文件超过 32 MB');
            onStage('decode');
            if (!original.size) throw imageFailure('decode', '站点返回了空图片');
            const bytes = new Uint8Array(await original.slice(0, 16).arrayBuffer());
            const mime = bytes[0] === 137 && bytes[1] === 80 ? 'image/png'
                : bytes[0] === 255 && bytes[1] === 216 ? 'image/jpeg'
                : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'image/webp'
                : String.fromCharCode(...bytes.slice(0, 3)) === 'GIF' ? 'image/gif' : '';
            if (!mime && !original.type.startsWith('image/')) throw imageFailure('decode', '站点返回的内容不是可识别的图片');
            if (mime && mime !== original.type) original = new Blob([original], { type: mime });
            if (verify) {
                const url = URL.createObjectURL(original);
                try {
                    const image = new Image();
                    image.src = url;
                    await image.decode();
                } catch (_) { throw imageFailure('decode', '图片无法解码'); }
                finally { URL.revokeObjectURL(url); }
            }
            const generation = await collectGeneration(original, { request: sent });
            const blob = keepOriginal ? original : await compress(original);
            // A failed candidate never becomes the chat image, so it need not block later data exports.
            onStage('write');
            const file = await local()?.saveImage(key, blob, owner, { trackFailure: !verify, generation, onStage });
            if (file) return file;
            if (local()?.available && owner?.uuid) throw imageFailure('write', '此图片格式无法存入角色相册');
            let deleted = false;
            await transaction('readwrite', (store, meta) => {
                const read = meta.get(deletedKey(key));
                read.onsuccess = () => {
                    deleted = !!read.result && (!read.result.owner || read.result.owner === owner?.uuid);
                    if (!deleted) store.put({
                        k: key, b: blob, n: blob.size, a: Date.now(), t: Date.now(),
                        compressed: true, owner: owner?.uuid || '', g: new URL(request, location.href).searchParams.get('tag') || '',
                        ...(generation && { generation }),
                    });
                };
            }, true).catch(() => { throw imageFailure('write', '浏览器相册写入失败'); });
            return deleted ? { deleted: true } : { key, blob, bytes: blob.size };
        })().finally(() => pending.delete(key));
        pending.set(key, task);
        return task;
    }
    const remember = (request, source, owner, options) => store(request, source, owner, options);
    const saveGenerated = (request, source, owner, options) => store(request, source, owner, { ...options, generated: true });
    async function findSaved(request, owner) {
        if (!owner?.identity || !owner.uuid) return null;
        const key = identity(request, owner);
        await pending.get(key);
        if (local()?.available) {
            const file = await local().findImage(key, owner);
            if (file) return file.url ? { key, ...file } : null;
        }
        const record = await browserMatch([key], owner, true);
        return record?.b ? { key: record.k, savedAt: record.t, bytes: record.b.size } : null;
    }
    async function removeSaved(entry, owner, guard) {
        if (entry.file) return local()?.removeSavedImage(entry.key, owner, entry, guard);
        let removed = false;
        await transaction('readwrite', store => {
            const get = store.get(entry.key);
            get.onsuccess = () => {
                const record = get.result;
                if (record?.owner !== owner.uuid || record.t !== entry.savedAt || record.b?.size !== entry.bytes || !guard()) return;
                store.delete(entry.key);
                removed = true;
            };
        });
        return removed;
    }
    async function removeAlbumPhoto(owner, name) {
        if (local()?.available) return local().removeAlbumImage(owner, name);
        let removed = false;
        await transaction('readwrite', (store, meta) => {
            const read = store.get(name);
            read.onsuccess = () => {
                if (!read.result?.b || read.result.owner !== owner.uuid) return;
                store.delete(name);
                const albumName = read.result.albumName;
                meta.put({ k: deletedKey(name), owner: owner.uuid,
                    ...(albumName && { albumStem: local().albumName(albumName)?.stem }) });
                removed = true;
            };
        }, true);
        return removed;
    }
    async function* browserRows(meta = false) {
        let cursor;
        for (;;) {
            const rows = await transaction('readonly', (store, metadata) => (meta ? metadata : store).getAll(
                cursor === undefined ? null : IDBKeyRange.lowerBound(cursor, true), 48), meta);
            if (!rows.length) return;
            yield* rows;
            if (rows.length < 48) return;
            cursor = rows[rows.length - 1].k;
        }
    }
    async function* albumEntries(owners) {
        const cards = new Map(owners.map(owner => [owner.uuid, owner]));
        if (!cards.size) return;
        if (local()?.available) {
            const fallback = local().albumDeletionFallback();
            for (const owner of cards.values()) yield* local().albumEntries(owner, fallback);
        }
        // In the browser an older ordinary entry and a newly restored entry can use
        // different keys for the same photo. Preserve the effective delete on export.
        for await (const row of browserRows(true)) {
            if (!cards.has(row?.owner) || typeof row.k !== 'string' || !row.k.startsWith('album-deleted:')) continue;
            const name = row.albumStem || await albumStem(row.k.slice('album-deleted:'.length));
            if (local().albumName(name, true)) yield { owner: row.owner, name, bytes: 0, deleted: true };
        }
        for await (const row of browserRows()) {
            if (!row?.b || !cards.has(row.owner)) continue;
            const name = await browserAlbumName(row.k, row);
            const type = local().albumName(name)?.type;
            if (!type) continue;
            yield { owner: row.owner, name, type, bytes: row.b.size, generation: row.generation, savedAt: row.t, blob: row.b };
        }
    }
    async function putAlbumEntry(owner, entry, getBlob) {
        if (local()?.available) return local().putAlbumEntry(owner, entry, getBlob);
        const info = local().albumName(entry.name, entry.deleted === true);
        if (!info || entry.owner !== owner.uuid) throw new Error('相册图片归属或文件名无效');
        const key = albumKey(owner.uuid, info.stem);
        const blob = entry.deleted ? null : await getBlob();
        const generation = window.RPImageParameters?.clean(entry.generation);
        let written = false;
        await transaction('readwrite', (store, meta) => {
            const photo = store.get(key), removal = meta.get(deletedKey(key));
            removal.onsuccess = () => {
                if (photo.result || removal.result) return;
                if (entry.deleted) meta.put({ k: deletedKey(key), owner: owner.uuid, albumStem: info.stem });
                else store.put({ k: key, owner: owner.uuid, albumName: entry.name, b: blob, n: blob.size,
                    a: Date.now(), t: Number(entry.savedAt) || Date.now(), compressed: true, ...(generation && { generation }) });
                written = true;
            };
        }, true);
        return written;
    }
    async function restore(card, request, owner, { exactOnly = false, deletedOnly = false, isCurrent = () => card.isConnected } = {}) {
        const inFlight = owner?.revision ? pending.get(identity(request, owner)) : null;
        const saved = await inFlight?.catch(() => null) || await lookup(request, owner, { recoverUnindexed: true, exactOnly });
        if (!saved || !isCurrent()) return false;
        if (saved.deleted) return 'deleted';
        if (deletedOnly) return false;
        const image = card.querySelector('img');
        if (!image) return false;
        display(image, saved);
        card.classList.remove('is-generating', 'is-waiting', 'is-generation-error');
        card.dataset.imageJobState = 'frozen';
        return true;
    }
    const markExpired = card => {
        if (card.dataset.imageJobState === 'failed') return;
        card.classList.remove('is-generating', 'is-waiting');
        card.classList.add('is-generation-error');
        const label = card.querySelector('.generated-image-progress-label');
        if (label) label.textContent = '图片不可用，未自动重新生成';
    };
    document.addEventListener('error', event => {
        const image = event.target;
        if (image?.tagName !== 'IMG') return;
        const card = image.closest('.generated-image-card');
        if (!card || card.dataset.imageVaultTried === '1') return;
        card.dataset.imageVaultTried = '1';
        const load = card.__imageLoad;
        const source = image.getAttribute('src');
        const isCurrent = () => (load ? load() : card.isConnected) && image.getAttribute('src') === source;
        restore(card, card.dataset.imageRequest, card.__imageOwner, { isCurrent })
            .then(found => { if (!found && isCurrent()) markExpired(card); }).catch(() => { if (isCurrent()) markExpired(card); });
    }, true);
    window.RPHubImageVault = Object.freeze({
        available: () => !!indexedDB,
        remember, saveGenerated, restore, display, releaseDetached, fetchImageResponse, readImageResponse, compress, findSaved, removeSaved, removeAlbumPhoto,
        scopedIdentity, albumStem, albumEntries, putAlbumEntry,
        attach: (card, request, owner) => restore(card, request, owner),
        resolve: async (request, owner) => {
            const item = await lookup(request, owner, { recoverUnindexed: true });
            if (item?.blob) return item.blob;
            if (!item?.url) return null;
            return (await fetch(item.url)).blob();
        },
        stats: async () => ({ count: await transaction('readonly', store => store.count()), persistentFiles: !!local()?.available }),
        clear: () => transaction('readwrite', store => store.clear()),
    });
})();
