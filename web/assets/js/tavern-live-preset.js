// 正在用的那套预设，给脚本看，也让脚本改。在酒馆环境那一页（tavern/root.html）里运行。
// 酒馆里改预设有好几条路：直接改正在用的那份再要求保存、用预设管理器整份存、用酒馆助手整份换。
// 这里让它们都落到同一个对象 live 上，再比出改了什么，只把改动交给软件。比较和落到条目上的规则在 tavern-preset.js。
(() => {
    'use strict';

    const P = window.RPTavernPreset, ORDER_ID = 100001;
    const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value), list = value => Array.isArray(value) ? value : [];
    const builtIn = ['main', 'nsfw', 'jailbreak', 'enhanceDefinitions'];
    const placeholders = ['worldInfoBefore', 'personaDescription', 'charDescription', 'charPersonality', 'scenario', 'worldInfoAfter', 'dialogueExamples', 'chatHistory'];
    // 酒馆助手给参数起的名字 → 预设文件里的名字。
    const settingNames = {
        max_context: 'openai_max_context', max_completion_tokens: 'openai_max_tokens', reply_count: 'n', should_stream: 'stream_openai', temperature: 'temperature', frequency_penalty: 'frequency_penalty', presence_penalty: 'presence_penalty',
        top_p: 'top_p', repetition_penalty: 'repetition_penalty', min_p: 'min_p', top_k: 'top_k', top_a: 'top_a', seed: 'seed', squash_system_messages: 'squash_system_messages', reasoning_effort: 'reasoning_effort', request_thoughts: 'show_thoughts',
        request_images: 'request_images', enable_function_calling: 'function_calling', enable_web_search: 'enable_web_search', wrap_user_messages_in_quotes: 'wrap_in_quotes'
    };
    const settingDefaults = { n: 1, stream_openai: true, seed: -1, squash_system_messages: false, function_calling: false, reasoning_effort: 'auto' };
    // 软件自己管的连接信息，脚本改了也只在这一页里有效。
    const connection = ['chat_completion_source', 'custom_url', 'custom_model', 'openai_model', 'preset_settings_openai', 'stream_openai', 'openai_max_context'];

    const create = ({ getState, call, onSaved, unsupported, uuid, countTokens }) => {
        const live = {};
        let known = null, knownExtensions = '{}', knownSettings = {}, loaded = false, saved = null;
        const currentName = () => getState().presetName, isCurrent = name => !name || name === 'in_use' || name === currentName();

        /* ───────── 正在用的那一份 ───────── */
        // 顺序记在 100001 这一格里，脚本都到这里找。
        const orderRows = () => {
            if (!Array.isArray(live.prompt_order)) live.prompt_order = [];
            let slot = live.prompt_order.find(item => item?.character_id === ORDER_ID);
            if (!slot) { slot = { character_id: ORDER_ID, order: list(live.prompts).length ? P.orderOf({ prompts: live.prompts, prompt_order: live.prompt_order }).map(item => ({ ...item })) : [] }; live.prompt_order.push(slot); }
            if (!Array.isArray(slot.order)) slot.order = [];
            return slot.order;
        };
        const scalars = () => Object.fromEntries(Object.entries(live).filter(([key, value]) => !connection.includes(key) && ['number', 'string', 'boolean'].includes(typeof value)));
        const remember = () => { known = P.outlineRaw(live); knownExtensions = P.extensionText(live); knownSettings = scalars(); };
        const refresh = () => {
            const state = getState();
            Object.assign(live, { chat_completion_source: 'custom', custom_url: live.custom_url ?? '', custom_model: state.model, openai_model: state.model, preset_settings_openai: state.presetName, stream_openai: live.stream_openai ?? true, openai_max_context: live.openai_max_context ?? state.maxContext, openai_max_tokens: live.openai_max_tokens ?? state.maxTokens, ...(loaded ? {} : state.chatSettings) });
        };
        const load = raw => {
            for (const key of Object.keys(live)) delete live[key];
            loaded = isObject(raw); saved = null;
            Object.assign(live, loaded ? raw : {});
            live.prompts = list(live.prompts);
            if (!isObject(live.extensions)) live.extensions = {};
            orderRows(); refresh(); remember();
        };

        /* ───────── 把改动写进来 ───────── */
        // 都在原来的对象上改：脚本常把某一条拿在手里，整份换掉它就改不到了。
        const putPrompts = (prompts, keep = false) => {
            const byId = new Map(live.prompts.map(prompt => [prompt.identifier, prompt]));
            for (const prompt of prompts) { const old = byId.get(prompt.identifier); if (!old) { live.prompts.push(prompt); byId.set(prompt.identifier, prompt); } else if (old !== prompt) Object.assign(old, prompt); }
            if (keep) return;
            const ids = new Set(prompts.map(prompt => prompt.identifier));
            if (ids.size < byId.size) live.prompts.splice(0, live.prompts.length, ...live.prompts.filter(prompt => ids.has(prompt.identifier)));
        };
        const putOrder = rows => {
            const order = orderRows(), old = new Map(order.map(row => [row.identifier, row])), next = rows.map(({ identifier, enabled }) => Object.assign(old.get(identifier) || { identifier }, { enabled: enabled !== false }));
            order.splice(0, order.length, ...next);
        };
        const putExtensions = extensions => {
            if (!isObject(extensions)) return;
            const own = Object.fromEntries(P.OWN_SCRIPTS.filter(name => live.extensions[name]).map(name => [name, live.extensions[name]]));
            live.extensions = { ..._.cloneDeep(_.omit(extensions, P.OWN_SCRIPTS)), ...own };
        };
        // 一次只交一批，后来的等前一批落定，顺序才不会乱。
        let queue = Promise.resolve();
        const commit = ({ light = false } = {}) => {
            const run = async () => {
                if (!loaded) return false;
                const now = P.outlineRaw(live), patch = P.compare(known, now) || {};
                known = now;
                if (!light) {
                    const extensions = P.extensionText(live), settings = scalars(), changed = Object.fromEntries(Object.entries(settings).filter(([key, value]) => knownSettings[key] !== value));
                    if (extensions !== knownExtensions) { patch.extensions = JSON.parse(extensions); knownExtensions = extensions; }
                    if (Object.keys(changed).length) { patch.settings = changed; knownSettings = settings; }
                }
                if (!Object.keys(patch).length) return false;
                saved = null;
                await call('preset.set', JSON.parse(JSON.stringify(patch)));
                return true;
            };
            return queue = queue.then(run, run);
        };
        // 玩家在「预设管理」里改的，照样写进来。
        const receive = patch => {
            if (!loaded) return;
            if (list(patch.prompts).length) putPrompts(patch.prompts.map(prompt => live.prompts.some(item => item.identifier === prompt.identifier) ? prompt : { system_prompt: false, marker: false, ...prompt }), true);
            if (list(patch.deleted).length) live.prompts.splice(0, live.prompts.length, ...live.prompts.filter(prompt => !patch.deleted.includes(prompt.identifier)));
            if (Array.isArray(patch.order)) putOrder(patch.order);
            saved = null; known = P.outlineRaw(live);
            onSaved();
        };
        // 酒馆里“要求保存”会等一会儿再存，存完发出“设置已更新”，脚本等着它刷新界面。
        const save = _.debounce(() => { commit().catch(error => console.warn('[预设]', error?.message || error)).finally(onSaved); }, 250);

        /* ───────── 酒馆助手的写法 ───────── */
        const toHelper = raw => {
            const order = raw === live ? orderRows() : P.orderOf({ ...raw, prompts: list(raw?.prompts) }), byId = new Map(list(raw?.prompts).map(item => [item.identifier, item])), slotted = new Set(order.map(item => item.identifier));
            const convert = (item, enabled) => ({
                id: item.identifier, name: item.name ?? '', enabled, role: item.role || 'system',
                ...(builtIn.includes(item.identifier) ? {} : { position: item.injection_position === 1 ? { type: 'in_chat', depth: item.injection_depth ?? 4, order: item.injection_order ?? 100 } : { type: 'relative' } }),
                ...(placeholders.includes(item.identifier) ? {} : { content: item.content ?? '' }), ...(item.extra ? { extra: _.cloneDeep(item.extra) } : {})
            });
            return {
                settings: Object.fromEntries(Object.entries(settingNames).map(([name, key]) => [name, raw?.[key] ?? settingDefaults[key]])),
                prompts: order.filter(item => byId.has(item.identifier)).map(item => convert(byId.get(item.identifier), item.enabled !== false)),
                prompts_unused: list(raw?.prompts).filter(item => !slotted.has(item.identifier)).map(item => convert(item, false)), extensions: _.cloneDeep(raw?.extensions || {})
            };
        };
        const getPreset = (name = 'in_use') => { if (!isCurrent(name)) unsupported('读取没在使用的预设'); return toHelper(live); };
        const fromHelper = preset => {
            if (!Array.isArray(preset?.prompts)) throw new Error('预设里没有提示词列表');
            const byId = new Map(live.prompts.map(prompt => [prompt.identifier, prompt])), ids = new Set();
            const convert = item => {
                const id = String(item.id || item.identifier || uuid()), old = byId.get(id), fixed = placeholders.includes(id);
                if (ids.has(id)) throw new Error(`预设里有重复的提示词「${item.name || id}」`);
                ids.add(id);
                return {
                    ...(old || { system_prompt: builtIn.includes(id), marker: fixed, forbid_overrides: false, injection_position: 0, injection_depth: 4, injection_order: 100 }), identifier: id, name: item.name ?? old?.name ?? '', role: item.role || old?.role || 'system',
                    ...(fixed || item.content === undefined ? {} : { content: String(item.content) }), ...(item.extra ? { extra: item.extra } : {}),
                    ...(item.position ? item.position.type === 'in_chat' ? { injection_position: 1, injection_depth: item.position.depth ?? 4, injection_order: item.position.order ?? 100 } : { injection_position: 0 } : {})
                };
            };
            const used = preset.prompts.map(item => ({ prompt: convert(item), enabled: item.enabled !== false })), unused = list(preset.prompts_unused).map(convert);
            putPrompts([...used.map(item => item.prompt), ...unused]);
            putOrder(used.map(item => ({ identifier: item.prompt.identifier, enabled: item.enabled })));
            for (const [name, key] of Object.entries(settingNames)) if (preset.settings?.[name] !== undefined) live[key] = preset.settings[name];
            putExtensions(preset.extensions);
        };
        const replacePreset = async (name, preset) => {
            if (!loaded) throw new Error('现在没有在用酒馆预设');
            if (!isCurrent(name)) unsupported('修改没在使用的预设');
            fromHelper(preset);
            await commit();
        };
        const loadPreset = name => {
            if (!getState().presetNames.includes(name)) return false;
            if (!isCurrent(name)) call('preset.use', name).catch(error => console.warn('[预设]', error?.message || error));
            return true;
        };
        const helper = {
            getPresetNames: () => ['in_use', ...getState().presetNames], getLoadedPresetName: currentName, getPreset, replacePreset, loadPreset, default_preset: toHelper({ prompts: [], extensions: {} }),
            setPreset: async (name, preset) => { await replacePreset(name, { ...getPreset(name), ...preset }); return getPreset(name); },
            updatePresetWith: async (name, updater) => { await replacePreset(name, await updater(getPreset(name))); return getPreset(name); },
            createOrReplacePreset: async (name, preset) => { await replacePreset(name, preset); return false; },
            createPreset: async () => unsupported('由脚本新建预设'), deletePreset: async () => unsupported('由脚本删除预设'), renamePreset: async () => unsupported('由脚本改预设名'),
            isPresetNormalPrompt: prompt => !placeholders.includes(prompt.id) && !builtIn.includes(prompt.id), isPresetSystemPrompt: prompt => builtIn.includes(prompt.id), isPresetPlaceholderPrompt: prompt => placeholders.includes(prompt.id)
        };

        /* ───────── 酒馆自己的预设管理器 ───────── */
        // 存下来的那份和正在用的那份，在酒馆里是两个对象；内容一样，脚本会比它们是不是同一个。
        const savedCopy = () => saved ??= _.cloneDeep(live);
        const names = () => getState().presetNames;
        const byName = name => isCurrent(name) ? savedCopy() : undefined;
        const savePreset = async (name, source) => {
            if (!loaded) throw new Error('现在没有在用酒馆预设');
            if (!isCurrent(name)) unsupported('另存或修改没在使用的预设');
            if (isObject(source) && source !== live) {
                if (Array.isArray(source.prompts)) putPrompts(_.cloneDeep(source.prompts));
                if (Array.isArray(source.prompt_order)) putOrder(list((source.prompt_order.find(item => item?.character_id === ORDER_ID) || source.prompt_order[0])?.order));
                for (const [key, value] of Object.entries(source)) if (!connection.includes(key) && ['number', 'string', 'boolean'].includes(typeof value)) live[key] = value;
                putExtensions(source.extensions);
            }
            await commit();
        };
        const manager = {
            apiId: 'openai', isKeyedApi: () => false, isAdvancedFormatting: () => false, getAllPresets: () => names().slice(), findPreset: name => names().includes(name) ? names().indexOf(name) : undefined,
            getSelectedPreset: () => names().indexOf(currentName()), getSelectedPresetName: currentName, getCompletionPresetByName: byName, getPresetSettings: name => byName(name) ?? {},
            getPresetList: () => ({ presets: names().map(name => name === currentName() ? savedCopy() : { prompts: [], prompt_order: [], extensions: {} }), preset_names: Object.fromEntries(names().map((name, index) => [name, index])), settings: live }),
            selectPreset: async value => { const name = typeof value === 'number' || /^\d+$/.test(String(value)) && !names().includes(value) ? names()[Number(value)] : value; if (name && !isCurrent(name)) loadPreset(name); },
            savePreset, updatePreset: async () => { await commit(); }, savePresetAs: async () => unsupported('另存预设'), renamePreset: async () => unsupported('由脚本改预设名'), deletePreset: async () => unsupported('由脚本删除预设'), updateList() {},
            readPresetExtensionField: ({ name, path } = {}) => { const source = isCurrent(name) ? live : byName(name); return source ? path ? _.get(source.extensions, path, null) : source.extensions : null; },
            writePresetExtensionField: async ({ name, path, value } = {}) => { if (!isCurrent(name)) unsupported('修改没在使用的预设'); if (path) _.set(live.extensions, path, value); else putExtensions(value); await commit(); }
        };
        // 酒馆把拼好的提示词按条目分组放在这里。有的脚本靠它找位置，比如“插在角色设定后面”。
        const collectionOf = (identifier, collection) => ({ identifier, collection, getCollection: () => collection, getItemByIdentifier: id => collection.find(item => item.identifier === id), hasItemWithIdentifier: id => collection.some(item => item.identifier === id),
            getTokens: () => collection.reduce((total, item) => total + item.getTokens(), 0) });
        // 每条的来历记在 _from 里，收好就拿掉，脚本看到的消息和酒馆里一样干净。
        const showPrompts = messages => {
            const groups = new Map();
            for (const message of messages) {
                const { _from: from, role, name, content } = message;
                delete message._from;
                if (!from) continue;
                if (!groups.has(from)) groups.set(from, collectionOf(from, []));
                const { collection } = groups.get(from), getTokens = () => countTokens(typeof content === 'string' ? content : JSON.stringify(content));
                collection.push({ identifier: from === 'chatHistory' ? `chatHistory-${collection.length + 1}` : from, role, ...(name ? { name } : {}), content, getTokens, get tokens() { return getTokens(); } });
            }
            promptManager.messages = collectionOf('root', [...groups.values()]);
            return messages;
        };
        const rowOf = identifier => orderRows().find(row => row.identifier === identifier) || null;
        const promptManager = {
            serviceSettings: live, activeCharacter: { id: ORDER_ID }, messages: collectionOf('root', []), tokenHandler: { counts: {}, getCounts: () => ({}), getTotal: () => 0 },
            render() {}, renderDebounced() {}, saveServiceSettings: async () => { await commit(); onSaved(); },
            getPromptById: identifier => live.prompts.find(prompt => prompt.identifier === identifier) ?? null, getPromptIndexById: identifier => live.prompts.findIndex(prompt => prompt.identifier === identifier),
            getPromptOrderForCharacter: orderRows, getPromptOrderEntry: (_character, identifier) => rowOf(identifier), isPromptDisabledForActiveCharacter: identifier => { const row = rowOf(identifier); return row ? row.enabled === false : false; },
            getPromptsForCharacter: () => orderRows().map(row => live.prompts.find(prompt => prompt.identifier === row.identifier)).filter(Boolean),
            getPromptCollection: () => { const collection = orderRows().filter(row => row.enabled !== false).map(row => live.prompts.find(prompt => prompt.identifier === row.identifier)).filter(Boolean).map(prompt => ({ ...prompt })); return { collection, get: id => collection.find(prompt => prompt.identifier === id), has: id => collection.some(prompt => prompt.identifier === id), index: id => collection.findIndex(prompt => prompt.identifier === id) }; }
        };

        return {
            live, load, refresh, receive, commit, save, helper, manager, promptManager, showPrompts, get loaded() { return loaded; },
            regexes: () => list(live.extensions.regex_scripts), setRegexes: async items => { live.extensions.regex_scripts = items; await commit(); }
        };
    };

    window.RPTavernLivePreset = Object.freeze({ create });
})();
