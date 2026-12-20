(() => {
    if (window.parent === window) return;

    const origin = window.origin;
    const pageSize = 40;
    const modal = document.getElementById('modal-rp-library');
    const preview = document.getElementById('modal-imp-pv');
    const search = document.getElementById('rp-library-search');
    const status = document.getElementById('rp-library-status');
    const list = document.getElementById('rp-library-rows');
    const more = document.getElementById('rp-library-more');
    const retry = document.getElementById('rp-library-retry');
    const cancel = document.getElementById('rp-library-close');
    const entries = document.querySelectorAll('[data-rp-library-entry]');
    let cards = [];
    let visibleLimit = pageSize;
    let nextRequestId = 0;
    let pending = null;
    let returnFocus = null;

    const pickerOpen = () => modal.classList.contains('open');
    const paint = () => {
        const query = search.value.trim().toLowerCase();
        const matched = query ? cards.filter(card => (card.name + ' ' + card.summary).toLowerCase().includes(query)) : cards;
        const fragment = document.createDocumentFragment();
        for (const card of matched.slice(0, visibleLimit)) {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'btn btn-o rp-library-row';
            row.dataset.uuid = card.uuid;
            row.disabled = !!pending;
            const title = document.createElement('span');
            title.textContent = card.favorite ? '★ ' + card.name : card.name;
            row.appendChild(title);
            if (card.summary) {
                const summary = document.createElement('small');
                summary.textContent = card.summary;
                row.appendChild(summary);
            }
            fragment.appendChild(row);
        }
        list.replaceChildren(fragment);
        more.hidden = matched.length <= visibleLimit;
        more.disabled = !!pending;
        status.textContent = pending ? (pending.action === 'list' ? '正在读取角色卡列表…' : '正在读取这张角色卡…')
            : matched.length ? '共 ' + matched.length + ' 张，选一张预览'
                : query ? '没有符合搜索条件的角色卡' : '角色卡列表还没有卡片';
    };
    const clearPending = () => {
        if (pending) clearTimeout(pending.timer);
        pending = null;
        search.disabled = false;
        more.disabled = false;
        list.removeAttribute('aria-busy');
    };
    const fail = (action, message) => {
        clearPending();
        if (!pickerOpen()) return;
        paint();
        status.textContent = message;
        retry.hidden = action !== 'list';
    };
    const request = (action, uuid) => {
        if (pending) return;
        retry.hidden = true;
        const requestId = ++nextRequestId;
        pending = { requestId, action, timer: setTimeout(() => fail(action, '读取超时，请重试。'), 20000) };
        if (action === 'list') paint();
        else {
            // Keep the chosen row mounted while the card body loads, so focus and scroll do not jump.
            status.textContent = '正在读取这张角色卡…';
            list.setAttribute('aria-busy', 'true');
            search.disabled = true;
            more.disabled = true;
        }
        window.parent.postMessage({ type: 'RPHUB_ZILIN_LIBRARY_REQUEST', requestId, action, uuid }, origin === 'null' ? '*' : origin);
    };
    const closePicker = (restoreFocus = true) => {
        clearPending();
        closeModal(modal.id);
        if (restoreFocus) returnFocus?.focus({ preventScroll: true });
    };
    const openPicker = (refresh, opener) => {
        if (!S.loaded || S.gen.active) { toast('工坊忙，请稍后再导入', 'info'); return; }
        if (refresh) {
            clearPending();
            returnFocus = opener;
            cards = [];
            visibleLimit = pageSize;
            search.value = '';
        }
        openModal(modal.id);
        if (refresh) request('list');
        else paint();
        if (matchMedia('(pointer: fine)').matches) search.focus({ preventScroll: true });
        else cancel.focus({ preventScroll: true });
    };
    const back = () => {
        if (pickerOpen()) { closePicker(); return true; }
        if (!preview.classList.contains('open') || preview.dataset.rpLibraryCopy !== '1') return false;
        closeModal(preview.id);
        openPicker(false);
        return true;
    };

    for (const entry of entries) entry.addEventListener('click', () => openPicker(true, entry));
    cancel.addEventListener('click', () => closePicker());
    modal.addEventListener('click', event => { if (event.target === modal) closePicker(); });
    retry.addEventListener('click', () => request('list'));
    search.addEventListener('input', () => { visibleLimit = pageSize; paint(); });
    more.addEventListener('click', () => { visibleLimit += pageSize; paint(); });
    list.addEventListener('click', event => {
        const row = event.target.closest('button[data-uuid]');
        if (row && !row.disabled) request('read', row.dataset.uuid);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && back()) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);

    window.addEventListener('message', event => {
        if (event.source !== window.parent || event.origin !== origin) return;
        const result = event.data;
        if (result?.type === 'RPHUB_ZILIN_LIBRARY_READY') {
            for (const entry of entries) entry.hidden = false;
            return;
        }
        if (result?.type !== 'RPHUB_ZILIN_LIBRARY_RESULT' || !pickerOpen() || !pending || pending.requestId !== result.requestId) return;
        const { action } = pending;
        if (result.error) { fail(action, result.error); return; }
        clearPending();
        if (action === 'list') { cards = Array.isArray(result.cards) ? result.cards : []; paint(); return; }
        try {
            const data = JSON.parse(result.cardJson).data;
            if (!data) throw new Error('角色卡数据为空');
            showImportedCardPreview(data, result.avatar, () => openPicker(false));
            closePicker(false);
        } catch (error) {
            console.error('Zilin library card preview failed:', error);
            fail(action, '这张角色卡无法预览，请重试。');
        }
    });
    window.RPZilinLibraryImport = Object.freeze({ back });
})();
