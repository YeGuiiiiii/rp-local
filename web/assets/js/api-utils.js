// Shared model API transport for chat, memory, templates and standalone pages.
(function () {
    const { checkApiRequest, describeInvalidResponse, describeNetworkError,
        extractApiErrorMessage, formatApiErrorMessage, getApiUsagePayload } = window.RPHubUtils;
    const { extractNativeReasoning, isNativeReasoningPart } = window.RPHubCardUtils;
    const buildApiEndpoint = (baseUrl, path) => {
        const root = String(baseUrl || '').replace(/\/+$/, '');
        const apiRoot = /\/v1$/i.test(root) ? root : `${root}/v1`;
        return `${apiRoot}/${path}`;
    };

    const buildUserInputToolMessages = (text, callId) => [
        {
            role: 'assistant',
            content: null,
            tool_calls: [{
                id: callId,
                type: 'function',
                function: { name: 'read_user_input', arguments: '{}' }
            }]
        },
        {
            role: 'tool',
            tool_call_id: callId,
            content: JSON.stringify({ source: 'user_input', text })
        }
    ];

    const parsePayload = (text, status) => {
        let data;
        try { data = JSON.parse(text); }
        // 仍是 SyntaxError：逐行解析时靠这个名字判断“事件还没收齐”。
        catch (_) { throw new SyntaxError(describeInvalidResponse(text, status)); }
        const error = extractApiErrorMessage(data, status);
        if (error) throw new Error(error);
        return data;
    };
    const readTextContent = value => Array.isArray(value)
        ? value.filter(part => !isNativeReasoningPart(part)).map(part => part?.text || part?.content || '').join('')
        : String(value || '');
    // 仅用于日志：合并响应字段，不提取正文或解码工具参数。
    const mergeResponseDelta = (previous = {}, delta = {}, append = true) => {
        const merged = { ...previous };
        for (const [key, value] of Object.entries(delta)) {
            if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
            if (Array.isArray(value)) {
                const items = Array.isArray(merged[key]) ? [...merged[key]] : [];
                if (!append) {
                    merged[key] = value.length ? value : items;
                    continue;
                }
                value.forEach((part, position) => {
                    const index = part?.index ?? (key === 'tool_calls' ? position : null);
                    if (Number.isInteger(index) && index >= 0) items[index] = mergeResponseDelta(items[index], part);
                    else items.push(part);
                });
                merged[key] = items;
            } else if (value && typeof value === 'object') {
                merged[key] = mergeResponseDelta(merged[key], value, append);
            } else if (typeof value === 'string' && /^(content|text|reasoning_content|reasoning|thinking|thinking_content|thought|thoughts|reasoning_text|refusal|arguments|name)$/.test(key)) {
                if (value || merged[key] === undefined) {
                    merged[key] = (append && typeof merged[key] === 'string' ? merged[key] : '') + value;
                }
            } else if (value !== null || merged[key] === undefined) {
                merged[key] = value;
            }
        }
        return merged;
    };
    const replyTool = {
        type: 'function',
        function: {
            name: 'output_reply',
            description: '将本次回复交给聊天界面显示。遵守现有输出规则，正文及需要附带的面板、图片标记、变量更新块等全部放入 content，不在普通消息中重复输出。检索工具返回结果后，只传新增回复内容。',
            parameters: {
                type: 'object',
                properties: { content: { type: 'string', description: '本次回复的原文，保留原有格式；作为 JSON 字符串正确转义。' } },
                required: ['content'],
                additionalProperties: false
            }
        }
    };

    const createAbortError = () => {
        const error = new Error('Generation cancelled by user');
        error.name = 'AbortError';
        return error;
    };

    // [RP-Hub 2.8.18] 模型真实状态副标题 —— 在官方思考气泡下追加一行小字，随时分辨
    // 「还没响应 / 正在往抗截断工具吐字 / 长思考静默」。只给 .typing-bubble /
    // .active-tool-waiting 挂 class 并写一个 CSS 变量，不插入子节点、不改 Vue state、
    // 不碰官方计时；目标节点不存在时全程静默跳过。
    const rphubModelStatus = (() => {
        const STYLE_ID = 'rphub-model-status-style';
        const NODES = '.typing-bubble,.active-tool-waiting';
        const CLASSES = ['rphub-model-waiting', 'rphub-model-responding', 'rphub-model-stalled'];
        const TICK_MS = 500;
        const STALL_MS = 30000;
        let timer = null;
        let current = null;
        const ensureStyles = () => {
            if (document.getElementById(STYLE_ID)) return;
            const style = document.createElement('style');
            style.id = STYLE_ID;
            const accent = 'rgb(var(--primary-500, 90 111 240))';
            const dark = ':root[data-app-theme="dark"] ';
            style.textContent = [
                '.typing-bubble.rphub-model-waiting::after,.active-tool-waiting.rphub-model-waiting::after{content:var(--rphub-model-status,"等待模型响应")}',
                '.typing-bubble.rphub-model-responding::after,.active-tool-waiting.rphub-model-responding::after{content:var(--rphub-model-status,"模型正在响应")}',
                '.typing-bubble.rphub-model-stalled::after,.active-tool-waiting.rphub-model-stalled::after{content:var(--rphub-model-status,"模型正在长思考")}',
                '.typing-bubble.rphub-model-waiting::after,.typing-bubble.rphub-model-responding::after,.typing-bubble.rphub-model-stalled::after,'
                    + '.active-tool-waiting.rphub-model-waiting::after,.active-tool-waiting.rphub-model-responding::after,.active-tool-waiting.rphub-model-stalled::after{'
                    + 'display:block;width:100%;margin-top:7px;padding:0 2px;text-align:left;font-size:10.5px;line-height:1.45;'
                    + 'font-weight:500;letter-spacing:.1px;font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:anywhere;'
                    + 'opacity:.76;transition:color .2s ease,opacity .2s ease}',
                '.typing-bubble.rphub-model-waiting::after,.active-tool-waiting.rphub-model-waiting::after{color:#858b96}',
                '.typing-bubble.rphub-model-responding::after,.active-tool-waiting.rphub-model-responding::after{color:' + accent + ';opacity:.9}',
                '.typing-bubble.rphub-model-stalled::after,.active-tool-waiting.rphub-model-stalled::after{color:#d08a12;opacity:.9}',
                dark + '.typing-bubble.rphub-model-waiting::after,' + dark + '.active-tool-waiting.rphub-model-waiting::after{color:#b0b6c2}',
                dark + '.typing-bubble.rphub-model-responding::after,' + dark + '.active-tool-waiting.rphub-model-responding::after{color:' + accent + ';opacity:.95}',
                dark + '.typing-bubble.rphub-model-stalled::after,' + dark + '.active-tool-waiting.rphub-model-stalled::after{color:#ffc247;opacity:.95}'
            ].join('\n');
            (document.head || document.documentElement).appendChild(style);
        };
        const fmtDuration = ms => {
            const total = Math.max(0, Math.floor(ms / 1000));
            return total < 60 ? total + 's' : Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
        };
        const setStatusText = text => {
            try {
                const root = document.documentElement;
                if (text) root.style.setProperty('--rphub-model-status', '"' + String(text).replace(/["\\]/g, '\\$&') + '"');
                else root.style.removeProperty('--rphub-model-status');
            } catch (_) { }
        };
        const syncBubbleClass = () => {
            try {
                const nodes = document.querySelectorAll(NODES);
                if (!nodes.length) return;
                const state = current;
                let name = '';
                if (state && !state.ended) {
                    if (!state.received) name = CLASSES[0];
                    else name = Date.now() - state.lastDataAt > STALL_MS ? CLASSES[2] : CLASSES[1];
                }
                nodes.forEach(node => {
                    CLASSES.forEach(item => node.classList.remove(item));
                    if (name) node.classList.add(name);
                });
            } catch (_) { }
        };
        const render = () => {
            const state = current;
            if (!state) return;
            const now = Date.now();
            if (!state.received) setStatusText('等待模型响应 · 已 ' + fmtDuration(now - state.startAt));
            else {
                const silent = now - state.lastDataAt;
                setStatusText(silent > STALL_MS
                    ? '静默 ' + fmtDuration(silent) + ' · 可能在长思考'
                    : '模型响应中 · 累计 ' + state.chars + ' 字 · 静默 ' + fmtDuration(silent));
            }
            syncBubbleClass();
        };
        const stopTimer = () => {
            if (timer) { clearInterval(timer); timer = null; }
        };
        // 只有主聊天请求（附带 logResponse）才驱动气泡；记忆 / UI 副模型请求返回 null，全程不介入。
        const begin = options => {
            // 2.8.20：双判据 —— 官方一旦改名或移除 logResponse，单条件会让状态副标题静默失效。
            // 主聊天路径传 onDelta（逐段回调），记忆 / UI 副模型不传；独立页虽也传，
            // 但页面上没有 .typing-bubble ⇒ class 同步自然空转，无副作用。
            const rphubIsMainChat = !!options
                && (options.logResponse === true || typeof options.onDelta === 'function');
            if (!rphubIsMainChat) return null;
            try {
                ensureStyles();
                stopTimer();
                const state = { startAt: Date.now(), lastDataAt: Date.now(), received: false, chars: 0, ended: false };
                current = state;
                render();
                timer = setInterval(render, TICK_MS);
                return {
                    onOutput(characters) {
                        if (current !== state || state.ended) return;
                        state.lastDataAt = Date.now();
                        state.chars += characters;
                        if (!state.received) { state.received = true; render(); }
                    },
                    end() {
                        if (current !== state || state.ended) return;
                        state.ended = true;
                        stopTimer();
                        current = null;
                        setStatusText('');
                        syncBubbleClass();
                    }
                };
            } catch (_) { return null; }
        };
        return { begin };
    })();

    const throwIfChatAborted = signal => {
        if (signal?.aborted) throw createAbortError();
    };

    const timeoutSeconds = (value, fallback, min, max) => {
        const n = Number(value);
        return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
    };
    const normalizeChatTimeouts = (values = {}) => ({
        first: timeoutSeconds(values?.first, 300, 10, 1800),
        idle: timeoutSeconds(values?.idle, 180, 10, 1800),
        total: timeoutSeconds(values?.total, 1200, 30, 3600)
    });

    // 白名单内只记录时间、计数与固定枚举；即使 header 或错误正文含有私密信息也不能进入复制内容。
    const responseType = response => {
        const mime = String(response.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!mime) return 'missing';
        return ['text/event-stream', 'text/plain', 'text/html', 'application/json', 'application/x-ndjson',
            'application/octet-stream', 'text/x-ndjson'].includes(mime) ? mime : 'other';
    };

    // 聊天从发出起等首个真实输出，此后只由模型增量续期。总时限不随任一阶段重置。
    // 模型列表、嵌入等普通 JSON 请求沿用原有的分段 timeoutMs。
    const startRequestClock = (options, controller, body) => {
        const chat = !!(options.chatAttempt && (options.stream || options.chatTimeouts || options.onDiagnostic
            || options.type === 'chat' || options.type === 'tool_continuation'));
        const unlimited = chat && options.chatTimeouts?.unlimited === true;
        const limitsSec = normalizeChatTimeouts(options.chatTimeouts);
        const override = Number(options.timeoutMs);
        const fixedMs = Number.isFinite(override) && override > 0 ? override : 0;
        const firstMs = fixedMs || (chat ? limitsSec.first * 1000 : 120000);
        const idleMs = fixedMs || limitsSec.idle * 1000;
        const totalMs = chat ? limitsSec.total * 1000 : Infinity;
        const diagnostic = chat && typeof options.onDiagnostic === 'function' ? {
            kind: ['tool_continuation', 'tool_selection'].includes(options.type) ? options.type : 'chat',
            attempt: options.chatAttempt, stream: !!options.stream,
            limitsSec: unlimited ? { first: null, idle: null, total: null }
                : { first: firstMs / 1000, idle: idleMs / 1000, total: totalMs / 1000 },
            transport: options.nativeConnection === true ? 'android-native' : 'fetch',
            beforeRequestMs: null,
            messages: Array.isArray(options.body.messages) ? options.body.messages.length : 0,
            requestBytes: null, httpStatus: null, contentType: null, format: null,
            headersMs: null, firstOutputMs: null, firstTextMs: null, lastOutputMs: null
        } : null;
        if (diagnostic) {
            try { diagnostic.requestBytes = new Blob([body]).size; } catch (_) { }
        }
        const started = performance.now();
        if (diagnostic && options.chatAttempt === 1 && Number.isFinite(options.beforeRequestStartedAt)) {
            diagnostic.beforeRequestMs = Math.max(0, Math.round(started - options.beforeRequestStartedAt));
        }
        const elapsed = () => Math.round(performance.now() - started);
        let phase = 'first';
        let until = firstMs;
        let timer;
        let expired = '';
        let waitingForNetwork = true;
        let receiving = false;
        const stop = () => clearTimeout(timer);
        const checkDeadline = now => {
            if (unlimited || controller.signal.aborted || now < Math.min(until, totalMs)) return;
            expired = totalMs <= until ? 'total' : phase;
            controller.abort();
        };
        const expire = () => {
            const now = elapsed();
            checkDeadline(now);
            if (!controller.signal.aborted) timer = setTimeout(expire, Math.min(until, totalMs) - now);
        };
        if (!unlimited) timer = setTimeout(expire, Math.min(firstMs, totalMs));
        return {
            unlimited,
            stop,
            signal: controller.signal,
            cancelled: () => controller.signal.aborted && !expired,
            async receive(read) {
                waitingForNetwork = true;
                const data = await read();
                waitingForNetwork = false;
                // WebView 后台恢复时网络回调可能先于超时定时器，过期数据不能重新续期。
                if (chat) checkDeadline(elapsed());
                return data;
            },
            headers(response) {
                waitingForNetwork = false;
                receiving = true;
                if (diagnostic) {
                    diagnostic.headersMs = elapsed();
                    diagnostic.httpStatus = response.status;
                    diagnostic.contentType = responseType(response);
                }
                if (!response.ok) stop(); // 错误正文有独立的 5 秒上限，不能把 HTTP 504 覆盖成本地超时。
                else if (!chat) until = elapsed() + firstMs;
                else checkDeadline(elapsed());
            },
            format(value) { if (diagnostic) diagnostic.format = value; },
            text(content) {
                if (diagnostic?.firstTextMs === null && content.trim()) diagnostic.firstTextMs = elapsed();
            },
            output() {
                if (!chat) return;
                const now = elapsed();
                if (diagnostic) {
                    if (diagnostic.firstOutputMs === null) diagnostic.firstOutputMs = now;
                    diagnostic.lastOutputMs = now;
                }
                if (unlimited) return; // Keep diagnostics and cancellation even without a request deadline.
                until = now + idleMs;
                if (phase === 'first') {
                    phase = 'idle';
                    stop();
                    timer = setTimeout(expire, Math.max(0, Math.min(idleMs, totalMs - now)));
                }
            },
            failure(error) {
                if (options.signal?.aborted || (controller.signal.aborted && !expired && !error?.status)) return createAbortError();
                if (expired) {
                    const reason = { first: '等待首次有效输出', idle: '模型输出中断', total: '达到单次请求总时限' }[expired];
                    const message = chat ? `软件请求超时：${reason}（已等待 ${Math.round(elapsed() / 1000)} 秒）` : 'API 响应超时，请稍后重试';
                    return Object.assign(new Error(message), { name: 'TimeoutError', stage: expired });
                }
                if (waitingForNetwork && error?.name === 'TypeError') {
                    return Object.assign(new Error(describeNetworkError({ url: options.url, nativeReason: error.nativeReason, receiving,
                        canUseNative: options.nativeConnection !== true && window.RPHubAndroidApi?.supported?.() === true })), { name: 'NetworkError' });
                }
                return error;
            },
            report(error) {
                if (!diagnostic) return;
                const status = diagnostic.httpStatus;
                const outcome = !error ? 'success' : error.name === 'AbortError' ? 'cancelled'
                    : expired ? 'timeout-' + expired : status === 504 ? 'gateway-timeout' : status === 429 ? 'rate-limited'
                    : status >= 400 ? 'http-error' : waitingForNetwork ? 'network-error' : 'response-error';
                try { options.onDiagnostic({ ...diagnostic, durationMs: elapsed(), outcome }); } catch (_) { }
            }
        };
    };

    // ===== 2.8.79：错误响应体的有界读取 =====
    // 官方原实现是裸 `const text = await response.text();`，有两个问题：
    // ① 上面 touch() 之后计时器不再重置。错误体卡住时（中转站 502 后不关连接、或慢慢吐字节）
    //    会一直等到 120s 被 abort，外层把 timedOut 当成「API 响应超时」，真实状态码与错误正文
    //    全丢，onErrorResponse 也从未触发，官方调试日志里没有原始错误体；
    // ② 正文没有上限，中转站或 CDN 返回的 HTML 错误页会整段写进 message.responseError。
    // 现在按 8KB 上限 + 5s 独立 deadline 读取，超时/超限都保留已读部分。
    // 中止必须抛 AbortError（而不是普通 Error），否则 app.js 里 error.name === 'AbortError'
    // 那条「生成已中止」分支会失效，用户点停止会看到「请求失败」。
    const API_ERROR_READ_LIMIT = 8192;
    const API_ERROR_READ_DEADLINE_MS = 5000;
    const API_ERROR_MESSAGE_LIMIT = 800;
    const clampApiErrorMessage = (detail) => {
        const text = String(detail || '');
        if (text.length <= API_ERROR_MESSAGE_LIMIT) return text;
        return text.slice(0, API_ERROR_MESSAGE_LIMIT) + '…（已截断，共 ' + text.length + ' 字符）';
    };
    const readApiErrorBody = async (response, controller, signal) => {
        if (signal?.aborted) throw createAbortError();
        let text = '';
        let bytes = 0;
        let complete = false;
        let reader = null;
        let timer = null;
        let onAbort = null;
        const read = (async () => {
            try {
                if (response.body === null) { complete = true; return; }
                if (typeof response.body?.getReader === 'function') {
                    reader = response.body.getReader();
                    const decoder = new TextDecoder();
                    while (bytes < API_ERROR_READ_LIMIT) {
                        const chunk = await reader.read();
                        if (chunk.done) { text += decoder.decode(); complete = true; return; }
                        const take = chunk.value.subarray(0, API_ERROR_READ_LIMIT - bytes);
                        bytes += take.byteLength;
                        text += decoder.decode(take, { stream: true });
                    }
                    text += decoder.decode();
                    return;
                }
                const raw = String((await response.text()) || '');
                text = raw.slice(0, API_ERROR_READ_LIMIT);
                complete = raw.length <= API_ERROR_READ_LIMIT;
            } catch (error) {
                // 只有调用方主动中止才往上抛；deadline 触发的 abort 由下面 finally 统一收尾，
                // 这里吞掉是为了不让 read 变成未处理的 rejection。
                if (signal?.aborted) throw createAbortError();
            }
        })();
        const deadline = new Promise((resolve) => { timer = setTimeout(resolve, API_ERROR_READ_DEADLINE_MS); });
        const cancelled = new Promise((resolve, reject) => {
            if (!signal) return;
            onAbort = () => reject(createAbortError());
            signal.addEventListener('abort', onAbort, { once: true });
            if (signal.aborted) onAbort();
        });
        try {
            await Promise.race([read, deadline, cancelled]);
            if (signal?.aborted) throw createAbortError();
            return { text, incomplete: !complete };
        } finally {
            clearTimeout(timer);
            if (onAbort) signal.removeEventListener('abort', onAbort);
            if (!complete) {
                if (reader) { try { Promise.resolve(reader.cancel()).catch(() => { }); } catch (_) { } }
                try { controller.abort(); } catch (_) { }
            }
            // 这行只做一件事：read 结束后释放 reader 锁（complete 分支里不会走上面的
            // reader.cancel()）。不要误以为它在防 unhandledrejection —— Promise.race
            // 内部对每个 promise 都注册了 then，read 的拒绝一定有人消费；实测把这行
            // 删掉也测不出任何 unhandledrejection，它对本变异不敏感。
            const release = () => { if (reader) { try { reader.releaseLock(); } catch (_) { } } };
            read.then(release, release);
        }
    };
    const withApiResponse = async (options, read) => {
        const invalid = checkApiRequest(options);
        if (invalid) throw Object.assign(new Error(invalid), { name: 'ApiRequestError' });
        const body = options.body === undefined ? undefined : JSON.stringify(options.body);
        const controller = new AbortController();
        // 2.7.84：pool===false 的请求（向量嵌入）不登记进共享池，
        // 否则「中止生成」调RPHubAbortChatRequests() 会连带打断它，
        // 而嵌入侧只检查传入 signal，会把打断误报成「返回的数据不完整」。
        window.RPHubChatAbortControllers = window.RPHubChatAbortControllers || new Set();
        if (options.pool !== false) window.RPHubChatAbortControllers.add(controller);
        const abort = () => controller.abort();
        const clock = startRequestClock(options, controller, body);
        let failure;
        try {
            throwIfChatAborted(options.signal);
            options.signal?.addEventListener('abort', abort, { once: true });
            const response = options.nativeConnection === true
                ? await window.RPHubAndroidApi.request(options.url, { apiKey: options.apiKey, body, signal: controller.signal,
                    operation: options.nativeOperation, noTimeout: clock.unlimited || undefined })
                : await fetch(options.url, {
                    method: body === undefined ? 'GET' : 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.apiKey}` },
                    body,
                    signal: controller.signal,
                    redirect: options.redirect
                });
            clock.headers(response);
            if (!response.ok) {
                // 2.8.79：改为有界读取，详见 readApiErrorBody 上方注释。
                // 截断只作用于最终提示文本；onErrorResponse 拿到的是上限内的原文，
                // 官方调试日志链路不受影响。
                const diagnostic = await readApiErrorBody(response, controller, options.signal);
                const text = diagnostic.text;
                try { options.onErrorResponse?.(text); } catch (_) { }
                let payload;
                try { payload = JSON.parse(text); } catch (_) { }
                let detail;
                try {
                    detail = extractApiErrorMessage(payload, response.status) || formatApiErrorMessage(response.status, text);
                } catch (_) {
                    detail = text || response.statusText || '';
                }
                detail = String(detail || '请求失败');
                if (diagnostic.incomplete) detail += '\n（错误正文未完整读取）';
                const failure = new Error(clampApiErrorMessage(detail));
                // 挂上状态码与原文，上层要按 401/429 分流时不用再解析字符串
                failure.status = response.status;
                failure.responseBody = text;
                failure.responseBodyIncomplete = diagnostic.incomplete;
                throw failure;
            }
            const result = await read(response, clock);
            throwIfChatAborted(controller.signal);
            return result;
        } catch (error) {
            failure = clock.failure(error);
            throw failure;
        } finally {
            clock.stop();
            options.signal?.removeEventListener('abort', abort);
            window.RPHubChatAbortControllers?.delete?.(controller);
            clock.report(failure);
        }
    };

    window.RPHubAbortChatRequests = () => {
        const controllers = Array.from(window.RPHubChatAbortControllers || []);
        controllers.forEach(controller => {
            try { controller.abort(); } catch (error) {}
        });
    };

    const requestJson = options => withApiResponse(options, async response => {
        const parsed = parsePayload(await response.text(), response.status);
        if (parsed && typeof parsed === 'object'
            && response?.headers?.get?.('x-rphub-embedding-cache') === 'hit') {
            try { Object.defineProperty(parsed, '__rpEmbeddingCacheHit', { value: true }); } catch (_) {}
        }
        return parsed;
    });

    const requestChatCompletionOnce = async (options, attempt) => {
        const startedAt = Date.now();
        // [RP-Hub 2.8.18] 主聊天请求才驱动模型状态副标题；记忆 / UI 副模型请求 begin 返回 null，不干扰气泡。
        const rphubMonitor = rphubModelStatus.begin(options);
        const logResponse = options.logResponse || options.replyInTool;
        let rawResponse = '';
        let streamResponse = null;
        const result = { content: '', reasoning: '', toolCalls: [], assistantMessage: null, usage: null, finishReason: null, completed: false, isStream: false };
        let receivedPayload = false;
        let pendingContent = '';
        let pendingReasoning = '';
        const calls = new Map();
        const assistantMetadata = {};
        let toolsChanged = false;
        const toolSnapshot = () => [...calls.entries()].sort(([a], [b]) => a - b).map(([index, call]) => ({
            ...call, index, function: { ...call.function }
        }));
        const getReplyCall = () => [...calls.values()].find(call => call.function.name === replyTool.function.name);
        let plainContent = '';
        let refusal = '';
        let failure = null;
        let replyPosition = null;
        let replyClosed = false;
        const invalidReply = () => new Error('输出正文工具的参数格式错误，应为仅含 content 字符串的 JSON 对象');
        // 只解码已经收齐的字符串字符，JSON 外壳和未收齐的转义不会进入正文。
        const readReplyDelta = () => {
            const replyCall = getReplyCall();
            if (!replyCall || replyClosed) return '';
            const source = replyCall.function.arguments;
            if (replyPosition === null) {
                const header = /^\s*\{\s*"content"\s*:\s*"/.exec(source);
                if (!header) return '';
                replyPosition = header[0].length;
            }
            let text = '';
            let lastPosition = replyPosition;
            while (replyPosition < source.length) {
                const char = source[replyPosition];
                if (char === '"') { replyPosition++; replyClosed = true; break; }
                if (char.charCodeAt(0) < 32) throw invalidReply();
                let size = 1;
                if (char === '\\') {
                    const escape = source[replyPosition + 1];
                    if (!escape) break;
                    if (escape === 'u') {
                        const digits = source.slice(replyPosition + 2, replyPosition + 6);
                        if (/[^\da-f]/i.test(digits)) throw invalidReply();
                        if (digits.length < 4) break;
                        size = 6;
                    } else {
                        if (!'"\\/bfnrt'.includes(escape)) throw invalidReply();
                        size = 2;
                    }
                }
                lastPosition = replyPosition;
                text += size === 1 ? char : JSON.parse('"' + source.slice(replyPosition, replyPosition + size) + '"');
                replyPosition += size;
            }
            if (!replyClosed && /[\uD800-\uDBFF]$/.test(text)) {
                replyPosition = lastPosition;
                text = text.slice(0, -1);
            }
            return text;
        };
        const finish = () => {
            const nativeCalls = toolSnapshot();
            const replyCalls = nativeCalls.filter(call => call.function.name === replyTool.function.name);
            result.toolCalls = nativeCalls.filter(call => !options.replyInTool || call.function.name !== replyTool.function.name);
            if (nativeCalls.length && (result.finishReason === 'content_filter' || refusal.trim())) throw new Error('API 已停止工具输出');
            if (result.toolCalls.length) {
                // 工具调用必须保留服务端 ID；伪造 ID 会破坏下一轮的调用/结果配对。
                if (replyCalls.length || result.toolCalls.some(call => !call.id || call.type !== 'function' || !call.function.name)
                    || new Set(result.toolCalls.map(call => call.id)).size !== result.toolCalls.length) {
                    throw new Error('API 返回的工具调用不完整或混用了回复工具，请重新尝试');
                }
                result.assistantMessage = { role: 'assistant', content: plainContent || null, ...assistantMetadata,
                    tool_calls: result.toolCalls.map(({ index, ...call }) => call) };
                if (options.replyInTool) {
                    pendingContent += plainContent;
                    result.content = plainContent;
                }
                return result;
            }
            if (!options.replyInTool) {
                if (!result.content.trim() && !result.reasoning.trim()) {
                    if (refusal.trim() || result.finishReason === 'content_filter') throw new Error('模型拒绝了这次回复，或内容被站点的审查拦下了。\n请调整这一轮的措辞，或换一个模型。' + (refusal.trim() ? '\n站点原话：' + refusal.trim().slice(0, 200) : ''));
                    throw new Error('站点结束了这次回复，但一个字都没有写（空回）。\n可能是模型拒答、内容被审查，或站点临时故障。请重新生成，或换一个模型。');
                }
                return result;
            }
            if (result.finishReason === 'content_filter' || refusal.trim()) throw new Error('API 已停止工具输出');
            if (replyCalls.length > 1) throw invalidReply();
            const replyArguments = getReplyCall()?.function.arguments || '';
            if (replyArguments.trim()) {
                let payload;
                try { payload = JSON.parse(replyArguments); }
                catch (_) {
                    if (replyPosition === null || (replyClosed && replyArguments.slice(replyPosition).trim())) throw invalidReply();
                    // 容忍末尾缺失的 JSON 闭合符号，保留已经解码的正文。
                }
                if (payload !== undefined) {
                    if (!payload || typeof payload.content !== 'string' || Object.keys(payload).length !== 1
                        || !payload.content.startsWith(result.content)) throw invalidReply();
                    pendingContent += payload.content.slice(result.content.length);
                    result.content = payload.content;
                }
            }
            // 响应结束后才选普通正文兜底，避免与稍后到来的工具正文重复。
            if (!result.content.trim()) {
                if (!plainContent.trim()) {
                    throw Object.assign(new Error('抗截断模式下没有收到正文。\n可能是空回，或站点不支持这种输出方式。请重新生成；一直这样时，请关掉「Gemini抗截断」。'), {
                        // 已有思考或工具调用时不算真正空回，也不重试。
                        retryableEmptyToolReply: !calls.size && !result.reasoning.trim()
                    });
                }
                pendingContent += plainContent;
                result.content += plainContent;
            }
            return result;
        };
        const accept = (data, clock) => {
            if (streamResponse) {
                const { choices = [], ...metadata } = data;
                streamResponse = mergeResponseDelta(streamResponse, metadata);
                choices.forEach((choice, position) => {
                    const { delta, message, ...fields } = choice;
                    const index = choice.index ?? position;
                    const previous = streamResponse.choices[index] || {};
                    streamResponse.choices[index] = {
                        ...mergeResponseDelta(previous, fields),
                        // 完整 message 不是增量；补齐已有字段，不能覆盖此前的思考或重复拼接正文。
                        message: delta ? mergeResponseDelta(previous.message, delta)
                            : message ? mergeResponseDelta(previous.message, message, false) : previous.message
                    };
                });
            }
            const usage = getApiUsagePayload(data);
            if (data.choices?.length || usage) receivedPayload = true;
            result.usage = usage || result.usage;
            const choice = data.choices?.[0] || {};
            const message = choice.delta || choice.message || {};
            let content = readTextContent(message.content ?? choice.text);
            const reasoning = extractNativeReasoning(message) || extractNativeReasoning(choice);
            plainContent += content;
            const refusalDelta = readTextContent(message.refusal);
            refusal += refusalDelta;
            // 纯空白可能是上游保活，不算首字或续期；原始文本仍完整拼接，保留排版。
            let outputLength = content.trim().length + reasoning.trim().length + refusalDelta.trim().length;
            // 保留转接接口返回的签名和推理字段，原样用于本轮工具结果回传，不混进聊天正文。
            for (const key of ['reasoning_content', 'reasoning', 'reasoning_details', 'extra_content']) {
                if (message[key] == null) continue;
                assistantMetadata[key] = typeof message[key] === 'string'
                    ? (assistantMetadata[key] || '') + message[key]
                    : message[key];
            }
            for (const [position, part] of (message.tool_calls || []).entries()) {
                const index = part.index ?? position;
                if (!Number.isInteger(index) || index < 0 || (part.type && part.type !== 'function')) throw new Error('API 返回了无效的工具调用');
                let call = calls.get(index);
                if (!call) {
                    call = { id: '', type: 'function', function: { name: '', arguments: '' } };
                    calls.set(index, call);
                }
                if (part.id && call.id && part.id !== call.id) throw new Error('API 返回了冲突的工具调用 ID');
                call.id = part.id || call.id;
                for (const key of ['name', 'arguments']) {
                    if (part.function?.[key] == null) continue;
                    if (typeof part.function[key] !== 'string') throw new Error('API 工具参数应为 JSON 字符串');
                    call.function[key] += part.function[key];
                    outputLength += part.function[key].trim().length;
                }
                if (part.extra_content) call.extra_content = { ...call.extra_content, ...part.extra_content };
                toolsChanged = true;
            }
            if (outputLength) {
                clock.output();
                rphubMonitor?.onOutput(outputLength);
            }
            if (options.replyInTool) content = readReplyDelta();
            clock.text(content);
            result.content += content;
            result.reasoning += reasoning;
            result.finishReason = choice.finish_reason ?? result.finishReason;
            pendingContent += content;
            pendingReasoning += reasoning;
        };
        try {
            options.onBeforeRequest?.();
            const tools = [...(options.tools || []), ...(options.replyInTool && !options.requireTool ? [replyTool] : [])];
            return await withApiResponse({ ...options, chatAttempt: attempt, onErrorResponse: text => {
                if (logResponse) rawResponse = text;
            }, body: {
                model: options.model, messages: options.messages, temperature: options.temperature,
                ...(options.extraBody || {}),
                ...(options.reasoningEffort ? { reasoning_effort: options.reasoningEffort } : {}),
                ...(tools.length ? {
                    tools,
                    tool_choice: options.requireTool || (options.replyInTool && options.tools?.length) ? 'required'
                        : options.replyInTool ? { type: 'function', function: { name: replyTool.function.name } } : 'auto',
                    parallel_tool_calls: false
                } : {}),
                stream: !!options.stream,
                ...(options.stream ? { stream_options: { include_usage: true } } : {})
            } }, async (response, clock) => {
                let buffer = '';
                let eventLines = [];
                let done = false;
                let flushPromise = Promise.resolve();
                const flush = () => {
                    if (!result.isStream || (!pendingContent && !pendingReasoning && !toolsChanged)) return;
                    const delta = { content: pendingContent, reasoning: pendingReasoning,
                        ...(toolsChanged ? { toolCalls: toolSnapshot().filter(call => call.function.name
                            && !(options.replyInTool && replyTool.function.name.startsWith(call.function.name))) } : {}) };
                    pendingContent = pendingReasoning = '';
                    toolsChanged = false;
                    flushPromise = flushPromise.then(() => options.onDelta?.(delta));
                    // 立即挂上处理器，最终仍由 await 抛出回调错误。
                    flushPromise.catch(() => {});
                };
                const dispatch = (allowPartial = false) => {
                    if (!eventLines.length) return;
                    const payload = eventLines.join('\n').trim();
                    if (payload === '[DONE]') done = true;
                    else if (payload) {
                        let data;
                        try { data = parsePayload(payload, response.status); }
                        catch (error) {
                            // 多行事件还未收齐。只有空行或流结束才能确定 JSON 已损坏。
                            if (allowPartial && error.name === 'SyntaxError') return;
                            throw error;
                        }
                        accept(data, clock);
                    }
                    eventLines = [];
                };
                const readLine = line => {
                    if (done) return;
                    if (!line.trim()) dispatch();
                    else if (line.startsWith('data:')) {
                        // 部分兼容接口省略事件间空行；完整的增量和 [DONE] 不必再等下一行。
                        eventLines.push(line.slice(5).replace(/^ /, ''));
                        dispatch(true);
                    }
                };
                const feed = text => {
                    buffer += text;
                    const lines = buffer.split(/\r\n|\n|\r(?!$)/);
                    buffer = lines.pop();
                    lines.forEach(readLine);
                };
                // 只用一个 reader。按首个字段识别 SSE（最多暂存 retry: 的 6 个字符），
                // 不依赖中转的 MIME，也不 clone/重读响应；普通 JSON 仍按完整对象处理。
                const prefixes = ['data:', ':', 'event:', 'id:', 'retry:'];
                let prefix = '';
                let format = '';
                let interval;
                const consume = (text, eof = false) => {
                    if (!format) {
                        text = prefix ? prefix + text : text.trimStart();
                        const head = text.slice(0, 6);
                        if (!eof && prefixes.some(key => key.startsWith(head) && key !== head)) {
                            prefix = head;
                            return;
                        }
                        const sse = prefixes.some(key => head.startsWith(key))
                            || (responseType(response) === 'text/event-stream' && !head.startsWith('{') && !head.startsWith('['));
                        format = sse ? 'sse' : 'json';
                        clock.format(format);
                        if (sse) {
                            if (logResponse) streamResponse = { choices: [] };
                            result.isStream = !!options.stream;
                            if (result.isStream) interval = setInterval(flush, 60);
                        }
                    }
                    if (format === 'sse') feed(text);
                    else buffer += text;
                };
                const reader = response.body?.getReader?.();
                try {
                    if (reader) {
                        const decoder = new TextDecoder();
                        while (!done) {
                            throwIfChatAborted(clock.signal);
                            const chunk = await clock.receive(() => reader.read());
                            throwIfChatAborted(clock.signal);
                            if (chunk.done) break;
                            consume(decoder.decode(chunk.value, { stream: true }));
                        }
                        if (!done) consume(decoder.decode(), true);
                    } else {
                        const text = await clock.receive(() => response.text());
                        throwIfChatAborted(clock.signal);
                        consume(text, true);
                    }
                    if (format === 'json') {
                        if (logResponse) rawResponse = buffer;
                        accept(parsePayload(buffer, response.status), clock);
                    } else if (!done) {
                        // 兼容缺失最后换行的完整 JSON；损坏 JSON 必须报错，不能伪装成功。
                        readLine(buffer.replace(/\r$/, ''));
                        dispatch();
                    }
                    if (!receivedPayload) throw new Error('站点没有返回任何内容。\n可能是模型没有回应，或站点临时故障。请重试一次，或换一个模型。');
                    // 正常结束会带结束原因或 [DONE]，两样都没有说明连接是半路断开的。
                    result.completed = format === 'json' || done || !!result.finishReason;
                    const completed = finish();
                    clock.text(completed.content);
                    return completed;
                } finally {
                    clock.stop();
                    clearInterval(interval);
                    if (reader) {
                        try { reader.cancel().catch(() => {}); } catch (_) { }
                        reader.releaseLock();
                    }
                    if (clock.cancelled()) {
                        pendingContent = '';
                        pendingReasoning = '';
                        toolsChanged = false;
                    } else {
                        flush();
                        await flushPromise;
                    }
                }
            });
        } catch (error) {
            failure = error;
            throw error;
        } finally {
            rphubMonitor?.end();
            if (logResponse) console.info(options.logResponse ? '[模型输出][最新一次]' : '[Gemini抗截断]', {
                模型: options.model, 次数: attempt, 结果: failure ? failure.message : '成功',
                响应体: rawResponse || (streamResponse ? JSON.stringify(streamResponse) : '')
            });
            // 在业务层 JSON/模板校验之前记账；部分流式响应后中止也不会漏掉已返回的用量。
            if (receivedPayload) options.onUsage?.(result.usage, {
                attempt,
                isStream: result.isStream, durationMs: Date.now() - startedAt,
                outputCharacters: [...calls.values()].reduce((sum, call) => sum + call.function.arguments.length, 0) + plainContent.length + result.reasoning.length
            });
        }
    };

    const requestChatCompletion = async options => {
        for (let attempt = 1; ; attempt++) {
            try { return await requestChatCompletionOnce(options, attempt); }
            catch (error) {
                if (!error.retryableEmptyToolReply || options.signal?.aborted) throw error;
                if (attempt >= 3) {
                    error.message += '\n已经自动重试过，一共发送了 ' + attempt + ' 次请求。';
                    throw error;
                }
            }
        }
    };

    window.RPHubApiUtils = Object.freeze({ buildApiEndpoint, buildUserInputToolMessages });
    window.RPHubApiClient = Object.freeze({ requestChatCompletion, requestJson, normalizeChatTimeouts });
})();
