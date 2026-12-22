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

    const request = async (url, { apiKey, body, signal, operation, noTimeout }) => {
        const channel = await getPort(signal);
        if (signal?.aborted) throw abortReason(signal);
        const id = String(++nextId);
        const send = (type, payload) => channel.postMessage(JSON.stringify({ type, id, ...payload }));
        return new Promise((resolve, reject) => {
            let controller;
            let finishPull;
            const cleanup = () => {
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
                            fail(new TypeError(message.error));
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
