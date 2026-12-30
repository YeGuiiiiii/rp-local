// RP-Hub message rendering and application composables.

// --- Message renderer ---
(function () {
    const MAX_STYLE_IMPORT_BYTES = 256 * 1024;
    const MAX_STYLE_IMPORT_CONCURRENT = 4;
    const MAX_STYLE_IMPORT_PENDING = 32;
    const MAX_STYLE_IMPORT_CACHE = 24;
    const MAX_STYLE_IMPORT_CACHE_BYTES = 2 * 1024 * 1024;
    const STYLE_IMPORT_TIMEOUT = 6000;
    const STYLE_IMPORT_FRESHNESS = 5 * 60 * 1000;
    const STYLE_IMPORT_RETRY_DELAY = 15000;
    const styleImportCache = new Map();
    const styleImportPending = new Map();
    const styleImportQueue = [];
    let styleImportCacheBytes = 0;
    let activeStyleImports = 0;
    let styleParseDocument;

    const parseStyleRules = text => {
        // Detached documents preserve CSSImportRule and never load its stylesheet.
        // A fresh CSSOM lets callers rewrite declarations without mutating another message.
        try {
            styleParseDocument ||= document.implementation.createHTMLDocument('');
            const style = styleParseDocument.createElement('style');
            style.textContent = text;
            styleParseDocument.head.append(style);
            try {
                if (style.sheet) return Array.from(style.sheet.cssRules);
            } finally { style.remove(); }
        } catch (_) { /* Retain inline rendering when detached CSSOM is unavailable. */ }
        try {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(text);
            return Array.from(sheet.cssRules);
        } catch (_) { return []; }
    };

    const resolveStyleUrl = (raw, base = document.baseURI) => {
        if (typeof raw !== 'string' || !raw.trim() || raw.trimStart().startsWith('#')) return null;
        try {
            const url = new URL(raw, base);
            if (url.protocol !== 'https:' || url.username || url.password) return null;
            url.hash = '';
            return url.href;
        } catch (_) { return null; }
    };

    const fetchStyleImport = async (url, deadline) => {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return null;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), remaining);
        let reader;
        let complete = false;
        try {
            const response = await fetch(url, {
                mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
                redirect: 'error', signal: controller.signal
            });
            const contentType = response.headers.get('content-type') || '';
            const finalUrl = response.url ? resolveStyleUrl(response.url) : url;
            if (!response.ok || !finalUrl || contentType.split(';', 1)[0].trim().toLowerCase() !== 'text/css'
                || Number(response.headers.get('content-length')) > MAX_STYLE_IMPORT_BYTES
                || typeof response.body?.getReader !== 'function') return null;
            const decoder = new TextDecoder();
            reader = response.body.getReader();
            const parts = [];
            let bytes = 0;
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                bytes += value.byteLength;
                if (bytes > MAX_STYLE_IMPORT_BYTES) return null;
                const part = decoder.decode(value, { stream: true });
                if (part) parts.push(part);
            }
            if (controller.signal.aborted || Date.now() > deadline) return null;
            parts.push(decoder.decode());
            complete = true;
            return { value: { text: parts.join(''), url: finalUrl }, bytes };
        } catch (_) { return null; }
        finally {
            clearTimeout(timer);
            if (!complete) controller.abort();
            if (reader) reader.releaseLock();
        }
    };

    const removeStyleImportCacheEntry = key => {
        styleImportCacheBytes -= styleImportCache.get(key)?.bytes || 0;
        styleImportCache.delete(key);
    };

    const drainStyleImportQueue = () => {
        while (activeStyleImports < MAX_STYLE_IMPORT_CONCURRENT && styleImportQueue.length) {
            const { url, deadline, resolve } = styleImportQueue.shift();
            activeStyleImports += 1;
            fetchStyleImport(url, deadline).catch(() => null).then(result => {
                const entry = {
                    value: result?.value || null,
                    bytes: result?.bytes || 0,
                    expires: Date.now() + (result ? STYLE_IMPORT_FRESHNESS : STYLE_IMPORT_RETRY_DELAY)
                };
                styleImportCache.set(url, entry);
                styleImportCacheBytes += entry.bytes;
                while (styleImportCache.size > MAX_STYLE_IMPORT_CACHE
                    || styleImportCacheBytes > MAX_STYLE_IMPORT_CACHE_BYTES) {
                    removeStyleImportCacheEntry(styleImportCache.keys().next().value);
                }
                styleImportPending.delete(url);
                activeStyleImports -= 1;
                resolve(entry.value);
                drainStyleImportQueue();
            });
        }
    };

    const loadStyleImport = raw => {
        const url = resolveStyleUrl(raw);
        if (!url || typeof fetch !== 'function' || typeof AbortController !== 'function'
            || typeof TextDecoder !== 'function') return Promise.resolve(null);
        const cached = styleImportCache.get(url);
        if (cached) {
            if (cached.expires > Date.now()) {
                styleImportCache.delete(url);
                styleImportCache.set(url, cached);
                return Promise.resolve(cached.value);
            }
            removeStyleImportCacheEntry(url);
        }
        const pending = styleImportPending.get(url);
        if (pending) return pending;
        if (styleImportPending.size >= MAX_STYLE_IMPORT_PENDING) return Promise.resolve(null);
        const request = new Promise(resolve => {
            styleImportQueue.push({ url, deadline: Date.now() + STYLE_IMPORT_TIMEOUT, resolve });
        });
        styleImportPending.set(url, request);
        drainStyleImportQueue();
        return request;
    };

    const cssValueEscape = /\\(?:([0-9a-f]{1,6})(?:\r\n|[\t\n\f\r ])?|(\r\n|[\n\r\f])|([\s\S]))/iy;
    const readCssValueEscape = (value, start) => {
        cssValueEscape.lastIndex = start;
        const match = cssValueEscape.exec(value);
        if (!match) return { end: start + 1, text: '' };
        if (!match[1]) return { end: cssValueEscape.lastIndex, text: match[3] || '' };
        const cp = parseInt(match[1], 16);
        const text = cp && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff)
            ? String.fromCodePoint(cp) : '\uFFFD';
        return { end: cssValueEscape.lastIndex, text };
    };

    const rebaseCssValueUrls = (value, base) => {
        if (!base || !/url\(/i.test(value)) return value;
        // CSSOM serializes URL values as url("..."). Also accept unquoted custom-property
        // values, and leave lookalikes inside a CSS comment or string untouched.
        const tokens = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|url\(/gi;
        const whitespace = /[\t\n\f\r ]/;
        let out = '';
        let previous = 0;
        let match;
        while ((match = tokens.exec(value))) {
            if (match[0].length !== 4 || !/^url\(/i.test(match[0])
                || /[\w\\\u0080-\uffff-]/.test(value[match.index - 1] || '')) continue;
            let end = tokens.lastIndex;
            while (whitespace.test(value[end] || '')) end += 1;
            const quote = value[end] === '"' || value[end] === "'" ? value[end++] : '';
            let raw = '';
            while (end < value.length && (quote ? value[end] !== quote : value[end] !== ')' && !whitespace.test(value[end]))) {
                if (value[end] === '\\') {
                    const escaped = readCssValueEscape(value, end);
                    end = escaped.end;
                    raw += escaped.text;
                } else {
                    raw += value[end++];
                }
            }
            if (quote && value[end++] !== quote) continue;
            while (whitespace.test(value[end] || '')) end += 1;
            if (value[end] !== ')') continue;
            tokens.lastIndex = end + 1;
            // A fragment refers to an element in the current document; absolute URLs need no rebasing.
            if (!raw.trim() || raw.trimStart().startsWith('#') || /^[a-z][\w+.-]*:/i.test(raw.trimStart())) continue;
            try {
                const url = new URL(raw, base);
                if (url.protocol !== 'https:' || url.username || url.password) continue;
                out += value.slice(previous, match.index) + 'url("' + url.href.replace(/["\\]/g, '\\$&') + '")';
                previous = end + 1;
            } catch (_) { /* Preserve an invalid URL for the CSS engine to discard. */ }
        }
        return out + value.slice(previous);
    };

    let nextInlineCssScope = 0;
    const loaderTag = 'rphub-message-styles';
    const stylesheetSourcesAttr = 'data-rphub-sheet-sources';
    const MAX_STYLE_SOURCE_CHARS = 256 * 1024;
    const MAX_IMPORTED_CHARS_PER_MESSAGE = 256 * 1024;
    const MAX_IMPORTS_PER_MESSAGE = 12;
    const MAX_STYLE_IMPORT_DEPTH = 3;
    const importedRules = new WeakMap();
    const newStyleScope = () => 'rphub-inline-style-' + (++nextInlineCssScope);
    const isLayerBlock = rule => typeof CSSLayerBlockRule === 'function' && rule instanceof CSSLayerBlockRule;
    const isLayerStatement = rule => typeof CSSLayerStatementRule === 'function' && rule instanceof CSSLayerStatementRule;
    const isConditionalGroup = rule => rule.type === CSSRule.MEDIA_RULE || rule.type === CSSRule.SUPPORTS_RULE;
    const isImport = rule => rule.type === CSSRule.IMPORT_RULE;

    const makeSheets = sources => sources.map(({ text, media }) => ({
        rules: parseStyleRules(text), media, base: '', imports: new Map()
    }));

    // Reuse fetched rules across messages, then rewrite them for the mounted message's scope.
    const fillImports = async (sheet, depth, ancestors, budget, active) => {
        if (!active() || depth >= MAX_STYLE_IMPORT_DEPTH) return;
        await Promise.all(sheet.rules.filter(isImport).map(async rule => {
            const url = resolveStyleUrl(rule.href, sheet.base || document.baseURI);
            if (!url || ancestors.includes(url) || budget.remaining === 0) return;
            budget.remaining--;
            const file = await loadStyleImport(url);
            if (!file || !active()) return;
            let rules = importedRules.get(file);
            if (!rules) {
                rules = parseStyleRules(file.text);
                importedRules.set(file, rules);
            }
            const child = { rules, base: file.url, chars: file.text.length, imports: new Map() };
            sheet.imports.set(rule, child);
            await fillImports(child, depth + 1, [...ancestors, url], budget, active);
        }));
    };

    const capMessageImports = sheets => {
        let remaining = MAX_IMPORTED_CHARS_PER_MESSAGE;
        const visit = sheet => {
            // Apply the size limit in source order, independent of which fetch finishes first.
            for (const rule of sheet.rules) {
                const child = sheet.imports.get(rule);
                if (!child) continue;
                if (child.chars > remaining) sheet.imports.delete(rule);
                else {
                    remaining -= child.chars;
                    visit(child);
                }
            }
        };
        sheets.forEach(visit);
    };

    // CSSOM parses the rule grammar. Split only top-level commas in serialized selector lists.
    const splitCssList = (text) => {
        const parts = [];
        let start = 0, depth = 0, quote = '';
        for (let i = 0; i < text.length; i += 1) {
            const ch = text[i];
            if (ch === '\\') { i += 1; continue; }
            if (quote) { if (ch === quote) quote = ''; continue; }
            if (ch === '"' || ch === "'") { quote = ch; continue; }
            if (ch === '(' || ch === '[') depth += 1;
            if (ch === ')' || ch === ']') depth -= 1;
            if (ch === ',' && depth === 0) { parts.push(text.slice(start, i).trim()); start = i + 1; }
        }
        parts.push(text.slice(start).trim());
        return parts;
    };

    const splitLeadingCompound = selector => {
        let depth = 0, quote = '';
        for (let i = 0; i < selector.length; i += 1) {
            const ch = selector[i];
            if (ch === '\\') { i += 1; continue; }
            if (quote) { if (ch === quote) quote = ''; continue; }
            if (ch === '"' || ch === "'") { quote = ch; continue; }
            if (ch === '(' || ch === '[') depth += 1;
            else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
            else if (depth === 0 && /[\s>+~]/.test(ch)) return [selector.slice(0, i), selector.slice(i)];
        }
        return [selector, ''];
    };
    const splitPseudoElement = compound => {
        const match = compound.match(/(::[a-zA-Z0-9_-]+(?:\([^)]*\))?|:before|:after|:first-line|:first-letter)$/i);
        return match ? [compound.slice(0, match.index), match[0]] : [compound, ''];
    };
    const localRootClass = 'rphub-inline-css-root';
    const messageShellLead = /^(?:\.centered-message-shell|\.message-content-wrapper|\.msg-bubble-glass|\[data-role=(?:"(?:assistant|user)"|'(?:assistant|user)')\]|\[data-chat-index(?:=[^\]]*)?\])(?=$|[.#:\[])/i;
    const markdownBodyLead = /^((?:\.markdown-body)+)(?=$|[.#:\[])/;
    const leadingRoot = /^(?:(?:html\s+)?body|html|:root|:scope)(?=$|[\s.#:[>+~])/i;

    const qualifiedDocumentRoot = /^(?:html|body|:root)(?=[.#\[]|:(?!:))/i;

    const scopeFor = scope => {
        const root = '[data-rphub-css-scope="' + scope + '"]';
        const localRoot = '.' + localRootClass;
        return rawSelector => {
            const selector = rawSelector.trim();
            if (!selector) return [];
            const [head, tail] = splitLeadingCompound(selector);
            const mdMatch = head.match(markdownBodyLead);
            if (mdMatch) {
                const restHead = head.slice(mdMatch[1].length);
                const mappedPrefix = mdMatch[1].replace(/\.markdown-body/g, localRoot);
                const out = [root + ' > ' + mappedPrefix + restHead + tail];
                if (!tail) {
                    const [baseRest, pseudo] = splitPseudoElement(restHead);
                    if (pseudo) out.push(mdMatch[1] + ':has(> ' + root + ')' + baseRest + pseudo);
                }
                return out;
            }
            if (messageShellLead.test(head)) {
                // Single-message ancestors may be styled, but selectors cannot escape to siblings.
                if (/^\s*[+~]/.test(tail)) return [];
                const [headBase, headPseudo] = splitPseudoElement(head);
                return [headBase + ':has(' + root + ')' + headPseudo + tail];
            }
            if (qualifiedDocumentRoot.test(head)) {
                // Card scripts can set attributes on the real document root after the message mounts.
                // Match those conditions there and keep the styled target inside this message.
                if (/^\s*[+~]/.test(tail)) return [];
                const [condition, pseudo] = splitPseudoElement(head);
                return [condition + ' ' + root + ' > ' + localRoot + pseudo + tail];
            }
            return [root + ' ' + selector.replace(leadingRoot, localRoot)];
        };
    };

    const withMedia = (css, condition) => {
        if (!css || !condition || condition === 'all') return css;
        // Serialize a parsed media query rather than concatenating raw markup.
        try {
            const sheet = new CSSStyleSheet();
            sheet.media.mediaText = condition;
            return sheet.media.length ? '@media ' + sheet.media.mediaText + ' { ' + css + ' }' : '';
        } catch (_) { return ''; }
    };
    const safeCss = css => css.replace(/<\/style/gi, '\\3c /style');

    const localAnimationName = (scope, index) => scope + '-animation-' + index;
    const renamedAnimation = (declarations, keyframes) => {
        const value = declarations.getPropertyValue('animation-name');
        if (!value || !keyframes.size) return '';
        const names = splitCssList(value);
        const renamed = names.map(name => keyframes.get(name.replace(/^(['"])(.*)\1$/, '$2')) || name);
        return renamed.some((name, i) => name !== names[i]) ? renamed.join(', ') : '';
    };
    const rewriteInlineAnimations = (body, keyframes) => {
        if (!keyframes.size) return;
        body.querySelectorAll('[style]').forEach(el => {
            if (!el.style) return;
            const renamed = renamedAnimation(el.style, keyframes);
            if (renamed) el.style.setProperty('animation-name', renamed, el.style.getPropertyPriority('animation-name'));
        });
    };

    // The default chat size preserves the author's proportions. Fixed font metrics
    // follow the reading preference; em and % already inherit the scaled font.
    const fixedChatFontUnit = /^(?:px|rem|pt|pc|cm|mm|in|q|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))$/i;
    const typedChatMetric = /(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?([a-z]+|%)/gi;
    const scaleChatMetric = value => {
        if (!value) return '';
        const math = value.replace(/\b(?:calc|min|max|clamp)(?=\()/gi, '').replace(typedChatMetric, '0');
        // CSSOM supplied the value. Only adjust literal lengths and numeric math;
        // unresolved variables can expand to inherited values or CSS keywords.
        if (!/^[0-9.eE+*/(),\s-]+$/.test(math)) return '';
        const next = value.replace(typedChatMetric, (length, unit) => fixedChatFontUnit.test(unit)
            ? 'calc(' + length + ' * var(--rphub-chat-font-scale, 1))' : length);
        return value === next ? '' : next;
    };
    const scaledChatFontDeclarations = declarations => {
        const font = scaleChatMetric(declarations.getPropertyValue('font-size'));
        if (!font) return [];
        const line = scaleChatMetric(declarations.getPropertyValue('line-height'));
        return line ? [['font-size', font], ['line-height', line]] : [['font-size', font]];
    };
    const scaleInlineChatFonts = body => {
        let changed = false;
        for (const { style } of body.querySelectorAll('[style]')) {
            if (!style) continue;
            for (const [property, value] of scaledChatFontDeclarations(style)) {
                style.setProperty(property, value, style.getPropertyPriority(property));
                changed = true;
            }
        }
        return changed;
    };

    const compileScoped = (sheets, scope, body, recordNames) => {
        const scopeSelector = scopeFor(scope);
        const keyframes = new Map();
        const collectNames = (sheet, rules, includeImports) => {
            for (const rule of rules) {
                if (rule.type === CSSRule.KEYFRAMES_RULE) {
                    if (!keyframes.has(rule.name)) keyframes.set(rule.name, localAnimationName(scope, keyframes.size));
                } else if (isConditionalGroup(rule) || isLayerBlock(rule)) {
                    collectNames(sheet, rule.cssRules, includeImports);
                } else if (includeImports && isImport(rule)) {
                    const child = sheet.imports.get(rule);
                    if (child) collectNames(child, child.rules, true);
                }
            }
        };
        // Reserve the inline IDs first so hydration does not change existing animations.
        sheets.forEach(sheet => collectNames(sheet, sheet.rules, false));
        if (sheets.some(sheet => sheet.imports.size)) sheets.forEach(sheet => collectNames(sheet, sheet.rules, true));
        if (recordNames) recordNames([...keyframes.keys()]);
        rewriteInlineAnimations(body, keyframes);
        let copy;
        const serializeDeclarations = (declarations, base) => {
            const updates = scaledChatFontDeclarations(declarations);
            const animation = renamedAnimation(declarations, keyframes);
            if (animation) updates.push(['animation-name', animation]);
            if (base) for (const property of Array.from(declarations)) {
                const value = declarations.getPropertyValue(property);
                const rebased = rebaseCssValueUrls(value, base);
                if (rebased !== value) updates.push([property, rebased]);
            }
            if (!updates.length) return declarations.cssText;
            // Imported CSS rules are reused; never mutate them while giving a message its own names.
            copy ||= document.createElement('span').style;
            copy.cssText = declarations.cssText;
            updates.forEach(([property, value]) => copy.setProperty(property, value, declarations.getPropertyPriority(property)));
            return copy.cssText;
        };
        const scopedLayerName = (name, inLayer) => inLayer ? name : scope + '.' + name;
        const layerBlock = (name, css, inLayer) => '@layer' + (name ? ' ' + scopedLayerName(name, inLayer) : '') + ' { ' + css + ' }';
        const rewrite = (sheet, rules, inLayer = false) => Array.from(rules, rule => {
            if (rule.type === CSSRule.STYLE_RULE) {
                const selectors = splitCssList(rule.selectorText).flatMap(scopeSelector);
                return selectors.length ? selectors.join(', ') + ' { ' + serializeDeclarations(rule.style, sheet.base) + ' }' : '';
            }
            if (rule.type === CSSRule.KEYFRAMES_RULE) {
                const steps = Array.from(rule.cssRules, step => step.keyText + ' { ' + serializeDeclarations(step.style, sheet.base) + ' }');
                return '@keyframes ' + keyframes.get(rule.name) + ' { ' + steps.join(' ') + ' }';
            }
            if (isImport(rule)) {
                const child = sheet.imports.get(rule);
                const hasLayer = typeof rule.layerName === 'string';
                if (!child && !hasLayer) return '';
                // A named import establishes layer order even before its stylesheet loads or if it fails.
                let css = child ? rewrite(child, child.rules, inLayer || hasLayer) : '';
                if (hasLayer) css = layerBlock(rule.layerName, css, inLayer);
                if (rule.supportsText) css = '@supports (' + rule.supportsText + ') { ' + css + ' }';
                return withMedia(css, rule.media.mediaText);
            }
            if (isLayerBlock(rule)) return layerBlock(rule.name, rewrite(sheet, rule.cssRules, true), inLayer);
            if (isLayerStatement(rule)) {
                const names = Array.from(rule.nameList, name => scopedLayerName(name, inLayer));
                return '@layer ' + names.join(', ') + ';';
            }
            if (isConditionalGroup(rule)) {
                const prefix = rule.type === CSSRule.MEDIA_RULE ? '@media' : '@supports';
                return prefix + ' ' + rule.conditionText + ' { ' + rewrite(sheet, rule.cssRules, inLayer) + ' }';
            }
            // Full HTML frames own their stylesheets. Inline messages do not create document-wide at-rules.
            return '';
        }).join('\n');
        return safeCss(sheets.map(sheet => withMedia(rewrite(sheet, sheet.rules), sheet.media)).join('\n').trim());
    };

    const isStyleSourceList = data => Array.isArray(data) && data.length > 0
        && data.every(item => typeof item?.text === 'string' && typeof item.media === 'string');

    if (window.customElements && !customElements.get(loaderTag)) {
        customElements.define(loaderTag, class extends HTMLElement {
            #activation;
            #scope;
            #hydrated = false;

            connectedCallback() {
                // Defer until the parsers (including innerHTML) have placed this element's children.
                const activation = this.#activation = {};
                Promise.resolve().then(async () => {
                    const active = () => this.isConnected && this.#activation === activation;
                    if (!active() || this.#hydrated) return;
                    const wrapper = this.parentElement;
                    const body = wrapper?.lastElementChild;
                    const style = this.firstElementChild;
                    const encoded = this.getAttribute(stylesheetSourcesAttr);
                    if (wrapper?.getAttribute('data-rphub-css-scope') !== (this.#scope || '')
                        || !body?.classList.contains(localRootClass)
                        || style?.localName !== 'style' || !encoded || encoded.length > MAX_STYLE_SOURCE_CHARS) return;
                    const data = JSON.parse(encoded);
                    if (!isStyleSourceList(data)) return;
                    const sheets = makeSheets(data);
                    // Cached HTML can be inserted into multiple floors. Give each mount its own scope
                    // before compiling, so a newly loaded external stylesheet cannot restyle an older floor.
                    if (!this.#scope) {
                        this.#scope = newStyleScope();
                        wrapper.setAttribute('data-rphub-css-scope', this.#scope);
                        style.textContent = compileScoped(sheets, this.#scope, body);
                    }
                    const budget = { remaining: MAX_IMPORTS_PER_MESSAGE };
                    await Promise.all(sheets.map(sheet => fillImports(sheet, 0, [], budget, active)));
                    if (!active() || this.parentElement !== wrapper || wrapper.lastElementChild !== body
                        || style.parentElement !== this) return;
                    capMessageImports(sheets);
                    // Replace just this stylesheet. Never rerender the text, mounted frames or active inputs.
                    if (sheets.some(sheet => sheet.imports.size)) {
                        style.textContent = compileScoped(sheets, this.#scope, body);
                        this.#hydrated = true;
                    }
                }).catch(() => {}); // A blocked stylesheet must not affect message rendering.
            }

            disconnectedCallback() {
                this.#activation = null;
            }
        });
    }

    const INLINE_STYLE_PLAN_MIN_CHARS = 1024;
    const INLINE_STYLE_PLAN_MAX_CHARS = 64 * 1024;
    const INLINE_STYLE_PLAN_MAX_ENTRIES = 24;
    const INLINE_STYLE_PLAN_MAX_BYTES = 1024 * 1024;
    const inlineStylePlans = new Map();
    let inlineStylePlanBytes = 0;

    const inlineStylePlanKey = sources => {
        const chars = sources.reduce((total, source) => total + source.text.length + source.media.length, 0);
        if (chars < INLINE_STYLE_PLAN_MIN_CHARS || chars > INLINE_STYLE_PLAN_MAX_CHARS) return null;
        // A single unqualified sheet is common; use the exact text without serializing it.
        return sources.length === 1 && !sources[0].media ? 'single:' + sources[0].text : 'sheets:' + JSON.stringify(sources);
    };
    const getInlineStylePlan = key => {
        const plan = inlineStylePlans.get(key);
        if (plan) {
            inlineStylePlans.delete(key);
            inlineStylePlans.set(key, plan);
        }
        return plan;
    };
    const setInlineStylePlan = (key, plan, contentBytes = 0) => {
        const previous = inlineStylePlans.get(key);
        if (previous) {
            inlineStylePlanBytes -= previous.bytes;
            inlineStylePlans.delete(key);
        }
        const bytes = 192 + 2 * key.length + contentBytes;
        if (bytes > INLINE_STYLE_PLAN_MAX_BYTES / 2) return;
        while (inlineStylePlans.size >= INLINE_STYLE_PLAN_MAX_ENTRIES || inlineStylePlanBytes + bytes > INLINE_STYLE_PLAN_MAX_BYTES) {
            const [oldest, removed] = inlineStylePlans.entries().next().value;
            inlineStylePlans.delete(oldest);
            inlineStylePlanBytes -= removed.bytes;
        }
        inlineStylePlans.set(key, { ...plan, bytes });
        inlineStylePlanBytes += bytes;
    };
    const recordInlineStylePlan = (key, draft, css, scope, names) => {
        const nameBytes = names.reduce((sum, name) => sum + 48 + 2 * name.length, 0);
        if (!draft) {
            if (css.includes(scope)) setInlineStylePlan(key, { draftCss: css, scope, names },
                2 * (css.length + scope.length) + nameBytes);
            return;
        }
        // Compile the first two messages normally. If an author used the same literal as an
        // issued scope, substituting the first output will disagree with the second output.
        const parts = draft.draftCss.split(draft.scope);
        if (parts.length < 2 || parts.join(scope) !== css || draft.names.length !== names.length
            || names.some((name, i) => name !== draft.names[i])) {
            setInlineStylePlan(key, { bypass: true });
            return;
        }
        setInlineStylePlan(key, { parts, names }, 2 * draft.draftCss.length + 48 * parts.length + nameBytes);
    };

    const prepareInlineStyles = (sources, body) => {
        const key = inlineStylePlanKey(sources);
        const plan = key ? getInlineStylePlan(key) : null;
        if (plan?.parts) {
            const scope = newStyleScope();
            const keyframes = new Map(plan.names.map((name, i) => [name, localAnimationName(scope, i)]));
            rewriteInlineAnimations(body, keyframes);
            return { scope, css: plan.parts.join(scope), loadImports: false, importSources: '' };
        }
        const sheets = makeSheets(sources);
        const hasImports = sheets.some(sheet => sheet.rules.some(isImport));
        const importSources = hasImports ? JSON.stringify(sources) : '';
        const loadImports = importSources && importSources.length <= MAX_STYLE_SOURCE_CHARS && window.customElements?.get(loaderTag);
        if (loadImports) return { scope: '', css: '', loadImports, importSources };
        const scope = newStyleScope();
        const learnPlan = key && !hasImports && !plan?.bypass;
        let names;
        const css = compileScoped(sheets, scope, body, learnPlan ? value => { names = value; } : null);
        if (learnPlan) recordInlineStylePlan(key, plan, css, scope, names);
        return { scope, css, loadImports: false, importSources };
    };

    const scopeInlineMessage = (parsed, originalHtml) => {
        const scaledFonts = scaleInlineChatFonts(parsed.content);
        const styles = [...parsed.content.querySelectorAll('style')];
        if (!styles.length) return scaledFonts ? parsed.innerHTML : (originalHtml ?? parsed.innerHTML);
        const data = styles.map(style => {
            const source = { text: style.textContent, media: style.getAttribute('media') || '' };
            style.remove();
            return source;
        });
        const { scope, css, loadImports, importSources } = prepareInlineStyles(data, parsed.content);
        if (!css && !loadImports) return parsed.innerHTML;
        const wrapper = document.createElement('div');
        wrapper.setAttribute('data-rphub-css-scope', scope);
        wrapper.style.display = 'contents';
        const inner = document.createElement('div');
        inner.className = localRootClass;
        inner.append(parsed.content);
        const style = document.createElement('style');
        style.textContent = css;
        if (loadImports) {
            const loader = document.createElement(loaderTag);
            loader.hidden = true;
            loader.setAttribute(stylesheetSourcesAttr, importSources);
            loader.append(style);
            wrapper.append(loader, inner);
        } else wrapper.append(style, inner);
        return wrapper.outerHTML;
    };

    const isolateInlineMessageCss = html => {
        if (!/<style\b/i.test(html) && !(/\sstyle\s*=/i.test(html) && /\bfont(?:-size)?\s*:/i.test(html))) return html;
        const parsed = document.createElement('template');
        parsed.innerHTML = html;
        return scopeInlineMessage(parsed, html);
    };
    const needsInlineHtmlReparse = (body, role) => {
        if (role === 'assistant' && /\[M\d/.test(body.textContent)) return true;
        // The HTML parser consumes a leading line break in these elements. Preserve the old
        // round trip when skipping it would change the serialized text or template contents.
        for (const element of body.querySelectorAll('pre, textarea, listing, template, noscript')) {
            if (element.localName === 'template' || element.localName === 'noscript') return true;
            const first = element.firstChild;
            if (first?.nodeType === 3 && first.nodeValue.startsWith('\n')) return true;
        }
        return false;
    };

    const createMessageRenderer = ({
        processRegex, replaceUserPlaceholder, createExecutableHtmlIframe, marked, DOMPurify,
        getMemoryCitationLabel, getMemoryCitationVersion
    }) => {
        const renderedCache = window.RPHubUtils.createTextCache(8 * 1048576);
        const frameDetectionCache = window.RPHubUtils.createTextCache(2 * 1048576);
        let pendingDisplay = null;

        const cacheValue = (cache, key, value) => {
            cache.set(key, value);
            return value;
        };

        const clearCaches = () => {
            renderedCache.clear();
            frameDetectionCache.clear();
            pendingDisplay = null;
        };

        const applyDisplayRegex = (text, role, skipRegex) => {
            const input = role === 'assistant' ? protectCitations(text) : text;
            const replaced = replaceUserPlaceholder(input);
            const processed = skipRegex ? replaced : processRegex(replaced, { isDisplay: true, role });
            return role === 'assistant' ? restoreCitations(processed) : processed;
        };

        const takeDisplayForRender = (text, role, skipRegex) => {
            const pending = pendingDisplay;
            pendingDisplay = null;
            return pending?.text === text && pending.role === role && pending.skipRegex === skipRegex
                ? pending.result : applyDisplayRegex(text, role, skipRegex);
        };

        const contentUsesHtmlFrame = (text, role = 'assistant', skipRegex = false) => {
            if (!text) return false;
            const cacheKey = `${role}_${skipRegex}_${text}`;
            if (frameDetectionCache.has(cacheKey)) return frameDetectionCache.get(cacheKey);

            const result = applyDisplayRegex(text, role, skipRegex);
            // Share the probe's result once with its renderer, as in RP-Hub, without retaining a large chapter.
            pendingDisplay = text.length + result.length <= 512 * 1024 ? { text, role, skipRegex, result } : null;
            const trimmed = result.trim();
            let usesFrame = false;
            const codeFencePattern = /```([^\n`]*)\n?([\s\S]*?)```/g;
            let codeMatch;
            while ((codeMatch = codeFencePattern.exec(trimmed)) !== null) {
                const language = codeMatch[1];
                const content = codeMatch[2];
                if (/\b(html|xml)\b/i.test(language)
                    || /^\s*<(!doctype|html|head|body|div|span|style|script|table|img)/i.test(content)) {
                    usesFrame = true;
                    break;
                }
            }
            if (!usesFrame && !trimmed.includes('```')) {
                usesFrame = /(<!doctype html>|<html\b[^>]*>|^\s*<(style|script)\b)/i.test(trimmed);
            }
            return cacheValue(frameDetectionCache, cacheKey, usesFrame);
        };

        const cleanConfig = {
            ADD_TAGS: ['details', 'summary', 'iframe', 'svg', 'path', 'g', 'circle', 'rect', 'defs', 'linearGradient', 'stop', 'style', 'div', 'span', 'script', 'button', 'input'],
            ADD_ATTR: ['style', 'open', 'srcdoc', 'sandbox', 'frameborder', 'allow', 'allowfullscreen', 'class', 'id', 'viewBox', 'fill', 'stroke', 'stroke-width', 'd', 'stroke-linecap', 'stroke-linejoin', 'x1', 'y1', 'x2', 'y2', 'offset', 'stop-color', 'stop-opacity', 'width', 'height', 'onclick', 'type', 'value', 'checked', 'data-slash'],
            FORBID_ATTR: ['onmouseover', 'onload'],
            FORCE_BODY: true
        };

        const { normalizeNetEasePlayerFrames } = window.RPHubUiTemplateUtils;
        const sanitizeCardHtml = html => DOMPurify.sanitize(normalizeNetEasePlayerFrames(html), cleanConfig);
        const cleanFragmentConfig = { ...cleanConfig, RETURN_DOM_FRAGMENT: true };
        const sanitizeMarkdown = text => sanitizeCardHtml(marked.parse(text));
        const markdownOnlyRenderer = new marked.Renderer();
        markdownOnlyRenderer.html = token => String(typeof token === 'string' ? token : token.text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const createIframe = (html) => createExecutableHtmlIframe(html, 'border-t border-gray-200 shadow-sm');

        const replaceHtmlCodeBlocks = (documentNode) => {
            let modified = false;
            documentNode.querySelectorAll('pre code').forEach(block => {
                const rawHtml = block.textContent;
                const hasHtmlLanguage = block.classList.contains('language-html') || block.classList.contains('language-xml');
                const looksLikeHtml = /^\s*<(!doctype|html|head|body|div|span|style|script|table|img)/i.test(rawHtml);
                if (!hasHtmlLanguage && !looksLikeHtml) return;
                const pre = block.parentElement;
                if (!pre?.parentNode) return;
                pre.parentNode.replaceChild(createIframe(rawHtml), pre);
                modified = true;
            });
            return modified;
        };

        const replaceEscapedHtmlParagraphs = (documentNode) => {
            let modified = false;
            documentNode.querySelectorAll('p').forEach(paragraph => {
                if (!/^\s*(?:<|&lt;)/i.test(paragraph.innerHTML)) return;
                const rawHtml = paragraph.textContent;
                if (!/^\s*<(!doctype|html|head|body|div|span|style|script|table|img)/i.test(rawHtml)) return;
                if (!paragraph.parentNode) return;
                paragraph.parentNode.replaceChild(createIframe(rawHtml), paragraph);
                modified = true;
            });
            return modified;
        };

        const replaceScriptedPanels = (documentNode) => {
            let modified = false;
            documentNode.querySelectorAll('div[style*="position"], div[style*="background"], div[class*="panel"]').forEach(panel => {
                if (!panel.querySelector('script') || !panel.parentNode) return;
                panel.parentNode.replaceChild(createIframe(panel.outerHTML), panel);
                modified = true;
            });
            return modified;
        };

        // 正文里的记忆引用 [M12]：编号变成可点的小角标，并给它前面那句话加下划线。
        // 往回找到句末标点、上一处引用或段落开头为止；跨格式的长句只会划到能可靠切开的位置。
        const MEMORY_CITATION_PATTERN = /((?:\[M\d{1,6}\])+)/;
        // 引号里的句末标点后面紧跟“她说”之类的叙述时不算断句，整句一起划线。
        const SENTENCE_END_PATTERN = /[。！？!?…]+(?![。！？!?…])(?:[”’」』"']+(?=$|[\s“‘「『"'])|(?![”’」』"']))\s*|\n+/g;
        const TRAILING_PUNCTUATION_PATTERN = /[\s。！？!?…，,；;：:”’」』）)"']+$/;
        const underlineCitedSentence = (cite) => {
            const nodes = [];
            let following = '';
            for (let node = cite.previousSibling; node; node = node.previousSibling) {
                if (node.nodeType === 1 && node.matches('.memory-cite, .memory-cite-text, br, img, iframe')) break;
                const text = node.textContent;
                // 句子自己的句末标点紧挨着引用，不能当成上一句的结尾；带上后面已划进来的文字一起判断，
                // 正则给引语单独加了样式时，问号和标签外的引号、叙述仍连成一句。
                const body = nodes.length ? text : text.replace(TRAILING_PUNCTUATION_PATTERN, '');
                let boundary = -1;
                for (const match of (body + following).matchAll(SENTENCE_END_PATTERN)) {
                    if (match.index < body.length) boundary = Math.min(match.index + match[0].length, body.length);
                }
                if (boundary < 0) {
                    nodes.unshift(node);
                    following = text + following;
                    continue;
                }
                if (node.nodeType === 3 && boundary < text.length) nodes.unshift(node.splitText(boundary));
                else if (node.nodeType === 1 && !nodes.length) nodes.unshift(node);
                break;
            }
            if (!nodes.some(node => node.textContent.trim())) return;
            const span = cite.ownerDocument.createElement('span');
            span.className = 'memory-cite-text';
            span.dataset.memoryNos = cite.dataset.memoryNos;
            nodes[0].before(span);
            span.append(...nodes);
        };
        const decorateMemoryCitations = (documentNode) => {
            const textNodes = [];
            const walker = documentNode.createTreeWalker(documentNode.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                if (MEMORY_CITATION_PATTERN.test(node.nodeValue) && !node.parentElement?.closest('pre:not(.sv-prose), code, a, button, script, style, textarea')) textNodes.push(node);
            }
            textNodes.forEach(node => {
                const fragment = documentNode.createDocumentFragment();
                node.nodeValue.split(MEMORY_CITATION_PATTERN).forEach((part, index) => {
                    if (index % 2 === 0) {
                        if (part) fragment.append(part);
                        return;
                    }
                    const numbers = part.match(/\d+/g);
                    const cite = documentNode.createElement('button');
                    cite.type = 'button';
                    cite.className = 'memory-cite';
                    cite.dataset.memoryNos = numbers.join(',');
                    // 角标显示记忆对应的轮次：单轮如 3，合并总结如 1-5；找不到的记忆显示问号。
                    const labels = numbers.map(no => getMemoryCitationLabel(Number(no)) || '?');
                    cite.setAttribute('aria-label', `查看判断依据：第 ${labels.join('、')} 轮`);
                    cite.textContent = labels.join(',');
                    fragment.append(cite);
                });
                node.replaceWith(fragment);
            });
            documentNode.querySelectorAll('.memory-cite').forEach(underlineCitedSentence);
            return textNodes.length > 0;
        };
        // 以 HTML 开头的回复不经过 Markdown，正文文字直接挂在最外层；消息容器会把最外层的每个子元素排成单独一块，
        // 所以把带引用的那段行内内容包进段落，角标才会跟在句末。
        const BLOCK_TAG_PATTERN = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DETAILS|DIV|DL|FIELDSET|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|IFRAME|LI|MAIN|NAV|OL|P|PRE|SCRIPT|SECTION|STYLE|TABLE|UL)$/;
        const wrapLooseCitationText = (documentNode) => {
            const body = documentNode.body;
            const isInline = node => node && (node.nodeType === 3 || (node.nodeType === 1 && !BLOCK_TAG_PATTERN.test(node.tagName)));
            [...body.childNodes].forEach(node => {
                if (node.parentNode !== body || node.nodeType !== 3 || !MEMORY_CITATION_PATTERN.test(node.nodeValue)) return;
                let start = node;
                let end = node;
                while (isInline(start.previousSibling)) start = start.previousSibling;
                while (isInline(end.nextSibling)) end = end.nextSibling;
                const paragraph = documentNode.createElement('p');
                start.before(paragraph);
                for (let current = start, next; current; current = next) {
                    next = current === end ? null : current.nextSibling;
                    paragraph.append(current);
                }
            });
        };
        // 正则替换成 HTML、或本身以 HTML 开头的回复走单独的渲染分支，也要补上记忆引用。
        const decorateHtml = (html, role) => {
            if (role !== 'assistant' || !/\[M\d/.test(html)) return html;
            const documentNode = new DOMParser().parseFromString(html, 'text/html');
            wrapLooseCitationText(documentNode);
            if (!decorateMemoryCitations(documentNode)) return html;
            // [2.9.195] DOMParser 会把正文顶层的 <style> 移到 head；只取 body 会让
            // 正则生成的 .hjz-page / .hjz-dialog 等样式整段消失。带记忆引用的消息
            // 必然走这里，所以旧聊天一导入就变成无样式纯文本。把 head 的样式按原顺序
            // 拼回 body 前，嵌套在正文里的 style 仍只保留一份。
            const headStyles = [...documentNode.head.querySelectorAll('style')]
                .map(node => node.outerHTML).join('');
            return headStyles + documentNode.body.innerHTML;
        };
        // 美化正则可能会改写方括号（例如把 [状态] 变成标签），先把引用换成正则碰不到的占位符，替换完再还原。
        const protectCitations = text => text.replace(/\[M(\d{1,6})\]/g, '\uE000M$1\uE001');
        const restoreCitations = text => text.replace(/\uE000M(\d{1,6})\uE001/g, '[M$1]');

        const renderMarkdown = (text, role = 'assistant', skipRegex = false, allowHtml = true) => {
            if (!text) return '';
            // 记忆的轮次会随删改楼层变化，带引用的回复按当前对照表缓存，轮次变了角标跟着更新。
            const citationVersion = role === 'assistant' && text.includes('[M') ? getMemoryCitationVersion() : '';
            const cacheKey = `${role}_${skipRegex}_${allowHtml}_${citationVersion}_${text}`;
            if (renderedCache.has(cacheKey)) return renderedCache.get(cacheKey);

            let processed = takeDisplayForRender(text, role, skipRegex);
            if (!allowHtml) {
                const html = DOMPurify.sanitize(marked.parse(processed, { renderer: markdownOnlyRenderer }));
                return cacheValue(renderedCache, cacheKey, decorateHtml(html, role));
            }
            const trimmed = processed.trim();
            const htmlMatch = trimmed.match(/(<!doctype html>|<html\b[^>]*>)/i);

            if (htmlMatch && !trimmed.includes('```')) {
                const startIndex = htmlMatch.index;
                const closeTag = '</html>';
                const closeIndex = trimmed.toLowerCase().lastIndexOf(closeTag);
                const hasCloseTag = closeIndex !== -1 && closeIndex > startIndex;
                const endIndex = hasCloseTag ? closeIndex + closeTag.length : trimmed.length;
                const htmlContent = trimmed.substring(startIndex, endIndex);
                const preText = trimmed.substring(0, startIndex);
                const postText = hasCloseTag ? trimmed.substring(endIndex) : '';
                const container = document.createElement('div');
                container.className = 'html-card-container';
                container.style.margin = '0';
                container.style.paddingBottom = '0';
                container.style.marginBottom = '-1px';
                container.appendChild(createIframe(htmlContent));
                const result = [
                    preText.trim() ? isolateInlineMessageCss(decorateHtml(sanitizeMarkdown(preText), role)) : '',
                    container.outerHTML,
                    postText.trim() ? isolateInlineMessageCss(decorateHtml(sanitizeMarkdown(postText), role)) : ''
                ].join('');
                return cacheValue(renderedCache, cacheKey, result);
            }

            if (/^\s*<(div|table|section|article|aside|header|footer|style|script)/i.test(trimmed)
                && !trimmed.includes('```')) {
                const normalized = normalizeNetEasePlayerFrames(processed);
                // Keep the sanitized fragment inert and use the same isolation path for every
                // styled reply. Reparse only for markup whose serialization affects the result.
                if (/<style\b/i.test(processed)) {
                    const fragment = DOMPurify.sanitize(normalized, cleanFragmentConfig);
                    if (fragment?.nodeType === 11) {
                        const parsed = document.createElement('template');
                        parsed.content.append(fragment);
                        const html = needsInlineHtmlReparse(parsed.content, role)
                            ? isolateInlineMessageCss(decorateHtml(parsed.innerHTML, role))
                            : scopeInlineMessage(parsed);
                        return cacheValue(renderedCache, cacheKey, html);
                    }
                }
                const html = decorateHtml(DOMPurify.sanitize(normalized, cleanConfig), role);
                return cacheValue(renderedCache, cacheKey, isolateInlineMessageCss(html));
            }

            const lowerTrimmed = trimmed.toLowerCase();
            if (lowerTrimmed.includes('<html') || lowerTrimmed.includes('<!doctype')) {
                processed = processed
                    .replace(/<!DOCTYPE html>/gi, '')
                    .replace(/<\/?html[^>]*>/gi, '')
                    .replace(/<\/?head[^>]*>/gi, '')
                    .replace(/<\/?body[^>]*>/gi, '');
            }

            const html = sanitizeMarkdown(processed);
            try {
                const documentNode = new DOMParser().parseFromString(html, 'text/html');
                const codeBlocksChanged = replaceHtmlCodeBlocks(documentNode);
                const paragraphsChanged = replaceEscapedHtmlParagraphs(documentNode);
                const panelsChanged = replaceScriptedPanels(documentNode);
                const citationsChanged = role === 'assistant' && decorateMemoryCitations(documentNode);
                const modified = codeBlocksChanged || paragraphsChanged || panelsChanged || citationsChanged;
                if (modified) {
                    const headStyles = [...documentNode.head.querySelectorAll('style')].map(node => node.outerHTML).join('');
                    return cacheValue(renderedCache, cacheKey, isolateInlineMessageCss(headStyles + documentNode.body.innerHTML));
                }
            } catch (error) {
                console.error('Error rendering HTML preview:', error);
            }
            return cacheValue(renderedCache, cacheKey, isolateInlineMessageCss(html));
        };

        return { clearCaches, contentUsesHtmlFrame, decorateMemoryCitations, renderMarkdown };
    };

    window.RPHubMessageRenderer = Object.freeze({ createMessageRenderer });
})();

// --- Application composables ---
(function () {
    const { computed, reactive, ref, watch } = Vue;

    const useTokenUsage = ({
        pageSize,
        cloneForStorage,
        confirm,
        ensureStorage,
        generateUUID,
        getApiKey,
        getApiUrl,
        getTokenUsageLimit,
        normalizeApiUsage,
        saveStoredValue,
        toast
    }) => {
        const tokenUsageHistory = ref([]);
        const tokenUsagePage = ref(1);
        const tokenUsageFilter = ref('all');
        const tokenUsageTimeFilter = ref('all');
        const showTokenUsageTimeFilter = ref(false);
        const tokenUsageTimeFilterOptions = Object.freeze([
            { value: 'all', label: '全部' },
            { value: '24h', label: '24小时' },
            { value: '7d', label: '7天' },
            { value: '30d', label: '30天' }
        ]);
        const tokenUsageTimeRanges = Object.freeze({
            '24h': 24 * 60 * 60 * 1000,
            '7d': 7 * 24 * 60 * 60 * 1000,
            '30d': 30 * 24 * 60 * 60 * 1000
        });
        const tokenUsageTimeFilterLabel = computed(() => (
            tokenUsageTimeFilterOptions.find(option => option.value === tokenUsageTimeFilter.value)?.label || '全部'
        ));
        const getTokenUsageCategory = (type) => {
            if (['summary', 'embedding'].includes(type)) return 'memory';
            if (type === 'ui_template') return 'variables';
            if (type === 'album_vision') return 'album_vision';
            return 'chat';
        };
        const filteredTokenUsageHistory = computed(() => {
            const timeRange = tokenUsageTimeRanges[tokenUsageTimeFilter.value];
            const cutoff = timeRange ? Date.now() - timeRange : 0;
            return tokenUsageHistory.value.filter(record => {
                const matchesType = tokenUsageFilter.value === 'all'
                    || getTokenUsageCategory(record.type) === tokenUsageFilter.value;
                if (!matchesType || !timeRange) return matchesType;
                const timestamp = Number(record.timestamp);
                return Number.isFinite(timestamp) && timestamp >= cutoff;
            });
        });
        const getUncachedInputTokens = (record) => {
            if (!Number.isFinite(record?.inputTokens)) return null;
            const cached = Number.isFinite(record.cacheReadTokens) ? record.cacheReadTokens : 0;
            return Math.max(0, record.inputTokens - cached);
        };
        const tokenUsageStats = computed(() => filteredTokenUsageHistory.value.reduce((stats, record) => {
            const inputTokens = getUncachedInputTokens(record);
            if (inputTokens !== null) {
                stats.inputTokens += inputTokens;
                stats.inputTokensReports++;
            }
            ['outputTokens', 'cacheReadTokens'].forEach(key => {
                if (!Number.isFinite(record[key])) return;
                stats[key] += record[key];
                stats[`${key}Reports`]++;
            });
            return stats;
        }, {
            inputTokens: 0,
            inputTokensReports: 0,
            outputTokens: 0,
            outputTokensReports: 0,
            cacheReadTokens: 0,
            cacheReadTokensReports: 0
        }));
        const tokenUsagePageCount = computed(() => Math.max(
            1,
            Math.ceil(filteredTokenUsageHistory.value.length / pageSize)
        ));
        const displayedTokenUsageHistory = computed(() => {
            const start = (tokenUsagePage.value - 1) * pageSize;
            return filteredTokenUsageHistory.value.slice(start, start + pageSize);
        });
        const latestMainTokenUsage = computed(() => tokenUsageHistory.value.find(
            record => record.type === 'chat' || record.type === 'tool_continuation'
        ) || null);
        const formatLatestTokenCount = value => {
            const count = Number(value || 0);
            if (count <= 0) return '0.00w';
            return `${Math.max(0.01, count / 10000).toFixed(2)}w`;
        };

        let saveQueue = Promise.resolve();
        const saveTokenUsageHistoryNow = () => {
            const snapshot = cloneForStorage(tokenUsageHistory.value);
            const saveTask = async () => {
                await ensureStorage();
                await saveStoredValue('token_usage_history', snapshot, { clone: false });
            };
            saveQueue = saveQueue.then(saveTask, saveTask);
            return saveQueue;
        };
        const fetchLatestQuota = async (record, apiKey) => {
            try {
                const getLogKey = log => String(log?.request_id || [log?.created_at, log?.model_name, log?.prompt_tokens, log?.completion_tokens].join('|'));
                for (const delay of [500, 5000]) {
                    await new Promise(resolve => setTimeout(resolve, delay));
                    const apiRoot = record.apiUrl
                        .replace(/\/+$/, '')
                        .replace(/\/(?:chat\/completions|models|embeddings)$/i, '')
                        .replace(/\/v1$/i, '');
                    const response = await fetch(`${apiRoot}/api/log/token`, {
                        headers: { Authorization: `Bearer ${apiKey}` }
                    });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const payload = await response.json();
                    const logs = Array.isArray(payload?.data) ? payload.data : (payload?.data?.items || []);
                    const claimedLogs = new Set(tokenUsageHistory.value.map(item => item.usageLogKey).filter(Boolean));
                    const log = logs.filter(item => !claimedLogs.has(getLogKey(item))
                        && Number(item?.type) === 2
                        && String(item?.model_name || '') === record.model
                        && Math.abs(Number(item?.created_at) * 1000 - record.timestamp) < 120000
                        && (!Number.isFinite(record.inputTokens) || Number(item?.prompt_tokens) === record.inputTokens)
                        && (!Number.isFinite(record.outputTokens) || Number(item?.completion_tokens) === record.outputTokens))
                        .sort((a, b) => Math.abs(Number(a.created_at) * 1000 - record.timestamp) - Math.abs(Number(b.created_at) * 1000 - record.timestamp))[0];
                    if (!log || !Number.isFinite(Number(log.quota))) continue;
                    record.actualQuota = Number(log.quota);
                    record.usageGroup = String(log.group || '');
                    record.usageLogKey = getLogKey(log);
                    saveTokenUsageHistoryNow().catch(error => console.error('Token usage history save failed:', error));
                    return;
                }
            } catch (error) {
                console.warn('New API usage log fetch failed:', error);
            }
        };
        const recordApiUsage = (usage, meta = {}) => {
            const record = reactive({
                id: generateUUID(),
                timestamp: Date.now(),
                type: meta.type || 'chat',
                model: String(meta.model || ''),
                apiUrl: String(meta.apiUrl ?? getApiUrl() ?? ''),
                isStream: meta.isStream === true,
                durationMs: Number.isFinite(meta.durationMs) ? Math.max(0, meta.durationMs) : null,
                outputCharacters: Number.isFinite(meta.outputCharacters) ? Math.max(0, meta.outputCharacters) : null,
                ...normalizeApiUsage(usage)
            });
            tokenUsageHistory.value.unshift(record);
            const usageLimit = Math.max(1, Number(getTokenUsageLimit?.() || 0) || 1000);
            if (tokenUsageHistory.value.length > usageLimit) {
                tokenUsageHistory.value = tokenUsageHistory.value.slice(0, usageLimit);
            }
            const apiKey = String((meta.apiKey !== undefined ? meta.apiKey : getApiKey?.()) || '').trim();
            const hasMeasuredTokens = record.reported === true
                || Number.isFinite(record.inputTokens)
                || Number.isFinite(record.outputTokens);
            if (record.apiUrl && apiKey && hasMeasuredTokens && meta.cached !== true) {
                fetchLatestQuota(record, apiKey);
            }
            saveTokenUsageHistoryNow().catch(error => console.error('Token usage history save failed:', error));
        };
        const clearTokenUsageHistory = () => {
            confirm('确定要清空全部 Token 用量记录吗？此操作无法撤销。', async () => {
                tokenUsageHistory.value = [];
                tokenUsagePage.value = 1;
                await saveTokenUsageHistoryNow();
                toast('Token 用量记录已清空', 'success');
            });
        };

        watch([tokenUsageFilter, tokenUsageTimeFilter], () => { tokenUsagePage.value = 1; });
        watch(tokenUsagePageCount, count => { tokenUsagePage.value = Math.min(tokenUsagePage.value, count); });

        return {
            clearTokenUsageHistory,
            displayedTokenUsageHistory,
            filteredTokenUsageHistory,
            formatLatestTokenCount,
            formatTokenAggregate: (value, reports) => {
                if (reports <= 0 || value <= 0) return '0';
                if (value >= 1e9) return `${Number((value / 1e9).toFixed(2))}B`;
                if (value >= 1e6) return `${Number((value / 1e6).toFixed(2))}M`;
                return value.toLocaleString();
            },
            formatTokenCount: (value) => Number.isFinite(value) ? value.toLocaleString() : '0',
            formatTokenUsageTime: (timestamp) => {
                const date = new Date(timestamp);
                const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
                return date.toLocaleString('zh-CN', { year, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
            },
            getTokenUsageCategory,
            getUncachedInputTokens,
            latestMainTokenUsage,
            recordApiUsage,
            showTokenUsageTimeFilter,
            tokenUsageFilter,
            tokenUsageHistory,
            tokenUsagePage,
            tokenUsagePageCount,
            tokenUsageStats,
            tokenUsageTimeFilter,
            tokenUsageTimeFilterLabel,
            tokenUsageTimeFilterOptions
        };
    };

    window.RPHubComposables = Object.freeze({ useTokenUsage });
})();

// --- Image saving: hold generated images; retain native buttons for other content. ---
(function () {
    const STYLE_ID = 'rphub-image-save-style';
    const BTN_CLASS = 'rphub-image-save-btn';
    const WRAP_CLASS = 'rphub-image-save-wrap';
    const ATTACHED_FLAG = '__rphubSaveAttached';

    if (window.__RPHubImageSaveInstalled) return;
    window.__RPHubImageSaveInstalled = true;

    const isNativeApp = () => {
        try {
            return !!(window.AndroidBridge
                && typeof window.AndroidBridge.isNativeApp === 'function'
                && window.AndroidBridge.isNativeApp());
        } catch (error) {
            return false;
        }
    };

    const injectStyle = () => {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '.' + WRAP_CLASS + '{position:absolute;top:6px;right:6px;z-index:20;pointer-events:auto;}',
            '.' + BTN_CLASS + '{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;',
            'padding:0;border:0;border-radius:9999px;background:rgba(15,23,42,.52);color:#fff;cursor:pointer;',
            'box-shadow:0 2px 8px rgba(15,23,42,.28);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);',
            'transition:background .12s ease,transform .12s ease,box-shadow .12s ease;',
            'touch-action:manipulation;-webkit-tap-highlight-color:transparent;}',
            '.' + BTN_CLASS + ' svg{width:18px;height:18px;display:block;}',
            '.' + BTN_CLASS + ':active,' + '.' + BTN_CLASS + '.rphub-btn-pressed{',
            'background:rgba(244,63,94,.92)!important;transform:scale(.92)!important;',
            'box-shadow:0 0 0 3px rgba(244,63,94,.28)!important;}'
        ].join('');
        (document.head || document.documentElement).appendChild(style);
    };

    const guessName = image => {
        const source = String(image.currentSrc || image.src || '');
        let name = '';
        try {
            const parsed = new URL(source, location.href);
            const last = parsed.pathname.split('/').filter(Boolean).pop();
            if (last && last.indexOf('.') > 0) name = decodeURIComponent(last);
        } catch (error) {
        }
        if (!/\.(png|jpe?g|webp|gif|bmp)$/i.test(name)) name += '.png';
        // 相册里同名文件累计到 33 个后，MediaStore 会直接抛
        // "Failed to build unique file: <路径>" 而保存失败 —— 同一张图反复保存、
        // 或站点给的图片地址末段没有扩展名（如 /api/jobs/xxx/content）都会撞上，
        // 因为那时所有图片都叫同一个名字。这里固定追加到秒的时间戳来保证唯一。
        let base = name.replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 60);
        if (!base) base = 'rphub-image';
        const ext = (/\.(png|jpe?g|webp|gif|bmp)$/i.exec(name) || ['.png'])[0].toLowerCase();
        const now = new Date();
        const pad = value => (value < 10 ? '0' + value : '' + value);
        const stamp = '' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate())
            + '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
        return base + '_' + stamp + ext;
    };

    const guessMime = image => {
        const source = String(image.currentSrc || image.src || '');
        const match = /^data:(image\/[a-z0-9.+-]+)/i.exec(source);
        if (match) return match[1];
        if (/\.jpe?g$/i.test(source)) return 'image/jpeg';
        if (/\.webp$/i.test(source)) return 'image/webp';
        if (/\.gif$/i.test(source)) return 'image/gif';
        if (/\.bmp$/i.test(source)) return 'image/bmp';
        return 'image/png';
    };

    const notifyImageSave = (message, type = 'error') => {
        if (typeof window.toast === 'function') {
            window.toast(message, type);
            return;
        }
        window.dispatchEvent(new CustomEvent('rp:notice', { detail: { message, type } }));
    };

    const saveImage = image => {
        const bridge = window.AndroidBridge;
        if (!bridge) {
            if (window.RPImageDownload) {
                window.RPImageDownload.run(image, { name: guessName(image).replace(/\.[^.]+$/, '') }).catch(() => {});
                return;
            }
            notifyImageSave('当前环境不支持保存到相册', 'error');
            return;
        }
        const source = String(image.currentSrc || image.src || '');
        const name = guessName(image);
        const mime = guessMime(image);
        if (source.startsWith('data:image/')) {
            if (typeof bridge.saveImageToGallery !== 'function') {
                notifyImageSave('当前版本不支持保存该图片', 'error');
                return;
            }
            bridge.saveImageToGallery(source.split(',')[1] || '', name, mime);
            return;
        }
        if (window.RPImageDownload) {
            window.RPImageDownload.run(image, { name: name.replace(/\.[^.]+$/, '') }).catch(() => {});
            return;
        }
        if (!/^https?:/i.test(source)) {
            notifyImageSave('图片地址不受支持', 'error');
            return;
        }
        if (typeof bridge.saveImageFromUrl === 'function') {
            bridge.saveImageFromUrl(source, name, mime);
            return;
        }
        notifyImageSave('当前版本不支持保存网络图片', 'error');
    };

    const isSaveableImage = image => {
        return window.RPImagePolicy?.isContentImage(image)
            && image.complete && image.naturalWidth > 0;
    };
    const generatedImage = target => {
        const image = target?.closest?.('.generated-image-card img');
        return image && isSaveableImage(image)
            && !image.closest('.is-generating, .is-rerolling, .is-generation-error') ? image : null;
    };
    let press = null, heldImage = null;
    const cancelHold = () => {
        clearTimeout(press?.timer);
        press = null;
    };
    document.addEventListener('pointerdown', event => {
        cancelHold();
        heldImage = null;
        const image = generatedImage(event.target);
        if (!image || event.button !== 0 || !event.isPrimary) return;
        press = { id: event.pointerId, x: event.clientX, y: event.clientY,
            timer: setTimeout(() => {
                if (!image.isConnected || !generatedImage(image)) return cancelHold();
                heldImage = image;
                window.RPImageDownload.request(image);
            }, 500) };
    }, { passive: true });
    document.addEventListener('pointermove', event => {
        if (press && event.pointerId === press.id
            && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelHold();
    }, { passive: true });
    ['pointerup', 'pointercancel', 'scroll'].forEach(type => document.addEventListener(type, cancelHold, true));
    window.addEventListener('blur', cancelHold);
    document.addEventListener('visibilitychange', cancelHold);
    document.addEventListener('contextmenu', event => {
        if (generatedImage(event.target)) event.preventDefault();
    });
    document.addEventListener('click', event => {
        if (heldImage && event.target === heldImage) {
            event.preventDefault();
            event.stopPropagation();
            heldImage = null;
        }
    }, true);
    document.addEventListener('keydown', event => {
        const image = generatedImage(event.target);
        if (image && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            window.RPImageDownload.request(image);
        }
    });

    const pressFeedback = button => {
        button.classList.add('rphub-btn-pressed');
        try {
            if (navigator.vibrate) navigator.vibrate(10);
        } catch (error) {
        }
        setTimeout(() => button.classList.remove('rphub-btn-pressed'), 340);
    };

    const makeButton = image => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = BTN_CLASS;
        button.setAttribute('aria-label', '保存到相册');
        button.setAttribute('title', '保存到相册');
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">'
            + '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14"/></svg>';
        let firedAt = 0;
        const run = event => {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            const now = Date.now();
            if (now - firedAt < 500) return;
            firedAt = now;
            if (!isSaveableImage(image)) return;
            pressFeedback(button);
            saveImage(image);
        };
        button.addEventListener('pointerdown', run);
        button.addEventListener('click', run);
        button.addEventListener('touchend', run, { passive: false });
        return button;
    };

    const attachButton = image => {
        if (image.closest('.generated-image-card')) {
            image[ATTACHED_FLAG]?.remove();
            image[ATTACHED_FLAG] = null;
            image.parentElement.querySelector('.' + WRAP_CLASS)?.remove();
            image.draggable = false;
            if (isSaveableImage(image)) {
                image.tabIndex = 0;
                image.setAttribute('role', 'button');
                image.setAttribute('aria-label', '图片操作');
                image.setAttribute('aria-haspopup', 'dialog');
            } else {
                ['tabindex', 'role', 'aria-label', 'aria-haspopup'].forEach(name => image.removeAttribute(name));
            }
            return;
        }
        if (!isNativeApp()) return;
        const previous = image[ATTACHED_FLAG];
        if (previous && (!isSaveableImage(image) || previous.parentElement !== image.parentElement)) {
            const anchor = previous.parentElement;
            previous.remove();
            image[ATTACHED_FLAG] = null;
            if (anchor?.dataset.rphubSavePos && !anchor.querySelector('.' + WRAP_CLASS)) {
                anchor.style.removeProperty('position');
                delete anchor.dataset.rphubSavePos;
            }
        }
        if (!isSaveableImage(image) || image[ATTACHED_FLAG]) return;
        const parent = image.parentElement;
        if (!parent) return;

        // Ensure the image container can anchor the absolute-positioned button.
        let anchor = parent;
        const parentStyle = window.getComputedStyle(parent);
        if (parentStyle.position === 'static') {
            parent.dataset.rphubSavePos = '1';
            parent.style.position = 'relative';
            anchor = parent;
        }

        const wrap = document.createElement('span');
        wrap.className = WRAP_CLASS;
        image[ATTACHED_FLAG] = wrap;
        wrap.appendChild(makeButton(image));
        anchor.appendChild(wrap);
    };

    const scan = root => {
        const scope = root && root.querySelectorAll ? root : document;
        scope.querySelectorAll('img').forEach(attachButton);
        if (root && root.tagName === 'IMG') attachButton(root);
    };

    injectStyle();
    const init = () => {
        scan(document);
        document.addEventListener('load', event => {
            if (event.target.tagName === 'IMG') attachButton(event.target);
        }, true);
        try {
            const pendingRoots = new Set();
            let scanTimer = null;
            const flushScan = () => {
                scanTimer = null;
                const roots = Array.from(pendingRoots);
                pendingRoots.clear();
                roots.forEach(node => { if (node && node.isConnected) scan(node); });
            };
            const observer = new MutationObserver(records => {
                records.forEach(record => {
                    if (record.type === 'attributes') {
                        if (record.target && record.target.tagName === 'IMG') pendingRoots.add(record.target);
                        return;
                    }
                    record.addedNodes.forEach(node => {
                        if (node.nodeType === Node.ELEMENT_NODE) pendingRoots.add(node);
                    });
                });
                if (pendingRoots.size && !scanTimer) scanTimer = setTimeout(flushScan, 200);
            });
            observer.observe(document.body, { childList: true, subtree: true, attributes: true,
                attributeFilter: ['src', 'srcset', 'data-rphub-no-save', 'data-rphub-save-skip'] });
        } catch (error) {
        }
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    console.log('[RP-Hub] image save interactions installed');
})();
// --- Sidebar watermark (cumulative left-to-right fade in/out) ---
(function () {
    const STYLE_ID = 'rphub-sidebar-watermark-style';
    const CHARS = Array.from('红花玲🌹🔔 /⚡');
    const CHAR_MS = 200;   // per-character stagger
    const FADE_MS = 340;   // opacity transition duration per character
    const HOLD_MS = 420;   // fully visible hold
    const EXIT_START_MS = 120;

    if (window.__RPHubSidebarWatermarkInstalled) return;
    window.__RPHubSidebarWatermarkInstalled = true;

    const injectStyle = () => {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            '.sidebar-watermark-seq{position:relative;display:block;height:1.7em;line-height:1.7em;',
            'white-space:nowrap;letter-spacing:.18em;text-align:center;overflow:visible;}',
            '.sidebar-watermark-seq > span{display:inline-block;opacity:0;',
            'transform:translateY(3px);transition:opacity ' + FADE_MS + 'ms ease, transform ' + FADE_MS + 'ms ease;}',
            '.sidebar-watermark-seq > span.rphub-wm-on{opacity:1;transform:translateY(0);}',
            '.sidebar-watermark-seq > span.rphub-wm-out{opacity:0;transform:translateY(-3px);}',
            '.sidebar-watermark-seq.rphub-wm-static > span{transition:none !important;}'
        ].join('');
        (document.head || document.documentElement).appendChild(style);
    };

    const buildSequence = container => {
        if (!container || container.__rphubSeqReady) return container;
        container.__rphubSeqReady = true;
        container.textContent = '';
        container.__rphubSpans = CHARS.map(char => {
            const span = document.createElement('span');
            span.textContent = char;
            container.appendChild(span);
            return span;
        });
        return container;
    };

    const clearTimers = container => {
        if (container.__rphubTimers) {
            container.__rphubTimers.forEach(t => clearTimeout(t));
        }
        container.__rphubTimers = [];
    };

    const later = (container, fn, delay) => {
        const t = setTimeout(fn, delay);
        container.__rphubTimers.push(t);
        return t;
    };

    const playSequence = container => {
        const spans = container.__rphubSpans;
        if (!spans || !spans.length) return;
        clearTimers(container);
        spans.forEach(span => span.classList.remove('rphub-wm-on', 'rphub-wm-out'));

        // Fade in left -> right.
        spans.forEach((span, i) => {
            later(container, () => {
                span.classList.remove('rphub-wm-out');
                span.classList.add('rphub-wm-on');
            }, i * CHAR_MS);
        });

        // Fade out left -> right after fully visible.
        const exitBase = (spans.length - 1) * CHAR_MS + FADE_MS + HOLD_MS + EXIT_START_MS;
        spans.forEach((span, i) => {
            later(container, () => {
                span.classList.remove('rphub-wm-on');
                span.classList.add('rphub-wm-out');
            }, exitBase + i * CHAR_MS);
        });
    };

    const handleSidebar = sidebar => {
        const container = sidebar.querySelector('.sidebar-watermark-seq');
        if (!container) return;
        injectStyle();
        buildSequence(container);
        // 抽屉从 2.9.176 起常驻 DOM，打开只给外层加 .is-open。
        // 不能再把“面板出现”当打开信号，否则水印会在隐藏状态播完一次。
        const layer = sidebar.closest('.app-navigation-layer');
        const open = layer ? layer.classList.contains('is-open') : true;
        const deck = document.body.classList.contains('rphub-character-deck');
        container.classList.toggle('rphub-wm-static', deck);
        if (open && !sidebar.__rphubWmOpen) {
            sidebar.__rphubWmOpen = true;
            clearTimers(container);
            if (deck) {
                // 叠卡布局不做逐字 opacity/transform，避免打开抽屉时顶部文字区
                // 连续重绘造成轻微闪动；完整水印直接显示。
                (container.__rphubSpans || []).forEach(span => {
                    span.classList.remove('rphub-wm-out');
                    span.classList.add('rphub-wm-on');
                });
            } else {
                playSequence(container);
            }
        } else if (!open && sidebar.__rphubWmOpen) {
            sidebar.__rphubWmOpen = false;
            clearTimers(container);
            (container.__rphubSpans || []).forEach(span => {
                span.classList.remove('rphub-wm-on', 'rphub-wm-out');
            });
        }
    };

    const scan = () => {
        document.querySelectorAll('.app-navigation-panel').forEach(handleSidebar);
    };

    const init = () => {
        scan();
        try {
            let wmTimer = null;
            const observer = new MutationObserver(() => {
                if (wmTimer) return;
                wmTimer = setTimeout(() => { wmTimer = null; scan(); }, 60);
            });
            observer.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['class']
            });
        } catch (error) {
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
