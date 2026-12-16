// The app and the migration screen share one offline origin and one WebView. Only one is mounted.
(function () {
    'use strict';
    if (window !== top || location.origin !== 'https://storage-lab.invalid') return;
    // This WebView has no browser download manager. Do not let an unavailable
    // file port fall back to an unhandled <a download> and report false success.
    const app = location.pathname === '/RP-Hub/index.html';
    if (app) window.showSaveFilePicker = async () => {
        throw Error('实验备份需要 Android 10 或以上并连接下载目录，请重开实验应用后重试');
    };
    // Only the offline Android host sends this second port. Use the web exporter's
    // async file-writer contract, keeping the existing v8 serializer unchanged.
    function filePort(event) {
        if (event.data !== 'rp-lab-files' || event.ports.length !== 1 || (event.source && event.source !== window)) return;
        window.removeEventListener('message', filePort);
        const port = event.ports[0];
        let pending, failed = false, busy = false;
        const request = data => new Promise((resolve, reject) => {
            if (failed || pending) throw Error('实验文件通道不可用，请重开核对');
            const timer = setTimeout(() => {
                failed = true;
                pending = null;
                port.close();
                reject(Error('写入未收到回执，请核对下载目录'));
            }, 30000);
            pending = { resolve, reject, timer };
            port.postMessage(typeof data === 'string' ? data : JSON.stringify(data));
        });
        port.onmessage = ({ data }) => {
            const job = pending;
            if (!job) return;
            pending = null;
            clearTimeout(job.timer);
            try {
                const result = JSON.parse(data);
                if (result.error === 'LabOutputLimit') throw Error('实验写入上限：模拟 ENOSPC');
                if (result.error === 'NoSpace') throw Error('ENOSPC：下载目录可用空间不足');
                if (result.error) throw Error('实验备份写入或回读失败，请检查下载目录');
                job.resolve(result);
            } catch (err) { job.reject(err); }
        };
        const status = () => request({ op: 'status' });
        const picker = async (maxBytes = 0) => ({
            async createWritable() {
                if (busy) throw Error('已有实验备份正在写入');
                busy = true;
                try { await request({ op: 'create', maxBytes }); }
                catch (err) { busy = false; throw err; }
                let closed = false;
                const end = async op => {
                    if (closed) return;
                    closed = true;
                    try { await request({ op }); }
                    finally { busy = false; }
                };
                return {
                    async write(text) {
                        if (closed || typeof text !== 'string') throw Error('实验备份写入参数无效');
                        for (let start = 0; start < text.length;) {
                            let stop = Math.min(start + 131072, text.length);
                            if (stop < text.length && /[\uD800-\uDBFF]/.test(text[stop - 1])) stop--;
                            await request('=' + text.slice(start, stop));
                            start = stop;
                        }
                    },
                    close: () => end('finish'),
                    abort: () => end('abort')
                };
            }
        });
        status().then(async info => {
            if (info.supported && app) window.showSaveFilePicker = () => picker();
            if (!app) {
                const line = document.getElementById('space');
                if (line) {
                    const web = await navigator.storage?.estimate?.().catch(() => null);
                    const mib = n => Math.floor(n / 1048576).toLocaleString() + ' MiB';
                    line.textContent = '设备可用 ' + mib(info.available) + (web?.quota ? ' · 网页库配额余量约 ' + mib(web.quota - web.usage) : '')
                        + (info.supported ? '。在角色库中创建备份，文件保存到「下载 / RP-Storage-Lab」。' : '。写入下载目录需 Android 10 或以上。');
                    line.hidden = false;
                }
            }
            window.RPLabFiles = Object.freeze({ status, picker });
        }).catch(err => console.error('无法连接实验下载目录', err));
    }
    window.addEventListener('message', filePort);
    const ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('未连接到实验库，请重新打开实验应用')), 30000);
        function receive(event) {
            if (event.data !== 'rp-lab-v1' || event.ports.length !== 1 || (event.source && event.source !== window)) return;
            clearTimeout(timer);
            window.removeEventListener('message', receive);
            const port = event.ports[0];
            let current, failed = false;
            port.onmessage = ({ data }) => {
                const pending = current;
                if (!pending) return;
                current = null;
                clearTimeout(pending.timer);
                try {
                    if (data.startsWith('!')) return pending.resolve(data);
                    if (data.startsWith(':')) return pending.resolve(data.slice(1));
                    if (data.startsWith('+')) {
                        const split = data.indexOf('\n');
                        const meta = JSON.parse(data.slice(1, split));
                        return pending.resolve({ ...meta, first: data.slice(split + 1) });
                    }
                    const reply = JSON.parse(data);
                    if (reply.error) {
                        const text = reply.error === 'QuotaExceededError' ? '实验库剩余空间不足'
                            : reply.error === 'StorageConflictError' ? '读取期间副本已变化，请重试' : '实验库读写或完整性检查失败';
                        throw Object.assign(Error(text), { name: reply.error });
                    }
                    if (!Object.hasOwn(reply, 'value')) throw Error('实验库响应不完整');
                    pending.resolve(reply.value);
                } catch (err) { pending.reject(err); }
            };
            resolve(command => new Promise((ok, fail) => {
                if (failed || current) throw Error('实验库连接已失效，请重新打开');
                const timeout = setTimeout(() => {
                    failed = true;
                    current = null;
                    port.close();
                    fail(Error('未收到实验库回执，请重开核对保存状态'));
                }, 30000);
                current = { resolve: ok, reject: fail, timer: timeout };
                if (command.op === 'writeWindow') {
                    const { data, ...header } = command;
                    port.postMessage('~' + JSON.stringify(header) + '\n' + data);
                } else port.postMessage(command.op === 'append' ? ':' + command.data : JSON.stringify(command));
            }));
        }
        window.addEventListener('message', receive);
    });
    const call = async command => (await ready)(command);
    const batch = (write, fn) => RPLabStore.batch(call, write, fn);
    const source = () => call({ op: 'source' });
    const select = name => call({ op: 'select', source: name });
    const staging = () => call({ op: 'staging' });

    function browser(name, create = false) {
        if (name !== 'RPHubDB' && !/^RPHubReturn_[a-f0-9]{32}$/.test(name)) throw Error('副本名称无效');
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(name, 2);
            request.onupgradeneeded = event => {
                if (!create || event.oldVersion !== 0) { request.transaction.abort(); return; }
                request.result.createObjectStore('store');
            };
            request.onerror = () => reject(Error('网页副本缺失或无法打开，已停止切换'));
            request.onsuccess = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains('store')) {
                    db.close(); reject(Error('网页副本没有主表')); return;
                }
                db.onversionchange = () => db.close();
                resolve(db);
            };
        });
    }
    const current = () => batch(false, source);
    const openMain = async () => {
        const name = await current();
        if (name === 'sqlite') return RPLabStore.create(call);
        return browser(name); // Missing browser copies never get silently re-created.
    };
    window.RPLab = Object.freeze(location.pathname === '/RP-Hub/lab.html'
        ? { current, openMain, browser, batch, source, select, staging } : { current, openMain });
})();
