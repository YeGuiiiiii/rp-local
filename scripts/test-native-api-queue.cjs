// 安卓原生连接同时只收 4 个请求：配图要排队，不能失败，也不能占住聊天的位置。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const listeners = {}, active = new Set();
let peak = 0, refused = 0;
const port = { postMessage(text) {
    const { type, id, operation } = JSON.parse(text);
    if (type === 'cancel') { active.delete(id); return; }
    if (type !== 'request') return;
    const answer = message => port.onmessage({ data: JSON.stringify({ id, ...message }) });
    if (active.size >= 4) { refused++; setTimeout(() => answer({ type: 'error', error: '安卓原生连接正在处理其他请求，请稍后重试' })); return; }
    active.add(id);
    peak = Math.max(peak, active.size);
    setTimeout(() => { if (active.delete(id)) { answer({ type: 'headers', status: 204 }); answer({ type: 'end' }); } }, operation ? 60 : 30);
} };
const window = { addEventListener: (name, listener) => { listeners[name] = listener; }, removeEventListener() {}, dispatchEvent() {} };
window.top = window;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/assets/js/android-api.js'), 'utf8'),
    { window, setTimeout, clearTimeout, DOMException, Event, Response, ReadableStream, Uint8Array, atob });
listeners.message({ isTrusted: true, source: null, data: 'rplocal-native-api-ready', ports: [port] });

(async () => {
    const api = window.RPHubAndroidApi, queued = [], started = [];
    const image = i => api.request('https://site.invalid/v1/images', { apiKey: 'k', body: '{}', operation: 'image-generation',
        onQueued: () => queued.push(i), onStart: () => started.push(i) });
    const images = Array.from({ length: 12 }, (_, i) => image(i));
    await new Promise(resolve => setTimeout(resolve, 5));
    const before = Date.now();
    await api.request('https://site.invalid/v1/chat/completions', { apiKey: 'k', body: '{}' });
    assert.ok(Date.now() - before < 55, 'chat does not wait for the images');
    const controller = new AbortController();
    const cancelled = api.request('https://site.invalid/v1/images', { apiKey: 'k', body: '{}', operation: 'image-generation', signal: controller.signal });
    controller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    await Promise.all(images);
    assert.equal(refused, 0);
    assert.ok(peak <= 4);
    assert.equal(queued.length, 9, 'three images run at once and the rest wait');
    assert.deepEqual(started, Array.from({ length: 12 }, (_, i) => i), 'images keep their order');
    assert.equal(active.size, 0);
    console.log('PASS native requests queue instead of failing and always leave room for chat');
})().catch(error => { console.error(error); process.exitCode = 1; });
