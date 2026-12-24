(function () {
    'use strict';
    const { ref, computed, onMounted, onBeforeUnmount, watch } = Vue;
    const PAGE_SIZE = 48;

    const withBrowserPhotos = (mode, run) => new Promise((resolve, reject) => {
        const request = indexedDB.open('RPHubImageVaultV1', 1);
        let db, tx, finished = false;
        const finish = (error, value) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            db?.close();
            if (error) reject(error);
            else resolve(value);
        };
        const timer = setTimeout(() => {
            try { tx?.abort(); } catch (_) {}
            finish(new Error('本地相册操作超时'));
        }, 10000);
        request.onupgradeneeded = () => {
            const store = request.result.createObjectStore('images', { keyPath: 'k' });
            store.createIndex('g', 'g');
            store.createIndex('a', 'a');
            request.result.createObjectStore('meta', { keyPath: 'k' });
        };
        request.onsuccess = () => {
            db = request.result;
            if (finished) { db.close(); return; }
            let result;
            try {
                tx = db.transaction('images', mode);
                tx.onabort = () => finish(tx.error || new Error('本地相册操作已中止'));
                tx.oncomplete = () => finish(null, result);
                run(tx.objectStore('images'), value => { result = value; });
            } catch (error) { finish(error); }
        };
        request.onerror = () => finish(request.error);
    });

    const readBrowserPhotos = (owner, after) => withBrowserPhotos('readonly', (store, done) => {
        const page = { entries: [], hasMore: false, next: null };
        const request = store.openCursor(after === null ? null : IDBKeyRange.lowerBound(after, true));
        request.onsuccess = () => {
            const row = request.result;
            if (!row) { done(page); return; }
            const item = row.value;
            if (item.b && item.owner === owner) {
                if (page.entries.length === PAGE_SIZE) {
                    page.hasMore = true;
                    done(page);
                    return;
                }
                page.entries.push({ name: item.k, blob: item.b, bytes: item.n || item.b.size });
                page.next = row.primaryKey;
            }
            row.continue();
        };
    });

    const removeBrowserPhoto = (owner, name) => withBrowserPhotos('readwrite', (store, done) => {
        const request = store.get(name);
        request.onsuccess = () => {
            if (request.result?.owner !== owner) return;
            store.delete(name);
            done(true);
        };
    });
    const GalleryPage = {
        components: { Icon: window.RPAppShell.Icon, MascotHeader: window.RPAppShell.MascotHeader, ThemeMascot: window.RPAppShell.ThemeMascot, CharacterCover: window.RPHubComponents.CharacterCover },
        props: { characters: { type: Array, default: () => [] }, active: Boolean, embedded: Boolean },
        setup(props, { expose }) {
            const search = ref('');
            const selectedId = ref('');
            const photos = ref([]);
            const counts = ref({});
            const loading = ref(false);
            const error = ref('');
            const readError = ref('');
            const hasMore = ref(false);
            const previewIndex = ref(-1);
            const zoomed = ref(false);
            const saving = ref(false);
            const gallerySurface = ref(null), galleryScroll = ref(null), previewSurface = ref(null);
            const glass = window.RPGalleryGlass(() => props.active, () => [gallerySurface.value, previewSurface.value]);
            let sequence = 0;
            let nativeEntries = [];
            let nextKey = null;
            const urls = new Set();
            const releaseUrls = () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
            const local = window.RPLocalStore;
            const selected = computed(() => props.characters.find(card => card.uuid === selectedId.value));
            const albums = computed(() => props.characters.filter(card =>
                String(card.name || '').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())));
            const preview = computed(() => photos.value[previewIndex.value] || null);
            const coverLoaded = ({ target: image }) => {
                image.classList.remove('is-missing');
                image.closest('.shell-album-cover').style.setProperty('--album-ratio', `${image.naturalWidth} / ${image.naturalHeight}`);
            };
            const folder = card => card.storageFolder || local.safeName(card.importedName || card.name);
            const nativeList = card => local.call('list', '图片/' + folder(card))
                .filter(item => !item.directory && /\.(webp|png|jpe?g|gif)$/i.test(item.name))
                .sort((a, b) => (b.modified || 0) - (a.modified || 0) || a.name.localeCompare(b.name));
            const resetPhotos = () => {
                sequence++;
                releaseUrls();
                nativeEntries = [];
                nextKey = null;
                photos.value = [];
                previewIndex.value = -1;
                zoomed.value = false;
                hasMore.value = false;
                loading.value = false;
                readError.value = '';
                error.value = '';
                notice.value = '';
                endPress();
                exitSelect();
            };
            const loadMore = async () => {
                const card = selected.value;
                if (!card || loading.value) return;
                const token = sequence;
                loading.value = true;
                readError.value = '';
                try {
                    if (local.available) {
                        if (!photos.value.length) nativeEntries = nativeList(card);
                        const base = '图片/' + folder(card) + '/';
                        const batch = nativeEntries.slice(photos.value.length, photos.value.length + PAGE_SIZE);
                        photos.value = photos.value.concat(batch.map(item => ({ ...item, url: local.imageUrl(base + item.name) })));
                        hasMore.value = photos.value.length < nativeEntries.length;
                        counts.value[card.uuid] = nativeEntries.length;
                    } else {
                        const page = await readBrowserPhotos(card.uuid, nextKey);
                        if (token !== sequence) return;
                        // 只在结果仍属于当前相簿时，为本页创建对象 URL。
                        const batch = page.entries.map(({ name, blob, bytes }) => {
                            const url = URL.createObjectURL(blob);
                            urls.add(url);
                            return { name, url, bytes };
                        });
                        photos.value = photos.value.concat(batch);
                        hasMore.value = page.hasMore;
                        nextKey = page.next;
                        counts.value[card.uuid] = page.hasMore ? undefined : photos.value.length;
                    }
                } catch (failure) {
                    if (token === sequence) readError.value = failure.message || '图片读取失败';
                } finally { if (token === sequence) loading.value = false; }
            };
            const open = card => {
                if (!card) return;
                resetPhotos();
                selectedId.value = card.uuid;
                if (gallerySurface.value) gallerySurface.value.scrollTop = 0;
                if (galleryScroll.value) galleryScroll.value.scrollTop = 0;
                return loadMore();
            };
            const back = () => {
                if (preview.value) { previewIndex.value = -1; zoomed.value = false; error.value = ''; return true; }
                if (selectMode.value) { exitSelect(); return true; }
                if (selectedId.value) { selectedId.value = ''; resetPhotos(); return true; }
                return false;
            };
            const move = async delta => {
                if (!preview.value) return;
                const token = sequence, from = previewIndex.value;
                const next = from + delta;
                if (next >= photos.value.length && hasMore.value) await loadMore();
                if (token !== sequence || previewIndex.value !== from || next < 0 || next >= photos.value.length) return;
                previewIndex.value = next;
                zoomed.value = false;
                error.value = '';
            };
            const save = async () => {
                if (!preview.value || saving.value) return;
                saving.value = true;
                try {
                    await window.RPImageDownload.run(preview.value.url, { name: selected.value?.importedName || selected.value?.name });
                    error.value = '';
                } catch (failure) { error.value = failure.message; }
                finally { saving.value = false; }
            };
            // ── [rphub 2.9.127] 长按多选 ──────────────────────────────
            //   长按 450ms 进入选择模式并选中该张；选择模式下单击改为勾选/取消。
            //   批量下载复用单张的下载通道，批量删除走本地文件 remove。
            const selectMode = ref(false);
            const picked = ref([]);
            const notice = ref('');
            let pressTimer = null, pressStart = null, longPressed = null;
            const isPicked = name => picked.value.indexOf(name) >= 0;
            const enterSelectMode = () => {
                if (photos.value.length) selectMode.value = true;
            };
            const enterSelect = photo => {
                selectMode.value = true;
                if (!isPicked(photo.name)) picked.value = [...picked.value, photo.name];
            };
            const togglePick = photo => {
                picked.value = isPicked(photo.name)
                    ? picked.value.filter(name => name !== photo.name)
                    : [...picked.value, photo.name];
            };
            const selectAll = () => {
                picked.value = photos.value.map(photo => photo.name);
                selectMode.value = true;
            };
            const exitSelect = () => { selectMode.value = false; picked.value = []; };
            const startPress = (photo, event) => {
                if (!event.isPrimary || event.button !== 0) return;
                longPressed = null;
                if (selectMode.value) return;
                pressStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
                clearTimeout(pressTimer);
                pressTimer = setTimeout(() => {
                    pressTimer = null;
                    longPressed = photo.name;
                    enterSelect(photo);
                }, 450);
            };
            const movePress = event => {
                if (event.pointerId !== pressStart?.id) return;
                if (Math.abs(event.clientX - pressStart.x) > 10 || Math.abs(event.clientY - pressStart.y) > 10) endPress();
            };
            const endPress = event => {
                if (event && event.pointerId !== pressStart?.id) return;
                clearTimeout(pressTimer); pressTimer = null; pressStart = null;
            };
            const onPhotoClick = (photo, index, event) => {
                if (event.detail && photo.name === longPressed) { longPressed = null; return; }
                if (selectMode.value) { togglePick(photo); return; }
                previewIndex.value = index;
                zoomed.value = false;
            };
            const batchSave = async () => {
                if (!picked.value.length || saving.value) return;
                saving.value = true; notice.value = '';
                const token = sequence;
                const native = typeof window.AndroidBridge?.saveImageToGallery === 'function';
                const targetName = selected.value?.importedName || selected.value?.name;
                let ok = 0, fail = 0;
                const chosen = new Set(picked.value);
                for (const photo of photos.value.filter(item => chosen.has(item.name))) {
                    if (token !== sequence) break;
                    try { await window.RPImageDownload.run(photo.url, { name: targetName }); ok += 1; }
                    catch (_) { fail += 1; }
                }
                saving.value = false;
                if (token !== sequence) return;
                notice.value = (native ? '已提交到系统相册 ' : '已开始下载 ') + ok + ' 张' + (fail ? '，失败 ' + fail + ' 张' : '');
                if (!fail) exitSelect();
            };
            const batchRemove = async () => {
                if (!picked.value.length || saving.value || !selected.value) return;
                const list = [...picked.value];
                const card = selected.value, token = sequence;
                const base = '图片/' + folder(card), removed = new Set();
                saving.value = true;
                try {
                    const confirmMsg = '从角色相册删除选中的 ' + list.length + ' 张本地图片？此操作不可撤销。';
                    const confirmed = window.AndroidBridge?.isNativeApp?.() && typeof window.__rpConfirmAction === 'function'
                        ? await window.__rpConfirmAction(confirmMsg, '删除本地图片') : window.confirm(confirmMsg);
                    if (!confirmed || token !== sequence) return;
                    for (const name of list) {
                        try {
                            if (local.available) {
                                local.call('remove', base + '/' + name);
                                const stem = String(name || '').replace(/\.[^.]+$/, '');
                                if (stem) { try { local.call('remove', base + '/.索引/' + stem + '.json'); } catch (_) {} }
                            } else if (!await removeBrowserPhoto(card.uuid, name)) continue;
                            removed.add(name);
                        } catch (_) {}
                    }
                    if (token !== sequence) return;
                    for (const photo of photos.value) {
                        if (removed.has(photo.name) && urls.delete(photo.url)) URL.revokeObjectURL(photo.url);
                    }
                    photos.value = photos.value.filter(photo => !removed.has(photo.name));
                    nativeEntries = nativeEntries.filter(photo => !removed.has(photo.name));
                    counts.value[card.uuid] = local.available ? nativeEntries.length : hasMore.value ? undefined : photos.value.length;
                    const failed = list.length - removed.size;
                    notice.value = '已删除 ' + removed.size + ' 张' + (failed ? '，失败 ' + failed + ' 张' : '');
                    // 删除失败的项目继续保持选中，用户可以在修复权限或桥接后直接重试。
                    // 成功项已经从列表移除，picked 只留下失败项。
                    picked.value = list.filter(name => !removed.has(name));
                    if (!failed) exitSelect();
                } finally {
                    saving.value = false;
                }
            };
            const keys = event => {
                if (!props.active || !preview.value) return;
                if (event.key === 'Escape') { event.preventDefault(); back(); }
                if (event.key === 'ArrowLeft') move(-1);
                if (event.key === 'ArrowRight') move(1);
            };
            const onImagesChanged = event => {
                delete counts.value[event.detail];
                if (props.active && selected.value?.uuid === event.detail && !saving.value) open(selected.value);
            };
            onMounted(() => {
                window.addEventListener('keydown', keys);
                window.addEventListener('rp-gallery-images-changed', onImagesChanged);
            });
            watch(() => props.active, value => {
                if (!value) resetPhotos();
                else if (selected.value) open(selected.value);
            });
            watch(selected, card => { if (!card && selectedId.value) { selectedId.value = ''; resetPhotos(); } });
            onBeforeUnmount(() => {
                sequence++; endPress(); releaseUrls();
                window.removeEventListener('keydown', keys);
                window.removeEventListener('rp-gallery-images-changed', onImagesChanged);
            });
            expose({ back, open, selectedId });
            return { search, selected, albums, photos, counts, loading, error, readError, hasMore, loadMore, preview, previewIndex, zoomed, saving, open, back, move, save, coverLoaded,
                selectMode, picked, notice, isPicked, enterSelectMode, togglePick, selectAll, exitSelect, startPress, movePress, endPress, onPhotoClick, batchSave, batchRemove,
                gallerySurface, galleryScroll, previewSurface, glassPointer: glass.pointer, glassReset: glass.reset };
        },
        template: `
          <section ref="gallerySurface" class="shell-page shell-gallery" :class="{'shell-gallery--album':selected}" @pointermove.passive="glassPointer" @pointerleave="glassReset">
            <mascot-header v-if="!selected && !embedded" title="画廊" :active="active" :count="characters.length+' 本相簿'" pose="album"></mascot-header>
            <header v-else-if="selected" class="shell-page-header yy-album-heading">
              <div class="shell-album-title"><button type="button" class="shell-icon-button" aria-label="返回相簿列表" @click="back"><icon name="ArrowLeft"/></button><div><h1>{{selected.name}}</h1></div></div>
              <button v-if="!selectMode && photos.length" type="button" class="shell-gallery-action" @click="enterSelectMode"><icon name="CheckCheck"/>选择</button>
              <span class="shell-count">{{hasMore?'已加载 ':''}}{{photos.length}} 张</span>
            </header>
            <label v-if="!selected" class="shell-search"><icon name="Search"/><input v-model="search" type="search" aria-label="搜索角色相簿" placeholder="搜索角色相簿"></label>
            <p v-if="error" role="alert" class="shell-error">{{error}}</p>
            <template v-if="!selected">
              <div class="shell-album-grid">
                <button v-for="card in albums" :key="card.uuid" type="button" class="shell-album" @click="open(card)" :aria-label="'打开相簿：'+card.name">
                  <div class="shell-album-cover"><div class="shell-album-aperture image-glass"><icon name="Images"/><character-cover v-if="card.avatar" :src="card.avatar" :uuid="card.uuid" :alt="card.name" loading="lazy" decoding="async" @error="$event.target.classList.add('is-missing');$event.target.closest('.shell-album-cover').style.removeProperty('--album-ratio')" @load="coverLoaded"></character-cover></div></div>
                  <strong>{{card.name}}</strong><small>{{counts[card.uuid] === null?'读取失败':counts[card.uuid] === undefined?'本地相簿':counts[card.uuid]+' 张图片'}}</small>
                </button>
              </div>
              <div v-if="!albums.length" class="shell-empty"><theme-mascot class="yy-empty-mascot" pose="confused" alt="困惑的陈玥"></theme-mascot><h2>{{search?'没有匹配的相簿':'还没有角色相簿'}}</h2><p>{{search?'试试其他角色名':'导入角色卡后，相簿会显示在这里。'}}</p></div>
            </template>
            <template v-else>
              <div ref="galleryScroll" class="shell-gallery-scroll">
                <p v-if="loading && !photos.length" role="status">正在读取本地图片…</p>
                <div v-else-if="!photos.length && !readError" class="shell-empty"><theme-mascot class="yy-empty-mascot" pose="album" alt="抱着相簿的陈玥"></theme-mascot><h2>相簿还是空的</h2><p>这张角色卡生成并保存的图片会出现在这里。</p></div>
                <div class="shell-photo-grid" :class="{'is-selecting':selectMode}" @pointermove.passive="movePress" @pointerup="endPress" @pointercancel="endPress" @pointerleave="endPress">
                  <button v-for="(photo,index) in photos" :key="photo.name" type="button"
                    class="image-glass shell-photo-cell" :class="{'is-picked':isPicked(photo.name)}"
                    @pointerdown="startPress(photo, $event)" @click="onPhotoClick(photo, index, $event)"
                    :aria-pressed="selectMode ? isPicked(photo.name) : null"
                    :aria-label="'第 '+(index+1)+' 张图片'">
                    <img :src="photo.url" alt="" loading="lazy">
                    <small>{{Math.round(photo.bytes/1024)}} KB</small>
                    <span v-if="selectMode" class="shell-photo-check" :class="{'is-on':isPicked(photo.name)}"><icon name="Check"/></span>
                  </button>
                </div>
                <p v-if="readError" class="shell-error" role="alert">{{readError}}</p>
                <button v-if="readError || hasMore" type="button" class="shell-button" :disabled="loading" @click="loadMore">{{loading?'正在读取…':readError?'重新读取':'加载更多图片'}}</button>
              </div>
              <p v-if="notice" class="shell-gallery-notice" role="status">{{notice}}</p>
              <div v-if="selectMode" class="shell-gallery-actions" role="group" aria-label="相簿批量操作">
                <div class="shell-gallery-action-head">
                  <span class="shell-gallery-count" aria-live="polite">已选 {{picked.length}} 张</span>
                  <button type="button" class="shell-gallery-action is-quiet" @click="exitSelect">取消</button>
                </div>
                <div class="shell-gallery-action-buttons">
                  <button type="button" class="shell-gallery-action" :disabled="saving" @click="selectAll"><icon name="CheckCheck"/><span>全选当前已加载</span></button>
                  <button type="button" class="shell-gallery-action" :disabled="!picked.length||saving" @click="batchSave"><icon name="Download"/><span>{{saving?'保存中':'下载'}}</span></button>
                  <button type="button" class="shell-gallery-action is-danger" :disabled="!picked.length||saving" @click="batchRemove"><icon name="Trash2"/><span>删除</span></button>
                </div>
              </div>
            </template>
            <teleport to="body">
              <div v-if="preview && active" ref="previewSurface" class="shell-photo-viewer" role="dialog" aria-modal="true" aria-label="查看图片" @click.self="back" @pointermove.passive="glassPointer" @pointerleave="glassReset">
                <header><button type="button" class="shell-icon-button" aria-label="关闭大图" @click="back"><icon name="X"/></button><span>{{previewIndex+1}} / {{photos.length}}{{hasMore?'+':''}}</span><button type="button" class="shell-icon-button" :disabled="saving" aria-label="保存图片到相册" title="保存图片到相册" @click="save"><icon name="Download"/></button></header>
                <div class="shell-photo-stage" :class="{'is-zoomed':zoomed}"><div class="shell-photo-glass image-glass"><img :src="preview.url" alt="生成的图片" @click="zoomed=!zoomed"></div></div>
                <footer><button type="button" class="shell-icon-button" :disabled="previewIndex===0" aria-label="上一张图片" @click="move(-1)"><icon name="ChevronLeft"/></button><button type="button" class="shell-icon-button" aria-label="切换图片缩放" @click="zoomed=!zoomed"><icon name="Expand"/></button><button type="button" class="shell-icon-button" :disabled="loading || (previewIndex===photos.length-1 && !hasMore)" aria-label="下一张图片" @click="move(1)"><icon name="ChevronRight"/></button></footer>
                <p v-if="error || readError" role="alert" class="shell-viewer-error">{{error || readError}}</p>
              </div>
            </teleport>
          </section>`
    };
    window.RPGalleryPage = GalleryPage;
})();
