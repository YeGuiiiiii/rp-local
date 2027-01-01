// 酒馆聊天页的镜像，在 tavern/root.html 里用。
// 聊天显示在软件自己的页面里，脚本却习惯直接找 #chat .mes .mes_text。这里按酒馆的结构摆一份同样内容的楼层给它们，
// 它们加的样式、改的内容整理好交还软件去显示；玩家在消息里的点击再由软件转回到这里对应的元素上。
(() => {
    'use strict';

    const { _ } = window;
    // 酒馆会给消息里的类名加上这个前缀，脚本两种写法都有人用，所以两个名字都留着，交还时去掉多出来的。
    const PREFIX = 'custom-';
    const SHELL = `<div class="mes"><div class="for_checkbox"></div><div class="mesAvatarWrapper"><div class="avatar"><img alt=""></div><div class="mesIDDisplay"></div><div class="mes_timer"></div><div class="tokenCounterDisplay"></div></div>
        <div class="swipe_left"></div><div class="mes_block"><div class="ch_name flex-container justifySpaceBetween"><div class="flex-container flex1 alignitemscenter"><div class="flex-container alignItemsBaseline"><span class="name_text"></span></div><small class="timestamp"></small></div>
        <div class="mes_buttons"><div class="extraMesButtons"></div><div class="mes_button mes_edit"></div></div></div><details class="mes_reasoning_details" hidden></details><div class="mes_text"></div><div class="mes_media_wrapper"></div><div class="mes_img_container"></div><div class="mes_file_container"></div><div class="mes_bias"></div></div>
        <div class="flex-container swipeRightBlock"><div class="swipe_right"></div><div class="swipes-counter"></div></div></div>`;

    const create = ({ chat, rowsByKey, post, windowOf, avatars }) => {
        const root = document.getElementById('chat'), entries = new Map(), byElement = new WeakMap(), pageHtml = new Map();

        /* ───────── 摆楼层 ───────── */
        // 界面在软件那边的页面里运行，这里放一个空框顶着位置，脚本取它的窗口时给真正在跑的那个。
        // 换掉它的整页内容（srcdoc）时，正在显示的那个也跟着换；卡片常这样把旧面板收成一行，点开再换回来。
        const slots = new WeakMap(), nativeSource = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'srcdoc'), nativeSet = Element.prototype.setAttribute;
        const rewrite = (slot, html) => { slot.html = html; slot.live()?.location.reload(); };
        Object.defineProperty(HTMLIFrameElement.prototype, 'srcdoc', {
            configurable: true, enumerable: true,
            get() { const slot = slots.get(this); return slot ? slot.html ?? pageHtml.get(slot.token) ?? '' : nativeSource.get.call(this); },
            set(value) { const slot = slots.get(this); if (slot) rewrite(slot, String(value ?? '')); else nativeSource.set.call(this, value); }
        });
        const attachFrame = (frame, entry, order) => {
            const live = () => windowOf(entry.key, order);
            slots.set(frame, { live, token: frame.dataset.tavernPage, html: null, height: '' });
            Object.defineProperties(frame, {
                contentWindow: { configurable: true, get: () => live() || null },
                contentDocument: { configurable: true, get: () => { try { return live()?.document || null; } catch (_) { return null; } } },
                setAttribute: { configurable: true, value(name, value) { if (String(name).toLowerCase() === 'srcdoc') this.srcdoc = value; else nativeSet.call(this, name, value); } }
            });
        };
        const frameOf = (key, order) => entries.get(key)?.text.querySelectorAll('iframe[data-tavern-page]')[order] || null;
        // 界面量出的高度也记到这里的框上，脚本读得到；它不算脚本的改动，交还时略过。
        const sized = (key, order, height) => {
            const frame = frameOf(key, order), slot = frame && slots.get(frame);
            if (!slot || frame.style.getPropertyPriority('height')) return;
            slot.height = height + 'px';
            if (frame.style.height !== slot.height) frame.style.height = slot.height;
        };
        const fill = (entry, html) => {
            const draft = document.createElement('template');
            draft.innerHTML = html;
            for (const node of draft.content.querySelectorAll('[class]')) for (const name of [...node.classList]) if (!name.startsWith(PREFIX)) node.classList.add(PREFIX + name);
            // 这一份没有声音和画面，别让它自己播放或再载入一遍外面的页面。
            for (const node of draft.content.querySelectorAll('audio[autoplay],video[autoplay]')) { node.removeAttribute('autoplay'); node.setAttribute('data-tavern-autoplay', ''); }
            for (const frame of draft.content.querySelectorAll('iframe')) {
                const src = frame.getAttribute('src');
                frame.removeAttribute('src'); frame.removeAttribute('srcdoc');
                if (src) frame.setAttribute('data-tavern-src', src);
            }
            entry.text.replaceChildren(draft.content);
            [...entry.text.querySelectorAll('iframe[data-tavern-page]')].forEach((frame, order) => attachFrame(frame, entry, order));
            entry.sent = serialise(entry); entry.nodes = null;
        };
        const describe = (entry, row, floor) => {
            const { mes } = entry, last = floor === chat.length - 1;
            for (const [name, value] of Object.entries({ mesid: floor, ch_name: row.name ?? '', is_user: !!row.is_user, is_system: !!row.is_system, swipeid: row.swipe_id ?? 0 })) if (mes.getAttribute(name) !== String(value)) mes.setAttribute(name, value);
            if (mes.classList.contains('last_mes') !== last) mes.classList.toggle('last_mes', last);
            const write = (selector, text) => { const node = mes.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; };
            write('.name_text', String(row.name ?? '')); write('.mesIDDisplay', '#' + floor);
            const image = mes.querySelector('.avatar img'), url = avatars()[row.is_user ? 'user' : 'char'] || '';
            if (image && url && image.getAttribute('src') !== url) image.setAttribute('src', url);
        };
        // 楼层增减、挪动后重新编号，顺序也跟着聊天走。
        const arrange = () => {
            const list = [];
            for (const [key, entry] of entries) {
                const row = rowsByKey.get(key), floor = row ? chat.indexOf(row) : -1;
                if (floor < 0) { entry.mes.remove(); entries.delete(key); } else list.push({ entry, row, floor });
            }
            list.sort((a, b) => a.floor - b.floor);
            let cursor = root.firstElementChild;
            for (const { entry, row, floor } of list) {
                describe(entry, row, floor);
                if (entry.mes === cursor) cursor = cursor.nextElementSibling;
                else root.insertBefore(entry.mes, cursor);
            }
        };
        const paint = ({ items = [], shown = null, pages = {} }) => {
            for (const [token, html] of Object.entries(pages)) pageHtml.set(token, html);
            for (const { key, stamp, html } of items) {
                if (!rowsByKey.has(key)) continue;
                let entry = entries.get(key);
                // 同一份内容可能从两条路送到，只摆一次，不然会盖掉脚本刚做的改动。
                if (entry && stamp !== undefined && entry.stamp === stamp) continue;
                if (!entry) {
                    const holder = document.createElement('div');
                    holder.innerHTML = SHELL;
                    const mes = holder.firstElementChild;
                    entry = { key, mes, text: mes.querySelector('.mes_text'), sent: '', nodes: null };
                    entries.set(key, entry); byElement.set(mes, entry);
                }
                entry.stamp = stamp;
                fill(entry, html);
            }
            if (shown) { const keep = new Set(shown); for (const [key, entry] of entries) if (!keep.has(key)) { entry.mes.remove(); entries.delete(key); } }
            arrange();
        };

        /* ───────── 把脚本的改动交还软件 ───────── */
        const serialise = (entry, numbered = false) => {
            const copy = entry.text.cloneNode(true), pages = [...entry.text.querySelectorAll('iframe[data-tavern-page]')];
            // 界面的框只交还样子，脚本记在它身上的资料不用送过去。
            [...copy.querySelectorAll('iframe[data-tavern-page]')].forEach((frame, order) => {
                for (const { name } of [...frame.attributes]) if (/^data-(?!tavern-(?:page|src)$)/.test(name)) frame.removeAttribute(name);
                if (frame.style.height && frame.style.height === slots.get(pages[order])?.height) frame.style.height = 'auto';
            });
            [...copy.querySelectorAll('*')].forEach((node, index) => {
                if (node.classList.length) {
                    for (const name of [...node.classList]) if (name.startsWith(PREFIX) && node.classList.contains(name.slice(PREFIX.length))) node.classList.remove(name);
                    if (!node.classList.length) node.removeAttribute('class');
                }
                if (node.hasAttribute('data-tavern-autoplay')) { node.removeAttribute('data-tavern-autoplay'); node.setAttribute('autoplay', ''); }
                if (node.localName === 'iframe' && node.hasAttribute('data-tavern-src')) { node.setAttribute('src', node.getAttribute('data-tavern-src')); node.removeAttribute('data-tavern-src'); }
                if (numbered) node.setAttribute('data-tn', index.toString(36));
            });
            return copy.innerHTML;
        };
        const dirty = new Set();
        const report = _.debounce(() => {
            const items = [];
            for (const entry of dirty) {
                if (entries.get(entry.key) !== entry) continue;
                const now = serialise(entry);
                if (now === entry.sent) continue;
                entry.sent = now; entry.nodes = [...entry.text.querySelectorAll('*')];
                items.push({ key: entry.key, html: serialise(entry, true) });
            }
            dirty.clear();
            if (items.length) post({ type: 'rows', items });
        }, 30, { maxWait: 150 });
        new MutationObserver(records => {
            for (const { target } of records) {
                const element = target.nodeType === 1 ? target : target.parentElement, text = element?.closest('.mes_text'), entry = text && byElement.get(text.closest('.mes'));
                if (entry && entry.text === text) dirty.add(entry);
            }
            if (dirty.size) report();
        }).observe(root, { childList: true, subtree: true, attributes: true, characterData: true });

        /* ───────── 样式 ───────── */
        // 选择器换成软件那边的结构：聊天容器去掉，楼层是气泡，正文是 .markdown-body。
        const rename = selector => selector
            .replace(/#chat(?![\w-])\s*(?:>\s*)?/g, '')
            .replace(/\.mes_text(?![\w-])/g, '.markdown-body').replace(/\.mes_block(?![\w-])/g, '.message-content-wrapper')
            .replace(/\.mes\[is_user=(["']?)true\1\]/g, '.msg-bubble-glass.msg-bubble--self').replace(/\.mes\[is_user=(["']?)false\1\]/g, '.msg-bubble-glass:not(.msg-bubble--self)')
            .replace(/\.mes(?![\w-])/g, '.msg-bubble-glass').replace(/\.custom-(?=[\w\u0080-\uffff-])/g, '.')
            .replace(/(^|[\s,(>+~])(?:html|body)((?:\.[\w\u0080-\uffff-]+)+)/g, (_whole, lead, names) => lead + 'html' + names.slice(1).split('.').map(name => `[data-tavern-class~="${name}"]`).join(''));
        const splitList = text => {
            const parts = [];
            let depth = 0, start = 0;
            for (let index = 0; index < text.length; index++) { const char = text[index]; if (char === '(' || char === '[') depth++; else if (char === ')' || char === ']') depth--; else if (char === ',' && !depth) { parts.push(text.slice(start, index)); start = index + 1; } }
            parts.push(text.slice(start));
            return parts;
        };
        const own = new Set(document.querySelectorAll('style'));
        const sheetText = node => { try { return [...node.sheet.cssRules].map(rule => rule.cssText).join('\n'); } catch (_) { return node.textContent || ''; } };
        const remote = new Map();
        // 外链的样式表读成文字，里面的相对地址补全。读不到就算了，不影响别的。
        const fetchSheet = href => {
            if (remote.has(href)) return remote.get(href);
            remote.set(href, '');
            fetch(href).then(response => response.ok ? response.text() : '').then(text => {
                remote.set(href, text.replace(/url\(\s*(['"]?)(?!data:|https?:|#)([^'")]+)\1\s*\)/g, (_whole, _quote, url) => `url("${new URL(url, href)}")`));
                if (text) styles();
            }).catch(() => {});
            return '';
        };
        const convert = text => {
            const sheet = new CSSStyleSheet(), fonts = [], rules = [];
            try { sheet.replaceSync(text); } catch (_) { return { css: '', fonts: '' }; }
            // 带编号的选择器多半是脚本自己的悬浮面板，和聊天无关，不搬过去。
            const inChat = selector => (selector.match(/#[\w\u0080-\uffff-]+/g) || []).every(id => root.querySelector(id) !== null);
            const walk = group => {
                for (let index = group.cssRules.length - 1; index >= 0; index--) {
                    const rule = group.cssRules[index];
                    if (rule.selectorText !== undefined) {
                        const kept = splitList(rename(rule.selectorText)).filter(selector => selector.trim() && inChat(selector));
                        if (!kept.length) { group.deleteRule(index); continue; }
                        rule.selectorText = kept.join(', ');
                    } else if (rule.cssRules && rule.deleteRule) { walk(rule); if (!rule.cssRules.length && !(rule instanceof CSSKeyframesRule)) group.deleteRule(index); }
                }
            };
            walk(sheet);
            for (const rule of sheet.cssRules) (rule instanceof CSSFontFaceRule ? fonts : rules).push(rule.cssText);
            return { css: rules.join('\n'), fonts: fonts.join('\n') };
        };
        let sentCss = '';
        const styles = _.debounce(() => {
            const texts = [...document.querySelectorAll('style,link[rel~="stylesheet"]')].filter(node => !own.has(node) && !node.closest('.mes_text') && !node.disabled).map(node => node.localName === 'link' ? fetchSheet(node.href) : sheetText(node));
            for (const sheet of document.adoptedStyleSheets || []) texts.push([...sheet.cssRules].map(rule => rule.cssText).join('\n'));
            const { css, fonts } = convert(texts.filter(Boolean).join('\n')), key = css + '\u0000' + fonts;
            if (key === sentCss) return;
            sentCss = key;
            post({ type: 'css', css, fonts });
        }, 50, { maxWait: 250 });
        const isStyle = node => node.nodeType === 1 && (/^(?:style|link)$/.test(node.localName) || node.querySelector?.('style,link'));
        const watchStyles = new MutationObserver(records => { if (records.some(({ target, addedNodes, removedNodes }) => (target.nodeType === 3 ? target.parentElement : target)?.localName === 'style' || [...addedNodes, ...removedNodes].some(isStyle))) styles(); });
        watchStyles.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'href', 'media'] });
        watchStyles.observe(document.body, { childList: true });

        /* ───────── 整页的开关：脚本常在 html、body 上挂属性、类名和颜色变量 ───────── */
        let sentPage = '{}';
        const reportPage = _.debounce(() => {
            const attrs = {}, vars = {}, names = [];
            for (const node of [document.documentElement, document.body]) {
                for (const { name, value } of node.attributes) if (name.startsWith('data-')) attrs[name] = value;
                names.push(...node.classList);
                for (const name of node.style) if (name.startsWith('--')) vars[name] = node.style.getPropertyValue(name);
            }
            const page = { attrs, vars, names: [...new Set(names)].join(' ') }, text = JSON.stringify(page);
            if (text === sentPage) return;
            sentPage = text;
            post({ type: 'look', page });
        }, 40);
        const watchPage = new MutationObserver(reportPage);
        for (const node of [document.documentElement, document.body]) watchPage.observe(node, { attributes: true });

        /* ───────── 玩家在消息里的操作 ───────── */
        // 这里的点击只为让脚本知道，链接和表单不能真的把这一页带走。
        root.addEventListener('click', event => { if (event.target.closest?.('a[href],area[href],button[type="submit"],input[type="submit"]')) event.preventDefault(); }, true);
        root.addEventListener('submit', event => event.preventDefault(), true);
        const act = ({ key, kind, id, index, tag, value, checked }) => {
            const entry = entries.get(key);
            if (!entry) return;
            const node = id !== undefined && entry.nodes ? entry.nodes[parseInt(id, 36)] : entry.text.querySelectorAll('*')[index];
            if (!node?.isConnected || node.localName !== tag) return;
            if (kind === 'click') { node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); return; }
            if (checked !== undefined) node.checked = checked;
            if (value !== undefined) node.value = value;
            node.dispatchEvent(new Event(kind, { bubbles: true }));
        };
        return {
            paint, arrange, act, frameOf, sized, rewritten: (key, order) => slots.get(frameOf(key, order))?.html ?? null,
            flush: () => { styles.flush(); reportPage.flush(); report.flush(); }, start: () => { styles(); reportPage(); }
        };
    };

    window.RPTavernChatPage = Object.freeze({ create });
})();
