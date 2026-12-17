/**
 * RP-Hub 图片库（2.8.36）
 *
 * 定位：把散落在消息里的图片、以及每次生图的结果，收成一份可浏览 / 可清理 / 可导出的索引。
 *
 * 聊天图片索引使用独立的 RPHubGalleryDB。每条保留最长边 240px 的缩略图，
 * 以及原图可用时的来源地址。主页面通过 mount 把列表挂入标签页。
 *
 * 生图历史的实际含义：官方每次重载都会按 data-image-request 重新 POST 生成，
 * 且重 roll 会覆盖消息里的 tag（app.js:2167）。本模块把每次成功的结果连同 tag
 * 一起记下来，于是「配方」和「当时那张图」都留得住。
 */
(function () {
    'use strict';
    try { if (window.parent && window.parent !== window) return; } catch (_) { return; }
    if (window.__RPHubImageGalleryInstalled) return;
    window.__RPHubImageGalleryInstalled = true;

    var DB_NAME = 'RPHubGalleryDB';
    var DB_VERSION = 1;
    var STORE = 'images';
    var THUMB_MAX = 240;
    var THUMB_QUALITY = 0.82;
    // 生图 URL 里带着用户的 imageGenKey，入库前替换掉，用时再取回。
    var TOKEN_PLACEHOLDER = '__RPHUB_TOKEN__';
    var NAV_ITEM_ID = 'rphub-gallery-nav';
    var OVERLAY_ID = 'rphub-gallery-overlay';
    var STYLE_ID = 'rphub-gallery-style';
    // 为旧布局中单独加载图库模块的场景保留导航兜底。
    var ICON_PATH = 'M4 5a2 2 0 012-2h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 3h4v4H7V8zm0 6h10m-10 3h7';

    const PAGE_SIZE = 48;
    const DB_TIMEOUT = 10000;
    let dbPromise = null, records = null, loadPromise = null;
    const knownIds = new Set();
    const collectQueue = [];
    let collecting = false;
    let lastError = '';
    const stats = { done: 0, thumbFailed: 0, noSrc: 0 };
    let observerTimer = null, repaintTimer = null;
    let gallery = null;

    function openDb() {
        if (dbPromise) return dbPromise;
        const attempt = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            let expired = false;
            const timer = setTimeout(() => {
                expired = true;
                reject(new Error('打开聊天图片库超时'));
            }, DB_TIMEOUT);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(STORE)) {
                    const store = db.createObjectStore(STORE, { keyPath: 'id' });
                    store.createIndex('byCreatedAt', 'createdAt');
                    store.createIndex('byKind', 'kind');
                }
            };
            request.onsuccess = () => {
                clearTimeout(timer);
                const db = request.result;
                if (expired) { db.close(); return; }
                const disconnect = () => {
                    if (dbPromise !== attempt) return;
                    dbPromise = null;
                    records = null;
                    knownIds.clear();
                };
                db.onversionchange = () => { db.close(); disconnect(); };
                db.onclose = disconnect;
                resolve(db);
            };
            request.onerror = () => { clearTimeout(timer); reject(request.error); };
        });
        dbPromise = attempt;
        attempt.catch(() => { if (dbPromise === attempt) dbPromise = null; });
        return attempt;
    }

    // 等事务完成再报成功，写请求成功后仍可能因配额或落盘失败而中止。
    async function transaction(mode, work) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const timer = setTimeout(() => {
                try { tx.abort(); } catch (_) {}
                reject(new Error('聊天图片库操作超时'));
            }, DB_TIMEOUT);
            tx.onabort = () => { clearTimeout(timer); reject(tx.error || new Error('聊天图片库操作已中止')); };
            let result;
            tx.oncomplete = () => { clearTimeout(timer); resolve(result?.()); };
            try { result = work(tx.objectStore(STORE)); }
            catch (error) {
                clearTimeout(timer);
                tx.abort();
                reject(error);
            }
        });
    }

    function readRecords(ids) {
        return transaction('readonly', store => {
            const gets = ids.map(id => store.get(id));
            return () => gets.map(get => get.result);
        });
    }

    function isVisibleRecord(record) {
        return record && !record.removed && !window.RPImagePolicy.isUiUrl(record.originUrl);
    }

    function listSummaries() {
        return transaction('readonly', store => {
            const list = [];
            const request = store.openCursor();
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor) return;
                if (isVisibleRecord(cursor.value)) list.push(summarize(cursor.value));
                cursor.continue();
            };
            return () => list.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
        });
    }

    function summarize(record) {
        return {
            id: record.id, kind: record.kind, source: record.source,
            characterId: String(record.characterId || ''), characterName: String(record.characterName || ''),
            bytes: record.thumb?.size || 0, createdAt: Number(record.createdAt) || 0
        };
    }

    function loadRecords() {
        if (records) return Promise.resolve(records);
        if (!loadPromise) {
            loadPromise = listSummaries().then(list => { records = list; return list; })
                .finally(() => { loadPromise = null; });
        }
        return loadPromise;
    }

    function inspectRecords() {
        return transaction('readonly', store => {
            const request = store.getAll();
            return () => (request.result || []).filter(isVisibleRecord).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        });
    }

    /* ============================================================
     * 二、官方状态读取（只读，不写回）
     * ============================================================ */

    function getVueState() {
        try {
            var el = document.getElementById('app');
            if (el && el.__vue_app__ && el.__vue_app__._instance) {
                return el.__vue_app__._instance.setupState || el.__vue_app__._instance.proxy || null;
            }
            if (el && el.__vue_app__ && el.__vue_app__._container && el.__vue_app__._container._vnode) {
                var component = el.__vue_app__._container._vnode.component;
                return component ? component.setupState : null;
            }
        } catch (error) { /* 官方结构变了就静默降级 */ }
        return null;
    }

    function unwrap(value) {
        return (value && typeof value === 'object' && 'value' in value) ? value.value : value;
    }

    function getSettings() {
        var state = getVueState();
        if (!state) return null;
        try { return unwrap(state.settings) || null; } catch (error) { return null; }
    }

    function currentContext() {
        var state = getVueState();
        var ctx = { chatId: '', characterId: '', characterName: '' };
        if (!state) return ctx;
        try {
            var character = unwrap(state.currentCharacter) || null;
            if (character) {
                ctx.characterId = String(character.uuid || character.id || '');
                ctx.characterName = String(character.name || '');
            }
            var branch = unwrap(state.activeStoryBranchId) || 'main';
            ctx.chatId = (ctx.characterId || 'unknown') + '::' + String(branch);
        } catch (error) { /* 拿不到就用空上下文，不影响记录本身 */ }
        return ctx;
    }

    function currentHistory() {
        var state = getVueState();
        if (!state) return [];
        try {
            var history = unwrap(state.chatHistory);
            return Array.isArray(history) ? history : [];
        } catch (error) { return []; }
    }

    /* ============================================================
     * 三、URL 脱敏与还原
     * ============================================================ */

    function maskUrl(url) {
        if (!url) return '';
        return String(url).replace(/([?&]token=)[^&]*/i, '$1' + TOKEN_PLACEHOLDER);
    }

    function resolveUrl(url) {
        if (!url) return '';
        if (String(url).indexOf(TOKEN_PLACEHOLDER) === -1) return url;
        var settings = getSettings();
        var token = settings && settings.imageGenKey ? String(settings.imageGenKey).trim() : '';
        return String(url).replace(TOKEN_PLACEHOLDER, encodeURIComponent(token));
    }

    /* ============================================================
     * 四、缩略图
     * ============================================================ */

    function blobFromDataUrl(dataUrl) {
        return fetch(dataUrl).then(function (response) { return response.blob(); });
    }

    function decodeBlob(blob) {
        if (typeof createImageBitmap === 'function') {
            return createImageBitmap(blob).catch(function () { return decodeViaImage(blob); });
        }
        return decodeViaImage(blob);
    }

    // 旧 WebView 没有 createImageBitmap 时的兜底：走 <img> + objectURL
    function decodeViaImage(blob) {
        return new Promise(function (resolve, reject) {
            var url = URL.createObjectURL(blob);
            var img = new Image();
            img.onload = function () {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = function () {
                URL.revokeObjectURL(url);
                reject(new Error('图片解码失败'));
            };
            img.src = url;
        });
    }

    function makeThumb(source) {
        // 缩略图失败不应该拖垮整条采集队列：Android WebView 上 canvas.toBlob
        // 偶发不回调，一旦那张图卡住，后面的图就永远排不上。这里全部限时 + 兜底。
        return raceTimeout(makeThumbInner(source), 12000, '缩略图生成超时').catch(function (error) {
            lastError = String(error && error.message ? error.message : error);
            console.warn('[图库] 缩略图失败:', lastError);
            return { blob: null, width: 0, height: 0 };
        });
    }

    function raceTimeout(promise, ms, message) {
        var timer = null;
        var timeout = new Promise(function (_, reject) {
            timer = setTimeout(function () { reject(new Error(message)); }, ms);
        });
        return Promise.race([promise, timeout]).then(function (value) {
            if (timer) clearTimeout(timer);
            return value;
        }, function (error) {
            if (timer) clearTimeout(timer);
            throw error;
        });
    }

    function dataUrlToBlob(dataUrl) {
        var parts = String(dataUrl).split(',');
        var mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/webp';
        var binary = atob(parts[1] || '');
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new Blob([bytes], { type: mime });
    }

    function makeThumbInner(source) {
        var blobPromise = String(source).indexOf('data:') === 0
            ? blobFromDataUrl(source)
            : fetch(source, { mode: 'cors', credentials: 'omit' }).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.blob();
            });
        return blobPromise.then(decodeBlob).then(function (image) {
            var width = image.width || image.naturalWidth || 0;
            var height = image.height || image.naturalHeight || 0;
            if (!width || !height) throw new Error('图片尺寸异常');
            var scale = Math.min(1, THUMB_MAX / Math.max(width, height));
            var thumbW = Math.max(1, Math.round(width * scale));
            var thumbH = Math.max(1, Math.round(height * scale));
            var canvas = document.createElement('canvas');
            canvas.width = thumbW;
            canvas.height = thumbH;
            canvas.getContext('2d').drawImage(image, 0, 0, thumbW, thumbH);
            if (typeof image.close === 'function') { try { image.close(); } catch (error) { /* 忽略 */ } }
            return new Promise(function (resolve) {
                var settled = false;
                var finish = function (blob) {
                    if (settled) return;
                    settled = true;
                    resolve({ blob: blob || null, width: width, height: height });
                };
                try {
                    canvas.toBlob(function (blob) {
                        if (blob) { finish(blob); return; }
                        // WebP 不被支持时会回 null，改走 dataURL 兜底。
                        try { finish(dataUrlToBlob(canvas.toDataURL('image/webp', THUMB_QUALITY))); }
                        catch (error) { finish(null); }
                    }, 'image/webp', THUMB_QUALITY);
                } catch (error) { finish(null); }
                // toBlob 完全不回调时的最后一道保险。
                setTimeout(function () {
                    if (settled) return;
                    try { finish(dataUrlToBlob(canvas.toDataURL('image/webp', THUMB_QUALITY))); }
                    catch (error) { finish(null); }
                }, 3000);
            });
        });
    }

    /* ============================================================
     * 五、记录
     * ============================================================ */

    function shortHash(text) {
        var value = String(text || '');
        // 长 base64 不整串遍历：长度 + 首尾片段已经足够区分。
        var sample = value.length > 512
            ? value.slice(0, 128) + value.slice(-128) + '#' + value.length
            : value;
        var hash = 5381;
        for (var i = 0; i < sample.length; i++) {
            hash = ((hash << 5) + hash + sample.charCodeAt(i)) | 0;
        }
        return (hash >>> 0).toString(36);
    }

    function parseRequestMeta(requestUrl) {
        var meta = { tag: '', model: '', size: '', artist: '' };
        if (!requestUrl) return meta;
        try {
            var url = new URL(requestUrl, window.location.href);
            meta.tag = url.searchParams.get('tag') || '';
            meta.model = url.searchParams.get('model') || '';
            meta.size = url.searchParams.get('size') || '';
            meta.artist = url.searchParams.get('artist') || '';
        } catch (error) { /* 解析失败就留空 */ }
        return meta;
    }

    function enqueue(id, task) {
        if (knownIds.has(id)) return;
        knownIds.add(id);
        collectQueue.push({ id, task });
        drainQueue();
    }

    async function drainQueue() {
        if (collecting || !collectQueue.length) return;
        const { id, task } = collectQueue.shift();
        collecting = true;
        try {
            const exists = await transaction('readonly', store => {
                const request = store.getKey(id);
                return () => request.result !== undefined;
            });
            if (exists) return;
            const record = await task();
            await transaction('readwrite', store => { store.add(record); });
            stats.done++;
            if (!record.thumb) stats.thumbFailed++;
            if (records && !records.some(item => item.id === id) && isVisibleRecord(record)) records.unshift(summarize(record));
            scheduleRepaint();
        } catch (error) {
            knownIds.delete(id);
            lastError = String(error?.message || error);
            console.warn('[图库] 采集失败:', lastError);
        } finally {
            setTimeout(() => { collecting = false; drainQueue(); }, 60);
        }
    }

    function recordUploadedImage(message, messageIndex, imageIndex, ctx) {
        var attachment = message && message.imageAttachments && message.imageAttachments[imageIndex];
        var dataUrl = attachment && attachment.dataUrl;
        if (!dataUrl || String(dataUrl).indexOf('data:image/') !== 0) return;
        var id = 'up:' + ctx.chatId + ':' + messageIndex + ':' + imageIndex + ':' + shortHash(dataUrl);
        enqueue(id, async function () {
            const thumb = await makeThumb(dataUrl);
            return {
                    id: id,
                    kind: 'upload',
                    thumb: thumb.blob,
                    width: thumb.width,
                    height: thumb.height,
                    tag: '',
                    model: '',
                    size: '',
                    originUrl: '',
                    source: 'data',
                    chatId: ctx.chatId,
                    characterId: ctx.characterId,
                    characterName: ctx.characterName,
                    messageIndex: messageIndex,
                    imageIndex: imageIndex,
                    createdAt: Date.now()
            };
        });
    }

    function recordGeneratedImage(card) {
        if (!card || !card.isConnected) return;
        if (card.dataset.imageJobState !== 'done' && card.dataset.imageJobState !== 'frozen') return;
        if (card.classList.contains('is-generation-error')) return;
        var image = card.querySelector('img');
        var src = image && (image.currentSrc || image.src);
        if (!src || !image.complete || !image.naturalWidth || !image.naturalHeight) {
            stats.noSrc++;
            return;
        }
        if (!window.RPImagePolicy.isContentImage(image)) return;
        var requestUrl = card.dataset.imageRequest || '';
        var meta = parseRequestMeta(requestUrl);
        // 去重键刻意不含 src：同一张卡片的 img.src 会随加载状态变化（相对/绝对、带不带 query），
        // 用它当键会把一张图算成两条。真正稳定的是「配方 + 会话 + 官方 job id」。
        // 重 roll 会改写 tag（app.js:2167）并产生新 job id，因此旧图天然保留。
        var ctx = currentContext();
        var id = 'gen:' + shortHash(meta.tag) + ':' + ctx.chatId + ':' + (card.dataset.imageJobId || '');
        enqueue(id, async function () {
            const thumb = await makeThumb(src);
            return {
                    id: id,
                    kind: 'gen',
                    thumb: thumb.blob,
                    width: thumb.width,
                    height: thumb.height,
                    tag: meta.tag,
                    model: meta.model,
                    size: meta.size,
                    originUrl: maskUrl(src),
                    source: 'remote',
                    chatId: ctx.chatId,
                    characterId: ctx.characterId,
                    characterName: ctx.characterName,
                    messageIndex: -1,
                    imageIndex: -1,
                    createdAt: Date.now()
            };
        });
    }

    /* ============================================================
     * 六、采集：上传图（读官方 chatHistory）+ 生图（读 DOM 卡片）
     * ============================================================ */

    function collectUploadedFromHistory() {
        var history = currentHistory();
        if (!history.length) return;
        var ctx = currentContext();
        history.forEach(function (message, messageIndex) {
            if (!message) return;
            var attachments = message.imageAttachments;
            if (!Array.isArray(attachments) || !attachments.length) return;
            attachments.forEach(function (_, imageIndex) {
                recordUploadedImage(message, messageIndex, imageIndex, ctx);
            });
        });
    }

    var MD_IMAGE_PATTERN = /!\[[^\]]*\]\(\s*([^)\s]+)/g;
    var HTML_IMAGE_PATTERN = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;

    function matchAll(text, pattern) {
        var out = [];
        if (!text) return out;
        pattern.lastIndex = 0;
        var m;
        while ((m = pattern.exec(text)) !== null) {
            out.push(m[1]);
            if (m.index === pattern.lastIndex) pattern.lastIndex++;
        }
        return out;
    }

    function isUsableImageUrl(url) {
        var value = String(url || '').trim();
        if (!value) return false;
        if (window.RPImagePolicy.isUiUrl(value)) return false;
        if (/^data:image\//i.test(value)) return true;
        if (/^https?:\/\//i.test(value)) return true;
        // 相对路径也要收（有些卡会写 ./img/a.png）；只挡掉明显不是图片的来源。
        return !/^(#|javascript:|mailto:|tel:|blob:)/i.test(value);
    }

    /**
     * 正文里的插图：AI 回复常直接写 markdown 图片或 <img>，
     * 这类图既不在 imageAttachments 里，也不一定是生图卡片，只能从消息正文里抠。
     */
    function collectContentImagesFromHistory() {
        var history = currentHistory();
        if (!history.length) return;
        var ctx = currentContext();
        history.forEach(function (message, messageIndex) {
            if (!message) return;
            var content = String(message.content || '');
            if (!content) return;
            var urls = matchAll(content, MD_IMAGE_PATTERN).concat(matchAll(content, HTML_IMAGE_PATTERN));
            urls.forEach(function (url, imageIndex) {
                if (!isUsableImageUrl(url)) return;
                recordContentImage(url, messageIndex, imageIndex, ctx);
            });
        });
    }

    function recordContentImage(url, messageIndex, imageIndex, ctx) {
        var id = 'ct:' + ctx.chatId + ':' + messageIndex + ':' + shortHash(url);
        enqueue(id, async function () {
            const thumb = await makeThumb(url);
            return {
                    id: id,
                    kind: 'gen',
                    source: 'content',
                    thumb: thumb.blob,
                    width: thumb.width,
                    height: thumb.height,
                    tag: '',
                    model: '',
                    size: '',
                    originUrl: maskUrl(url),
                    chatId: ctx.chatId,
                    characterId: ctx.characterId,
                    characterName: ctx.characterName,
                    messageIndex: messageIndex,
                    imageIndex: imageIndex,
                    createdAt: Date.now()
            };
        });
    }

    function collectGeneratedFromDom() {
        // 成功任务和从本地恢复的历史图都能采集，错误或占位图片不入库。
        var cards = document.querySelectorAll('.generated-image-card');
        for (var i = 0; i < cards.length; i++) recordGeneratedImage(cards[i]);
    }

    var collectTimer = null;
    function scheduleCollect() {
        if (collectTimer) return;
        collectTimer = setTimeout(function () {
            collectTimer = null;
            try {
                collect();
            } catch (error) {
                console.warn('[图库] 采集调度失败:', error);
            }
        }, 800);
    }

    /* ============================================================
     * 七、样式（跟随官网主题令牌）
     * ============================================================ */

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            #rphub-gallery-overlay {
                display:flex; flex-direction:column; min-height:0; min-width:0; flex:1;
                background:var(--shell-bg,var(--c-canvas,#f9fafb)); color:var(--shell-text,var(--c-text,#1f2937));
            }
            #rphub-gallery-overlay:not(.rphub-gal-embedded) {position:fixed; inset:0; z-index:2147483000;}
            #rphub-gallery-overlay [hidden] {display:none !important;}
            .rphub-gal-head,.rphub-gal-foot {
                flex:none; padding:10px 12px; background:var(--shell-surface,var(--c-surface,#fff));
                border-color:var(--shell-line,var(--c-border,#e5e7eb));
            }
            .rphub-gal-head {border-bottom-width:1px;}
            .rphub-gal-head h2 {margin:0 0 8px; font-size:1rem; font-weight:700;}
            .rphub-gal-filters {display:flex; gap:6px; flex-wrap:wrap; align-items:center;}
            .rphub-gal-filters select {min-width:0; flex:1 1 92px; width:0;}
            .rphub-gal-btn,.rphub-gal-filters select {
                min-height:40px; padding:6px 9px; border:1px solid var(--shell-line,var(--c-border,#e5e7eb));
                border-radius:8px; background:var(--shell-surface,var(--c-surface,#fff));
                color:var(--shell-text,var(--c-text,#1f2937)); font:inherit; font-size:.8125rem;
            }
            .rphub-gal-btn:disabled {opacity:.45; cursor:default;}
            .rphub-gal-btn.is-danger {color:var(--c-danger,#ba3740);}
            .rphub-gal-body {flex:1; min-height:0; overflow:auto; padding:10px 12px 18px;}
            .rphub-gal-grid {display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,82px),1fr)); gap:8px;}
            @media(min-width:640px){.rphub-gal-grid{grid-template-columns:repeat(auto-fill,minmax(134px,1fr));}}
            .rphub-gal-item {
                position:relative; display:grid; place-items:center; aspect-ratio:1; min-width:0; overflow:hidden;
                border:1px solid var(--shell-line,var(--c-border,#e5e7eb)); border-radius:9px;
                background:var(--shell-surface,var(--c-surface,#fff)); touch-action:pan-y; user-select:none;
                -webkit-user-select:none; -webkit-touch-callout:none;
            }
            .rphub-gal-item img {position:absolute; inset:0; width:100%; height:100%; object-fit:contain; pointer-events:none;}
            .rphub-gal-item.is-picked,.rphub-gal-item:focus-visible,.rphub-gal-item.is-holding {
                outline:2px solid var(--shell-accent,var(--c-accent,#5564dc)); outline-offset:-2px;
            }
            .rphub-gal-tick {display:none; position:absolute; top:5px; right:5px; border-radius:50%; background:#fff; color:#205c48; width:22px; height:22px; font-weight:800;}
            .rphub-gal-item.is-picked .rphub-gal-tick {display:grid; place-items:center;}
            .rphub-gal-placeholder {font-size:.75rem; padding:5px; color:var(--shell-muted,var(--c-text-2,#6b7280));}
            .rphub-gal-search-status {padding:20px 4px; text-align:center; font-size:.8125rem; line-height:1.6;}
            .rphub-gal-body > .rphub-gal-btn {display:block; margin:12px auto 0;}
            .rphub-gal-foot {border-top-width:1px; font-size:.75rem; color:var(--shell-muted,var(--c-text-2,#6b7280));}
            .rphub-gal-actions {display:flex; gap:6px; flex-wrap:wrap; align-items:center;}
            .rphub-gal-count {font-weight:650; margin-right:4px;}
            .rphub-gal-viewer {
                position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; margin:0; padding:0;
                border:0; background:#17181b; color:#fff;
            }
            .rphub-gal-viewer[open] {display:flex; flex-direction:column;}
            .rphub-gal-viewer img {flex:1; min-height:0; width:100%; object-fit:contain;}
            .rphub-gal-viewer-note {text-align:center; font-size:.8125rem; padding:0 10px; overflow-wrap:anywhere;}
            .rphub-gal-viewer-bar {display:flex; gap:6px; padding:10px 12px max(12px,env(safe-area-inset-bottom)); flex-wrap:wrap; justify-content:center;}
            .rphub-gal-viewer-bar .rphub-gal-btn {background:#33343a; color:#fff; border-color:#606168;}
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    /* ============================================================
     * 八、导航抽屉入口
     * ============================================================ */

    function formatBytes(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
        return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    }

    // 2.8.118 places the gallery before backup and repairs its position after a menu rerender.
    var NAV_ANCHOR_LABELS = ['数据与备份', '数据备份', '灯塔', '在线时长'];

    function mountNavItem() {
        if (window.RPLocalWorkspace || window.RPThemePacks?.current !== 'classic') return;
        var existing = document.getElementById(NAV_ITEM_ID);
        // 导航项现在由 Vue 渲染并带有同一 id；位置正确时不再克隆插入。
        if (existing && existing.classList.contains('app-navigation-item')) return;
        var items = document.querySelectorAll('.app-navigation-grid .app-navigation-item');
        var target = null;
        var tail = null;
        for (var i = 0; i < items.length; i++) {
            if (existing && items[i] === existing) continue;
            var spans = items[i].querySelectorAll('span');
            var text = spans.length ? String(spans[spans.length - 1].textContent || '').trim() : '';
            if (NAV_ANCHOR_LABELS.indexOf(text) >= 0) { target = items[i]; break; }
            tail = items[i];
        }
        if (existing && existing.isConnected && target && existing.nextElementSibling === target) return;
        if (existing && existing.isConnected && !target) return;
        if (existing && existing.isConnected) existing.remove();
        if (!target && !tail) return;

        ensureStyle();
        var btn = (target || tail).cloneNode(true);
        btn.id = NAV_ITEM_ID;
        btn.removeAttribute('aria-current');
        btn.classList.remove('is-current');
        var clonedSpans = btn.querySelectorAll('span');
        if (clonedSpans.length) clonedSpans[clonedSpans.length - 1].textContent = '图片管理';
        var path = btn.querySelector('svg path');
        if (path) path.setAttribute('d', ICON_PATH);
        var dot = btn.querySelector('.app-navigation-status');
        if (dot) dot.remove();

        // 捕获阶段截住：克隆节点本就没有官方的 selectView 监听，这里再兜一层，
        // 顺手把抽屉关掉，避免浮层盖在还开着的菜单上。
        btn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            var closer = document.querySelector('.app-navigation-close');
            if (closer) { try { closer.click(); } catch (error) { /* 忽略 */ } }
            openGallery();
        }, true);

        if (target) target.parentElement.insertBefore(btn, target);
        else tail.parentElement.appendChild(btn);
    }

    /* ============================================================
     * 九、图库浮层
     * ============================================================ */

    function sourceOf(record) {
        if (record.kind === 'upload') return 'upload';
        return record.source === 'content' ? 'content' : 'gen';
    }

    function filtered(state, list = records || []) {
        return list.filter(record => (!state.source.value || sourceOf(record) === state.source.value)
            && (!state.character.value || ':' + record.characterId === state.character.value));
    }

    function updateCharacterOptions(state, list) {
        const groups = new Map();
        for (const record of list) {
            const key = ':' + record.characterId;
            if (!groups.has(key)) groups.set(key, { name: record.characterName || '未关联角色', count: 0 });
            groups.get(key).count++;
        }
        const options = [[ '', '全部角色' ], ...Array.from(groups).sort((a, b) => b[1].count - a[1].count)
            .map(([key, value]) => [key, value.name + '（' + value.count + '）'])];
        const signature = JSON.stringify(options);
        if (signature === state.optionSignature) return;
        const value = state.character.value;
        state.character.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
        state.character.value = groups.has(value) ? value : '';
        state.optionSignature = signature;
    }

    function releaseTiles(state) {
        state.grid.replaceChildren();
        for (const tile of state.tiles.values()) releaseTile(tile);
        state.tiles.clear();
    }

    function releaseTile(tile) {
        clearTimeout(tile.holdTimer);
        if (tile.url) URL.revokeObjectURL(tile.url);
        tile.button.remove();
    }

    function scheduleRepaint() {
        if (!gallery || gallery.failed || repaintTimer) return;
        repaintTimer = setTimeout(() => {
            repaintTimer = null;
            if (gallery && !gallery.failed) renderGrid(gallery);
        }, 240);
    }

    async function renderGrid(state) {
        const seq = ++state.renderSequence;
        const current = () => gallery === state && state.root.isConnected && state.renderSequence === seq;
        try {
            const list = await loadRecords();
            if (!current()) return;
            updateCharacterOptions(state, list);
            const matches = filtered(state, list);
            const visible = matches.slice(0, state.limit);
            const wanted = new Set(visible.map(item => item.id));
            const added = visible.filter(item => !state.tiles.has(item.id));
            const images = added.length ? await readRecords(added.map(item => item.id)) : [];
            if (!current()) return;
            for (const [id, tile] of state.tiles) {
                if (wanted.has(id)) continue;
                releaseTile(tile);
                state.tiles.delete(id);
            }
            for (const image of images) {
                if (isVisibleRecord(image)) state.tiles.set(image.id, buildTile(state, image));
            }
            let before = state.grid.firstElementChild;
            for (const item of visible) {
                const tile = state.tiles.get(item.id);
                if (!tile) continue;
                const button = tile.button;
                if (button !== before) state.grid.insertBefore(button, before);
                before = button.nextElementSibling;
            }
            state.failed = false;
            state.status.textContent = matches.length ? '' : list.length
                ? '当前筛选没有图片。' : '还没有收录图片。聊天生图、上传图和正文插图会出现在这里。';
            state.status.hidden = !!matches.length;
            state.more.hidden = visible.length >= matches.length;
            state.retry.hidden = true;
            updateActions(state, matches);
        } catch (error) {
            if (!current()) return;
            console.warn('[图库] 读取失败:', error);
            state.failed = true;
            state.more.hidden = true;
            state.retry.hidden = false;
            state.status.hidden = false;
            state.status.textContent = '聊天图片历史读取失败，请重试。';
            updateActions(state);
        }
    }

    function updateActions(state, list = filtered(state)) {
        const selecting = state.selected !== null;
        const picked = state.selected?.size || 0;
        for (const [id, tile] of state.tiles) {
            const on = !!state.selected?.has(id);
            tile.button.classList.toggle('is-picked', on);
            if (selecting) tile.button.setAttribute('aria-pressed', String(on));
            else tile.button.removeAttribute('aria-pressed');
        }
        state.actions.hidden = !selecting;
        state.select.hidden = selecting;
        state.select.disabled = state.busy || state.failed || !list.length;
        state.source.disabled = state.busy;
        state.character.disabled = state.busy;
        const total = list.length;
        const visible = Math.min(state.limit, total);
        state.summary.textContent = state.failed ? '' : '共 ' + total + ' 张 · 已加载 ' + visible + ' 张 · 缩略图 ' + formatBytes(list.reduce((sum, item) => sum + item.bytes, 0));
        state.count.textContent = '已选 ' + picked + ' 张';
        state.pickFiltered.hidden = visible >= total;
        state.pickLoaded.disabled = state.busy || state.failed || !state.tiles.size;
        state.pickFiltered.disabled = state.busy || state.failed || !total;
        for (const button of state.batchButtons) button.disabled = state.busy || !picked;
    }

    function buildTile(state, record) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rphub-gal-item';
        button.dataset.id = record.id;
        const source = sourceOf(record);
        const label = (source === 'upload' ? '聊天上传图' : source === 'content' ? '正文图片' : '生成图片')
            + (record.tag ? '：' + record.tag : '');
        button.setAttribute('aria-label', label);
        const localUrl = record.thumb ? URL.createObjectURL(record.thumb) : '';
        const placeholder = document.createElement('span');
        placeholder.className = 'rphub-gal-placeholder';
        placeholder.textContent = '缩略图不可用';
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.alt = '';
        const url = localUrl || resolveUrl(record.originUrl);
        if (url) {
            img.onerror = () => { img.hidden = true; placeholder.hidden = false; };
            img.src = url;
            placeholder.hidden = true;
            button.appendChild(img);
        }
        const tick = document.createElement('span');
        tick.className = 'rphub-gal-tick';
        tick.setAttribute('aria-hidden', 'true');
        tick.textContent = '✓';
        button.append(placeholder, tick);
        const tile = { button, url: localUrl, holdTimer: null };
        let start = null, heldAt = 0;
        const stop = () => {
            clearTimeout(tile.holdTimer);
            start = null;
            button.classList.remove('is-holding');
        };
        button.addEventListener('pointerdown', event => {
            if (state.busy || state.selected || !event.isPrimary || event.button !== 0) return;
            start = { x: event.clientX, y: event.clientY };
            button.classList.add('is-holding');
            tile.holdTimer = setTimeout(() => {
                if (gallery !== state || !button.isConnected) return;
                heldAt = Date.now();
                stop();
                state.selected = new Set([record.id]);
                updateActions(state);
            }, 480);
        });
        button.addEventListener('pointermove', event => {
            if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) stop();
        });
        for (const event of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(event, stop);
        button.addEventListener('contextmenu', event => event.preventDefault());
        button.addEventListener('click', event => {
            if (state.busy || (event.detail && Date.now() - heldAt < 700)) return;
            if (!state.selected) { openViewer(state, record, button); return; }
            if (!state.selected.delete(record.id)) state.selected.add(record.id);
            updateActions(state);
        });
        return tile;
    }

    function closeViewer(state, restoreFocus = true) {
        const viewer = state.viewer;
        if (!viewer) return false;
        state.viewer = null;
        viewer.dialog.close();
        viewer.dialog.remove();
        if (viewer.url) URL.revokeObjectURL(viewer.url);
        if (restoreFocus && viewer.trigger.isConnected) viewer.trigger.focus({ preventScroll: true });
        return true;
    }

    function openViewer(state, record, trigger) {
        closeViewer(state, false);
        const dialog = document.createElement('dialog');
        dialog.className = 'rphub-gal-viewer';
        dialog.setAttribute('aria-label', '查看聊天图片');
        const img = document.createElement('img');
        img.alt = record.tag || '聊天图片';
        const note = document.createElement('p');
        note.className = 'rphub-gal-viewer-note';
        note.setAttribute('role', 'status');
        const bar = document.createElement('div');
        bar.className = 'rphub-gal-viewer-bar';
        const thumb = record.thumb ? URL.createObjectURL(record.thumb) : '';
        const original = resolveUrl(record.originUrl);
        const upload = record.kind === 'upload';
        let preview = upload ? thumb : original || thumb;
        const hint = upload ? '图库只保留上传图的缩略图。' : '';
        note.textContent = preview ? hint : '图片已不可用。';
        if (preview) img.src = preview;
        img.onerror = () => {
            if (thumb && preview !== thumb) {
                img.src = preview = thumb;
                note.textContent = '原图不可用，正在显示缩略图。';
            } else { img.hidden = true; note.textContent = '图片已不可用。'; }
        };
        const action = (label, fn) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'rphub-gal-btn';
            button.textContent = label;
            button.addEventListener('click', () => fn(button));
            bar.appendChild(button);
            return button;
        };
        action(upload ? '保存缩略图' : '保存图片', async button => {
            button.disabled = true;
            try {
                const fallback = thumb && preview === thumb;
                await saveRecord(record, fallback);
                note.textContent = saveLabel() + (fallback ? '（缩略图）' : '');
            } catch (error) { note.textContent = error?.message || '图片保存失败。'; }
            finally { button.disabled = false; }
        }).disabled = !preview;
        if (record.tag) action('复制配方', async () => {
            try { await navigator.clipboard.writeText(record.tag); note.textContent = '已复制配方'; }
            catch (_) { note.textContent = '复制失败，请检查剪贴板权限。'; }
        });
        action('从图库移除', () => { closeViewer(state); removeEntries(state, [record.id]); });
        const closeButton = action('关闭', () => closeViewer(state));
        img.hidden = !preview;
        dialog.append(img, note, bar);
        dialog.addEventListener('cancel', event => { event.preventDefault(); closeViewer(state); });
        document.body.appendChild(dialog);
        state.viewer = { dialog, url: thumb, trigger };
        dialog.showModal();
        closeButton.focus();
    }

    function saveLabel() {
        return typeof window.AndroidBridge?.saveImageToGallery === 'function' ? '已提交到系统相册' : '已开始下载';
    }

    async function saveRecord(record, useThumb) {
        const source = useThumb || record.kind === 'upload' ? record.thumb : resolveUrl(record.originUrl) || record.thumb;
        if (!source) throw new Error('没有可保存的图片');
        if (!window.RPImageDownload) throw new Error('当前环境不支持保存图片');
        await window.RPImageDownload.save(source, { name: 'RP图片' });
    }

    function toast(message, error = false) {
        window.dispatchEvent(new CustomEvent('rp:notice', { detail: { message, error } }));
    }

    async function runBatch(state, operation) {
        if (state.busy) return;
        state.busy = true;
        updateActions(state);
        try { await operation(); }
        catch (error) { toast(error?.message || '操作失败，请重试', true); }
        finally {
            state.busy = false;
            if (gallery === state) updateActions(state);
        }
    }

    function removeEntries(state, ids) {
        if (!ids.length) return;
        return runBatch(state, async () => {
            const message = '从图片库移除 ' + ids.length + ' 张图片？聊天消息和原图会保留。';
            const confirmed = window.AndroidBridge?.isNativeApp?.() && typeof window.__rpConfirmAction === 'function'
                ? await window.__rpConfirmAction(message, '从图库移除') : window.confirm(message);
            if (!confirmed || gallery !== state) return;
            const removed = new Set();
            for (const id of ids) {
                try {
                    // 用无图片内容的标记防止定时采集把移除的记录加回来。
                    await transaction('readwrite', store => { store.put({ id, removed: true }); });
                    removed.add(id);
                    state.selected?.delete(id);
                } catch (error) { console.warn('[图库] 移除记录失败:', error); }
            }
            if (records) records = records.filter(record => !removed.has(record.id));
            const failed = ids.length - removed.size;
            if (!failed) state.selected = null;
            toast('已移除 ' + removed.size + ' 张' + (failed ? '，失败 ' + failed + ' 张' : ''), !!failed);
            if (gallery === state) await renderGrid(state);
            else scheduleRepaint();
        });
    }

    function saveSelected(state) {
        const ids = Array.from(state.selected || []);
        if (!ids.length) return;
        return runBatch(state, async () => {
            let done = 0, failed = 0;
            for (const id of ids) {
                try {
                    const [record] = await readRecords([id]);
                    if (!isVisibleRecord(record)) throw new Error('图片已不可用');
                    await saveRecord(record);
                    done++;
                } catch (_) { failed++; }
            }
            toast(saveLabel() + ' ' + done + ' 张' + (failed ? '，失败 ' + failed + ' 张' : ''), !!failed);
        });
    }

    function exportSelected(state) {
        const ids = Array.from(state.selected || []);
        if (!ids.length) return;
        return runBatch(state, async () => {
            if (typeof JSZip !== 'function') throw new Error('导出组件未就绪');
            const zip = new JSZip();
            let count = 0;
            for (const id of ids) {
                const [record] = await readRecords([id]);
                if (!isVisibleRecord(record) || !record.thumb) continue;
                const type = record.thumb.type;
                const extension = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : 'webp';
                zip.file('image-' + ++count + '.' + extension, record.thumb);
            }
            if (!count) throw new Error('所选图片没有可导出的缩略图');
            const name = 'rphub-gallery-' + Date.now() + '.zip';
            if (typeof window.AndroidBridge?.saveFile === 'function') {
                const base64 = await zip.generateAsync({ type: 'base64' });
                window.AndroidBridge.saveFile(base64, name, 'application/zip');
            } else {
                const blob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = name;
                document.body.appendChild(anchor);
                anchor.click();
                anchor.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
            }
            toast('已提交 ' + count + ' 张缩略图的导出' + (count < ids.length ? '，跳过 ' + (ids.length - count) + ' 张' : ''));
        });
    }

    function selectAll(state, scope) {
        state.selected = new Set(scope === 'loaded' ? state.tiles.keys() : filtered(state).map(record => record.id));
        updateActions(state);
    }

    function closeGallery(host) {
        if (!gallery || (host && host !== gallery.host)) return false;
        const state = gallery;
        gallery = null;
        clearTimeout(repaintTimer);
        repaintTimer = null;
        closeViewer(state, false);
        state.root.remove();
        releaseTiles(state);
        return true;
    }

    function backGallery(host) {
        const state = gallery;
        if (!state || (host ? state.host !== host : state.embedded)) return false;
        if (closeViewer(state)) return true;
        if (state.selected) {
            state.selected = null;
            updateActions(state);
            state.select.focus();
            return true;
        }
        return !state.embedded && closeGallery();
    }

    function createGallery(host, embedded) {
        ensureStyle();
        const root = document.createElement('div');
        root.id = OVERLAY_ID;
        root.setAttribute('data-rphub-no-save', '');
        if (embedded) root.className = 'rphub-gal-embedded';
        else { root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '聊天图片历史'); }
        root.innerHTML = `
            <div class="rphub-gal-head">
              <h2 ${embedded ? 'hidden' : ''}>聊天图片历史</h2>
              <div class="rphub-gal-filters">
                <select class="rphub-gal-pick" aria-label="按角色卡筛选"><option value="">全部角色</option></select>
                <select class="rphub-gal-source" aria-label="按图片来源筛选">
                  <option value="">全部来源</option><option value="gen">生图</option>
                  <option value="upload">聊天上传</option><option value="content">正文图片</option>
                </select>
                <button type="button" class="rphub-gal-btn" data-act="select" disabled>选择</button>
                <button type="button" class="rphub-gal-btn" data-act="close" ${embedded ? 'hidden' : ''}>关闭</button>
              </div>
            </div>
            <div class="rphub-gal-body" id="rphub-gal-body">
              <p class="rphub-gal-search-status" role="status">正在读取聊天图片历史…</p>
              <div class="rphub-gal-grid"></div>
              <button type="button" class="rphub-gal-btn" data-act="more" hidden>加载更多图片</button>
              <button type="button" class="rphub-gal-btn" data-act="retry" hidden>重新读取</button>
            </div>
            <div class="rphub-gal-foot">
              <p class="rphub-gal-summary"></p>
              <p class="rphub-gal-upload-hint" hidden>聊天上传图只保留缩略图。</p>
              <div class="rphub-gal-actions" hidden>
                <span class="rphub-gal-count" aria-live="polite"></span>
                <button type="button" class="rphub-gal-btn" data-act="pickLoaded">全选当前已加载</button>
                <button type="button" class="rphub-gal-btn" data-act="pickFiltered">全选筛选结果</button>
                <button type="button" class="rphub-gal-btn" data-batch data-act="save">保存图片</button>
                <button type="button" class="rphub-gal-btn" data-batch data-act="export">导出缩略图</button>
                <button type="button" class="rphub-gal-btn is-danger" data-batch data-act="remove">从图库移除</button>
                <button type="button" class="rphub-gal-btn" data-act="cancel">取消选择</button>
              </div>
            </div>`;
        const query = selector => root.querySelector(selector);
        const byAction = action => query('[data-act="' + action + '"]');
        const state = {
            host, embedded, root, tiles: new Map(), selected: null, limit: PAGE_SIZE, renderSequence: 0,
            grid: query('.rphub-gal-grid'), body: query('.rphub-gal-body'), status: query('.rphub-gal-search-status'),
            source: query('.rphub-gal-source'), character: query('.rphub-gal-pick'), summary: query('.rphub-gal-summary'),
            actions: query('.rphub-gal-actions'), count: query('.rphub-gal-count'), uploadHint: query('.rphub-gal-upload-hint'),
            select: byAction('select'), retry: byAction('retry'), more: byAction('more'),
            pickLoaded: byAction('pickLoaded'), pickFiltered: byAction('pickFiltered'), batchButtons: root.querySelectorAll('[data-batch]')
        };
        const cancel = () => { state.selected = null; updateActions(state); state.select.focus(); };
        const rerender = () => {
            state.limit = PAGE_SIZE;
            state.selected = null;
            state.body.scrollTop = 0;
            state.uploadHint.hidden = state.source.value !== 'upload';
            renderGrid(state);
        };
        state.character.addEventListener('change', rerender);
        state.source.addEventListener('change', rerender);
        const actions = {
            select: () => { state.selected = new Set(); updateActions(state); state.pickLoaded.focus(); },
            close: () => closeGallery(host),
            retry: () => {
                state.retry.hidden = true;
                state.status.textContent = '正在重新读取…';
                renderGrid(state);
            },
            more: () => { state.limit += PAGE_SIZE; renderGrid(state); },
            pickLoaded: () => selectAll(state, 'loaded'),
            pickFiltered: () => selectAll(state, 'filtered'),
            cancel,
            save: () => saveSelected(state),
            export: () => exportSelected(state),
            remove: () => removeEntries(state, Array.from(state.selected || []))
        };
        root.addEventListener('click', event => {
            const button = event.target.closest?.('button[data-act]');
            if (button) actions[button.dataset.act]?.();
        });
        root.addEventListener('keydown', event => {
            if (event.key === 'Escape' && backGallery(embedded ? host : undefined)) event.preventDefault();
        });
        host.appendChild(root);
        gallery = state;
        renderGrid(state);
        scheduleCollect();
        return root;
    }

    function openGallery() {
        if (gallery && !gallery.embedded) { closeGallery(); return null; }
        if (gallery?.embedded) return gallery.root;
        return createGallery(document.body, false);
    }

    function mountGallery(host) {
        if (!host?.isConnected) return null;
        if (gallery?.host === host && gallery.root.isConnected) return gallery.root;
        closeGallery();
        return createGallery(host, true);
    }

    /* ============================================================
     * 十、注入维持 + 启动
     * ============================================================ */

    function collect() {
        collectUploadedFromHistory();
        collectContentImagesFromHistory();
        collectGeneratedFromDom();
    }

    function isChatActive() {
        return !document.hidden && getVueState()?.currentView === 'chat';
    }

    function start() {
        // 只在聊天页响应图片加载，避免图库自己的缩略图触发重复采集。
        document.addEventListener('load', event => {
            if (event.target instanceof HTMLImageElement && isChatActive()
                && event.target.closest('.chat-view-root, .generated-image-card')) scheduleCollect();
        }, true);
        setInterval(() => { if (isChatActive()) scheduleCollect(); }, 12000);
        window.addEventListener('rp-ui-theme-change', mountNavItem);
        const observer = new MutationObserver(() => {
            if (window.RPLocalWorkspace) { observer.disconnect(); return; }
            if (observerTimer || !document.getElementById('app-navigation-panel') || document.getElementById(NAV_ITEM_ID)) return;
            observerTimer = setTimeout(() => { observerTimer = null; mountNavItem(); }, 800);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }

    // 供调试与后续扩展（导出、批量操作）使用
    window.RPHubImageGallery = Object.freeze({
        open: openGallery,
        mount: mountGallery,
        close: closeGallery,
        back: backGallery,
        records: inspectRecords,
        collect,
        stats: function () {
            return {
                done: stats.done,
                thumbFailed: stats.thumbFailed,
                noSrc: stats.noSrc,
                lastError: lastError,
                objectUrls: gallery ? Array.from(gallery.tiles.values()).filter(tile => tile.url).length + (gallery.viewer?.url ? 1 : 0) : 0
            };
        },
        async clear() {
            const list = await loadRecords();
            await transaction('readwrite', store => { for (const record of list) store.delete(record.id); });
            const removed = new Set(list.map(record => record.id));
            if (records) records = records.filter(record => !removed.has(record.id));
            for (const id of removed) knownIds.delete(id);
            if (gallery) { gallery.selected = null; renderGrid(gallery); }
        }
    });
})();
