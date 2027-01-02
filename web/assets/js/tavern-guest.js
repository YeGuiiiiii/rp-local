// 酒馆环境：卡片和预设自带的脚本、界面都在这个独立页面里跑。
// 这里按酒馆与「酒馆助手」「提示词模板」公开的接口名提供同样的功能，实现是本项目自己写的；
// 它拿不到软件本体的对象，只通过一条消息通道交换聊天、变量和请求，见仓库「酒馆兼容.md」。
(() => {
    'use strict';

    const { _, $, YAML, RPTavern, showdown, DOMPurify } = window;
    const software = window.parent, channelId = location.hash.slice(1);
    // 在酒馆里这一页就是最外层。脚本往上找的时候到这里为止，不会找到软件那边去。
    Object.defineProperty(window, 'parent', { get: () => window, set() {}, configurable: true });
    // 脚本和界面也常用 window.top 找酒馆的主页面。浏览器不许改这个名字，只好在运行前把代码里的写法换掉。
    // 压缩过的代码先给窗口换个短名字，再拿它的 .top 和自己比（e.top!==e）。会这样比的只有窗口，附近的也一起换。
    const shortNames = code => {
        const found = [...code.matchAll(/(?<![\w$.])([\w$]+)\??\.top\s*[!=]==?\s*\1(?![\w$.])|(?<![\w$.])([\w$]+)\s*[!=]==?\s*\2\??\.top\b/g)].map(match => [match[1] || match[2], match.index]);
        if (!found.length) return code;
        return code.replace(/(?<![\w$.])([\w$]+)(\??\.)top\b/g, (all, name, dot, offset) => found.some(([alias, index]) => alias === name && Math.abs(index - offset) < 300
            && !/}|=>|\bfunction\b/.test(code.slice(Math.min(index, offset), Math.max(index, offset)))) ? `${name}${dot}parent.__rpTavernRoot` : all);
    };
    const homeward = code => shortNames(String(code)
        .replace(/\b(window|self|globalThis)(\s*\??\.\s*)top\b/g, '$1$2parent.__rpTavernRoot').replace(/\b(window|self|globalThis)\[\s*(['"])top\2\s*\]/g, '$1.parent.__rpTavernRoot')
        .replace(/(^|[^\w$.'"`-])top(?=\s*\??\.\s*(?:(?:document|window|parent|location|frames|postMessage|SillyTavern|TavernHelper|Mvu|toastr|jQuery|eventSource|eventEmit|eventOn|triggerSlash|localStorage|sessionStorage|innerWidth|innerHeight)\b|[$_]))/g, '$1window.parent.__rpTavernRoot'))
        // 打包的脚本运行时才把自己解开，解出来的代码也要先换过再执行。
        .replace(/\(\s*0\s*,\s*(?:(?:window|self|globalThis)\s*\.\s*)?eval\s*\)\s*(?=\()|\b(?:window|self|globalThis)\s*\.\s*eval\s*(?=\()/g, 'window.parent.__rpTavernRoot.__rpEval(window)')
        .replace(/\bnew\s+(?:(?:window|self|globalThis)\s*\.\s*)?Function\s*(?=\()/g, 'window.parent.__rpTavernRoot.__rpFunction(window)');
    window.__rpEval = home => code => home.eval(typeof code === 'string' ? homeward(code) : code);
    window.__rpFunction = home => (...args) => new home.Function(...args.slice(0, -1), homeward(args.length ? args[args.length - 1] : ''));
    // 有的卡在脚本里创建界面，界面再用 srcdoc 打开第二层。保留它们之间的 parent 通信，
    // 但显式找 window.top 时应该找到持有助手和变量的酒馆页面。只处理这里创建的同源内嵌页面。
    const bindNestedPages = target => {
        if (target.__rpBindNestedPages) return;
        const proto = target.HTMLIFrameElement.prototype;
        const srcdoc = Object.getOwnPropertyDescriptor(proto, 'srcdoc');
        if (!srcdoc?.set) return;
        Object.defineProperties(target, {
            __rpBindNestedPages: { value: bindNestedPages, configurable: true },
            __rpTavernRoot: { value: window, configurable: true }
        });
        Object.defineProperty(proto, 'srcdoc', { ...srcdoc, set(html) {
            if (typeof html === 'string' && !this.hasAttribute('sandbox') && !this.classList.contains('rp-script-frame')) {
                let bound = false;
                html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi, (all, tag, body, end) => {
                    if (/\ssrc\s*=/i.test(tag) || /\stype\s*=/i.test(tag) && !/\stype\s*=\s*["']?(?:module|(?:application|text)\/javascript)\b/i.test(tag)) return all;
                    const init = !bound && /\bsrcdoc\b/i.test(body);
                    if (init) bound = true;
                    const script = homeward(body);
                    return (init ? '<script>window.parent.__rpBindNestedPages(window)</script>' : '') + tag + script + end;
                });
            }
            srcdoc.set.call(this, html);
        } });
    };
    bindNestedPages(window);
    const TAVERN_VERSION = '1.19.1', HELPER_VERSION = '4.13.0';
    const CDNS = ['https://testingcf.jsdelivr.net', 'https://cdn.jsdelivr.net', 'https://fastly.jsdelivr.net'];
    const isObject = value => _.isPlainObject(value);
    const copy = value => _.cloneDeep(value);
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    // 估算长度：汉字、假名大约一个算一个，西文大约四个字母算一个。软件不带分词器，只求和酒馆显示的数接近。
    const countTokens = text => { const value = String(text ?? ''), wide = value.match(/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/g)?.length || 0; return Math.ceil(wide * 1.05 + (value.length - wide) * 0.3); };
    const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, mark => { const value = Math.random() * 16 | 0; return (mark === 'x' ? value : value & 3 | 8).toString(16); });
    const plainText = value => String(value ?? '').replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(?:p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

    /* ───────── 脚本常用的公共库 ───────── */
    // 存储单独开一个库，脚本清空它的时候碰不到软件自己的数据。
    const localforage = window.localforage.createInstance({ name: 'rp-tavern-scripts' });

    /* ───────── 与软件本体的通道 ───────── */
    let port = null, callId = 0;
    const waiting = new Map();
    const post = message => { if (port) port.postMessage(message); };
    const call = (op, ...args) => new Promise((resolve, reject) => {
        if (!port) return reject(new Error('酒馆环境已经关闭'));
        flush();
        const id = ++callId;
        waiting.set(id, { resolve, reject });
        port.postMessage({ type: 'call', id, op, args });
    });
    const notice = (level, text, title = '') => post({ type: 'notice', level, text: plainText(text), title: plainText(title) });
    // 界面常用 $('body').load(网址) 把真正的内容下载进来，里面的写法同样要换。
    const watchDownloads = jQuery => jQuery.ajaxSetup({ dataFilter: (text, type) => typeof text === 'string' && /^(?:html|script|text)$/.test(type || 'html') ? homeward(text) : text });
    watchDownloads($);
    const unsupported = name => { throw new Error(`本软件暂不支持 ${name}`); };
    const reportError = (error, where) => {
        console.error(`[${where}]`, error);
        post({ type: 'log', level: 'error', where, text: String(error?.stack || error?.message || error).slice(0, 2000) });
    };

    /* ───────── 状态：软件那边的一份镜像 ───────── */
    const chat = [], rowKeys = new WeakMap(), rowsByKey = new Map(), sentRows = new WeakMap();
    const chatMetadata = { variables: {} }, extensionSettings = {
        variables: { global: {} }, regex: [], disabledExtensions: [], character_allowed_regex: [], preset_allowed_regex: {},
        // 卡片会看提示词模板插件在不在、开没开。模板在这里由软件自己处理，照实报告已启用。
        EjsTemplate: { enabled: true, generate_enabled: true, generate_loader_enabled: true, render_enabled: true, render_loader_enabled: true, with_context_disabled: false, debug_enabled: false, autosave_enabled: false, preload_worldinfo_enabled: true, code_blocks_enabled: false, raw_message_evaluation_enabled: true, filter_message_enabled: true, inject_loader_enabled: false, invert_enabled: true, depth_limit: -1 }
    };
    const state = {
        chatId: '', owner: '', userName: '', persona: '', userAvatar: '', charAvatar: '', character: null, bookName: '', bookNames: [], regexes: { character: [], preset: [], global: [] },
        characterVars: {}, presetVars: {}, preset: null, presetName: '', presetNames: [], scripts: [], special: [], model: '', generating: false, online: true,
        worldSettings: {}, maxContext: 200000, maxTokens: 0, chatSettings: {}
    };
    // 已经发出、但在酒馆里这时还没进聊天记录的那句话，见 begin。
    let heldRow = null;
    // 酒馆流式输出时有这么一个对象，脚本靠它看写没写完、是不是被停下的。从开始生成留到“生成结束”发完。
    let streaming = null;
    let guestSeq = 0, sentMeta = '{}', sentSettings = '{}', sentVars = { character: '{}', preset: '{}' };

    const rememberRow = row => sentRows.set(row, { mes: row.mes, name: row.name, is_user: !!row.is_user, is_system: !!row.is_system, swipe_id: row.swipe_id ?? 0, swipes: row.swipes?.slice(), variables: row.variables?.slice(), extra: row.extra, extraText: JSON.stringify(row.extra ?? {}), deep: null });
    const applyChat = ({ order, rows }) => {
        for (const [key, next] of Object.entries(rows || {})) {
            let row = rowsByKey.get(key);
            if (row) Object.assign(row, next);
            else { row = next; rowsByKey.set(key, row); rowKeys.set(row, key); }
            rememberRow(row);
        }
        if (!order) return;
        const next = order.map(key => rowsByKey.get(key)).filter(Boolean);
        chat.length = 0;
        for (const row of next) if (row !== heldRow) chat.push(row);
        const alive = new Set(order);
        for (const key of [...rowsByKey.keys()]) if (!alive.has(key)) rowsByKey.delete(key);
    };
    const sameList = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => item === b[index]));
    // 脚本改过哪些楼层。变量通常是整份换掉的，比引用就够；脚本自己要求保存时，再细看最近几楼有没有原地改动。
    const collectChat = deep => {
        const rows = {}, order = [];
        let changed = false;
        (heldRow ? [...chat, heldRow] : chat).forEach((row, index) => {
            let key = rowKeys.get(row);
            if (!key) { key = 'g' + (++guestSeq); rowKeys.set(row, key); rowsByKey.set(key, row); changed = true; }
            order.push(key);
            const before = sentRows.get(row), patch = {};
            if (!before) Object.assign(patch, _.pick(row, ['name', 'mes', 'is_user', 'is_system', 'swipe_id', 'swipes', 'variables', 'extra']));
            else {
                if (row.mes !== before.mes) patch.mes = row.mes;
                if (row.name !== before.name) patch.name = row.name;
                if (!!row.is_user !== before.is_user) patch.is_user = !!row.is_user;
                if (!!row.is_system !== before.is_system) patch.is_system = !!row.is_system;
                if ((row.swipe_id ?? 0) !== before.swipe_id) patch.swipe_id = row.swipe_id ?? 0;
                if (!sameList(row.swipes, before.swipes)) patch.swipes = row.swipes;
                if (!sameList(row.variables, before.variables)) patch.variables = row.variables;
                if (row.extra !== before.extra) patch.extra = row.extra;
                if (deep && index >= chat.length - 6) {
                    const text = JSON.stringify([row.variables, row.extra]);
                    // 第一次细看时还没有可比的底稿，附加数据和收到时比，变量照样交一次。
                    if (before.deep === null ? JSON.stringify(row.extra ?? {}) !== before.extraText || row.variables : before.deep !== text) { patch.variables = row.variables; patch.extra = row.extra; }
                    before.deep = text;
                }
            }
            if (!Object.keys(patch).length) return;
            rows[key] = patch;
            const deepText = before?.deep ?? null;
            rememberRow(row);
            sentRows.get(row).deep = deepText;
            changed = true;
        });
        const alive = new Set(order);
        for (const key of rowsByKey.keys()) if (!alive.has(key)) { changed = true; rowsByKey.delete(key); }
        return changed ? { rows, order } : null;
    };
    let booted = false;
    const flush = (deep = false) => {
        if (!port || !booted) return;
        clearTimeout(flushTimer); flushTimer = null;
        const patch = { type: 'patch', chatId: state.chatId }, chatPatch = collectChat(deep);
        if (chatPatch) patch.chat = chatPatch;
        const meta = JSON.stringify(chatMetadata), settings = JSON.stringify(extensionSettings);
        if (meta !== sentMeta) { patch.meta = chatMetadata; sentMeta = meta; }
        if (settings !== sentSettings) { patch.settings = extensionSettings; sentSettings = settings; }
        for (const kind of ['character', 'preset']) {
            const text = JSON.stringify(state[kind + 'Vars']);
            if (text !== sentVars[kind]) { (patch.vars ||= {})[kind] = state[kind + 'Vars']; sentVars[kind] = text; }
        }
        const dirty = state.scripts.filter(script => script.dirty);
        if (dirty.length) { patch.scripts = dirty.map(({ key, data }) => ({ key, data })); dirty.forEach(script => { script.dirty = false; }); }
        if (Object.keys(patch).length > 2) port.postMessage(patch);
    };
    let flushTimer = null;
    const touch = () => { flushTimer ??= setTimeout(() => flush(), 30); };
    // 酒馆里正则要先授权才生效，脚本会去查这两份名单。软件里开着就是授权过。
    const grantRegexes = () => {
        const before = JSON.stringify(extensionSettings);
        extensionSettings.character_allowed_regex = state.character ? [state.character.avatar] : [];
        extensionSettings.preset_allowed_regex = { openai: state.preset && state.presetRegexOn !== false ? [state.presetName] : [] };
        if (before === sentSettings) sentSettings = JSON.stringify(extensionSettings);
    };
    const applyState = patch => {
        flush();
        if (patch.chat) applyChat(patch.chat);
        if (patch.meta) { for (const key of Object.keys(chatMetadata)) delete chatMetadata[key]; Object.assign(chatMetadata, { variables: {} }, patch.meta); sentMeta = JSON.stringify(chatMetadata); }
        if (patch.settings) { _.merge(extensionSettings, patch.settings); if (patch.settings.variables) extensionSettings.variables.global = patch.settings.variables.global || {}; sentSettings = JSON.stringify(extensionSettings); }
        for (const [key, value] of Object.entries(patch.values || {})) state[key] = value;
        if (patch.values && 'preset' in patch.values) { livePreset.load(state.preset); if (state.preset) state.preset = livePreset.live; } else if (patch.values) livePreset.refresh();
        if (patch.preset) livePreset.receive(patch.preset);
        if (patch.values) grantRegexes();
        for (const kind of ['character', 'preset']) if (patch.values?.[kind + 'Vars']) sentVars[kind] = JSON.stringify(state[kind + 'Vars']);
        if (patch.values && 'generating' in patch.values) document.body.dataset.generating = String(!!state.generating);
    };

    /* ───────── 事件 ───────── */
    const tavern_events = Object.freeze({
        APP_READY: 'app_ready', EXTRAS_CONNECTED: 'extras_connected', MESSAGE_SWIPED: 'message_swiped', MESSAGE_SENT: 'message_sent', MESSAGE_RECEIVED: 'message_received',
        MESSAGE_EDITED: 'message_edited', MESSAGE_DELETED: 'message_deleted', MESSAGE_UPDATED: 'message_updated', MESSAGE_FILE_EMBEDDED: 'message_file_embedded',
        MESSAGE_REASONING_EDITED: 'message_reasoning_edited', MESSAGE_REASONING_DELETED: 'message_reasoning_deleted', MESSAGE_SWIPE_DELETED: 'message_swipe_deleted',
        MORE_MESSAGES_LOADED: 'more_messages_loaded', IMPERSONATE_READY: 'impersonate_ready', CHAT_CHANGED: 'chat_id_changed', CHAT_LOADED: 'chatLoaded',
        GENERATION_AFTER_COMMANDS: 'GENERATION_AFTER_COMMANDS', GENERATION_STARTED: 'generation_started', GENERATION_STOPPED: 'generation_stopped', GENERATION_ENDED: 'generation_ended',
        SD_PROMPT_PROCESSING: 'sd_prompt_processing', EXTENSIONS_FIRST_LOAD: 'extensions_first_load', EXTENSION_SETTINGS_LOADED: 'extension_settings_loaded', SETTINGS_LOADED: 'settings_loaded',
        SETTINGS_UPDATED: 'settings_updated', MOVABLE_PANELS_RESET: 'movable_panels_reset', SETTINGS_LOADED_BEFORE: 'settings_loaded_before', SETTINGS_LOADED_AFTER: 'settings_loaded_after',
        CHATCOMPLETION_SOURCE_CHANGED: 'chatcompletion_source_changed', CHATCOMPLETION_MODEL_CHANGED: 'chatcompletion_model_changed', OAI_PRESET_CHANGED_BEFORE: 'oai_preset_changed_before',
        OAI_PRESET_CHANGED_AFTER: 'oai_preset_changed_after', OAI_PRESET_EXPORT_READY: 'oai_preset_export_ready', OAI_PRESET_IMPORT_READY: 'oai_preset_import_ready',
        WORLDINFO_SETTINGS_UPDATED: 'worldinfo_settings_updated', WORLDINFO_UPDATED: 'worldinfo_updated', CHARACTER_EDITOR_OPENED: 'character_editor_opened', CHARACTER_EDITED: 'character_edited',
        CHARACTER_PAGE_LOADED: 'character_page_loaded', USER_MESSAGE_RENDERED: 'user_message_rendered', CHARACTER_MESSAGE_RENDERED: 'character_message_rendered', FORCE_SET_BACKGROUND: 'force_set_background',
        CHAT_DELETED: 'chat_deleted', CHAT_CREATED: 'chat_created', GENERATE_BEFORE_COMBINE_PROMPTS: 'generate_before_combine_prompts', GENERATE_AFTER_COMBINE_PROMPTS: 'generate_after_combine_prompts',
        GENERATE_AFTER_DATA: 'generate_after_data', WORLD_INFO_ACTIVATED: 'world_info_activated', TEXT_COMPLETION_SETTINGS_READY: 'text_completion_settings_ready',
        CHAT_COMPLETION_SETTINGS_READY: 'chat_completion_settings_ready', CHAT_COMPLETION_PROMPT_READY: 'chat_completion_prompt_ready', CHARACTER_FIRST_MESSAGE_SELECTED: 'character_first_message_selected',
        CHARACTER_DELETED: 'characterDeleted', CHARACTER_DUPLICATED: 'character_duplicated', CHARACTER_RENAMED: 'character_renamed', CHARACTER_RENAMED_IN_PAST_CHAT: 'character_renamed_in_past_chat',
        SMOOTH_STREAM_TOKEN_RECEIVED: 'stream_token_received', STREAM_TOKEN_RECEIVED: 'stream_token_received', STREAM_REASONING_DONE: 'stream_reasoning_done', FILE_ATTACHMENT_DELETED: 'file_attachment_deleted',
        WORLDINFO_FORCE_ACTIVATE: 'worldinfo_force_activate', OPEN_CHARACTER_LIBRARY: 'open_character_library', ONLINE_STATUS_CHANGED: 'online_status_changed', IMAGE_SWIPED: 'image_swiped',
        CONNECTION_PROFILE_LOADED: 'connection_profile_loaded', CONNECTION_PROFILE_CREATED: 'connection_profile_created', CONNECTION_PROFILE_DELETED: 'connection_profile_deleted',
        CONNECTION_PROFILE_UPDATED: 'connection_profile_updated', TOOL_CALLS_PERFORMED: 'tool_calls_performed', TOOL_CALLS_RENDERED: 'tool_calls_rendered', CHARACTER_MANAGEMENT_DROPDOWN: 'charManagementDropdown',
        SECRET_WRITTEN: 'secret_written', SECRET_DELETED: 'secret_deleted', SECRET_ROTATED: 'secret_rotated', SECRET_EDITED: 'secret_edited', PRESET_CHANGED: 'preset_changed', PRESET_DELETED: 'preset_deleted',
        PRESET_RENAMED: 'preset_renamed', PRESET_RENAMED_BEFORE: 'preset_renamed_before', MAIN_API_CHANGED: 'main_api_changed', WORLDINFO_ENTRIES_LOADED: 'worldinfo_entries_loaded',
        WORLDINFO_SCAN_DONE: 'worldinfo_scan_done', MEDIA_ATTACHMENT_DELETED: 'media_attachment_deleted'
    });
    const iframe_events = Object.freeze({
        MESSAGE_IFRAME_RENDER_STARTED: 'message_iframe_render_started', MESSAGE_IFRAME_RENDER_ENDED: 'message_iframe_render_ended', GENERATION_REQUESTED: 'js_generation_requested',
        GENERATION_STARTED: 'js_generation_started', STREAM_TOKEN_RECEIVED_FULLY: 'js_stream_token_received_fully', STREAM_TOKEN_RECEIVED_INCREMENTALLY: 'js_stream_token_received_incrementally',
        REASONING_TOKEN_RECEIVED_FULLY: 'js_reasoning_token_received_fully', REASONING_TOKEN_RECEIVED_INCREMENTALLY: 'js_reasoning_token_received_incrementally', GENERATION_ENDED: 'js_generation_ended'
    });
    const eventSource = {
        events: {},
        on(name, listener) { (this.events[name] ||= []).push(listener); announceListeners(); },
        makeFirst(name, listener) { this.removeListener(name, listener); (this.events[name] ||= []).unshift(listener); announceListeners(); },
        makeLast(name, listener) { this.removeListener(name, listener); (this.events[name] ||= []).push(listener); announceListeners(); },
        once(name, listener) { const wrapper = (...args) => { this.removeListener(name, wrapper); return listener(...args); }; wrapper.listener = listener; this.on(name, wrapper); },
        removeListener(name, listener) { const list = this.events[name]; if (!list) return; const index = list.findIndex(item => item === listener || item.listener === listener); if (index >= 0) list.splice(index, 1); },
        // 和酒馆一样按登记顺序一个一个等；某个监听出错不影响后面的。
        async emit(name, ...args) { for (const listener of (this.events[name] || []).slice()) { try { await listener.apply(this, args); } catch (error) { reportError(error, `事件 ${name}`); } } },
        emitAndWait(name, ...args) { for (const listener of (this.events[name] || []).slice()) { try { listener.apply(this, args); } catch (error) { reportError(error, `事件 ${name}`); } } }
    };
    eventSource.addListener = eventSource.on; eventSource.off = eventSource.removeListener;
    let announced = '';
    const announceListeners = _.debounce(() => {
        const names = Object.keys(eventSource.events).filter(name => eventSource.events[name].length).sort(), text = names.join();
        if (text !== announced) { announced = text; post({ type: 'listening', names }); }
    }, 50);

    /* ───────── 宏 ───────── */
    const macroContext = (extra = {}) => RPTavern.createContext({
        char: state.character ? { name: state.character.name, personality: state.character.data.description, first_mes: state.character.data.first_mes, creator_notes: state.character.data.creator_notes,
            tavern: _.pick({ ...state.character.data, ...state.character.data.extensions }, ['personality', 'scenario', 'mes_example', 'system_prompt', 'post_history_instructions', 'depth_prompt', 'character_version']) } : {},
        user: { name: state.userName, description: state.persona }, history: chat.map(row => ({ role: row.is_user ? 'user' : 'assistant', content: row.mes })),
        locals: chatMetadata.variables ||= {}, globals: extensionSettings.variables.global, seed: state.chatId, model: state.model, type: generationType, ...extra
    });
    let generationType = '';
    const customMacros = new Map();
    // 旧写法登记的是文字或函数，只认 {{名字}}；新写法登记一组选项，可以带 :: 分开的参数，参数里的宏先算。
    const callMacro = (name, options, raw, rawArgs) => {
        const args = rawArgs.map(part => substitute(part).trim()), count = Array.isArray(options.unnamedArgs) ? options.unnamedArgs.length : Number(options.unnamedArgs) || 0;
        return String(options.handler({
            name, args, unnamedArgs: args.slice(0, count), list: options.list ? args.slice(count) : null, namedArgs: null, flags: {}, isScoped: false, raw: raw.slice(2, -2), rawOriginal: raw, rawArgs, range: { startOffset: 0, endOffset: raw.length }, globalOffset: 0,
            env: { names: { user: state.userName, char: state.character?.name ?? '', group: state.character?.name ?? '' }, character: state.character?.data || {}, system: { model: state.model }, functions: {}, extra: {} },
            normalize: item => String(item ?? ''), trimContent: item => String(item).trim(), resolve: item => substitute(item), warn: (...items) => console.warn(`[宏 ${name}]`, ...items)
        }) ?? '');
    };
    const expandCustom = text => {
        for (const [name, value] of customMacros) {
            if (typeof value?.handler !== 'function') { text = text.replace(new RegExp(`\\{\\{${_.escapeRegExp(name)}\\}\\}`, 'gi'), () => String(typeof value === 'function' ? value() : value)); continue; }
            const head = new RegExp(`\\{\\{${_.escapeRegExp(name)}(?=::|\\}\\})`, 'gi');
            for (let match; (match = head.exec(text));) {
                const parts = [], start = match.index + match[0].length;
                let depth = 0, from = -1, end = -1;
                for (let index = start; index < text.length - 1; index++) {
                    const pair = text.slice(index, index + 2);
                    if (pair === '{{') { depth++; index++; }
                    else if (pair === '}}') { if (!depth) { end = index; break; } depth--; index++; }
                    else if (pair === '::' && !depth) { if (from >= 0) parts.push(text.slice(from, index)); from = index + 2; index++; }
                }
                if (end < 0) break;
                if (from >= 0) parts.push(text.slice(from, end));
                const result = callMacro(name, value, text.slice(match.index, end + 2), parts);
                text = text.slice(0, match.index) + result + text.slice(end + 2);
                head.lastIndex = match.index + result.length;
            }
        }
        return text;
    };
    const keyNames = new Proxy({}, { get: (_target, key) => String(key).toLowerCase() });
    const macros = {
        register: (name, options) => { customMacros.set(name, options); for (const item of options?.aliases || []) customMacros.set(item.alias ?? item, options); return options; },
        registerAlias: (name, alias) => { if (customMacros.has(name)) customMacros.set(alias, customMacros.get(name)); },
        registry: { registerMacro: (name, options) => macros.register(name, options), registerMacroAlias: (name, alias) => macros.registerAlias(name, alias), unregisterMacro: name => customMacros.delete(name), hasMacro: name => customMacros.has(name), getMacro: name => customMacros.get(name) || null },
        category: keyNames, valueType: keyNames
    };
    const substitute = (text, extra) => {
        let value = String(text ?? '');
        if (!value.includes('{{') && !value.includes('<')) return value;
        for (const [name, replacement] of Object.entries(extra || {})) value = value.replace(new RegExp(`\\{\\{${_.escapeRegExp(name)}\\}\\}`, 'gi'), () => String(typeof replacement === 'function' ? replacement() : replacement));
        if (customMacros.size) value = expandCustom(value);
        return RPTavern.expand(value, macroContext());
    };
    // 「酒馆助手」的变量宏：{{get_message_variable::路径}} 给 JSON，{{format_message_variable::路径}} 给 YAML 并保持缩进。
    const variableKinds = '(message|chat|character|preset|global)';
    const macroLikes = [];
    const hideDollar = value => Array.isArray(value) ? value.map(hideDollar) : isObject(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => !key.startsWith('$')).map(([key, item]) => [key, hideDollar(item)])) : value;
    const macroVariable = (kind, path, context) => {
        const floor = kind === 'message' ? context.message_id ?? _.findLastIndex(chat, row => isObject(row.variables?.[row.swipe_id ?? 0])) : undefined;
        return hideDollar(_.get(floor === -1 ? {} : variablesOf({ type: kind, message_id: floor }), _.unescape(path), null));
    };
    const formatted = (pattern, options) => (context, _whole, prefix, kind, path) => {
        // 一行里可以有好几个，从左往右处理，后面的缩进按前面替换完的长度算。
        const inner = prefix.match(pattern);
        if (inner) prefix = formatted(pattern, options)(context, '', inner[1], inner[2], inner[3]) + prefix.slice(inner[0].length);
        const value = macroVariable(kind, path, context);
        return prefix + (typeof value === 'string' ? value : YAML.stringify(value, options).trimEnd()).replaceAll('\n', '\n' + ' '.repeat(prefix.length));
    };
    const quotedPattern = new RegExp(`^(.*)\\{\\{format_${variableKinds}_variable_quoted::(.*?)\\}\\}`, 'im'), formatPattern = new RegExp(`^(.*)\\{\\{format_${variableKinds}_variable::(.*?)\\}\\}`, 'im');
    macroLikes.push(
        { regex: new RegExp(`\\{\\{get_${variableKinds}_variable::(.*?)\\}\\}`, 'gi'), replace: (context, _whole, kind, path) => { const value = macroVariable(kind, path, context); return typeof value === 'string' ? value : JSON.stringify(value); } },
        { regex: new RegExp(quotedPattern.source, 'gim'), replace: formatted(quotedPattern, { blockQuote: 'literal', defaultKeyType: 'PLAIN', defaultStringType: 'QUOTE_DOUBLE' }) },
        { regex: new RegExp(formatPattern.source, 'gim'), replace: formatted(formatPattern, { blockQuote: 'literal' }) }
    );
    const replaceMacroLikes = (text, context = {}) => {
        let value = String(text ?? '');
        if (!value) return value;
        for (const item of macroLikes) { item.regex.lastIndex = 0; value = value.replace(item.regex, (...args) => item.replace(context, ...args)); }
        return value;
    };

    /* ───────── 变量 ───────── */
    const floorOf = id => {
        const index = id === undefined || id === 'latest' ? -1 : Number(id);
        if (!(index >= -chat.length && index < chat.length)) throw Error(`提供的消息楼层号 '${id}' 超出了范围 [${-chat.length}, ${chat.length})`);
        return index;
    };
    const findScript = id => state.scripts.find(script => script.id === id);
    const variablesOf = (option = {}) => {
        switch (option.type || 'chat') {
            case 'message': {
                const index = floorOf(option.message_id);
                const row = option.message_id === undefined || option.message_id === 'latest' ? chat.filter(item => !item.is_system).at(-1) : chat.at(index);
                return row?.variables?.[row.swipe_id ?? 0] ?? {};
            }
            case 'chat': return chatMetadata.variables ||= {};
            case 'character': return state.characterVars;
            case 'preset': return state.presetVars;
            case 'global': return extensionSettings.variables.global;
            case 'script': if (!option.script_id) throw Error('获取变量失败，未指定 script_id'); return findScript(option.script_id)?.data ?? {};
            case 'extension': return extensionSettings[option.extension_id] ?? {};
            default: throw Error(`不认识的变量类型 ${option.type}`);
        }
    };
    const setRowVariables = (row, value, swipe = row.swipe_id ?? 0) => {
        const length = Math.max(row.swipes?.length ?? 1, swipe + 1), old = row.variables || [];
        row.variables = _.range(length).map(index => index === swipe ? value : old[index] ?? {});
    };
    const replaceVariables = (value, option = {}) => {
        switch (option.type || 'chat') {
            case 'message': setRowVariables(chat.at(floorOf(option.message_id)), value); break;
            case 'chat': chatMetadata.variables = value; break;
            case 'character': state.characterVars = value; break;
            case 'preset': state.presetVars = value; break;
            case 'global': extensionSettings.variables.global = value; break;
            case 'script': { const script = findScript(option.script_id); if (script) { script.data = value; script.dirty = true; } break; }
            case 'extension': extensionSettings[option.extension_id] = value; break;
            default: throw Error(`不认识的变量类型 ${option.type}`);
        }
        touch();
    };
    const keepArrays = (_old, next) => Array.isArray(next) ? next : undefined;
    const updateVariablesWith = (updater, option) => {
        const result = updater(copy(variablesOf(option)));
        if (typeof result?.then === 'function') return result.then(value => { replaceVariables(value, option); return value; });
        replaceVariables(result, option);
        return result;
    };
    // 脚本里写 type: 'script' 不必带编号，指的就是它自己。
    const bindVariables = scriptId => {
        const own = option => option?.type === 'script' ? { ...option, script_id: option.script_id || scriptId() } : option || { type: 'chat' };
        return {
            getVariables: option => copy(variablesOf(own(option))), replaceVariables: (value, option) => replaceVariables(value, own(option)),
            updateVariablesWith: (updater, option) => updateVariablesWith(updater, own(option)),
            insertOrAssignVariables: (value, option) => updateVariablesWith(old => _.mergeWith(old, value, keepArrays), own(option)),
            insertVariables: (value, option) => updateVariablesWith(old => _.mergeWith({}, value, old, keepArrays), own(option)),
            deleteVariable: (path, option) => { let occurred = false; const variables = updateVariablesWith(old => { occurred = _.unset(old, path); return old; }, own(option)); return { variables, delete_occurred: occurred }; }
        };
    };

    /* ───────── 聊天楼层 ───────── */
    const roleOf = row => row.extra?.type === 'narrator' ? (row.is_user ? 'unknown' : 'system') : row.is_user ? 'user' : 'assistant';
    const rangeOf = input => {
        const last = chat.length - 1, place = value => _.clamp(value < 0 ? last + value + 1 : value, 0, last), text = substitute(String(input)).trim();
        const single = /^(-?\d+)$/.exec(text), pair = /^(-?\d+)-(-?\d+)$/.exec(text);
        if (single) return [place(+single[1]), place(+single[1])];
        return pair ? _.sortBy([place(+pair[1]), place(+pair[2])]) : null;
    };
    const getChatMessages = (input, { role = 'all', hide_state = 'all', include_swipes = false } = {}) => {
        const range = chat.length ? rangeOf(input) : null;
        if (!range) return [];
        const result = [];
        for (let id = range[0]; id <= range[1]; id++) {
            const row = chat[id], kind = row && roleOf(row);
            if (!row || (role !== 'all' && kind !== role) || (hide_state !== 'all' && (hide_state === 'hidden') !== !!row.is_system)) continue;
            const swipe_id = row.swipe_id ?? 0, source = row.swipes ?? [row.mes], swipes = source.map(item => item ?? '');
            const swipes_data = source.map((_item, index) => row.variables?.[index] ?? {}), swipes_info = source.map((_item, index) => row.swipe_info?.[index] ?? (index === swipe_id ? row.extra : null) ?? {});
            const base = { message_id: id, name: row.name, role: kind, is_hidden: !!row.is_system };
            result.push(include_swipes ? { ...base, swipe_id, swipes, swipes_data, swipes_info }
                : { ...base, message: row.mes ?? '', data: swipes_data[swipe_id] ?? {}, extra: swipes_info[swipe_id] ?? {}, swipe_id, swipes, swipes_data });
        }
        return copy(result);
    };
    const refreshFloors = async (refresh, floors) => {
        flush();
        if (refresh === 'all') await call('refresh', null);
        else if (refresh !== 'none' && floors.length) await call('refresh', floors);
    };
    const setChatMessages = async (items, { refresh = 'affected' } = {}) => {
        const merged = new Map();
        for (const item of items) { const id = item.message_id < 0 ? chat.length + item.message_id : Number(item.message_id); merged.set(id, { ...merged.get(id), ...item, message_id: id }); }
        for (const [id, item] of [...merged].sort((a, b) => a[0] - b[0])) {
            const row = chat[id];
            if (!row) continue;
            if (item.name !== undefined) row.name = item.name;
            if (item.role !== undefined) { row.is_user = item.role === 'user'; row.extra = item.role === 'system' ? { ...row.extra, type: 'narrator' } : _.omit(row.extra, 'type'); }
            if (item.is_hidden !== undefined) row.is_system = !!item.is_hidden;
            if (item.message !== undefined || item.data !== undefined) {
                if (item.message !== undefined) { row.mes = String(item.message); if (row.swipes) row.swipes = row.swipes.map((old, index) => index === (row.swipe_id ?? 0) ? row.mes : old); }
                if (item.data !== undefined) setRowVariables(row, item.data);
                if (item.extra !== undefined) row.extra = item.extra;
            } else if (['swipe_id', 'swipes', 'swipes_data', 'swipes_info'].some(key => item[key] !== undefined)) {
                const length = _.max([item.swipes?.length, item.swipes_data?.length, item.swipes_info?.length]) ?? row.swipes?.length ?? 1;
                const swipe = _.clamp(item.swipe_id ?? row.swipe_id ?? 0, 0, length - 1), swipes = item.swipes ?? row.swipes ?? [row.mes], data = item.swipes_data ?? row.variables ?? [{}], info = item.swipes_info ?? row.swipe_info ?? [{}];
                row.swipes = _.range(length).map(index => swipes[index] ?? ''); row.variables = _.range(length).map(index => data[index] ?? {}); row.swipe_info = _.range(length).map(index => info[index] ?? {});
                row.swipe_id = swipe; row.mes = row.swipes[swipe]; row.extra = row.swipe_info[swipe];
            } else if (item.extra !== undefined) row.extra = item.extra;
        }
        await refreshFloors(refresh, [...merged.keys()]);
    };
    const newRow = item => ({
        name: item.name ?? (item.role === 'system' ? 'system' : item.role === 'user' ? state.userName : state.character?.name ?? ''), is_user: item.role === 'user', is_system: !!item.is_hidden,
        mes: String(item.message ?? ''), send_date: new Date().toISOString(), extra: { ...item.extra, ...(item.role === 'system' ? { type: 'narrator' } : {}) }, swipe_id: 0, swipes: [String(item.message ?? '')],
        ...(item.data ? { variables: [item.data] } : {})
    });
    const createChatMessages = async (items, { insert_at, insert_before = 'end', refresh = 'affected' } = {}) => {
        const wanted = insert_at ?? insert_before, at = wanted === 'end' ? chat.length : wanted < 0 ? Math.max(0, chat.length + wanted) : Math.min(wanted, chat.length), rows = items.map(newRow);
        chat.splice(at, 0, ...rows);
        await refreshFloors(refresh === 'none' ? 'none' : 'all', rows.map((_row, index) => at + index));
        if (refresh === 'none') return;
        for (const [index, row] of rows.entries()) {
            await eventSource.emit(row.is_user ? tavern_events.MESSAGE_SENT : tavern_events.MESSAGE_RECEIVED, at + index, 'extension');
            await eventSource.emit(row.is_user ? tavern_events.USER_MESSAGE_RENDERED : tavern_events.CHARACTER_MESSAGE_RENDERED, at + index);
        }
    };
    const deleteChatMessages = async (ids, { refresh = 'affected' } = {}) => {
        const drop = new Set(ids.map(id => id < 0 ? chat.length + id : Number(id)));
        const rest = chat.filter((_row, index) => !drop.has(index));
        if (rest.length === chat.length) return;
        chat.length = 0; rest.forEach(row => chat.push(row));
        await refreshFloors(refresh === 'none' ? 'none' : 'all', []);
        if (refresh !== 'none') await eventSource.emit(tavern_events.MESSAGE_DELETED, chat.length);
    };
    const rotateChatMessages = async (begin, middle, end, { refresh = 'affected' } = {}) => {
        const part = chat.slice(begin, end), cut = middle - begin;
        chat.splice(begin, end - begin, ...part.slice(cut), ...part.slice(0, cut));
        await refreshFloors(refresh === 'none' ? 'none' : 'all', []);
    };

    /* ───────── 世界书 ───────── */
    const positions = ['before_character_definition', 'after_character_definition', 'before_author_note', 'after_author_note', 'at_depth', 'before_example_messages', 'after_example_messages', 'outlet'];
    const logics = ['and_any', 'not_all', 'not_any', 'and_all'], roles = ['system', 'user', 'assistant'];
    const keyText = key => key instanceof RegExp ? key.toString() : String(key);
    const keyValue = key => { const match = /^\/([\s\S]+)\/([gimsuy]*)$/.exec(key); if (!match) return key; try { return new RegExp(match[1], match[2]); } catch (_) { return key; } };
    // 软件给的是酒馆世界书文件里的写法，下面两套是酒馆助手新旧两代接口各自的写法。
    const toWorldbook = raw => ({
        uid: raw.uid, name: raw.comment ?? '', enabled: !raw.disable,
        strategy: { type: raw.constant ? 'constant' : raw.vectorized ? 'vectorized' : 'selective', keys: (raw.key || []).map(keyValue), keys_secondary: { logic: logics[raw.selectiveLogic ?? 0], keys: (raw.keysecondary || []).map(keyValue) }, scan_depth: raw.scanDepth ?? 'same_as_global' },
        position: { type: positions[raw.position ?? 0] || positions[0], role: roles[raw.role ?? 0] || 'system', depth: raw.depth ?? 4, order: raw.order ?? 100 },
        content: raw.content ?? '', probability: raw.useProbability === false ? 100 : raw.probability ?? 100,
        recursion: { prevent_incoming: !!raw.excludeRecursion, prevent_outgoing: !!raw.preventRecursion, delay_until: raw.delayUntilRecursion === true ? 1 : Number(raw.delayUntilRecursion) || null },
        effect: { sticky: raw.sticky || null, cooldown: raw.cooldown || null, delay: raw.delay || null },
        extra: _.pick(raw, ['caseSensitive', 'matchWholeWords', 'group', 'groupOverride', 'groupWeight', 'useGroupScoring', 'automationId', 'displayIndex'])
    });
    const fromWorldbook = (entry, raw = {}) => {
        const { strategy = {}, position = {}, recursion = {}, effect = {} } = entry, next = { ...raw, ...entry.extra };
        const put = (key, value) => { if (value !== undefined) next[key] = value; };
        put('uid', entry.uid); put('comment', entry.name); put('content', entry.content); put('probability', entry.probability); if (entry.enabled !== undefined) next.disable = !entry.enabled;
        if (strategy.type) { next.constant = strategy.type === 'constant'; next.vectorized = strategy.type === 'vectorized'; }
        if (strategy.keys) next.key = strategy.keys.map(keyText);
        if (strategy.keys_secondary) { if (strategy.keys_secondary.keys) next.keysecondary = strategy.keys_secondary.keys.map(keyText); if (strategy.keys_secondary.logic) next.selectiveLogic = logics.indexOf(strategy.keys_secondary.logic); next.selective = true; }
        if (strategy.scan_depth !== undefined) next.scanDepth = strategy.scan_depth === 'same_as_global' ? null : strategy.scan_depth;
        if (position.type) next.position = Math.max(0, positions.indexOf(position.type)); if (position.role) next.role = roles.indexOf(position.role); put('depth', position.depth); put('order', position.order);
        put('excludeRecursion', recursion.prevent_incoming); put('preventRecursion', recursion.prevent_outgoing); if (recursion.delay_until !== undefined) next.delayUntilRecursion = recursion.delay_until ?? false;
        put('sticky', effect.sticky); put('cooldown', effect.cooldown); put('delay', effect.delay);
        return next;
    };
    const oldPosition = raw => raw.position === 4 ? 'at_depth_as_' + (roles[raw.role ?? 0] || 'system') : positions[raw.position ?? 0];
    const toLorebook = (raw, index) => ({
        uid: raw.uid, display_index: raw.displayIndex ?? index, comment: raw.comment ?? '', enabled: !raw.disable, type: raw.constant ? 'constant' : raw.vectorized ? 'vectorized' : 'selective',
        position: oldPosition(raw), depth: raw.position === 4 ? raw.depth ?? 4 : null, order: raw.order ?? 100, probability: raw.probability ?? 100, keys: raw.key || [], logic: logics[raw.selectiveLogic ?? 0], filters: raw.keysecondary || [],
        scan_depth: raw.scanDepth ?? 'same_as_global', case_sensitive: raw.caseSensitive ?? 'same_as_global', match_whole_words: raw.matchWholeWords ?? 'same_as_global', use_group_scoring: raw.useGroupScoring ?? 'same_as_global',
        automation_id: raw.automationId || null, exclude_recursion: !!raw.excludeRecursion, prevent_recursion: !!raw.preventRecursion, delay_until_recursion: raw.delayUntilRecursion ?? false, content: raw.content ?? '',
        group: raw.group ?? '', group_prioritized: !!raw.groupOverride, group_weight: raw.groupWeight ?? 100, sticky: raw.sticky || null, cooldown: raw.cooldown || null, delay: raw.delay || null
    });
    const fromLorebook = (entry, raw = {}) => {
        const next = { ...raw }, same = value => value === 'same_as_global' ? null : value;
        const put = (key, value) => { if (value !== undefined) next[key] = value; };
        put('uid', entry.uid); put('comment', entry.comment); put('content', entry.content); put('order', entry.order); put('probability', entry.probability); put('key', entry.keys); put('keysecondary', entry.filters); put('group', entry.group);
        put('displayIndex', entry.display_index); put('scanDepth', same(entry.scan_depth)); put('caseSensitive', same(entry.case_sensitive)); put('matchWholeWords', same(entry.match_whole_words)); put('useGroupScoring', same(entry.use_group_scoring));
        put('excludeRecursion', entry.exclude_recursion); put('preventRecursion', entry.prevent_recursion); put('delayUntilRecursion', entry.delay_until_recursion); put('groupOverride', entry.group_prioritized); put('groupWeight', entry.group_weight);
        put('sticky', entry.sticky); put('cooldown', entry.cooldown); put('delay', entry.delay); put('automationId', entry.automation_id);
        if (entry.enabled !== undefined) next.disable = !entry.enabled;
        if (entry.type) { next.constant = entry.type === 'constant'; next.vectorized = entry.type === 'vectorized'; }
        if (entry.logic) next.selectiveLogic = logics.indexOf(entry.logic);
        if (entry.position) { const depth = /^at_depth_as_(\w+)$/.exec(entry.position); next.position = depth ? 4 : Math.max(0, positions.indexOf(entry.position)); if (depth) next.role = roles.indexOf(depth[1]); }
        if (entry.depth !== undefined && entry.depth !== null) next.depth = entry.depth;
        return next;
    };
    const readBook = name => call('world.get', name);
    const writeBook = async (name, entries) => {
        const used = new Set(entries.map(entry => entry.uid).filter(Number.isInteger));
        let next = 0;
        for (const entry of entries) if (!Number.isInteger(entry.uid)) { while (used.has(next)) next++; entry.uid = next; used.add(next); }
        await call('world.set', name, entries);
        await eventSource.emit(tavern_events.WORLDINFO_UPDATED, name, { entries: Object.fromEntries(entries.map(entry => [entry.uid, entry])) });
        return entries;
    };
    const mergeBook = (entries, raws, convert) => { const old = new Map(raws.map(raw => [raw.uid, raw])); return entries.map(entry => convert(entry, old.get(entry.uid))); };
    const bookApi = {
        getWorldbookNames: () => state.bookNames.slice(), getGlobalWorldbookNames: () => [], rebindGlobalWorldbooks: async () => {}, rebindCharWorldbooks: async () => {}, rebindChatWorldbook: async () => {},
        getCharWorldbookNames: () => ({ primary: state.bookName || null, additional: [] }), getChatWorldbookName: () => null, getOrCreateChatWorldbook: async () => state.bookName,
        getWorldbook: async name => (await readBook(name)).map(toWorldbook),
        replaceWorldbook: async (name, entries) => { await writeBook(name, mergeBook(entries, await readBook(name), fromWorldbook)); },
        updateWorldbookWith: async (name, updater) => { const raws = await readBook(name), next = await updater(raws.map(toWorldbook)); return (await writeBook(name, mergeBook(next, raws, fromWorldbook))).map(toWorldbook); },
        createWorldbookEntries: async (name, items) => { const raws = await readBook(name), fresh = items.map(item => fromWorldbook({ enabled: true, name: '', content: '', ..._.omit(item, 'uid') })); const all = await writeBook(name, [...raws, ...fresh]); return { worldbook: all.map(toWorldbook), new_entries: fresh.map(toWorldbook) }; },
        deleteWorldbookEntries: async (name, predicate) => { const raws = await readBook(name), gone = raws.filter(raw => predicate(toWorldbook(raw))), kept = raws.filter(raw => !gone.includes(raw)); await writeBook(name, kept); return { worldbook: kept.map(toWorldbook), deleted_entries: gone.map(toWorldbook) }; },
        createWorldbook: async () => unsupported('新建世界书'), createOrReplaceWorldbook: async (name, entries = []) => { if (!state.bookNames.includes(name)) unsupported('新建世界书'); await bookApi.replaceWorldbook(name, entries); return false; }, deleteWorldbook: async () => unsupported('删除世界书'),
        getLorebookEntries: async (name, { filter = 'none' } = {}) => { const list = (await readBook(name)).map(toLorebook); return filter === 'none' ? list : list.filter(entry => Object.entries(filter).every(([key, value]) => Array.isArray(value) ? value.every(item => entry[key]?.includes(item)) : typeof value === 'string' && typeof entry[key] === 'string' ? entry[key].includes(value) : entry[key] === value)); },
        replaceLorebookEntries: async (name, entries) => { await writeBook(name, mergeBook(entries, await readBook(name), fromLorebook)); },
        updateLorebookEntriesWith: async (name, updater) => { const raws = await readBook(name), next = await updater(raws.map(toLorebook)); return (await writeBook(name, mergeBook(next, raws, fromLorebook))).map(toLorebook); },
        setLorebookEntries: async (name, entries) => { const raws = await readBook(name), patch = new Map(entries.map(entry => [entry.uid, entry])); return (await writeBook(name, raws.map(raw => patch.has(raw.uid) ? fromLorebook(patch.get(raw.uid), raw) : raw))).map(toLorebook); },
        createLorebookEntries: async (name, items) => { const raws = await readBook(name), fresh = items.map(item => fromLorebook({ enabled: true, comment: '', content: '', ..._.omit(item, 'uid') })); const all = await writeBook(name, [...raws, ...fresh]); return { entries: all.map(toLorebook), new_uids: fresh.map(raw => raw.uid) }; },
        createLorebookEntry: async (name, item) => (await bookApi.createLorebookEntries(name, [item])).new_uids[0],
        deleteLorebookEntries: async (name, uids) => { const raws = await readBook(name), kept = raws.filter(raw => !uids.includes(raw.uid)); await writeBook(name, kept); return { entries: kept.map(toLorebook), delete_occurred: kept.length < raws.length }; },
        deleteLorebookEntry: async (name, uid) => (await bookApi.deleteLorebookEntries(name, [uid])).delete_occurred,
        getLorebookSettings: () => ({ selected_global_lorebooks: [], scan_depth: 2, context_percentage: 100, budget_cap: 0, min_activations: 0, max_depth: 0, max_recursion_steps: 0, insertion_strategy: 'character_first', include_names: true, recursive: true, case_sensitive: false, match_whole_words: true, use_group_scoring: false, overflow_alert: false, ...state.worldSettings }),
        setLorebookSettings: settings => { state.worldSettings = { ...state.worldSettings, ...settings }; post({ type: 'worldSettings', settings: state.worldSettings }); },
        getLorebooks: () => state.bookNames.slice(), createLorebook: async () => unsupported('新建世界书'), deleteLorebook: async () => unsupported('删除世界书'),
        getCharLorebooks: () => ({ primary: state.bookName || null, additional: [] }), getCurrentCharPrimaryLorebook: () => state.bookName || null, setCurrentCharLorebooks: async () => {}, getChatLorebook: () => null, setChatLorebook: async () => {}, getOrCreateChatLorebook: async () => state.bookName
    };

    /* ───────── 正则 ───────── */
    const sourceIds = { user_input: 1, ai_output: 2, slash_command: 3, world_info: 5, reasoning: 6 };
    const toRegex = (raw, scope) => ({
        id: raw.id, script_name: raw.scriptName ?? '', enabled: !raw.disabled, scope, find_regex: raw.findRegex ?? '', replace_string: raw.replaceString ?? '', trim_strings: raw.trimStrings || [],
        source: _.mapValues(sourceIds, id => (raw.placement || []).includes(id)), destination: { display: !!raw.markdownOnly, prompt: !!raw.promptOnly }, run_on_edit: !!raw.runOnEdit, min_depth: raw.minDepth ?? null, max_depth: raw.maxDepth ?? null
    });
    const fromRegex = item => ({
        id: item.id || uuid(), scriptName: item.script_name ?? '', disabled: item.enabled === false, findRegex: item.find_regex ?? '', replaceString: item.replace_string ?? '', trimStrings: item.trim_strings || [],
        placement: Object.entries(sourceIds).filter(([name]) => item.source?.[name]).map(([, id]) => id), markdownOnly: !!item.destination?.display, promptOnly: !!item.destination?.prompt, runOnEdit: item.run_on_edit !== false, substituteRegex: 0,
        minDepth: item.min_depth ?? null, maxDepth: item.max_depth ?? null
    });
    const regexScope = option => typeof option === 'string' ? option : option?.type || (option?.scope === 'all' ? 'all' : option?.scope) || 'all';
    const regexesOf = kind => kind === 'preset' ? livePreset.regexes() : state.regexes[kind] || [];
    const getTavernRegexes = option => { const scope = regexScope(option); return copy((scope === 'all' ? ['global', 'character'] : [scope]).flatMap(kind => regexesOf(kind).map(raw => toRegex(raw, kind)))); };
    const replaceTavernRegexes = async (items, option) => {
        const scope = regexScope(option), kinds = scope === 'all' ? ['global', 'character'] : [scope];
        for (const kind of kinds) {
            const raws = items.filter(item => scope !== 'all' || (item.scope || 'character') === kind).map(fromRegex);
            if (kind === 'preset') { await livePreset.setRegexes(raws); continue; }
            state.regexes[kind] = raws;
            await call('regex.set', kind, raws);
        }
    };
    const formatAsTavernRegexedString = (text, source, destination, { depth } = {}) => {
        const role = { user_input: 'user', ai_output: 'assistant', world_info: 'world' }[source];
        if (!role) return text;
        const context = macroContext();
        return [...regexesOf('global'), ...(state.presetRegexOn === false ? [] : regexesOf('preset')), ...regexesOf('character')].map(RPTavern.convertRegex).filter(script => script.enabled !== false)
            .reduce((value, script) => RPTavern.runRegex(script, value, { isDisplay: destination === 'display', isPrompt: destination === 'prompt', role, depth: depth ?? null, context }), String(text ?? ''));
    };

    /* ───────── 预设 ───────── */
    // 改预设的几条路都在 tavern-live-preset.js 里归到一处。存好以后发出“设置已更新”，脚本等着它刷新自己的界面。
    const livePreset = window.RPTavernLivePreset.create({ getState: () => state, call, unsupported, uuid, countTokens, onSaved: () => { eventSource.emit(tavern_events.SETTINGS_UPDATED); } });

    /* ───────── 弹窗与提示 ───────── */
    const POPUP_TYPE = { TEXT: 1, CONFIRM: 2, INPUT: 3, DISPLAY: 4, CROP: 5 }, POPUP_RESULT = { AFFIRMATIVE: 1, NEGATIVE: 0, CANCELLED: null, ...Object.fromEntries(_.range(1, 10).map(index => ['CUSTOM' + index, 1000 + index])) };
    class Popup {
        constructor(content, type = POPUP_TYPE.TEXT, inputValue = '', options = {}) {
            this.type = type; this.options = options || {}; this.value = null; this.result = undefined; this.inputResults = new Map();
            const { okButton, cancelButton, rows = 1, placeholder, wide, wider, large, leftAlign, customButtons = [], customInputs = [] } = this.options;
            const dlg = this.dlg = document.createElement('dialog');
            dlg.className = `popup${wide ? ' wide_dialogue_popup' : ''}${wider ? ' wider_dialogue_popup' : ''}${large ? ' large_dialogue_popup' : ''}${leftAlign ? ' left_aligned_dialogue_popup' : ''}`;
            dlg.innerHTML = '<div class="popup-body"><div class="popup-content"></div><div class="popup-inputs"></div><textarea class="popup-input text_pole result-control"></textarea><div class="popup-controls"></div><div class="popup-button-close menu_button" title="关闭">×</div></div>';
            this.body = dlg.querySelector('.popup-body'); this.content = dlg.querySelector('.popup-content'); this.mainInput = dlg.querySelector('.popup-input'); this.controls = dlg.querySelector('.popup-controls'); this.closeButton = dlg.querySelector('.popup-button-close');
            $(this.content).append(typeof content === 'string' ? content : content ?? '');
            this.mainInput.value = inputValue ?? ''; this.mainInput.rows = rows; if (placeholder) this.mainInput.placeholder = placeholder;
            this.mainInput.hidden = type !== POPUP_TYPE.INPUT; this.closeButton.hidden = type !== POPUP_TYPE.DISPLAY;
            for (const input of customInputs || []) { const label = document.createElement('label'); label.innerHTML = input.type === 'text' ? `<span></span><input type="text">` : `<input type="checkbox"><span></span>`; label.querySelector('span').textContent = input.label ?? ''; const field = label.querySelector('input'); field.id = input.id; if (input.type === 'text') field.value = input.defaultState ?? ''; else field.checked = !!input.defaultState; dlg.querySelector('.popup-inputs').append(label); }
            const button = (text, result, extra = '') => { const node = document.createElement('div'); node.className = `menu_button result-control ${extra}`; node.tabIndex = 0; node.textContent = text; node.addEventListener('click', () => this.complete(result)); this.controls.append(node); return node; };
            customButtons?.forEach((item, index) => { const spec = typeof item === 'string' ? { text: item } : item, node = button(spec.text ?? '', spec.result ?? 1001 + index, 'popup-button-custom ' + [].concat(spec.classes || []).join(' ')); if (spec.action) node.addEventListener('click', () => spec.action(this)); });
            if (type !== POPUP_TYPE.DISPLAY) {
                this.okButton = button(typeof okButton === 'string' ? okButton : type === POPUP_TYPE.CONFIRM ? '是' : '确定', 1, 'popup-button-ok'); if (okButton === false) this.okButton.hidden = true;
                if (cancelButton !== false && (type !== POPUP_TYPE.TEXT || cancelButton)) this.cancelButton = button(typeof cancelButton === 'string' ? cancelButton : type === POPUP_TYPE.CONFIRM ? '否' : '取消', 0, 'popup-button-cancel');
            } else if (!customButtons?.length) this.controls.hidden = true;
            this.closeButton.addEventListener('click', () => this.complete(null));
            dlg.addEventListener('cancel', event => { event.preventDefault(); this.complete(null); });
        }
        async show() {
            this.dlg.autofocus = true; document.body.append(this.dlg); this.dlg.showModal(); openPopups.add(this); watchUi();
            const done = new Promise(resolve => { this.finish = resolve; });
            if (this.type === POPUP_TYPE.INPUT) this.mainInput.focus();
            try { await this.options.onOpen?.(this); } catch (error) { reportError(error, '弹窗'); }
            return done;
        }
        async complete(result) {
            if (this.closed) return this.value;
            const value = this.type === POPUP_TYPE.INPUT ? (result >= 1 ? this.mainInput.value : result === 0 ? false : null) : result;
            const before = [this.result, this.value]; this.result = result; this.value = value;
            for (const field of this.dlg.querySelectorAll('.popup-inputs input')) this.inputResults.set(field.id, field.type === 'checkbox' ? field.checked : field.value);
            if (this.options.onClosing) { const allowed = await this.options.onClosing(this); if (allowed === false) { [this.result, this.value] = before; return; } }
            this.closed = true; openPopups.delete(this); this.dlg.close(); this.dlg.remove(); watchUi();
            try { await this.options.onClose?.(this); } catch (error) { reportError(error, '弹窗'); }
            this.finish?.(value); return value;
        }
        completeAffirmative() { return this.complete(1); }
        completeNegative() { return this.complete(0); }
        completeCancelled() { return this.complete(null); }
        static get util() { return { popups: [...openPopups], isPopupOpen: () => openPopups.size > 0 }; }
    }
    const openPopups = new Set(), popupHead = (title, text) => `${title ? `<h3>${title}</h3>` : ''}${text ?? ''}`;
    Popup.show = {
        input: (title, text, value = '', options) => new Popup(popupHead(title, text), POPUP_TYPE.INPUT, value, options).show(),
        confirm: (title, text, options) => new Popup(popupHead(title, text), POPUP_TYPE.CONFIRM, '', options).show(),
        text: (title, text, options) => new Popup(popupHead(title, text), POPUP_TYPE.TEXT, '', options).show()
    };
    const callGenericPopup = (content, type, value, options) => new Popup(content, type, value, options).show();
    const callPopup = (content, type, value, options) => callGenericPopup(content, { confirm: 2, input: 3, text: 1, display: 4 }[type] ?? 1, value, options);
    const toastr = { options: {}, ...Object.fromEntries(['success', 'info', 'warning', 'error'].map(level => [level, (text, title, options) => { notice(level, text, title); return $('<div>').on('click', options?.onclick || _.noop); }])), clear() {}, remove() {}, subscribe() {} };

    /* ───────── 让脚本画的东西看得见 ───────── */
    // 这一页平时完全透明、不挡操作。脚本弹窗时整页显示；脚本挂了悬浮按钮之类，就只露出它占的那几块。
    const stage = document.getElementById('rp-tavern-stage'), root = document.documentElement;
    let uiTimer = 0, shownUi = '', livelyUntil = 0;
    const isDrawn = node => node !== stage && node !== document.body && node !== document.head && !/^(?:SCRIPT|STYLE|LINK|TEMPLATE)$/.test(node.tagName) && !node.classList.contains('rp-script-frame');
    const drawn = () => [...document.body.children, ...root.children].filter(isDrawn);
    const isClear = color => color === 'transparent' || /^rgba\([^)]*,\s*0\)$|\/\s*0\)$/.test(color);
    const hasWords = node => [...node.childNodes].some(child => child.nodeType === 3 && child.nodeValue.trim());
    // 看得见的阴影，伸到外面多远。
    const shadowsOf = style => `${style.boxShadow === 'none' ? '' : style.boxShadow},${/drop-shadow/.test(style.filter) ? style.filter : ''}`
        .match(/(?:rgba?|color)\([^)]*\)(?: -?[\d.]+px){2,4}(?: inset)?/g)?.filter(part => !isClear(part.slice(0, part.indexOf(')') + 1))) || [];
    const reachOf = part => { const [x, y, blur = 0, spread = 0] = part.slice(part.indexOf(')')).match(/-?[\d.]+(?=px)/g).map(Number); return part.endsWith('inset') ? 0 : Math.ceil(Math.max(Math.abs(x), Math.abs(y)) + blur + spread); };
    // 自己有没有画出东西：字、图片一类的元素、底色、图案、边框、阴影，或者用样式加在前后的。
    const paints = (node, style) => hasWords(node) || /^(?:img|svg|canvas|video|iframe|input|textarea|select|button|progress|meter|hr)$/i.test(node.tagName)
        || !isClear(style.backgroundColor) || style.backgroundImage !== 'none' || shadowsOf(style).length > 0
        || ['Top', 'Right', 'Bottom', 'Left'].some(side => parseFloat(style[`border${side}Width`]) > 0 && !isClear(style[`border${side}Color`]))
        || ['::before', '::after'].some(part => !/^(?:none|normal)$/.test(getComputedStyle(node, part).content));
    // 露出来的那几块会接走手指，所以只算真正画了东西的，或者脚本要拿来接手指的。
    // 脚本常用一整屏的透明外壳装悬浮球，手指本来能穿过去；把它算进来，软件自己的页面就滑不动、也点不到了。
    const visibleBoxes = nodes => {
        if (openPopups.size) return 'full';
        const solid = [], decor = [], queue = nodes.map(node => [node, false]), screen = innerWidth * innerHeight;
        for (let index = 0; index < queue.length && index < 500; index++) {
            const [node, covered] = queue[index], style = getComputedStyle(node);
            // 整块透明或者没摆出来的，里面也看不见。
            if (style.display === 'none' || +style.opacity === 0) continue;
            let mine = covered;
            // 外面那块已经算过的，只再看会跑到外面去的。
            if (style.visibility !== 'hidden' && (!covered || ['fixed', 'absolute'].includes(style.position))) {
                const rect = node.getBoundingClientRect(), passes = style.pointerEvents === 'none';
                // 手指能穿过去的只当装饰：太大的不显示，不能让它挡住操作；带字的是提示，放宽一些。
                if (rect.width >= 2 && rect.height >= 2 && (!passes || rect.width * rect.height < screen / (hasWords(node) ? 2 : 8) && paints(node, style))) {
                    // 最后一个数是阴影伸出去多少，软件那边看地方够不够再决定留不留。
                    (passes ? decor : solid).push([Math.floor(rect.left), Math.floor(rect.top), Math.ceil(rect.width), Math.ceil(rect.height), Math.min(22, Math.max(0, ...shadowsOf(style).map(reachOf)))]);
                    mine = true;
                }
            }
            for (const child of [...node.children, ...(node.shadowRoot?.children || [])]) queue.push([child, mine]);
        }
        if (solid.length > 60) return 'full';
        return solid.length + decor.length > 60 ? solid : [...solid, ...decor];
    };
    // 位置多半不动，平时一秒看一次就够；刚有动静、或者自己在动的时候看得勤一些。
    const watchUi = () => {
        clearTimeout(uiTimer);
        const nodes = drawn(), boxes = visibleBoxes(nodes), text = JSON.stringify(boxes), now = Date.now();
        if (text !== shownUi) { shownUi = text; livelyUntil = Math.max(livelyUntil, now + 1500); post({ type: 'ui', boxes }); }
        const shown = boxes === 'full' || boxes.length > 0;
        if (now < livelyUntil) uiTimer = setTimeout(watchUi, 120);
        else if (shown) uiTimer = setTimeout(watchUi, nodes.some(node => node.getAnimations?.({ subtree: true }).some(item => item.playState === 'running')) ? 240 : 1000);
    };
    const stirUi = _.throttle((time = 1500) => { livelyUntil = Math.max(livelyUntil, Date.now() + (time > 0 ? time : 1500)); watchUi(); }, 100);
    // 面板常常先建好藏着，点了按钮才换样式露出来；图片也可能过一会儿才载入。这些都不算“多了一个元素”，要另外盯着。
    const watched = new WeakSet(), onUiChange = new MutationObserver(() => stirUi()), onUiResize = new ResizeObserver(() => stirUi());
    const watchDrawn = () => { for (const node of drawn()) if (!watched.has(node)) { watched.add(node); onUiChange.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] }); onUiResize.observe(node); stirUi(4000); } };
    const onUiAdded = new MutationObserver(() => { watchDrawn(); stirUi(); });
    onUiAdded.observe(document.body, { childList: true }); onUiAdded.observe(root, { childList: true });
    for (const name of ['load', 'transitionrun', 'transitionend', 'animationstart', 'animationend']) document.addEventListener(name, event => { if (!stage.contains(event.target)) stirUi(); }, true);
    const followUi = _.throttle(watchUi, 30);
    addEventListener('pointermove', event => { if (event.buttons) followUi(); }, { passive: true });
    addEventListener('touchmove', followUi, { passive: true });
    addEventListener('resize', _.debounce(() => stirUi(), 120));

    /* ───────── 斜杠命令 ───────── */
    const splitCommands = source => {
        const parts = [];
        let current = '', quote = '', depth = 0;
        for (let index = 0; index < source.length; index++) {
            const char = source[index], pair = source.slice(index, index + 2);
            if (char === '\\' && index + 1 < source.length) { current += pair; index++; continue; }
            if (!quote && pair === '{:') { depth++; current += pair; index++; continue; }
            if (!quote && depth && pair === ':}') { depth--; current += pair; index++; continue; }
            if (char === '"') quote = quote ? '' : '"';
            if (char === '|' && !quote && !depth) { parts.push(current); current = ''; if (source[index + 1] === '|') index++; continue; }
            current += char;
        }
        parts.push(current);
        return parts.map(part => part.trim()).filter(Boolean);
    };
    const parseCommand = source => {
        const head = /^\/?([^\s]+)\s*/.exec(source);
        let rest = source.slice(head[0].length);
        const named = {};
        for (let match; (match = /^([\w-]+)=("(?:\\.|[^"\\])*"|\{:[\s\S]*?:\}|[^\s]*)\s*/.exec(rest)); rest = rest.slice(match[0].length)) named[match[1]] = match[2].startsWith('"') ? match[2].slice(1, -1).replace(/\\"/g, '"') : match[2];
        rest = rest.trim();
        if (/^"(?:\\.|[^"\\])*"$/.test(rest)) rest = rest.slice(1, -1).replace(/\\"/g, '"');
        return { name: head[1].toLowerCase(), named, text: rest.replace(/\\([|{}])/g, '$1') };
    };
    const scalar = value => value !== '' && !isNaN(Number(value)) ? Number(value) : value;
    const readVar = (table, key, index) => { let value = table[key]; if (index !== undefined) { try { value = JSON.parse(value)[index]; } catch (_) { value = ''; } } return typeof value === 'object' && value !== null ? JSON.stringify(value) : value ?? ''; };
    const writeVar = (table, key, value, index) => { if (index !== undefined) { let box; try { box = JSON.parse(table[key] ?? '{}'); } catch (_) { box = {}; } box[index] = scalar(value); table[key] = JSON.stringify(box); } else table[key] = scalar(value); touch(); return value; };
    const addVar = (table, key, value) => { const old = table[key]; if (Array.isArray(old)) old.push(value); else { let list = null; try { list = JSON.parse(old); } catch (_) { /* 不是列表 */ } if (Array.isArray(list)) { list.push(value); table[key] = JSON.stringify(list); touch(); return table[key]; } const left = Number(old || 0), right = Number(value); table[key] = isNaN(left) || isNaN(right) ? String(old ?? '') + value : left + right; } touch(); return table[key]; };
    const sendRow = async (role, text, named) => { await createChatMessages([{ role, message: text, name: named.name }], { insert_before: named.at !== undefined && named.at !== '' ? Number(named.at) : 'end' }); return text; };
    const hideRange = async (text, hidden) => { const range = rangeOf(text === '' ? '{{lastMessageId}}' : text); if (range) await setChatMessages(_.range(range[0], range[1] + 1).map(message_id => ({ message_id, is_hidden: hidden }))); return ''; };
    const locals = () => chatMetadata.variables ||= {}, globals = () => extensionSettings.variables.global;
    const commands = {
        send: ({ text, named }) => sendRow('user', text, named), sendas: ({ text, named }) => sendRow('assistant', text, named), sys: ({ text, named }) => sendRow('system', text, named), comment: ({ text, named }) => sendRow('system', text, named),
        newchat: async () => { flush(true); await call('newchat'); return ''; }, trigger: async () => { flush(); await call('trigger'); return ''; }, continue: async () => { flush(); await call('extend'); return ''; }, regenerate: async () => { flush(); await call('regenerate'); return ''; }, swipe: async () => { await call('regenerate'); return ''; }, stop: async () => { await call('stop'); return ''; },
        setinput: async ({ text }) => { await call('input', text); return text; }, echo: ({ text, named }) => { notice({ success: 'success', error: 'error', warning: 'warning' }[named.severity] || 'info', text, named.title); return text; },
        popup: async ({ text, named }) => { await callGenericPopup(text, 1, '', { okButton: named.okButton }); return text; }, input: async ({ text, named }) => await callGenericPopup(text, 3, named.default ?? '', { rows: Number(named.rows) || 1 }) || '',
        buttons: async ({ text, named }) => { let labels = []; try { labels = JSON.parse(named.labels || '[]'); } catch (_) { /* 写法不对就没有按钮 */ } const result = await callGenericPopup(text, 1, '', { okButton: '取消', customButtons: labels.map((label, index) => ({ text: label, result: index + 2 })) }); return labels[result - 2] ?? ''; },
        pass: ({ text }) => text, return: ({ text }) => text, abort: () => { throw new Error('/abort'); }, delay: async ({ text }) => { await sleep(Number(text) || 0); return ''; },
        getvar: ({ text, named }) => readVar(locals(), named.key || named.name || text, named.index), setvar: ({ text, named }) => { const [key, value] = named.key || named.name ? [named.key || named.name, text] : splitFirst(text); return writeVar(locals(), key, value, named.index); },
        addvar: ({ text, named }) => { const [key, value] = named.key || named.name ? [named.key || named.name, text] : splitFirst(text); return addVar(locals(), key, value); }, incvar: ({ text }) => addVar(locals(), text, 1), decvar: ({ text }) => addVar(locals(), text, -1), flushvar: ({ text }) => { delete locals()[text]; touch(); return ''; },
        getglobalvar: ({ text, named }) => readVar(globals(), named.key || named.name || text, named.index), setglobalvar: ({ text, named }) => { const [key, value] = named.key || named.name ? [named.key || named.name, text] : splitFirst(text); return writeVar(globals(), key, value, named.index); },
        addglobalvar: ({ text, named }) => { const [key, value] = named.key || named.name ? [named.key || named.name, text] : splitFirst(text); return addVar(globals(), key, value); }, incglobalvar: ({ text }) => addVar(globals(), text, 1), decglobalvar: ({ text }) => addVar(globals(), text, -1), flushglobalvar: ({ text }) => { delete globals()[text]; touch(); return ''; },
        listvar: () => JSON.stringify(Object.entries(locals()).map(([key, value]) => ({ key, value, scope: 'local' }))),
        cut: async ({ text }) => { const range = rangeOf(text); if (range) { const gone = chat.slice(range[0], range[1] + 1).map(row => row.mes).join('\n'); await deleteChatMessages(_.range(range[0], range[1] + 1), { refresh: 'all' }); return gone; } return ''; },
        del: async ({ text }) => { const count = Math.min(chat.length, Number(text) || 0); if (count) await deleteChatMessages(_.range(chat.length - count, chat.length), { refresh: 'all' }); return ''; },
        delswipe: () => '', hide: ({ text }) => hideRange(text, true), unhide: ({ text }) => hideRange(text, false),
        messages: ({ text, named }) => { const range = rangeOf(text || '0-{{lastMessageId}}'); return range ? chat.slice(range[0], range[1] + 1).map(row => named.names === 'off' ? row.mes : `${row.name}: ${row.mes}`).join('\n\n') : ''; },
        gen: ({ text }) => generate({ user_input: text, should_silence: true }), genraw: ({ text, named }) => generateRaw({ user_input: text, should_silence: true, ordered_prompts: [...(named.system ? [{ role: 'system', content: named.system }] : []), 'user_input'] }),
        'event-emit': async ({ named }) => { await eventSource.emit(named.event, ..._.values(_.pickBy(named, (_value, key) => key.startsWith('data')))); return named.event || ''; },
        getcharbook: () => state.bookName, 'char-find': () => state.character?.name ?? '', name: () => state.userName, user: () => state.userName, char: () => state.character?.name ?? '', 'model': () => state.model,
        findentry: async ({ text, named }) => { const list = await readBook(named.file || state.bookName), field = named.field || 'key'; return String(list.find(raw => String(Array.isArray(raw[field]) ? raw[field].join(', ') : raw[field] ?? '').includes(text))?.uid ?? ''); },
        getentryfield: async ({ text, named }) => { const raw = (await readBook(named.file || state.bookName)).find(item => item.uid === Number(text)), value = raw?.[named.field || 'content']; return typeof value === 'object' && value ? JSON.stringify(value) : String(value ?? ''); },
        setentryfield: async ({ text, named }) => { const name = named.file || state.bookName, list = await readBook(name), raw = list.find(item => item.uid === Number(named.uid)), field = named.field || 'content'; if (raw) { raw[field] = typeof raw[field] === 'boolean' ? /^(1|true|on|yes)$/i.test(text) : typeof raw[field] === 'number' ? Number(text) : Array.isArray(raw[field]) ? text.split(',').map(item => item.trim()).filter(Boolean) : text; await writeBook(name, list); } return ''; },
        len: ({ text }) => { try { const value = JSON.parse(text); return String(Array.isArray(value) ? value.length : isObject(value) ? Object.keys(value).length : text.length); } catch (_) { return String(text.length); } },
        trimstart: ({ text }) => text.trimStart(), trimend: ({ text }) => text.trimEnd(), random: ({ text, named }) => String(Number(named.from || 0) + Math.random() * (Number(named.to || text || 1) - Number(named.from || 0))),
        audioplay: () => '', audiopause: () => '', bgm: () => '', savechat: () => { flush(true); return ''; }, 'chat-reload': async () => { await call('refresh', null); return ''; }, closechat: () => ''
    };
    Object.assign(commands, { nar: commands.sys, narrator: commands.sys, send_as: commands.sendas, generate: commands.trigger, cont: commands.continue, regen: commands.regenerate, wait: commands.delay, sleep: commands.delay, message: commands.messages, flushchatvar: commands.flushvar, delete: commands.del, getlorefield: commands.getentryfield, setlorefield: commands.setentryfield, findlore: commands.findentry, toast: commands.echo });
    const splitFirst = text => { const match = /^(\S+)\s+([\s\S]*)$/.exec(text); return match ? [match[1], match[2]] : [text, '']; };
    const registered = new Map();
    const runCommands = async source => {
        let pipe = '';
        for (const part of splitCommands(String(source))) {
            const { name, named, text } = parseCommand(part), fill = value => substitute(String(value).replace(/\{\{pipe\}\}/gi, () => pipe));
            const command = registered.get(name) || commands[name];
            if (!command) throw new Error(`本软件暂不支持斜杠命令 /${name}`);
            const input = { text: text === '' && !['setinput', 'trigger', 'stop', 'hide', 'unhide'].includes(name) ? pipe : fill(text), named: _.mapValues(named, fill) };
            pipe = String(await command(input) ?? '');
        }
        return pipe;
    };
    const executeSlashCommandsWithOptions = async source => { try { return { pipe: await runCommands(source), isError: false, isAborted: false }; } catch (error) { if (error.message !== '/abort') throw error; return { pipe: '', isError: false, isAborted: true }; } };

    /* ───────── 请求模型 ───────── */
    const injected = new Map(), runningGenerations = new Set();
    const activeInjections = async () => { const list = []; for (const item of injected.values()) { try { if (!item.filter || await item.filter()) list.push(_.pick(item, ['id', 'position', 'depth', 'role', 'content', 'should_scan'])); } catch (error) { reportError(error, '注入的提示词'); } if (item.once) injected.delete(item.id); } return list; };
    const requestModel = async (kind, config = {}) => {
        const generation_id = config.generation_id || uuid();
        runningGenerations.add(generation_id);
        if (config.custom_api) notice('info', '脚本指定了另外的接口。本软件统一用你在设置里选的接口来请求。');
        try {
            await eventSource.emit(iframe_events.GENERATION_REQUESTED, generation_id, kind, config);
            await eventSource.emit(iframe_events.GENERATION_STARTED, generation_id);
            await eventSource.emit(tavern_events.GENERATION_AFTER_COMMANDS, 'normal', {}, false);
            const plain = { ..._.pick(config, ['user_input', 'max_chat_history', 'overrides', 'json_schema', 'preset_name']), injects: config.injects || [], generation_id, should_stream: !!config.should_stream, silent: !!config.should_silence };
            if (kind === 'generateRaw') plain.ordered_prompts = (config.ordered_prompts || TavernHelper.builtin_prompt_default_order).map(item => typeof item === 'string' ? item : { role: item.role, content: String(item.content ?? '') });
            const result = await call('generate', kind, JSON.parse(JSON.stringify(plain)));
            const data = { message: result.content };
            await eventSource.emit('js_generation_before_end', data, generation_id);
            const content = await evaluate(data.message, templateContext({ runType: 'render' }), '请求结果') ?? data.message;
            await eventSource.emit(iframe_events.GENERATION_ENDED, content, generation_id, result.reasoning || '');
            return config.should_return_reasoning ? { content, reasoning: result.reasoning || '' } : content;
        } finally { runningGenerations.delete(generation_id); }
    };
    const generate = config => requestModel('generate', typeof config === 'string' ? { user_input: config } : config), generateRaw = config => requestModel('generateRaw', typeof config === 'string' ? { user_input: config } : config);

    // 大型预设常改写酒馆网页的 fetch，在最后一刻调整发出的内容，也处理收回的回复。
    // 这里给出同样的入口：脚本包在外面，真正的请求仍由软件用玩家选的接口发出，密钥不经过这一页。
    const GENERATE_PATH = '/api/backends/chat-completions/generate', plainFetch = window.fetch.bind(window), encoder = new TextEncoder(), modelStreams = new Map(), talks = new Map();
    let modelError = '';
    const jsonResponse = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
    const modelResponse = async (body, signal) => {
        const token = uuid(), stopAll = () => call('generate.stop').catch(() => {});
        modelError = '';
        signal?.addEventListener('abort', stopAll, { once: true });
        const finish = result => ({ role: 'assistant', content: result.content || '', ...(result.reasoning ? { reasoning_content: result.reasoning } : {}), ...(result.tool_calls?.length ? { tool_calls: result.tool_calls } : {}) });
        if (!body.stream) {
            try { const result = await call('model', token, body); return jsonResponse({ object: 'chat.completion', model: body.model, choices: [{ index: 0, message: finish(result), finish_reason: result.finish_reason || 'stop' }] }); }
            catch (error) { modelError = error.message; return jsonResponse({ error: { message: error.message } }, 500); }
        }
        let started = false;
        const stream = new ReadableStream({
            start(controller) {
                const send = value => controller.enqueue(encoder.encode(`data: ${typeof value === 'string' ? value : JSON.stringify(value)}\n\n`)), chunk = (delta, finish_reason = null) => send({ object: 'chat.completion.chunk', model: body.model, choices: [{ index: 0, delta, finish_reason }] });
                modelStreams.set(token, ({ content, reasoning }) => { started = true; chunk({ ...(content ? { content } : {}), ...(reasoning ? { reasoning_content: reasoning } : {}) }); });
                call('model', token, body).then(result => { const { role: _role, ...whole } = finish(result); if (!started) chunk(whole); else if (whole.tool_calls) chunk({ tool_calls: whole.tool_calls.map((item, index) => ({ index, ...item })) }); chunk({}, result.finish_reason || 'stop'); send('[DONE]'); controller.close(); })
                    .catch(error => { modelError = error.message; try { send({ error: { message: error.message } }); send('[DONE]'); controller.close(); } catch (_) { /* 已经关了 */ } }).finally(() => modelStreams.delete(token));
            },
            cancel: stopAll
        });
        return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    };
    const SERVER_PATH = /^\/(?:api|csrf-token|version)(?:\/|$)|^\/user\/(?:images|files)\//;
    const files = window.RPTavernFiles.create({ store: localforage.createInstance({ name: 'rp-tavern-scripts', storeName: 'files' }), owner: () => state.owner });
    files.watch(document.documentElement);
    const openWindow = window.open.bind(window);
    window.open = (url, ...rest) => openWindow(files.urlOf(url), ...rest);
    const baseFetch = async (input, init = {}) => {
        const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href);
        if (url.origin !== location.origin || !SERVER_PATH.test(url.pathname)) return plainFetch(input, init);
        if (url.pathname === '/version') return jsonResponse({ agent: `SillyTavern:${TAVERN_VERSION}`, pkgVersion: TAVERN_VERSION, gitRevision: null, gitBranch: null });
        if (url.pathname === '/csrf-token') return jsonResponse({ token: 'disabled' });
        if (url.pathname === '/api/settings/get') return jsonResponse({ settings: JSON.stringify({ extension_settings: extensionSettings, proxies: [] }), world_names: state.bookNames, openai_setting_names: state.presetNames });
        if (url.pathname === '/api/images/upload') { try { return jsonResponse({ path: await files.save(JSON.parse(init.body ?? await input.text())) }); } catch (error) { reportError(error, '保存图片'); return jsonResponse({ error: error.message }, 500); } }
        if (files.pathOf(url.pathname)) { const blob = await files.read(files.pathOf(url.pathname)); return blob ? new Response(blob, { headers: { 'Content-Type': blob.type } }) : new Response('', { status: 404 }); }
        // 酒馆自带的出图接口用的是存在酒馆里的 Key，这里没有。按酒馆“没填 Key”的状态回，脚本会提示玩家换成自己填。
        if (url.pathname === '/api/novelai/generate-image') return new Response('', { status: 400 });
        if (url.pathname !== GENERATE_PATH) return jsonResponse({ error: { message: '本软件没有酒馆的服务端' } }, 404);
        return modelResponse(JSON.parse(init.body ?? await input.text()), init.signal || input.signal);
    };
    window.fetch = baseFetch;
    const readReply = async (response, onDelta) => {
        const result = { content: '', reasoning: '', tool_calls: [] };
        const take = part => {
            const reasoning = part.reasoning_content ?? part.reasoning ?? '';
            if (part.content) result.content += part.content;
            if (reasoning) result.reasoning += reasoning;
            for (const item of part.tool_calls || []) { const slot = result.tool_calls[item.index ?? result.tool_calls.length] ||= { id: item.id, type: 'function', function: { name: '', arguments: '' } }; if (item.id) slot.id = item.id; slot.function.name += item.function?.name || ''; slot.function.arguments += item.function?.arguments || ''; }
            if (part.content || reasoning) onDelta?.({ content: part.content || '', reasoning });
        };
        if (!/event-stream/.test(response.headers.get('Content-Type') || '') || !response.body) {
            const data = await response.json().catch(() => ({}));
            if (data.error) throw new Error(data.error.message || modelError || '请求没有成功');
            take(data.choices?.[0]?.message || { content: data.content || '' });
            return result;
        }
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let rest = '';
        for (;;) {
            const { done, value } = await reader.read();
            rest += done ? '' : decoder.decode(value, { stream: true });
            const lines = rest.split('\n'); rest = done ? '' : lines.pop();
            for (const line of lines) {
                const text = line.startsWith('data:') ? line.slice(5).trim() : '';
                if (!text || text === '[DONE]') continue;
                let data; try { data = JSON.parse(text); } catch (_) { continue; }
                if (data.error) throw new Error(data.error.message || modelError || '请求没有成功');
                take(data.choices?.[0]?.delta || data.choices?.[0]?.message || {});
            }
            if (done) return result;
        }
    };
    // 脚本登记的工具：预设里开了「函数调用」才交给模型，模型要用时由脚本执行，再带着结果继续。
    const scriptTools = new Map(), toolsAllowed = () => !!state.preset?.function_calling;
    const toolManager = { get tools() { return [...scriptTools.values()].map(tool => ({ ...tool, toFunctionOpenAI: () => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } }) })); }, isToolCallingSupported: toolsAllowed, canPerformToolCalls: toolsAllowed, registerFunctionTool: tool => { scriptTools.set(tool.name, tool); }, unregisterFunctionTool: name => { scriptTools.delete(name); } };
    const readyTools = async () => { const list = []; if (toolsAllowed()) for (const tool of toolManager.tools) { try { if (!tool.shouldRegister || await tool.shouldRegister()) list.push(tool.toFunctionOpenAI()); } catch (error) { reportError(error, `工具 ${tool.name}`); } } return list; };
    // 脚本常拿“参数就绪”时看到的那份请求，和真正发出去的逐字比，对得上才动手改写。所以发的就是那一份，软件后来定下的值写进它里面。
    const shownRequests = new Map();
    let ticketSeq = 0;
    const talk = async ({ id, body: { __ticket: ticket, ...body } }) => {
        const request = shownRequests.get(ticket) || {};
        shownRequests.delete(ticket);
        for (const name of Object.keys(request)) if (!(name in body)) delete request[name];
        Object.assign(request, body);
        const controller = new AbortController(), onDelta = delta => post({ type: 'talk.delta', id, ...delta });
        talks.set(id, controller);
        try {
            const messages = body.messages.slice(), total = { content: '', reasoning: '' };
            for (let round = 0; round < 6; round++) {
                const response = await window.fetch(GENERATE_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign(request, { messages })), signal: controller.signal });
                const reply = await readReply(response, onDelta), calls = reply.tool_calls.filter(item => item && scriptTools.has(item.function.name));
                total.content += reply.content; total.reasoning += reply.reasoning;
                if (!calls.length) { if (!reply.content && !reply.reasoning && modelError) throw new Error(modelError); return total; }
                messages.push({ role: 'assistant', content: reply.content || '', tool_calls: calls });
                for (const item of calls) { let value; try { value = await scriptTools.get(item.function.name).action(JSON.parse(item.function.arguments || '{}')); } catch (error) { value = `工具出错：${error.message}`; } messages.push({ role: 'tool', tool_call_id: item.id, content: typeof value === 'string' ? value : JSON.stringify(value ?? '') }); }
                flush();
            }
            return total;
        } finally { talks.delete(id); }
    };

    /* ───────── 提示词模板 <% … %> ───────── */
    const AsyncFunction = (async () => {}).constructor, templates = new Map();
    // 语法与 EJS 一致：<%_ 去掉行首空白，_%> 去掉后面的空白，-%> 去掉紧跟的换行，<%% 和 %%> 输出原样的标记。
    const compileTemplate = source => {
        if (templates.has(source)) return templates.get(source);
        const text = source.replace(/[ \t]*<%_/gm, '<%_').replace(/_%>[ \t]*/gm, '_%>'), pieces = text.split(/(<%%|%%>|<%=|<%-|<%_|<%#|<%|%>|-%>|_%>)/);
        let body = '', mode = '', slurp = false;
        const literal = value => { if (slurp) { value = value.replace(/^(?:\r\n|\r|\n)/, ''); slurp = false; } if (value) body += `__append(${JSON.stringify(value)});\n`; };
        for (const piece of pieces) {
            if (!piece) continue;
            if (['<%', '<%_', '<%=', '<%-', '<%#'].includes(piece) && !mode) { mode = piece; continue; }
            if (piece === '<%%' || piece === '%%>') { const mark = piece === '<%%' ? '<%' : '%>'; if (mode) body += mode === '<%#' ? '' : mark; else literal(mark); continue; }
            if (['%>', '-%>', '_%>'].includes(piece)) { if (mode) { mode = ''; slurp = piece !== '%>'; } else literal(piece); continue; }
            if (!mode) { literal(piece); continue; }
            if (mode === '<%#') continue;
            const code = piece.lastIndexOf('//') > piece.lastIndexOf('\n') ? piece + '\n' : piece;
            if (mode === '<%=') body += `__append(__escape(${code.replace(/;(\s*$)/, '$1')}));\n`;
            else if (mode === '<%-') body += `__append(${code.replace(/;(\s*$)/, '$1')});\n`;
            else body += `;${code}\n`;
        }
        if (mode) throw new SyntaxError('模板里的 <% 没有收尾');
        const compiled = new AsyncFunction('locals', '__escape', `let __output = ''; const __append = value => { if (value !== undefined && value !== null) __output += value; }; const print = (...args) => { args.forEach(__append); };\nwith (locals || {}) {\n${body}}\nreturn __output;`);
        if (templates.size > 200) templates.clear();
        templates.set(source, compiled);
        return compiled;
    };
    const evaluateTemplate = async (source, context, escape = value => value) => typeof source === 'string' && source.includes('<%') ? compileTemplate(source).call(context, context, escape) : source;
    // 出错时提示一次，这一段按原文保留，和插件的做法一样。
    const evaluate = async (source, context, where, escape) => {
        try { return await evaluateTemplate(source, context, escape); }
        catch (error) { reportError(error, '提示词模板 · ' + where); notice('error', `${where}里的提示词模板出错：${error.message}`, '提示词模板'); return null; }
    };
    const shared = {}, templateState = { cache: {}, initial: {}, floor: -1, swipe: 0, trace: 0, dryRun: false, inPlace: false, schema: null };
    const ensureFloor = (floor, swipe) => { const row = chat[floor]; if (!row) return null; row.variables = Array.isArray(row.variables) ? row.variables : Object.assign([], row.variables || []); return row.variables[swipe] ||= {}; };
    const previousVariables = (floor, key) => { for (let index = Math.min(floor ?? chat.length, chat.length) - 1; index >= 0; index--) { const value = chat[index].variables?.[chat[index].swipe_id ?? 0]; if (value != null && (key == null || _.get(value, key, null) != null)) return value; } return templateState.initial; };
    // 每一楼都带着完整的变量：新楼第一次用到时，从前面最近一楼抄过来。
    const inheritVariables = floor => {
        const row = chat[floor], swipe = row?.swipe_id ?? 0;
        if (!row || !chat[floor - 1] || row.variables_initialized?.[swipe]) return;
        const before = previousVariables(floor), own = row.variables?.[swipe];
        if (_.isEmpty(before) && _.isEmpty(own)) return;
        setRowVariables(row, copy({ ...before, ...own }), swipe);
        (row.variables_initialized ||= [])[swipe] = true;
    };
    const loadVariables = floor => {
        if (!chat.length) return templateState.cache = {};
        const index = floor === undefined ? chat.length - 1 : floor < 0 ? chat.length + floor : floor;
        inheritVariables(index);
        templateState.floor = _.clamp(index, 0, chat.length - 1); templateState.swipe = chat[templateState.floor].swipe_id ?? 0;
        return templateState.cache = copy({ ...extensionSettings.variables.global, ...templateState.initial, ...chatMetadata.variables, ...ensureFloor(templateState.floor, templateState.swipe), _trace_id: templateState.trace++, _modify_id: 0 });
    };
    const simpleOptions = value => {
        if (isObject(value)) return value;
        if (typeof value === 'boolean') return { dryRun: value };
        if (['nx', 'xx', 'n', 'nxs', 'xxs'].includes(value)) return { flags: value };
        if (['global', 'local', 'message', 'cache', 'initial'].includes(value)) return { scope: value, inscope: value, outscope: value };
        return ['old', 'new', 'fullcache'].includes(value) ? { results: value } : {};
    };
    const pickFloor = (filter, floor, swipe, reading) => {
        const has = row => !reading || row.variables?.[row.swipe_id ?? 0] != null;
        let index;
        if (filter?.id !== undefined) index = filter.id > -1 ? filter.id : chat.length + filter.id;
        else if (filter?.role !== undefined) index = _.findLastIndex(chat, row => (filter.role === 'any' || roleOf(row) === filter.role) && has(row));
        else if (floor === undefined) index = _.findLastIndex(chat, has);
        else { index = floor < 0 ? chat.length + floor : Math.min(floor, chat.length - 1); if (reading) index = _.findLastIndex(chat, has, index); }
        if (!chat[index]) return null;
        const count = chat[index].swipes?.length || 1, page = filter?.swipe_id ?? swipe ?? chat[index].swipe_id ?? 0;
        return [index, page < 0 ? count + page : page];
    };
    const getAt = (table, key, defaults) => key == null ? table : _.get(table, key, defaults);
    const setAt = (table, key, value) => {
        const target = templateState.schema ? copy(table) : table;
        if (key == null) { if (value === undefined) for (const name of Object.keys(target)) delete target[name]; else Object.assign(target, value); } else if (value === undefined) _.unset(target, key); else _.set(target, key, value);
        if (!templateState.schema) return;
        const checked = templateState.schema.safeParse(target);
        if (!checked.success) throw new Error('变量不符合设定的结构：' + checked.error.message);
        Object.assign(table, checked.data);
    };
    const scopeTable = (scope, filter, context, reading) => {
        if (scope === 'global') return extensionSettings.variables.global;
        if (scope === 'local') return chatMetadata.variables ||= {};
        if (scope === 'initial') return templateState.initial;
        if (scope !== 'message') return templateState.cache;
        if (!filter) return reading ? templateState.cache : ensureFloor(templateState.floor, templateState.swipe);
        const place = pickFloor(filter, context?.message_id, context?.swipe_id, reading);
        return place ? reading ? chat[place[0]].variables?.[place[1]] ?? null : ensureFloor(...place) : null;
    };
    const readAt = (table, key, index, defaults) => {
        if (!table) return defaults;
        if (index == null) return getAt(table, key, defaults);
        let box; try { box = JSON.parse(getAt(table, key, '{}') || '{}'); } catch (_) { box = {}; }
        return _.get(box, isNaN(Number(index)) ? index : Number(index), defaults);
    };
    const writeAt = (table, key, index, value) => {
        if (!table) return;
        if (index == null) return setAt(table, key, value);
        let box; try { box = JSON.parse(getAt(table, key, '{}') || '{}'); } catch (_) { box = {}; }
        const at = isNaN(Number(index)) ? index : Number(index);
        if (value === undefined) _.unset(box, at); else _.set(box, at, value);
        setAt(table, key, JSON.stringify(box));
    };
    function templateGet(key, options = {}) {
        const { noCache, index, scope = 'cache', defaults, withMsg, clone } = simpleOptions(options);
        if (noCache || this?.runID === undefined) loadVariables(this?.message_id);
        const value = readAt(scopeTable(scope, withMsg, this, true), key, index, defaults);
        return clone ? copy(value) : value;
    }
    const mergeValue = (old, value) => (old === undefined || Array.isArray(old)) && Array.isArray(value) ? [...(old ?? []), ...value] : _.mergeWith(copy(old ?? {}), value, keepArrays);
    function templateSet(key, value, options = {}) {
        const { noCache, index, scope = 'message', flags, results, withMsg, merge, dryRun } = simpleOptions(options);
        if (noCache || this?.runID === undefined) loadVariables(this?.message_id);
        if (!dryRun && templateState.dryRun) return undefined;
        const exists = readAt(templateState.cache, key, index) !== undefined, stored = () => readAt(scopeTable(scope, withMsg, this, true), key, index) !== undefined;
        if ((flags === 'nx' && exists) || (flags === 'xx' && !exists) || (flags === 'nxs' && stored()) || (flags === 'xxs' && !stored())) return undefined;
        const old = readAt(templateState.cache, key, index), next = merge ? mergeValue(old, value) : value;
        writeAt(templateState.cache, key, index, next);
        if (scope !== 'cache') { const table = scopeTable(scope, withMsg, this, false); writeAt(table, key, index, next); if (scope === 'message' && table) { const row = chat[withMsg ? pickFloor(withMsg, this?.message_id, this?.swipe_id, false)?.[0] : templateState.floor]; if (row) row.variables = row.variables.slice(); const before = row && sentRows.get(row); if (before) before.variables = null; } }
        templateState.cache._modify_id = (templateState.cache._modify_id || 0) + 1;
        touch();
        return results === 'old' ? old : results === 'fullcache' ? templateState.cache : next;
    }
    function templateAdd(sign, key, value = 1, options = {}) {
        const option = simpleOptions(options), { index, defaults = 0, inscope = 'cache', outscope = 'message', min, max } = option, current = templateGet.call(this, key, { index, defaults, scope: inscope, withMsg: option.withMsg, noCache: option.noCache });
        let next = sign > 0 ? (current || 0) + value : (current || 0) - value;
        if (min != null) next = Math.max(min, next);
        if (max != null) next = Math.min(max, next);
        return templateSet.call(this, key, next, { ...option, scope: outscope });
    }
    function templateDelete(key, index, options = {}) {
        const option = simpleOptions(options);
        if (index === undefined) return templateSet.call(this, key, undefined, option);
        const value = copy(templateGet.call(this, key));
        if (typeof value === 'string') return templateSet.call(this, key, value.replace(String(index), ''), option);
        // 列表按值删，不是按位置删，和插件一致。
        if (Array.isArray(value)) { const at = value.indexOf(index); if (at < 0) return undefined; value.splice(at, 1); } else if (isObject(value)) delete value[index]; else return undefined;
        return templateSet.call(this, key, value, option);
    }
    function templateInsert(key, value, index, options = {}) {
        const old = copy(templateGet.call(this, key));
        let next = old;
        if (Array.isArray(old)) next.splice(index === undefined ? old.length : Number(index) < 0 ? old.length + Number(index) : Number(index), 0, value);
        else if (typeof old === 'string') { const at = index === undefined ? old.length : Number(index); next = old.slice(0, at) + value + old.slice(at); }
        else if (isObject(old) && index !== undefined) next[index] = value; else return undefined;
        return templateSet.call(this, key, next, options);
    }
    const jsonPatch = (target, changes) => {
        const result = copy(target), parts = path => String(path).split('/').slice(1).map(item => item.replace(/~1/g, '/').replace(/~0/g, '~'));
        const at = path => parts(path).reduce((value, key) => value?.[key], result);
        const put = (path, value, insert) => { const keys = parts(path), last = keys.pop(), box = keys.reduce((item, key) => item[key], result); if (Array.isArray(box) && insert) { if (last === '-') box.push(value); else box.splice(Number(last), 0, value); } else box[last] = value; };
        const drop = path => { const keys = parts(path), last = keys.pop(), box = keys.reduce((item, key) => item[key], result), old = box[last]; if (Array.isArray(box)) box.splice(Number(last), 1); else delete box[last]; return old; };
        for (const { op, path, value, from } of changes) { if (op === 'add') put(path, value, true); else if (op === 'replace') put(path, value); else if (op === 'remove') drop(path); else if (op === 'move') put(path, drop(from), true); else if (op === 'copy') put(path, copy(at(from)), true); else if (op === 'test' && !_.isEqual(at(path), value)) throw new Error('JSON Patch test 不通过：' + path); }
        return result;
    };
    const looseJson = text => { const source = String(text).trim().replace(/^```\w*\n?|\n?```$/g, ''); try { return JSON.parse(source); } catch (_) { return YAML.parse(source); } };
    const wordsOf = value => (Array.isArray(value) ? value : [value]).map(item => String(item ?? '')).join('\n');
    const matchesEntry = (raw, text, { constant = null, disabled = null, vectorized = null } = {}) => {
        if ((constant !== null && !!raw.constant !== constant) || (disabled !== null && !!raw.disable !== disabled) || (vectorized !== null && !!raw.vectorized !== vectorized)) return false;
        if (raw.constant) return true;
        const hit = key => { const value = keyValue(substitute(key)); return value instanceof RegExp ? value.test(text) : text.toLowerCase().includes(String(value).toLowerCase()); };
        if (!(raw.key || []).some(hit)) return false;
        const second = (raw.keysecondary || []).filter(Boolean);
        if (!second.length) return true;
        const logic = raw.selectiveLogic ?? 0;
        return logic === 0 ? second.some(hit) : logic === 1 ? !second.every(hit) : logic === 2 ? !second.some(hit) : second.every(hit);
    };
    const selectActivatedEntries = (entries, keywords, condition) => _.sortBy(entries.filter(raw => matchesEntry(raw, wordsOf(keywords), condition) && (raw.useProbability === false || (raw.probability ?? 100) >= 100 || Math.random() * 100 < raw.probability)), raw => raw.order ?? 100);
    const allEntries = async name => (await readBook(name || state.bookName)).map(raw => ({ ...raw, world: name || state.bookName }));
    const findEntry = async (name, title) => { const list = await allEntries(name); return list.find(raw => raw.comment === title || raw.uid === title || (typeof title !== 'number' && String(raw.comment ?? '').match(title))) || null; };
    const forced = new Map(), promptInjections = new Map(), generateRegexes = [];
    async function readEntry(first, second = {}, data = {}) {
        const byTitle = isObject(second), raw = byTitle ? await findEntry('', first) : await findEntry(first, second);
        if (!raw) { console.warn('[提示词模板] 没有找到世界书条目', first, second); return ''; }
        _.merge(this, byTitle ? second : data);
        this.world_info = { ...raw };
        return evaluateTemplate(substitute(formatAsTavernRegexedString(stripDecorators(raw.content).content, 'world_info', 'prompt')), this);
    }
    const activateEntry = async (first, second, force = false) => { const byTitle = second === undefined || typeof second === 'boolean', raw = byTitle ? await findEntry('', first) : await findEntry(first, second); if (raw) forced.set(raw.uid, { ...raw, constant: true, disable: (byTitle ? !!second : force) ? false : raw.disable }); return raw; };
    const definitionTemplate = '<% if (name) { %><<%- name %>>\n<% if (system_prompt) { %>System: <%- system_prompt %>\n<% } %>name: <%- name %>\n<% if (personality) { %>personality: <%- personality %>\n<% } %><% if (description) { %>description: <%- description %>\n<% } %><% if (message_example) { %>example:\n<%- message_example %>\n<% } %><% if (depth_prompt) { %>System: <%- depth_prompt %>\n<% } %></<%- name %>><% } %>';
    const definition = () => { const data = state.character?.data; return data ? { name: data.name, system_prompt: substitute(data.system_prompt), personality: substitute(data.personality), description: substitute(data.description), scenario: substitute(data.scenario), first_message: substitute(data.first_mes), message_example: substitute(data.mes_example), creatorcomment: data.creator_notes, alternate_greetings: data.alternate_greetings || [], depth_prompt: substitute(data.extensions?.depth_prompt?.prompt || '') } : null; };
    const presetPrompt = name => { const list = state.preset?.prompts || [], item = list.find(prompt => prompt.name === name || prompt.identifier === name) || (name instanceof RegExp ? list.find(prompt => name.test(prompt.name)) : null); return item?.content || ''; };
    const lastRow = test => _.findLastIndex(chat, test);
    const templateContext = (env = {}) => {
        const { message_id } = env;
        loadVariables(message_id ?? env.floor ?? -1);
        const context = {
            _, $, z: window.z, toastr, console, faker: window.faker, SillyTavern: getContext(), get variables() { return templateState.cache; }, runID: templateState.trace, isDryRun: templateState.dryRun, generateType: '', message_id: undefined, swipe_id: undefined, is_last: undefined, is_user: undefined, is_system: undefined, name: undefined,
            execute: async command => runCommands(command), userName: state.userName, assistantName: state.character?.name, charName: state.character?.name, chatId: state.chatId, characterId: '0', charAvatar: state.charAvatar, userAvatar: state.userAvatar, groups: [], groupId: null, charLoreBook: state.bookName, userLoreBook: '', chatLoreBook: '', model: state.model,
            get lastUserMessageId() { return lastRow(row => row.is_user); }, get lastUserMessage() { return chat[lastRow(row => row.is_user)]?.mes ?? ''; }, get lastCharMessageId() { return lastRow(row => !row.is_user && !row.is_system); }, get lastCharMessage() { return chat[lastRow(row => !row.is_user && !row.is_system)]?.mes ?? ''; }, get lastMessageId() { return chat.length - 1; },
            getCharaData: async () => state.character, getCharData: async () => state.character, getWorldInfoData: allEntries, getEnabledWorldInfoEntries: async () => allEntries(), getWorldInfoActivatedData: async (name, keywords, condition) => selectActivatedEntries(await allEntries(name), keywords, condition), selectActivatedEntries,
            activewi: activateEntry, activateWorldInfo: activateEntry, activateWorldInfoByKeywords: async (keywords, condition) => { const list = selectActivatedEntries(await allEntries(), keywords, condition); list.forEach(raw => forced.set(raw.uid, { ...raw, constant: true })); return list; }, getEnabledLoreBooks: () => state.bookNames.slice(),
            getChatMessage: (index, role) => { const row = chat.at(index); return row && (!role || roleOf(row) === role) ? row.mes : ''; },
            getChatMessages: (first, second, third) => { const rows = typeof second === 'number' ? chat.slice(first, second) : first < 0 ? chat.slice(first) : chat.slice(-first), role = typeof second === 'string' ? second : third; return rows.filter(row => !role || roleOf(row) === role).map(row => row.mes); },
            matchChatMessages: (pattern, { start = -2, end, role, and } = {}) => { const text = chat.slice(start, end ?? undefined).filter(row => !role || roleOf(row) === role).map(row => row.mes), test = item => text.some(value => item instanceof RegExp ? item.test(value) : value.includes(item)), list = [].concat(pattern); return and ? list.every(test) : list.some(test); },
            activateRegex: (pattern, replace, options = {}) => { generateRegexes.push({ pattern: typeof pattern === 'string' ? keyValue(pattern) instanceof RegExp ? keyValue(pattern) : new RegExp(_.escapeRegExp(pattern), 'g') : pattern, replace, ...options }); },
            injectPrompt: (key, prompt, order = 100, sticky = 0, uid = '') => { const list = (promptInjections.get(key) || []).filter(item => !uid || item.uid !== uid); list.push({ prompt, order, sticky, uid }); promptInjections.set(key, list); }, hasPromptsInjected: key => promptInjections.has(key),
            getPromptsInjected: (key, post = []) => post.reduce((text, item) => text.replace(item.search, item.replace), _.sortBy(promptInjections.get(key) || [], 'order').map(item => item.prompt).join('\n')),
            jsonPatch, parseJSON: looseJson, setVariableSchema: schema => { templateState.schema = window.z && !schema?.safeParse ? window.z.looseObject(schema) : schema; }, findVariables: (key, floor = chat.length) => previousVariables(floor, key), getQuickReplyData: () => null, getqr: async () => '', getQuickReply: async () => '', ...env
        };
        const bound = (fn, ...preset) => fn.bind(context, ...preset), scoped = (fn, scope) => (key, value, options) => fn.call(context, key, value, { ...simpleOptions(options), scope });
        Object.assign(context, {
            getvar: bound(templateGet), setvar: bound(templateSet), incvar: bound(templateAdd, 1), decvar: bound(templateAdd, -1), delvar: bound(templateDelete), insvar: bound(templateInsert), patchVariables: (key, changes, options) => templateSet.call(context, key, jsonPatch(templateGet.call(context, key), changes), options),
            getwi: bound(readEntry), getWorldInfo: bound(readEntry), evalTemplate: (content, data = {}) => evaluateTemplate(content, _.merge(context, data)),
            getchar: async (_name, template = definitionTemplate, data = {}) => { const defs = definition(); return defs ? substitute(await evaluateTemplate(template, Object.assign(Object.create(Object.getPrototypeOf(context), Object.getOwnPropertyDescriptors(context)), data, defs, { chara_name: defs.name }))) : ''; },
            getpreset: async (name, data = {}) => substitute(await evaluateTemplate(presetPrompt(name), _.merge(context, data, { prompt_name: name }))),
            define(name, value, merge = false) { const old = _.get(shared, name); const next = merge && (Array.isArray(value) || isObject(value)) ? mergeValue(old, value) : value; _.set(shared, name, next); _.set(context, name, typeof next === 'function' ? next.bind(context) : next); return old; }
        });
        for (const [scope, title] of [['local', 'Local'], ['global', 'Global'], ['message', 'Message']]) Object.assign(context, {
            [`get${title}Var`]: (key, options) => templateGet.call(context, key, { ...simpleOptions(options), scope }), [`set${title}Var`]: scoped(templateSet, scope), [`inc${title}Var`]: (key, value, options) => templateAdd.call(context, 1, key, value, { ...simpleOptions(options), outscope: scope }),
            [`dec${title}Var`]: (key, value, options) => templateAdd.call(context, -1, key, value, { ...simpleOptions(options), outscope: scope }), [`del${title}Var`]: (key, index, options) => templateDelete.call(context, key, index, { ...simpleOptions(options), scope }), [`insert${title}Var`]: (key, value, index, options) => templateInsert.call(context, key, value, index, { ...simpleOptions(options), scope })
        });
        Object.assign(context, { getchr: context.getchar, getChara: context.getchar, getprp: context.getpreset, getPresetPrompt: context.getpreset });
        for (const [name, value] of Object.entries(shared)) context[name] = typeof value === 'function' ? value.bind(context) : value;
        return context;
    };

    /* ───────── 世界书条目里的特殊标记 ───────── */
    const decoratorNames = new Set(['@@activate', '@@dont_activate', '@@message_formatting', '@@generate_before', '@@generate_after', '@@render_before', '@@render_after', '@@dont_preload', '@@initial_variables', '@@always_enabled', '@@only_preload', '@@preload', '@@iframe', '@@preprocessing', '@@if', '@@private']);
    const stripDecorators = source => {
        const lines = String(source ?? '').split('\n'), marks = new Map();
        let known = true;
        while (lines.length && lines[0].startsWith('@@')) {
            const line = lines[0].replace(/\r$/, ''), escaped = line.startsWith('@@@');
            if (escaped && known) break;
            const text = escaped ? line.slice(1) : line, space = text.indexOf(' '), name = space < 0 ? text : text.slice(0, space);
            known = decoratorNames.has(name);
            if (known) marks.set(name, space < 0 ? '' : text.slice(space + 1));
            lines.shift();
        }
        return { marks, content: marks.size || lines.length !== String(source ?? '').split('\n').length ? lines.join('\n') : String(source ?? '') };
    };
    const describeEntry = raw => {
        const { marks, content } = stripDecorators(raw.content), title = String(raw.comment ?? '');
        const special = marks.has('@@initial_variables') || title.includes('[InitialVariables]') || title.includes('@INJECT') || marks.has('@@only_preload') || title.includes('[GENERATE:') || title.includes('[RENDER:')
            || ['@@generate_after', '@@generate_before', '@@render_after', '@@render_before'].some(name => marks.has(name));
        // 插件默认把带这类标记的条目反过来看：在世界书里关掉的才生效。
        return { raw, marks, content, title, special, enabled: marks.has('@@always_enabled') || (special ? !!raw.disable : !raw.disable) };
    };
    const conditionFails = async (item, context) => item.marks.has('@@if') && await evaluate(`<%- !!(${item.marks.get('@@if')}) %>`, context, `世界书「${item.title}」的条件`) === 'false';
    const evaluateSpecial = async (context, { mark, title, text = '', buffer = '' }) => {
        const found = state.special.map(describeEntry).filter(item => item.enabled && ((mark && item.marks.has(mark)) || item.title.startsWith(title)));
        let result = '';
        for (const raw of selectActivatedEntries(found.map(item => item.raw), text, { vectorized: false })) {
            const item = found.find(entry => entry.raw === raw);
            if (await conditionFails(item, context)) continue;
            const value = await evaluate(substitute(item.content), Object.assign(context, { world_info: { ...raw }, generateBuffer: buffer }), `世界书「${item.title}」`);
            if (value != null) result += item.marks.has('@@iframe') && value.trim() ? '\n```html\n' + value + '\n```\n' : value;
        }
        return result;
    };
    const readInitialVariables = async () => {
        templateState.initial = {};
        for (const item of state.special.map(describeEntry).filter(entry => entry.enabled && (entry.marks.has('@@initial_variables') || entry.title.startsWith('[InitialVariables]')))) {
            const text = await evaluate(substitute(item.content), templateContext(), `世界书「${item.title}」`);
            try { const value = looseJson(text); if (isObject(value)) _.mergeWith(templateState.initial, value, keepArrays); else throw new Error('不是一组变量'); } catch (error) { notice('error', `世界书「${item.title}」里的初始变量读不出来：${error.message}`, '提示词模板'); }
        }
    };
    const preload = async () => {
        templateState.dryRun = true; templateState.schema = null;
        try {
            await readInitialVariables();
            for (const item of state.special.map(describeEntry)) if (item.enabled && !item.marks.has('@@dont_preload') && (item.marks.has('@@preload') || item.marks.has('@@only_preload'))) await evaluate(substitute(item.content), Object.assign(templateContext(), { world_info: { ...item.raw }, runType: 'preparation' }), `世界书「${item.title}」`);
        } finally { templateState.dryRun = false; }
    };
    // 扫描世界书之前先看带标记的条目：条件不成立的拿掉，要先算的先算好。
    const prepareWorldInfo = async entries => {
        const context = templateContext({ runType: 'generate' }), changes = {};
        for (const item of entries.map(describeEntry)) {
            const uid = item.raw.uid;
            if (item.special || (!item.raw.disable && await conditionFails(item, context))) { changes[uid] = { remove: true }; continue; }
            if (item.raw.disable) continue;
            const change = {};
            if (item.marks.has('@@preprocessing') || item.title.includes('[Preprocessing]')) change.content = await evaluate(substitute(item.content), context, `世界书「${item.title}」`) ?? item.content;
            else if (item.marks.has('@@private')) change.content = `<% await (async()=>{%>${item.content}<%})(); %>`;
            else if (item.marks.size) change.content = item.content;
            if (item.marks.has('@@dont_activate')) change.remove = true; else if (item.marks.has('@@activate')) change.constant = true;
            if (Object.keys(change).length) changes[uid] = change;
        }
        for (const [uid, raw] of forced) changes[uid] = { ...changes[uid], remove: false, constant: true, enabled: !raw.disable };
        forced.clear();
        return changes;
    };
    // 放在最前面的那些条目，在玩家这句话进入聊天之前就算好。
    let generateBefore = '';
    const readGenerateBefore = async type => { generateBefore = state.special.length ? await evaluateSpecial(templateContext({ runType: 'generate', generateType: type }), { mark: '@@generate_before', title: '[GENERATE:BEFORE]' }) : ''; };
    // 发送前的最后一步，顺序与酒馆一致：脚本先看，变量宏替换，再逐条跑模板，最后脚本还能再改一次。
    // 脚本可以在最后一步改的请求参数，改过的才交还软件；去掉的记成 null。
    const TUNABLE = ['temperature', 'top_p', 'top_k', 'min_p', 'max_tokens', 'max_completion_tokens', 'frequency_penalty', 'presence_penalty', 'repetition_penalty', 'seed', 'stop', 'reasoning_effort', 'verbosity', 'thinking', 'response_format'];
    // 酒馆的 Generate：第三个参数为真时只把提示词拼一遍给脚本看（估算长度、检查内容都靠它），绝不能真的去请求模型。
    const generateAs = async (type = 'normal', options = {}, dryRun = false) => {
        flush();
        if (dryRun) {
            const ready = { chat: livePreset.showPrompts(await call('prompt.preview')), dryRun: true };
            await eventSource.emit(tavern_events.CHAT_COMPLETION_PROMPT_READY, ready);
            await eventSource.emit(tavern_events.GENERATE_AFTER_DATA, { prompt: ready.chat }, true);
            flush();
            return undefined;
        }
        if (type === 'quiet') return generate({ user_input: options?.quiet_prompt ?? '', should_silence: true });
        if (type === 'regenerate' || type === 'swipe') return call('regenerate');
        if (type === 'continue') return call('extend');
        if (type === 'impersonate') unsupported('让模型代写玩家的话');
        const typed = type === 'normal' && !options?.automatic_trigger ? String(draft.value || '').trim() : '';
        return typed ? call('send', draft.value) : call('trigger');
    };
    const preparePrompt = async ({ messages, type = 'normal', settings = {} }) => {
        const ready = { chat: messages, dryRun: false };
        // 脚本登记的宏软件不认识，原样留到了这里。
        if (customMacros.size) for (const message of messages) if (typeof message.content === 'string' && message.content.includes('{{')) message.content = expandCustom(message.content);
        livePreset.showPrompts(messages);
        await eventSource.emit(tavern_events.CHAT_COMPLETION_PROMPT_READY, ready);
        const data = { prompt: ready.chat };
        const eachText = (list, change) => Promise.all(list.map(async (message, index) => { if (typeof message.content === 'string') message.content = await change(message.content, message, index); else if (Array.isArray(message.content)) for (const part of message.content) if (part.type === 'text' && part.text) part.text = await change(part.text, message, index); }));
        await eachText(data.prompt, (text, message) => replaceMacroLikes(text, { role: message.role }));
        await eventSource.emit(tavern_events.GENERATE_AFTER_DATA, data, false);
        const tools = await readyTools(), request = { type, model: state.model, chat_completion_source: 'custom', user_name: state.userName, char_name: state.character?.name ?? '', stream: true, ...settings, ...(tools.length ? { tools, tool_choice: 'auto' } : {}), messages: data.prompt };
        const needed = state.special.length || request.messages.some(message => JSON.stringify(message.content ?? '').includes('<%'));
        if (needed) {
            const context = templateContext({ runType: 'generate', generateType: type, generateData: request.messages }), last = request.messages.length - 1;
            const before = generateBefore;
            let buffer = before;
            for (const [index, message] of request.messages.entries()) {
                const run = async text => {
                    for (const rule of generateRegexes) if (rule.generate) text = text.replace(rule.pattern, rule.replace);
                    const head = state.special.length ? await evaluateSpecial(context, { title: `[GENERATE:${index}:BEFORE]`, buffer }) : '', body = await evaluate(text, context, `第 ${index + 1} 条提示词`);
                    if (body == null) return text;
                    const tail = state.special.length ? await evaluateSpecial(context, { title: `[GENERATE:${index}:AFTER]`, text: body, buffer: buffer + head + body }) : '';
                    buffer += head + body + tail;
                    return head + body + tail;
                };
                if (typeof message.content === 'string') message.content = await run(message.content);
                else if (Array.isArray(message.content)) for (const part of message.content) if (part.type === 'text' && part.text) part.text = await run(part.text);
            }
            const after = state.special.length ? await evaluateSpecial(context, { mark: '@@generate_after', title: '[GENERATE:AFTER]', text: buffer, buffer }) : '';
            const edit = (message, change) => { if (typeof message?.content === 'string') message.content = change(message.content); else { const part = message?.content?.find(item => item.type === 'text'); if (part) part.text = change(part.text); } };
            if (before.trim()) edit(request.messages[0], text => before + text);
            if (after.trim()) edit(request.messages[last], text => text + after);
        }
        generateRegexes.length = 0; promptInjections.clear(); generateBefore = '';
        const tuned = copy(_.pick(request, TUNABLE));
        await eventSource.emit(tavern_events.CHAT_COMPLETION_SETTINGS_READY, request);
        flush();
        const { messages: finished, ...options } = request, ticket = 't' + (++ticketSeq);
        shownRequests.set(ticket, request);
        for (const old of shownRequests.keys()) { if (shownRequests.size <= 6) break; shownRequests.delete(old); }
        return { messages: finished, options: { ...options, __ticket: ticket }, changes: Object.fromEntries(TUNABLE.filter(name => !_.isEqual(request[name], tuned[name])).map(name => [name, request[name] ?? null])), routed: window.fetch !== baseFetch || tools.length > 0 };
    };
    // 收到的正文里如果有模板，执行一次并把结果写回正文，之后不再重复执行。
    const settleMessage = async floor => {
        const row = chat[floor];
        if (!row?.mes?.includes('<%')) return;
        const context = templateContext({ runType: 'render_permanent', message_id: floor, swipe_id: row.swipe_id ?? 0, is_last: floor >= chat.length - 1, is_user: !!row.is_user, is_system: !!row.is_system, name: row.name });
        const value = await evaluate(row.mes, context, `第 ${floor} 楼`);
        if (value != null && value !== row.mes) { row.mes = value; if (row.swipes) row.swipes = row.swipes.map((old, index) => index === (row.swipe_id ?? 0) ? value : old); }
    };
    // 显示用：正则换出来的内容里的模板，以及世界书里标着 [RENDER] 的条目。
    const renderMessage = async (text, floor) => {
        const row = chat[floor];
        if (!row) return { text, before: '', after: '' };
        templateState.dryRun = true;
        try {
            const context = templateContext({ runType: 'render', message_id: floor, swipe_id: row.swipe_id ?? 0, is_last: floor >= chat.length - 1, is_user: !!row.is_user, is_system: !!row.is_system, name: row.name });
            const before = await evaluateSpecial(context, { mark: '@@render_before', title: '[RENDER:BEFORE]' }), body = text === null ? null : await evaluate(text, context, `第 ${floor} 楼`);
            return { text: body ?? text, before, after: await evaluateSpecial(context, { mark: '@@render_after', title: '[RENDER:AFTER]', text: body ?? row.mes }) };
        } finally { templateState.dryRun = false; }
    };

    /* ───────── 对外的接口 ───────── */
    const waitFor = name => window[name] !== undefined ? Promise.resolve() : new Promise(resolve => eventSource.once(`global_${name}_initialized`, resolve));
    const hasMvu = row => _.has(row?.variables?.[row.swipe_id ?? 0], 'stat_data');
    const waitGlobalInitialized = async (name, target) => {
        await waitFor(name);
        if (target && target !== window) Object.defineProperty(target, name, { get: () => window[name], set() {}, configurable: true });
        if (name !== 'Mvu') return;
        // 等它读完初始变量、登记完自己的监听再放行：别的脚本都指望 MVU 先处理，自己再接着做。
        const settled = () => (hasMvu(chat[0]) || _.takeRight(chat, 10).some(hasMvu)) && eventSource.events.mag_invoke_mvu?.length;
        for (let tries = 0; tries < 100 && !settled(); tries++) await sleep(50);
    };
    const lastMessageId = () => chat.length - 1;
    const errorCatched = (fn, name = '脚本') => (...args) => { const fail = error => { reportError(error, name); notice('error', error.message, name); throw error; }; try { const result = fn(...args); return typeof result?.then === 'function' ? result.then(undefined, fail) : result; } catch (error) { return fail(error); } };
    const buttonHash = text => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let index = 0; index < text.length; index++) { const code = text.charCodeAt(index); a = Math.imul(a ^ code, 2654435761); b = Math.imul(b ^ code, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return 4294967296 * (2097151 & b) + (a >>> 0); };
    const buttonEvent = (id, name) => `${id}_${buttonHash(String(name))}`;
    const announceButtons = _.debounce(() => post({ type: 'buttons', list: state.scripts.filter(script => script.enabled && script.button?.enabled !== false).flatMap(script => (script.button?.buttons || []).filter(item => item.visible !== false).map(item => ({ event: buttonEvent(script.id, item.name), name: item.name, script: script.name }))) }), 30);
    const formatDisplayed = text => call('format', String(text ?? ''));
    // 要当场拿到结果的那几个函数用这一份：宏、仅显示的正则、Markdown。
    const displayHtml = (text, { isUser = false, floor = chat.length - 1 } = {}) => DOMPurify.sanitize(window.RPTavernMarkdown.toHtml(formatAsTavernRegexedString(substitute(text), isUser ? 'user_input' : 'ai_output', 'display', { depth: Math.max(0, chat.length - 1 - floor) })), { ADD_ATTR: ['target'] });
    const charData = () => state.character ? copy(state.character) : null;
    const TavernHelper = {
        tavern_events, iframe_events, getChatMessages, setChatMessages, createChatMessages, deleteChatMessages, rotateChatMessages,
        setChatMessage: async (value, message_id, { swipe_id = 'current', refresh = 'display_and_render_current' } = {}) => { const item = typeof value === 'string' ? { message: value } : value, row = chat[message_id]; if (!row) return; const mode = refresh === 'none' ? 'none' : refresh === 'all' ? 'all' : 'affected'; if (swipe_id === 'current' || swipe_id === (row.swipe_id ?? 0)) return setChatMessages([{ message_id, ...item }], { refresh: mode }); const swipes = (row.swipes ?? [row.mes]).slice(); if (item.message !== undefined) swipes[swipe_id] = item.message; const data = swipes.map((_text, index) => index === swipe_id && item.data ? item.data : row.variables?.[index] ?? {}); return setChatMessages([{ message_id, swipes, swipes_data: data, swipe_id }], { refresh: mode }); },
        ...bookApi, getTavernRegexes, replaceTavernRegexes, updateTavernRegexesWith: async (updater, option) => { const next = await updater(getTavernRegexes(option)); await replaceTavernRegexes(next, option); return next; }, isCharacterTavernRegexesEnabled: () => true, formatAsTavernRegexedString,
        ...livePreset.helper,
        generate, generateRaw, stopAllGeneration: () => { call('generate.stop').catch(() => {}); return runningGenerations.size > 0; }, stopGenerationById: id => { const known = runningGenerations.has(id); if (known) call('generate.stop').catch(() => {}); return known; }, getModelList: async () => [state.model], getProxyPresetNames: () => [],
        builtin_prompt_default_order: ['world_info_before', 'persona_description', 'char_description', 'char_personality', 'scenario', 'world_info_after', 'dialogue_examples', 'chat_history', 'user_input'],
        injectPrompts: (prompts, { once = false } = {}) => { for (const item of prompts) injected.set(item.id, { ...item, once }); return { uninject: () => TavernHelper.uninjectPrompts(prompts.map(item => item.id)) }; }, uninjectPrompts: ids => ids.forEach(id => injected.delete(id)),
        triggerSlash: command => runCommands(command), triggerSlashWithResult: command => runCommands(command), substitudeMacros: text => substitute(text), getLastMessageId: lastMessageId, getMessageId: name => { const match = /^TH-message--(\d+)--/.exec(name); if (!match) throw Error(`${name} 不是楼层里的界面`); return Number(match[1]); },
        formatAsDisplayedMessage: (text, { message_id = 'last' } = {}) => { const floor = message_id === 'last' ? chat.length - 1 : message_id === 'last_user' ? _.findLastIndex(chat, row => row.is_user) : message_id === 'last_char' ? _.findLastIndex(chat, row => !row.is_user) : floorOf(message_id); return displayHtml(text, { isUser: !!chat[floor]?.is_user, floor }); }, formatAsDisplayedMessageAsync: formatDisplayed, retrieveDisplayedMessage: id => $(`#chat > .mes[mesid="${id}"] .mes_text`), refreshOneMessage: async id => { await refreshFloors('affected', [Number(id)]); },
        getCharData: charData, getCharAvatarPath: () => state.charAvatar, getChatHistoryBrief: async () => [], getChatHistoryDetail: async () => ({}), RawCharacter: class { constructor(data) { this.data = data; } static find() { return charData(); } static findIndex() { return 0; } getCardData() { return this.data; } getAvatarId() { return this.data?.avatar || ''; } getRegexScripts() { return copy(state.regexes.character); } getCharacterBook() { return null; } getWorldName() { return state.bookName; } },
        getCharacterNames: () => state.character ? [state.character.name] : [], getCharacterIds: () => state.character ? [state.character.avatar] : [], getCurrentCharacterName: () => state.character?.name ?? null, getCurrentCharacterId: () => state.character?.avatar ?? null,
        getCharacter: async () => { const data = state.character?.data || {}; return { avatar: state.character?.avatar, version: data.character_version || '', creator: data.creator || '', creator_notes: data.creator_notes || '', worldbook: state.bookName || null, description: data.description || '', first_messages: [data.first_mes, ...(data.alternate_greetings || [])].filter(Boolean), extensions: { ...data.extensions, regex_scripts: getTavernRegexes({ type: 'character' }), tavern_helper: { scripts: [], variables: copy(state.characterVars) } } }; },
        createCharacter: async () => unsupported('由脚本新建角色'), createOrReplaceCharacter: async () => unsupported('由脚本改写角色'), deleteCharacter: async () => unsupported('由脚本删除角色'), replaceCharacter: async () => unsupported('由脚本改写角色'), updateCharacterWith: async () => unsupported('由脚本改写角色'),
        getPersonaNames: () => [state.userName], getPersonaIds: () => ['user'], getCurrentPersonaName: () => state.userName, getCurrentPersonaId: () => 'user', getPersonaAvatarPath: () => state.userAvatar, getPersona: () => ({ avatar_id: 'user', avatar: state.userAvatar, name: state.userName, title: '', description: state.persona, position: 0, depth: 4, role: 0, lorebook: '', connections: [], is_default: true }),
        ...Object.fromEntries(['createPersona', 'createOrReplacePersona', 'deletePersona', 'replacePersona', 'updatePersonaWith'].map(name => [name, async () => unsupported('由脚本改写玩家人设')])),
        getScriptTrees: ({ type } = {}) => copy(state.scripts.filter(script => type === 'global' ? false : script.source === type).map(script => ({ type: 'script', ..._.pick(script, ['enabled', 'name', 'id', 'content', 'info', 'button', 'data']) }))), replaceScriptTrees: () => unsupported('由脚本改写脚本库'), updateScriptTreesWith: () => unsupported('由脚本改写脚本库'),
        getAllEnabledScriptButtons: () => Object.fromEntries(state.scripts.filter(script => script.enabled).map(script => [script.id, (script.button?.buttons || []).filter(item => item.visible !== false).map(item => ({ button_id: buttonEvent(script.id, item.name), button_name: item.name }))])),
        registerMacroLike: (regex, replace) => { if (!macroLikes.some(item => item.regex.source === regex.source)) macroLikes.push({ regex, replace }); return { unregister: () => TavernHelper.unregisterMacroLike(regex) }; }, unregisterMacroLike: regex => { _.remove(macroLikes, item => item.regex.source === regex.source); },
        initializeGlobal: (name, value) => { window[name] = value; eventSource.emit(`global_${name}_initialized`); }, waitGlobalInitialized: name => waitGlobalInitialized(name), registerVariableSchema() {}, errorCatched,
        getTavernHelperVersion: () => HELPER_VERSION, getFrontendVersion: () => HELPER_VERSION, getTavernVersion: () => TAVERN_VERSION, updateTavernHelper: async () => false, updateFrontendVersion: async () => false,
        isAdmin: () => false, getTavernHelperExtensionId: () => 'JS-Slash-Runner', getExtensionType: () => null, getExtensionStatus: () => null, isInstalledExtension: () => false, ...Object.fromEntries(['installExtension', 'uninstallExtension', 'reinstallExtension', 'updateExtension', 'importRawCharacter', 'importRawChat', 'importRawPreset', 'importRawWorldbook', 'importRawTavernRegex', 'getTavernFile', 'uploadTavernFile', 'deleteTavernFile'].map(name => [name, async () => unsupported(name)])),
        ...Object.fromEntries(['audioEnable', 'audioImport', 'audioMode', 'audioPlay', 'audioSelect', 'playAudio', 'pauseAudio', 'replaceAudioList', 'appendAudioList', 'setAudioSettings'].map(name => [name, () => {}])), getAudioList: () => [], getAudioSettings: () => ({ enabled: false, mode: 'repeat_all', muted: false, volume: 50 }), getCurrentAudio: () => null,
        builtin: { addOneMessage() {}, copyText: text => call('copy', String(text)), duringGenerating: () => !!state.generating, getImageTokenCost: async () => 0, getVideoTokenCost: async () => 0, parseRegexFromString: text => { const value = keyValue(text); return value instanceof RegExp ? value : null; }, promptManager: livePreset.promptManager, reloadAndRenderChatWithoutEvents: () => call('refresh', null), reloadChatWithoutEvents: () => call('refresh', null), reloadEditor() {}, reloadEditorDebounced() {}, renderMarkdown: text => displayHtml(text), renderPromptManager() {}, renderPromptManagerDebounced() {}, saveSettings: async () => flush(true), uuidv4: uuid }
    };
    const saveNow = async () => { flush(true); };
    const extraContext = {};
    function getContext() {
        return {
            accountStorage: localStorage, chat, characters: state.character ? [state.character] : [], groups: [], name1: state.userName, name2: state.character?.name ?? '', characterId: state.character ? '0' : undefined, groupId: null, chatId: state.chatId, getCurrentChatId: () => state.chatId, getRequestHeaders: () => ({ 'Content-Type': 'application/json' }), doNewChat: () => commands.newchat(), reloadCurrentChat: () => call('refresh', null), renameChat: async () => {},
            saveSettingsDebounced: () => { touch(); livePreset.save(); }, onlineStatus: state.online ? 'Valid' : 'no_connection', maxContext: state.maxContext, chatMetadata, chat_metadata: chatMetadata, saveMetadataDebounced: () => touch(), saveMetadata: saveNow, saveChat: saveNow, saveChatConditional: saveNow, streamingProcessor: streaming, eventSource, eventTypes: tavern_events, event_types: tavern_events,
            addOneMessage() {}, deleteLastMessage: () => deleteChatMessages([chat.length - 1]), deleteMessage: id => deleteChatMessages([id]), generate: generateAs, sendStreamingRequest: async () => unsupported('sendStreamingRequest'), sendGenerationRequest: async () => unsupported('sendGenerationRequest'), stopGeneration: () => { call('stop').catch(() => {}); return true; },
            tokenizers: {}, getTextTokens: () => [], getTokenCount: countTokens, getTokenCountAsync: async text => countTokens(text), extensionPrompts: Object.fromEntries([...injected].map(([id, item]) => [id, { value: item.content, position: item.position === 'in_chat' ? 1 : -1, depth: item.depth, scan: !!item.should_scan, role: roles.indexOf(item.role) }])), setExtensionPrompt: (id, content, position, depth = 4, scan = false, role = 0, filter = null) => { if (content) injected.set(id, { id, content, position: position === 1 ? 'in_chat' : 'none', depth, role: roles[role] || 'system', should_scan: scan, filter }); else injected.delete(id); },
            updateChatMetadata: (value, reset) => { if (reset) for (const key of Object.keys(chatMetadata)) delete chatMetadata[key]; Object.assign(chatMetadata, value); touch(); }, openCharacterChat: async () => {}, openGroupChat: async () => {}, sendSystemMessage() {}, activateSendButtons() {}, deactivateSendButtons() {}, saveReply: async () => {}, substituteParams: text => substitute(text), substituteParamsExtended: (text, extra) => substitute(text, extra),
            SlashCommandParser: { addCommandObject: command => registered.set(String(command.name).toLowerCase(), ({ text, named }) => command.callback(named, text)), addCommand: (name, callback) => registered.set(String(name).toLowerCase(), ({ text, named }) => callback(named, text)), commands: {} }, SlashCommand: { fromProps: props => props }, SlashCommandArgument: { fromProps: props => props }, SlashCommandNamedArgument: { fromProps: props => props }, ARGUMENT_TYPE: {},
            executeSlashCommandsWithOptions, executeSlashCommands: executeSlashCommandsWithOptions, registerSlashCommand: (name, callback) => registered.set(String(name).toLowerCase(), ({ text, named }) => callback(named, text)), timestampToMoment: value => value, registerHelper() {}, registerMacro: (name, value) => customMacros.set(name, value), unregisterMacro: name => customMacros.delete(name), registerFunctionTool: toolManager.registerFunctionTool, unregisterFunctionTool: toolManager.unregisterFunctionTool, isToolCallingSupported: toolsAllowed, canPerformToolCalls: toolsAllowed, ToolManager: toolManager,
            registerDebugFunction() {}, renderExtensionTemplate: () => '', renderExtensionTemplateAsync: async () => '', callPopup, callGenericPopup, Popup, POPUP_TYPE, POPUP_RESULT, showLoader() {}, hideLoader() {}, mainApi: 'openai', extensionSettings, extension_settings: extensionSettings, ModuleWorkerWrapper: class { constructor(fn) { this.fn = fn; } update(...args) { return this.fn(...args); } }, getTokenizerModel: () => state.model, generateQuietPrompt: async options => generate({ user_input: typeof options === 'string' ? options : options?.quietPrompt, should_silence: true }), generateRaw: async options => generateRaw({ user_input: typeof options === 'string' ? options : options?.prompt, should_silence: true, ordered_prompts: [...(options?.systemPrompt ? [{ role: 'system', content: options.systemPrompt }] : []), 'user_input'] }),
            writeExtensionField: async (_id, key, value) => { if (state.character) _.set(state.character.data, ['extensions', key], value); }, getThumbnailUrl: type => type === 'persona' ? state.userAvatar : state.charAvatar, selectCharacterById: async () => {}, messageFormatting: (text, _name, _system, isUser, messageId) => displayHtml(text, { isUser, ...(messageId >= 0 ? { floor: Number(messageId) } : {}) }), shouldSendOnEnter: () => false, isMobile: () => /Android|iPhone|iPad/i.test(navigator.userAgent), t: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''), translate: text => text, getCurrentLocale: () => 'zh-cn', addLocaleData() {}, tags: [], tagMap: {}, menuType: '', createCharacterData: {},
            chatCompletionSettings: livePreset.live, textCompletionSettings: {}, powerUserSettings: { persona_description: state.persona, name: state.userName }, getChatCompletionModel: () => state.model, getCharacters: async () => {}, getOneCharacter: async () => {}, getCharacterCardFields: () => { const data = state.character?.data || {}; return { system: data.system_prompt || '', mesExamples: data.mes_example || '', description: data.description || '', personality: data.personality || '', persona: state.persona, scenario: data.scenario || '', jailbreak: data.post_history_instructions || '', version: data.character_version || '' }; }, uuidv4: uuid, humanizedDateTime: () => new Date().toISOString().replace(/[:.]/g, '-'), updateMessageBlock: id => { touch(); call('refresh', [Number(id)]).catch(() => {}); }, appendMediaToMessage() {}, ensureMessageMediaIsArray() {},
            loadWorldInfo: async name => ({ entries: Object.fromEntries((await readBook(name)).map(raw => [raw.uid, raw])) }), saveWorldInfo: async (name, data) => { await writeBook(name, Object.values(data.entries || {})); }, reloadWorldInfoEditor() {}, updateWorldInfoList: async () => {}, convertCharacterBook: book => book, getWorldInfoPrompt: async () => ({ worldInfoString: '', worldInfoBefore: '', worldInfoAfter: '', worldInfoExamples: [], worldInfoDepth: [] }), getWorldInfoNames: () => state.bookNames.slice(), CONNECT_API_MAP: {}, getTextGenServer: () => '', extractMessageFromData: data => data?.choices?.[0]?.message?.content ?? '', getPresetManager: (api = 'openai') => api === 'openai' || !api ? livePreset.manager : null, printMessages: () => call('refresh', null), clearChat: async () => {}, ChatCompletionService: {}, TextCompletionService: {}, ConnectionManagerRequestService: {}, updateReasoningUI() {}, parseReasoningFromString: () => null, unshallowCharacter: async () => {}, unshallowGroupMembers: async () => {}, openThirdPartyExtensionMenu() {}, swipe: { left() {}, right() {}, to() {}, refresh() {} },
            variables: { local: { get: key => locals()[key], set: (key, value) => { locals()[key] = value; touch(); }, del: key => { delete locals()[key]; touch(); }, has: key => key in locals() }, global: { get: key => globals()[key], set: (key, value) => { globals()[key] = value; touch(); }, del: key => { delete globals()[key]; touch(); }, has: key => key in globals() } }, symbols: { ignore: Symbol.for('ignore') }, constants: { unset: Symbol.for('unset') }, macros, SlashCommandEnumValue: class { constructor(value, description = null) { Object.assign(this, { value, description }); } },
            scrollChatToBottom: () => { call('scroll').catch(() => {}); }, scrollOnMediaLoad() {}, loader: { show: () => ({ id: '', hide: async () => {} }), hide: async () => {}, active: () => [], get: () => null }, messageFormatter: { addHook: () => () => {}, format: (text, _name, _system, isUser) => displayHtml(text, { isUser }) },
            getMediaDisplay: () => 'list', getMediaIndex: () => 0, getCharacterSource: () => '', getReasoningTemplateByName: () => null, getExtensionManifest: () => null, importTags: async () => false, importFromExternalUrl: async () => unsupported('从网址导入'), registerDataBankScraper() {}, generateRawData: async () => unsupported('generateRawData'),
            writeExtensionFieldBulk: async (_ids, key, value) => { await getContext().writeExtensionField(0, key, value); }, ...extraContext
        };
    }
    const SillyTavern = { libs: { lodash: _, yaml: YAML, DOMPurify, localforage, showdown }, getContext, event_types: tavern_events, eventSource };
    // 模板的各项功能固定开着，脚本改了开关只是照记下来，读的时候还给它。
    const defaultFeatures = { enabled: true, generate_enabled: true, generate_loader_enabled: true, render_enabled: true, render_loader_enabled: true, with_context_disabled: false, debug_enabled: false, autosave_enabled: true, preload_worldinfo_enabled: true, code_blocks_enabled: true, raw_message_evaluation_enabled: true, filter_message_enabled: true, cache_enabled: 0, inject_loader_enabled: false, invert_enabled: true, compile_workers: false, sandbox: false }, features = { ...defaultFeatures };
    // 卡片的界面常从上层页面取这几个函数；那里不属于哪个脚本，用脚本变量时要自己写明编号。
    Object.assign(TavernHelper, bindVariables(() => { throw new Error('在这里读写脚本变量，要写明 script_id'); }));
    const EjsTemplate = { evaltemplate: (code, context) => evaluateTemplate(code, context || templateContext()), evalTemplate: (code, context) => evaluateTemplate(code, context || templateContext()), prepareContext: async (env, floor) => templateContext({ ...env, floor }), getSyntaxErrorInfo: async code => { try { compileTemplate(String(code)); return ''; } catch (error) { return String(error.message); } }, allVariables: floor => copy(loadVariables(floor)), saveVariables: async () => flush(true), setFeatures: next => { Object.assign(features, next); }, resetFeatures: () => { Object.assign(features, defaultFeatures); }, getFeatures: () => ({ ...features }), refreshWorldInfo: () => preload(), defines: shared, get initialVariables() { return templateState.initial; }, parseJSON: looseJson, jsonPatch, compileTemplate: async code => compileTemplate(code) };
    // promptManager：脚本在酒馆里要从 openai.js 里取，这里没有那个文件，直接摆在页面上。
    Object.assign(window, { TavernHelper, EjsTemplate, toastr, eventSource, event_types: tavern_events, localforage, showdown, promptManager: livePreset.promptManager });
    Object.defineProperty(window, 'SillyTavern', { get: () => SillyTavern, configurable: true });

    /* ───────── 给每个脚本、每个界面装上属于它自己的接口 ───────── */
    const own = new WeakMap();
    // 卡片导出文件：浏览器里照常下载。装成应用时网页的下载走不通，改由软件的保存通道写到手机里。
    const keepFile = anchor => {
        const url = anchor.href;
        if (!state.savesFiles || !anchor.hasAttribute('download') || !/^(?:blob|data):/i.test(url)) return false;
        fetch(url).then(response => response.blob()).then(blob => call('save', blob, anchor.download)).catch(error => notice('warning', '文件没有导出来：' + error.message));
        return true;
    };
    const bridgeDownloads = target => {
        const anchor = target.HTMLAnchorElement.prototype, { click } = anchor, dispatch = target.EventTarget.prototype.dispatchEvent;
        anchor.click = function () { if (!keepFile(this)) click.call(this); };
        // 没放进页面的链接也能被点，有的导出组件就是这么做的。
        anchor.dispatchEvent = function (event) { return event?.type === 'click' && !this.isConnected && keepFile(this) ? true : dispatch.call(this, event); };
        target.addEventListener('click', event => { const link = event.target.closest?.('a[download]'); if (link && !event.defaultPrevented && keepFile(link)) event.preventDefault(); });
    };
    bridgeDownloads(window);
    const installApi = (target, identity) => {
        bindNestedPages(target);
        const script = () => findScript(identity.scriptId), listeners = new Map(), name = () => identity.name;
        const scriptId = () => { if (!identity.scriptId) throw new Error('你只能在脚本里使用 getScriptId'); return identity.scriptId; };
        const messageId = () => { if (identity.floor === undefined) throw new Error('你只能在楼层里的界面使用 getCurrentMessageId'); return identity.floor(); };
        const numeric = new Set(['MESSAGE_SWIPED', 'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED'].map(key => tavern_events[key]));
        const wrap = (event, listener, once) => {
            const table = listeners.get(event) || listeners.set(event, new Map()).get(event);
            if (table.has(listener)) return table.get(listener);
            const wrapper = (...args) => { if (!table.has(listener)) return undefined; if (numeric.has(event)) { args[0] = parseInt(args[0]); if (isNaN(args[0])) return undefined; } if (once) off(event, listener); return listener(...args); };
            table.set(listener, wrapper);
            return wrapper;
        };
        const off = (event, listener) => { const wrapper = listeners.get(event)?.get(listener); if (wrapper) { listeners.get(event).delete(listener); eventSource.removeListener(event, wrapper); } };
        const listen = (method, once) => (event, listener) => { eventSource[method](event, wrap(event, listener, once)); return { stop: () => off(event, listener) }; };
        const clearAll = () => { for (const [event, table] of listeners) for (const listener of [...table.keys()]) off(event, listener); };
        const setButtons = buttons => { const item = script(); if (!item) return; item.button = { enabled: true, ...item.button, buttons }; announceButtons(); };
        const api = {
            ...TavernHelper, ...bindVariables(scriptId), _, YAML, toastr, z: window.z, EjsTemplate, TavernHelper, showdown, $tavern: undefined,
            eventOn: listen('on'), eventMakeFirst: listen('makeFirst'), eventMakeLast: listen('makeLast'), eventOnce: listen('on', true), eventEmit: (event, ...args) => eventSource.emit(event, ...args), eventEmitAndWait: (event, ...args) => eventSource.emitAndWait(event, ...args), eventRemoveListener: off,
            eventClearEvent: event => { for (const listener of [...(listeners.get(event)?.keys() || [])]) off(event, listener); }, eventClearListener: listener => { for (const event of listeners.keys()) off(event, listener); }, eventClearAll: clearAll, eventOnButton: (button, listener) => { api.eventOn(buttonEvent(scriptId(), button), listener); },
            getIframeName: name, getScriptId: scriptId, getCurrentMessageId: messageId, reloadIframe: () => identity.reload(), getScriptName: () => script()?.name || '', getScriptInfo: () => script()?.info || '', replaceScriptInfo: info => { const item = script(); if (item) item.info = info; }, getScriptWorldbookName: () => null,
            getButtonEvent: button => buttonEvent(scriptId(), button), getScriptButtons: () => copy(script()?.button?.buttons || []), replaceScriptButtons: (first, second) => setButtons(copy(typeof first === 'string' ? second : first)),
            updateScriptButtonsWith: updater => { const result = updater(api.getScriptButtons()); if (typeof result?.then === 'function') return result.then(value => { setButtons(value); return value; }); setButtons(result); return result; },
            appendInexistentScriptButtons: (first, second) => { const old = api.getScriptButtons(); setButtons([...old, ...(typeof first === 'string' ? second : first).filter(item => !old.some(button => button.name === item.name))]); },
            getAllVariables: () => copy(identity.floor ? Object.assign({}, variablesOf({ type: 'global' }), variablesOf({ type: 'character' }), variablesOf({ type: 'chat' }), ...chat.slice(0, messageId() + 1).map(row => row.variables?.[row.swipe_id ?? 0])) : Object.assign({}, variablesOf({ type: 'global' }), variablesOf({ type: 'character' }), script()?.data, variablesOf({ type: 'chat' }))),
            errorCatched: fn => errorCatched(fn, identity.title), initializeGlobal: TavernHelper.initializeGlobal, waitGlobalInitialized: global => waitGlobalInitialized(global, target), registerMacroLike: (regex, replace) => { const result = TavernHelper.registerMacroLike(regex, replace); target.addEventListener('pagehide', result.unregister); return result; },
            _th_impl: { _init() {}, _log() {}, _clearLog() {}, writeExtensionField: getContext().writeExtensionField }, __TH_IFRAME_ID: name(), __VUE_PROD_DEVTOOLS__: true, __VUE_OPTIONS_API__: true, __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false
        };
        Object.assign(target, _.omit(api, '$tavern'));
        bridgeDownloads(target);
        // 脚本和界面里直接请求酒馆服务端的地址，都由这一页统一回应。
        const targetFetch = target.fetch.bind(target);
        target.fetch = async (input, init) => {
            if (typeof input === 'string' && SERVER_PATH.test(input.replace(/[?#].*$/, ''))) return window.fetch(input, init);
            const response = await targetFetch(input, init);
            // 下载网页或脚本再自己写进页面的，里面的写法也要换。
            if (!response.ok || !/html|javascript/i.test(response.headers.get('content-type') || '')) return response;
            const { status, statusText, headers, url } = response;
            return Object.defineProperty(new target.Response(homeward(await response.text()), { status, statusText, headers }), 'url', { value: url });
        };
        Object.defineProperty(target, 'SillyTavern', { get: () => ({ ...getContext(), getContext }), configurable: true });
        // 有的脚本不等 MVU 载入就直接用它的名字，先放一个会自己补上的位置。
        Object.defineProperty(target, 'Mvu', { get: () => window.Mvu, set() {}, configurable: true });
        target.addEventListener('pagehide', clearAll);
        target.addEventListener('error', event => reportError(event.error || event.message, identity.title));
        target.addEventListener('unhandledrejection', event => reportError(event.reason, identity.title));
        own.set(target, { clearAll });
        return api;
    };

    /* ───────── 脚本 ───────── */
    const scriptTag = url => `<script src="${url}"></` + 'script>';
    const startScript = script => new Promise(resolve => {
        const frame = document.createElement('iframe');
        frame.id = frame.name = `TH-script--${script.name}--${script.id}`; frame.className = 'rp-script-frame'; frame.hidden = true;
        const begin = target => {
            Object.assign(target, { $, jQuery: $ });
            installApi(target, { name: frame.id, title: `脚本「${script.name}」`, scriptId: script.id, reload: () => { frame.remove(); startScript(script); } });
        };
        window.__rpScriptStart ||= new Map(); window.__rpScriptStart.set(frame.id, begin);
        window.__rpScriptDone ||= new Map(); window.__rpScriptDone.set(frame.id, resolve);
        const source = homeward(/^\s*```[^\n]*\n([\s\S]*)\n```\s*$/.exec(script.content)?.[1] ?? script.content).replace(/<\/script/gi, '<\\/script');
        frame.srcdoc = `<!DOCTYPE html><html><head><base href="${CDNS[0]}/"><script>parent.__rpScriptStart.get(${JSON.stringify(frame.id).replace(/</g, '\\u003c')})(window);</` + `script>${scriptTag(CDNS[0] + '/npm/vue@3/dist/vue.runtime.global.prod.min.js')}${scriptTag(CDNS[0] + '/npm/vue-router@4/dist/vue-router.global.prod.min.js')}</head><body><script type="module">\n${source}\n</` + `script><script type="module">parent.__rpScriptDone.get(${JSON.stringify(frame.id).replace(/</g, '\\u003c')})();</` + 'script></body></html>';
        frame.addEventListener('load', () => setTimeout(resolve, 50));
        document.body.append(frame);
        setTimeout(resolve, 15000);
    });
    const startScripts = async () => {
        document.getElementById('tavern_helper').innerHTML = state.scripts.map(script => `<div data-script-id="${_.escape(script.id)}"></div>`).join('');
        // 酒馆里各脚本同时载入，互相用事件等待。
        await Promise.all(state.scripts.filter(script => script.enabled && String(script.content || '').trim()).map(startScript));
        announceButtons();
    };

    /* ───────── 楼层里的界面 ───────── */
    const pages = new Map(), pageContent = new Map();
    const baseStyle = '*,*::before,*::after{box-sizing:border-box}html,body{margin:0!important;padding:0;overflow:hidden!important;max-width:100%!important}';
    // 酒馆助手给每个界面都带了 Tailwind 的基础样式，作者是对着它调的版面；这里只带等效的重置，真用到工具类时再载入整套。
    const resetStyle = '@layer base{*,::after,::before{margin:0;padding:0;border:0 solid}html{line-height:1.5;-webkit-text-size-adjust:100%;tab-size:4;font-family:ui-sans-serif,system-ui,sans-serif}hr{height:0;color:inherit;border-top-width:1px}h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;text-decoration:inherit}b,strong{font-weight:bolder}code,kbd,samp,pre{font-family:ui-monospace,monospace;font-size:1em}small{font-size:80%}table{text-indent:0;border-color:inherit;border-collapse:collapse}ol,ul,menu{list-style:none}img,svg,video,canvas,audio,iframe,embed,object{display:block;vertical-align:middle}img,video{max-width:100%;height:auto}button,input,select,optgroup,textarea{font:inherit;letter-spacing:inherit;color:inherit;border-radius:0;background-color:transparent;opacity:1}textarea{resize:vertical}[hidden]{display:none!important}}';
    const remotePage = /\.load\(|import\s*\(|\bfrom\s*['"]https?:|\bfetch\(|<script[^>]+src=/i, usesTailwind = /class\s*=\s*["'][^"']*(?:^|[\s"'])(?:flex|grid|hidden|absolute|relative|w-full|h-full|(?:[mp][trblxy]?|gap|w|h|text|bg|border|rounded|shadow|font|items|justify)-[\w[\]./%#-]+)(?=[\s"'])/;
    const pageHead = html => {
        const remote = remotePage.test(html), cdn = CDNS[0] + '/npm/', parts = [`<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>${resetStyle}</style><style>${baseStyle}.user_avatar,.user-avatar{background-image:url('${state.userAvatar}')}.char_avatar,.char-avatar{background-image:url('${state.charAvatar}')}</style>`];
        parts.push(scriptTag(new URL('../../vendor/tavern/jquery.min.js', location.href).href), '<script>parent.__rpTavern.watchDownloads(jQuery)</' + 'script>');
        if (remote || /\bfa[srb]?[ -]/.test(html)) parts.push(`<link rel="stylesheet" href="${cdn}@fortawesome/fontawesome-free@7/css/all.min.css">`);
        if (remote || usesTailwind.test(html)) parts.push(scriptTag(cdn + '@tailwindcss/browser@4.1.12/dist/index.global.js'));
        if (remote || /\.(?:draggable|droppable|sortable|resizable|slider|dialog|accordion|tabs|progressbar)\(/.test(html)) parts.push(scriptTag(cdn + 'jquery-ui@1/dist/jquery-ui.min.js'), `<link rel="stylesheet" href="${cdn}jquery-ui@1/themes/base/theme.min.css">`, scriptTag(cdn + 'jquery-ui-touch-punch@0.2.3'));
        if (remote || /\bVue\b|VueRouter/.test(html)) parts.push(scriptTag(cdn + 'vue@3/dist/vue.runtime.global.prod.min.js'), scriptTag(cdn + 'vue-router@4/dist/vue-router.global.prod.min.js'));
        return parts.join('\n');
    };
    // 界面里写的「一屏高」指的是聊天窗口的高度，不是这个小框自己的高度。
    const fixViewport = html => html.replace(/(min-height\s*:\s*)([^;{}"']*?)(\d+(?:\.\d+)?)vh/gi, (_whole, head, before, value) => `${head}${before}calc(var(--TH-viewport-height, 100vh) * ${value / 100})`);
    const openPage = async (target, nonce) => {
        if (!pageContent.has(nonce)) await new Promise(resolve => { pages.set(nonce, resolve); });
        const page = pageContent.get(nonce), id = `TH-message--${page.floor}--${page.order}`;
        pageContent.delete(nonce); pages.delete(nonce);
        // 界面常要用脚本挂在上层页面的东西，脚本又常要等 MVU 就绪才挂上去，所以刚打开时等整套环境就绪；哪一步迟迟不好，也不一直等。
        await Promise.race([startup.then(() => chatReady).then(() => sleep(30)), sleep(12000)]);
        const view = { floor: page.floor }, doc = target.document, source = homeward(chatPage.rewritten(page.key, page.order) ?? page.html);
        target.name = id;
        // 重开文档会清掉这个窗口上已有的监听，所以先重开，再装接口。
        doc.open();
        Object.defineProperty(target, 'parent', { get: () => window, set() {}, configurable: true });
        installApi(target, { get name() { return `TH-message--${view.floor}--${page.order}`; }, title: `第 ${page.floor} 楼的界面`, floor: () => view.floor, reload: () => target.location.reload() });
        livePages.set(target, { view, key: page.key, order: page.order });
        // 界面常用 frameElement 找自己在哪一楼、改自己的尺寸。给它聊天页里对应的那个框，改动会转给真正显示的。
        Object.defineProperty(target, 'frameElement', { get: () => chatPage.frameOf(page.key, page.order), configurable: true });
        await eventSource.emit(iframe_events.MESSAGE_IFRAME_RENDER_STARTED, id);
        doc.write(`<!DOCTYPE html><html style="--TH-viewport-height:${page.viewport}px"><head>${pageHead(source)}</head><body>\n${fixViewport(source)}\n</body></html>`);
        doc.close();
        // 另一个域名下的页面在屏幕外时，浏览器会暂停它的绘制回调，所以除了监视尺寸，再按时间补量几次。
        let sent = -1;
        const report = () => { const height = Math.ceil(target.document?.body?.scrollHeight || 0); if (!height || height === sent) return; sent = height; chatPage.sized(page.key, page.order, height); software.postMessage({ rpTavernHeight: nonce, height }, '*'); };
        const soon = _.throttle(report, 60);
        const observe = () => {
            if (!target.document?.body || !target.ResizeObserver) return;
            report();
            new target.ResizeObserver(soon).observe(target.document.body);
            new target.MutationObserver(soon).observe(target.document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'open', 'hidden'] });
            for (const delay of [150, 500, 1200, 2500, 5000, 9000]) setTimeout(report, delay);
        };
        target.document.readyState === 'loading' ? target.addEventListener('DOMContentLoaded', observe) : observe();
        target.addEventListener('load', () => { report(); chatPage.frameOf(page.key, page.order)?.dispatchEvent(new Event('load')); eventSource.emit(iframe_events.MESSAGE_IFRAME_RENDER_ENDED, id); });
        target.addEventListener('pagehide', () => livePages.delete(target));
    };
    const livePages = new Map();
    window.__rpTavern = { openPage, watchDownloads };
    const chatPage = window.RPTavernChatPage.create({
        chat, rowsByKey, post, avatars: () => ({ user: state.userAvatar, char: state.charAvatar }),
        windowOf: (key, order) => { for (const [target, page] of livePages) if (page.key === key && page.order === order) return target; return null; }
    });
    // 让某一楼在聊天页里就位，脚本收到“已显示”时要能找得到它。
    const paintFloor = async floor => { const body = await call('body', Number(floor)).catch(() => null); if (body) chatPage.paint({ items: [body], pages: body.pages }); };

    /* ───────── 输入框的替身：脚本常往里填字、点发送 ───────── */
    const draft = document.getElementById('send_textarea');
    draft.addEventListener('input', () => call('input', draft.value).catch(() => {}));
    document.getElementById('send_but').addEventListener('click', () => { call('send', draft.value).catch(error => notice('warning', error.message)); draft.value = ''; });
    document.getElementById('mes_stop').addEventListener('click', () => call('stop').catch(() => {}));

    /* ───────── 启动 ───────── */
    const loadZod = async () => { for (const cdn of CDNS) { try { window.z = await Promise.race([import(`${cdn}/npm/zod@4.4.3/+esm`), sleep(6000).then(() => { throw new Error('太慢'); })]); return; } catch (_) { /* 换下一条线路 */ } } notice('warning', '脚本要用的组件没有下载下来，部分脚本可能不能用。检查网络后重新打开这张卡。'); };
    let started;
    const startup = new Promise(resolve => { started = resolve; });
    const bookMirror = new Map();
    const keepBook = ({ entries, order }) => {
        for (const raw of entries) bookMirror.set(raw.uid, raw);
        if (order.length !== bookMirror.size) { const known = new Set(order); for (const uid of [...bookMirror.keys()]) if (!known.has(uid)) bookMirror.delete(uid); }
    };
    const sameEntry = (a, b) => { for (const name in a) { const x = a[name], y = b[name]; if (x !== y && !(Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((item, index) => item === y[index]))) return false; } return true; };
    let chatReady = null;
    const handlers = {
        // 换了一条聊天。先把新的楼层摆好，再告诉脚本；变量框架要把新聊天的初始变量读完，界面才能打开。
        chat() {
            if (state.character) state.character.chat = state.chatId;
            chatReady = (async () => {
                const shown = await call('bodies').catch(() => null);
                if (shown) chatPage.paint(shown);
                await eventSource.emit(tavern_events.CHAT_CHANGED, state.chatId);
                if (window.Mvu) for (let tries = 0; tries < 60 && !chat.some(hasMvu); tries++) await sleep(50);
                flush();
            })();
            return chatReady.then(() => null);
        },
        async emit({ event, args = [] }) {
            const over = event === tavern_events.GENERATION_STOPPED || event === tavern_events.GENERATION_ENDED;
            if (event === tavern_events.GENERATION_STOPPED && streaming) { streaming.isStopped = true; streaming.abortController.abort(); }
            if (event === tavern_events.MESSAGE_UPDATED || event === tavern_events.MESSAGE_SWIPED) await paintFloor(args[0]);
            await eventSource.emit(event, ...args);
            if (over) streaming = null;
            flush(); return null;
        },
        // 一轮开始。酒馆在玩家这句话进入聊天之前就发出这两个事件：聊天里还没有它，输入框里还留着。所以先拿开，发完再放回去。
        async begin({ kind, floor }) {
            generationType = String(kind || '');
            streaming = { type: kind, messageId: -1, isFinished: false, isStopped: false, result: '', abortController: new AbortController() };
            heldRow = floor > 0 && floor === chat.length - 1 && chat[floor].is_user ? chat.pop() : null;
            const box = document.getElementById('send_textarea');
            if (heldRow) box.value = heldRow.mes;
            try {
                await eventSource.emit(tavern_events.GENERATION_STARTED, kind, {}, false);
                await readGenerateBefore(kind);
                await eventSource.emit(tavern_events.GENERATION_AFTER_COMMANDS, kind, {}, false);
            } finally { const held = heldRow; heldRow = null; box.value = ''; if (held && !chat.includes(held)) chat.push(held); }
            flush();
            return null;
        },
        // 一轮聊天里的固定流程，顺序与酒馆一致。
        async sent({ floor }) { inheritVariables(floor); await eventSource.emit(tavern_events.MESSAGE_SENT, floor); await settleMessage(floor); await paintFloor(floor); await eventSource.emit(tavern_events.USER_MESSAGE_RENDERED, floor); flush(); return null; },
        async received({ floor, kind = 'normal' }) { if (streaming) Object.assign(streaming, { isFinished: true, messageId: floor, result: chat[floor]?.mes ?? '' }); inheritVariables(floor); await eventSource.emit(tavern_events.MESSAGE_RECEIVED, floor, kind); await settleMessage(floor); await paintFloor(floor); await eventSource.emit(tavern_events.CHARACTER_MESSAGE_RENDERED, floor, kind); flush(); return null; },
        // 扫描世界书之前：脚本可以临时改条目、加条目、拿掉条目，只在这一轮有效。
        async loaded({ entries, order }) {
            keepBook({ entries, order });
            // 给脚本的是副本，它直接改也不会弄脏留着的这一份。
            const before = new Map(order.map(uid => bookMirror.get(uid)).filter(Boolean).map(raw => [{ ...raw, key: raw.key.slice(), keysecondary: raw.keysecondary.slice() }, raw]));
            const lore = { globalLore: [], characterLore: [...before.keys()], chatLore: [], personaLore: [] };
            await eventSource.emit(tavern_events.WORLDINFO_ENTRIES_LOADED, lore);
            flush();
            const left = Object.values(lore).flat(), kept = new Set(left);
            return { removed: [...before.keys()].filter(raw => !kept.has(raw)).map(raw => raw.uid), changed: left.filter(raw => before.has(raw) && !sameEntry(raw, before.get(raw))), added: left.filter(raw => !before.has(raw)) };
        },
        // 扫描之后、拼提示词之前：脚本这时改了聊天，后面的 {{lastUserMessage}} 等宏用的就是新内容。
        async scanned({ entries }) {
            await eventSource.emit(tavern_events.WORLDINFO_SCAN_DONE, {
                state: { current: 1, next: 0, loopCount: 1 }, new: { all: entries, successful: entries }, activated: { entries: new Map(entries.map(raw => [`${raw.world}.${raw.uid}`, raw])), text: entries.map(raw => raw.content).join('\n') },
                sortedEntries: entries, recursionDelay: { availableLevels: [], currentLevel: 0 }, budget: { current: state.maxContext, overflowed: false }, timedEffects: {}
            });
            if (entries.length) await eventSource.emit(tavern_events.WORLD_INFO_ACTIVATED, entries);
            flush();
            return null;
        },
        prompt: ({ payload }) => preparePrompt(payload), talk, world: ({ entries }) => prepareWorldInfo(entries), injections: () => activeInjections(), render: ({ text, floor }) => renderMessage(text, floor),
        async button({ event }) { await eventSource.emit(event); flush(); return null; },
        async variables({ floor }) { return { message: variablesOf({ type: 'message', message_id: floor }), chat: chatMetadata.variables }; }
    };
    const receive = async ({ data }) => {
        if (data.type === 'reply') { const task = waiting.get(data.id); waiting.delete(data.id); if (data.error) task?.reject(new Error(data.error)); else task?.resolve(data.value); return; }
        if (data.type === 'book') { keepBook(data); return; }
        if (data.type === 'paint') { chatPage.paint(data); return; }
        if (data.type === 'file') { files.read(String(data.path)).then(blob => { if (blob) post({ type: 'file', path: data.path, blob }); }); return; }
        if (data.type === 'draft') { draft.value = data.text; return; }
        if (data.type === 'act') { if (typeof data.draft === 'string') draft.value = data.draft; chatPage.act(data); flush(); return; }
        if (data.type === 'state') { applyState(data.patch); if (data.patch.chat) chatPage.arrange(); if (data.patch.values?.scripts) announceButtons(); for (const page of livePages.values()) { const row = rowsByKey.get(page.key), floor = row ? chat.indexOf(row) : -1; if (floor >= 0) page.view.floor = floor; } return; }
        if (data.type === 'page') { pageContent.set(data.nonce, data.page); pages.get(data.nonce)?.(); return; }
        if (data.type === 'model.delta') { modelStreams.get(data.token)?.(data.delta); return; }
        if (data.type === 'back') { const top = [...openPopups].at(-1); if (top) top.complete(null); else [...document.querySelectorAll('dialog[open]')].at(-1)?.close(); watchUi(); return; }
        if (data.type === 'talk.stop') { talks.get(data.id)?.abort(); return; }
        if (data.type === 'stream') { if (streaming && data.event === tavern_events.STREAM_TOKEN_RECEIVED) streaming.result = String(data.args[0] ?? ''); eventSource.emitAndWait(data.event, ...data.args); return; }
        const handler = handlers[data.type];
        if (!handler) return;
        if (data.patch) { applyState(data.patch); if (data.patch.chat) chatPage.arrange(); }
        try { await startup; post({ type: 'done', id: data.id, value: await handler(data) }); } catch (error) { reportError(error, '酒馆环境'); post({ type: 'done', id: data.id, error: String(error?.message || error) }); }
    };
    addEventListener('message', async event => {
        if (event.source !== software || event.data?.rpTavernBoot !== channelId || port) return;
        port = event.ports[0];
        port.onmessage = receive;
        applyState(event.data.state);
        for (const script of state.scripts) script.data = isObject(script.data) ? script.data : {};
        booted = true;
        const usesScripts = state.scripts.some(script => script.enabled);
        if (usesScripts || chat.length) await loadZod();
        await preload().catch(error => reportError(error, '提示词模板'));
        const shown = await call('bodies').catch(() => null);
        if (shown) chatPage.paint(shown);
        await startScripts();
        chatPage.start();
        // MVU 载入后才开始读初始变量，等它读完再算准备好，第一句话才带得上变量。只认真的去载入它的，有的脚本只是在判断里提到这个名字。
        if (state.scripts.some(script => script.enabled && /MagVarUpdate[^'"`\s]*\.js\b/i.test(script.content))) await Promise.race([waitGlobalInitialized('Mvu'), sleep(12000)]);
        await eventSource.emit(tavern_events.APP_READY);
        flush();
        started();
        announceButtons.flush();
        chatPage.flush();
        post({ type: 'ready' });
        announceListeners();
    });
    software.postMessage({ rpTavernHello: channelId }, '*');
})();
