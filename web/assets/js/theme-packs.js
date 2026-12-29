(function () {
    'use strict';
    const key = 'rphub-ui-pack';
    const layoutKey = 'rpl-preferred-layout';
    const layouts = window.RPLayoutCatalog;
    const validLayout = value => layouts.some(layout => layout.id === value);
    let preferredLayout = 'classic';
    const inkKey = 'rphub-dieqi-ink';
    const root = document.documentElement;
    const catalog = window.RPThemeCatalog;
    const inks = catalog.find(pack => pack.id === 'dieqi').inks;
    const normalizeInk = value => inks.some(option => option.id === value) ? value : inks[0].id;
    let ink = inks[0].id;
    let selected;
    const legacyMode = id => id === 'journal' ? 'day' : id === 'vampire' ? 'night' : '';
    const skinId = id => legacyMode(id) ? 'chenyue' : id;
    try {
        selected = localStorage.getItem(key) || 'classic';
        const savedLayout = localStorage.getItem(layoutKey);
        if (validLayout(savedLayout)) preferredLayout = savedLayout;
        const previousMode = legacyMode(selected);
        if (previousMode) {
            localStorage.setItem('rphub-theme-scheme', previousMode);
            window.RPHubTheme.set(previousMode === 'night' ? 'dark' : 'light');
        }
        selected = skinId(selected);
        localStorage.setItem('rphub-layout118', '1');
        localStorage.setItem(key, selected || 'classic');
        ink = normalizeInk(localStorage.getItem(inkKey));
    } catch (_) { selected = 'classic'; }
    const mode = () => root.dataset.appTheme === 'dark' ? 'night' : 'day';
    const getPack = () => catalog.find(pack => pack.id === selected) || catalog[0];
    const variant = (pack = getPack()) => pack.variants[mode()] || pack.variants.day;
    const asset = name => getPack().mascots
        ? variant()[name] || variant().overrides?.[name] || (variant().assets ? variant().assets + name + '.webp' : '')
        : '';
    const syncStandalone = () => document.querySelectorAll('[data-ui-mascot]').forEach(image => {
        const source = asset(image.dataset.uiMascot);
        image.hidden = !source;
        if (source) image.src = source;
        else image.removeAttribute('src');
    });
    function syncInk() {
        if (root.dataset.uiPack === 'dieqi') root.dataset.dieqiInk = ink;
        else delete root.dataset.dieqiInk;
    }
    function apply() {
        const current = getPack();
        const appearance = variant(current);
        selected = current.id;
        if (appearance.css && !document.getElementById('ui-skin-' + appearance.skin)) {
            const link = document.createElement('link');
            link.id = 'ui-skin-' + appearance.skin;
            link.rel = 'stylesheet';
            link.href = appearance.css + '?v=' + window.RP_LOCAL_VERSION;
            document.head.appendChild(link);
        }
        root.dataset.uiPack = current.id;
        root.dataset.uiSkin = appearance.skin;
        root.dataset.uiLayout = current.fixedLayout || preferredLayout;
        root.dataset.uiStudio = String(!!current.studio);
        root.dataset.uiMascots = current.mascots ? 'true' : 'false';
        syncInk();
        document.body?.classList.toggle('chenyue-theme', !!current.mascots);
        syncStandalone();
        window.dispatchEvent(new Event('rp-ui-theme-change'));
    }
    function setMode(value) {
        if (!['day', 'night'].includes(value)) return;
        if (window.RPHubThemeKit) window.RPHubThemeKit.setScheme(value);
        else {
            try { localStorage.setItem('rphub-theme-scheme', value); } catch (_) {}
            window.RPHubTheme.set(value === 'night' ? 'dark' : 'light');
        }
    }
    window.RPThemePacks = Object.freeze({
        catalog, asset, variant, setMode, get mascots() { return !!getPack().mascots; },
        get mode() { return mode(); }, get current() { return getPack().id; },
        layouts,
        get layout() { return getPack().fixedLayout || preferredLayout; },
        get layoutLocked() { return !!getPack().fixedLayout; },
        get preferredLayout() { return preferredLayout; },
        setLayout(id) {
            if (getPack().fixedLayout || !validLayout(id) || preferredLayout === id) return;
            preferredLayout = id;
            try { localStorage.setItem(layoutKey, id); } catch (_) {}
            apply();
        },
        get ink() { return ink; },
        setInk(value) {
            if (!inks.some(option => option.id === value) || value === ink) return;
            ink = value;
            try { localStorage.setItem(inkKey, ink); } catch (_) {}
            syncInk();
            window.dispatchEvent(new Event('rp-ui-theme-change'));
        },
        toggleMode: () => setMode(mode() === 'night' ? 'day' : 'night'),
        set(id) {
            const pack = catalog.find(pack => pack.id === skinId(id));
            if (!pack) return;
            selected = pack.id;
            try { localStorage.setItem(key, selected); } catch (_) {}
            // 保留用户自选的 accent：以前这里每次切皮肤都 setAccent('')，
            // 外观页选的主题色会被抹掉。现在让它继续作用于新皮肤。
            if (legacyMode(id)) setMode(legacyMode(id));
            apply();
        }
    });
    window.addEventListener('rphub-theme-change', apply);
    window.addEventListener('storage', event => {
        if (event.key === key) { selected = skinId(event.newValue); apply(); }
        if (event.key === layoutKey) {
            preferredLayout = validLayout(event.newValue) ? event.newValue : 'classic';
            apply();
        }
        if (event.key === inkKey) {
            ink = normalizeInk(event.newValue);
            syncInk();
            window.dispatchEvent(new Event('rp-ui-theme-change'));
        }
    });
    document.addEventListener('DOMContentLoaded', apply, { once: true });
    if (!catalog.some(pack => pack.id === selected)) {
        try {
            const pack = getPack();
            localStorage.setItem(key, pack.id);
            localStorage.removeItem('rphub-theme-accent');
        } catch (_) {}
    }
    apply();
})();
