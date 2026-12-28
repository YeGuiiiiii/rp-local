const assert = require('node:assert/strict');
const { startPresence } = require('../web/assets/js/online-presence.js');

function fixture({ version = '2.9.276', native = true, hidden = false, nested = false, secure = true } = {}) {
    let clock = 0, seq = 0, status = 204;
    const timers = new Map(), calls = [];
    const document = new EventTarget();
    document.hidden = hidden;
    const root = Object.assign(new EventTarget(), {
        location: { origin: secure ? 'https://sta1n156.github.io' : 'https://other.invalid', pathname: '/RP-Hub/' },
        RP_LOCAL_VERSION: version, RPLocalUpdates: native ? {} : undefined,
        AndroidBridge: { isNativeApp: () => native }, document,
        AbortController, crypto: { getRandomValues: bytes => bytes.fill(42) }, Math: { random: () => 0.5 },
        performance: { now: () => clock }, navigator: { onLine: true },
        setTimeout(run, delay) { const id = ++seq; timers.set(id, { at: clock + delay, run }); return id; },
        clearTimeout(id) { timers.delete(id); },
        fetch(url, options) { calls.push({ url, options, at: clock }); return Promise.resolve({ status }); }
    });
    root.top = nested ? {} : root;
    for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
        Object.defineProperty(root, key, { get() { throw new Error('Presence read storage: ' + key); } });
    }
    return {
        root, calls, timers,
        respond(value) { status = value; },
        event(type) { root.dispatchEvent(new Event(type)); },
        show(value) { document.hidden = !value; document.dispatchEvent(new Event('visibilitychange')); },
        async tick(elapsed) {
            const to = clock + elapsed;
            for (;;) {
                const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
                if (!next || next[1].at > to) break;
                timers.delete(next[0]); clock = next[1].at; next[1].run();
                await new Promise(resolve => setImmediate(resolve));
            }
            clock = to;
        }
    };
}

(async () => {
    for (const variations of [{ version:'2.9.276-S' }, { native:false }, { nested:true }, { secure:false }]) {
        const no = fixture(variations);
        startPresence(no.root);
        assert.equal(no.timers.size, 0);
        await no.tick(100_000);
        assert.equal(no.calls.length, 0);
    }
    const use = fixture();
    startPresence(use.root);
    assert.equal(use.calls.length, 0);
    await use.tick(9000);
    const [first] = use.calls;
    assert.equal(first.url, 'https://121.40.147.125/presence/v1/ping');
    assert.equal(first.options.method, 'POST');
    assert.match(first.options.body, /^[a-f0-9]{32}$/);
    assert.equal(first.options.credentials, 'omit');
    assert.equal(first.options.referrerPolicy, 'no-referrer');
    assert.equal(first.options.redirect, 'error');
    assert.equal(first.options.headers, undefined);
    await use.tick(60_000);
    assert.equal(use.calls.length, 2);
    assert.equal(use.calls[1].options.body, first.options.body);
    use.show(false);
    await use.tick(600_000);
    assert.equal(use.calls.length, 2);
    use.show(true);
    await use.tick(5000);
    assert.equal(use.calls.length, 3);
    use.event('pagehide');
    await use.tick(600_000);
    assert.equal(use.calls.length, 3);
    use.event('pageshow');
    await use.tick(5000);
    assert.equal(use.calls.length, 4);
    use.respond(404);
    await use.tick(60_000);
    assert.equal(use.calls.length, 5);
    await use.tick(60_000);
    assert.equal(use.calls.length, 5, 'offline service reduces probe frequency');
    use.root.navigator.onLine = false;
    use.event('offline');
    await use.tick(600_000);
    assert.equal(use.calls.length, 5);
    const hidden = fixture({hidden:true});
    startPresence(hidden.root);
    await hidden.tick(60_000);
    assert.equal(hidden.calls.length, 0);
    hidden.show(true);
    await hidden.tick(5000);
    assert.equal(hidden.calls.length, 1);
    console.log('PASS foreground-only Android formal presence, 32-byte anonymous body, background/offline stop, stable session and retry backoff');
})().catch(error => { console.error(error); process.exitCode = 1; });
