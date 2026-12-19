(function (root) {
    'use strict';
    const endpoint = 'https://121.40.147.125/updates/stable/latest.json';
    function createUpdater(options) {
        const storage = options.storage;
        const state = (options.reactive || (value => value))({
            automatic: storage.getItem('rp-update-notifications') !== 'false', phase: 'idle',
            latest: null, progress: 0, error: '', currentVersion: options.currentVersion,
            showNotice: false, mascot: 'yueyue'
        });
        let pending, timer;
        const bridge = () => options.bridge?.();
        const stop = () => { clearInterval(timer); timer = null; };
        const refresh = () => {
            try {
                const result = JSON.parse(bridge().state());
                if (result.phase !== 'idle') Object.assign(state, result);
                if (['ready', 'error'].includes(result.phase)) stop();
            } catch (error) { state.phase = 'error'; state.error = '无法读取下载状态，请重新检查更新。'; stop(); }
        };
        const download = (automatic = false) => {
            if (!state.latest || !bridge()) return;
            if (['downloading', 'verifying'].includes(state.phase)) return;
            try {
                bridge().download(JSON.stringify({ ...state.latest, automatic }));
                state.phase = 'downloading';
                state.error = '';
                stop();
                timer = setInterval(refresh, 1000);
                timer.unref?.();
            } catch (error) { state.phase = 'error'; state.error = error.message; }
        };
        const check = (automatic = false) => {
            if (pending) return pending;
            if (['downloading', 'verifying'].includes(state.phase)) {
                if (!automatic) state.showNotice = true;
                return Promise.resolve();
            }
            const readyCode = ['ready', 'permission'].includes(state.phase) ? state.latest?.versionCode : null;
            state.phase = 'checking';
            state.error = '';
            pending = (async () => {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 15000);
                try {
                    const response = await options.fetch(endpoint, { cache: 'no-store', signal: controller.signal });
                    if (!response.ok) throw new Error('更新服务暂时不可用，请稍后重试。');
                    const info = await response.json();
                    if (info.schema !== 1 || info.channel !== 'stable' || info.packageName !== 'com.rphub.local2'
                        || !Number.isSafeInteger(info.versionCode) || info.versionCode <= 0
                        || !/^\d+\.\d+(?:\.\d+)?$/.test(info.versionName)
                        || !Number.isSafeInteger(info.size) || info.size <= 0
                        || !/^[a-f0-9]{64}$/.test(info.sha256) || !/^https:\/\//.test(info.url))
                        throw new Error('更新信息不完整，暂时不能下载，请稍后重试。');
                    state.latest = info.versionCode > options.currentCode ? info : null;
                    state.phase = state.latest ? (readyCode === info.versionCode ? 'ready' : 'available') : 'current';
                    storage.setItem('rp-update-checked', String(Date.now()));
                    let dismissed = {};
                    try { dismissed = JSON.parse(storage.getItem('rp-update-dismissed') || '{}') || {}; } catch {}
                    const quiet = dismissed.code === info.versionCode && Date.now() - dismissed.at < 24 * 3600000;
                    if (state.latest && (!automatic || !quiet)) {
                        if (!state.showNotice) state.mascot = Math.random() < .5 ? 'yueyue' : 'honghualing';
                        state.showNotice = true;
                    } else if (!state.latest) {
                        state.showNotice = false;
                    }
                } catch (error) {
                    state.phase = 'error';
                    state.error = error.name === 'AbortError' ? '检查更新超时，请稍后重试。'
                        : /fetch|network|offline/i.test(error.message) ? '无法连接更新服务，请检查网络后重试。' : error.message;
                } finally { clearTimeout(timeout); pending = null; }
            })();
            return pending;
        };
        return {
            state, check, download, stop,
            setAutomatic(value) { storage.setItem('rp-update-notifications', String(value)); state.automatic = value; },
            dismiss() {
                state.showNotice = false;
                if (state.latest) storage.setItem('rp-update-dismissed',
                    JSON.stringify({ code: state.latest.versionCode, at: Date.now() }));
            },
            async start() {
                if (!bridge()) return;
                refresh();
                if (['downloading', 'verifying'].includes(state.phase)) {
                    timer = setInterval(refresh, 1000); return;
                }
                if (state.automatic && Date.now() - Number(storage.getItem('rp-update-checked') || 0) >= 6 * 3600000)
                    await check(true);
            },
            install() {
                try { bridge()?.install(); refresh(); }
                catch (error) { state.error = error.message; }
            },
            get native() { return !!bridge(); }
        };
    }
    function createWebUpdater() {
        const state = root.Vue.reactive({ supported: false, phase: 'idle', progress: 0,
            revision: 0, next: 0, notes: '', error: '', notice: '', preparing: false });
        let port, poll;
        const busy = () => ['checking', 'downloading', 'applying'].includes(state.phase);
        const stop = () => { clearInterval(poll); poll = null; };
        const send = command => port?.postMessage(command);
        const refetch = () => {
            if (!poll) poll = setInterval(() => send('state'), 450);
        };
        const run = command => {
            if (!port || busy() || state.preparing) return;
            state.error = '';
            send(command);
            refetch();
        };
        if (root === root.top) root.addEventListener('message', event => {
            if (!event.isTrusted || event.source !== null || event.data !== 'rplocal-web-update-ready' || event.ports.length !== 1) return;
            port?.close();
            port = event.ports[0];
            port.onmessage = event => {
                let result;
                try { result = JSON.parse(event.data); } catch (_) { return; }
                if (!result.phase) return;
                Object.assign(state, result);
                if (busy()) refetch();
                else stop();
            };
            state.supported = true;
            send('state');
        });
        root.addEventListener('pagehide', () => { stop(); port?.close(); port = null; });
        return { state, check: () => run('check'), download: () => run('download'), refresh: () => send('state'),
            async apply(builtin = false) {
                if (!port || busy() || state.preparing || (!builtin && state.phase !== 'ready')) return;
                state.preparing = true;
                state.error = '';
                try {
                    if (!root.__rpPrepareWebReload) throw new Error('页面尚在加载，暂时无法切换。');
                    await root.__rpPrepareWebReload();
                    send(builtin ? 'builtin' : 'apply');
                    refetch();
                } catch (fault) { state.error = fault?.message || '数据未保存，已暂停网页更新。'; }
                finally { state.preparing = false; }
            }
        };
    }
    if (typeof module === 'object' && module.exports) module.exports = { createUpdater };
    else {
        root.RPWebUpdates = createWebUpdater();
        root.RPUpdates = createUpdater({
            reactive: root.Vue.reactive, storage: root.localStorage, fetch: root.fetch.bind(root),
            currentCode: root.RP_LOCAL_RELEASE, currentVersion: root.RP_LOCAL_VERSION,
            bridge: () => root.RPLocalUpdates
        });
    }
})(typeof window === 'undefined' ? globalThis : window);
