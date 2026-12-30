(() => {
    'use strict';
    if (window.parent === window || location.origin !== 'https://moyun.rp-local.invalid') return;
    const host = 'https://sta1n156.github.io';
    const protocol = 'rp-local-moyun-v1';
    const waiting = new Map();
    let requestId = 0, handlers, cutoutTop = 0;
    const send = data => window.parent.postMessage({ protocol, ...data }, host);
    const call = (op, value) => new Promise((resolve, reject) => {
        const id = ++requestId;
        // Choosing a system save destination is a user action with no time limit.
        const timer = op === 'download' ? undefined : window.setTimeout(() => { waiting.delete(id); reject(new Error('RP-local 未响应')); }, 20000);
        waiting.set(id, response => {
            window.clearTimeout(timer);
            if (response.error) { const error = new Error(response.error); error.name = response.name || 'Error'; reject(error); }
            else resolve(response.value);
        });
        send({ kind: 'writer-call', id, op, value });
    });
    window.addEventListener('message', async event => {
        const data = event.data;
        if (event.source !== window.parent || event.origin !== host || data?.protocol !== protocol) return;
        if (data.kind === 'cutout-top') {
            if (!Number.isFinite(data.value) || data.value < 0 || data.value === cutoutTop) return;
            cutoutTop = data.value;
            document.documentElement.style.setProperty('--rp-moyun-cutout-top', cutoutTop + 'px');
            // The writer also measures its header and spacer in the viewport resize handler.
            window.dispatchEvent(new Event('resize'));
            return;
        }
        if (data.kind === 'writer-result') { const done = waiting.get(data.id); waiting.delete(data.id); done?.(data); return; }
        if (data.kind !== 'host-call' || !handlers || !Object.hasOwn(handlers, data.op)) return;
        try { send({ kind: 'host-result', id: data.id, value: await handlers[data.op](data.value) }); }
        catch (error) { send({ kind: 'host-result', id: data.id, error: error?.message || '墨韵操作失败' }); }
    });
    const save = (blob, name) => call('download', { name, blob });
    Object.defineProperty(window, 'RPLocalMoyunLink', { value: Object.freeze({ call, save, ready(value) {
        handlers = Object.freeze(value);
        send({ kind: 'ready' });
    } }) });
    async function download(anchor) {
        try {
            const response = await fetch(anchor.href);
            if (!response.ok) throw new Error('无法读取导出内容');
            await save(await response.blob(), anchor.download);
        } catch (error) { window.alert(error?.message || '文件导出失败'); }
    }
    const isDownload = anchor => !!anchor?.download && /^(?:blob|data):/i.test(anchor.href);
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (isDownload(this)) { void download(this); return; }
        return nativeClick.call(this);
    };
    document.addEventListener('click', event => {
        const anchor = event.target?.closest?.('a[href]');
        if (isDownload(anchor)) { event.preventDefault(); void download(anchor); return; }
        if (!anchor || !event.isTrusted || event.defaultPrevented) return;
        const href = new URL(anchor.href, location.href);
        if (!['https:', 'http:'].includes(href.protocol) || href.origin === location.origin) return;
        event.preventDefault();
        void call('open-link', href.href).catch(error => window.alert(error.message || '无法打开链接'));
    }, true);
})();
