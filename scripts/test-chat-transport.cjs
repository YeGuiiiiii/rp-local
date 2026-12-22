// 本地 HTTP 实流，覆盖慢流、伪装的 SSE、真实取消和站点错误。仅合成数据，无外部 API。
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '..', 'web'));
const counts = new Map();
const sizes = new Map();
const event = delta => `data: ${JSON.stringify({ choices: [{ delta }] })}\r\n\r\n`;
const end = 'data: [DONE]\n\n';
const ordinary = JSON.stringify({ choices: [{ message: { content: '普通响应' } }] });
const mime = { plain: 'text/plain', jsonLabel: 'application/json', binary: 'application/octet-stream',
    json: 'application/json', unknown: 'application/private-do-not-copy', noStream: 'text/plain' };
const server = http.createServer(async (req, res) => {
    if (req.url === '/') {
        // 避免沿用首页的 HTTP/1.1 连接。
        res.setHeader('Connection', 'close');
        return res.end('<!doctype html><link rel="icon" href="data:,"><title>chat transport</title>');
    }
    if (req.method !== 'POST') { res.writeHead(404, { Connection: 'close' }); return res.end(); }
    const name = req.url.split('/')[1];
    let size = 0;
    for await (const chunk of req) size += chunk.length;
    sizes.set(name, size);
    counts.set(name, (counts.get(name) || 0) + 1);
    const timers = [];
    const later = (ms, fn) => timers.push(setTimeout(fn, ms));
    res.on('close', () => timers.forEach(clearTimeout));
    if (name === 'network' || name === 'networkControl') return res.destroy();
    if (name === 'headers' || name === 'unlimitedCancel') return;
    if (name === 'unlimitedGateway') {
        later(1000, () => {
            res.writeHead(504, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'private-do-not-copy' } }));
        });
        return;
    }
    const status = { gateway: 504, limited: 429, slowError: 504 }[name] || 200;
    res.writeHead(status, { 'Content-Type': (mime[name] || 'text/event-stream') + '; charset=utf-8',
        'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.flushHeaders();
    if (name === 'disconnect') {
        res.write(event({ content: '正文起始' }));
        later(130, () => res.destroy());
        return;
    }
    if (name === 'slowError') { res.write('private-do-not-copy'); return; }
    if (status !== 200) return res.end(JSON.stringify({ error: { message: 'private-do-not-copy' } }));
    if (name === 'json' || name === 'falseSse') return res.end(ordinary);
    if (name === 'broken') return res.end('data: {"choices":\n\n');
    if (name === 'empty') return res.end(event({ role: 'assistant' }) + 'data: {"choices":[],"usage":{"completion_tokens":0}}\n\n' + end);
    if (name === 'unlimitedSlow') {
        later(1000, () => res.write(event({ content: '继续' })));
        later(2000, () => res.end(event({ content: '输出' }) + end));
        return;
    }
    if (name === 'unlimitedTotal') {
        timers.push(setInterval(() => res.write(event({ content: '字' })), 150));
        later(31000, () => res.end(event({ content: '超过原总时限' }) + end));
        return;
    }
    if (name === 'earlyDone') { res.write(event({ content: '结束' }) + 'data: [DONE]\n'); return; }
    if (name === 'lateTimer') { later(900, () => res.end(event({ content: '迟到' }) + end)); return; }
    if (name === 'reply') {
        res.write(event({ tool_calls: [{ index: 0, id: 'reply', type: 'function', function: { name: 'output_reply', arguments: '{"content":"中' } }] }));
        return res.end(event({ tool_calls: [{ index: 0, function: { arguments: ' 文\\n排版"}' } }] }) + end);
    }
    if (name === 'multi') return res.end('data: {"choices":\ndata: [{"delta":{"content":"甲"}}]}\ndata: {"choices":[{"delta":{"content":"乙"}}]}');
    if (name === 'tool') {
        const call = { index: 0, id: 'original-call-id', type: 'function', function: { name: 'lookup', arguments: '{"n":' } };
        res.write(event({ reasoning_content: '推理' }) + event({ tool_calls: [call] }));
        return res.end(event({ tool_calls: [{ index: 0, function: { arguments: '2}' } }] })
            + 'data: {"choices":[],"usage":{"completion_tokens":13}}\n\n' + end);
    }
    if (['first', 'idle', 'cancel', 'total'].includes(name)) {
        if (name !== 'first') res.write(event({ reasoning_content: '思考中' }));
        const heartbeat = ': ping\n\n' + event({ role: 'assistant', content: ' \n' }) + 'data: {"choices":[],"usage":{}}\n\n';
        timers.push(setInterval(() => res.write(name === 'total' ? event({ content: '字' }) : heartbeat), 150));
        return;
    }
    // 跨块的字段名和 UTF-8 字符；模拟中转把正确的 SSE 标为普通文本、JSON、二进制等。
    const frame = Buffer.from(event({ content: '雪🌸' }));
    const split = frame.indexOf('🌸') + 2;
    res.write('\uFEFF  \r\n' + (name === 'binary' ? ': ping\n\nevent: message\nid: 2\n' : '') + 'da');
    later(20, () => res.write(frame.subarray(2, split)));
    later(40, () => res.write(frame.subarray(split)));
    later(400, () => res.write(event({ content: '落' })));
    later(800, () => res.write(event({ content: '下' })));
    later(1200, () => res.end(end));
});

async function run(browser, name) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        for (const script of ['built-in-content', 'core-utils', 'api-utils']) {
            await page.addScriptTag({ path: path.join(web, 'assets/js', script + '.js') });
        }
        const out = await page.evaluate(async name => {
            const test = { diagnostics: [], text: '', first: null, requests: 0 };
            const original = window.fetch;
            window.fetch = (url, init) => { test.requests++; return original(url, init); };
            const controller = new AbortController();
            const start = performance.now();
            if (name === 'cancel') setTimeout(() => controller.abort(), 220);
            if (name === 'unlimitedCancel') setTimeout(() => controller.abort(), 1100);
            const checkTotal = name === 'total' || name === 'unlimitedTotal';
            const timeout = setTimeout(() => controller.abort(), checkTotal ? 35000 : 8000);
            if (name === 'lateTimer') {
                const timer = window.setTimeout;
                window.setTimeout = (fn, ms, ...args) => timer(fn, ms + 1200, ...args);
            }
            try {
                test.result = await RPHubApiClient.requestChatCompletion({
                    url: `${location.origin}/${name}/private-do-not-copy`, model: 'private-do-not-copy',
                    apiKey: 'private-do-not-copy', messages: [{ role: 'user', content: '私密中文🌸private-do-not-copy' }],
                    stream: name !== 'noStream', signal: controller.signal,
                    ...(checkTotal ? { chatTimeouts: { first: 10, idle: 10, total: 30, unlimited: name === 'unlimitedTotal' } }
                        : { timeoutMs: 720, chatTimeouts: { unlimited: name.startsWith('unlimited') } }),
                    replyInTool: name === 'headers' || name === 'reply',
                    onDiagnostic: entry => test.diagnostics.push(entry),
                    onUsage: usage => { test.usage = usage; },
                    onDelta: delta => {
                        test.first ??= performance.now() - start;
                        test.text += delta.content;
                    }
                });
            } catch (error) {
                test.error = { name: error.name, stage: error.stage, status: error.status,
                    incomplete: error.responseBodyIncomplete, message: error.message };
            } finally { clearTimeout(timeout); }
            test.active = window.RPHubChatAbortControllers.size;
            return test;
        }, name);
        const [d] = out.diagnostics;
        assert.equal(out.requests, 1, `${name}: 软件重复调用了 fetch`);
        if (name === 'network') {
            // 直接 fetch 对照也用全新浏览器上下文，杜绝复用 favicon 等旧连接。
            const control = await browser.newPage();
            try {
                await control.goto(`http://127.0.0.1:${server.address().port}/`);
                const error = await control.evaluate(async () => {
                    try {
                        await fetch('/networkControl/private-do-not-copy', { method: 'POST',
                            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer private-do-not-copy' },
                            body: JSON.stringify({ model: 'private-do-not-copy', messages: [{ role: 'user', content: '私密中文🌸private-do-not-copy' }],
                                stream: true, stream_options: { include_usage: true } }) });
                    } catch (err) { return err.name; }
                });
                assert.equal(error, 'TypeError');
                assert.equal(sizes.get(name), sizes.get('networkControl'));
                assert.equal(counts.get(name), 1);
                assert.equal(counts.get('networkControl'), 1);
            } finally { await control.close(); }
            console.log(`POST before header disconnect: app=${counts.get(name)}, fetch control=${counts.get('networkControl')}`);
        } else assert.equal(counts.get(name), 1, `${name}: 站点收到了多次 POST`);
        assert.deepEqual(errors, []);
        assert.equal(out.active, 0);
        assert.equal(out.diagnostics.length, 1);
        assert.doesNotMatch(JSON.stringify(d), /private-do-not-copy|私密中文|127\.0\.0\.1|思考中|雪🌸/);
        assert.equal(d.requestBytes, sizes.get(name));
        if (name.startsWith('unlimited')) assert.deepEqual(d.limitsSec, { first: null, idle: null, total: null });
        const expected = { headers: 'timeout-first', first: 'timeout-first', lateTimer: 'timeout-first', idle: 'timeout-idle', total: 'timeout-total',
            gateway: 'gateway-timeout', limited: 'rate-limited', slowError: 'gateway-timeout', unlimitedGateway: 'gateway-timeout',
            cancel: 'cancelled', unlimitedCancel: 'cancelled', network: 'network-error', disconnect: 'network-error',
            broken: 'response-error', empty: 'response-error' }[name] || 'success';
        assert.equal(d.outcome, expected, `${name}: ${JSON.stringify(out)}`);
        if (expected.startsWith('timeout-')) {
            assert.equal(out.error.name, 'TimeoutError');
            assert.equal(out.error.stage, expected.slice(8));
            assert.equal(d.firstOutputMs === null, expected === 'timeout-first');
            assert.equal(d.headersMs === null, name === 'headers');
            if (name === 'total') assert.ok(d.durationMs >= 29990 && d.lastOutputMs > 28000);
        } else if (expected === 'cancelled') assert.equal(out.error.name, 'AbortError');
        else if (name === 'reply') assert.equal(out.text, '中 文\n排版');
        else if (name === 'empty') assert.equal(out.usage.completion_tokens, 0);
        else if (name === 'disconnect') assert.equal(out.text, '正文起始');
        else if (name === 'limited') assert.equal(out.error.status, 429);
        else if (expected === 'gateway-timeout') {
            assert.equal(out.error.status, 504);
            assert.equal(out.error.incomplete, name === 'slowError');
        } else if (name === 'tool') {
            assert.equal(out.result.reasoning, '推理');
            assert.equal(out.result.assistantMessage.tool_calls[0].id, 'original-call-id');
            assert.equal(out.result.toolCalls[0].function.arguments, '{"n":2}');
            assert.equal(out.usage.completion_tokens, 13);
        } else if (name === 'json' || name === 'falseSse') {
            assert.equal(out.result.content, '普通响应');
            assert.equal(out.result.isStream, false);
            assert.equal(out.first, null);
        } else if (name === 'multi') assert.equal(out.text, '甲乙');
        else if (name === 'earlyDone') assert.equal(out.text, '结束');
        else if (name === 'unlimitedSlow') {
            assert.equal(out.text, '继续输出');
            assert.ok(d.firstOutputMs > 720 && d.lastOutputMs - d.firstOutputMs > 720);
        } else if (name === 'unlimitedTotal') {
            assert.match(out.text, /^字+超过原总时限$/);
            assert.ok(d.durationMs >= 30900);
        }
        else if (expected === 'success') {
            assert.equal(out.result.content, '雪🌸落下');
            assert.equal(d.format, 'sse');
            if (name === 'noStream') assert.equal(out.first, null);
            else {
                assert.equal(out.text, out.result.content);
                assert.ok(out.first < 720 && d.durationMs >= 1150);
            }
        }
        console.log(`PASS ${name}: ${d.outcome} ${d.durationMs}ms`);
    } finally { await page.close(); }
}

(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    let browser;
    try {
        browser = await chromium.launch({ channel: process.env.RPHUB_BROWSER_CHANNEL || 'msedge', headless: true });
        const groups = [['total'], ['unlimitedTotal'], ['unlimitedSlow', 'unlimitedCancel', 'unlimitedGateway'],
            ['plain', 'jsonLabel', 'binary', 'unknown', 'noStream'],
            ['headers', 'first', 'idle', 'cancel', 'gateway', 'limited', 'slowError'], ['network', 'disconnect'],
            ['json', 'falseSse', 'broken', 'earlyDone', 'multi', 'tool', 'reply', 'empty', 'lateTimer']];
        const results = await Promise.allSettled(groups.map(async group => {
            for (const name of group) await run(browser, name);
        }));
        const failures = results.filter(r => r.status === 'rejected').map(r => r.reason);
        if (failures.length) throw new AggregateError(failures);
    } finally {
        server.close();
        server.closeAllConnections();
        await browser?.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
