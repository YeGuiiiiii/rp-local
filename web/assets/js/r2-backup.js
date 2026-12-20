(function () {
    const PART_BYTES = 5 * 1048576;
    const ID = /^[0-9]{13}-[a-f0-9-]{36}$/;
    const TOKEN = /^[a-f0-9]{64}$/;
    const templateUrl = 'https://github.com/YeGuiiiiii/rp-local/tree/codex%2Fr2-backup/cloudflare/r2-backup';
    const deployUrl = 'https://deploy.workers.cloudflare.com/?url=' + encodeURIComponent(templateUrl);

    // Use an independent store so neither backup channel nor the native localStorage mirror sees the token.
    async function connectionStorage(config) {
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open('RPLocalR2Connection', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('settings');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction('settings', config ? 'readwrite' : 'readonly');
                const store = tx.objectStore('settings');
                const request = config ? store.put(config, 'connection') : store.get('connection');
                tx.oncomplete = () => resolve(config || request.result);
                tx.onabort = () => reject(tx.error || new Error('无法保存 R2 连接，请重试'));
            });
        } finally { db.close(); }
    }

    function checkConfig(endpoint, token) {
        let url;
        try { url = new URL(endpoint.trim()); } catch (_) { /* Use the same input error below. */ }
        if (!url || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
            throw new Error('请填写 Worker 首页的 HTTPS 地址，例如 https://rp-local-backup.example.workers.dev');
        }
        token = token.trim();
        if (!TOKEN.test(token)) throw new Error('请输入开通时设置的 64 位备份口令');
        return { endpoint: url.origin, token };
    }

    function responseError(status, code) {
        const message = status === 401 || status === 403 ? '备份口令不匹配，请检查 BACKUP_TOKEN'
            : code === 'setup-required' ? 'Worker 尚未绑定 R2 存储桶或设置 BACKUP_TOKEN'
            : status === 404 ? '没有找到 R2 备份接口或文件，请核对 Worker 地址并刷新列表'
            : status === 429 ? 'Cloudflare 请求受限，请稍后重试'
            : status === 409 ? '云端备份的大小与上传记录不符，请重试'
            : status >= 500 ? 'R2 服务暂时无法访问，请稍后重试'
            : 'R2 拒绝了这次请求（HTTP ' + status + '）';
        const error = new Error(message);
        error.retryable = status === 408 || status === 429 || (status >= 500 && code !== 'setup-required');
        return error;
    }

    function clientFor({ endpoint, token }) {
        const request = (path, init = {}) => fetch(endpoint + '/v1/' + path, {
            ...init, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
            headers: { ...init.headers, Authorization: 'Bearer ' + token }
        });
        const json = async (path, init = {}, { timeout = 15000, retry = false, signal } = {}) => {
            for (let attempt = 0; ; attempt++) {
                if (signal?.aborted) throw new DOMException('已取消备份', 'AbortError');
                const controller = new AbortController();
                const cancel = () => controller.abort();
                signal?.addEventListener('abort', cancel, { once: true });
                const timer = setTimeout(cancel, timeout);
                try {
                    const response = await request(path, { ...init, signal: controller.signal });
                    const isJson = response.headers.get('content-type')?.includes('application/json');
                    const data = isJson ? await response.json() : null;
                    if (!response.ok) throw responseError(response.status, data?.error);
                    if (!data) throw new Error('该地址没有返回 R2 备份接口数据');
                    return data;
                } catch (original) {
                    if (signal?.aborted) throw new DOMException('已取消备份', 'AbortError');
                    let error = original;
                    if (controller.signal.aborted || error instanceof TypeError || error instanceof SyntaxError) {
                        error = new Error(controller.signal.aborted ? '连接 R2 超时，请检查网络后重试' : '无法读取 R2 接口，请检查地址和网络');
                        error.retryable = true;
                    }
                    if (!retry || !error.retryable || attempt >= 1) throw error;
                } finally {
                    clearTimeout(timer);
                    signal?.removeEventListener('abort', cancel);
                }
            }
        };
        return {
            ping: async () => {
                const data = await json('status');
                if (data.service !== 'rp-local-r2-backup' || data.version !== 1) throw new Error('此 Worker 与当前 R2 备份版本不兼容');
            },
            list: async cursor => {
                const data = await json('backups' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
                if (!Array.isArray(data.files) || data.files.some(file => !ID.test(file?.id) || typeof file.fileName !== 'string'
                    || !Number.isSafeInteger(file.sizeBytes) || file.sizeBytes <= 0 || !Number.isFinite(file.timestamp))) {
                    throw new Error('R2 备份列表格式异常');
                }
                return { files: data.files, cursor: typeof data.cursor === 'string' ? data.cursor : null };
            },
            open: async (record, signal) => {
                let response;
                try { response = await request('backups/' + record.id, { signal }); }
                catch (error) { if (signal.aborted) throw error; throw new Error('无法读取 R2 备份，请检查网络后重试'); }
                if (!response.ok) throw responseError(response.status);
                if (!response.body) throw new Error('当前环境无法流式下载备份');
                // Count actual bytes as the importer reads them. Proxies may omit Content-Length.
                let received = 0;
                return response.body.pipeThrough(new TransformStream({
                    transform(chunk, controller) {
                        received += chunk.byteLength;
                        if (received > record.sizeBytes) throw new Error('R2 备份内容超过列表中的大小，请刷新后重试');
                        controller.enqueue(chunk);
                    },
                    flush() {
                        if (received !== record.sizeBytes) throw new Error('R2 备份下载不完整，请重试');
                    }
                }));
            },
            createOutput: async (fileName, signal) => {
                const type = { 'Content-Type': 'application/json' };
                const session = await json('uploads', { method: 'POST', headers: type, body: JSON.stringify({ fileName }) }, { signal });
                if (!ID.test(session.id) || typeof session.uploadId !== 'string' || !session.uploadId || session.partBytes !== PART_BYTES) {
                    throw new Error('R2 上传会话与当前备份版本不兼容');
                }
                const path = 'uploads/' + session.id;
                const headers = { 'X-RP-Upload-Id': session.uploadId };
                const encoder = new TextEncoder();
                const buffer = new Uint8Array(PART_BYTES), parts = [];
                let filled = 0, bytes = 0;
                const flush = async () => {
                    if (!filled) return;
                    const number = parts.length + 1;
                    if (number > 10000) throw new Error('此备份超过 R2 分块上传上限，请缩小备份范围');
                    const part = await json(path + '/' + number, { method: 'PUT', headers, body: buffer.subarray(0, filled) },
                        { timeout: 120000, retry: true, signal });
                    if (part.partNumber !== number || typeof part.etag !== 'string' || !part.etag) throw new Error('R2 分块回执异常');
                    parts.push(part);
                    bytes += filled;
                    filled = 0;
                };
                return {
                    get uploadedBytes() { return bytes; },
                    write: async text => {
                        const chunk = encoder.encode(text);
                        for (let offset = 0; offset < chunk.length;) {
                            const size = Math.min(buffer.length - filled, chunk.length - offset);
                            buffer.set(chunk.subarray(offset, offset + size), filled);
                            filled += size;
                            offset += size;
                            if (filled === buffer.length) await flush();
                        }
                        return { bytes: chunk.length };
                    },
                    finish: async (expectedBytes, beforeComplete) => {
                        await flush();
                        if (bytes !== expectedBytes) throw new Error('R2 上传字节数与备份大小不符，请重试');
                        beforeComplete();
                        const record = await json(path + '/complete', { method: 'POST', headers: { ...headers, ...type },
                            body: JSON.stringify({ bytes, parts }) }, { timeout: 45000, retry: true, signal });
                        if (record.id !== session.id || record.sizeBytes !== bytes) throw new Error('R2 备份完成回执异常，请刷新列表核对');
                        return record;
                    },
                    // A lost network may prevent this request. R2 expires unfinished uploads automatically.
                    abort: () => json(path, { method: 'DELETE', headers }, { timeout: 5000 }).catch(() => {})
                };
            }
        };
    }

    function useBackup({ upload, restore, toast, blocked }) {
        const state = Vue.reactive({ deployUrl, loadingConfig: true, editing: false, firstSetup: false, endpoint: '',
            draftUrl: '', draftToken: '', revealToken: false, action: '', files: [], cursor: null, listed: false, error: '' });
        let saved, client;
        const run = async (action, operation) => {
            if (state.action || (action !== 'load' && blocked())) return;
            state.error = '';
            state.action = action;
            try { await operation(); }
            catch (error) { state.error = error.message || 'R2 备份操作未完成，请重试'; }
            finally { state.action = ''; }
        };
        const refresh = async (append = false) => {
            const page = await client.list(append ? state.cursor : null);
            const prior = append ? state.files : [];
            const known = new Set(prior.map(record => record.id));
            state.files = [...prior, ...page.files.filter(record => !known.has(record.id))];
            state.cursor = page.cursor;
            state.listed = true;
        };
        const setConnection = config => {
            saved = config;
            client = clientFor(config);
            state.endpoint = config.endpoint;
            Object.assign(state, { editing: false, draftUrl: '', draftToken: '', revealToken: false, files: [], cursor: null, listed: false });
        };
        const load = async () => {
            if (!state.loadingConfig || state.action) return;
            await run('load', async () => {
                try {
                    const config = await connectionStorage();
                    if (config) setConnection(checkConfig(config.endpoint, config.token));
                } finally { state.loadingConfig = false; }
                if (client) await refresh();
            });
        };
        const openSettings = (firstSetup = false) => {
            Object.assign(state, { editing: true, firstSetup, draftUrl: saved?.endpoint || '', draftToken: saved?.token || '', revealToken: false, error: '' });
        };
        const closeSettings = () => Object.assign(state, { editing: false, draftUrl: '', draftToken: '', revealToken: false, error: '' });
        const save = () => run('connect', async () => {
            const config = checkConfig(state.draftUrl, state.draftToken);
            await clientFor(config).ping();
            await connectionStorage(config);
            setConnection(config);
            toast('已连接 R2 备份', 'success');
            await refresh();
        });
        const makeToken = async () => {
            state.draftToken ||= Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
            try {
                await navigator.clipboard.writeText(state.draftToken);
                toast('已复制备份口令，可填入 Cloudflare 的 BACKUP_TOKEN', 'success');
            } catch (_) {
                state.revealToken = true;
                toast('请选中并复制备份口令', 'info');
            }
        };
        return Object.assign(state, {
            blocked: Vue.computed(blocked), load, openSettings, closeSettings, save, makeToken,
            refresh: (append = false) => client && run('list', () => refresh(append)),
            upload: () => client && run('upload', async () => {
                const record = await upload(client);
                if (record) state.files = [record, ...state.files.filter(item => item.id !== record.id)];
            }),
            restore: record => client && run('restore', () => {
                const source = client;
                return restore(record, signal => source.open(record, signal));
            })
        });
    }

    window.RPLocalR2 = Object.freeze({ useBackup });
})();
