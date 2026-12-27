/* Persistent image files are separate from the disposable browser image cache. */
(function () {
    'use strict';
    if (window.__rphubImageVaultLoaded) return;
    window.__rphubImageVaultLoaded = true;
    const local = () => window.RPLocalStore;
    const pending = new Map();
    const urls = new Map();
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
    const identity = (request, owner) => owner?.identity
        ? owner.identity + (owner.revision ? '\nreroll:' + owner.revision : '')
            + '\n' + (new URL(request, location.href).searchParams.get('tag') || '')
        : canonical(request);
    const blobUrl = (key, blob) => {
        if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob));
        return urls.get(key);
    };
    const deletedKey = key => 'album-deleted:' + key;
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
        let reads;
        await transaction('readonly', (store, meta) => {
            reads = [...keys].map(k => ({ photo: store.get(k), deletion: meta.get(deletedKey(k)) }));
        }, true);
        for (const { photo, deletion } of reads) {
            if (deletion.result && (!deletion.result.owner || deletion.result.owner === owner?.uuid)) return { deleted: true };
            const record = photo.result;
            if (!record?.b || (exactOnly && record.owner !== owner.uuid)) continue;
            // Reading a chat does not copy an old URL record into the album.
            return { url: blobUrl(record.k, record.b), bytes: record.b.size };
        }
        return null;
    }
    function store(request, source, owner, { verify = false, request: sent = null, generated = false } = {}) {
        const key = identity(request, owner);
        if (pending.has(key)) return pending.get(key);
        const task = (async () => {
            // A successful generation may reuse its own saved revision. It must never
            // take the historical or legacy URL fallback used when restoring an old image.
            const saved = generated && !owner?.revision ? null : await lookup(request, owner, { exactOnly: generated });
            if (saved) return saved;
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 30000);
            let original;
            try {
                const response = await fetch(source, { cache: 'force-cache', signal: controller.signal });
                if (!response.ok) throw new Error('图片下载失败：HTTP ' + response.status);
                original = await response.blob();
            } finally {
                clearTimeout(timer);
            }
            if (!original.type.startsWith('image/')) {
                const bytes = new Uint8Array(await original.slice(0, 16).arrayBuffer());
                const mime = bytes[0] === 137 && bytes[1] === 80 ? 'image/png'
                    : bytes[0] === 255 && bytes[1] === 216 ? 'image/jpeg'
                    : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'image/webp'
                    : String.fromCharCode(...bytes.slice(0, 3)) === 'GIF' ? 'image/gif' : '';
                if (!mime) throw new Error('返回内容不是可识别的图片');
                original = new Blob([original], { type: mime });
            }
            if (!original.size || original.size > 32 * 1024 * 1024) throw new Error('图片大小异常');
            if (verify) {
                const url = URL.createObjectURL(original);
                try {
                    const image = new Image();
                    image.src = url;
                    await image.decode();
                } finally { URL.revokeObjectURL(url); }
            }
            const generation = await collectGeneration(original, { request: sent });
            const blob = await compress(original);
            // A failed candidate never becomes the chat image, so it need not block later data exports.
            const file = await local()?.saveImage(key, blob, owner, { trackFailure: !verify, generation });
            if (file) return file;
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
            }, true);
            return deleted ? { deleted: true } : { url: blobUrl(key, blob), bytes: blob.size };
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
            return file?.url ? { key, ...file } : null;
        }
        const record = await transaction('readonly', store => store.get(key));
        return record?.b && record.owner === owner.uuid ? { key, savedAt: record.t, bytes: record.b.size } : null;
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
        if (removed && urls.has(entry.key)) {
            URL.revokeObjectURL(urls.get(entry.key));
            urls.delete(entry.key);
        }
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
                meta.put({ k: deletedKey(name), owner: owner.uuid });
                removed = true;
            };
        }, true);
        if (removed && urls.has(name)) {
            URL.revokeObjectURL(urls.get(name));
            urls.delete(name);
        }
        return removed;
    }
    async function restore(card, request, owner, { exactOnly = false, deletedOnly = false, isCurrent = () => card.isConnected } = {}) {
        const inFlight = owner?.revision ? pending.get(identity(request, owner)) : null;
        const saved = await inFlight?.catch(() => null) || await lookup(request, owner, { recoverUnindexed: true, exactOnly });
        if (!saved || !isCurrent()) return false;
        if (saved.deleted) return 'deleted';
        if (deletedOnly) return false;
        const image = card.querySelector('img');
        if (!image) return false;
        image.src = saved.url;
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
        remember, saveGenerated, restore, compress, findSaved, removeSaved, removeAlbumPhoto,
        attach: (card, request, owner) => restore(card, request, owner),
        resolve: async (request, owner) => {
            const item = await lookup(request, owner, { recoverUnindexed: true });
            if (!item?.url) return null;
            return (await fetch(item.url)).blob();
        },
        stats: async () => ({ count: await transaction('readonly', store => store.count()), persistentFiles: !!local()?.available }),
        clear: () => transaction('readwrite', store => store.clear()),
    });
})();
