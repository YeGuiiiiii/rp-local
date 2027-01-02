// 酒馆（SillyTavern）卡片兼容：识别、转换、宏、正则、世界书触发，以及还原导出。
//   只照酒馆公开的行为写，没有搬它的代码（酒馆是 AGPL-3.0）。对照版本 1.19.1，规则说明见仓库根目录「酒馆兼容.md」。
//   RP-Hub 自己的卡不走这里：带 tavern 字段的角色、条目和正则才按酒馆的规矩处理。
(function () {
    'use strict';
    const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
    const text = value => value === undefined || value === null ? '' : String(value).replace(/\r\n?/g, '\n');
    const list = value => Array.isArray(value) ? value : [];
    const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const toNumber = value => {
        if (value === undefined || value === null || value === '' || typeof value === 'boolean') return null;
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    };
    // 只留下有内容的字段，几百条世界书不至于平白变大。
    const compact = value => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== null
        && item !== '' && item !== false && !(Array.isArray(item) && !item.length) && !(isObject(item) && !Object.keys(item).length)));

    /* ───────── 识别 ───────── */
    // RP-Hub 导出的卡一定带水印或界面模板，哪怕同时写了 spec，也按原来的方式导入。
    const isCard = raw => {
        if (!isObject(raw)) return false;
        const data = isObject(raw.data) ? raw.data : raw, extensions = isObject(data.extensions) ? data.extensions : {};
        if (extensions.rp_local_tavern === true) return true; // 从这里导出的酒馆卡，后来加过界面模板
        if (extensions.rp_hub_watermark || raw.extensions?.rp_hub_watermark || raw.rphForumHeat
            || [data.uiTemplates, data.ui_templates, raw.uiTemplates, raw.ui_templates, extensions.ui_templates, extensions.rp_hub_ui_templates].some(Array.isArray)) return false;
        // 没有水印但条目、正则用的是 RP-Hub 写法的（别的工具做的卡），也按原来的方式导入。
        const book = data.character_book || raw.character_book;
        const entries = Array.isArray(book) ? book : Array.isArray(book?.entries) ? book.entries : isObject(book?.entries) ? Object.values(book.entries) : [];
        // 酒馆也会写 at_depth。保留酒馆的数字位置时，不能仅凭这个字段把整张卡当成平台卡。
        const nativeEntry = entry => isObject(entry) && (entry.useRegex !== undefined || (entry.scope !== undefined && !entry.extensions)
            || ['system_top', 'global_note', 'user_top', 'assistant_top'].includes(entry.position)
            || (entry.position === 'at_depth' && toNumber(entry.extensions?.position) === null));
        const nativeRegex = script => isObject(script) && script.regex !== undefined && script.findRegex === undefined;
        if (entries.some(nativeEntry) || list(extensions.regex_scripts).some(nativeRegex)
            || list(data.regex_scripts || raw.regex_scripts).some(nativeRegex)) return false;
        if (/^chara_card_v[23]$/.test(String(raw.spec || ''))) return true;
        // 没有 spec 的老卡：字段平铺，场景和示例对话哪怕为空也会写出来。
        return (typeof data.name === 'string' && typeof data.first_mes === 'string' && typeof data.scenario === 'string' && typeof data.mes_example === 'string')
            || (typeof data.char_name === 'string' && typeof data.char_persona === 'string');
    };

    /* ───────── 世界书条目 ───────── */
    // 酒馆的位置：0 角色前、1 角色后、2 作者注释前、3 作者注释后、4 按深度、5 示例前、6 示例后、7 只供 {{outlet}} 引用。
    const positionNames = ['before_char', 'after_char', 'at_depth', 'at_depth', 'at_depth', 'before_char', 'after_char', 'at_depth'];
    const entryFlags = {
        exclude_recursion: 'excludeRecursion', prevent_recursion: 'preventRecursion', delay_until_recursion: 'delayUntilRecursion',
        group: 'group', group_override: 'groupOverride', group_weight: 'groupWeight', use_group_scoring: 'useGroupScoring',
        match_whole_words: 'matchWholeWords', case_sensitive: 'caseSensitive', sticky: 'sticky', cooldown: 'cooldown', delay: 'delay',
        outlet_name: 'outletName', triggers: 'triggers', ignore_budget: 'ignoreBudget', vectorized: 'vectorized', automation_id: 'automationId',
        match_persona_description: 'matchPersonaDescription', match_character_description: 'matchCharacterDescription',
        match_character_personality: 'matchCharacterPersonality', match_character_depth_prompt: 'matchCharacterDepthPrompt',
        match_scenario: 'matchScenario', match_creator_notes: 'matchCreatorNotes'
    };
    // 两种写法都认：卡里的 character_book，和单独导出的世界书文件。
    const isBookEntry = entry => isObject(entry) && (Array.isArray(entry.keysecondary) || entry.selectiveLogic !== undefined
        || Array.isArray(entry.secondary_keys) || (isObject(entry.extensions) && entry.extensions.position !== undefined));
    const convertEntry = (entry = {}) => {
        const extensions = isObject(entry.extensions) ? entry.extensions : {};
        const read = (snake, camel) => extensions[snake] ?? entry[camel] ?? entry[snake];
        const position = toNumber(extensions.position) ?? toNumber(entry.position)
            ?? (/after/.test(String(entry.position || '')) ? 1 : 0);
        const place = position >= 0 && position < positionNames.length ? position : 0;
        const flags = Object.fromEntries(Object.entries(entryFlags).map(([snake, camel]) => [camel, read(snake, camel)]));
        for (const key of ['matchWholeWords', 'caseSensitive', 'useGroupScoring']) if (typeof flags[key] !== 'boolean') delete flags[key];
        if (toNumber(flags.groupWeight) === 100) delete flags.groupWeight;
        const secondary = list(entry.secondary_keys ?? entry.keysecondary).map(text).filter(key => key.trim());
        const known = new Set([...Object.keys(entryFlags), 'position', 'display_index', 'probability', 'useProbability', 'depth', 'selectiveLogic', 'scan_depth', 'role']);
        const tavern = compact({
            ...flags,
            secondary: entry.selective === false ? [] : secondary,
            logic: toNumber(extensions.selectiveLogic ?? entry.selectiveLogic) || null,
            role: toNumber(extensions.role ?? entry.role) || null,
            position: place || null,
            uid: toNumber(entry.id ?? entry.uid),
            extra: Object.fromEntries(Object.entries(extensions).filter(([key]) => !known.has(key)))
        });
        // 三个可以明确写成“否”的开关：否和没写不是一回事，没写时跟全局设置走。
        for (const key of ['matchWholeWords', 'caseSensitive', 'useGroupScoring']) if (flags[key] === false) tavern[key] = false;
        // 关着“第二关键词”但写了词的，留着词以便还原导出。
        if (entry.selective === false && secondary.length) tavern.unusedSecondary = secondary;
        const probability = toNumber(extensions.probability ?? entry.probability);
        return {
            comment: text(entry.comment || entry.name), content: text(entry.content),
            enabled: entry.enabled !== undefined ? entry.enabled !== false : entry.disable !== true,
            keys: list(entry.keys ?? entry.key).map(text).filter(key => key.trim()),
            useRegex: false, constant: entry.constant === true,
            position: positionNames[place],
            order: toNumber(entry.insertion_order ?? entry.order) ?? 100,
            depth: place === 2 || place === 3 ? 4 : toNumber(extensions.depth ?? entry.depth) ?? 4,
            scanDepth: toNumber(extensions.scan_depth ?? entry.scanDepth),
            probability: probability ?? 100,
            useProbability: (extensions.useProbability ?? entry.useProbability) !== false,
            tavern
        };
    };
    // 在界面上改过插入位置后，以界面上的为准。
    const entryPosition = entry => {
        const place = entry?.tavern?.position ?? 0;
        if (positionNames[place] === entry?.position) return place;
        return { before_char: 0, after_char: 1, at_depth: 4, system_top: 0, global_note: 0 }[entry?.position] ?? 4;
    };
    const entryDefaults = {
        group: '', group_weight: 100, outlet_name: '', automation_id: '', triggers: [], delay_until_recursion: 0,
        match_whole_words: null, case_sensitive: null, use_group_scoring: null, sticky: null, cooldown: null, delay: null
    };
    const roleNames = ['system', 'user', 'assistant'];
    const entryRole = entry => roleNames[entry?.tavern?.role] || 'system';
    const exportEntry = (entry, index) => {
        const rules = entry.tavern || {}, place = entryPosition(entry), secondary = rules.secondary || rules.unusedSecondary || [];
        return {
            id: rules.uid ?? index, keys: list(entry.keys), secondary_keys: secondary, comment: entry.comment || '', content: entry.content || '',
            constant: entry.constant === true, selective: !rules.unusedSecondary, insertion_order: toNumber(entry.order) ?? 100, enabled: entry.enabled !== false,
            position: place === 0 ? 'before_char' : 'after_char', use_regex: true,
            extensions: {
                ...clone(rules.extra || {}),
                position: place, display_index: index, probability: toNumber(entry.probability) ?? 100, useProbability: entry.useProbability !== false,
                depth: toNumber(entry.depth) ?? 4, selectiveLogic: rules.logic || 0, scan_depth: toNumber(entry.scanDepth), role: rules.role || 0,
                ...Object.fromEntries(Object.entries(entryFlags).map(([snake, camel]) => [snake, rules[camel] ?? (snake in entryDefaults ? entryDefaults[snake] : false)]))
            }
        };
    };

    /* ───────── 正则脚本 ───────── */
    const convertRegex = (script = {}) => {
        const known = new Set(['id', 'scriptName', 'findRegex', 'replaceString', 'trimStrings', 'placement', 'disabled', 'markdownOnly', 'promptOnly', 'runOnEdit', 'substituteRegex', 'minDepth', 'maxDepth']);
        const find = text(script.findRegex), parts = splitRegex(find);
        return {
            name: text(script.scriptName || script.name) || '未命名正则', regex: parts.literal ? parts.pattern : find, flags: parts.literal ? parts.flags : '',
            replacement: text(script.replaceString), placement: list(script.placement).map(Number).filter(Number.isFinite),
            markdownOnly: script.markdownOnly === true, promptOnly: script.promptOnly === true, runOnEdit: script.runOnEdit === true,
            minDepth: toNumber(script.minDepth), maxDepth: toNumber(script.maxDepth), enabled: script.disabled !== true,
            tavern: { literal: parts.literal, ...compact({ id: script.id, trim: list(script.trimStrings).map(text).filter(Boolean), substitute: toNumber(script.substituteRegex) || 0,
                extra: Object.fromEntries(Object.entries(script).filter(([key]) => !known.has(key))) }) }
        };
    };
    const exportRegex = (script = {}) => {
        const rules = script.tavern || {}, flags = script.flags || '';
        return {
            ...clone(rules.extra || {}), id: rules.id || (globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2)),
            scriptName: script.name || '', findRegex: rules.literal || flags ? '/' + (script.regex || '') + '/' + flags : script.regex || '',
            replaceString: script.replacement || '', trimStrings: rules.trim || [], placement: list(script.placement), disabled: script.enabled === false,
            markdownOnly: script.markdownOnly === true, promptOnly: script.promptOnly === true, runOnEdit: script.runOnEdit === true,
            substituteRegex: rules.substitute || 0, minDepth: toNumber(script.minDepth), maxDepth: toNumber(script.maxDepth)
        };
    };
    // 酒馆只把 /式子/标志 当成带标志的正则；其他写法整串都是式子，不带 g，只换第一处。
    function splitRegex(source) {
        const match = /^\/([\s\S]+)\/([a-z]*)$/i.exec(String(source || ''));
        return match && /^(?!.*?(.).*?\1)[gmixXsuUAJ]*$/.test(match[2]) ? { literal: true, pattern: match[1], flags: match[2] } : { literal: false, pattern: String(source || ''), flags: '' };
    }
    const compiled = new Map();
    const compile = (pattern, flags) => {
        const key = flags + '/' + pattern;
        if (compiled.has(key)) return compiled.get(key);
        let regex = null;
        try { regex = new RegExp(pattern, flags); }
        catch (error) { console.warn('[酒馆兼容] 正则写法不对：', pattern, error.message); }
        if (compiled.size > 2000) compiled.clear();
        compiled.set(key, regex);
        return regex;
    };
    // 作用位置：1 玩家消息、2 AI 回复、5 世界书。「仅显示」「仅发送」都勾就两边都跑；
    // 都不勾在酒馆里是收到时直接改掉原文，不看深度，也不碰世界书，这里等于显示和发送都跑。
    const placementOf = { user: 1, assistant: 2, world: 5 };
    const runRegex = (script, source, { isDisplay = false, isPrompt = false, role = 'assistant', depth = null, context = null } = {}) => {
        const value = String(source ?? '');
        if (!value || script.enabled === false || !script.regex || !list(script.placement).includes(placementOf[role])) return value;
        const rewritesSource = !script.markdownOnly && !script.promptOnly;
        if (rewritesSource ? role === 'world' : isDisplay ? !script.markdownOnly : isPrompt ? !script.promptOnly : false) return value;
        if (Number.isFinite(depth) && !rewritesSource) {
            const min = toNumber(script.minDepth), max = toNumber(script.maxDepth);
            if (min !== null && min >= -1 && depth < min) return value;
            if (max !== null && max >= 0 && depth > max) return value;
        }
        const rules = script.tavern || {}, fill = item => context ? expand(item, context) : item;
        let pattern = String(script.regex);
        if (rules.substitute === 1) pattern = fill(pattern);
        else if (rules.substitute === 2) pattern = pattern.replace(/\{\{[\s\S]*?\}\}/g, macro => escapeRegex(fill(macro)));
        const regex = compile(pattern, script.flags || '');
        if (!regex) return value;
        regex.lastIndex = 0;
        const trims = list(rules.trim).map(fill).filter(Boolean);
        const clean = item => trims.reduce((result, trim) => result.split(trim).join(''), String(item ?? ''));
        const replacement = String(script.replacement ?? '').replace(/\{\{match\}\}/gi, '$0');
        return value.replace(regex, (...args) => {
            const named = isObject(args[args.length - 1]) ? args[args.length - 1] : null, groups = args.slice(0, named ? -3 : -2);
            const result = replacement.replace(/\$(\d+)|\$<([^>]+)>/g, (_, index, name) => {
                const item = index !== undefined ? groups[Number(index)] : named?.[name];
                return item ? clean(item) : '';
            });
            return fill(result);
        });
    };

    // 没有运行卡片的脚本时，有的界面装不进内容，是一块空白，要让玩家知道原因和在哪里打开。
    // 除了脚本什么都没有的，直接换成一句说明；别的照常显示，载入两秒多后仍是空白才在里面写上，之后画出东西来就撤掉。
    const missingPage = '这里是卡片自带的界面，运行卡片的脚本后才能显示。可以在「编辑角色 › 酒馆」里打开。';
    const blankCheck = `<script>addEventListener('load',()=>setTimeout(()=>{const body=document.body;if(body.innerText.trim()||body.scrollHeight>8)return;`
        + `const note=document.createElement('p');note.textContent=${JSON.stringify(missingPage)};note.style.cssText='margin:0;padding:12px;font-size:14px;line-height:1.6;background:#f6f6f7;color:#3f3f46';document.documentElement.style.background='#f6f6f7';body.append(note);dispatchEvent(new Event('resize'));`
        + `new MutationObserver((list,watcher)=>{if(!list.some(item=>[...item.addedNodes].some(node=>node!==note&&node.nodeType===1&&!/^(?:SCRIPT|STYLE|LINK)$/.test(node.tagName))))return;note.remove();document.documentElement.style.background='';watcher.disconnect();dispatchEvent(new Event('resize'));}).observe(body,{childList:true,subtree:true});`
        + `},2500))<\/script>`;
    const explainMissingPages = source => String(source ?? '').replace(/^( {0,3}```[^\n`]*\n)([\s\S]*?)(\n {0,3}```[^\S\n]*)$/gm, (block, open, page, close) => {
        if (!/^\s*<(?:!doctype|html|head|body|script)\b/i.test(page) || !/<script\b/i.test(page)) return block;
        const stub = page.length < 4000 && /(?:^|[^\w$])(?:\$|jQuery)\s*\(/.test(page)
            && !page.replace(/<!--[\s\S]*?-->|<(script|style|title)\b[\s\S]*?<\/\1\s*>|<!doctype[^>]*>|<\/?(?:html|head|body|meta|link)\b[^>]*>/gi, '').trim();
        return stub ? `\n（${missingPage}）\n` : open + page + '\n' + blankCheck + close;
    });

    // 连着的空行收成一个，代码块里的不动。
    const squeezeBlank = text => text.split(/(```[\s\S]*?```)/).map((part, index) => index % 2 ? part : part.replace(/\n[ \t]*(?:\n[ \t]*){2,}/g, '\n\n')).join('');

    /* ───────── 卡片 ───────── */
    // 酒馆助手的脚本：新版存成对象或成对的列表，老版单独一个字段。同一批常常两处都有，只认新的；文件夹里的逐个算。
    const helperScripts = extensions => {
        const stored = Array.isArray(extensions?.tavern_helper) ? Object.fromEntries(extensions.tavern_helper.filter(item => Array.isArray(item) && item.length)) : extensions?.tavern_helper;
        const scripts = list(stored?.scripts).length ? stored.scripts : list(extensions?.TavernHelper_scripts);
        return scripts.flatMap(item => Array.isArray(item?.scripts) ? item.scripts : Array.isArray(item?.value) ? item.value : [item]);
    };
    const convertCard = raw => {
        const data = isObject(raw.data) ? raw.data : raw, extensions = isObject(data.extensions) ? data.extensions : {};
        const pick = (...keys) => { for (const key of keys) for (const source of [data, raw]) if (typeof source[key] === 'string' && source[key].trim()) return text(source[key]); return ''; };
        const book = isObject(data.character_book) ? data.character_book : isObject(raw.character_book) ? raw.character_book : null;
        const entries = Array.isArray(book?.entries) ? book.entries : isObject(book?.entries) ? Object.values(book.entries) : [];
        const depthPrompt = isObject(extensions.depth_prompt) ? extensions.depth_prompt : {};
        const scripts = helperScripts(extensions).length;
        const creatorNotes = pick('creator_notes', 'creatorcomment', 'creator_comment');
        const greetings = list(data.alternate_greetings).filter(item => typeof item === 'string' && item.trim()).map(text);
        const { regex_scripts: ignoredRegex, depth_prompt: ignoredDepth, rp_local_tavern: exportedHere, rp_hub_ui_templates: uiTemplates, ...otherExtensions } = extensions;
        return {
            name: pick('name', 'char_name') || 'Unknown',
            // 「人设」才会发给模型；「描述」是给玩家看的，对应酒馆的作者备注。
            personality: pick('description', 'char_persona'),
            description: plainNotes(creatorNotes),
            first_mes: pick('first_mes', 'char_greeting'),
            creator_notes: creatorNotes,
            worldInfoEntries: entries.map(convertEntry),
            regexScripts: list(extensions.regex_scripts).filter(isObject).map(convertRegex),
            uiTemplates: exportedHere === true ? list(uiTemplates) : [],
            tavern: {
                spec: /^chara_card_v[23]$/.test(String(raw.spec || '')) ? raw.spec : 'chara_card_v2',
                ...compact({
                    personality: pick('personality'), scenario: pick('scenario', 'world_scenario'), mes_example: pick('mes_example', 'example_dialogue'),
                    system_prompt: pick('system_prompt'), post_history_instructions: pick('post_history_instructions'),
                    greetings, bookName: typeof book?.name === 'string' ? book.name : '',
                    depth_prompt: String(depthPrompt.prompt || '').trim() ? { prompt: text(depthPrompt.prompt), depth: toNumber(depthPrompt.depth) ?? 4, role: roleNames.includes(depthPrompt.role) ? depthPrompt.role : 'system' } : null,
                    tags: list(data.tags).filter(tag => typeof tag === 'string'), creator: pick('creator'), character_version: pick('character_version'),
                    // 本软件用不上的部分（脚本、收藏等）原样留着，导回酒馆时一样不少。
                    extensions: clone(otherExtensions)
                })
            },
            summary: { greetings: greetings.length + 1, entries: entries.length, regex: list(extensions.regex_scripts).length, scripts,
                templates: entries.some(entry => /<%[\s\S]*?%>/.test(String(entry?.content || ''))) }
        };
    };
    // 作者备注可能是一整页网页或很长的说明，「描述」里只留文字。
    function plainNotes(notes) {
        return text(notes).replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(?:p|div|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, '')
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/&nbsp;/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000);
    }
    const exportCard = (char, uiTemplates = []) => {
        const rules = char.tavern || {}, depthPrompt = rules.depth_prompt || { prompt: '', depth: 4, role: 'system' };
        const entries = list(char.worldInfo).filter(entry => entry?.scope !== 'global').map(exportEntry);
        const shared = { name: char.name || '', description: char.personality || '', personality: rules.personality || '', scenario: rules.scenario || '',
            first_mes: char.first_mes || '', mes_example: rules.mes_example || '' };
        const notes = plainNotes(char.creator_notes) === (char.description || '') ? char.creator_notes || '' : char.description || '';
        return {
            ...shared, creatorcomment: notes, avatar: 'none', tags: rules.tags || [], spec: 'chara_card_v3', spec_version: '3.0',
            data: {
                ...shared, creator_notes: notes, system_prompt: rules.system_prompt || '', post_history_instructions: rules.post_history_instructions || '',
                tags: rules.tags || [], creator: rules.creator || '', character_version: rules.character_version || '',
                alternate_greetings: list(rules.greetings), group_only_greetings: [],
                extensions: { ...clone(rules.extensions || {}), depth_prompt: depthPrompt, regex_scripts: list(char.regexScripts).filter(script => script?.scope !== 'global').map(exportRegex),
                    ...(uiTemplates.length ? { rp_local_tavern: true, rp_hub_ui_templates: uiTemplates } : {}) },
                ...(entries.length ? { character_book: { name: rules.bookName || (char.name || '') + ' 世界书', entries } } : {})
            }
        };
    };

    /* ───────── 宏 ───────── */
    // 认新旧两种写法：{{名::参数}}、{{名:参数}}、{{名 参数}}，以及 {{if}}…{{else}}…{{/if}} 和 .变量 / $全局变量 简写。不认识的原样留着。
    const truthy = value => !(value === undefined || value === null || value === false || value === 0 || /^\s*(?:false|0|null|undefined|off|no)?\s*$/i.test(String(value)));
    const pad = value => String(value).padStart(2, '0');
    const hash = value => { let result = 2166136261; for (const char of String(value)) result = Math.imul(result ^ char.codePointAt(0), 16777619); return result >>> 0; };
    const choices = value => String(value).includes('::') ? String(value).split('::') : String(value).split(/(?<!\\),/).map(item => item.replace(/\\,/g, ',').trim());
    const roll = formula => {
        const match = /^\s*(\d*)d(\d+)\s*([+-]\s*\d+)?\s*$/i.exec(String(formula || ''));
        if (!match) { const sides = toNumber(formula); return sides ? String(1 + Math.floor(Math.random() * sides)) : ''; }
        let sum = 0;
        for (let i = 0; i < Math.min(Number(match[1]) || 1, 1000); i++) sum += 1 + Math.floor(Math.random() * Number(match[2]));
        return String(sum + (match[3] ? Number(match[3].replace(/\s/g, '')) : 0));
    };
    const lex = source => {
        const nodes = [];
        for (let at = 0; at < source.length;) {
            const start = source.indexOf('{{', at);
            if (start < 0) { nodes.push({ text: source.slice(at) }); break; }
            if (start > at) nodes.push({ text: source.slice(at, start) });
            let depth = 0, end = start;
            for (; end < source.length - 1; end++) {
                if (source[end] === '{' && source[end + 1] === '{') { depth++; end++; }
                else if (source[end] === '}' && source[end + 1] === '}') { depth--; end++; if (!depth) break; }
            }
            if (depth) { nodes.push({ text: source.slice(start) }); break; }
            nodes.push({ macro: source.slice(start + 2, end - 1), raw: source.slice(start, end + 1) });
            at = end + 1;
        }
        return nodes;
    };
    const joinNodes = nodes => nodes.map(node => node.macro === undefined ? node.text : node.raw).join('');
    const headOf = body => /^(#?\/?[A-Za-z_][\w-]*|\/\/\/?|[.$][\w-]+)/.exec(body.trim())?.[1] || '';
    const closing = (nodes, from, open, close) => {
        for (let depth = 0, i = from + 1; i < nodes.length; i++) {
            if (nodes[i].macro === undefined) continue;
            const body = nodes[i].macro.trim(), head = headOf(body);
            if (open.includes(head) && (head !== '//' || body === '//')) depth++;
            else if (head === close || body === close) { if (!depth) return i; depth--; }
        }
        return -1;
    };
    const splitElse = nodes => {
        for (let depth = 0, i = 0; i < nodes.length; i++) {
            if (nodes[i].macro === undefined) continue;
            const body = nodes[i].macro.trim(), head = headOf(body);
            if (head === 'if' || head === '#if') depth++;
            else if (body === '/if') depth--;
            else if (!depth && body === 'else') return [nodes.slice(0, i), nodes.slice(i + 1)];
        }
        return [nodes, []];
    };
    const variable = (source, context, inCondition = false) => {
        const match = /^([.$])([\w-]+)\s*(\+\+|--|\?\?=|\?\?|\|\|=|\|\||\+=|-=|==|!=|>=|<=|>|<|=)?\s*([\s\S]*)$/.exec(source.trim());
        if (!match) return '';
        const bag = match[1] === '$' ? context.globals : context.locals, [, , key, operator] = match, current = bag[key], next = () => walk(match[4], context);
        const add = (left, right) => toNumber(left) !== null && toNumber(right) !== null ? toNumber(left) + toNumber(right) : String(left ?? '') + right;
        switch (operator) {
            case undefined: return current ?? '';
            case '=': bag[key] = next(); return '';
            case '+=': bag[key] = add(current, next()); return '';
            case '-=': bag[key] = (toNumber(current) ?? 0) - (toNumber(next()) ?? 0); return '';
            case '++': case '--': bag[key] = (toNumber(current) ?? 0) + (operator === '++' ? 1 : -1); return inCondition ? bag[key] : String(bag[key]);
            case '??': return current ?? next();
            case '??=': if (current === undefined || current === null) bag[key] = next(); return '';
            case '||': return truthy(current) ? current : next();
            case '||=': if (!truthy(current)) bag[key] = next(); return '';
            case '==': return String(current ?? '') === next() ? 'true' : '';
            case '!=': return String(current ?? '') !== next() ? 'true' : '';
            default: {
                const left = toNumber(current), right = toNumber(next());
                if (left === null || right === null) return '';
                return (operator === '>' ? left > right : operator === '>=' ? left >= right : operator === '<' ? left < right : left <= right) ? 'true' : '';
            }
        }
    };
    const condition = (source, context) => {
        let value = source.trim(), negate = false;
        if (value.startsWith('!')) { negate = true; value = value.slice(1).trim(); }
        const result = /^[.$][\w-]/.test(value) ? variable(value, context, true) : value.includes('{{') ? walk(value, context) : macro(value, context, null) ?? value;
        return truthy(result) !== negate;
    };
    const TRIM = '\u0002trim\u0002';
    // 去掉首尾空白，再按第一行的缩进整体左移。
    const dedent = source => {
        const first = source.split('\n').find(line => line.trim()) || '', indent = /^[ \t]*/.exec(first)[0];
        return (indent ? source.split('\n').map(line => line.startsWith(indent) ? line.slice(indent.length) : line.replace(/^[ \t]+/, '')).join('\n') : source).trim();
    };
    const exampleBlocks = source => String(source || '').split(/<START>/i).map(block => block.trim()).filter(Boolean);
    const macro = (body, context, raw) => {
        const source = (body.includes('{{') ? walk(body, context) : body).trim();
        if (source.startsWith('//')) return '';
        if (/^[.$][\w-]/.test(source)) return String(variable(source, context));
        const match = /^([A-Za-z_][\w-]*)(?:::([\s\S]*)|:(?!:)([\s\S]*)|\s+([\s\S]*))?$/.exec(source);
        if (!match) return raw;
        const name = match[1].toLowerCase(), args = (match[2] !== undefined ? match[2].split('::') : match[3] !== undefined ? [match[3]] : match[4] !== undefined ? [match[4]] : []).map(item => item.trim());
        const first = String(args[0] ?? ''), key = first.trim(), rest = args.slice(1).join('::'), now = context.now || new Date();
        const bag = name.includes('global') ? context.globals : context.locals;
        // 变量宏的参数个数对不上时，酒馆不认，原样留着。
        const arity = /^(set|add|get|has|delete|inc|dec)(?:global)?var(key)?$/.exec(name);
        if (arity && args.length !== (['set', 'add'].includes(arity[1]) ? 2 : 1) + (arity[2] ? 1 : 0)) return raw;
        const field = id => {
            // 卡片字段里还会写宏；自己引用自己时停下。
            if (context.open?.has(id)) return '';
            (context.open ||= new Set()).add(id);
            try { return walk(context.fields?.[id] || '', context); } finally { context.open.delete(id); }
        };
        const add = (id, value) => { const current = bag[id] ?? 0; return bag[id] = toNumber(current) !== null && toNumber(value) !== null ? toNumber(current) + toNumber(value) : String(bag[id] ?? '') + value; };
        switch (name) {
            case 'user': return context.keepUser ? '{{user}}' : context.user || 'User';
            case 'char': case 'group': case 'charifnotgroup': case 'groupnotmuted': return context.char || '';
            case 'notchar': return context.keepUser ? '{{user}}' : context.user || 'User';
            case 'persona': return context.persona || '';
            case 'description': case 'chardescription': return field('description');
            case 'personality': case 'charpersonality': return field('personality');
            case 'scenario': case 'charscenario': return field('scenario');
            case 'charprompt': return field('system_prompt');
            case 'charinstruction': return field('post_history_instructions');
            case 'chardepthprompt': return field('depth_prompt');
            case 'mesexamplesraw': return field('mes_example');
            case 'mesexamples': return exampleBlocks(field('mes_example')).map(block => '<START>\n' + block + '\n').join('');
            case 'charfirstmessage': return field('first_mes');
            case 'charcreatornotes': case 'creatornotes': return field('creator_notes');
            case 'charversion': case 'char_version': return field('character_version');
            case 'model': return context.model || '';
            case 'original': return context.original ?? raw;
            case 'input': return context.input || '';
            case 'lastmessage': return context.last?.any || '';
            case 'lastusermessage': return context.last?.user || '';
            case 'lastcharmessage': return context.last?.char || '';
            case 'lastmessageid': return String(Math.max(0, (context.count || 1) - 1));
            case 'firstincludedmessageid': case 'lastswipeid': case 'currentswipeid': return '';
            case 'lastgenerationtype': return context.type || '';
            case 'ismobile': return 'true';
            case 'hasextension': return 'false';
            case 'maxprompt': case 'maxprompttokens': return context.maxContext ? String(context.maxContext - (context.maxResponse || 0)) : '';
            case 'maxcontext': case 'maxcontexttokens': return String(context.maxContext ?? '');
            case 'maxresponse': case 'maxresponsetokens': return String(context.maxResponse ?? '');
            case 'outlet': return context.outlets?.[key] || '';
            case 'newline': return '\n'.repeat(Math.max(1, Math.min(100, toNumber(first) || 1)));
            case 'space': return ' '.repeat(Math.max(1, Math.min(100, toNumber(first) || 1)));
            case 'noop': case 'banned': case 'else': case 'comment': return '';
            case 'trim': return TRIM;
            case 'reverse': return [...first].reverse().join('');
            case 'time': {
                const zone = /^UTC([+-]\d+)$/i.exec(key);
                const at = zone ? new Date(now.getTime() + (now.getTimezoneOffset() + Number(zone[1]) * 60) * 60000) : now;
                return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
            }
            case 'date': return now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
            case 'weekday': return now.toLocaleDateString('zh-CN', { weekday: 'long' });
            case 'isotime': return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
            case 'isodate': return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
            case 'datetimeformat': return formatDate(now, first);
            case 'idle_duration': case 'idleduration': return context.idle || '刚刚';
            case 'random': { const items = choices(args.join('::')); return items.length ? items[Math.floor(Math.random() * items.length)] : ''; }
            // 同一段聊天里每次都选同一个。
            case 'pick': { const items = choices(args.join('::')); context.picks = (context.picks || 0) + 1; return items.length ? items[hash([context.seed, context.picks, items.join('|')].join('|')) % items.length] : ''; }
            case 'roll': return roll(first);
            case 'setvar': case 'setglobalvar': bag[key] = rest; return '';
            case 'getvar': case 'getglobalvar': return isObject(bag[key]) || Array.isArray(bag[key]) ? JSON.stringify(bag[key]) : String(bag[key] ?? '');
            case 'hasvar': case 'hasglobalvar': return String(bag[key] !== undefined);
            case 'deletevar': case 'deleteglobalvar': delete bag[key]; return '';
            case 'addvar': case 'addglobalvar': add(key, rest); return '';
            case 'incvar': case 'incglobalvar': return String(add(key, 1));
            case 'decvar': case 'decglobalvar': return String(add(key, -1));
            case 'setvarkey': case 'setglobalvarkey': bag[key] = { ...(isObject(bag[key]) ? bag[key] : {}), [args[1]]: args[2] }; return '';
            case 'getvarkey': case 'getglobalvarkey': return String((isObject(bag[key]) || Array.isArray(bag[key]) ? bag[key][args[1]] : '') ?? '');
            default: return raw;
        }
    };
    function formatDate(date, pattern) {
        const parts = { YYYY: date.getFullYear(), MM: pad(date.getMonth() + 1), M: date.getMonth() + 1, DD: pad(date.getDate()), D: date.getDate(), HH: pad(date.getHours()), H: date.getHours(),
            hh: pad(date.getHours() % 12 || 12), h: date.getHours() % 12 || 12, mm: pad(date.getMinutes()), ss: pad(date.getSeconds()), A: date.getHours() < 12 ? 'AM' : 'PM' };
        return String(pattern || 'YYYY-MM-DD HH:mm').replace(/YYYY|MM|M|DD|D|HH|H|hh|h|mm|ss|A/g, token => parts[token]);
    }
    function walk(source, context) {
        const value = String(source ?? '');
        if (!value.includes('{{')) return value;
        const nodes = lex(value);
        let output = '';
        for (let i = 0; i < nodes.length; i++) {
            const node = nodes[i];
            if (node.macro === undefined) { output += node.text; continue; }
            const body = node.macro.trim(), head = headOf(body);
            if (head === 'if' || head === '#if') {
                const end = closing(nodes, i, ['if', '#if'], '/if');
                if (end >= 0) {
                    const [yes, no] = splitElse(nodes.slice(i + 1, end));
                    // 写成 {{#if}} 才保留内容首尾的空白和缩进。
                    const chosen = joinNodes(condition(body.slice(head.length).replace(/^::?/, ''), context) ? yes : no);
                    output += walk(head === '#if' ? chosen : dedent(chosen), context);
                    i = end;
                    continue;
                }
            }
            if (body === '//') { const end = closing(nodes, i, ['//'], '///'); if (end >= 0) { i = end; continue; } }
            if (body === 'trim') { const end = closing(nodes, i, [], '/trim'); if (end >= 0) { output += walk(dedent(joinNodes(nodes.slice(i + 1, end))), context); i = end; continue; } }
            output += macro(node.macro, context, node.raw) ?? node.raw;
        }
        return output;
    }
    const expand = (source, context) => {
        const value = String(source ?? '');
        if (!/\{\{|\\[{}]|<(?:USER|BOT|CHAR|GROUP|CHARIFNOTGROUP)>/i.test(value)) return value;
        return walk(value.replace(/\{\{time_(UTC[+-]\d+)\}\}/gi, '{{time::$1}}').replace(/<USER>/gi, '{{user}}').replace(/<(?:BOT|CHAR|GROUP|CHARIFNOTGROUP)>/gi, '{{char}}'), context)
            .replace(/\\([{}])/g, '$1').replace(new RegExp('(?:\\r?\\n)*' + TRIM + '(?:\\r?\\n)*', 'g'), '');
    };
    const createContext = ({ char = {}, user = {}, history = [], locals = {}, globals = {}, seed = '', model = '', input = '', type = '', now, keepUser = false } = {}) => {
        const rules = char.tavern || {}, lastOf = role => { for (let i = history.length - 1; i >= 0; i--) if (!role || history[i]?.role === role) return String(history[i]?.content || ''); return ''; };
        return {
            char: char.name || '', user: String(user.name || '').trim(), persona: [user.description, user.preferences].map(text).filter(item => item.trim()).join('\n'),
            fields: { description: text(char.personality), personality: text(rules.personality), scenario: text(rules.scenario), mes_example: text(rules.mes_example ?? char.mes_example),
                system_prompt: text(rules.system_prompt), post_history_instructions: text(rules.post_history_instructions), depth_prompt: text(rules.depth_prompt?.prompt),
                first_mes: text(char.first_mes), creator_notes: text(char.creator_notes), character_version: text(rules.character_version) },
            // 用到时才取：脚本可能在扫描世界书之后改掉最后一句。
            last: { get any() { return lastOf(); }, get user() { return lastOf('user'); }, get char() { return lastOf('assistant'); } }, count: history.length, locals, globals, seed, model, input, type, now, keepUser, picks: 0
        };
    };

    /* ───────── 世界书触发 ───────── */
    const keyRegexes = new Map();
    const keyMatcher = (key, wholeWords, caseSensitive) => {
        const id = (wholeWords ? 'w' : '-') + (caseSensitive ? 'c' : '-') + key;
        let matcher = keyRegexes.get(id);
        if (matcher) return matcher;
        const parts = splitRegex(key);
        if (parts.literal) {
            const regex = compile(parts.pattern, parts.flags.replace(/g/g, ''));
            matcher = { regex: true, test: value => !!regex && regex.test(value) };
        } else {
            const needle = caseSensitive ? key : key.toLowerCase();
            // 先做普通查找，找到了再看两边是不是词的边界。中文两边不算字母数字，天然成立。
            const boundary = wholeWords && !/\s/.test(needle) ? new RegExp(`(?:^|\\W)(${escapeRegex(needle)})(?:$|\\W)`) : null;
            matcher = { regex: false, test: (value, lower) => { const target = caseSensitive ? value : lower; return target.includes(needle) && (!boundary || boundary.test(target)); } };
        }
        if (keyRegexes.size > 8000) keyRegexes.clear();
        keyRegexes.set(id, matcher);
        return matcher;
    };
    const parseDecorators = content => {
        const decorators = [], lines = String(content || '').split('\n');
        while (lines.length && /^@@(?:activate|dont_activate)\b/.test(lines[0])) decorators.push(lines.shift().trim());
        return { decorators, content: decorators.length ? lines.join('\n') : String(content || '') };
    };
    // messages 从旧到新：{ role, name, content }。entries 是触发的条目，顺序就是放进提示词的顺序；
    // timed 是持续与冷却的新账，由调用方记在这一轮的玩家消息上，下一轮原样传回来。
    const activate = (entries, messages, settings = {}, context = createContext()) => {
        const { scanDepth = 2, maxDepth = 0, recursive = true, wholeWords = true, caseSensitive = false, includeNames = true, maxSteps = 0, injected = [], timed: previous = null } = settings;
        const book = entries.filter(entry => entry?.enabled !== false && entry.tavern)
            .map((entry, index) => ({ entry, index, rules: entry.tavern, order: toNumber(entry.order) ?? 100, ...parseDecorators(entry.content) }))
            .sort((a, b) => b.order - a.order || a.index - b.index)
            .map((item, rank) => ({ ...item, rank, reason: null, primary: false }));
        if (!book.length) return { entries: [], timed: null };
        const recent = messages.map(message => ((includeNames && message.name ? message.name + ': ' : '') + (message.content || '')).trim()).reverse();
        const chatTexts = new Map();
        const chatText = depth => {
            if (!chatTexts.has(depth)) { const value = '\u0001' + recent.slice(0, depth).join('\n\u0001'); chatTexts.set(depth, { value, lower: value.toLowerCase() }); }
            return chatTexts.get(depth);
        };
        const depthOf = item => { const raw = Math.max(0, toNumber(item.entry.scanDepth) ?? scanDepth); return Math.min(1000, maxDepth > 0 ? Math.min(raw, maxDepth) : raw); };
        const extraFields = [['matchPersonaDescription', context.persona], ['matchCharacterDescription', context.fields?.description], ['matchCharacterPersonality', context.fields?.personality],
            ['matchCharacterDepthPrompt', context.fields?.depth_prompt], ['matchScenario', context.fields?.scenario], ['matchCreatorNotes', context.fields?.creator_notes]];
        // 脚本临时注入、并要求参与扫描的文字，不论深度都算在内。
        const scripted = injected.filter(Boolean).map(value => ({ value: '\n\u0001' + value, lower: ('\n\u0001' + value).toLowerCase() }));
        const recursed = [];
        const haystacks = item => {
            const depth = depthOf(item);
            if (!depth) return [];
            const extra = extraFields.filter(([flag, value]) => item.rules[flag] && value).map(([, value]) => ({ value: '\n\u0001' + value, lower: ('\n\u0001' + value).toLowerCase() }));
            return [chatText(depth), ...extra, ...scripted, ...recursed];
        };
        const matches = (item, key, pieces) => {
            const value = expand(key, context).trim();
            if (!value) return false;
            const matcher = keyMatcher(value, item.rules.matchWholeWords ?? wholeWords, item.rules.caseSensitive ?? caseSensitive);
            return matcher.regex ? matcher.test(pieces.map(piece => piece.value).join('')) : pieces.some(piece => matcher.test(piece.value, piece.lower));
        };
        const timed = readTimed(book, messages.length, previous);
        const activated = new Map(), failed = new Set();
        const levels = [...new Set(book.map(item => item.rules.delayUntilRecursion === true ? 1 : toNumber(item.rules.delayUntilRecursion) || 0).filter(Boolean))].sort((a, b) => a - b);
        let level = levels.shift() || 0, recursion = false, checked = 0;
        for (let step = 0; step < 100; step++) {
            if (maxSteps && step >= maxSteps) break;
            const found = [];
            for (const item of book) {
                if (failed.has(item) || activated.has(item)) continue;
                const { rules, entry } = item, sticky = timed.sticky.has(item), delayed = rules.delayUntilRecursion === true ? 1 : toNumber(rules.delayUntilRecursion) || 0;
                if (list(rules.triggers).length && !rules.triggers.includes('normal')) continue;
                if (toNumber(rules.delay) && messages.length < Number(rules.delay)) continue;
                if (timed.cooldown.has(item) && !sticky) continue;
                if (delayed && !sticky && (!recursion || delayed > level)) continue;
                if (recursion && rules.excludeRecursion && !sticky) continue;
                if (item.decorators.includes('@@activate')) { item.reason = ['指定触发']; found.push(item); continue; }
                if (item.decorators.includes('@@dont_activate')) continue;
                if (entry.constant) { item.reason = ['常驻 (Constant)']; found.push(item); continue; }
                if (sticky) { item.reason = item.reason || ['持续生效']; found.push(item); continue; }
                const keys = list(entry.keys);
                if (!keys.length) continue;
                const pieces = haystacks(item);
                if (!pieces.length) continue;
                // 前几轮没中的，这一轮只用看新增的文字；写成正则的要看全文。
                if (!item.primary) {
                    const fresh = recursion && !delayed ? recursed.slice(checked) : pieces;
                    const hits = keys.filter(key => matches(item, key, splitRegex(key).literal ? pieces : fresh));
                    if (!hits.length) continue;
                    item.primary = true;
                    item.reason = hits.map(key => expand(key, context).trim());
                }
                const secondary = list(rules.secondary);
                if (secondary.length) {
                    const results = secondary.map(key => matches(item, key, pieces)), logic = rules.logic || 0;
                    // 0 任一出现、1 不能全部出现、2 一个都不能出现、3 必须全部出现
                    if (!(logic === 0 ? results.some(Boolean) : logic === 1 ? !results.every(Boolean) : logic === 2 ? !results.some(Boolean) : results.every(Boolean))) continue;
                }
                found.push(item);
            }
            checked = recursed.length;
            found.sort((a, b) => timed.sticky.has(b) - timed.sticky.has(a) || a.rank - b.rank);
            pickGroups(found, activated, timed, item => {
                const pieces = haystacks(item), count = keys => list(keys).filter(key => matches(item, key, pieces)).length, primary = count(item.entry.keys);
                if (!list(item.entry.keys).length) return 0;
                const secondary = list(item.rules.secondary || item.rules.unusedSecondary), extra = count(secondary);
                return !secondary.length ? primary : (item.rules.logic || 0) === 0 ? primary + extra : item.rules.logic === 3 && extra === secondary.length ? primary + extra : primary;
            });
            const fresh = [];
            for (const item of found) {
                const probability = toNumber(item.entry.probability) ?? 100;
                if (item.entry.useProbability !== false && probability < 100 && !timed.sticky.has(item) && Math.random() * 100 > probability) { failed.add(item); continue; }
                item.content = expand(item.content, context);
                activated.set(item, true);
                if (!item.rules.preventRecursion) fresh.push(item.content);
            }
            const passed = fresh.filter(Boolean).join('\n');
            if (recursive && fresh.length) {
                recursion = true;
                if (passed) recursed.push({ value: '\n\u0001' + passed, lower: ('\n\u0001' + passed).toLowerCase() });
            } else if (levels.length) {
                // 还有“推迟到第几轮递归”的条目没轮到，继续下一级。
                recursion = true;
                level = levels.shift();
                if (passed) recursed.push({ value: '\n\u0001' + passed, lower: ('\n\u0001' + passed).toLowerCase() });
            } else break;
        }
        // 次序小的在前；次序相同时后触发的在前，与酒馆逐条往前插的结果一致。
        return {
            entries: [...activated.keys()].map((item, turn) => ({ item, turn })).sort((a, b) => a.item.order - b.item.order || b.turn - a.turn)
                .map(({ item }) => ({ entry: item.entry, content: item.content, reason: item.reason || [] })),
            timed: timed.settle([...activated.keys()])
        };
    };
    // 互斥分组：同组只留一条。优先看“优先”勾，其次按权重抽；开了评分的先留匹配最多的。
    const pickGroups = (found, activated, timed, score) => {
        const groups = new Map();
        for (const item of found) for (const name of String(item.rules.group || '').split(/,\s*/).filter(Boolean)) groups.set(name, [...(groups.get(name) || []), item]);
        const drop = item => { const at = found.indexOf(item); if (at >= 0) found.splice(at, 1); };
        for (let [name, group] of groups) {
            const stuck = group.some(item => timed.sticky.has(item));
            if (stuck) group.filter(item => !timed.sticky.has(item)).forEach(drop);
            // 同时设了持续和冷却的条目，在分组里仍按冷却处理，与酒馆一致。
            group.filter(item => timed.cooldown.has(item)).forEach(drop);
            if (stuck) continue;
            if (group.some(item => item.rules.useGroupScoring)) {
                const scores = new Map(group.map(item => [item, score(item)])), best = Math.max(...scores.values());
                group = group.filter(item => { if (!item.rules.useGroupScoring || scores.get(item) >= best) return true; drop(item); return false; });
            }
            if ([...activated.keys()].some(item => item.rules.group === name)) { group.forEach(drop); continue; }
            if (group.length < 2) continue;
            const first = group.filter(item => item.rules.groupOverride).sort((a, b) => b.order - a.order)[0];
            let winner = first;
            if (!winner) {
                const weight = item => toNumber(item.rules.groupWeight) ?? 100;
                let left = Math.random() * group.reduce((sum, item) => sum + weight(item), 0);
                winner = group.find(item => (left -= weight(item)) <= 0) || group[group.length - 1];
            }
            group.filter(item => item !== winner).forEach(drop);
        }
    };
    // 持续：触发后接着生效到聊天长到第几条；冷却：到第几条之前不再触发。每笔账是 [开始, 结束, 受保护]。
    const readTimed = (book, length, previous) => {
        const items = book.filter(item => toNumber(item.rules.sticky) || toNumber(item.rules.cooldown));
        const active = { sticky: new Set(), cooldown: new Set() };
        if (!items.length) return { ...active, settle: () => null };
        const idOf = item => (item.rules.uid ?? 'n' + item.index) + '|' + String(item.entry.comment || '').slice(0, 40);
        const books = { sticky: { ...(previous?.sticky || {}) }, cooldown: { ...(previous?.cooldown || {}) } };
        const byId = new Map(items.map(item => [idOf(item), item]));
        for (const type of ['sticky', 'cooldown']) {
            for (const [id, [start, end, kept]] of Object.entries(books[type])) {
                const item = byId.get(id);
                // 聊天没有变长（重新生成、删过楼）就作废重算。
                if (length <= start && !kept || !item || !toNumber(item.rules[type])) { if (item || length >= end) delete books[type][id]; continue; }
                if (length < end) { active[type].add(item); continue; }
                delete books[type][id];
                if (type === 'sticky' && toNumber(item.rules.cooldown)) books.cooldown[id] = [length, length + Number(item.rules.cooldown), 1];
            }
        }
        return {
            ...active,
            settle(activated) {
                for (const item of activated) for (const type of ['sticky', 'cooldown']) {
                    const span = toNumber(item.rules[type]);
                    if (span && !books[type][idOf(item)]) books[type][idOf(item)] = [length, length + span, 0];
                }
                return Object.keys(books.sticky).length || Object.keys(books.cooldown).length ? books : null;
            }
        };
    };

    /* ───────── 按深度插进聊天 ───────── */
    // 深度 N：从最后往前数 N 条聊天，插在它们前面；0 就是最后面。同一深度里次序小的在前，同次序依次是助手、用户、系统。
    // items：{ depth, order, role, content, key }。带 key 的是扩展提示（世界书、深度提示、作者注释），只进次序 100 那组，按 key 排在后面。
    const inject = (messages, items, isChat = () => true, floor = 0) => {
        const output = messages.slice();
        for (const depth of [...new Set(items.map(item => item.depth))].sort((a, b) => a - b)) {
            const here = items.filter(item => item.depth === depth), block = [];
            for (const order of [...new Set([...here.filter(item => !item.key).map(item => item.order), ...(here.some(item => item.key) ? [100] : [])])].sort((a, b) => a - b)) {
                for (const role of ['assistant', 'user', 'system']) {
                    const own = here.filter(item => !item.key && item.order === order && item.role === role);
                    const extra = order === 100 ? here.filter(item => item.key && item.role === role).sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : [];
                    const content = [own.map(item => item.content).join('\n'), extra.map(item => item.content.trim()).join('\n')].filter(Boolean).map(item => item.trim()).join('\n');
                    const entries = extra.flatMap(item => item.entries || []);
                    if (content) block.push({ role, content, _injected: true, ...(entries.length ? { _worldInfoEntries: entries } : {}) });
                }
            }
            let at = output.length;
            for (let left = depth; at > floor && left > 0;) if (isChat(output[--at])) left--;
            output.splice(Math.max(floor, at), 0, ...block);
        }
        return output;
    };
    // 把触发的世界书和卡片的深度提示整理成 inject 要的样子。
    const depthItems = (entries, card, context) => {
        const items = [], groups = new Map(), notes = { top: [], bottom: [] };
        for (const entry of entries) {
            const place = entryPosition(entry);
            if (!entry.content) continue;
            if (place === 2 || place === 3) { notes[place === 2 ? 'top' : 'bottom'].push(entry); continue; }
            if (place !== 4) continue;
            const depth = Math.max(0, toNumber(entry.depth) ?? 4), role = entryRole(entry), key = `customDepthWI-${depth}-${roleNames.indexOf(role)}`;
            if (!groups.has(key)) groups.set(key, { depth, order: 100, role, key, entries: [] });
            groups.get(key).entries.push(entry);
        }
        for (const group of groups.values()) items.push({ ...group, content: group.entries.map(entry => entry.content).join('\n') });
        if (notes.top.length || notes.bottom.length) items.push({ depth: 4, order: 100, role: 'system', key: '2_floating_prompt', entries: [...notes.top, ...notes.bottom],
            content: `${notes.top.map(entry => entry.content).join('\n')}\n\n${notes.bottom.map(entry => entry.content).join('\n')}`.trim() });
        const prompt = card?.tavern?.depth_prompt;
        if (prompt?.prompt) items.push({ depth: Math.max(0, toNumber(prompt.depth) ?? 4), order: 100, role: roleNames.includes(prompt.role) ? prompt.role : 'system', key: 'DEPTH_PROMPT', content: expand(prompt.prompt, context) });
        return items.filter(item => item.content.trim());
    };

    /* ───────── 用软件自带预设时的人设写法 ───────── */
    const characterPrompt = (card, context) => {
        const rules = card.tavern || {};
        return [`Name: ${card.name || ''}`, ['Description', card.personality], ['Personality', rules.personality], ['Scenario', rules.scenario]]
            .map(item => typeof item === 'string' ? item : String(item[1] || '').trim() ? `${item[0]}: ${expand(item[1], context).trim()}` : '').filter(Boolean).join('\n');
    };
    const examplePrompt = (card, context) => exampleBlocks(expand(card.tavern?.mes_example || '', context)).map(block => '[Example Chat]\n' + block).join('\n\n');
    const greetings = card => [card?.first_mes, ...list(card?.tavern?.greetings)].map(text).filter(item => item.trim());

    window.RPTavern = Object.freeze({
        isCard, convertCard, exportCard, isBookEntry, convertEntry, exportEntry, entryPosition, entryRole, convertRegex, exportRegex, runRegex, squeezeBlank, explainMissingPages, helperScripts,
        createContext, expand, activate, inject, depthItems, characterPrompt, examplePrompt, exampleBlocks, greetings, plainNotes, logicNames: Object.freeze(['任一出现', '不能全部出现', '都不能出现', '必须全部出现'])
    });
})();
