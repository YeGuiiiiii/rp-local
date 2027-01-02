(function () {
    'use strict';
    const { ref, reactive, onMounted, onBeforeUnmount } = Vue;
    function createResourceBatch({ source, label, confirm, deleted }) {
        const state = reactive({
            active: false, selected: new Set(),
            get count() { return source().value.filter(item => state.selected.has(item)).length; },
            get total() { return source().value.length; },
            get all() { return state.total > 0 && state.count === state.total; },
            reset() { state.active = false; state.selected.clear(); },
            toggle(item) { state.selected.has(item) ? state.selected.delete(item) : state.selected.add(item); },
            toggleAll() {
                state.active = true;
                state.selected = state.all ? new Set() : new Set(source().value);
            },
            async remove() {
                if (!state.active) { state.active = true; return; }
                if (!state.count) return;
                const target = source(), items = new Set(state.selected);
                if (!await confirm('批量删除' + label(), '确定删除选中的 ' + state.count + ' 条' + label() + '？此操作无法撤销。')
                    || !state.active || source() !== target) return;
                target.value = target.value.filter(item => !items.has(item));
                state.selected.clear();
                deleted();
            }
        });
        return state;
    }
    function createTapGuard() {
        let x = 0, y = 0, moved = false;
        return {
            start(event) { x = event.clientX; y = event.clientY; moved = false; },
            move(event) { if (Math.hypot(event.clientX - x, event.clientY - y) > 10) moved = true; },
            cancel() { moved = true; },
            click(event) {
                if (moved && event.detail !== 0) { event.preventDefault(); event.stopImmediatePropagation(); }
            }
        };
    }
    // 两套主题的楼层都是滚动容器的连续直接子元素。按实测下边界二分，避免保存阅读位置时逐楼读布局。
    function firstChatRow(container, edge, inclusive = false) {
        const rows = container.children;
        let lo = 0, hi = rows.length;
        const past = bottom => inclusive ? bottom >= edge : bottom > edge;
        while (lo < hi && !rows[lo].hasAttribute('data-chat-index')) lo++;
        while (lo < hi && !rows[hi - 1].hasAttribute('data-chat-index')) hi--;
        while (hi - lo > 1) {
            const mid = (lo + hi - 1) >> 1;
            const row = rows[mid], rect = row.getBoundingClientRect();
            // 隐藏的思考占位或额外插入的元素不参与排序，退回顺序检查剩下的范围。
            if (!rect.height || !row.hasAttribute('data-chat-index')) break;
            if (past(rect.bottom)) hi = mid + 1;
            else lo = mid + 1;
        }
        for (; lo < hi; lo++) {
            const row = rows[lo];
            if (row.hasAttribute('data-chat-index') && past(row.getBoundingClientRect().bottom)) return row;
        }
        return null;
    }
    function createReaderSession({ getScope, getContainer, getHistory, getLimit, setLimit, isChat }) {
        let restoringDepth = 0;
        let restoring = null;
        let timer;
        const key = () => 'rp-reading::' + getScope();
        const read = () => {
            if (!getScope()) return null;
            try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (_) { return null; }
        };
        const capture = (force = false) => {
            if (restoringDepth > 0 || (!isChat() && force !== true) || !getScope()) return;
            const container = getContainer();
            if (!container || !container.clientHeight) return;
            const top = container.getBoundingClientRect().top;
            const node = firstChatRow(container, top + 8);
            const index = Number(node?.dataset.chatIndex);
            const value = {
                messageId: Number.isFinite(index) ? getHistory()[index]?.id : null,
                index: Number.isFinite(index) ? index : 0,
                offset: node ? node.getBoundingClientRect().top - top : 0,
                top: container.scrollTop,
                bottom: container.scrollHeight - container.clientHeight - container.scrollTop < 40,
                limit: getLimit(),
            };
            try { localStorage.setItem(key(), JSON.stringify(value)); }
            catch (error) { console.warn('阅读位置保存失败:', error.message); }
        };
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(capture, 250);
        };
        const restore = () => {
            const scope = getScope(), history = getHistory();
            if (restoring && restoring.scope === scope && restoring.history === history) return restoring.promise;
            const saved = read();
            if (!saved || !isChat()) return Promise.resolve(false);
            const session = { scope, history };
            restoring = session;
            restoringDepth++;
            session.promise = (async () => {
                try {
                    const index = saved.bottom ? -1 : saved.messageId ? history.findIndex(message => message?.id === saved.messageId) : saved.index;
                    // At the tail the initial window already contains the saved position.
                    if (index >= 0) setLimit(Math.max(saved.limit || 20, history.length - index + 2));
                    await Vue.nextTick();
                    await new Promise(resolve => requestAnimationFrame(resolve));
                    const container = getContainer();
                    if (!container || !isChat() || scope !== getScope() || history !== getHistory()) return false;
                    if (saved.bottom) container.scrollTop = container.scrollHeight;
                    else {
                        const node = container.querySelector(`[data-chat-index="${Math.max(0, index)}"]`);
                        if (node) container.scrollTop += node.getBoundingClientRect().top - container.getBoundingClientRect().top - (Number(saved.offset) || 0);
                        else container.scrollTop = Number(saved.top) || 0;
                    }
                    return true;
                } finally {
                    if (restoring === session) restoring = null;
                    restoringDepth--;
                }
            })();
            return session.promise;
        };
        const visibility = () => { if (document.hidden) capture(); };
        onMounted(() => {
            window.addEventListener('pagehide', capture);
            document.addEventListener('visibilitychange', visibility);
        });
        onBeforeUnmount(() => {
            clearTimeout(timer);
            capture();
            window.removeEventListener('pagehide', capture);
            document.removeEventListener('visibilitychange', visibility);
        });
        return { capture, restore, schedule };
    }
    const FloatingNavigation = {
        emits: ['open'],
        setup(_, { emit }) {
            let saved = {};
            try { saved = JSON.parse(localStorage.getItem('rp-floating-navigation') || '{}'); } catch (_) {}
            const folded = ref(saved.folded === true);
            const position = reactive({ side: saved.side === 'left' ? 'left' : 'right', ratio: Math.max(.08, Math.min(.85, Number(saved.ratio) || .4)), x: 0, y: 0 });
            let drag = null;
            let suppressClick = false;
            const height = () => window.visualViewport?.height || innerHeight;
            const resize = () => {
                position.x = position.side === 'left' ? 8 : Math.max(8, innerWidth - 52);
                position.y = Math.max(8, Math.min(height() - 60, height() * position.ratio));
            };
            const persist = () => {
                try {
                    localStorage.setItem('rp-floating-navigation', JSON.stringify({ side: position.side, ratio: position.ratio, folded: folded.value }));
                } catch (error) { console.warn('悬浮入口位置保存失败:', error.message); }
            };
            const fold = () => { folded.value = true; persist(); };
            const show = () => { folded.value = false; resize(); persist(); };
            const down = event => {
                if (event.button && event.button !== 0) return;
                drag = { x: event.clientX, y: event.clientY, left: position.x, top: position.y, moved: false };
                event.currentTarget.setPointerCapture(event.pointerId);
                suppressClick = false;
            };
            const move = event => {
                if (!drag) return;
                const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
                if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
                if (!drag.moved) return;
                position.x = Math.max(0, Math.min(innerWidth - 44, drag.left + dx));
                position.y = Math.max(8, Math.min(height() - 60, drag.top + dy));
            };
            const up = () => {
                if (!drag) return;
                suppressClick = drag.moved;
                position.side = position.x + 22 < innerWidth / 2 ? 'left' : 'right';
                position.ratio = position.y / height();
                drag = null;
                resize();
                persist();
            };
            const activate = () => {
                if (suppressClick) { suppressClick = false; return; }
                emit('open');
            };
            onMounted(() => {
                resize();
                window.addEventListener('resize', resize);
                window.visualViewport?.addEventListener('resize', resize);
                window.addEventListener('rp:show-floating', show);
                window.addEventListener('rp:hide-floating', fold);
            });
            onBeforeUnmount(() => {
                window.removeEventListener('resize', resize);
                window.visualViewport?.removeEventListener('resize', resize);
                window.removeEventListener('rp:show-floating', show);
                window.removeEventListener('rp:hide-floating', fold);
            });
            return { position, folded, down, move, up, activate, show };
        },
        template: `
          <button v-if="!folded" type="button" class="workspace-floating app-nav-trigger"
            :style="{left:position.x+'px',top:position.y+'px'}"
            @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @click="activate"
            aria-label="打开悬浮导航" title="打开导航，可拖动" aria-haspopup="dialog" aria-controls="app-navigation-panel">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><use href="#icon-menu"></use></svg>
          </button>
          <button v-else type="button" class="workspace-floating-tab"
            :class="'workspace-floating-tab--'+position.side"
            :style="{top:position.y+'px'}" @click="show" title="展开悬浮入口" aria-label="展开悬浮入口">
            <span aria-hidden="true">{{position.side==='left'?'›':'‹'}}</span>
          </button>`
    };
    const WorkspaceSettings = {
        emits: ['navigate'],
        setup() {
            const scheme = ref(window.RPHubThemeKit?.scheme || 'auto');
            const accent = ref(window.RPHubThemeKit?.accent || '#5a6ff0');
            return {
                scheme, accent,
                setScheme: () => window.RPHubThemeKit?.setScheme(scheme.value),
                setAccent: () => window.RPHubThemeKit?.setAccent(accent.value),
                showFloating: () => window.dispatchEvent(new Event('rp:show-floating')),
                hideFloating: () => window.dispatchEvent(new Event('rp:hide-floating')),
            };
        },
        template: `
          <section class="settings-card workspace-settings">
            <h3 class="settings-card__title">软件配置</h3>
            <div class="workspace-links">
              <button type="button" class="settings-action" @click="$emit('navigate','presets')">预设</button>
              <button type="button" class="settings-action" @click="$emit('navigate','tools')">工具</button>
              <button type="button" class="settings-action" @click="$emit('navigate','usage')">用量统计</button>
              <button type="button" class="settings-action" @click="$emit('navigate','backup')">数据与备份</button>
              <button type="button" class="settings-action" @click="$emit('navigate','patchlist')">关于与鸣谢</button>
              <button type="button" class="settings-action" @click="$emit('navigate','novel')">小说生成</button>
            </div>
            <details class="workspace-appearance">
              <summary>外观与悬浮入口</summary>
              <label>显示模式
                <select v-model="scheme" @change="setScheme">
                  <option value="auto">跟随系统</option><option value="day">日间</option>
                  <option value="night">夜间</option><option value="eye">护眼</option><option value="eyeNight">暗色护眼</option>
                </select>
              </label>
              <label>主色<input type="color" v-model="accent" @input="setAccent"></label>
              <div class="workspace-links">
                <button type="button" class="settings-action" @click="showFloating">显示悬浮入口</button>
                <button type="button" class="settings-action" @click="hideFloating">收起至屏幕边缘</button>
              </div>
            </details>
            <details class="workspace-appearance">
              <summary>旧版共享配置</summary>
              <div class="workspace-links">
                <button type="button" class="settings-action" @click="$emit('navigate',{view:'worldinfo',scope:'global'})">共享世界书</button>
                <button type="button" class="settings-action" @click="$emit('navigate',{view:'regex',scope:'global'})">共享正则</button>
                <button type="button" class="settings-action" @click="$emit('navigate',{view:'uitemplates',scope:'global'})">共享 UI</button>
              </div>
            </details>
          </section>`
    };
    // Inspect the actual rendered body, after display regexes. UI templates are siblings,
    // and the wide layout is also used by ordinary text with tools or reasoning.
    function ownsSurface(element, scoped) {
        if (element.matches('.html-card-container, iframe.executable-html-frame, .rphub-msg-frame-lazy, .sv-prose')) return true;
        if (element.hasAttribute('data-rphub-css-scope')) {
            const root = element.querySelector(':scope > .rphub-inline-css-root');
            return !!root && ownsSurface(root, true);
        }
        if (!element.matches('div, section, article, main, aside, pre, p')) return false;
        // Consult resolved card styles only for authored blocks. Avoid style reads for plain Markdown.
        if (scoped || element.hasAttribute('style')) {
            const style = getComputedStyle(element);
            const clear = 'rgba(0, 0, 0, 0)';
            if ((style.backgroundColor !== clear && !style.backgroundColor.endsWith(', 0)'))
                || style.backgroundImage !== 'none' || style.boxShadow !== 'none'
                || (style.borderTopWidth !== '0px' && style.borderTopColor !== clear)) return true;
        }
        return rootContainsCards(element, scoped);
    }
    function rootContainsCards(root, scoped = false) {
        let found = false;
        for (const child of root.childNodes) {
            if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) return false;
            if (child.nodeType !== Node.ELEMENT_NODE || child.matches('style, script, br')) continue;
            if (!ownsSurface(child, scoped)) return false;
            found = true;
        }
        return found;
    }
    const changedBodies = new WeakSet();
    function syncSurface(body, binding) {
        const bubble = body.closest('.msg-bubble-glass');
        if (!bubble) return;
        const row = bubble.closest('[data-chat-index]');
        if (binding.oldValue !== binding.value) {
            // A display regex may change the rendered structure without changing msg.content.
            if (row) {
                releaseRow(row);
                changedBodies.add(row);
            }
            // Ignore the host's own code block decoration when testing a card's pre element.
            if (body.querySelector('pre')) body.classList.add('card-prose');
            body.classList.toggle('card-prose', !!binding.value && rootContainsCards(body));
        }
        const custom = body.classList.contains('card-prose');
        bubble.classList.toggle('has-card-body', custom);
        row?.toggleAttribute('data-card-body', custom);
    }
    const cardSurface = {
        mounted: syncSurface,
        updated: syncSurface,
        beforeUnmount(body) {
            body.closest('.msg-bubble-glass')?.classList.remove('has-card-body');
            const row = body.closest('[data-chat-index]');
            if (row) releaseRow(row);
            row?.removeAttribute('data-card-body');
        }
    };

    // 正在写的回复每来一小段就有一份新的完整内容。只动变了的段落：写好的部分原样留着，不用重新排版，
    // 读者选中的字、点开的折叠、放着的图片和界面也就不受影响。写完换成正式内容的那一下也一样。
    // 比的是前后两份内容，不看页面上的样子，所以读者点开折叠不算“变了”；页面结构和上一份对不上（别的代码增删过）时，那一层整个重设。
    const paper = document.implementation.createHTMLDocument('');
    const replyDrafts = new WeakMap();
    // 这一条的内容被重新放过几次：酒馆脚本改过的样子要跟着重新补上。
    const replyTurns = new WeakMap();
    const replyTurn = body => replyTurns.get(body) || 0;
    const readReply = html => {
        const box = paper.createElement('div');
        box.innerHTML = html;
        return box;
    };
    // 消息自带的样式每次排版都换一个新编号，沿用上一份的，不然每次都会被当成全变了。
    const styleScopes = html => html.includes('rphub-inline-style-') ? [...new Set(html.match(/rphub-inline-style-\d+/g))] : [];
    const keepScopes = (html, used) => {
        const fresh = styleScopes(html);
        if (!fresh.length || fresh.length !== used.length) return { html, scopes: fresh };
        return { html: html.replace(/rphub-inline-style-\d+/g, name => used[fresh.indexOf(name)]), scopes: used };
    };
    const ownStyle = node => node.hasAttribute('data-rphub-css-scope')
        ? node.querySelector(':scope > style, :scope > rphub-message-styles') : null;
    // 外壳一样才往里面比。带样式的一整块，样式变了就整块换，因为装样式的元素会记住自己的编号。
    const sameShell = (a, b) => {
        if (a.nodeType !== 1 || b.nodeType !== 1 || !a.cloneNode(false).isEqualNode(b.cloneNode(false))) return false;
        const before = ownStyle(a), after = ownStyle(b);
        return before ? !!after && before.isEqualNode(after) : !after;
    };
    const patchText = (node, text) => {
        const had = node.data;
        let same = 0;
        while (same < had.length && same < text.length && had.charCodeAt(same) === text.charCodeAt(same)) same++;
        node.replaceData(same, had.length - same, text.slice(same));
    };
    // 普通段落末尾只多了文字时，同步补到页面和离线副本。出现实体、标签、回改或外部改动仍走逐段比较。
    const appendReplyText = (body, draft, oldHtml, html) => {
        if (!draft?.tree || !draft.plain || html.length <= oldHtml.length || html.includes('rphub-inline-style-')) return false;
        const end = oldHtml.endsWith('\n') ? '</p>\n' : '</p>';
        const start = oldHtml.length - end.length;
        if (!html.endsWith(end) || !html.startsWith(oldHtml.slice(0, start))) return false;
        const extra = html.slice(start, -end.length);
        if (/[<&\r\0]/.test(extra)) return false;
        const tree = draft.tree;
        const previous = tree.lastElementChild?.lastChild, shown = body.lastElementChild?.lastChild;
        if (shown?.nodeType !== 3 || previous?.nodeType !== 3 || shown.data !== previous.data
            || body.lastElementChild.childNodes.length !== 1 || body.childNodes.length !== tree.childNodes.length) return false;
        for (let a = body.firstChild, b = tree.firstChild; a; a = a.nextSibling, b = b.nextSibling) {
            if (a.nodeName !== b.nodeName) return false;
        }
        shown.appendData(extra);
        previous.appendData(extra);
        return true;
    };
    const patchReply = (live, before, after) => {
        const shown = [...live.childNodes], old = [...before.childNodes], next = [...after.childNodes];
        let i = 0;
        if (shown.length === old.length && shown.every((node, at) => node.nodeName === old[at].nodeName)) {
            for (; i < old.length && i < next.length; i++) {
                if (old[i].isEqualNode(next[i])) continue;
                if (old[i].nodeType === 3 && next[i].nodeType === 3) patchText(shown[i], next[i].data);
                else if (sameShell(old[i], next[i])) patchReply(shown[i], old[i], next[i]);
                else shown[i].replaceWith(document.importNode(next[i], true));
            }
        }
        for (const node of shown.slice(i)) node.remove();
        live.append(...next.slice(i).map(node => document.importNode(node, true)));
    };
    const replyHtml = {
        created(body, { value }) { body.innerHTML = value.html; },
        beforeUpdate(body, { value, oldValue }) {
            const draft = replyDrafts.get(body);
            if (value.html === oldValue.html) {
                if (draft && !value.live) draft.tree = null;
                return;
            }
            replyTurns.set(body, replyTurn(body) + 1);
            // <template> 里的内容比不出来，遇到就照旧整条换。
            if (!(value.live || oldValue.live) || [value, oldValue].some(({ html }) => /<template\b/i.test(html))) {
                replyDrafts.delete(body);
                body.innerHTML = value.html;
                return;
            }
            if (appendReplyText(body, draft, oldValue.html, value.html)) {
                if (!value.live) draft.tree = null;
                return;
            }
            const before = draft?.tree || readReply(draft ? keepScopes(oldValue.html, draft.scopes).html : oldValue.html);
            const { html, scopes } = keepScopes(value.html, draft?.scopes || styleScopes(oldValue.html));
            const tree = readReply(html);
            patchReply(body, before, tree);
            const plain = value.live && !scopes.length && /^(?:<p>[^<&\r\0]+<\/p>\n?)+$/.test(html);
            replyDrafts.set(body, { tree: value.live ? tree : null, scopes, plain });
        }
    };

    // Only measured, static history rows participate. The intrinsic block size is the
    // content box; a transformed bounding box includes borders and animation scale.
    const measuredRows = new Set();
    const sizes = window.ResizeObserver && CSS.supports('content-visibility', 'auto')
        && CSS.supports('contain-intrinsic-block-size', 'auto 1px')
        ? new ResizeObserver(entries => {
            for (const {target, contentRect} of entries) {
                if (!measuredRows.has(target) || !contentRect.height) continue;
                target.style.setProperty('--history-height', contentRect.height + 'px');
                target.setAttribute('data-sized-history', '');
            }
        }) : null;
    function forgetSize(row) {
        row.removeAttribute('data-sized-history');
        row.style.removeProperty('--history-height');
    }
    function releaseRow(row) {
        if (!measuredRows.delete(row)) return;
        sizes.unobserve(row);
        forgetSize(row);
    }
    // content-visibility skips layout but leaves style sheets and DOM installed.
    // Reuse the equal-height window for static prose in expanded chats as well.
    const parkedHistory = reactive(new WeakMap());
    const styledRows = new Map();
    const historyWindows = new WeakMap();
    const historyMargin = 2400;
    const restoreHistoryMessage = message => { parkedHistory.delete(Vue.toRaw(message)); };
    const historyPlaceholderHeight = message => parkedHistory.get(Vue.toRaw(message));
    const liveContent = 'iframe,video,audio,canvas,img,svg,details,input,textarea,select,button,.ui-template-message-block,.generated-image-card,.chat-panel-placeholder';
    const statefulCard = 'a[href],[contenteditable],[tabindex],[data-action],[role="button"],rphub-message-styles';
    function plainHistoryBody(markdown) {
        if (!markdown) return false;
        for (const node of markdown.querySelectorAll('*')) {
            if (node.hasAttributes() || !/^(?:p|br|strong|em|b|i|s|del|span|blockquote|ol|ul|li|h[1-6]|hr|code)$/.test(node.localName)) return false;
        }
        return true;
    }
    const restoreStyledHistory = (root = null) => {
        for (const { owner, session } of styledRows.values()) {
            if (!root || root === session.root) restoreHistoryMessage(owner);
        }
    };
    function readerIsUsing(row) {
        if (row.contains(document.activeElement) || row.querySelector('.message-style-filter-popover,details[open]')) return true;
        const selection = document.getSelection();
        if (!selection || selection.isCollapsed) return false;
        for (let i = 0; i < selection.rangeCount; i++) {
            if (selection.getRangeAt(i).intersectsNode(row)) return true;
        }
        return false;
    }
    function historyWindow(root) {
        const existing = historyWindows.get(root);
        if (existing) return existing;
        const session = { root, rows: 0, width: null, pending: new Set(), timer: null };
        const parkBatch = () => {
            session.timer = null;
            if (session.width === 0 || !root.isConnected || !session.pending.size) return;
            const bounds = root.getBoundingClientRect();
            // Measurements are made after the scroll stops. Never recycle a row that
            // returned to the prefetch range while waiting or take an estimated height.
            let parked = 0;
            for (const row of session.pending) {
                session.pending.delete(row);
                const state = styledRows.get(row);
                if (!state || state.session !== session || !row.isConnected || historyPlaceholderHeight(state.owner)) continue;
                const rect = row.getBoundingClientRect();
                if (!rect.height || (rect.bottom >= bounds.top - historyMargin && rect.top <= bounds.bottom + historyMargin)
                    || readerIsUsing(row)) continue;
                // 等待滚动停下期间，脚本可能把原来的普通文字换成交互界面。
                if (state.plain && !plainHistoryBody(row.querySelector('.message-content-wrapper > .markdown-body'))) continue;
                parkedHistory.set(state.owner, rect.height + 'px');
                if (++parked >= 8) break;
            }
            if (session.pending.size) session.timer = setTimeout(parkBatch, 32);
        };
        session.onScroll = () => {
            if (!session.pending.size) return;
            clearTimeout(session.timer);
            session.timer = setTimeout(parkBatch, 120);
        };
        root.addEventListener('scroll', session.onScroll, { passive: true });
        session.visibility = new IntersectionObserver(entries => {
            for (const { target, isIntersecting, boundingClientRect } of entries) {
                const state = styledRows.get(target);
                if (!state || state.session !== session || !target.isConnected) continue;
                if (isIntersecting) {
                    session.pending.delete(target);
                    restoreHistoryMessage(state.owner);
                } else if (boundingClientRect.height > 0
                    && (target.classList.contains('reveal-active') || target.dataset.revealed === 'true')
                    && !historyPlaceholderHeight(state.owner)) {
                    session.pending.add(target);
                }
            }
            if (session.timer === null && session.pending.size) session.onScroll();
        }, { root, rootMargin: historyMargin + 'px 0px' });
        if (window.ResizeObserver) {
            session.resize = new ResizeObserver(([{ contentRect: { width } }]) => {
                const changed = session.width !== null && session.width !== width;
                session.width = width;
                if (changed) restoreStyledHistory(root);
            });
            session.resize.observe(root);
        }
        historyWindows.set(root, session);
        return session;
    }
    function releaseStyledRow(row) {
        const state = styledRows.get(row);
        if (!state) return;
        const session = state.session;
        styledRows.delete(row);
        session.pending.delete(row);
        session.visibility.unobserve(row);
        restoreHistoryMessage(state.owner);
        if (--session.rows === 0) {
            clearTimeout(session.timer);
            session.root.removeEventListener('scroll', session.onScroll);
            session.visibility.disconnect();
            session.resize?.disconnect();
            historyWindows.delete(session.root);
        }
    }
    function measureRow(row, { value, oldValue }) {
        if (!changedBodies.delete(row) && value?.message === oldValue?.message && value?.content === oldValue?.content
            && (styledRows.get(row)?.plain === false || value?.plainLayout === oldValue?.plainLayout)) return;
        releaseRow(row);
        releaseStyledRow(row);
        if (!value) return;
        const body = row.querySelector('.message-content-wrapper');
        const markdown = body?.querySelector('.markdown-body');
        if (!markdown || body.querySelector(liveContent)) return;
        const styled = markdown.querySelector('style');
        const parkPlain = !styled && value.plainLayout === 'window' && !row.hasAttribute('data-card-body') && plainHistoryBody(markdown);
        if (styled || (parkPlain && window.IntersectionObserver)) {
            const root = row.closest('.chat-message-scroll');
            if (!window.IntersectionObserver || !root || body.querySelector(statefulCard)) return;
            const session = historyWindow(root);
            styledRows.set(row, { owner: Vue.toRaw(value.message), session, plain: parkPlain });
            session.rows++;
            session.visibility.observe(row);
            return;
        }
        if (!value.plainLayout || !sizes || row.hasAttribute('data-card-body') || body.querySelector('.card-prose')) return;
        measuredRows.add(row);
        sizes.observe(row);
    }
    const historyLayout = { mounted: measureRow, updated: measureRow, beforeUnmount(row) { releaseRow(row); releaseStyledRow(row); } };
    let measureFrame;
    function resetMeasurements() {
        if (!measuredRows.size) return;
        cancelAnimationFrame(measureFrame);
        sizes.disconnect();
        for (const row of measuredRows) forgetSize(row);
        // Let the browser paint the uncontained rows once before measuring the new font/width.
        // Observing during that paint can resurrect the previous offscreen intrinsic sizes.
        measureFrame = requestAnimationFrame(() => {
            measureFrame = requestAnimationFrame(() => {
                for (const row of measuredRows) sizes.observe(row);
            });
        });
    }
    window.addEventListener('resize', resetMeasurements);
    const resetHistoryLayout = () => { resetMeasurements(); restoreStyledHistory(); };
    window.addEventListener('rp-ui-theme-change', resetHistoryLayout);
    document.fonts?.addEventListener('loadingdone', resetHistoryLayout);

    window.RPLocalWorkspace = Object.freeze({ cardSurface, replyHtml, replyTurn, firstChatRow, historyLayout, historyPlaceholderHeight, restoreHistoryMessage,
        resetMeasurements: resetHistoryLayout, restoreStyledHistory, FloatingNavigation, WorkspaceSettings, createReaderSession, createResourceBatch, createTapGuard });
})();
