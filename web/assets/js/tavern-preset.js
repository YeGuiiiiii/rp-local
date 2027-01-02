// 酒馆（SillyTavern）对话补全预设：导入、按酒馆的顺序拼提示词、采样参数、自带正则、原样导出。
//   条目展开成软件的预设条目（带 tavern 说明），照常开关、改写、排序；整套参数另存一份，见 app.js 的 tavernPresets。
//   行为对照 SillyTavern 1.19.1，规则说明见仓库根目录「酒馆兼容.md」。
(function () {
    'use strict';
    const core = window.RPTavern;
    const list = value => Array.isArray(value) ? value : [];
    const clone = value => JSON.parse(JSON.stringify(value));
    const number = value => { const result = value === null || value === '' || value === undefined ? NaN : Number(value); return Number.isFinite(result) ? result : null; };
    const roles = ['system', 'user', 'assistant'];
    // 八个位置标记：条目本身没有文字，发送时换成对应的内容。
    const markers = {
        worldInfoBefore: '世界书（角色前）', worldInfoAfter: '世界书（角色后）', charDescription: '角色人设', charPersonality: '角色性格',
        scenario: '场景', personaDescription: '玩家人设', dialogueExamples: '示例对话', chatHistory: '聊天记录'
    };
    const builtIn = new Set(['main', 'nsfw', 'jailbreak', 'enhanceDefinitions']);
    // 软件按这两个名字跟着玩家的叙事视角开关，酒馆预设里的同名条目导入时要避开。
    const reserved = new Set(['第二人称', '第三人称']);

    const isPreset = raw => !!raw && typeof raw === 'object' && !Array.isArray(raw) && Array.isArray(raw.prompts) && raw.type !== 'rp-hub-preset-groups'
        && raw.prompts.every(prompt => prompt && typeof prompt === 'object');
    // 当前顺序记在 100001，旧版是 100000；都没有就按条目原来的先后。
    const orderOf = raw => {
        const all = list(raw.prompt_order), slot = ['100001', '100000'].map(id => all.find(item => String(item?.character_id) === id)).find(Boolean) || all.find(item => list(item?.order).length);
        return list(slot?.order).length ? slot.order : raw.prompts.map(prompt => ({ identifier: prompt.identifier, enabled: prompt.enabled !== false }));
    };
    const freeName = (base, names) => {
        let name = reserved.has(base) ? base + '（预设）' : base;
        for (let i = 2; names.has(name); i++) name = `${base} (${i})`;
        names.add(name);
        return name;
    };
    const rulesOf = prompt => ({
        ...(prompt.forbid_overrides ? { locked: true } : {}), ...(prompt.system_prompt === false ? {} : { system: true }),
        ...(list(prompt.injection_trigger).length ? { triggers: prompt.injection_trigger.map(String) } : {}),
        ...(number(prompt.injection_position) === 1 ? { inChat: true, depth: Math.max(0, number(prompt.injection_depth) ?? 4), order: number(prompt.injection_order) ?? 100 } : {})
    });
    const toEntry = (prompt, enabled, group, names) => {
        const id = prompt.identifier, marker = id in markers, title = String(prompt.name || markers[id] || id), name = freeName(marker ? markers[id] : title.trim() || id, names);
        return {
            name, content: marker ? '' : String(prompt.content ?? ''), role: roles.includes(prompt.role) ? prompt.role : 'system', enabled: enabled !== false, group,
            tavern: { id, title, shown: name, ...(marker ? { marker: true } : {}), ...rulesOf(prompt) }
        };
    };
    // 文字只存在条目里，底稿里不重复留；没排进顺序的条目原样保存，导出时放回去。
    const withoutText = prompt => { if (prompt.identifier in markers) return prompt; const { content, ...rest } = prompt; return rest; };
    const convert = (source, group) => {
        const raw = clone(source), byId = new Map(raw.prompts.filter(prompt => prompt.identifier).map(prompt => [prompt.identifier, prompt])), used = new Set(), names = new Set(), entries = [];
        for (const { identifier, enabled } of orderOf(raw)) {
            const prompt = byId.get(identifier);
            if (!prompt || used.has(identifier)) continue;
            used.add(identifier);
            entries.push(toEntry(prompt, enabled, group, names));
        }
        raw.prompts = raw.prompts.map(prompt => used.has(prompt.identifier) ? withoutText(prompt) : prompt);
        return { entries, record: { raw, useParams: true, useRegex: true } };
    };
    const usedInChat = entry => entry.enabled !== false && (!entry.tavern?.triggers || entry.tavern.triggers.includes('normal'));
    const describe = (raw, entries = convert(raw, '').entries, useRegex = true) => {
        const extensions = raw?.extensions || {};
        return {
            entries: entries.length, regex: list(extensions.regex_scripts).length, pages: hasScriptedPages({ raw, useRegex }),
            shortReply: number(raw.openai_max_tokens) !== null && number(raw.openai_max_tokens) < MIN_REPLY,
            history: entries.some(entry => entry.tavern?.id === 'chatHistory' && entry.tavern.marker && usedInChat(entry)),
            scripts: core.helperScripts(extensions).length, templates: entries.some(entry => /<%[\s\S]*?%>/.test(entry.content))
        };
    };
    // 在软件里新建的条目没有编号，用名字当编号：同一套预设里名字不重复，每次算出来也都一样。
    const entryId = entry => entry.tavern?.id || 'rp-local-' + entry.name;
    const titleOf = entry => entry.tavern?.id && entry.name === entry.tavern.shown ? entry.tavern.title : entry.name;
    // 把界面上改过的文字、开关和顺序写回原来的格式，酒馆里能直接导入。
    const exportPreset = (record, entries) => {
        const raw = clone(record.raw), byId = new Map(raw.prompts.map(prompt => [prompt.identifier, prompt])), order = [];
        entries.forEach(entry => {
            const rules = entry.tavern || {}, id = entryId(entry);
            if (!byId.has(id)) {
                const prompt = { identifier: id, system_prompt: false, marker: false, injection_position: 0, injection_depth: 4, injection_order: 100, forbid_overrides: false };
                byId.set(id, prompt);
                raw.prompts.push(prompt);
            }
            const prompt = byId.get(id);
            prompt.name = titleOf(entry);
            if (!rules.marker) { prompt.role = roles.includes(entry.role) ? entry.role : 'system'; prompt.content = entry.content || ''; }
            order.push({ identifier: id, enabled: entry.enabled !== false });
        });
        const slots = Array.isArray(raw.prompt_order) ? raw.prompt_order : (raw.prompt_order = []);
        const slot = slots.find(item => String(item?.character_id) === '100001') || slots.find(item => String(item?.character_id) === '100000');
        if (slot) slot.order = order;
        else slots.push({ character_id: 100001, order });
        return raw;
    };

    /* ───────── 脚本改预设 ───────── */
    // 脚本那边拿着一份酒馆格式的预设，软件这边存的是条目。两边各记一份“对方已经知道的样子”，只传变了的部分。
    const COMPARED = ['name', 'role', 'content', 'injection_position', 'injection_depth', 'injection_order', 'injection_trigger', 'forbid_overrides', 'system_prompt'];
    // 脚本自己的代码不算预设内容，也不让它改。
    const OWN_SCRIPTS = ['tavern_helper', 'TavernHelper_scripts'];
    const sameValue = (a, b) => a === b || (typeof a === 'object' || typeof b === 'object') && JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const extensionText = raw => JSON.stringify(Object.fromEntries(Object.entries(raw.extensions || {}).filter(([name]) => !OWN_SCRIPTS.includes(name))));
    const outline = (prompts, order) => ({ prompts: new Map(prompts.filter(prompt => prompt?.identifier).map(prompt => [prompt.identifier, Object.fromEntries(COMPARED.filter(key => prompt[key] !== undefined).map(key => [key, prompt[key]]))])), order: order.map(item => [item.identifier, item.enabled !== false]) });
    const outlineRaw = raw => outline(list(raw.prompts), orderOf({ ...raw, prompts: list(raw.prompts) }));
    const rawPrompt = entry => {
        const rules = entry.tavern || {};
        return {
            identifier: entryId(entry), name: titleOf(entry), role: roles.includes(entry.role) ? entry.role : 'system', ...(rules.marker ? {} : { content: entry.content || '' }), system_prompt: !!rules.system,
            injection_position: rules.inChat ? 1 : 0, ...(rules.inChat ? { injection_depth: rules.depth, injection_order: rules.order } : {}), ...(rules.triggers ? { injection_trigger: rules.triggers } : {}), ...(rules.locked ? { forbid_overrides: true } : {})
        };
    };
    const outlineEntries = entries => outline(entries.map(rawPrompt), entries.map(entry => ({ identifier: entryId(entry), enabled: entry.enabled !== false })));
    // kept：条目那边不知道没排进顺序的提示词，缺了不算删掉。
    const compare = (before, now, { kept = false } = {}) => {
        const prompts = [], patch = {};
        for (const [identifier, prompt] of now.prompts) {
            const old = before.prompts.get(identifier), changed = Object.entries(prompt).filter(([key, value]) => !old || !sameValue(old[key], value));
            if (changed.length || !old) prompts.push({ identifier, ...Object.fromEntries(changed) });
        }
        const deleted = kept ? [] : [...before.prompts.keys()].filter(identifier => !now.prompts.has(identifier));
        if (prompts.length) patch.prompts = prompts;
        if (deleted.length) patch.deleted = deleted;
        if (now.order.length !== before.order.length || now.order.some(([identifier, enabled], index) => before.order[index][0] !== identifier || before.order[index][1] !== enabled)) patch.order = now.order.map(([identifier, enabled]) => ({ identifier, enabled }));
        return Object.keys(patch).length ? patch : null;
    };
    // 脚本交回来的改动落到条目上。改现有条目时原地改，界面才跟得上。
    const applyToEntries = (record, entries, patch, group) => {
        const byId = new Map(entries.map(entry => [entryId(entry), entry])), stored = new Map(list(record.raw.prompts).map(prompt => [prompt.identifier, prompt])), names = new Set(entries.map(entry => entry.name));
        let rawChanged = false;
        const keep = (id, prompt) => { stored.set(id, prompt); rawChanged = true; };
        for (const change of list(patch.prompts)) {
            const id = String(change?.identifier || ''), entry = byId.get(id), { enabled, ...fields } = change || {};
            if (!id) continue;
            if (!entry) { keep(id, { system_prompt: false, marker: false, injection_position: 0, injection_depth: 4, injection_order: 100, ...stored.get(id), ...fields, identifier: id }); continue; }
            if (typeof fields.content === 'string' && !entry.tavern?.marker) entry.content = fields.content;
            if (roles.includes(fields.role)) entry.role = fields.role;
            if (typeof fields.name === 'string' && fields.name.trim() && fields.name !== titleOf(entry)) { names.delete(entry.name); entry.name = freeName(fields.name.trim(), names); entry.tavern = { ...entry.tavern, id, title: fields.name, shown: entry.name }; }
            if (['injection_position', 'injection_depth', 'injection_order', 'injection_trigger', 'forbid_overrides', 'system_prompt'].some(key => key in fields)) {
                const { id: _id, title, shown, marker } = entry.tavern || {};
                entry.tavern = { id, title: title ?? entry.name, shown: shown ?? entry.name, ...(marker ? { marker } : {}), ...rulesOf({ ...rawPrompt(entry), ...fields }) };
                keep(id, withoutText({ ...stored.get(id), ...fields, identifier: id }));
            }
        }
        for (const id of list(patch.deleted)) { byId.delete(id); if (stored.delete(id)) rawChanged = true; }
        let next = entries.filter(entry => byId.has(entryId(entry)));
        if (Array.isArray(patch.order)) {
            const rest = new Map(byId);
            next = [];
            for (const { identifier, enabled } of patch.order) {
                let entry = rest.get(identifier);
                if (!entry) { const prompt = stored.get(identifier); if (!prompt || next.some(item => entryId(item) === identifier)) continue; entry = toEntry(prompt, enabled, group, names); keep(identifier, withoutText(prompt)); }
                if ((entry.enabled !== false) !== (enabled !== false)) entry.enabled = enabled !== false;
                next.push(entry); rest.delete(identifier);
            }
            // 从顺序里拿掉的，文字放回底稿，以后还能加回来。
            for (const [id, entry] of rest) keep(id, { ...stored.get(id), ...rawPrompt(entry) });
        }
        const raw = { ...record.raw };
        if (rawChanged) raw.prompts = [...stored.values()];
        if (patch.extensions && typeof patch.extensions === 'object') { raw.extensions = { ...patch.extensions, ...Object.fromEntries(OWN_SCRIPTS.filter(name => record.raw.extensions?.[name]).map(name => [name, record.raw.extensions[name]])) }; rawChanged = true; }
        for (const [key, value] of Object.entries(patch.settings || {})) if (key in raw && !['prompts', 'prompt_order', 'extensions'].includes(key) && ['number', 'string', 'boolean'].includes(typeof value)) { raw[key] = value; rawChanged = true; }
        return { record: rawChanged ? { ...record, raw } : record, entries: next };
    };

    /* ───────── 采样参数与自带正则 ───────── */
    // 太小的回复上限（酒馆自带预设是 300）会把每条回复都截断，不照用。
    const MIN_REPLY = 1000;
    const sampler = record => {
        if (!record || record.useParams === false) return null;
        const raw = record.raw || {}, pick = (key, min, max) => { const value = number(raw[key]); return value === null || value < min || value > max ? undefined : value; };
        const extra = { top_p: pick('top_p', 0, 1), frequency_penalty: pick('frequency_penalty', -2, 2), presence_penalty: pick('presence_penalty', -2, 2),
            max_tokens: pick('openai_max_tokens', MIN_REPLY, 1e7), seed: pick('seed', 0, Number.MAX_SAFE_INTEGER) };
        for (const key of ['frequency_penalty', 'presence_penalty']) if (extra[key] === 0) delete extra[key];
        if (extra.top_p === 1) delete extra.top_p;
        return { temperature: pick('temperature', 0, 2), extra: Object.fromEntries(Object.entries(extra).filter(([, value]) => value !== undefined)) };
    };
    const samplerText = record => {
        const { temperature, extra } = sampler({ ...record, useParams: true });
        const values = [['温度', temperature], ['top_p', extra.top_p], ['频率惩罚', extra.frequency_penalty],
            ['存在惩罚', extra.presence_penalty], ['随机种子', extra.seed], ['回复上限', extra.max_tokens]];
        return values.filter(([, value]) => value !== undefined).map(([label, value]) => `${label} ${value}`).join('，')
            + (extra.max_tokens === undefined ? '' : ' tokens');
    };
    // 预设的正则会换出整页的界面，里面要用酒馆的函数。做个记号：平台自己的卡配着这套预设时，只有这些界面放进酒馆环境，卡片自己的照旧。
    const PAGE_MARK = '<!--rp-tavern-page-->';
    const hasPageCode = html => /<script\b|\bon[a-z]+\s*=/i.test(html);
    const markPages = script => {
        if (!script.replacement.includes('```')) return script;
        let scriptedPage = false;
        const replacement = script.replacement.replace(/(```[^\n`]*\n)([\s\S]*?)(\n?```)/g, (all, open, body, close) => {
            const scripted = hasPageCode(body);
            if (!/<(?:!doctype|html|head|body|script)\b/i.test(body)
                && !(scripted && (/\b(?:html|xml)\b/i.test(open) || /^\s*<(?:div|span|style|table|img)\b/i.test(body)))) return all;
            if (scripted) scriptedPage = true;
            return `${open}${body}\n${PAGE_MARK}${close}`;
        });
        return { ...script, replacement, scriptedPage };
    };
    const converted = new WeakMap();
    const regexScripts = record => {
        if (!record || record.useRegex === false) return [];
        const source = record.raw?.extensions?.regex_scripts;
        if (!Array.isArray(source)) return [];
        if (!converted.has(source)) converted.set(source, source.filter(script => script && typeof script === 'object' && script.findRegex).map(core.convertRegex).map(markPages));
        return converted.get(source);
    };
    // 只会改写发给模型的文字、只用于世界书或已关掉的正则，不需要打开脚本环境。
    const hasScriptedPages = record => regexScripts(record).some(script => script.scriptedPage && script.enabled !== false
        && (script.markdownOnly || !script.promptOnly) && script.placement.some(place => place === 1 || place === 2));

    /* ───────── 按酒馆的顺序拼提示词 ───────── */
    // 示例对话：每段前面一条提示，段内换人说话时另起一条带名字的系统消息；没写名字的段落酒馆不会发出去。
    const examples = (blocks, context, raw) => {
        const user = (context.user || 'User') + ':', char = (context.char || '') + ':', heading = core.expand(raw.new_example_chat_prompt ?? '[Example Chat]', context), output = [];
        for (const block of blocks) {
            if (heading.trim()) output.push({ role: 'system', content: heading, _keep: true });
            let speaker = '', lines = [];
            const flush = () => { if (speaker) output.push({ role: 'system', name: speaker === user ? 'example_user' : 'example_assistant', content: lines.join('\n').replace(speaker, '').trim() }); };
            for (const line of block.split('\n')) {
                const next = line.startsWith(user) ? user : char.length > 1 && line.startsWith(char) ? char : '';
                if (next && speaker && next !== speaker) { flush(); lines = []; }
                if (next) speaker = next;
                lines.push(line);
            }
            flush();
        }
        return output;
    };
    /*
     * history：处理好的聊天（从旧到新，含开场白）；worldInfo：触发的条目（已展开宏）；extras：软件自己要加的系统提示。
     * 返回新的消息列表，以及聊天从第几条开始。每条的 _from 记着它来自哪个条目，脚本要靠它找位置。
     */
    const assemble = ({ record, entries, history = [], worldInfo = [], card = {}, context, extras = [], injections = [] }) => {
        const raw = record.raw || {}, rules = card.tavern || {}, output = [], inChat = [], HISTORY = Symbol('history');
        let from = '';
        const push = (content, more) => { if (content) output.push({ role: 'system', content, _from: from, ...more }); };
        const at = place => worldInfo.filter(entry => core.entryPosition(entry) === place && entry.content);
        const bookText = items => { const value = items.map(entry => entry.content).join('\n'); return value ? core.expand(String(raw.wi_format || '{0}').replace(/\{0\}/g, () => value), context) : ''; };
        const formatted = (value, format) => String(value || '').trim() ? core.expand(format || value, context) : '';
        const blocks = [...at(5).reverse().flatMap(entry => core.exampleBlocks(entry.content)), ...core.exampleBlocks(core.expand(rules.mes_example ?? card.mes_example ?? '', context)), ...at(6).flatMap(entry => core.exampleBlocks(entry.content))];
        let hasHistory = false;
        for (const entry of entries) {
            if (!usedInChat(entry)) continue;
            const item = entry.tavern || {};
            from = entryId(entry);
            if (item.marker) {
                switch (item.id) {
                    case 'chatHistory': if (!hasHistory) { hasHistory = true; output.push(HISTORY); } break;
                    case 'worldInfoBefore': push(bookText(at(0)), { _worldInfoEntries: at(0) }); break;
                    case 'worldInfoAfter': push(bookText(at(1)), { _worldInfoEntries: at(1) }); break;
                    case 'charDescription': push(core.expand(card.personality || '', context)); break;
                    case 'charPersonality': push(formatted(rules.personality, raw.personality_format)); break;
                    case 'scenario': push(formatted(rules.scenario, raw.scenario_format)); break;
                    case 'personaDescription': push(core.expand(context.persona || '', context)); break;
                    case 'dialogueExamples': output.push(...examples(blocks, context, raw).map(message => ({ ...message, _from: from }))); break;
                }
                continue;
            }
            // 排在固定位置的自定义条目，酒馆只发明确写了“不是系统条目”的那些。
            if (!item.inChat && item.system && !builtIn.has(item.id)) continue;
            // 卡片自带的主提示词和历史后指令会替换预设的对应条目，除非条目锁定；{{original}} 是被替换掉的原文。
            const override = item.locked ? '' : item.id === 'main' ? rules.system_prompt : item.id === 'jailbreak' ? rules.post_history_instructions : '';
            const content = override ? core.expand(override, { ...context, original: core.expand(entry.content || '', context) }) : core.expand(entry.content || '', context);
            if (item.inChat) { if (content) inChat.push({ role: roles.includes(entry.role) ? entry.role : 'system', content, depth: item.depth, order: item.order }); continue; }
            push(content, { role: roles.includes(entry.role) ? entry.role : 'system' });
        }
        const position = output.indexOf(HISTORY);
        const own = extras.length ? [{ role: 'system', content: extras.join('\n\n'), _keep: true }] : [];
        if (position >= 0) {
            const style = number(raw.names_behavior) ?? 0;
            const chat = core.inject(history.map(message => {
                const next = { ...message, _chat: true }, name = message.name || (message.role === 'user' ? context.user : context.char) || '';
                delete next.name;
                if (style === 2 && name && !String(next.content).startsWith(name + ': ')) next.content = `${name}: ${next.content}`;
                // 接口只认字母、数字、下划线和短横线。
                if (style === 1 && name.replace(/[^a-zA-Z0-9_-]/g, '')) next.name = name.replace(/[^a-zA-Z0-9_-]/g, '');
                return next;
            }), [...inChat, ...core.depthItems(worldInfo, card, context), ...injections], message => message._chat);
            const opening = core.expand(raw.new_chat_prompt ?? '[Start a new Chat]', context);
            output.splice(position, 1, ...own, ...(opening.trim() ? [{ role: 'system', content: opening, _keep: true, _from: 'chatHistory' }] : []), { _start: true }, ...chat.map(message => ({ ...message, _from: 'chatHistory' })));
        } else output.push(...own);
        let messages = [];
        for (const message of output) {
            const previous = messages[messages.length - 1], joinable = item => item && !item._start && !item._chat && item.role === 'system' && !item.name && !item._keep;
            if (raw.squash_system_messages && joinable(message) && joinable(previous)) {
                previous.content += '\n' + message.content;
                if (message._worldInfoEntries) previous._worldInfoEntries = [...(previous._worldInfoEntries || []), ...message._worldInfoEntries];
            } else messages.push(message._start ? message : { ...message });
        }
        // 只剩空白的条目，合并时留着它的换行，单独成条就不发：没有内容，有的接口还会报错。
        messages = messages.filter(message => message._start || message._chat || String(message.content || '').trim());
        const start = messages.findIndex(message => message._start);
        messages = messages.filter(message => !message._start);
        // 预设自己的消息不和旁边同角色的消息合并。
        return {
            messages: messages.map(({ _keep, _injected, _chat, ...message }) => _chat ? message : { ...message, _preventContextMerge: true }),
            historyStart: start < 0 ? messages.length : start
        };
    };
    // 软件每轮附在最新消息后面的提醒里，只有这几行是软件功能本身要用的，酒馆预设下只留它们。
    const reminderLines = /^(?:当前已开启自动生图|正文结束后，按系统提供的当前变量JSON|在有展示价值时按要求积极生成)/;
    const trimReminder = value => {
        const kept = String(value || '').split('\n').filter(line => reminderLines.test(line.trim()));
        return kept.length ? ['<next_response>', ...kept, '</next_response>'].join('\n') : '';
    };

    window.RPTavernPreset = Object.freeze({ isPreset, convert, describe, exportPreset, sampler, samplerText, regexScripts, hasScriptedPages, hasPageCode, assemble, trimReminder, orderOf, outlineRaw, outlineEntries, extensionText, compare, applyToEntries, PAGE_MARK, OWN_SCRIPTS: Object.freeze(OWN_SCRIPTS), markers: Object.freeze(markers) });
})();
