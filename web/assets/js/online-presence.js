((root) => {
    'use strict';
    const endpoint = 'https://121.40.147.125/presence/v1/ping';

    function startPresence(window) {
        if (window !== window.top || window.location.origin !== 'https://sta1n156.github.io'
            || !['/RP-Hub/', '/RP-Hub/index.html'].includes(window.location.pathname)
            || !/^\d+\.\d+\.\d{3}$/.test(window.RP_LOCAL_VERSION || '')
            || !window.RPLocalUpdates || !window.crypto?.getRandomValues || !window.AbortController) return;
        try { if (window.AndroidBridge?.isNativeApp?.() !== true) return; } catch { return; }

        const { document } = window;
        const now = () => window.performance.now();
        const jitter = range => Math.floor(window.Math.random() * range);
        let timer, request, session, failures = 0, away = false;
        let due = now() + 5000 + jitter(8000);
        const canSend = () => !away && !document.hidden && window.navigator.onLine !== false;

        function schedule() {
            window.clearTimeout(timer);
            if (canSend() && !request) timer = window.setTimeout(ping, Math.max(0, due - now()));
        }

        async function ping() {
            if (!canSend() || request) return;
            const controller = new window.AbortController();
            request = controller;
            due = now() + 55_000 + jitter(10_000);
            const timeout = window.setTimeout(() => controller.abort(), 6000);
            let ok = false;
            try {
                // This exists only while this document lives. It is never read from user storage.
                session ||= Array.from(window.crypto.getRandomValues(new Uint8Array(16)),
                    byte => byte.toString(16).padStart(2, '0')).join('');
                const response = await window.fetch(endpoint, {
                    method: 'POST', body: session, signal: controller.signal,
                    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error'
                });
                ok = response.status === 204;
            } catch { /* A missing or offline service cannot affect the app. */ }
            finally {
                window.clearTimeout(timeout);
                request = null;
                if (ok) failures = 0;
                else if (canSend()) {
                    failures = Math.min(failures + 1, 3);
                    due = now() + 60_000 * (2 ** failures) + jitter(15_000);
                }
                schedule();
            }
        }

        function pause() {
            window.clearTimeout(timer);
            request?.abort();
        }

        function reschedule() {
            if (!canSend()) return pause();
            if (due <= now()) due = now() + 1000 + jitter(5000);
            schedule();
        }

        document.addEventListener('visibilitychange', reschedule);
        window.addEventListener('online', reschedule);
        window.addEventListener('offline', pause);
        window.addEventListener('pagehide', () => { away = true; pause(); });
        window.addEventListener('pageshow', () => { away = false; reschedule(); });
        schedule();
    }

    if (typeof module === 'object' && module.exports) module.exports = { startPresence };
    else startPresence(root);
})(typeof window === 'undefined' ? globalThis : window);
