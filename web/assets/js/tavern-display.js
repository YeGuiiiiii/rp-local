// 酒馆卡的脚本对聊天页做的改动，在软件自己的聊天里显示出来。
// 样式限定在消息里；内容和现在显示的逐个节点比，只动变了的地方，里面的界面不会重新载入；玩家在消息里的点击转给脚本。
(() => {
    'use strict';

    const SCOPE = 'tavern-chat', SHARED = '[data-tavern-css]', FRAME = 'iframe[data-tavern-page]', OWN = 'iframe.executable-html-frame, iframe[data-rp-slot]', LAZY = '[data-rphub-msg-frame-lazy]', BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    // OWN：平台卡片自己的界面，脚本那边只有一个空位，软件这边一动不动。
    const isSlot = node => node.nodeType === 1 && (node.matches(FRAME) || node.matches(OWN) || node.matches(LAZY));
    const holdsSlot = node => node.nodeType === 1 && (isSlot(node) || !!node.querySelector(`${FRAME},${OWN},${LAZY}`));
    const copyAttributes = (from, to, skip = []) => {
        for (const { name } of [...from.attributes]) if (!to.hasAttribute(name) && !skip.includes(name)) from.removeAttribute(name);
        for (const { name, value } of to.attributes) if (!skip.includes(name) && from.getAttribute(name) !== value) from.setAttribute(name, value);
    };
    // 界面要铺满窗口时（position: fixed），外面几层的滤镜和层级会把它困在气泡里，先放开，收回去时还原。
    const spread = new Map();
    const release = frame => { for (const node of spread.get(frame) || []) node.removeAttribute('data-tavern-spread'); spread.delete(frame); };
    const fitWindow = frame => {
        const fixed = frame.style.position === 'fixed' && frame.isConnected;
        if (fixed === spread.has(frame)) return;
        if (!fixed) { release(frame); return; }
        const outer = [];
        for (let node = frame.parentElement; node && node !== document.documentElement; node = node.parentElement) { node.setAttribute('data-tavern-spread', ''); outer.push(node); }
        spread.set(frame, outer);
    };
    // 界面的位置原样留着：可能正在运行，也可能离得远、暂时换成了占位。只跟上类名和脚本另外给的样式，脚本收回的也收回。
    const given = new WeakMap();
    const keepSlot = (from, to) => {
        const frame = from.matches(FRAME) ? from : null;
        if (!frame) return;
        const wanted = new Set(['w-full', 'block', ...to.classList]);
        for (const name of [...frame.classList]) if (!wanted.has(name)) frame.classList.remove(name);
        for (const name of wanted) frame.classList.add(name);
        if (to.dataset.tn) frame.dataset.tn = to.dataset.tn;
        const before = given.get(frame), now = new Set();
        for (const name of to.style) {
            const value = to.style.getPropertyValue(name), priority = to.style.getPropertyPriority(name);
            if (name === 'height' && value === 'auto') continue;
            now.add(name);
            if (frame.style.getPropertyValue(name) !== value || frame.style.getPropertyPriority(name) !== priority) frame.style.setProperty(name, value, priority);
        }
        for (const name of before || []) if (!now.has(name)) { if (name === 'height') frame.style.setProperty(name, frame.dataset.tavernHeight ? frame.dataset.tavernHeight + 'px' : 'auto'); else frame.style.removeProperty(name); }
        given.set(frame, now);
        fitWindow(frame);
    };
    const alike = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (isSlot(a) && isSlot(b)) || (!isSlot(a) && !isSlot(b) && a.localName === b.localName && holdsSlot(a) === holdsSlot(b)));
    const morph = (from, to) => {
        let cursor = from.firstChild;
        for (const next of [...to.childNodes]) {
            // 带着界面的那一块必须对上，中间多出来的先删掉。
            if (cursor && !alike(cursor, next) && holdsSlot(next)) { let ahead = cursor; while (ahead && !alike(ahead, next)) ahead = ahead.nextSibling; if (ahead) while (cursor !== ahead) { const gone = cursor; cursor = cursor.nextSibling; gone.remove(); } }
            if (!cursor || !alike(cursor, next)) { from.insertBefore(next, cursor); continue; }
            const now = cursor;
            cursor = cursor.nextSibling;
            if (now.nodeType !== 1) { if (now.nodeValue !== next.nodeValue) now.nodeValue = next.nodeValue; continue; }
            if (isSlot(now)) { keepSlot(now, next); continue; }
            copyAttributes(now, next);
            if (now.innerHTML !== next.innerHTML) morph(now, next);
        }
        while (cursor) { const gone = cursor; cursor = cursor.nextSibling; gone.remove(); }
    };

    const create = ({ Vue, app, host, entryOf }) => {
        let sheet = null, fonts = null, look = { attrs: {}, vars: {}, names: '' }, container = null;
        const marks = new WeakMap(), renderer = window.RPHubMessageRenderer, { cardSurface: surface, replyTurn } = window.RPLocalWorkspace;
        // 所有消息共用一个范围编号，样式表只有一份，改样式时不用动消息，里面的界面也就不会重新载入。
        const compose = html => html && host.active ? `<div data-rphub-css-scope="${SCOPE}" data-tavern-css="" style="display: contents;"><div class="${renderer.localRootClass}">${html}</div></div>` : html;
        const contentOf = body => body.querySelector(`:scope > ${SHARED} > .${renderer.localRootClass}`) || body;
        // 样式或内容变了，这一楼是不是“整张卡面”要重新判断，气泡的边框底色跟着它走。
        const resurface = body => surface.updated(body, { value: body.childNodes.length > 0, oldValue: null });
        const styleNode = (node, id, text) => {
            if (!text) { node?.remove(); return null; }
            const style = node || document.head.appendChild(Object.assign(document.createElement('style'), { id }));
            if (style.textContent !== text) style.textContent = text;
            return style;
        };
        const setCss = (css, fontText) => {
            sheet = styleNode(sheet, 'tavern-chat-css', css ? renderer.compileSharedCss(css, SCOPE) : '');
            fonts = styleNode(fonts, 'tavern-chat-fonts', fontText);
            for (const wrapper of container?.querySelectorAll(SHARED) || []) resurface(wrapper.parentElement);
        };
        // 脚本挂在整页上的开关。只收 data- 属性、类名和自定义的颜色变量，软件自己已经在用的名字不碰。
        const setLook = page => {
            const html = document.documentElement, next = { attrs: page?.attrs || {}, vars: page?.vars || {}, names: page?.names || '' };
            if (next.names) next.attrs = { ...next.attrs, 'data-tavern-class': next.names };
            for (const name of Object.keys(look.attrs)) if (!(name in next.attrs)) html.removeAttribute(name);
            for (const [name, value] of Object.entries(next.attrs)) if (/^data-[\w-]+$/.test(name) && (name in look.attrs || !html.hasAttribute(name))) html.setAttribute(name, String(value).slice(0, 400)); else delete next.attrs[name];
            for (const name of Object.keys(look.vars)) if (!(name in next.vars)) html.style.removeProperty(name);
            for (const [name, value] of Object.entries(next.vars)) if (name in look.vars || !getComputedStyle(html).getPropertyValue(name)) html.style.setProperty(name, String(value).slice(0, 400)); else delete next.vars[name];
            look = next;
        };

        // 脚本自己存的图片：按记下的地址向它要来，换成这一页能显示的。
        const pictures = new Map();
        const picture = image => {
            const path = image.dataset.tavernFile;
            if (pictures.get(path)) { image.src = pictures.get(path); return; }
            image.src = BLANK;
            if (!pictures.has(path)) { pictures.set(path, ''); host.file(path); }
        };
        const onFile = (path, blob) => {
            if (!pictures.has(path)) return;
            if (pictures.get(path)) URL.revokeObjectURL(pictures.get(path));
            const url = URL.createObjectURL(blob);
            pictures.set(path, url);
            for (const image of container?.querySelectorAll('img[data-tavern-file]') || []) if (image.dataset.tavernFile === path) image.src = url;
        };

        // 脚本交回来的内容和别的消息一样要过滤：不许带可执行的代码，界面只认软件自己登记过的。
        const clean = (html, source) => {
            const body = window.DOMPurify.sanitize(renderer.guardStyles(html), { RETURN_DOM_FRAGMENT: true, FORCE_BODY: true, ADD_TAGS: ['iframe', 'style'], ADD_ATTR: ['target', 'allow', 'allowfullscreen', 'scrolling', 'frameborder', 'data-tavern-page'], FORBID_TAGS: ['script', 'base', 'meta', 'link', 'object', 'embed', 'form'] });
            const known = renderer.guardStyles(source);
            for (const style of body.querySelectorAll('style')) if (!known.includes(style.textContent.slice(0, 200))) style.remove();
            for (const frame of body.querySelectorAll('iframe')) {
                frame.removeAttribute('srcdoc');
                if (frame.dataset.tavernPage) { const url = host.pageAddress(frame.dataset.tavernPage); if (url) frame.setAttribute('src', url); else frame.remove(); }
                else if (!frame.hasAttribute('data-rp-slot') && !source.includes(frame.getAttribute('src') || '\u0000')) frame.remove();
            }
            const holder = document.createElement('div');
            holder.append(body);
            return holder.innerHTML;
        };
        const bodyOf = row => row.querySelector('.message-content-wrapper > .markdown-body');
        const messageOf = row => app.getChat()[Number(row.dataset.chatIndex)];
        // 把某一楼换成脚本改过的样子。同一份内容只做一次；软件重新画过这一楼时再补上。
        const apply = row => {
            const body = bodyOf(row), message = body && messageOf(row), entry = message && entryOf(message);
            if (!entry?.final || app.isStreaming(message)) return;
            const mark = marks.get(body), turn = replyTurn(body);
            if (mark?.html === entry.final && mark.turn === turn && mark.first && mark.first === body.firstChild) return;
            const draft = document.createElement('template');
            draft.innerHTML = entry.final;
            for (const image of draft.content.querySelectorAll('img[data-tavern-file]')) picture(image);
            morph(contentOf(body), draft.content);
            resurface(body);
            marks.set(body, { first: body.firstChild, turn, html: entry.final });
        };
        const applyAll = () => { for (const frame of [...spread.keys()]) if (!frame.isConnected) release(frame); for (const row of container?.querySelectorAll('[data-chat-index]') || []) apply(row); observer.takeRecords(); };
        const accept = items => {
            const rows = new Map([...(container?.querySelectorAll('[data-chat-index]') || [])].map(row => [Vue.toRaw(messageOf(row)), row]));
            for (const { key, html } of items) {
                const message = host.messageOf(key), entry = message && entryOf(message);
                if (!entry || typeof html !== 'string') continue;
                entry.final = clean(html, entry.html || entry.source);
                const row = rows.get(Vue.toRaw(message));
                if (row) apply(row);
            }
            observer.takeRecords();
        };
        // 现在看得到的是哪几楼。窗口滑走的，镜像里也拿掉。
        let shown = '';
        const reportShown = () => {
            if (!host.active || !container) return;
            const keys = [...container.querySelectorAll('[data-chat-index]')].map(messageOf).filter(message => message && message.role !== 'system').map(host.keyOf), text = keys.join();
            if (text === shown) return;
            shown = text;
            host.paint([], keys);
        };
        const observer = new MutationObserver(() => { if (!host.active) return; applyAll(); reportShown(); });
        // 写完时正文不一定有变化，脚本在写的过程中改好的样子要在这时补上。
        Vue.watch(() => { const last = app.getChat().at(-1); return !!last && app.isStreaming(last); }, writing => { if (!writing && host.active) applyAll(); }, { flush: 'post' });
        Vue.watch(() => app.chatContainer.value, element => { observer.disconnect(); for (const frame of [...spread.keys()]) release(frame); container = element || null; if (element) observer.observe(element, { childList: true, characterData: true, subtree: true }); }, { immediate: true, flush: 'post' });

        /* ───────── 点击和输入 ───────── */
        const locate = target => {
            const body = target?.closest?.('.markdown-body'), row = body?.closest('[data-chat-index]');
            if (!row || !container?.contains(row) || bodyOf(row) !== body) return null;
            const message = messageOf(row), content = contentOf(body);
            if (!message || !content.contains(target) || content === target) return null;
            const numbered = target.closest('[data-tn]');
            if (numbered && content.contains(numbered)) return { key: host.keyOf(message), id: numbered.dataset.tn, tag: numbered.localName, node: numbered };
            return { key: host.keyOf(message), index: [...content.querySelectorAll('*')].indexOf(target), tag: target.localName, node: target };
        };
        const forward = kind => event => {
            if (!host.isReady) return;
            const place = locate(event.target);
            if (!place || place.tag === 'iframe') return;
            const { node, ...where } = place, field = /^(?:input|select|textarea)$/.test(node.localName);
            if (kind === 'click' && (field || node.localName === 'option')) return;
            if (kind === 'click' && node.closest('a')?.getAttribute('href')?.startsWith('#')) event.preventDefault();
            host.act({ ...where, kind, draft: app.getInput(), ...(field && kind !== 'click' ? (/^(?:checkbox|radio)$/.test(node.type) ? { checked: node.checked } : { value: node.value }) : {}) });
        };
        const listeners = ['click', 'input', 'change'].map(kind => [kind, forward(kind)]);
        for (const [kind, listener] of listeners) document.addEventListener(kind, listener);

        const clear = () => { shown = ''; setCss('', ''); setLook(null); for (const url of pictures.values()) if (url) URL.revokeObjectURL(url); pictures.clear(); };
        return { compose, setCss, setLook, accept, clear, reportShown, onFile };
    };

    window.RPTavernDisplay = Object.freeze({ create });
})();
