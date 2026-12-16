// The app and the migration screen share one offline origin and one WebView. Only one is mounted.
(function () {
    'use strict';
    if (window !== top || location.origin !== 'https://storage-lab.invalid') return;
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
