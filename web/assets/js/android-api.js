// The native channel is transferred to the local app page by Android.
(() => {
    if (window !== window.top) return;

    const pending = new Map();
    const readyEvent = 'rplocal-native-api-ready';
    let port;
    let nextId = 0;

    const supported = () => {
        if (port) return true;
        try {
            const info = JSON.parse(window.RPLocalFiles?.runtimeInfo?.() || '{}').value;
            return Number.parseInt(info?.android, 10) >= 6;
        } catch (_) { return false; }
    };

    // 安卓侧同时最多处理 4 个请求，多出来的会被直接拒绝，所以先在这里排队。
    // 聊天固定留一个位置：配图再多也不影响发消息；其余请求最多占 3 个，前面的结束后自动补上。
    const MAX_ACTIVE = 4, MAX_BACKGROUND = 3;
    const waiting = [];
    let active = 0, background = 0;
    const admit = () => {
        for (let i = 0; i < waiting.length && active < MAX_ACTIVE;) {
            if (waiting[i].background && background >= MAX_BACKGROUND) { i++; continue; }
            waiting.splice(i, 1)[0].start();
        }
    };
    const takeSlot = (isBackground, signal, onQueued) => new Promise((resolve, reject) => {
        const cancel = () => {
            const at = waiting.indexOf(item);
            if (at >= 0) waiting.splice(at, 1);
            reject(abortReason(signal));
        };
        const item = { background: isBackground, start() {
            signal?.removeEventListener('abort', cancel);
            active++;
            if (isBackground) background++;
            let released = false;
            resolve(() => {
                if (released) return;
                released = true;
                active--;
                if (isBackground) background--;
                admit();
            });
        } };
        signal?.addEventListener('abort', cancel, { once: true });
        if (isBackground) waiting.push(item);
        else waiting.unshift(item);
        admit();
        if (waiting.includes(item)) onQueued?.();
    });

    const abortReason = signal => signal?.reason || new DOMException('请求已取消', 'AbortError');
    const getPort = signal => {
        if (signal?.aborted) return Promise.reject(abortReason(signal));
        if (port) return Promise.resolve(port);
        return new Promise((resolve, reject) => {
            const finish = error => {
                clearTimeout(timer);
                window.removeEventListener(readyEvent, onReady);
                signal?.removeEventListener('abort', onAbort);
                if (error) reject(error);
                else resolve(port);
            };
            const onReady = () => finish();
            const onAbort = () => finish(abortReason(signal));
            const timer = setTimeout(() => finish(new TypeError('安卓原生连接尚未就绪，请重开应用后重试')), 5000);
            window.addEventListener(readyEvent, onReady, { once: true });
            signal?.addEventListener('abort', onAbort, { once: true });
        });
    };

    function receive(event) {
        let message;
        try { message = JSON.parse(event.data); }
        catch (_) { return; }
        const request = pending.get(message.id);
        if (!request) return;
        try { request.receive(message); }
        catch (error) { request.fail(error); }
    }

    function install(event) {
        if (!event.isTrusted || event.source !== null || event.data !== readyEvent || event.ports.length !== 1) return;
        port = event.ports[0];
        port.onmessage = receive;
        window.removeEventListener('message', install);
        window.dispatchEvent(new Event(readyEvent));
    }
    window.addEventListener('message', install);

    const request = async (url, { apiKey, body, signal, operation, noTimeout, onQueued, onStart }) => {
        const channel = await getPort(signal);
        if (signal?.aborted) throw abortReason(signal);
        const release = await takeSlot(body === undefined || !!operation, signal, onQueued);
        if (signal?.aborted) { release(); throw abortReason(signal); }
        onStart?.();
        const id = String(++nextId);
        const send = (type, payload) => channel.postMessage(JSON.stringify({ type, id, ...payload }));
        return new Promise((resolve, reject) => {
            let controller;
            let finishPull;
            const cleanup = () => {
                release();
                pending.delete(id);
                signal?.removeEventListener('abort', onAbort);
                finishPull?.();
                finishPull = null;
            };
            const cancel = () => {
                try { send('cancel'); } catch (_) { }
                cleanup();
            };
            const fail = error => {
                cancel();
                controller?.error(error);
                reject(error);
            };
            const onAbort = () => fail(abortReason(signal));

            pending.set(id, {
                fail,
                receive(message) {
                    switch (message.type) {
                        case 'headers': {
                            const stream = [204, 205, 304].includes(message.status) ? null : new ReadableStream({
                                start: value => { controller = value; },
                                pull: () => new Promise((done, error) => {
                                    finishPull = done;
                                    try { send('pull'); }
                                    catch (failure) { error(failure); fail(failure); }
                                }),
                                cancel
                            });
                            const headers = message.contentType ? { 'Content-Type': message.contentType } : {};
                            resolve(new Response(stream, { status: message.status, headers }));
                            break;
                        }
                        case 'chunk':
                            controller.enqueue(Uint8Array.from(atob(message.data), value => value.charCodeAt(0)));
                            finishPull?.();
                            finishPull = null;
                            break;
                        case 'end':
                            controller?.close();
                            cleanup();
                            break;
                        case 'error':
                            // 浏览器断网也是 TypeError；原因另放一处，让提示能说清是哪一种。
                            fail(Object.assign(new TypeError(message.error), { nativeReason: String(message.error || '') }));
                            break;
                    }
                }
            });
            signal?.addEventListener('abort', onAbort, { once: true });
            try { send('request', { url, apiKey, body, operation, noTimeout }); }
            catch (error) { fail(error); }
        });
    };

    window.RPHubAndroidApi = Object.freeze({ supported, request });
})();
