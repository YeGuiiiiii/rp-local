// 软件这一侧的酒馆环境管理：开关那个独立页面，把聊天和变量同步过去，再把脚本的改动收回来。
// 页面里跑的是卡片作者的代码，所以这里逐项核对收到的内容，只做列出来的这些操作。
(() => {
    'use strict';

    const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
    const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    const ownBase = new URL('.', document.baseURI).href;

    // 换一个域名打开同一份文件，卡片的代码就读不到软件自己的存储。本机预览用 localhost 与 127.0.0.1 互换；
    // 手机外壳支持时会给出 window.RPLocalGuestBase。都没有时与软件同域，和平台自己的卡片界面一样。
    const guestBase = () => {
        if (typeof window.RPLocalGuestBase === 'string' && /^https:\/\//.test(window.RPLocalGuestBase)) return window.RPLocalGuestBase;
        const url = new URL(ownBase), swap = { localhost: '127.0.0.1', '127.0.0.1': 'localhost' }[url.hostname];
        if (!swap) return ownBase;
        url.hostname = swap;
        return url.href;
    };

    /* ───────── 楼层与酒馆写法互换 ───────── */
    const keys = new WeakMap();
    let keySeq = 0;
    const create = ({ toRaw = value => value, actions }) => {
        const keyOf = message => { const raw = toRaw(message); if (!keys.has(raw)) keys.set(raw, 'm' + (++keySeq)); return keys.get(raw); };
        const rowsOf = history => history.filter(message => message && message.role !== 'system');
        const toRow = (message, options) => {
            const greetings = message.greeting >= 0 ? options.greetings : null, page = greetings ? message.greeting : 0;
            const swipes = greetings ? greetings.map((text, index) => index === page ? message.content || '' : text) : [message.content || ''];
            return {
                name: message.name || (message.role === 'user' ? options.userName : options.charName), is_user: message.role === 'user', is_system: !!message.tavernHidden, mes: message.content || '', send_date: '',
                extra: message.tavernExtra ? plain(message.tavernExtra) : {}, swipe_id: page, swipes, variables: Array.isArray(message.tavernVars) ? plain(message.tavernVars) : undefined,
                variables_initialized: Array.isArray(message.tavernVars) ? message.tavernVars.map(value => isObject(value) && Object.keys(value).length > 0) : undefined
            };
        };

        /* ───────── 开关 ───────── */
        let run = null, runSeq = 0;
        const pagesByToken = new Map(), tokensByHtml = new Map(), framesByNonce = new Map();
        const stop = () => {
            if (!run) return;
            const old = run;
            run = null;
            clearTimeout(old.slow);
            // 还在等启动的调用尚未进入 waiting。解除等待后，调用方会核对环境是否已换掉。
            old.becomeReady();
            for (const task of old.waiting.values()) task.resolve(null);
            old.port?.close();
            old.frame.remove();
            removeEventListener('message', old.listen);
            framesByNonce.clear();
            actions.onButtons([]);
        };
        const start = () => {
            stop();
            const base = guestBase(), channel = 'c' + (++runSeq) + Math.random().toString(36).slice(2), frame = document.createElement('iframe');
            const self = { base, frame, port: null, waiting: new Map(), talks: new Map(), sent: new Map(), order: '', pages: new Set(), listening: new Set(), ready: null, isolated: new URL(base).origin !== location.origin };
            self.ready = new Promise(resolve => { self.becomeReady = resolve; });
            frame.className = 'tavern-root-frame' + (parked ? ' is-parked' : ''); frame.title = '酒馆环境'; frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
            frame.allow = 'clipboard-write; autoplay; fullscreen';
            self.listen = event => {
                const data = event.data;
                if (!isObject(data)) return;
                if (data.rpTavernHello === channel && event.source === frame.contentWindow && !self.port) {
                    const { port1, port2 } = new MessageChannel();
                    self.port = port1;
                    port1.onmessage = message => { if (run === self) receive(self, message.data); };
                    frame.contentWindow.postMessage({ rpTavernBoot: channel, state: { chat: chatPatch(self, true), ...actions.bootState() } }, '*', [port2]);
                } else if (typeof data.rpTavernPage === 'string') openPage(self, event.source, data.rpTavernPage);
                else if (typeof data.rpTavernHeight === 'string' && event.source === frame.contentWindow) resizePage(data.rpTavernHeight, Number(data.height));
            };
            addEventListener('message', self.listen);
            run = self;
            frame.src = base + 'assets/js/tavern/root.html#' + channel;
            document.body.append(frame);
            // 一直没报到，多半是文件没载下来：这一局就按没有脚本来玩，不挡住聊天。
            self.slow = setTimeout(() => { if (run === self && !self.isReady) { actions.onLog({ level: 'error', where: '酒馆环境', text: '启动超过 30 秒没有完成' }); self.failed = true; self.becomeReady(); actions.onFailed(); } }, 30000);
            return self;
        };

        /* ───────── 收发 ───────── */
        let callSeq = 0;
        const request = async (type, payload = {}, { timeout = 20000, sync = true, patch: given } = {}) => {
            const self = run;
            if (!self) return null;
            await self.ready;
            if (run !== self || self.failed) return null;
            const id = ++callSeq, patch = given ? given() : sync ? statePatch(self) : undefined;
            return new Promise(resolve => {
                const finish = value => { clearTimeout(timer); self.waiting.delete(id); resolve(value); };
                const timer = setTimeout(() => { actions.onLog({ level: 'error', where: '酒馆环境', text: `「${type}」超过 ${timeout / 1000} 秒没有完成` }); finish(null); }, timeout);
                self.waiting.set(id, { resolve: finish });
                self.port.postMessage({ type, id, patch, ...payload });
            });
        };
        // 整个请求从脚本改写过的 fetch 里走一遍，边收边交回来。没有时限，由玩家停止或接口自己的时限决定。
        const talk = async (body, onDelta, signal) => {
            const self = run, id = ++callSeq;
            if (!self || self.failed) throw new Error('酒馆环境已经关闭');
            const stop = () => self.port.postMessage({ type: 'talk.stop', id });
            signal?.addEventListener('abort', stop, { once: true });
            self.talks.set(id, onDelta);
            try {
                return await new Promise((resolve, reject) => {
                    self.waiting.set(id, { resolve: value => { self.waiting.delete(id); if (value) resolve(value); else reject(new Error(self.talkError || '脚本没有把回复交回来')); } });
                    self.port.postMessage({ type: 'talk', id, body });
                });
            } finally { self.talks.delete(id); signal?.removeEventListener('abort', stop); }
        };
        const chatPatch = (self, full = false) => {
            // 脚本每次事件前都会同步。只读原始值做快照，未变的楼层无需创建中间对象。
            const rows = {}, options = actions.rowOptions(), order = [];
            for (const message of toRaw(actions.getChat())) {
                const raw = toRaw(message);
                if (!raw || raw.role === 'system') continue;
                const key = keyOf(raw), before = full ? null : self.sent.get(key);
                order.push(key);
                const vars = toRaw(raw.tavernVars), extra = toRaw(raw.tavernExtra), hidden = !!raw.tavernHidden;
                if (before && before.content === raw.content && before.hidden === hidden && before.vars === vars
                    && before.extra === extra && before.greeting === raw.greeting && before.name === raw.name) continue;
                const row = toRow(raw, options);
                // 变量由脚本那边写过来时，不再原样送回去。
                if (before && before.vars === vars) { delete row.variables; delete row.variables_initialized; }
                self.sent.set(key, { content: raw.content, hidden, vars, extra, greeting: raw.greeting, name: raw.name });
                rows[key] = row;
            }
            const text = order.join();
            if (!full && text === self.order && !Object.keys(rows).length) return null;
            self.order = text;
            const alive = new Set(order);
            for (const key of self.sent.keys()) if (!alive.has(key)) self.sent.delete(key);
            return { order, rows };
        };
        const statePatch = self => { const chat = chatPatch(self); return chat ? { chat } : undefined; };
        const sync = (extra = {}) => {
            const self = run;
            if (!self?.port) return;
            const patch = { ...statePatch(self), ...extra };
            if (Object.keys(patch).length) self.port.postMessage({ type: 'state', patch });
        };
        // 换到另一条聊天：楼层和聊天变量整份换掉。还没启动完就从头来。
        const changeChat = async () => {
            const self = run;
            if (!self) return;
            if (!self.isReady) { start(); return; }
            await request('chat', {}, { patch: () => { self.sent.clear(); return { chat: chatPatch(self, true), ...actions.chatState() }; } });
        };
        // 脚本改了楼层：交给软件落到聊天里，再把新内容记成“已知”，免得又送回去。
        const acceptChat = (self, patch) => {
            const byKey = new Map(rowsOf(actions.getChat()).map(message => [keyOf(message), message]));
            const rows = Object.entries(isObject(patch.rows) ? patch.rows : {}).map(([key, row]) => ({ key, message: byKey.get(key) || null, row }));
            const order = Array.isArray(patch.order) ? patch.order.map(String) : null;
            const created = actions.applyChat({ rows, order, byKey });
            for (const [key, message] of created || []) keys.set(toRaw(message), key);
            const changed = new Set(rows.map(item => item.key));
            for (const message of rowsOf(actions.getChat())) {
                const raw = toRaw(message), key = keyOf(message);
                if (changed.has(key)) self.sent.set(key, { content: raw.content, hidden: !!raw.tavernHidden, vars: toRaw(raw.tavernVars), extra: toRaw(raw.tavernExtra), greeting: raw.greeting, name: raw.name });
            }
            self.order = rowsOf(actions.getChat()).map(keyOf).join();
        };
        const calls = {
            'world.get': name => actions.worldGet(name), 'world.set': (name, entries) => actions.worldSet(name, entries), 'regex.set': (kind, list) => actions.regexSet(kind, list), 'preset.set': patch => actions.presetSet(patch), 'preset.use': name => actions.presetUse(name), 'prompt.preview': () => actions.preview(),
            body: floor => { const body = actions.body(floor); return body && { ...body, pages: pagesIn(run, [body]) }; }, bodies: () => { const items = actions.bodies(); return { items, pages: pagesIn(run, items) }; },
            refresh: floors => actions.refresh(floors), input: text => actions.setInput(String(text ?? '')), scroll: () => actions.scroll(), send: text => actions.send(String(text ?? '')), trigger: () => actions.trigger(), extend: () => actions.extend(), newchat: () => actions.newChat(), regenerate: () => actions.regenerate(), stop: () => actions.stop(),
            model: (token, body) => {
                const self = run;
                return actions.model(body, delta => { if (run === self) self.port.postMessage({ type: 'model.delta', token, delta }); });
            },
            generate: (kind, config) => actions.generate(kind, config), 'generate.stop': () => actions.stopGenerate(), format: text => actions.format(text), copy: text => actions.copy(String(text ?? '')),
            save: (blob, name) => { if (!(blob instanceof Blob)) throw new Error('没有可保存的内容'); return actions.saveFile(blob, name); }
        };
        const receive = async (self, data) => {
            if (!isObject(data)) return;
            switch (data.type) {
                case 'ready': self.isReady = true; clearTimeout(self.slow); self.becomeReady(); actions.onReady(); break;
                case 'done': self.talkError = data.error || ''; self.waiting.get(data.id)?.resolve(data.error ? null : data.value); break;
                case 'talk.delta': self.talks.get(data.id)?.({ content: String(data.content || ''), reasoning: String(data.reasoning || '') }); break;
                case 'patch':
                    // 换聊天的前后脚，脚本对上一条聊天的改动可能才送到：楼层已经不在眼前，不能落到新聊天里；变量还是存回它自己那条。
                    if (data.chat && data.chatId === actions.getScope()) acceptChat(self, data.chat);
                    if (isObject(data.meta)) actions.saveMeta(data.meta, data.chatId);
                    if (isObject(data.settings)) actions.saveSettings(data.settings);
                    if (isObject(data.vars)) actions.saveVars(data.vars);
                    if (Array.isArray(data.scripts)) actions.saveScriptData(data.scripts);
                    break;
                case 'call': {
                    let reply;
                    try { if (!Object.hasOwn(calls, data.op)) throw new Error(`不支持的操作 ${data.op}`); reply = { value: await calls[data.op](...(Array.isArray(data.args) ? data.args : [])) }; }
                    catch (error) { reply = { error: String(error?.message || error) }; }
                    if (run === self) self.port.postMessage({ type: 'reply', id: data.id, ...reply });
                    break;
                }
                case 'notice': actions.notice(data.level, String(data.text || '').slice(0, 400), String(data.title || '').slice(0, 80)); break;
                case 'buttons': actions.onButtons(Array.isArray(data.list) ? data.list.slice(0, 40).map(item => ({ event: String(item.event), name: String(item.name).slice(0, 40), script: String(item.script || '') })) : []); break;
                case 'worldSettings': if (isObject(data.settings)) self.worldSettings = data.settings; break;
                case 'listening': self.listening = new Set(data.names); break;
                case 'ui': showUi(self, data.boxes); break;
                case 'file': if (data.blob instanceof Blob) actions.onFile(String(data.path || ''), data.blob); break;
                case 'rows': actions.onRows(Array.isArray(data.items) ? data.items : []); break;
                case 'css': actions.onCss(String(data.css || ''), String(data.fonts || '')); break;
                case 'look': actions.onLook(isObject(data.page) ? data.page : {}); break;
                case 'log': actions.onLog(data); break;
            }
        };
        // 悬浮球的阴影画在它外面，只露出它自己的话会被切成方块，所以留一圈边。这一圈也会接走手指，
        // 只有底下全是聊天内容时才留，不能盖到输入栏、顶栏和别的按钮。大面板不留。
        const edgeOf = ([x, y, width, height, edge = 0]) => {
            if (![x, y, width, height, edge].every(Number.isFinite) || Math.abs(x) > innerWidth || Math.abs(y) > innerHeight) return 0;
            const right = x + width + edge, bottom = y + height + edge;
            // 大小是脚本那边报来的，离谱的数不算，免得没完没了地查。
            if (!(edge > 0 && edge < 40) || !(width <= innerWidth && height <= innerHeight && width * height < innerWidth * innerHeight / 4)) return 0;
            for (let left = x - edge; left <= right; left += 12) if (!actions.overChat(left, y - edge / 2) || !actions.overChat(left, bottom - edge / 2)) return 0;
            for (let top = y - edge; top <= bottom; top += 12) if (!actions.overChat(x - edge / 2, top) || !actions.overChat(right - edge / 2, top)) return 0;
            return edge;
        };
        // 平时整页透明又不接收点击；脚本露出东西时，只让那几块可见、可点。
        const showUi = (self, boxes) => {
            const style = self.frame.style, full = boxes === 'full', list = Array.isArray(boxes) ? boxes.map(box => { const edge = edgeOf(box), [x, y, width, height] = box; return [x - edge, y - edge, width + edge * 2, height + edge * 2]; }) : [];
            self.full = full; self.boxes = boxes;
            self.frame.classList.toggle('is-visible', full || list.length > 0);
            self.frame.classList.toggle('is-full', full);
            self.frame.setAttribute('aria-hidden', String(!(full || list.length)));
            // 安卓系统浏览器 88 以前不认 path()，整页都会接走手指，换成一笔画过去的多边形。
            style.clipPath = full || !list.length ? '' : CSS.supports('clip-path', 'path("M0 0z")')
                ? `path('${list.map(([x, y, width, height]) => `M${x} ${y}h${width}v${height}h${-width}z`).join('')}')`
                : `polygon(${list.map(([x, y, width, height]) => [[0, 0], [x, y], [x + width, y], [x + width, y + height], [x, y + height], [x, y], [0, 0]].map(([left, top]) => `${left}px ${top}px`).join()).join()})`;
        };

        // 键盘弹出来、转屏，输入栏会换地方。
        addEventListener('resize', () => { if (run?.boxes) showUi(run, run.boxes); });

        // 离开聊天页时把脚本画的东西收起来；系统返回键先关掉脚本的弹窗。
        let parked = false;
        const park = value => { parked = value; run?.frame.classList.toggle('is-parked', value); };
        const back = () => { if (!run?.full || parked) return false; run.port.postMessage({ type: 'back' }); return true; };

        /* ───────── 楼层里的界面 ───────── */
        const pageFrame = (html, extraClass = '') => {
            let token = tokensByHtml.get(html);
            if (!token) {
                token = 'p' + tokensByHtml.size.toString(36) + Math.random().toString(36).slice(2, 8);
                if (tokensByHtml.size > 240) { const [oldHtml, oldToken] = tokensByHtml.entries().next().value; tokensByHtml.delete(oldHtml); pagesByToken.delete(oldToken); }
                tokensByHtml.set(html, token); pagesByToken.set(token, html);
            }
            const frame = document.createElement('iframe');
            frame.className = `w-full block executable-html-frame tavern-page-frame ${extraClass}`.trim();
            frame.style.height = 'auto'; frame.style.overflow = 'hidden'; frame.style.margin = '0'; frame.style.padding = '0';
            frame.setAttribute('scrolling', 'no');
            frame.setAttribute('allow', 'clipboard-write; fullscreen; autoplay; encrypted-media; picture-in-picture');
            frame.dataset.tavernPage = token;
            frame.src = pageUrl();
            // 酒馆助手把界面放在 .TH-render 里，卡片的样式和脚本会按这个名字找。
            const holder = document.createElement('div');
            holder.className = 'TH-render html-card-container';
            holder.append(frame);
            return holder;
        };
        const pageUrl = () => (run?.base || guestBase()) + 'assets/js/tavern/page.html';
        const pageAddress = token => pagesByToken.has(token) ? pageUrl() : '';
        // 换预设、开关脚本都会重开一份环境。已经显示着的界面还连着旧的那份，按钮不会再有反应，让它们重新接上。
        const reopenPages = () => { for (const frame of document.querySelectorAll('iframe[data-tavern-page]')) { const url = pageAddress(frame.dataset.tavernPage); if (url) frame.src = url; } };
        // 把现在显示的楼层摆到脚本看得到的聊天页里；界面的源码每份只送一次。
        const pagesIn = (self, items) => {
            const pages = {};
            for (const { html } of items) for (const [, token] of String(html).matchAll(/data-tavern-page="(\w+)"/g)) if (!self.pages.has(token) && pagesByToken.has(token)) { self.pages.add(token); pages[token] = pagesByToken.get(token); }
            return pages;
        };
        const paint = (items, shown = null) => { const self = run; if (!self?.port) return; sync(); self.port.postMessage({ type: 'paint', items, shown, pages: pagesIn(self, items) }); };
        const act = action => run?.port?.postMessage({ type: 'act', ...action });
        const draft = text => run?.port?.postMessage({ type: 'draft', text });
        const file = path => run?.port?.postMessage({ type: 'file', path });
        const openPage = (self, source, nonce) => {
            const frame = [...document.querySelectorAll('iframe[data-tavern-page]')].find(item => item.contentWindow === source), html = frame && pagesByToken.get(frame.dataset.tavernPage);
            if (!frame || html === undefined || !self.port) return;
            const holder = frame.closest('[data-chat-index]'), message = actions.getChat()[Number(holder?.dataset.chatIndex)], rows = rowsOf(actions.getChat());
            const floor = Math.max(0, message ? rows.indexOf(message) : rows.length - 1);
            framesByNonce.set(nonce, frame);
            for (const [key, item] of framesByNonce) if (!item.isConnected) framesByNonce.delete(key);
            sync();
            self.port.postMessage({ type: 'page', nonce, page: { html, floor, key: message ? keyOf(message) : '', order: holder ? [...holder.querySelectorAll('iframe[data-tavern-page]')].indexOf(frame) : 0, viewport: innerHeight } });
        };
        const resizePage = (nonce, height) => {
            const frame = framesByNonce.get(nonce);
            if (!frame || !(height > 0)) return;
            frame.dataset.tavernHeight = Math.min(60000, height);
            // 脚本让它铺满窗口的时候，高度听脚本的。
            if (!frame.style.getPropertyPriority('height')) frame.style.height = frame.dataset.tavernHeight + 'px';
        };

        return {
            start, stop, changeChat, sync, talk, park, back, pageFrame, pageAddress, reopenPages, paint, act, draft, file, keyOf, messageOf: key => rowsOf(actions.getChat()).find(message => keyOf(message) === key), get active() { return !!run && !run.failed; }, get isolated() { return !!run?.isolated; }, get ready() { return run?.ready || Promise.resolve(); }, get isReady() { return !!run?.isReady; }, get worldSettings() { return run?.worldSettings || null; },
            emit: (event, ...args) => request('emit', { event, args }), stream: (event, ...args) => { if (run?.isReady && run.listening.has(event)) run.port.postMessage({ type: 'stream', event, args }); },
            begin: (kind, floor) => request('begin', { kind, floor }), sent: floor => request('sent', { floor }), received: (floor, kind) => request('received', { floor, kind }, { timeout: 120000 }),
            prompt: payload => request('prompt', { payload }, { timeout: 60000 }), world: entries => request('world', { entries }), loaded: book => request('loaded', book), book: book => run?.port?.postMessage({ type: 'book', ...book }), scanned: entries => request('scanned', { entries }), listens: (...events) => !!run?.isReady && events.some(event => run.listening.has(event)), injections: () => request('injections'), render: (text, floor) => request('render', { text, floor }, { sync: false }),
            press: event => request('button', { event }, { timeout: 600000 }), rowsOf, floorOf: message => rowsOf(actions.getChat()).findIndex(item => toRaw(item) === toRaw(message))
        };
    };

    window.RPTavernHost = Object.freeze({ create, guestBase, ownBase });
})();
