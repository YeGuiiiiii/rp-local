function installMock() {
    localStorage.setItem('rp-local-release-shown', '99999999');
    const clock = Date.now;
    let offset = 0;
    Date.now = () => clock() + offset;
    const files = new Map(), counters = new Map();
    let picked = new Map(), output, input;
    const mock = window.rollingMock = {
        files, counters, holdAppend: false, holdIndexAppend: false, rejectIndex: false, denyAccess: false,
        advance(ms) { offset += ms; document.dispatchEvent(new Event('visibilitychange')); },
        copy(omit) {
            picked = new Map(files);
            const snapshot = this.snapshot();
            if (omit === 'index') snapshot.indexes.forEach(name => picked.delete(name));
            if (omit === 'part') snapshot.indexes.forEach(name => picked.delete(JSON.parse(files.get(name)).records[0][2]));
        },
        load(entries) { picked = new Map(entries); },
        release() { this.resumeAppend?.(); this.resumeAppend = null; },
        snapshot() {
            const indexes = [...files.keys()].filter(name => name.startsWith('rp-s')).sort();
            const name = indexes.at(-1);
            return { name, indexes, records: name ? JSON.parse(files.get(name)).records : [], names: [...files.keys()] };
        }
    };
    const original = window.addEventListener;
    window.addEventListener = function (event, listener, ...options) {
        if (event !== 'message' || listener.name !== 'install' || !listener.toString().includes('portName')) {
            return original.call(this, event, listener, ...options);
        }
        const { port1, port2 } = new MessageChannel();
        const encode = new TextEncoder();
        port2.onmessage = async event => {
            const request = JSON.parse(event.data);
            const { op, id, name } = request;
            counters.set(op, (counters.get(op) || 0) + 1);
            let value = true;
            try {
                if (op === 'authorize' && mock.denyAccess) throw new Error('模拟存储权限未授权');
                if (op === 'list') value = [...(request.picked ? picked : files)].map(([key, text]) => [key, encode.encode(text).length]);
                if (op === 'writeStart') output = { name, text: '' };
                if (op === 'append') {
                    if (mock.holdAppend || (mock.holdIndexAppend && output.name.startsWith('rp-s'))) {
                        mock.holdAppend = false;
                        mock.holdIndexAppend = false;
                        await new Promise(resolve => { mock.resumeAppend = resolve; });
                    }
                    output.text += request.text;
                }
                if (op === 'finish') {
                    if (mock.rejectIndex && output.name.startsWith('rp-s')) throw new Error('模拟索引写入失败');
                    const bytes = encode.encode(output.text);
                    if (request.bytes !== bytes.length) throw new Error('UTF-8 bytes differ');
                    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
                    files.set(output.name, output.text);
                    output = null;
                    value = { bytes: bytes.length, sha: Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') };
                }
                if (op === 'abort') output = null;
                if (op === 'remove') files.delete(name);
                if (op === 'readStart') {
                    const text = (request.picked ? picked : files).get(name);
                    if (text === undefined) throw new Error('Missing file');
                    input = { bytes: encode.encode(text), offset: 0 };
                    if (request.sha) {
                        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input.bytes));
                        const hash = Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
                        if (hash !== request.sha) throw new Error('Digest differs');
                    }
                }
                if (op === 'readNext') {
                    if (input.offset === input.bytes.length) value = null;
                    else {
                        value = btoa(String.fromCharCode(...input.bytes.slice(input.offset, input.offset + 4096)));
                        input.offset += Math.min(4096, input.bytes.length - input.offset);
                    }
                }
                if (op === 'readClose') input = null;
                port2.postMessage(JSON.stringify({ id, ok: true, value }));
            } catch (error) { port2.postMessage(JSON.stringify({ id, ok: false, error: error.message })); }
        };
        // Give the application a fake port with the same messages as the Android-owned port.
        queueMicrotask(() => listener({ isTrusted: true, source: null, data: 'rphub-rolling-backup', ports: [port1] }));
    };
}

module.exports = installMock;
