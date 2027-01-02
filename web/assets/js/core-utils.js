// RP-Hub core: shared utilities, character-card parsing and application configuration.

// --- Shared utilities ---
(function () {
const defaultAvatar = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI2U1ZTdlYiIvPjwvc3ZnPg==';

const generateUUID = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
        const random = Math.random() * 16 | 0;
        const value = character === 'x' ? random : (random & 0x3 | 0x8);
        return value.toString(16);
    });
};

// 文本缓存只保留可重算结果。按 UTF-16 长度和对象开销估算；超大条目直接使用，不逐出整张表。
const createTextCache = (maxBytes, weight = (key, value) => 96 + 2 * (key.length + (typeof value === 'string' ? value.length : 0)), maxEntries = 2000) => {
    const entries = new Map();
    let bytes = 0;
    const discard = key => {
        bytes -= entries.get(key).bytes;
        entries.delete(key);
    };
    return {
        has: key => entries.has(key),
        get: key => entries.get(key)?.value,
        clear() { entries.clear(); bytes = 0; },
        set(key, value) {
            if (entries.has(key)) discard(key);
            const size = weight(key, value);
            if (!Number.isFinite(size) || size <= 0 || size > maxBytes / 2 || !(maxEntries > 0)) return;
            while (entries.size >= maxEntries || bytes + size > maxBytes) discard(entries.keys().next().value);
            entries.set(key, { value, bytes: size });
            bytes += size;
        }
    };
};
const parseCotCache = createTextCache(4 * 1048576, (text, parsed) => 192 + parsed.ranges.length * 64
    + 2 * (text.length + parsed.cot.length + parsed.rawCot.length + parsed.main.length + parsed.closingTags.length));
const parseCot = (text) => {
    if (!text || !text.includes('<')) {
        return { cot: '', rawCot: '', ranges: [], closingTags: '', main: (text || '').trim(), isFinished: false };
    }
    if (parseCotCache.has(text)) return parseCotCache.get(text);

    // 重复开标签仍属于分析；只有真正的闭合标签才能放行正文。
    const tokens = /<(html|script|style|ui_template_updates)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<!--[\s\S]*?(?:-->|$)|```[\s\S]*?(?:```|$)|`[^`\r\n]*`|<\s*(\/?)\s*(thinking|think|cot)\s*>|<\/?[a-zA-Z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
    const openTags = [];
    const ranges = [];
    let blockStart = 0;
    let cotContent = '';
    let mainContent = '';
    let cursor = 0;
    let hasCot = false;
    const append = (part) => {
        if (openTags.length) cotContent += part;
        else mainContent += part;
    };
    for (const match of text.matchAll(tokens)) {
        append(text.slice(cursor, match.index));
        if (!match[3]) append(match[0]);
        else {
            const tag = match[3].toLowerCase();
            if (!match[2]) {
                hasCot = true;
                if (!openTags.length) blockStart = match.index;
                if (!openTags.includes(tag)) openTags.push(tag);
                if (cotContent) cotContent += '\n';
            } else if (openTags[openTags.length - 1] === tag) {
                openTags.pop();
                if (!openTags.length) ranges.push({ start: blockStart, end: match.index + match[0].length });
            }
        }
        cursor = match.index + match[0].length;
    }
    // 流式拆开的标签暂不展示，下一段到达后会重新解析完整文本。
    append(text.slice(cursor).replace(/<\s*\/?\s*(?:t|th|thi|thin|think|thinki|thinkin|thinking|c|co|cot)?\s*$/i, ''));

    if (openTags.length) ranges.push({ start: blockStart, end: text.length });
    const rawCot = cotContent.trim();
    const cot = rawCot.split(/(```[\s\S]*?(?:```|$)|`[^`\r\n]*`)/)
        .map((part, index) => index % 2 ? part : part.replace(/</g, '&lt;')).join('');
    const closingTags = [...openTags].reverse().map(tag => `</${tag}>`).join('');
    const result = { cot, rawCot, ranges, closingTags, main: mainContent.trim(), isFinished: hasCot && !openTags.length };
    parseCotCache.set(text, result);
    return result;
};

// 后一个 image### 不能作为前一个标签的结尾。
const getImageTagRegex = () => /image###((?:(?!image###|###)[^\r\n])*?)(?:###|(?=\r?\n)|$)/gi;

const compressImage = (source, maxEdge = 300, quality = 0.7) => new Promise((resolve, reject) => {
    const image = new Image();
    let objectUrl = '', canvas;
    const finish = (error, result) => {
        clearTimeout(timer);
        image.onload = image.onerror = null;
        image.src = '';
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (canvas) canvas.width = canvas.height = 0;
        if (error) reject(error);
        else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error('图片处理超时，请缩小图片后重试')), 30000);
    image.onload = () => {
        try {
            if (!image.naturalWidth || !image.naturalHeight) throw new Error('图片尺寸无效');
            const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
            canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext('2d');
            context.fillStyle = '#FFFFFF';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const result = canvas.toDataURL('image/jpeg', quality);
            if (!result.startsWith('data:image/')) throw new Error('图片压缩失败');
            finish(null, result);
        } catch (error) { finish(error); }
    };
    image.onerror = () => finish(new Error('图片无法解码，请使用有效的 JPG、PNG 或 WebP 图片'));
    try {
        image.src = source instanceof Blob ? (objectUrl = URL.createObjectURL(source)) : source;
    } catch (error) { finish(error); }
});

const readUsageNumber = (...values) => {
    for (const value of values) {
        const number = Number(value);
        if (Number.isFinite(number) && number >= 0) return Math.round(number);
    }
    return null;
};

const getApiUsagePayload = (data) => {
    if (data?.usage && typeof data.usage === 'object') return data.usage;
    if (data?.usageMetadata && typeof data.usageMetadata === 'object') return data.usageMetadata;
    return null;
};


const normalizeApiUsage = (usage) => {
    const source = usage && typeof usage === 'object' ? usage : {};
    const promptDetails = source.prompt_tokens_details || source.input_tokens_details || {};
    const completionDetails = source.completion_tokens_details || source.output_tokens_details || {};
    const cacheReadTokens = readUsageNumber(
        promptDetails.cached_tokens,
        promptDetails.cache_read_tokens,
        source.cache_read_input_tokens,
        source.cache_read_tokens,
        source.cachedContentTokenCount,
        source.cached_content_token_count
    );
    const reportedCacheWriteTokens = readUsageNumber(
        promptDetails.cache_creation_tokens,
        promptDetails.cache_write_tokens,
        source.cache_creation_input_tokens,
        source.cache_creation_tokens,
        source.cache_write_input_tokens,
        source.cache_write_tokens
    );
    const cacheWriteTokens = reportedCacheWriteTokens ?? 0;
    const promptTokens = readUsageNumber(
        source.prompt_tokens,
        source.promptTokenCount,
        source.inputTokenCount
    );
    const nativeInputTokens = readUsageNumber(source.input_tokens);
    const inputTokens = promptTokens !== null
        ? promptTokens
        : nativeInputTokens !== null
            ? nativeInputTokens + (cacheReadTokens || 0) + cacheWriteTokens
            : null;
    const outputTokens = readUsageNumber(
        source.completion_tokens,
        source.output_tokens,
        source.candidatesTokenCount,
        source.outputTokenCount
    );
    const reasoningTokens = readUsageNumber(
        completionDetails.reasoning_tokens,
        source.reasoning_tokens,
        source.thoughtsTokenCount
    );
    let totalTokens = readUsageNumber(source.total_tokens, source.totalTokenCount);
    if (totalTokens === null && (inputTokens !== null || outputTokens !== null)) {
        totalTokens = (inputTokens || 0) + (outputTokens || 0);
    }
    const reported = [inputTokens, outputTokens, totalTokens, cacheReadTokens, reasoningTokens, reportedCacheWriteTokens]
        .some(value => value !== null);
    return { inputTokens, outputTokens, totalTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens, reported };
};

const stringifyErrorDetail = (detail) => {
    if (detail === null || detail === undefined) return '';
    if (typeof detail === 'string') return detail;
    try {
        return JSON.stringify(detail, null, 2);
    } catch (_) {
        return String(detail);
    }
};

const getApiErrorStatus = (payload, fallbackStatus) => {
    const candidates = [
        payload?.status,
        payload?.statusCode,
        payload?.code,
        payload?.error?.status,
        payload?.error?.statusCode,
        payload?.error?.code,
        fallbackStatus
    ];
    return candidates.find(value => /^\d+$/.test(String(value))) || '';
};

// 接口报错统一写成三行：发生了什么、可以怎么做、站点原话。
const API_SETTINGS_PATH = '「设置 → API 与模型」';
const httpErrorGuides = {
    400: ['站点不接受这次请求', '常见原因是模型名不对，或站点不支持当前的参数。请核对模型，再把推理强度、工具等关掉试一次。'],
    401: ['密钥无效或没有填写', `请到${API_SETTINGS_PATH}核对这个站点的密钥，注意不要多出空格或少了字符。`],
    402: ['账户余额或额度不足', `请到站点充值，或在${API_SETTINGS_PATH}换一个密钥。`],
    403: ['站点拒绝了访问', '可能是这个密钥没有权限、所在地区不支持，或被站点的防护拦下。请换一个密钥、网络或站点再试。'],
    404: ['没有找到这个接口或模型', '请检查 API 地址是否完整（多数站点以 /v1 结尾），再核对模型名。'],
    405: ['地址能连上，但不是模型接口', '请检查 API 地址，多数站点以 /v1 结尾。'],
    408: ['站点等待超时', '请稍后重试，或换一个模型。'],
    413: ['发送的内容太大', '请减少图片或保留的楼层后再试。'],
    429: ['站点限制了请求频率或额度', '请等一会儿再试。一直出现时，可能是额度用完，或站点同时只允许少量请求。'],
    500: ['站点内部出错', '一般是站点或上游模型的问题。请稍后重试，或换一个模型。'],
    502: ['站点连不上上游模型', '请稍后重试，或换一个模型。'],
    503: ['站点暂时不可用，或模型过载', '请稍后重试，或换一个模型。'],
    504: ['站点网关超时', '上游模型太久没有回应。请稍后重试，或换一个模型。']
};
const apiErrorTextGuides = [
    [/context[_ ]?length|maximum context|context window|too many tokens|prompt is too long|reduce the length|input.{0,24}too long|上下文.{0,8}(?:长|超)|超[过出].{0,10}(?:长度|上限)/i,
        ['内容超过了这个模型能处理的长度', '请减少世界书或保留的楼层，也可以换一个上下文更长的模型。']],
    [/insufficient[_ ]?(?:user[_ ])?(?:quota|balance|funds|credit)|exceeded your current quota|billing|余额不足|额度(?:不足|已用|用尽)|欠费|quota.{0,12}(?:exceed|exhaust)/i, httpErrorGuides[402]],
    [/invalid[_ ]?(?:api[_ ]?)?key|incorrect api key|invalid token|无效的(?:令牌|密钥|api)|令牌(?:无效|已过期|不存在)/i, httpErrorGuides[401]],
    [/model[_ ]?not[_ ]?found|no such model|model .{0,60}(?:does not exist|not found|is not available)|无可用(?:渠道|通道)|no available channel|模型不存在|未找到模型/i,
        ['站点上没有这个模型，或当前密钥不能用它', `请在${API_SETTINGS_PATH}重新获取模型列表，再选一次。`]],
    [/content[_ ]?(?:filter|policy)|responsible ai|prohibited content|内容(?:违规|审查|审核)|敏感/i,
        ['内容被站点的审查拦下了', '请调整这一轮的措辞，或换一个模型。']],
    [/overloaded|over capacity|负载|繁忙|过载/i, httpErrorGuides[503]],
    [/too many requests|rate[_ ]?limit|请求(?:过于|太)频繁/i, httpErrorGuides[429]]
];
const joinGuide = ([title, advice], code, detail) => {
    const original = String(detail || '').trim().replace(/^(?:\{\s*\}|\[\s*\]|null|undefined)$/, '');
    return `${title}${code ? `（HTTP ${code}）` : ''}。\n${advice}${original ? `\n站点原话：${original}` : ''}`;
};
const looksLikeWebPage = text => /^\s*(?:<!doctype html|<html|<head|<body|<title)/i.test(String(text || ''));
const describeWebPage = (text, status) => {
    const page = String(text || ''), code = Number(status) || 0;
    const title = (page.match(/<title[^>]*>([^<]{1,80})/i)?.[1] || '').trim();
    if (/just a moment|attention required|checking your browser|cf-(?:chl|browser|error)|captcha|人机|安全验证/i.test(page)) {
        return joinGuide(['站点的防护页拦下了这次请求', '软件没法替你完成网页验证。请换一个网络，或向站点要一个不带验证的接口地址。'], code, title && '网页标题“' + title + '”');
    }
    if (code >= 500) return joinGuide(httpErrorGuides[code] || ['站点的服务器没有回应', '可能正在维护，请稍后再试。'], code, title && '网页标题“' + title + '”');
    return joinGuide(['站点返回的是网页，不是接口数据', `多半是 API 地址填错了。请到${API_SETTINGS_PATH}检查，多数站点的地址以 /v1 结尾。`],
        code === 200 ? 0 : code, title && '网页标题“' + title + '”');
};
const formatApiErrorMessage = (status, detail) => {
    const text = stringifyErrorDetail(detail).trim();
    if (looksLikeWebPage(text)) return describeWebPage(text, status);
    const code = Number(status) || 0;
    const byText = apiErrorTextGuides.find(([pattern]) => pattern.test(text))?.[1];
    const guide = byText || httpErrorGuides[code] || (code >= 520 && code <= 530
        ? ['站点的服务器没有回应', '可能正在维护，请稍后再试；也可以换一个站点地址。']
        : ['站点没有完成这次请求', '请稍后重试。一直出现时，把下面的站点原话发给站点客服。']);
    return joinGuide(guide, code >= 400 ? code : 0, text);
};
// 200 状态里回了读不懂的内容：网页，或被截断的数据。
const describeInvalidResponse = (text, status) => {
    if (looksLikeWebPage(text)) return describeWebPage(text, status);
    const start = String(text || '').trim().slice(0, 80);
    return joinGuide(['站点返回的内容不是有效的接口数据', '可能在传输中被截断，或 API 地址填错了。请重试一次，一直出现时检查地址。'], 0, start);
};
const nativeErrorGuides = [
    [/TLS/, ['和站点建立加密连接失败', '可能是站点证书有问题、手机日期不对，或网络被代理拦截。请核对手机时间，换一个网络再试。']],
    [/超时/, ['等站点回应超时', '站点太久没有回应。请稍后重试，或换一个网络。']],
    [/HTTPS/, ['安卓原生连接不接受这个地址或密钥', `它只支持 https 开头的模型接口，并且必须填密钥。请到${API_SETTINGS_PATH}检查，或关掉安卓原生连接再试。`]],
    [/其他请求/, ['安卓原生连接正忙', '前面的请求还没有结束，请稍后重试。']]
];
// 浏览器只会说一句“Failed to fetch”。能判断出来的原因直接说，判断不出来的列出该查什么。
const describeNetworkError = ({ url = '', nativeReason = '', receiving = false, canUseNative = false } = {}) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return joinGuide(['手机没有联网', '请打开网络后重试。']);
    let target;
    try { target = new URL(url); } catch (_) { }
    const local = /^(?:localhost|127\.|\[::1\])/.test(target?.hostname || '');
    if (target?.protocol === 'http:' && !local && !nativeReason && typeof location !== 'undefined' && location.protocol === 'https:') {
        return joinGuide(['这个站点用的是 http 地址，软件连不上', '软件里只能连接 https 站点。请把地址改成 https:// 开头，或向站点要 https 地址。']);
    }
    const guide = nativeErrorGuides.find(([pattern]) => pattern.test(nativeReason))?.[1];
    if (guide) return joinGuide(guide);
    if (receiving) return joinGuide(['接收回复的途中网络断开了', '请检查网络后重试。']);
    return joinGuide([`没有连上站点${target?.host ? ' ' + target.host : ''}`, '请检查网络和 API 地址；开着代理时，换一条线路再试。'
        + (canUseNative ? `也可以在${API_SETTINGS_PATH}打开「安卓原生连接」。` : '')]);
};
// 发出去之前就能看出的填写错误。返回空字符串表示没有问题。
const checkApiRequest = ({ url, apiKey }) => {
    let target;
    try { target = new URL(url); } catch (_) { }
    if (!target || !/^https?:$/.test(target.protocol)) {
        return joinGuide(['还没有填写 API 地址，或地址格式不对', `请到${API_SETTINGS_PATH}填写以 https:// 开头的完整地址。`]);
    }
    const key = String(apiKey || '');
    const at = [...key].findIndex(char => !/^[\x20-\x7e]$/.test(char));
    if (at < 0) return '';
    const char = [...key][at];
    return joinGuide([`密钥里有不能使用的字符（第 ${at + 1} 个${/^[\p{L}\p{N}\p{P}\p{S}]$/u.test(char) ? `，“${char}”` : '，看不见的字符'}）`,
        `请求没有发出去。请到${API_SETTINGS_PATH}把密钥清空，重新复制一遍。`]);
};
// 提示条里偶尔会带出浏览器或系统的英文原话，常见的换成中文，其余保留原文便于排查。
const rawErrorPhrases = [
    [/(?:TypeError: )?(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)/gi, '没有连上网络或站点'],
    [/(?:AbortError: )?(?:The user aborted a request\.?|signal is aborted without reason|The operation was aborted\.?)/gi, '操作已取消'],
    [/(?:SyntaxError: )?(?:Unexpected token[^\n]*?is not valid JSON|Unexpected end of JSON input|Unexpected non-whitespace character[^\n]*|Expected [^\n]*? in JSON at position \d+[^\n]*)/gi, '内容不是有效的 JSON，可能不完整'],
    [/(?:QuotaExceededError: ?)?(?:The quota has been exceeded\.?|Encountered full disk[^\n]*|QuotaExceededError)/gi, '存储空间不足'],
    [/(?:write failed: )?ENOSPC(?: \(No space left on device\))?|No space left on device/gi, '手机空间已满'],
    [/[^\n：:]*?(?:EACCES|EPERM)[^\n]*|Permission denied/g, '没有访问这个文件夹的权限'],
    [/[^\n：:]*?ENOENT[^\n]*|No such file or directory/g, '找不到文件'],
    [/[^\n：:]*The database connection is closing\.?/gi, '数据库正在重新连接，请稍后再试'],
    [/Internal error opening backing store[^\n]*/gi, '数据库文件打不开，请关闭软件后重新打开'],
    [/Maximum call stack size exceeded/gi, '内容层级太深，处理不了'],
    [/(?:Array buffer allocation failed|Invalid (?:array|string) length|out of memory)/gi, '内容太大，内存不够']
];
const translateRawError = message => rawErrorPhrases.reduce((text, [pattern, value]) => text.replace(pattern, value), String(message ?? ''));

const extractApiErrorMessage = (payload, fallbackStatus = '') => {
    if (!payload || typeof payload !== 'object') return '';
    const error = payload.error;
    const status = getApiErrorStatus(payload, fallbackStatus);
    if (typeof error === 'string') return formatApiErrorMessage(status, error);
    if (error && typeof error === 'object') {
        return formatApiErrorMessage(
            status,
            error.message || error.detail || payload.message || payload.detail || error
        );
    }
    const detail = payload.message || payload.detail;
    return detail ? formatApiErrorMessage(status, detail) : '';
};

// Toast icons name the action the message reports, so call sites only pass a status.
const toastIcons = {
    success: '<path d="M20 6 9 17l-5-5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    warning: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
    wait: '<path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 5v6m4-6v6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    starOff: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    star: '<path fill="currentColor" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8m0-5v5h-5"/>',
    rename: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    branch: '<path d="M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9"/>',
    model: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    swap: '<path d="m16 3 4 4-4 4M20 7H4m4 14-4-4 4-4m-4 4h16"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>'
};
// First match wins, so the more specific wording comes first.
const toastIconRules = [
    [/正在|稍后|等待/, 'wait'],
    [/复制/, 'copy'],
    [/删除|清空|清理|清除/, 'trash'],
    [/导出/, 'download'],
    [/导入/, 'upload'],
    [/取消收藏/, 'starOff'],
    [/收藏/, 'star'],
    [/图片|生图/, 'image'],
    [/重新生成|重试/, 'refresh'],
    [/改名|重命名/, 'rename'],
    [/分支/, 'branch'],
    [/模型/, 'model'],
    [/中止|停止/, 'stop'],
    [/切换|进入/, 'swap'],
    [/保存/, 'save']
];
const getToastIcon = (message, type = 'info') => {
    // A failure or caution should read as such, whatever the action was.
    if (type === 'error') return toastIcons.error;
    const icon = toastIconRules.find(([pattern]) => pattern.test(String(message)))?.[1];
    if (type === 'warning') return toastIcons[icon === 'wait' ? 'wait' : 'warning'];
    return toastIcons[icon] || toastIcons[type] || toastIcons.info;
};

window.RPHubUtils = {
    createTextCache,
    clearParseCache: () => parseCotCache.clear(),
    compressImage,
    checkApiRequest,
    defaultAvatar,
    describeInvalidResponse,
    describeNetworkError,
    extractApiErrorMessage,
    formatApiErrorMessage,
    generateUUID,
    getApiUsagePayload,
    getImageTagRegex,
    getToastIcon,
    normalizeApiUsage,
    parseCot,
    stringifyErrorDetail,
    translateRawError
};
})();

// --- Character-card utilities ---
(function () {
    const textDecoder = new TextDecoder('utf-8');
    const textEncoder = new TextEncoder();

    const { imageStyleArtists } = window.RPHubBuiltinContent;
    const normalizeCustomArtists = (value) => {
        if (Array.isArray(value)) {
            const picked = value.find(item => item && typeof item === 'object' && item.selected === true);
            if (picked) return String(picked.artists == null ? '' : picked.artists).trim();
            return value.map(item => {
                if (item && typeof item === 'object') return String(item.artists == null ? '' : item.artists).trim();
                return String(item == null ? '' : item).trim();
            }).filter(Boolean).join(', ');
        }
        return String(value == null ? '' : value);
    };
    const normalizeCustomNegatives = (value) => {
        if (!Array.isArray(value)) return '';
        const picked = value.find(item => item && typeof item === 'object' && item.selected === true);
        if (picked) return String(picked.negative == null ? '' : picked.negative).trim();
        return value.map(item => {
            if (item && typeof item === 'object') return String(item.negative == null ? '' : item.negative).trim();
            return '';
        }).filter(Boolean).join(', ');
    };
    const getImageStyleArtists = (style, customArtists = '') => {
        if (style === 'custom') return normalizeCustomArtists(customArtists) || '';
        const normalizedStyle = style === 'default' ? 'vertical' : style === 'hentai' ? 'r18' : style;
        return imageStyleArtists[normalizedStyle] || imageStyleArtists.vertical;
    };

    const normalizeNativeReasoningPart = (value) => {
        if (value === null || value === undefined) return '';
        if (typeof value === 'string') return value;
        if (Array.isArray(value)) return value.map(normalizeNativeReasoningPart).join('');
        if (typeof value === 'object') {
            const keys = ['text', 'content', 'summary', 'reasoning', 'reasoning_content', 'thinking', 'thought', 'value'];
            for (const key of keys) {
                const text = normalizeNativeReasoningPart(value[key]);
                if (text) return text;
            }
            return '';
        }
        return String(value);
    };

    const isNativeReasoningPart = part => part?.thought === true
        || /reason|thinking|thought/i.test(String(part?.type || ''));

    const extractNativeReasoning = (source = {}) => {
        if (!source || typeof source !== 'object') return '';
        const directKeys = ['reasoning_content', 'reasoning', 'thinking', 'thinking_content', 'thought', 'thoughts', 'reasoning_text'];
        for (const key of directKeys) {
            const text = normalizeNativeReasoningPart(source[key]);
            if (text) return text;
        }
        if (Array.isArray(source.reasoning_details)) {
            const text = normalizeNativeReasoningPart(source.reasoning_details);
            if (text) return text;
        }
        if (Array.isArray(source.content)) {
            return source.content.filter(isNativeReasoningPart).map(normalizeNativeReasoningPart).join('');
        }
        return '';
    };

    const normalizeRegexModifiers = (pattern, flags = 'g') => {
        let normalizedPattern = pattern;
        let normalizedFlags = flags;
        for (const modifier of ['s', 'i', 'm']) {
            const marker = `(?${modifier})`;
            if (!normalizedPattern.includes(marker)) continue;
            normalizedPattern = normalizedPattern.split(marker).join('');
            if (!normalizedFlags.includes(modifier)) normalizedFlags += modifier;
        }
        return { pattern: normalizedPattern, flags: normalizedFlags };
    };

    const protectedContentPattern = /(<!DOCTYPE html>[\s\S]*?<\/html>|<html\b[^>]*>[\s\S]*?<\/html>|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!DOCTYPE html>[\s\S]*$|<html\b[^>]*>[\s\S]*$|<script\b[^>]*>[\s\S]*$|<style\b[^>]*>[\s\S]*$|<ui_template_updates\b[^>]*>[\s\S]*?(?:<\/ui_template_updates>|$)|<!--[\s\S]*?(?:-->|$)|```[\s\S]*?```|```[\s\S]*$|`[^`]+`|<\/?[a-zA-Z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>)/gi;
    const exactProtectedContentPattern = new RegExp('^' + protectedContentPattern.source + '$', 'i');
    const splitProtectedText = (text) => {
        const source = String(text || '');
        if (!/[<`]/.test(source)) return source ? [{ text: source, protected: false }] : [];
        const parts = [];
        const appendPlain = value => value.split(protectedContentPattern).forEach(part => {
            if (part) parts.push({ text: part, protected: exactProtectedContentPattern.test(part) });
        });
        let cursor = 0;
        for (const { start, end } of window.RPHubUtils.parseCot(source).ranges) {
            appendPlain(source.slice(cursor, start));
            parts.push({ text: source.slice(start, end), protected: true });
            cursor = end;
        }
        appendPlain(source.slice(cursor));
        return parts;
    };
    const transformUnprotectedText = (text, transform) => splitProtectedText(text)
        .map(part => part.protected ? part.text : transform(part.text))
        .join('');

    const findUnprotectedMatches = (text, pattern, { includeUiTemplateUpdates = false } = {}) => {
        let offset = 0;
        const matches = [];
        splitProtectedText(text).forEach(({ text: part, protected: isProtected }) => {
            // 变量解析器只需看到块的开标签；块内 JSON 仍不参与普通匹配。
            const searchable = !isProtected ? part : includeUiTemplateUpdates
                ? (part.match(/^<ui_template_updates\b[^>]*>/i)?.[0] || '') : '';
            if (searchable) {
                const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
                const matcher = new RegExp(pattern.source, flags.replace('y', ''));
                let match;
                while ((match = matcher.exec(searchable)) !== null) {
                    match.index += offset;
                    matches.push(match);
                    if (!match[0]) matcher.lastIndex += 1;
                }
            }
            offset += part.length;
        });
        return matches;
    };
    const findLastUnprotectedMatch = (text, pattern, options) => {
        const match = findUnprotectedMatches(text, pattern, options).pop();
        return match ? { index: match.index, text: match[0] } : null;
    };

    const encodeUtf8 = (value) => textEncoder.encode(value);

    const decodeUtf8 = (bytes) => textDecoder.decode(bytes);

    const toBytes = (value) => {
        if (value instanceof Uint8Array) return value;
        if (value instanceof ArrayBuffer) return new Uint8Array(value);
        throw new TypeError('Expected ArrayBuffer or Uint8Array');
    };

    const encodeBase64Utf8 = (value) => {
        const bytes = encodeUtf8(value);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    };

    const decodeBase64Utf8 = (value) => {
        try {
            const binary = atob(String(value || '').trim());
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) {
                bytes[i] = binary.charCodeAt(i);
            }
            return decodeUtf8(bytes);
        } catch (_) {
            return String(value || '');
        }
    };

    const readPngChunkType = (view, offset) => String.fromCharCode(
        view.getUint8(offset + 4),
        view.getUint8(offset + 5),
        view.getUint8(offset + 6),
        view.getUint8(offset + 7)
    );

    const readPngChunks = (buffer) => {
        const bytes = toBytes(buffer);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const chunks = Object.create(null), compressed = Object.create(null);
        for (let offset = 8; offset + 12 <= bytes.byteLength;) {
            const length = view.getUint32(offset, false);
            const type = readPngChunkType(view, offset);
            const start = offset + 8, end = start + length;
            if (end + 4 > bytes.length) break;
            offset = end + 4;
            if (type === 'IEND') break;
            if (type !== 'tEXt' && type !== 'zTXt' && type !== 'iTXt') continue;
            const data = bytes.subarray(start, end);
            const split = data.indexOf(0);
            if (split < 1) continue;
            const key = decodeUtf8(data.subarray(0, split));
            let cursor = split + 1, packed = type === 'zTXt';
            if (type === 'zTXt') {
                if (data[cursor++] !== 0) continue;
            } else if (type === 'iTXt') {
                const flag = data[cursor++];
                if (flag > 1 || data[cursor++] !== 0) continue;
                packed = flag === 1;
                const language = data.indexOf(0, cursor);
                const translated = language < 0 ? -1 : data.indexOf(0, language + 1);
                if (translated < 0) continue;
                cursor = translated + 1;
            }
            if (!packed) chunks[key] = decodeUtf8(data.subarray(cursor));
            else if (key === 'chara' || key === 'ccv3') compressed[key] = data.subarray(cursor);
        }
        return { chunks, compressed };
    };

    // 仅解开选中的角色数据。限制解压后的字节数，避免小图片占满手机内存。
    const inflateCardText = async packed => {
        const limit = 64 * 1024 * 1024;
        const decoder = new TextDecoder(), parts = [];
        let size = 0;
        const append = bytes => {
            size += bytes.length;
            if (size > limit) throw new Error('解压后的角色卡数据超过 64 MB');
            parts.push(decoder.decode(bytes, { stream: true }));
        };
        if (typeof DecompressionStream === 'function' && typeof Blob.prototype.stream === 'function') {
            const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
            try {
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    append(value);
                }
            } finally { void reader.cancel().catch(() => {}); }
        } else if (window.RPLarge?.inflateZlib) {
            window.RPLarge.inflateZlib(packed, append);
        } else {
            throw new Error('当前浏览器无法解压角色卡，请更新浏览器或改用 JSON 文件');
        }
        parts.push(decoder.decode());
        return parts.join('');
    };

    const findPngCharacterPayload = (chunks) => {
        if (chunks.chara) return chunks.chara;
        if (chunks.ccv3) return chunks.ccv3;
        return Object.values(chunks).find((value) => {
            const text = String(value || '').trim();
            return text.length > 50 && (text.startsWith('{') || text.startsWith('ey'));
        }) || '';
    };

    const parseCharacterPayload = (payload) => {
        try {
            return JSON.parse(decodeBase64Utf8(payload));
        } catch (_) {
            return JSON.parse(String(payload || ''));
        }
    };

    const parsePngChunks = chunks => {
        const payload = findPngCharacterPayload(chunks);
        if (!payload) throw new Error('没有找到角色卡数据，请选择原始 PNG 文件');
        return { data: parseCharacterPayload(payload) };
    };

    // 保留普通 PNG 的同步读取接口。文件导入走下面的异步入口。
    const parsePngCharacterData = buffer => parsePngChunks(readPngChunks(buffer).chunks);
    const readPngCharacterData = async buffer => {
        const { chunks, compressed } = readPngChunks(buffer);
        // 重新导出的封面可能还带着旧的压缩块，优先读取软件新写入的明文。
        if (chunks.chara || chunks.ccv3) return parsePngChunks(chunks);
        const packed = compressed.ccv3 || compressed.chara;
        if (!packed) return parsePngChunks(chunks);
        try {
            return { data: parseCharacterPayload(await inflateCardText(packed)) };
        } catch (error) {
            throw new Error('无法读取压缩的角色卡数据：' + error.message);
        }
    };

    const mapExportItems = (items, mapper) => (
        Array.isArray(items) ? items.map((item, index) => mapper(item, index)) : []
    );

    const cloneJsonValue = (value, fallback) => {
        if (value === undefined || value === null) return fallback;
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (_) {
            return fallback;
        }
    };

    const toNumber = (value, fallback = null) => {
        if (value === undefined || value === null || value === '') return fallback;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : fallback;
    };

    const toBoolean = (value, fallback = false) => {
        if (value === undefined || value === null || value === '') return fallback;
        if (typeof value === 'string') {
            const normalized = value.trim().toLowerCase();
            if (normalized === 'true') return true;
            if (normalized === 'false') return false;
        }
        return !!value;
    };

    const regexScope = (script, options) => script.scope === 'global'
        || options.fallbackScope === 'global'
        || options.systemNames.includes(script.name || script.scriptName)
        ? 'global'
        : 'character';
    const normalizeRegexScript = (script = {}, options) => {
        // 酒馆的正则没写标志就只换第一处，两个勾也可以同时打，不能套用下面的默认值。
        if (script.tavern) return {
            ...script, name: script.name || '未命名正则', regex: String(script.regex || ''), flags: String(script.flags || ''),
            replacement: String(script.replacement ?? ''), placement: Array.isArray(script.placement) ? script.placement : [2],
            markdownOnly: script.markdownOnly === true, promptOnly: script.promptOnly === true, runOnEdit: script.runOnEdit === true,
            minDepth: toNumber(script.minDepth), maxDepth: toNumber(script.maxDepth), enabled: script.enabled !== false, scope: regexScope(script, options)
        };
        const normalized = { ...script };
        if (normalized.disabled !== undefined) normalized.enabled = !normalized.disabled;
        else if (normalized.enabled === undefined) normalized.enabled = true;
        if (!normalized.name && normalized.scriptName) normalized.name = normalized.scriptName;
        if (!normalized.regex && normalized.findRegex) normalized.regex = normalized.findRegex;
        if (!normalized.replacement && normalized.replaceString) normalized.replacement = normalized.replaceString;
        if (!normalized.flags && normalized.regexFlags) normalized.flags = normalized.regexFlags;
        if (!normalized.flags) normalized.flags = 'g';
        if (!Array.isArray(normalized.placement)) normalized.placement = [1, 2];
        if (normalized.markdownOnly === undefined) normalized.markdownOnly = false;
        if (normalized.promptOnly === undefined) normalized.promptOnly = false;
        if (normalized.markdownOnly && normalized.promptOnly) normalized.promptOnly = false;
        if (normalized.runOnEdit === undefined) normalized.runOnEdit = false;
        if (normalized.minDepth === undefined) normalized.minDepth = null;
        if (normalized.maxDepth === undefined) normalized.maxDepth = null;
        normalized.scope = regexScope(normalized, options);
        delete normalized.disabled;
        return normalized;
    };

    const normalizeImportedRegexScript = (script = {}, options) => {
        if (script.tavern) return normalizeRegexScript(script, options);
        const normalized = { ...script };
        if (!normalized.name) normalized.name = normalized.scriptName || 'Regex Script';
        if (!normalized.regex) normalized.regex = normalized.findRegex || '';
        if (normalized.regex.startsWith('/') && normalized.regex.lastIndexOf('/') > 0) {
            const lastSlash = normalized.regex.lastIndexOf('/');
            const possibleFlags = normalized.regex.slice(lastSlash + 1);
            if (/^[gimsuy]*$/.test(possibleFlags)) {
                normalized.flags = possibleFlags;
                normalized.regex = normalized.regex.slice(1, lastSlash);
            }
        }
        if (!normalized.replacement && normalized.replaceString) normalized.replacement = normalized.replaceString;
        if (!normalized.flags) normalized.flags = normalized.regexFlags || 'g';
        if (!normalized.placement) normalized.placement = script.placement || [1, 2];
        if (normalized.markdownOnly === undefined) normalized.markdownOnly = script.markdownOnly || false;
        if (normalized.promptOnly === undefined) normalized.promptOnly = script.promptOnly || false;
        if (normalized.runOnEdit === undefined) normalized.runOnEdit = script.runOnEdit || false;
        if (normalized.minDepth === undefined) normalized.minDepth = script.minDepth || null;
        if (normalized.maxDepth === undefined) normalized.maxDepth = script.maxDepth || null;
        return normalizeRegexScript(normalized, options);
    };

    const normalizeWorldInfoEntry = (entry = {}, options) => {
        const mergedEntry = { ...entry };
        Object.entries(entry.extensions || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null) mergedEntry[key] = value;
        });
        delete mergedEntry.extensions;
        const normalizeBoolean = (value, fallback) => {
            if (value === undefined || value === null) return fallback;
            if (typeof value === 'string') {
                if (value.toLowerCase() === 'false') return false;
                if (value.toLowerCase() === 'true') return true;
            }
            return !!value;
        };
        const getValue = (keys, fallback) => {
            for (const key of keys) {
                if (mergedEntry[key] !== undefined && mergedEntry[key] !== null) return mergedEntry[key];
            }
            return fallback;
        };

        let keys = mergedEntry.keys || mergedEntry.key || [];
        if (typeof keys === 'string') keys = keys.split(/[,，]/).map(key => key.trim()).filter(Boolean);
        else if (!Array.isArray(keys)) keys = [];

        const validPositions = ['system_top', 'global_note', 'before_char', 'after_char', 'at_depth', 'user_top', 'assistant_top'];
        const positionAliases = {
            before_character: 'before_char',
            after_character: 'after_char',
            character_top: 'before_char',
            character_bottom: 'after_char',
            before_examples: 'before_char',
            after_examples: 'after_char',
            example_top: 'before_char',
            example_bottom: 'after_char',
            an_top: 'global_note',
            author_note: 'global_note',
            an_bottom: 'global_note'
        };
        let position = 'at_depth';
        const rawPosition = mergedEntry.position;
        if (typeof rawPosition === 'string') {
            const normalizedPosition = rawPosition.toLowerCase().replace(/ /g, '_');
            const mappedPosition = positionAliases[normalizedPosition] || normalizedPosition;
            if (validPositions.includes(mappedPosition)) position = mappedPosition;
        } else if (typeof rawPosition === 'number') {
            position = ({ 0: 'before_char', 1: 'after_char', 2: 'global_note', 3: 'global_note', 4: 'at_depth' })[rawPosition]
                || 'at_depth';
        }

        const comment = getValue(['comment'], '');
        return {
            comment,
            content: getValue(['content'], ''),
            enabled: normalizeBoolean(getValue(['enabled'], true), true)
                && !normalizeBoolean(getValue(['disable', 'disabled'], false), false),
            scope: options.systemNames.includes(comment) || getValue(['scope'], 'character') === 'global' ? 'global' : 'character',
            keys,
            useRegex: normalizeBoolean(getValue(['use_regex', 'useRegex'], false), false),
            constant: normalizeBoolean(getValue(['constant'], false), false),
            position,
            order: toNumber(getValue(['insertion_order', 'order'], 0), 0),
            depth: toNumber(getValue(['depth'], 4), 4),
            scanDepth: toNumber(getValue(['scan_depth', 'scanDepth'], null), null),
            probability: toNumber(getValue(['probability'], 100), 100),
            useProbability: normalizeBoolean(getValue(['useProbability', 'use_probability'], true), true),
            ...(mergedEntry.tavern && typeof mergedEntry.tavern === 'object' ? { tavern: mergedEntry.tavern } : {})
        };
    };

    const parseWorldInfoKeysText = (text, preserveRegex = false) => {
        const rawText = String(text || '');
        if (!preserveRegex) return rawText.split(/[,，]/).map(key => key.trim()).filter(Boolean);

        const parts = [];
        let current = '';
        let inRegex = false;
        let inClass = false;
        let escaped = false;
        for (const character of rawText) {
            if (escaped) {
                current += character;
                escaped = false;
            } else if (inRegex) {
                current += character;
                if (character === '\\') escaped = true;
                else if (character === '[') inClass = true;
                else if (character === ']') inClass = false;
                else if (character === '/' && !inClass) inRegex = false;
            } else if (character === ',' || character === '，') {
                parts.push(current);
                current = '';
            } else {
                if (character === '/' && !current.trim()) inRegex = true;
                current += character;
            }
        }
        parts.push(current);
        return parts.map(key => key.trim()).filter(Boolean);
    };

    const parseImportedCharacterCard = (rawData = {}) => {
        const source = rawData && typeof rawData === 'object' ? rawData : {};
        const character = source.data && typeof source.data === 'object' ? source.data : source;
        const characterBook = character.character_book || source.character_book || null;
        const regexScripts = character.extensions?.regex_scripts
            || source.extensions?.regex_scripts
            || character.regex_scripts
            || source.regex_scripts
            || [];
        const uiTemplates = character.uiTemplates
            || character.ui_templates
            || source.uiTemplates
            || source.ui_templates
            || character.extensions?.ui_templates
            || character.extensions?.rp_hub_ui_templates
            || source.extensions?.ui_templates
            || source.extensions?.rp_hub_ui_templates
            || [];

        let worldInfoEntries = [];
        if (Array.isArray(characterBook?.entries)) worldInfoEntries = characterBook.entries;
        else if (characterBook?.entries && typeof characterBook.entries === 'object') {
            worldInfoEntries = Object.values(characterBook.entries);
        } else if (Array.isArray(characterBook)) worldInfoEntries = characterBook;

        return {
            name: character.name || character.char_name || 'Unknown',
            description: character.description || character.char_persona || '',
            personality: character.personality || '',
            first_mes: character.first_mes || '',
            creator_notes: character.creator_notes || character.creatorcomment || character.creator_comment || '',
            regexScripts: Array.isArray(regexScripts) ? regexScripts : [],
            uiTemplates: Array.isArray(uiTemplates) ? uiTemplates : [],
            worldInfoEntries
        };
    };

    const toWorldInfoExportEntry = (entry = {}) => ({
        comment: entry.comment || entry.name || '',
        content: entry.content || '',
        enabled: toBoolean(entry.enabled, true),
        scope: entry.scope || 'character',
        keys: Array.isArray(entry.keys) ? entry.keys : [],
        useRegex: toBoolean(entry.useRegex, false),
        constant: toBoolean(entry.constant, false),
        position: entry.position || 'at_depth',
        order: toNumber(entry.order, 0),
        depth: toNumber(entry.depth, 4),
        scanDepth: toNumber(entry.scanDepth, null),
        probability: toNumber(entry.probability, 100),
        useProbability: toBoolean(entry.useProbability, true),
        ...(entry.tavern ? { tavern: entry.tavern } : {})
    });

    const toRegexExportEntry = (script = {}) => {
        if (script.tavern) return { ...script, disabled: script.enabled === false };
        const placement = Array.isArray(script.placement)
            ? script.placement.map(Number).filter(value => value === 1 || value === 2)
            : [1, 2];
        const markdownOnly = toBoolean(script.markdownOnly, false);
        const promptOnly = markdownOnly ? false : toBoolean(script.promptOnly, false);

        return {
            name: script.name || script.scriptName || '',
            regex: script.regex || script.findRegex || '',
            flags: script.flags || script.regexFlags || 'g',
            replacement: script.replacement !== undefined ? script.replacement : (script.replaceString || ''),
            placement: placement.length ? placement : [2],
            markdownOnly,
            promptOnly,
            runOnEdit: toBoolean(script.runOnEdit, false),
            minDepth: toNumber(script.minDepth, null),
            maxDepth: toNumber(script.maxDepth, null),
            scope: script.scope || 'character',
            disabled: script.disabled !== undefined
                ? toBoolean(script.disabled, false)
                : !toBoolean(script.enabled, true)
        };
    };

    const toUiTemplateExportEntry = (template = {}) => {
        const variableState = cloneJsonValue(template.variableState, {});
        return {
            id: template.id,
            name: template.name || 'UI模板',
            enabled: template.enabled !== false,
            scope: template.scope || 'character',
            order: toNumber(template.order, 100),
            placement: ['top', 'bottom'].includes(template.placement) ? template.placement : 'bottom',
            htmlTemplate: template.htmlTemplate || template.template || '',
            initialVariableState: cloneJsonValue(template.initialVariableState, variableState),
            variableSchema: (typeof template.variableSchema === 'string' || typeof template.variableSchema === 'object')
                ? cloneJsonValue(template.variableSchema, template.variableSchema)
                : '',
            updateMode: template.updateMode || 'merge'
        };
    };

    const buildCharacterCardData = (character = {}, options = {}) => {
        // 酒馆卡导出成酒馆的格式，拿回酒馆也能直接用。
        if (character.tavern) return window.RPTavern.exportCard(character, options.includeUiTemplates === false ? []
            : mapExportItems(character.uiTemplates, options.uiTemplateMapper || toUiTemplateExportEntry));
        const worldInfoMapper = options.worldInfoMapper || toWorldInfoExportEntry;
        const regexScriptMapper = options.regexScriptMapper || toRegexExportEntry;
        const uiTemplateMapper = options.uiTemplateMapper || toUiTemplateExportEntry;
        const includeUiTemplates = options.includeUiTemplates !== false;
        const worldEntries = mapExportItems(
            character.worldInfo,
            worldInfoMapper
        );
        const regexScripts = mapExportItems(
            character.regexScripts,
            regexScriptMapper
        );
        const uiTemplates = includeUiTemplates
            ? mapExportItems(character.uiTemplates, uiTemplateMapper)
            : [];

        const data = {
            name: character.name,
            description: character.description,
            personality: character.personality,
            first_mes: character.first_mes,
            creator_notes: character.creator_notes || 'Exported from RolePlay Hub',
            ...(includeUiTemplates ? { uiTemplates } : {}),
            extensions: {
                rp_hub_watermark: 'rp-hub',
                regex_scripts: regexScripts,
                ...(includeUiTemplates ? { rp_hub_ui_templates: uiTemplates } : {})
            },
            character_book: worldEntries.length > 0 ? { entries: worldEntries } : undefined
        };

        return { data };
    };

    const crc32Table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
        let c = i;
        for (let k = 0; k < 8; k += 1) {
            c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        }
        crc32Table[i] = c;
    }

    const crc32 = (bytes) => {
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i += 1) {
            crc = (crc >>> 8) ^ crc32Table[(crc ^ bytes[i]) & 0xFF];
        }
        return (crc ^ 0xFFFFFFFF) >>> 0;
    };

    const createTextChunk = (key, value) => {
        const type = encodeUtf8('tEXt');
        const keyData = encodeUtf8(key);
        const valueData = encodeUtf8(value);
        const chunkData = new Uint8Array(keyData.length + 1 + valueData.length);
        chunkData.set(keyData, 0);
        chunkData[keyData.length] = 0;
        chunkData.set(valueData, keyData.length + 1);

        const crcInput = new Uint8Array(type.length + chunkData.length);
        crcInput.set(type, 0);
        crcInput.set(chunkData, type.length);

        const fullChunk = new Uint8Array(12 + chunkData.length);
        const view = new DataView(fullChunk.buffer);
        view.setUint32(0, chunkData.length, false);
        fullChunk.set(type, 4);
        fullChunk.set(chunkData, 8);
        view.setUint32(8 + chunkData.length, crc32(crcInput), false);
        return fullChunk;
    };

    const injectPngTextChunk = (pngBuffer, key, value) => {
        const pngBytes = toBytes(pngBuffer);
        const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
        const textChunk = createTextChunk(key, value);
        let insertPos = 33;
        let offset = 8;

        while (offset + 8 <= pngBytes.byteLength) {
            const length = view.getUint32(offset, false);
            const type = readPngChunkType(view, offset);
            const nextOffset = offset + 12 + length;
            if (type === 'IHDR') {
                insertPos = nextOffset;
                break;
            }
            offset = nextOffset;
        }

        const result = new Uint8Array(pngBytes.length + textChunk.length);
        result.set(pngBytes.slice(0, insertPos), 0);
        result.set(textChunk, insertPos);
        result.set(pngBytes.slice(insertPos), insertPos + textChunk.length);
        return result;
    };

    const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

    const imageUrlToPngBytes = (src, options = {}) => new Promise((resolve, reject) => {
        const img = new Image();
        if (options.crossOrigin !== undefined && options.crossOrigin !== null) {
            img.crossOrigin = options.crossOrigin;
        }
        if (options.referrerPolicy) {
            img.referrerPolicy = options.referrerPolicy;
        }
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            canvas.toBlob(async (blob) => {
                if (!blob) {
                    reject(new Error('Could not create PNG blob'));
                    return;
                }
                try {
                    resolve(new Uint8Array(await blob.arrayBuffer()));
                } catch (error) {
                    reject(error);
                }
            }, 'image/png');
        };
        img.onerror = () => reject(new Error('Could not load image'));
        img.src = src;
    });

    // [rphub 2.9.048] 改成「分通道回执」，不再让调用方无条件弹「导出成功」。
    //   原生 saveFile 是 void：真正落没落盘由 Java 侧自己弹 Toast（「已保存到 <真实路径>」
    //   /「保存失败：…」），JS 拿不到返回值 —— 原来每个调用点都在调用后立刻报成功，
    //   保存失败时屏幕上会同时出现一红一绿两条互相打脸的提示。
    //   这里只回报「走的哪条通道、JS 这一侧有没有出错」，要不要再说话交给调用方；
    //   原生成功时调用方应当沉默，让原生那条带真实路径的提示单独存在。
    //   返回值从 blob 换成对象（旧调用点都没用返回值，已逐个确认）。
    const downloadBlob = async (blob, filename, options = {}) => {
        const name = filename || 'export.json';
        if (window.AndroidBridge
            && typeof window.AndroidBridge.isNativeApp === 'function'
            && window.AndroidBridge.isNativeApp()
            && typeof window.AndroidBridge.saveFile === 'function') {
            try {
                const base64 = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
                    reader.onerror = () => reject(reader.error || new Error('读取待保存内容失败'));
                    reader.readAsDataURL(blob);
                });
                let receipt;
                let beforeNativeSaveCompleted = false;
                try {
                    if (typeof options.beforeNativeSave === 'function') options.beforeNativeSave();
                    beforeNativeSaveCompleted = true;
                    receipt = window.AndroidBridge.saveFile(base64, name, blob.type || 'application/octet-stream');
                } finally {
                    if (beforeNativeSaveCompleted && typeof options.afterNativeSave === 'function') options.afterNativeSave();
                }
                // 本版原生仍返回 undefined；哪天改成回传 OK:/ERR: 这里自动生效，不用再动调用方。
                if (typeof receipt === 'string' && receipt) {
                    if (receipt.indexOf('OK') === 0) {
                        return { channel: 'native', ok: true, path: receipt.indexOf('OK:') === 0 ? receipt.slice(3) : '' };
                    }
                    return { channel: 'native', ok: false, error: receipt.indexOf('ERR:') === 0 ? receipt.slice(4) : receipt };
                }
                return { channel: 'native', ok: null, path: '' };
            } catch (error) {
                return { channel: 'native', ok: false, error: (error && error.message) || String(error) };
            }
        }
        // [互通] 非原生环境必须走 blob 下载。这里原来只有上面那个 if：非原生时函数直接结束，
        // 不下载、不返回、不报错 ⇒ 自动备份（网页兜底分支）、立即备份、各类 JSON 导出一律静默无输出，
        // 而调用方照旧弹「已导出」的成功提示。与桌面版 core-utils 的同名补丁保持一致。
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || 'download';
        if (options.targetBlank) a.target = '_blank';
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();

        const cleanup = () => {
            if (a.parentNode) a.parentNode.removeChild(a);
            URL.revokeObjectURL(url);
        };
        const delay = Number(options.revokeDelay || 0);
        // Chromium 的下载是异步取字节，立即 revoke 会让几十 MB 的备份在写入途中丢数据，
        // 所以未显式指定 delay 时下限给到 60s（与桌面版同一处取值）。
        setTimeout(cleanup, delay > 0 ? delay : 60000);
        // 浏览器这条路同样拿不到「写完了没」的回执，只能说明已经交给浏览器下载器。
        return { channel: 'browser', ok: true, path: '' };
    };

    window.RPHubCardUtils = {
        blobToDataUrl,
        buildCharacterCardData,
        downloadBlob,
        encodeBase64Utf8,
        extractNativeReasoning,
        findLastUnprotectedMatch,
        findUnprotectedMatches,
        isNativeReasoningPart,
        normalizeCustomArtists,
        normalizeCustomNegatives,
        getImageStyleArtists,
        imageUrlToPngBytes,
        injectPngTextChunk,
        normalizeImportedRegexScript,
        normalizeRegexScript,
        normalizeRegexModifiers,
        normalizeWorldInfoEntry,
        parseImportedCharacterCard,
        parseWorldInfoKeysText,
        parsePngCharacterData,
        readPngCharacterData,
        toBoolean,
        toNumber,
        toRegexExportEntry,
        toUiTemplateExportEntry,
        toWorldInfoExportEntry,
        transformUnprotectedText
    };
})();

// --- Application configuration ---
(function () {
    const sta1nApiUrl = 'https://cdn.sta1n.cn/v1';
    window.RPHubConfig = Object.freeze({
        systemRegexNames: Object.freeze(['NAI画图正则']),
        systemWorldInfoNames: Object.freeze(['自动生图']),
        imageGenBaseUrl: 'https://nai.sta1n.cn',
        defaultApiProviderId: 'sta1n',
        defaultApiConfig: Object.freeze({
            apiUrl: sta1nApiUrl,
            apiKey: '',
            model: '',
            qualityModel: '',
            balancedModel: '',
            fastModel: ''
        }),
        apiProviderOptions: Object.freeze([
            Object.freeze({
                id: 'sta1n',
                name: 'STA1N API',
                apiUrl: sta1nApiUrl,
                icon: 'https://img.cdn1.vip/i/6a11f4d96fa99_1779561689.webp'
            }),
            Object.freeze({
                id: 'deepseek',
                name: 'DeepSeek',
                apiUrl: 'https://api.deepseek.com/v1',
                icon: 'https://www.deepseek.com/favicon.ico'
            }),
            Object.freeze({
                id: 'openrouter',
                name: 'OpenRouter',
                apiUrl: 'https://openrouter.ai/api/v1',
                icon: 'https://openrouter.ai/favicon.ico'
            }),
            Object.freeze({
                id: 'siliconflow',
                name: 'SiliconFlow',
                apiUrl: 'https://api.siliconflow.cn/v1',
                icon: 'https://siliconflow.cn/favicon.ico'
            })
        ]),
        activeTools: window.RPHubBuiltinContent.activeTools,
        uiOptions: Object.freeze({
            popularModelFamilies: Object.freeze(['claude', 'gemini', 'deepseek', 'llama', 'glm', 'moonshot', 'grok']),
            presetRoles: Object.freeze([
                { value: 'system', label: '系统提示词' },
                { value: 'user', label: 'User消息' },
                { value: 'assistant', label: 'AI消息' }
            ]),
            presetRoleDisplayLabels: Object.freeze({ system: '系统', user: 'User', assistant: 'AI' }),
            fontSizes: Object.freeze([12, 13, 14, 15, 16, 17, 18, 19, 20].map(size => ({
                value: size,
                label: `${size}px`
            }))),
            imageStyles: Object.freeze([
                { value: 'vertical', label: '韩漫小清新风' },
                { value: 'comicDoujin', label: '动漫同人风' },
                { value: 'r18', label: '2.5D唯美风' },
                { value: 'lolita25d', label: '2.5D唯美风（萝）' },
                { value: 'anime', label: '本子里番风' },
                { value: 'galgame', label: 'GalGame风' },
                { value: 'custom', label: '自定义' }
            ]),
            imageModels: Object.freeze([
                { value: 'nai-diffusion-4-5-full', label: 'V4.5 完整版（-1）' },
                { value: 'nai-diffusion-5-full', label: 'V5 完整版（-6）' }
            ]),
            imageSizes: Object.freeze([
                { value: '竖图', label: '竖图' },
                { value: '横图', label: '横图' },
                { value: '方图', label: '方图' },
                // [rphub 2.8.65] 中转站实测可选 9 档，括号里是消耗点数。
                { value: '2K竖图', label: '2K 竖图（34 点）' },
                { value: '2K横图', label: '2K 横图（34 点）' },
                { value: '2K方图', label: '2K 方图（35 点）' },
                { value: '4K竖图', label: '4K 竖图（51 点）' },
                { value: '4K横图', label: '4K 横图（51 点）' },
                { value: '4K方图', label: '4K 方图（57 点）' }
            ]),
            imageCounts: Object.freeze(Array.from({ length: window.RPHubBuiltinContent.imageCountMax - 1 }, (_, index) => ({
                value: index + 2,
                label: `${index + 2} 张`
            }))),
            uiTemplatePlacements: Object.freeze([
                { value: 'top', label: '对话顶部' },
                { value: 'bottom', label: '对话底部' }
            ]),
            worldInfoPositions: Object.freeze([
                { group: '系统提示词', value: 'system_top', label: '最顶层' },
                { group: '系统提示词', value: 'global_note', label: '全局备注' },
                { group: '系统提示词', value: 'before_char', label: '角色设定前' },
                { group: '系统提示词', value: 'after_char', label: '角色设定后' },
                { group: '对话中', value: 'at_depth', label: '按深度插入' },
                { group: '对话中', value: 'user_top', label: '用户消息顶部' },
                { group: '对话中', value: 'assistant_top', label: '助手消息顶部' }
            ])
        })
    });
})();
