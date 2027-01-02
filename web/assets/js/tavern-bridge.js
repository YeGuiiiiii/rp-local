// 酒馆脚本与软件主体之间的接线：什么时候运行、脚本能看到哪些内容、它的改动怎样落到聊天、世界书和预设上。
// 主程序把需要的状态和函数传进来；没有用到酒馆脚本的卡和预设，这里什么都不做。
(() => {
    'use strict';

    const { RPTavern, RPTavernPreset, RPTavernHost, RPTavernMarkdown } = window;
    const ALLOW_KEY = 'rp-tavern-allow', OFF_KEY = 'rp-tavern-script-off', SETTINGS_KEY = 'rp-tavern-settings', META_PREFIX = 'rp-tavern-meta::', CARD_VARS_PREFIX = 'rp-tavern-cardvars::', DATA_PREFIX = 'rp-tavern-scriptdata::';
    const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
    const list = value => Array.isArray(value) ? value : [];
    const readJson = key => { try { const value = JSON.parse(localStorage.getItem(key) || '{}'); return isObject(value) ? value : {}; } catch (_) { return {}; } };
    const writeJson = (key, value) => {
        const text = JSON.stringify(value ?? {});
        try { if (text === '{}') localStorage.removeItem(key); else if (localStorage.getItem(key) !== text) localStorage.setItem(key, text); return true; }
        catch (error) { console.warn('[酒馆脚本] 没有存下来：', key, error.message); return false; }
    };
    const TEMPLATE = /<%(?!%)[\s\S]*?%>/, TEMPLATE_BLOCKS = /<%(?![%])([\s\S]*?)(?<!%)%>/g;
    const SPECIAL_TITLE = /\[(?:GENERATE|RENDER):|\[InitialVariables\]|\[Preprocessing\]|@INJECT/;
    const VARIABLE_MACRO = /\{\{(?:get|format)_(?:message|chat|character|preset|global)_variable/;

    // 卡里的脚本可能放在文件夹里，也可能是旧写法；没有编号的按位置给一个固定编号，脚本自己的存档才对得上。
    const scriptsOf = (extensions, source, owner) => RPTavern.helperScripts(extensions).map((item, index) => {
        const script = isObject(item?.value) ? item.value : item;
        if (!isObject(script) || typeof script.content !== 'string') return null;
        const id = String(script.id || `${source}-${index}`);
        return {
            key: `${owner}/${id}`, id, source, name: String(script.name || `脚本 ${index + 1}`).replace(/["<>]/g, ''), content: script.content, info: String(script.info || ''), enabled: script.enabled !== false,
            button: isObject(script.button) ? { enabled: script.button.enabled !== false, buttons: list(script.button.buttons) } : { enabled: true, buttons: list(script.buttons) }, data: isObject(script.data) ? script.data : {}
        };
    }).filter(Boolean);
    // 角色卡世界书的写法换成酒馆世界书文件的写法，脚本认的是后一种。
    const toRawEntry = (entry, index) => {
        const item = RPTavern.exportEntry(entry, index), extra = item.extensions || {};
        return {
            uid: entry.tavern?.uid ?? index, key: item.keys || [], keysecondary: item.secondary_keys || [], comment: item.comment || '', content: item.content || '', constant: !!item.constant, vectorized: !!extra.vectorized, selective: item.selective !== false,
            selectiveLogic: extra.selectiveLogic ?? 0, addMemo: true, order: item.insertion_order ?? 100, position: extra.position ?? (item.position === 'before_char' ? 0 : 1), disable: item.enabled === false, excludeRecursion: !!extra.exclude_recursion, preventRecursion: !!extra.prevent_recursion,
            delayUntilRecursion: extra.delay_until_recursion ?? false, probability: extra.probability ?? 100, useProbability: extra.useProbability ?? true, depth: extra.depth ?? 4, group: extra.group ?? '', groupOverride: !!extra.group_override, groupWeight: extra.group_weight ?? 100,
            scanDepth: extra.scan_depth ?? null, caseSensitive: extra.case_sensitive ?? null, matchWholeWords: extra.match_whole_words ?? null, useGroupScoring: extra.use_group_scoring ?? null, automationId: extra.automation_id ?? '', role: extra.role ?? 0,
            sticky: extra.sticky ?? 0, cooldown: extra.cooldown ?? 0, delay: extra.delay ?? 0, displayIndex: extra.display_index ?? index
        };
    };

    const create = app => {
        // 脚本的数据存不下时要让玩家知道，每次打开只提醒一次。
        let warned = false;
        const warnUnsaved = saved => { if (saved || warned) return; warned = true; app.showToast('脚本要存的数据太大，这台设备放不下，刚才的没有存下来。可以在「编辑角色 › 酒馆」里关掉用不到的脚本。', 'error', 9000); };
        const save = (key, value) => warnUnsaved(writeJson(key, value));
        const { Vue, settings, user, currentCharacter, chatHistory, worldInfo, regexScripts, presets, activeTavernPreset, tavernPresets } = app;
        const allow = Vue.ref(readJson(ALLOW_KEY)), disabled = Vue.ref(readJson(OFF_KEY)), buttons = Vue.ref([]), logs = Vue.ref([]), status = Vue.ref('off');
        const card = Vue.computed(() => currentCharacter.value?.tavern ? currentCharacter.value : null);
        const bookEntries = Vue.computed(() => card.value ? worldInfo.value.filter(entry => entry.tavern && entry.scope !== 'global') : []);
        const bookName = Vue.computed(() => card.value ? card.value.tavern.bookName || card.value.name : '');
        const cardScripts = Vue.computed(() => card.value ? scriptsOf(card.value.tavern.extensions, 'character', 'card:' + card.value.uuid) : []);
        const presetScripts = Vue.computed(() => { const preset = activeTavernPreset.value; return preset ? scriptsOf(preset.record.raw?.extensions, 'preset', 'preset:' + preset.name) : []; });
        const special = Vue.computed(() => bookEntries.value.filter(entry => SPECIAL_TITLE.test(entry.comment || '') || String(entry.content || '').startsWith('@@')));
        const cardTemplates = Vue.computed(() => bookEntries.value.filter(entry => entry.enabled !== false && String(entry.content || '').includes('<%') && TEMPLATE.test(entry.content)).length);
        const presetTemplates = Vue.computed(() => (activeTavernPreset.value?.entries || []).filter(entry => entry.enabled !== false && TEMPLATE.test(entry.content || '')).length);
        // 卡片界面里有代码，也要放进酒馆环境里显示，按钮和变量才能用。
        const cardPages = Vue.computed(() => {
            if (!card.value) return false;
            const scripted = /<script\b|\bon(?:click|change|input|load)\s*=/i;
            return regexScripts.value.some(script => script.tavern && script.scope !== 'global' && script.enabled !== false && scripted.test(script.replacement ?? script.replaceString ?? ''))
                || RPTavern.greetings(card.value).some(text => scripted.test(text));
        });
        const presetPages = Vue.computed(() => RPTavernPreset.hasScriptedPages(activeTavernPreset.value?.record));
        const needs = Vue.computed(() => ({ card: cardScripts.value.length > 0 || cardTemplates.value > 0 || special.value.length > 0 || cardPages.value, preset: presetScripts.value.length > 0 || presetTemplates.value > 0 || presetPages.value }));
        const cardKey = () => 'card:' + card.value?.uuid, presetKey = () => 'preset:' + activeTavernPreset.value?.name;
        const allowed = Vue.computed(() => ({ card: !!card.value && allow.value[cardKey()] === true, preset: !!activeTavernPreset.value && allow.value[presetKey()] === true }));
        const wanted = Vue.computed(() => (needs.value.card && allowed.value.card) || (needs.value.preset && allowed.value.preset));
        const activeScripts = () => [...(allowed.value.preset ? presetScripts.value : []), ...(allowed.value.card ? cardScripts.value : [])].map(script => ({ ...script, enabled: script.enabled && disabled.value[script.key] !== true, data: { ...script.data, ...readJson(DATA_PREFIX + script.key) } }));
        const setAllowed = (kind, value) => { const key = kind === 'card' ? cardKey() : presetKey(); allow.value = { ...allow.value, [key]: value }; writeJson(ALLOW_KEY, allow.value); };
        const setScriptEnabled = (script, value) => { const next = { ...disabled.value }; if (value) delete next[script.key]; else next[script.key] = true; disabled.value = next; writeJson(OFF_KEY, next); };
        const addLog = entry => { logs.value = [...logs.value.slice(-49), { level: entry.level || 'info', where: String(entry.where || ''), text: String(entry.text || ''), time: Date.now() }]; };

        /* ───────── 给脚本看的内容 ───────── */
        const avatarUrl = value => typeof value === 'string' && value.length < 200000 ? value : '';
        const rowOptions = () => ({ userName: user.name || '', charName: currentCharacter.value?.name || '', greetings: card.value ? RPTavern.greetings(card.value) : [] });
        const cardRegexes = () => regexScripts.value.filter(script => script.tavern && script.scope !== 'global').map(RPTavern.exportRegex);
        const tavernCharacter = () => {
            const source = currentCharacter.value;
            if (!source) return null;
            const exported = RPTavern.exportCard({ ...Vue.toRaw(source), worldInfo: [], regexScripts: [] }), data = exported.data;
            delete data.character_book;
            data.extensions = { ...data.extensions, world: bookName.value, regex_scripts: cardRegexes() };
            return { shallow: false, name: source.name, avatar: `${source.name}.png`, chat: app.getScope(), create_date: '', talkativeness: '0.5', fav: false, description: data.description, personality: data.personality, scenario: data.scenario, first_mes: data.first_mes, mes_example: data.mes_example, creatorcomment: data.creator_notes, tags: data.tags || [], spec: exported.spec, spec_version: exported.spec_version, data, json_data: '' };
        };
        const presetRaw = () => { const preset = activeTavernPreset.value; return preset ? RPTavernPreset.exportPreset(preset.record, preset.entries) : null; };
        const values = () => {
            const preset = activeTavernPreset.value, sampler = preset ? RPTavernPreset.sampler(preset.record) : null;
            return {
                chatId: app.getScope(), owner: cardKey(), userName: user.name || '', persona: [user.description, user.preferences].filter(text => String(text || '').trim()).join('\n'), userAvatar: avatarUrl(user.avatar), charAvatar: avatarUrl(currentCharacter.value?.avatar), character: tavernCharacter(), savesFiles: !!window.AndroidBridge?.isNativeApp?.(),
                bookName: bookName.value, bookNames: bookName.value ? [bookName.value] : [], regexes: { character: cardRegexes(), global: [] }, presetRegexOn: !!preset && preset.record.useRegex !== false, characterVars: readJson(CARD_VARS_PREFIX + cardKey()), presetVars: preset ? readJson(CARD_VARS_PREFIX + presetKey()) : {},
                preset: presetRaw(), presetName: preset?.name || '软件自带预设', presetNames: Object.keys(tavernPresets.value), scripts: activeScripts(), special: special.value.map(toRawEntry), model: settings.model || '', generating: app.isGenerating.value, maxTokens: sampler?.extra?.max_tokens || 0,
                chatSettings: { temp_openai: sampler?.temperature ?? settings.temperature }
            };
        };
        // 脚本那边已经知道的预设是什么样。之后两边都只传变了的条目，几 MB 的预设不用来回搬。
        let presetKnown = null;
        const rememberPreset = () => { presetKnown = activeTavernPreset.value ? RPTavernPreset.outlineEntries(activeTavernPreset.value.entries) : null; };
        const bootMeta = () => ({ ...readJson(META_PREFIX + app.getScope()), variables: app.readChatVars() });
        const bootSettings = () => ({ ...readJson(SETTINGS_KEY), variables: { global: app.readGlobalVars() } });
        const bootState = () => {
            rememberPreset();
            return { meta: bootMeta(), settings: bootSettings(), values: JSON.parse(JSON.stringify(values())) };
        };

        /* ───────── 收下脚本的改动 ───────── */
        const applyChat = ({ rows, order, byKey }) => {
            const created = new Map(), live = new Map(chatHistory.value.map(message => [Vue.toRaw(message), message]));
            for (const { key, message, row } of rows) {
                if (!message) {
                    if (typeof row.mes !== 'string') continue;
                    const next = { id: app.generateUUID(), role: row.is_user ? 'user' : 'assistant', name: String(row.name || ''), content: row.mes, isSelf: !!row.is_user, shouldAnimate: false, skipReveal: true, ...(row.is_user ? { avatar: user.avatar } : {}) };
                    if (Array.isArray(row.variables)) next.tavernVars = Vue.markRaw(row.variables);
                    if (isObject(row.extra) && Object.keys(row.extra).length) next.tavernExtra = Vue.markRaw(row.extra);
                    if (row.is_system) next.tavernHidden = true;
                    created.set(key, next);
                    continue;
                }
                const target = live.get(Vue.toRaw(message)) || message;
                if (typeof row.mes === 'string' && row.mes !== target.content) { target.content = row.mes; delete target.styleFilterHits; }
                if (typeof row.name === 'string') target.name = row.name;
                if ('is_system' in row) { if (row.is_system) target.tavernHidden = true; else delete target.tavernHidden; }
                if (Array.isArray(row.variables)) target.tavernVars = Vue.markRaw(row.variables);
                if (isObject(row.extra)) { if (Object.keys(row.extra).length) target.tavernExtra = Vue.markRaw(row.extra); else delete target.tavernExtra; }
                // 开场白的几页就是酒馆的几个版本，脚本翻页等于换开场白。
                if (Number.isInteger(row.swipe_id) && target.greeting >= 0) target.greeting = row.swipe_id;
            }
            if (order) {
                const all = new Map([...byKey, ...created]), rowSet = new Set([...byKey.values()].map(Vue.toRaw)), next = order.map(key => all.get(key)).filter(Boolean);
                const current = chatHistory.value.filter(message => rowSet.has(Vue.toRaw(message)));
                const changed = next.length !== current.length || next.some((message, index) => Vue.toRaw(message) !== Vue.toRaw(current[index]));
                // 聊天不能被脚本清空，那多半是它读到了不完整的内容。
                if (changed && next.length) chatHistory.value = next.map(message => live.get(Vue.toRaw(message)) || message);
            }
            if (rows.length || order) app.scheduleSave();
            return created;
        };
        const refresh = async floors => {
            const blocks = () => [...document.querySelectorAll('[data-chat-index]')], rows = host.rowsOf(chatHistory.value);
            const chosen = Array.isArray(floors) ? floors.map(floor => rows[floor]).filter(Boolean) : null, targets = chosen && new Set(chosen.map(message => chatHistory.value.indexOf(message)));
            const before = blocks().filter(block => !targets || targets.has(Number(block.dataset.chatIndex))).flatMap(block => [...block.querySelectorAll('iframe[data-tavern-page]')]);
            if (chosen) chosen.forEach(message => { displayCache.delete(Vue.toRaw(message)); redrawOne(Vue.toRaw(message)); });
            else redraw();
            await Vue.nextTick(); await Vue.nextTick();
            // 正文没变的界面不会自己重载，变量却可能变了，让它重新读一次。
            for (const frame of before) if (frame.isConnected) frame.src = frame.src;
        };
        const normalizeEntry = (raw, old) => {
            // 助手的条目接口只返回部分字段。按 UID 补回未暴露的触发条件、出口和作者扩展。
            const previous = old?.tavern;
            const entry = RPTavern.convertEntry({ ...previous, ...raw, extensions: { ...previous?.extra, ...raw.extensions } });
            return app.normalizeWorldInfoEntry({ ...entry, scope: 'character', ...(old?.id ? { id: old.id } : {}) });
        };
        const checkBook = name => { if (!card.value || (name && name !== bookName.value)) throw new Error(`没有找到世界书「${name}」`); };
        const actions = {
            getChat: () => chatHistory.value, rowOptions, bootState, applyChat, refresh,
            // 这个位置底下是不是聊天内容，不是输入栏、顶栏一类的。
            overChat: (x, y) => { const node = document.elementsFromPoint(x, y).find(item => !item.classList.contains('tavern-root-frame')); return !node || !!app.chatContainer.value?.contains(node); },
            onRows: items => display.accept(items), onCss: (css, fonts) => display.setCss(css, fonts), onLook: page => display.setLook(page), onFile: (path, blob) => display.onFile(path, blob),
            // 脚本要在“已显示”事件里看得到这一楼，所以不等界面画出来，先按现在的内容算一份给它。
            body: floor => { const message = host.rowsOf(chatHistory.value)[floor]; if (!message) return null; return paper(message, entryFor(message, app.renderBody(message))); },
            bodies: () => host.rowsOf(chatHistory.value).slice(-8).map(message => { return paper(message, entryFor(message, app.renderBody(message))); }),
            worldGet: name => { checkBook(name); return JSON.parse(JSON.stringify(bookEntries.value.map(toRawEntry))); },
            worldSet: (name, entries) => {
                checkBook(name);
                const old = new Map(bookEntries.value.map((entry, index) => [entry.tavern?.uid ?? index, entry]));
                worldInfo.value = [...worldInfo.value.filter(entry => !(entry.tavern && entry.scope !== 'global')), ...list(entries).filter(isObject).map(raw => normalizeEntry(raw, old.get(raw.uid)))];
                return app.saveCard();
            },
            regexSet: (kind, items) => {
                if (kind === 'character' && card.value) {
                    regexScripts.value = [...regexScripts.value.filter(script => !script.tavern || script.scope === 'global'), ...list(items).filter(isObject).map(raw => ({ ...RPTavern.convertRegex(raw), scope: 'character' }))];
                    return app.saveCard();
                } else if (kind !== 'global') throw new Error('没有可以改的正则');
            },
            presetSet: patch => {
                const group = activeTavernPreset.value;
                if (!group || !isObject(patch)) throw new Error('现在没有在用酒馆预设');
                const { record, entries } = RPTavernPreset.applyToEntries(group.record, group.entries, patch, group.name);
                if (!entries.length) throw new Error('不能把预设里的条目全部删掉');
                app.putPresetEntries(group.name, entries);
                if (record !== group.record) tavernPresets.value = { ...tavernPresets.value, [group.name]: { ...record, raw: Vue.markRaw(record.raw) } };
                rememberPreset();
                app.saveConfig();
            },
            presetUse: name => app.usePreset(String(name)),
            // 只拼不发：给脚本估算长度用。
            preview: async () => stripTemplates((await app.buildPrompt({})).messages).map(({ role, name, content, _from }) => ({ role, ...(name ? { name } : {}), content, _from })),
            setInput: app.setInput, scroll: app.scroll, send: app.send, trigger: app.trigger, regenerate: app.regenerate, extend: app.extend, stop: app.stop, generate: (kind, config) => generate(kind, config), model: (body, onDelta) => sendRouted(body, onDelta), stopGenerate: () => { for (const controller of controllers) controller.abort(); },
            format: text => app.renderMarkdown(String(text ?? ''), 'assistant'), copy: text => navigator.clipboard?.writeText(text).catch(() => {}),
            // 卡片导出的文件。名字去掉路径，免得写到别处去。
            saveFile: (blob, name) => app.saveFile(blob, String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-120) || '导出'),
            notice: (level, text, title) => app.showToast((title ? title + '：' : '') + text, ['success', 'warning', 'error'].includes(level) ? level : 'info', level === 'error' ? 6000 : 3500),
            onButtons: items => { buttons.value = items; }, onLog: addLog, onFailed: () => { status.value = 'failed'; redraw(); app.showToast('卡片的脚本没能载入，多半是网络问题。这次先按没有脚本来玩，重新打开这张卡会再试。', 'warning', 7000); }, onReady: () => { status.value = 'ready'; display.reportShown(); warmBook(); },
            getScope: app.getScope, saveMeta: (meta, scope = app.getScope()) => { const { variables, ...rest } = meta; warnUnsaved(app.writeChatVars(isObject(variables) ? variables : {}, scope)); save(META_PREFIX + scope, rest); },
            chatState: () => ({ meta: bootMeta(), values: { chatId: app.getScope() } }),
            newChat: async () => { if (!await app.newChat()) throw new Error('现在不能新开聊天，等这一轮写完再试'); await Vue.nextTick(); await changing; },
            saveSettings: saved => { const { variables, ...rest } = saved; warnUnsaved(app.writeGlobalVars(isObject(variables?.global) ? variables.global : {})); save(SETTINGS_KEY, rest); },
            saveVars: saved => { if (isObject(saved.character) && card.value) save(CARD_VARS_PREFIX + cardKey(), saved.character); if (isObject(saved.preset) && activeTavernPreset.value) save(CARD_VARS_PREFIX + presetKey(), saved.preset); },
            saveScriptData: items => { for (const { key, data } of items) save(DATA_PREFIX + key, isObject(data) ? data : {}); }
        };
        const host = RPTavernHost.create({ toRaw: Vue.toRaw, actions });

        /* ───────── 开关时机 ───────── */
        // 脚本是别人写的代码，第一次遇到时问一次。答复按卡片和预设分别记住，随时能改。
        const describe = kind => {
            const scripts = (kind === 'card' ? cardScripts : presetScripts).value.length, templates = (kind === 'card' ? cardTemplates : presetTemplates).value;
            const pages = kind === 'card' ? cardPages.value : presetPages.value;
            const parts = [scripts ? `${scripts} 个脚本` : '', templates ? `${templates} 条带模板语法的内容` : '', pages && !scripts ? '需要运行脚本的交互界面' : ''].filter(Boolean);
            return parts.length ? parts.join('、') : '需要运行的内容';
        };
        let asking = '';
        // 刚导入时软件自己也会问要不要自动生图，所以稍等一下再看能不能问，别让两个框叠在一起。
        const ask = async kind => {
            const key = kind === 'card' ? cardKey() : presetKey(), name = kind === 'card' ? card.value?.name : activeTavernPreset.value?.name;
            if (asking === key) return;
            asking = key;
            const isolated = new URL(RPTavernHost.guestBase()).origin !== location.origin;
            const answer = await app.confirm(`运行「${name}」自带的脚本吗？`, `${kind === 'card' ? '这张卡' : '这套预设'}带了 ${describe(kind)}，变量、状态栏和部分界面要靠它们。\n`
                + (isolated ? '脚本在单独的页面里运行，读不到接口密钥和其他卡片的聊天。' : '脚本由作者编写，运行时和平台自己的卡片界面一样，能读到本软件在这台设备上的数据。请只运行你信任的来源。')
                + '\n以后可以在「编辑角色 › 酒馆」或「预设管理」里改。', { confirmText: '运行', cancelText: '不运行' });
            asking = '';
            if ((kind === 'card' ? cardKey() : presetKey()) === key) setAllowed(kind, !!answer);
        };
        const runKey = Vue.computed(() => wanted.value && !app.isSwitching.value ? [currentCharacter.value?.uuid, activeTavernPreset.value?.name || '', allowed.value.card, allowed.value.preset, activeScripts().filter(script => script.enabled).map(script => script.key).join()].join('|') : '');
        const resetHost = key => {
            // 脚本单独发出的请求和延迟通知也属于原来的卡，不能送到下一个环境。
            actions.stopGenerate();
            clearTimeout(draftTimer);
            route = null; routed = null; tuning = {};
            host.stop(); display.clear(); bookSent = new Map(); logs.value = []; warned = false;
            status.value = key ? 'starting' : 'off';
            shownScope = app.getScope();
            if (key) { host.start(); Vue.nextTick(host.reopenPages); }
            // 换卡时消息先画了一遍，那时环境还没开，界面用的是普通的框。开了以后要重画，才接得上。
            redraw();
        };
        Vue.watch(runKey, resetHost, { flush: 'post' });
        // 同一张卡换一条剧情线，环境和脚本都留着，只换聊天。脚本像在酒馆里一样收到“聊天已切换”。
        let shownScope = app.getScope(), changing = null;
        Vue.watch(() => app.isSwitching.value || app.isChangingChat.value ? '' : app.getScope(), scope => {
            if (!scope || scope === shownScope) return;
            shownScope = scope;
            if (!host.active) return;
            redraw();
            changing = host.changeChat();
        }, { flush: 'post' });
        // 选了“不运行”时环境没有变化，已经画出来的占位文字要在这里换掉。
        Vue.watch(() => allow.value[cardKey()], () => redraw(), { flush: 'post' });
        Vue.watch(() => [needs.value.card && card.value && allow.value[cardKey()] === undefined && app.canAsk(), card.value?.uuid], ([should]) => { if (should) setTimeout(() => { if (card.value && needs.value.card && allow.value[cardKey()] === undefined && app.canAsk()) ask('card'); }, 400); }, { flush: 'post' });
        Vue.watch(() => [needs.value.preset && activeTavernPreset.value && allow.value[presetKey()] === undefined && app.dialogFree(), activeTavernPreset.value?.name], ([should]) => { if (should) setTimeout(() => { if (activeTavernPreset.value && needs.value.preset && allow.value[presetKey()] === undefined) ask('preset'); }, 60); }, { flush: 'post' });
        Vue.watch(() => [settings.model, user.name, user.description, user.preferences, app.isGenerating.value], () => host.sync({ values: { model: settings.model || '', userName: user.name || '', persona: [user.description, user.preferences].filter(text => String(text || '').trim()).join('\n'), generating: app.isGenerating.value } }));
        // 玩家在「预设管理」里改了条目，脚本那边也要跟上。
        Vue.watch(() => activeTavernPreset.value?.entries.map(entry => [entry.enabled, entry.content, entry.name, entry.role, entry.tavern]), () => {
            if (!host.active || !presetKnown || !activeTavernPreset.value) return;
            const now = RPTavernPreset.outlineEntries(activeTavernPreset.value.entries), patch = RPTavernPreset.compare(presetKnown, now);
            presetKnown = now;
            if (patch) host.sync({ preset: JSON.parse(JSON.stringify(patch)) });
        });
        Vue.watch(() => !!activeTavernPreset.value && activeTavernPreset.value.record.useRegex !== false, on => { if (host.active) host.sync({ values: { presetRegexOn: on } }); });
        // 开关正则时环境可能不变（例如还有预设脚本在运行），旧楼的界面也要随之撤下或重新显示。
        Vue.watch(() => {
            const record = activeTavernPreset.value?.record;
            return record?.useRegex === false ? null : record?.raw?.extensions?.regex_scripts;
        }, () => redraw(), { flush: 'post' });

        /* ───────── 一轮聊天 ───────── */
        const announced = new WeakSet();
        const beginTurn = async (message, type, signal) => {
            if (signal?.aborted) return false;
            if (!host.active) return true;
            // 每次启动都有自己的 ready。切卡或重启后，旧的一轮不能再给新环境发事件。
            const ready = host.ready;
            const cancelled = () => signal?.aborted || host.ready !== ready;
            if (!host.isReady) {
                app.showToast('正在等待卡片的脚本载入…', 'info', 2500);
                // 玩家中止的是这次生成，脚本仍可继续载入，供下一次使用。
                let abort;
                const stopped = new Promise(resolve => { abort = resolve; });
                signal?.addEventListener('abort', abort, { once: true });
                try { await Promise.race([ready, stopped]); }
                finally { signal?.removeEventListener('abort', abort); }
                if (cancelled()) return false;
                if (!host.active) return true; // 原环境启动超时，照常按没有脚本来玩
            }
            // 启动后的事件监听也可能一直不返回。此时脚本暂存了玩家消息，
            // 中止时要丢弃这次执行环境，防止旧监听稍后改写下一轮。
            const stopEvent = () => { if (host.ready === ready) resetHost(runKey.value); };
            signal?.addEventListener('abort', stopEvent, { once: true });
            try {
                const fresh = !!message && !announced.has(Vue.toRaw(message));
                await host.begin(type, fresh ? host.floorOf(message) : -1);
                if (fresh && !cancelled()) {
                    announced.add(Vue.toRaw(message));
                    await host.sent(host.floorOf(message));
                }
                return !cancelled();
            } finally { signal?.removeEventListener('abort', stopEvent); }
        };
        const finishTurn = async (message, type, { cancelled = false } = {}) => {
            if (!host.active) return;
            if (message && !cancelled) {
                const ready = host.ready;
                await host.received(host.floorOf(message), type);
                if (host.ready !== ready) return;
            }
            await host.emit(cancelled ? 'generation_stopped' : 'generation_ended', host.rowsOf(chatHistory.value).length);
        };
        // 世界书里带标记的条目要先经过模板处理：条件不成立的去掉，需要先算的换成算好的内容。
        const indexed = () => new Map(bookEntries.value.map((entry, index) => [entry, index]));
        const rawEntries = (entries, indexes = indexed()) => JSON.parse(JSON.stringify(entries.map(entry => ({ ...toRawEntry(entry, indexes.get(entry)), world: bookName.value }))));
        // 整本书可能有上万条，只在第一次全部送去，之后只送改过的。脚本那边留着一份。
        let bookSent = new Map();
        const sameEntry = (a, b) => { for (const name in a) { const x = a[name], y = b[name]; if (x !== y && !(Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((item, index) => item === y[index]))) return false; } return true; };
        const bookPatch = (entries, indexes, uidOf) => {
            const next = new Map(), fresh = [];
            for (const entry of entries) {
                const raw = Vue.toRaw(entry), before = bookSent.get(raw);
                if (before && sameEntry(raw, before)) { next.set(raw, before); continue; }
                fresh.push(entry);
                next.set(raw, Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, Array.isArray(value) ? value.slice() : value])));
            }
            bookSent = next;
            return { entries: rawEntries(fresh, indexes), order: entries.map(uidOf) };
        };
        const ownEntries = entries => entries.filter(entry => entry.tavern && entry.scope !== 'global');
        // 脚本就绪后趁空闲先把书送过去，第一句话不用等。
        const warmBook = () => setTimeout(() => { if (host.isReady && !app.isGenerating.value && host.listens('worldinfo_entries_loaded') && !bookSent.size) { const indexes = indexed(); host.book(bookPatch(ownEntries(worldInfo.value), indexes, entry => entry.tavern?.uid ?? indexes.get(entry))); } }, 800);
        const loadEntries = async entries => {
            const indexes = indexed(), mine = new Set(ownEntries(entries)), uidOf = entry => entry.tavern?.uid ?? indexes.get(entry), answer = await host.loaded(bookPatch([...mine], indexes, uidOf));
            if (!isObject(answer)) { bookSent = new Map(); return entries; }
            const removed = new Set(list(answer.removed)), changed = new Map(list(answer.changed).filter(isObject).map(raw => [raw.uid, raw]));
            return [...entries.flatMap(entry => !mine.has(entry) ? [entry] : removed.has(uidOf(entry)) ? [] : [changed.has(uidOf(entry)) ? normalizeEntry(changed.get(uidOf(entry)), entry) : entry]), ...list(answer.added).filter(isObject).map(raw => normalizeEntry(raw))];
        };
        // 世界书扫描完、提示词还没拼的时候告诉脚本触发了哪些条目。
        const scanned = async activated => { if (host.active && host.listens('worldinfo_scan_done', 'world_info_activated')) await host.scanned(rawEntries(activated.filter(entry => entry.tavern))); };
        const prepareWorldInfo = async given => {
            if (!host.active) return given;
            const entries = host.listens('worldinfo_entries_loaded') ? await loadEntries(given) : given;
            if (!allowed.value.card) return entries;
            const marked = entries.filter(entry => entry.tavern && entry.scope !== 'global' && (SPECIAL_TITLE.test(entry.comment || '') || String(entry.content || '').startsWith('@@')));
            if (!marked.length) return entries;
            const indexes = new Map(bookEntries.value.map((entry, index) => [entry, index])), uidOf = entry => entry.tavern?.uid ?? indexes.get(entry);
            const changes = await host.world(JSON.parse(JSON.stringify(marked.map(entry => toRawEntry(entry, indexes.get(entry)))))) || {};
            return entries.flatMap(entry => {
                const change = entry.tavern && entry.scope !== 'global' ? changes[uidOf(entry)] : null;
                if (!change) return [entry];
                return change.remove ? [] : [{ ...entry, ...(typeof change.content === 'string' ? { content: change.content } : {}), ...(change.constant ? { constant: true, enabled: change.enabled ?? entry.enabled } : {}) }];
            });
        };
        // MVU 一类的脚本会统一世界书的扫描方式，只在它运行期间生效，不改玩家的设置。
        const scanSettings = () => {
            const given = host.active ? host.worldSettings : null, pick = {}, put = (key, value, type) => { if (typeof value === type) pick[key] = value; };
            if (!given) return null;
            put('scanDepth', given.scan_depth, 'number'); put('recursive', given.recursive, 'boolean'); put('wholeWords', given.match_whole_words, 'boolean'); put('caseSensitive', given.case_sensitive, 'boolean'); put('includeNames', given.include_names, 'boolean'); put('maxSteps', given.max_recursion_steps, 'number');
            return pick;
        };
        // 脚本临时加的提示词：放进聊天里的那些，以及要拿去触发世界书的那些。
        const injections = async () => {
            const items = host.active ? list(await host.injections()).filter(item => String(item.content || '').trim()) : [];
            return {
                inChat: items.filter(item => item.position === 'in_chat').map(item => ({ depth: Math.max(0, Number(item.depth) || 0), order: 100, role: ['user', 'assistant', 'system'].includes(item.role) ? item.role : 'system', key: 'TH-' + item.id, content: String(item.content) })),
                scan: items.filter(item => item.should_scan).map(item => String(item.content))
            };
        };
        // 有脚本改写了请求或登记了工具时，这次请求要经过它们；没有就照常直接发。
        let route = null, routed = null, tuning = {};
        const tune = (options, { temperature, ...rest }) => {
            const extraBody = { ...options.extraBody };
            for (const [name, value] of Object.entries(rest)) { if (value === null) delete extraBody[name]; else extraBody[name] = value; }
            return { ...options, ...(temperature === undefined ? {} : { temperature: temperature ?? undefined }), extraBody };
        };
        const request = async (options, send) => {
            const given = route;
            if (Object.keys(tuning).length) options = tune(options, tuning);
            route = null; tuning = {};
            if (!given || !host.active) return send(options);
            const job = routed = { options, send, last: null, calls: 0 };
            let content = '', reasoning = '', queue = Promise.resolve();
            try {
                const body = { ...given, model: options.model || settings.model, temperature: options.temperature, stream: options.stream !== false, ...(options.extraBody || {}), messages: options.messages };
                const reply = await host.talk(JSON.parse(JSON.stringify(body)), delta => { content += delta.content; reasoning += delta.reasoning; queue = queue.then(() => options.onDelta?.({ content: delta.content, reasoning: delta.reasoning, toolCalls: [] })); }, options.signal);
                await queue;
                // 脚本可能最后才交出完整内容，边收边显示的部分不够时补齐。
                if (reply.content && reply.content !== content) { const rest = reply.content.startsWith(content) ? reply.content.slice(content.length) : content ? '' : reply.content; if (rest) await options.onDelta?.({ content: rest, reasoning: '', toolCalls: [] }); content += rest; }
                return { ...job.last, content, reasoning: reply.reasoning || reasoning, toolCalls: [], isStream: true };
            } finally { if (routed === job) routed = null; }
        };
        // 脚本改写之后的请求在这里真正发出。只收它改过的消息和常见参数，地址和密钥仍是玩家设置的。
        const sendRouted = async (body, onDelta) => {
            const job = routed;
            if (!job) throw new Error('现在没有正在进行的请求');
            if (++job.calls > 8) throw new Error('脚本在同一轮里请求了太多次，已经停下');
            const extraBody = { ...job.options.extraBody };
            for (const name of ['top_p', 'top_k', 'min_p', 'max_tokens', 'max_completion_tokens', 'frequency_penalty', 'presence_penalty', 'repetition_penalty', 'seed', 'stop', 'reasoning_effort', 'verbosity', 'thinking', 'response_format']) { if (body[name] !== undefined) extraBody[name] = body[name]; else delete extraBody[name]; }
            const result = job.last = await job.send({ ...job.options, onBeforeRequest: job.calls === 1 ? job.options.onBeforeRequest : undefined, messages: list(body.messages).filter(isObject), temperature: body.temperature ?? job.options.temperature, extraBody, tools: list(body.tools), requireTool: false, replyInTool: false, onDelta: async delta => onDelta({ content: delta.content || '', reasoning: delta.reasoning || '' }) });
            return { content: result.content || '', reasoning: result.reasoning || '', finish_reason: result.finishReason || 'stop', tool_calls: list(result.toolCalls).map(item => ({ id: item.id, type: 'function', function: { name: item.function?.name || item.name, arguments: typeof (item.function?.arguments ?? item.arguments) === 'string' ? item.function?.arguments ?? item.arguments : JSON.stringify(item.function?.arguments ?? item.arguments ?? {}) } })) };
        };
        // 组装好的提示词交给脚本和模板过一遍。没有回应时照原样发送，不让聊天卡住。
        const finishPrompt = async (messages, type) => {
            if (!host.active) return stripTemplates(messages);
            const ready = host.ready;
            const sent = messages.map((message, index) => ({ role: message.role, ...(message.name ? { name: message.name } : {}), content: message.content, _index: index, _from: message._from }));
            const sampler = activeTavernPreset.value ? RPTavernPreset.sampler(activeTavernPreset.value.record) : null;
            const answer = await host.prompt({ messages: sent, type, settings: { temperature: sampler?.temperature ?? settings.temperature } }), result = answer?.messages;
            if (host.ready !== ready) return stripTemplates(messages);
            route = answer?.routed ? answer.options || {} : null;
            tuning = isObject(answer?.changes) ? answer.changes : {};
            if (!Array.isArray(result)) { app.showToast('卡片的脚本没有及时处理完这次发送，已按原样发出', 'warning', 4000); return stripTemplates(messages); }
            return result.filter(isObject).map(({ _index, role, name, content, ...extra }) => {
                const before = messages[_index];
                return before ? { ...before, role: role || before.role, name, content } : { role: role || 'system', name, content, ...extra, _preventContextMerge: true };
            }).filter(message => message.tool_calls || (typeof message.content === 'string' ? message.content.trim() : message.content));
        };
        // 没有运行脚本时，模板里的代码对模型没有意义，只留下写给模型看的字。
        const stripTemplates = messages => {
            if (!card.value && !activeTavernPreset.value) return messages;
            return messages.map(message => typeof message.content === 'string' && message.content.includes('<%') ? { ...message, content: message.content.replace(TEMPLATE_BLOCKS, '') } : message).filter(message => typeof message.content !== 'string' || message.content.trim());
        };
        // 聊天记录里出现的模板不再执行，和插件的做法一样。
        const cleanHistory = text => (card.value || activeTavernPreset.value) && text.includes('<%') ? text.replace(TEMPLATE_BLOCKS, '') : text;

        /* ───────── 脚本自己请求模型 ───────── */
        const controllers = new Set(), recentRequests = [];
        const generate = async (kind, config = {}) => {
            const now = Date.now(), ready = host.ready, controller = new AbortController();
            const cancelled = () => controller.signal.aborted || host.ready !== ready;
            const checkCurrent = () => { if (cancelled()) throw new DOMException('脚本请求已取消', 'AbortError'); };
            while (recentRequests.length && now - recentRequests[0] > 600000) recentRequests.shift();
            if (recentRequests.length >= 30 && !await app.confirm('脚本请求得很频繁', `10 分钟里已经请求了 ${recentRequests.length} 次模型，会消耗你的接口额度。还要继续吗？`, { confirmText: '继续', cancelText: '停下' })) throw new Error('玩家没有允许继续请求');
            checkCurrent();
            recentRequests.push(now);
            const id = String(config.generation_id || '');
            controllers.add(controller);
            try {
                const built = kind === 'generateRaw' ? await app.buildRawPrompt(config) : await app.buildPrompt(config);
                checkCurrent();
                const messages = await finishPrompt(built.messages, 'quiet');
                checkCurrent();
                let full = '', reasoning = '';
                const result = await request({
                    messages: messages.map(({ role, name, content }) => ({ role, ...(name ? { name } : {}), content })), temperature: built.temperature, extraBody: { ...built.extraBody, ...(isObject(config.json_schema) ? { response_format: { type: 'json_schema', json_schema: { name: config.json_schema.name, strict: config.json_schema.strict !== false, schema: config.json_schema.value } } } : {}) }, stream: !!config.should_stream, signal: controller.signal,
                    onDelta: ({ content, reasoning: thought }) => {
                        if (cancelled()) return;
                        if (thought) { reasoning += thought; host.stream('js_reasoning_token_received_fully', reasoning, id); host.stream('js_reasoning_token_received_incrementally', thought, id); }
                        if (content) { full += content; host.stream('js_stream_token_received_fully', full, id); host.stream('js_stream_token_received_incrementally', content, id); }
                    }
                }, app.request);
                checkCurrent();
                return { content: result.isStream ? full || result.content || '' : result.content || '', reasoning: result.reasoning || reasoning };
            } finally { controllers.delete(controller); }
        };

        /* ───────── 显示 ───────── */
        // 正文里的模板和变量宏要在酒馆环境里算，算好之前先把代码藏起来。
        const displayVersion = Vue.ref(0), ownVersions = Vue.reactive(new WeakMap());
        // 每条消息各看各的编号：只有一条变了就只重画那一条，别的楼层不跟着动。
        const versionOf = message => displayVersion.value + ((message && ownVersions.get(Vue.toRaw(message))) || 0);
        const redrawOne = raw => { app.resetMessage(raw); ownVersions.set(raw, (ownVersions.get(raw) || 0) + 1); };
        // 缓存全部作废，正在显示的消息重新画一遍。
        const redraw = () => { displayCache = new WeakMap(); app.resetDisplay(); displayVersion.value++; };
        // 酒馆卡的正文按酒馆的规则排版。组件第一次用到时才载入，载好后把已经画出来的重画一次。
        const typesetReady = Vue.ref(RPTavernMarkdown.ready);
        Vue.watch(() => !!card.value && !typesetReady.value, needed => {
            if (needed) RPTavernMarkdown.load().then(() => { typesetReady.value = true; redraw(); }).catch(error => console.warn('[酒馆卡]', error.message));
        }, { immediate: true });
        const typesetter = () => typesetReady.value && card.value ? RPTavernMarkdown.toHtml : null;
        Vue.watch(() => [app.chatContainer.value, !!card.value], ([element, tavern]) => element?.toggleAttribute('data-tavern-card', tavern), { immediate: true, flush: 'post' });
        // 每一楼记三样：软件算出来的、模板算过的、脚本改过的。
        let displayCache = new WeakMap();
        const display = window.RPTavernDisplay.create({ Vue, app: { getChat: () => chatHistory.value, getInput: app.getInput, chatContainer: app.chatContainer, isStreaming: app.isStreaming }, host, entryOf: message => displayCache.get(Vue.toRaw(message)) });
        let painting = [], stamps = 0;
        // 平台卡片自己的界面带着整页源码，不能放进脚本看的那一份里，否则会在背后再运行一遍；只留一个空位。
        const ownFrames = html => html.includes('srcdoc=') ? html.replace(/<iframe\b(?![^>]*\bdata-tavern-page=)(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, tag => /\bsrcdoc=/i.test(tag) ? '<iframe data-rp-slot="">' : tag) : html;
        const paper = (message, entry) => ({ key: host.keyOf(message), stamp: entry.stamp + (entry.html === null ? '?' : ''), html: ownFrames(entry.html ?? waiting(entry.source)) });
        const paint = (message, entry) => {
            if (!painting.length) Promise.resolve().then(() => { const items = painting; painting = []; host.paint(items.filter(item => item.entry === displayCache.get(item.raw)).map(item => paper(item.raw, item.entry))); });
            painting.push({ raw: Vue.toRaw(message), entry });
        };
        const decode = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
        const hasRender = Vue.computed(() => special.value.some(entry => /\[RENDER:/.test(entry.comment || '') || /^(?:@@.*\n)*@@render_/.test(entry.content || '')));
        const PAGE_HOLD = '<div class="chat-panel-placeholder" style="min-height: 180px;"><div class="chat-panel-status">正在加载交互内容…</div></div>';
        const waiting = source => source.replace(TEMPLATE_BLOCKS, '').replace(/\{\{(?:get|format)_\w+_variable(?:_quoted)?::.*?\}\}/g, '…');
        const entryFor = (message, html) => {
            const source = html.replace(/(?:&lt;|<)%[\s\S]*?%(?:&gt;|>)/g, decode), raw = Vue.toRaw(message), cached = displayCache.get(raw);
            if (cached?.source === source) return cached;
            // 脚本改过的楼层留着它改好的样子：聊天变长会让“只对最近几条生效”的正则换结果，酒馆里旧楼也不会因此重画，要等脚本自己要求重排。
            if (cached?.final && cached.content === message.content && cached.era === app.displayEra()) return cached;
            const needed = source.includes('<%') || VARIABLE_MACRO.test(source) || hasRender.value, entry = { stamp: ++stamps, content: message.content, era: app.displayEra(), source, html: needed ? null : source, final: null };
            displayCache.set(raw, entry);
            if (needed) host.render(source, host.floorOf(message)).then(result => {
                if (displayCache.get(raw) !== entry) return;
                const part = text => String(text || '').trim() ? app.renderMarkdown(text, 'assistant', true) : '';
                entry.html = result ? part(result.before) + result.text + part(result.after) : source.replace(TEMPLATE_BLOCKS, '');
                redrawOne(raw); paint(message, entry);
            });
            else paint(message, entry);
            return entry;
        };
        // 平台自己的卡：这条里没有预设换出来的界面，就原样显示。外面多套一层，卡片自己的界面会整个重新载入。
        const compose = html => card.value || html.includes('data-tavern-page=') || html.includes('chat-panel-status') ? display.compose(html) : html;
        const resolveDisplay = (message, html, streaming = false) => {
            void displayVersion.value;
            if (!host.active) return html;
            if (!message || message.role === 'system') return html;
            // 还在往外写的时候只套样式，写完再交给脚本。
            // 界面也等写完再放：写的过程中放上去，写完换成正式显示时还得重新载入一遍。
            if (streaming) return compose(waiting(html.replace(/(?:&lt;|<)%[\s\S]*?%(?:&gt;|>)/g, decode)).replace(/<iframe\b[^>]*\bdata-tavern-page=[^>]*><\/iframe>/g, PAGE_HOLD));
            // 给出去的始终是同一段底稿，脚本改过的部分由 tavern-display.js 原地补上；底稿一变整段就会重设，里面的界面也得重新载入。
            const entry = entryFor(message, html);
            return compose(entry.html ?? waiting(entry.source));
        };
        const holdPage = () => Object.assign(document.createElement('div'), { innerHTML: PAGE_HOLD }).firstChild;
        const pageFrame = (html, extraClass) => {
            const fromPreset = html.includes(RPTavernPreset.PAGE_MARK);
            // 即使卡片已获准运行，预设仍需单独同意。这里不能返回 null，否则会改用平台的可执行框。
            if (fromPreset && RPTavernPreset.hasPageCode(html)) {
                if (allowed.value.preset && needs.value.preset && activeTavernPreset.value.record.useRegex !== false && status.value !== 'failed') {
                    return host.active ? host.pageFrame(html, extraClass) : holdPage();
                }
                const note = document.createElement('p');
                note.className = 'tavern-page-wait';
                note.textContent = status.value === 'failed' ? '预设的脚本没有载入，暂时无法显示这个界面。'
                    : '这是酒馆预设自带的界面。请在「预设管理」里打开「运行自带的脚本」后查看。';
                return note;
            }
            // 平台自己的卡配酒馆预设：预设带来的界面才放进酒馆环境，卡片自己的界面用平台的框，它们要找的是平台的接口。
            if (!card.value) {
                if (!fromPreset) return null;
                return host.active ? host.pageFrame(html, extraClass) : allowed.value.preset && status.value !== 'failed' ? holdPage() : null;
            }
            if (host.active) return host.pageFrame(html, extraClass);
            if (!needs.value.card) return null;
            // 已经同意过，环境马上就开：先占着位置，免得界面在普通的框里白跑一遍。
            if (allowed.value.card && status.value !== 'failed') return holdPage();
            if (allow.value[cardKey()] !== undefined) return null;
            const note = document.createElement('p');
            note.className = 'tavern-page-wait';
            note.textContent = '这里是卡片自带的界面，允许运行后显示。';
            return note;
        };
        const latestVariables = () => { const rows = host.rowsOf(chatHistory.value); for (let index = rows.length - 1; index >= 0; index--) { const value = rows[index].tavernVars?.[rows[index].greeting >= 0 ? rows[index].greeting : 0]; if (isObject(value) && Object.keys(value).length) return { floor: index, value }; } return null; };
        Vue.watch(app.inChat, shown => host.park(!shown), { immediate: true });
        // 脚本会读输入框里写到一半的话。
        let draftTimer = 0;
        Vue.watch(app.getInput, text => { clearTimeout(draftTimer); if (host.isReady) draftTimer = setTimeout(() => host.draft(text), 120); });
        const press = button => host.press(button.event);
        const remove = scope => { for (const prefix of [META_PREFIX]) { try { localStorage.removeItem(prefix + scope); } catch (_) { /* 存不存在都一样 */ } } };
        // 脚本存的图片在 tavern-files.js 建的库里，每张记着属于哪张卡。
        const dropFiles = async owner => {
            const name = 'rp-tavern-scripts';
            if (!(await indexedDB.databases?.() || []).some(item => item.name === name)) return;
            const db = await new Promise((resolve, reject) => { const task = indexedDB.open(name); task.onsuccess = () => resolve(task.result); task.onerror = () => reject(task.error); });
            try {
                if (!db.objectStoreNames.contains('files')) return;
                await new Promise((resolve, reject) => {
                    const work = db.transaction('files', 'readwrite'), task = work.objectStore('files').openCursor();
                    task.onsuccess = () => { const cursor = task.result; if (!cursor) return; if (cursor.value?.owner === owner) cursor.delete(); cursor.continue(); };
                    work.oncomplete = resolve; work.onerror = () => reject(work.error);
                });
            } finally { db.close(); }
        };
        // 删掉整张卡时，把脚本替它存的东西一起清掉。
        const forgetCard = uuid => {
            const key = 'card:' + uuid, { [key]: _old, ...rest } = allow.value;
            allow.value = rest; writeJson(ALLOW_KEY, rest);
            const mine = name => name === CARD_VARS_PREFIX + key || name.startsWith(DATA_PREFIX + key + '/');
            for (const name of Object.keys(localStorage).filter(mine)) localStorage.removeItem(name);
            // 脚本替这张卡存的图片也删掉。
            dropFiles(key).catch(error => console.warn('[酒馆脚本] 图片没有清掉：', error?.message || error));
        };
        const copyScope = (from, to) => writeJson(META_PREFIX + to, readJson(META_PREFIX + from));

        // 界面上要用的内容集中在一个对象里，模板直接读。编辑的可能不是当前这张卡，所以按传进来的卡现算。
        const cardInfo = character => {
            const current = !!character?.uuid && character.uuid === currentCharacter.value?.uuid, scripts = scriptsOf(character?.tavern?.extensions, 'character', 'card:' + character?.uuid);
            const templates = current ? cardTemplates.value : list(character?.worldInfo).filter(entry => entry.enabled !== false && TEMPLATE.test(entry.content || '')).length;
            const summary = [scripts.length ? `${scripts.length} 个脚本` : '', templates ? `${templates} 条带模板语法的世界书` : '', !scripts.length && !templates && current && needs.value.card ? '带按钮和代码的界面' : ''].filter(Boolean).join('、');
            return { current, scripts, summary, allowed: allow.value['card:' + character?.uuid] === true };
        };
        const remember = (key, value) => { allow.value = { ...allow.value, [key]: value }; writeJson(ALLOW_KEY, allow.value); };
        const view = Vue.reactive({
            cardInfo, allowCard: (character, value) => remember('card:' + character.uuid, !!value), isPresetAllowed: name => allow.value['preset:' + name] === true, allowPreset: (name, value) => remember('preset:' + name, !!value),
            variableText: () => { void displayVersion.value; const found = latestVariables(); return found ? `第 ${found.floor} 楼\n` + JSON.stringify(found.value.stat_data ?? found.value, null, 2).slice(0, 60000) : ''; },
            needs, allowed, cardScripts, presetScripts, cardTemplates, presetTemplates, logs, status, describe, setAllowed, setScriptEnabled, isScriptEnabled: script => script.enabled && disabled.value[script.key] !== true,
            isolated: new URL(RPTavernHost.guestBase()).origin !== location.origin
        });
        return {
            // 同步变量时不重复导出整张卡和整套预设，也不提前覆盖尚未发给脚本的预设变更。
            view, versionOf, syncVariables: () => { if (host.active) host.sync({ meta: bootMeta(), settings: bootSettings() }); },
            edited: async message => { if (!host.active) return; const floor = host.floorOf(message); await host.emit('message_edited', floor); await host.emit('message_updated', floor); }, deleted: () => { if (host.active) host.emit('message_deleted', host.rowsOf(chatHistory.value).length); },
            buttons, logs, status, needs, allowed, cardScripts, presetScripts, cardTemplates, presetTemplates, describe, setAllowed, setScriptEnabled, isScriptEnabled: script => script.enabled && disabled.value[script.key] !== true, press,
            get active() { return host.active; }, host, beginTurn, finishTurn, prepareWorldInfo, scanned, scanSettings, injections, finishPrompt, request, cleanHistory, resolveDisplay, typesetter, pageFrame, remove, forgetCard, copyScope, ask,
            restart: () => { if (host.active) { host.stop(); status.value = 'starting'; host.start(); } }, event: (name, ...args) => host.active ? host.emit(name, ...args) : null, stream: (name, ...args) => host.stream(name, ...args),
            back: () => host.back()
        };
    };

    window.RPTavernBridge = Object.freeze({ create, scriptsOf });
})();
