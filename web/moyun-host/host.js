(() => {
    'use strict';
    const origin = 'https://moyun.rp-local.invalid';
    const protocol = 'rp-local-moyun-v1';
    const writer = document.getElementById('writer');
    const notice = document.getElementById('notice');
    const dialog = document.getElementById('books');
    const list = document.getElementById('book-list');
    const startup = document.getElementById('startup');
    const store = RPLocalMoyunStore.create(indexedDB);
    const pending = new Map();
    let requestId = 0, active = false, busy = false, exporting = null, noticeTimer;
    let cutoutTop = 0;
    const tell = (message, persist = false) => {
        window.clearTimeout(noticeTimer);
        notice.textContent = message || '';
        notice.hidden = !message;
        if (message && !persist) noticeTimer = window.setTimeout(() => tell(''), 5000);
    };
    const send = data => writer.contentWindow.postMessage({ protocol, ...data }, origin);
    function setCutoutTop(devicePixels) {
        if (!Number.isFinite(devicePixels) || devicePixels < 0) return;
        cutoutTop = Math.ceil(devicePixels / (window.devicePixelRatio || 1));
        document.documentElement.style.setProperty('--rp-moyun-cutout-top', cutoutTop + 'px');
        if (active) send({ kind: 'cutout-top', value: cutoutTop });
    }
    const call = (op, value) => new Promise((resolve, reject) => {
        const id = ++requestId;
        const timer = window.setTimeout(() => { pending.delete(id); reject(new Error('墨韵没有响应，当前稿件仍保留')); }, 24000);
        pending.set(id, result => { window.clearTimeout(timer); result.error ? reject(new Error(result.error)) : resolve(result.value); });
        send({ kind: 'host-call', id, op, value });
    });
    const showBusy = state => { busy = state; };
    async function leave(legacy, layered = false) {
        if (dialog.open && !legacy) { dialog.close(); return; }
        if (busy) return;
        if (exporting) { tell('请先完成或取消文件导出'); return; }
        showBusy(true);
        try {
            if (active) {
                if (layered && await call('back-layer')) return;
                const reason = await call('before-leave');
                if (reason) { tell(reason, true); return; }
            }
            if (!window.RPLocalMoyunDevice?.exit(!!legacy)) throw new Error('暂时无法返回，请稍后重试');
        } catch (error) { tell(error.message, true); }
        finally { showBusy(false); }
    }

    async function chooseBook() {
        if (!active || busy || dialog.open) return;
        list.textContent = '正在读取旧书架…';
        dialog.showModal();
        try {
            const books = await store.listLegacy();
            list.textContent = books.length ? '' : '旧版书架还没有作品。';
            for (const book of books) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'book';
                const title = document.createElement('strong');
                title.textContent = book.title;
                const meta = document.createElement('small');
                meta.textContent = book.issue || (book.chapters + ' 章 · ' + book.characters + ' 位角色 · 导入为新书');
                button.disabled = !!book.issue;
                button.append(title, meta);
                button.addEventListener('click', async () => {
                    if (busy || !dialog.open) return;
                    showBusy(true);
                    dialog.close();
                    tell('正在迁移「' + book.title + '」…', true);
                    try {
                        const data = await store.readLegacy(book.id);
                        const result = await call('import-legacy', data);
                        tell(result?.already ? '这本书已导入墨韵，原稿仍在旧版。' : '已导入新书，原稿仍在旧版。');
                    } catch (error) { tell(error.message || '迁移失败，原稿仍在旧版', true); }
                    finally { showBusy(false); }
                });
                list.append(button);
            }
        } catch (error) { list.textContent = error.message || '旧书架读取失败'; }
    }

    const encode = bytes => {
        let value = '';
        for (let i = 0; i < bytes.length; i += 8192) value += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return btoa(value);
    };
    async function exportOpened(id, status) {
        const item = exporting;
        if (!item || item.id !== id || item.writing) return;
        if (status !== 'open') {
            exporting = null;
            if (status === 'cancel') { tell('已取消导出'); item.resolve(false); }
            else item.reject(new Error('无法创建导出文件，请换一个保存位置重试'));
            return;
        }
        item.writing = true;
        let ok = false, finished = false;
        try {
            for (let at = 0; at < item.blob.size; at += 49152) {
                const bytes = new Uint8Array(await item.blob.slice(at, at + 49152).arrayBuffer());
                if (!window.RPLocalMoyunDevice?.writeFile(id, encode(bytes))) throw new Error('文件写入失败');
            }
            ok = true;
        } catch (_) {}
        try { finished = window.RPLocalMoyunDevice?.completeFile(id, ok) === true; }
        finally {
            exporting = null;
            if (finished) item.resolve(true);
            else item.reject(new Error('文件未完整写入，请检查剩余空间或换一个保存位置'));
        }
    }
    function saveExport(value) {
        if (exporting) throw new Error('已有文件正在导出');
        if (!(value?.blob instanceof Blob) || value.blob.size > 512 * 1024 * 1024
            || typeof value.name !== 'string' || !value.name.trim()) throw new Error('导出文件无效或超过 512 MB');
        const id = String(++requestId);
        return new Promise((resolve, reject) => {
            exporting = { id, blob: value.blob, resolve, reject, writing: false };
            try {
                if (!window.RPLocalMoyunDevice?.chooseFile(id, value.name.slice(0, 170), value.blob.type, value.blob.size)) {
                    throw new Error('无法打开文件保存位置');
                }
            } catch (error) { exporting = null; reject(error); }
        });
    }
    const openLink = href => {
        if (typeof href !== 'string' || href.length > 4096) throw new Error('链接无效');
        const url = new URL(href);
        if (!['https:', 'http:'].includes(url.protocol) || url.origin === origin || url.username || url.password) throw new Error('这个链接不能在浏览器打开');
        if (navigator.userActivation && !navigator.userActivation.isActive) throw new Error('请点按链接以打开浏览器');
        if (!window.RPLocalMoyunDevice?.openLink(url.href)) throw new Error('无法打开浏览器，请稍后重试');
        return true;
    };
    const appAction = action => {
        if (action === 'import-legacy') return chooseBook();
        if (action === 'legacy') return leave(true);
        if (action === 'return') return leave(false);
        throw new Error('未知的 RP-local 操作');
    };
    const operations = Object.freeze({ read: value => store.read(value), header: () => store.header(),
        write: value => store.write(value), download: saveExport, 'open-link': openLink, 'app-action': appAction });
    window.addEventListener('message', async event => {
        const data = event.data;
        if (event.source !== writer.contentWindow || event.origin !== origin || data?.protocol !== protocol) return;
        if (data.kind === 'ready') {
            active = true;
            send({ kind: 'cutout-top', value: cutoutTop });
            startup.hidden = true;
            document.documentElement.dataset.writerReady = 'true';
            tell('');
            return;
        }
        if (data.kind === 'host-result') { const result = pending.get(data.id); pending.delete(data.id); result?.(data); return; }
        if (data.kind !== 'writer-call' || !Object.hasOwn(operations, data.op) || !Number.isSafeInteger(data.id)) return;
        try { send({ kind: 'writer-result', id: data.id, value: await operations[data.op](data.value) }); }
        catch (error) { send({ kind: 'writer-result', id: data.id, name: error?.name, error: error?.message || '墨韵本地操作失败' }); }
    });
    Object.defineProperty(window, 'RPLocalMoyunHost', { value: Object.freeze({
        back: () => leave(false, true), exportOpened, setCutoutTop
    }) });
    document.getElementById('close').addEventListener('click', () => leave(false));
    document.getElementById('legacy').addEventListener('click', () => leave(true));
    tell('正在打开墨韵…', true);
    window.setTimeout(() => { if (!active) tell('墨韵加载较慢，可以先打开旧版小说。', true); }, 12000);
    writer.src = origin + '/index.html';
})();
