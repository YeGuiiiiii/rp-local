// 脚本存图片的地方，在 tavern/root.html 里用。
// 酒馆把图片存进服务器的 /user/images，脚本只记下地址。软件没有服务器，图片就存在本机，地址照旧；
// 页面里用到这种地址的图片，换成本机存的那一份来显示。
(() => {
    'use strict';

    const MINE = /^(?:https?:\/\/[^/]+)?\/?(user\/(?:images|files)\/[^?#]+)/, BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    const pathOf = url => { const match = MINE.exec(String(url || '')); if (!match) return ''; try { return '/' + decodeURIComponent(match[1]); } catch (_) { return '/' + match[1]; } };
    const safe = (text, fallback) => String(text || '').replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '_').slice(0, 120) || fallback;
    const create = ({ store, owner }) => {
        const urls = new Map();
        const keep = (path, blob) => { if (!urls.has(path)) urls.set(path, URL.createObjectURL(blob)); return urls.get(path); };
        const save = async ({ image, format = 'png', ch_name, filename } = {}) => {
            const text = String(image || '').replace(/^data:[^,]*,/, '');
            if (!text) throw new Error('没有图片内容');
            const bytes = Uint8Array.from(atob(text), letter => letter.charCodeAt(0)), type = /^jpe?g$/i.test(format) ? 'image/jpeg' : `image/${String(format).toLowerCase().replace(/[^a-z0-9+-]/g, '') || 'png'}`;
            const path = `/user/images/${safe(ch_name, '脚本')}/${safe(filename, 'image_' + Date.now())}.${safe(format, 'png')}`, blob = new Blob([bytes], { type });
            await store.setItem(path, { blob, owner: owner(), time: Date.now() });
            urls.delete(path); keep(path, blob);
            return path;
        };
        const read = async path => (await store.getItem(path).catch(() => null))?.blob || null;
        // 这一页里的图片：先记下原来的地址，再换成本机的。交还软件显示时按记下的地址找。
        const swap = image => {
            const path = pathOf(image.getAttribute('src'));
            if (!path) return;
            image.dataset.tavernFile = path;
            image.setAttribute('src', urls.get(path) || BLANK);
            if (!urls.has(path)) read(path).then(blob => { if (blob && image.dataset.tavernFile === path) image.setAttribute('src', keep(path, blob)); });
        };
        const watch = root => new MutationObserver(records => {
            for (const { type, target, addedNodes } of records) {
                if (type === 'attributes') { if (target.localName === 'img') swap(target); continue; }
                for (const node of addedNodes) if (node.nodeType === 1) { if (node.localName === 'img') swap(node); for (const image of node.querySelectorAll('img[src*="user/"]')) swap(image); }
            }
        }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
        return { save, read, watch, pathOf, urlOf: url => urls.get(pathOf(url)) || url };
    };

    window.RPTavernFiles = Object.freeze({ create, pathOf, BLANK });
})();
