/* RP-local 生图台：独立页面。自己的密钥与地址，不读写设置里的生图接口。
   [rphub 2.9.224] 结构与视觉按 phase1-visual.md + phase2-ux.md（含 §10 修订 R1）重排：
   状态块移进 .rpwb-foot（不在任何 .rpwb-page 内，校验失败的提示不会被 display:none 吃掉），
   预览区每张完成立即进网格，主按钮底用 --primary-700 / 字用 --c-surface。 */
(function () {
    'use strict';

    const STYLE_ID = 'rpwb-theme';
    const HOST_SELECTOR = '[data-workbench-host]';
    const STA1N_BASE = 'https://nai.sta1n.cn';
    const DEFAULTS = {
        negative: '{bad anatomy},{bad hands},{extra fingers},low quality,worst quality,blurry,watermark,signature,text'
    };
    const DRAFT_KEY = 'rphub-workbench-prompt-draft';
    const QUEUE_TIMEOUT_MS = 120000;   // 排队超过 2 分钟就放弃，别无限等
    const JOB_TIMEOUT_MS = 300000;     // 单张任务总上限 5 分钟

    let host = null;
    let busy = false;
    let previews = [];
    let inserting = false;
    let downloading = false;
    let runController = null;
    let cancelled = false;
    let runTotal = 0;
    let lastStatus = null;
    let negativeText = DEFAULTS.negative;
    let connDirty = false;
    let connDraft = null;

    const bridge = () => window.RPImageWorkbenchBridge || null;
    const $ = sel => (host ? host.querySelector(sel) : null);
    const esc = text => String(text == null ? '' : text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const loadDraft = () => { try { return localStorage.getItem(DRAFT_KEY) || ''; } catch (_) { return ''; } };
    const saveDraft = value => { try { localStorage.setItem(DRAFT_KEY, String(value == null ? '' : value)); } catch (_) {} };

    const STYLE = `
.rpwb {
    container-type: inline-size; container-name: vp;
    --rpwb-accent-ink: rgb(var(--primary-text-600, var(--primary-700)));
    --rpwb-accent-fill: rgb(var(--primary-700));
    --rpwb-on-accent: var(--c-surface);
    --rpwb-ok: rgb(var(--green-text-600, var(--green-700)));
    --rpwb-err: rgb(var(--red-text-600, var(--red-700)));
    --rpwb-warn: rgb(var(--amber-text-600, var(--amber-700)));
    --rpwb-line: 1px solid var(--c-text-3);
    --rpwb-pad: 16px;
    --rpwb-gap: 12px;
    --rpwb-r: 12px;
    --rpwb-r-sm: 9px;
    --rpwb-h: 40px;
    --rpwb-h-touch: 44px;

    display: flex; flex-direction: column; height: 100%; min-height: 0;
    color: var(--c-text); background: var(--c-surface);
    font-family: var(--font-sans); font-size: 14px; line-height: 21px;
    -webkit-text-size-adjust: 100%;
}
.rpwb *, .rpwb *::before, .rpwb *::after { box-sizing: border-box; }
/* 必须有这一条：.rpwb textarea{display:block} 的特异性高于 UA 的 [hidden]{display:none}，
   不加的话折叠/隐藏的 textarea 仍会占位（实测把负面提示词撑到 133px）。 */
.rpwb [hidden] { display: none !important; }
.rpwb button { font: inherit; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
.rpwb :is(button, select, textarea, input):focus { outline: none; }
.rpwb :is(button, select, textarea, input):focus-visible {
    box-shadow: 0 0 0 3px rgb(var(--primary-600) / .22);
    border-color: rgb(var(--primary-700));
}

/* ── head（预算 97px：10 + 26 + 8 + 44 + 8 + 1）──────────────────────────── */
.rpwb-head {
    flex: none;
    padding: calc(10px + env(safe-area-inset-top)) max(16px, calc(50% - 340px)) 0;
    border-bottom: 1px solid var(--c-border);
}
.rpwb-head-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 26px; }
.rpwb-title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 800; color: var(--c-text); }
.rpwb-tabs { display: flex; gap: 4px; margin-top: 8px; padding-bottom: 8px; }
.rpwb-tab {
    flex: 1; height: var(--rpwb-h-touch); padding: 0 14px;
    border: 0; border-radius: 10px; background: transparent; color: var(--c-text-2);
    font-size: 13px; line-height: 19px; font-weight: 700; white-space: nowrap; cursor: pointer;
}
.rpwb-tab:active { background: rgb(var(--gray-500) / .10); }
.rpwb-tab[aria-selected="true"] { background: rgb(var(--primary-600) / .12); color: var(--rpwb-accent-ink); }

/* ── body ──────────────────────────────────────────────────────────────── */
.rpwb-body {
    flex: 1; min-height: 0; overflow-y: auto;
    padding: 12px 16px 16px;
    display: flex; flex-direction: column; gap: 12px;
    scroll-padding-top: 12px; scroll-padding-bottom: 12px;
    /* 预览页在桌面浏览器里跑：给一条 6px 细滚动条，保留「内容可滚」的可见线索。
       真机 Android WebView 是 overlay 滚动条（不占布局宽），所以这里比真机窄 6px。 */
    scrollbar-width: thin;
    scrollbar-color: rgb(var(--gray-500) / .35) transparent;
}
.rpwb-body::-webkit-scrollbar { width: 6px; }
.rpwb-body::-webkit-scrollbar-track { background: transparent; }
.rpwb-body::-webkit-scrollbar-thumb { background: rgb(var(--gray-500) / .35); border-radius: 3px; }
.rpwb-page { display: none; flex-direction: column; gap: 12px; width: 100%; max-width: 680px; margin: 0 auto; }
.rpwb-page.is-active { display: flex; }
.rpwb-page[hidden] { display: none; }

.rpwb-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rpwb-field { min-width: 0; }
.rpwb-label {
    display: block; margin: 0 0 4px;
    font-size: 13px; line-height: 19px; font-weight: 700; color: var(--c-text-2);
}
.rpwb-label-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.rpwb-label-row .rpwb-label { margin-bottom: 4px; }
.rpwb-count { font-size: 12px; line-height: 18px; color: var(--c-text-3); font-variant-numeric: tabular-nums; }
.rpwb-req { color: var(--rpwb-err); font-weight: 700; }
.rpwb-note { margin: 0; font-size: 12px; line-height: 18px; color: var(--c-text-2); }
.rpwb-note.is-warn { color: var(--rpwb-warn); }

/* 输入控件：描边承担边界，底色不承担 */
.rpwb-select { position: relative; }
.rpwb select,
.rpwb textarea,
.rpwb input[type="text"],
.rpwb input[type="password"] {
    width: 100%; margin: 0;
    border: var(--rpwb-line); border-radius: var(--rpwb-r);
    background: var(--c-field); color: var(--c-text);
    font-family: inherit; font-size: 14px; line-height: 21px;
}
.rpwb select {
    -webkit-appearance: none; appearance: none;
    height: var(--rpwb-h); padding: 0 36px 0 12px;
    text-overflow: ellipsis; cursor: pointer;
}
.rpwb-select > svg {
    position: absolute; right: 12px; top: 50%; margin-top: -8px;
    width: 16px; height: 16px; color: var(--c-text-2); pointer-events: none;
}
.rpwb textarea { display: block; padding: 10px 12px; resize: vertical; }
.rpwb textarea.is-rows-4 { min-height: 104px; }
.rpwb textarea.is-rows-3 { min-height: 83px; }
.rpwb input[type="text"], .rpwb input[type="password"] { height: var(--rpwb-h); padding: 0 12px; }
.rpwb ::placeholder { color: var(--c-text-3); opacity: 1; }

/* 只读态（画师前缀）：四重信号 */
.rpwb textarea[readonly] {
    border: 1px dashed var(--c-text-3);
    background: var(--c-raised);
    color: var(--c-text-3);
    cursor: default;
}
.rpwb textarea[readonly]:focus-visible { box-shadow: none; border-color: var(--c-text-3); }
.rpwb-ro-tag { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; line-height: 18px; color: var(--c-text-3); }
.rpwb-ro-tag > svg { width: 16px; height: 16px; }
.rpwb-edit-tag { font-size: 12px; line-height: 18px; color: var(--rpwb-accent-ink); }

/* 折叠行（负面提示词） */
.rpwb-fold {
    display: flex; align-items: center; gap: 8px; width: 100%; height: 40px;
    padding: 0 12px; border: var(--rpwb-line); border-radius: var(--rpwb-r);
    background: var(--c-field); color: var(--c-text); text-align: left; cursor: pointer;
}
.rpwb-fold-name { font-size: 13px; line-height: 19px; font-weight: 700; }
.rpwb-fold-meta { margin-left: auto; font-size: 12px; line-height: 18px; color: var(--c-text-3); }
.rpwb-fold-arrow { flex: none; width: 16px; height: 16px; color: var(--c-text-2); transition: transform 220ms var(--ease-out); }
.rpwb-fold[aria-expanded="true"] .rpwb-fold-arrow { transform: rotate(180deg); }
.rpwb-fold + textarea { margin-top: 8px; }

/* chips / 组数行 */
.rpwb-counts-row { display: flex; align-items: center; gap: 8px; min-height: var(--rpwb-h-touch); }
.rpwb-counts-row > .rpwb-label { margin: 0; flex: none; }
.rpwb-chips { display: flex; gap: 8px; flex: none; }
.rpwb-chip {
    min-width: 44px; height: var(--rpwb-h-touch); padding: 0 14px;
    border: var(--rpwb-line); border-radius: 10px;
    background: transparent; color: var(--c-text-2);
    font-size: 13px; line-height: 19px; font-weight: 700; cursor: pointer;
}
.rpwb-chip[aria-pressed="true"] {
    background: rgb(var(--primary-600) / .12);
    border: 1px solid rgb(var(--primary-600) / .55);
    color: var(--rpwb-accent-ink);
}
.rpwb-slots {
    margin-left: auto; flex: none; white-space: nowrap;
    font-size: 12px; line-height: 18px; color: var(--c-text-3);
    font-variant-numeric: tabular-nums; text-align: right;
}
.rpwb-slots.is-warn { color: var(--rpwb-warn); }

/* 按钮 */
.rpwb-btn {
    flex: 1; min-width: 0; height: var(--rpwb-h); padding: 0 14px;
    border: var(--rpwb-line); border-radius: var(--rpwb-r);
    background: var(--c-surface); color: var(--c-text);
    font-size: 13px; line-height: 19px; font-weight: 700; cursor: pointer;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.rpwb-btn:active { background: rgb(var(--gray-500) / .10); }
.rpwb-btn.is-slim { flex: 0 0 auto; height: 36px; padding: 0 12px; }
.rpwb-btn:disabled, .rpwb-btn[aria-disabled="true"] {
    background: var(--c-raised); color: var(--c-text-3);
    border: 1px solid rgb(var(--gray-500) / .35); cursor: default; opacity: 1;
}
.rpwb-btn.is-danger {
    border: 1px solid var(--rpwb-err); color: var(--rpwb-err);
    background: rgb(var(--red-500) / .08);
}
.rpwb-btn.is-primary {
    height: var(--rpwb-h-touch); width: 100%;
    border: 0; border-radius: 14px;
    background: rgb(var(--primary-700)); color: var(--rpwb-on-accent);
    font-size: 15px; line-height: 22px; font-weight: 700;
    transition: transform 140ms var(--ease-out), filter 140ms var(--ease-out);
}
.rpwb-btn.is-primary:active { transform: scale(.985); filter: brightness(.94); }
/* busy：不用 disabled（会掉出焦点序列），用淡底 + 强调字 */
.rpwb-btn.is-primary.is-busy {
    background: rgb(var(--primary-600) / .14);
    color: var(--rpwb-accent-ink);
    border: 1px solid rgb(var(--primary-600) / .40);
    cursor: default; transform: none; filter: none;
}
.rpwb-preview-actions .rpwb-btn.is-primary {
    height: var(--rpwb-h); border-radius: var(--rpwb-r); font-size: 13px; line-height: 19px;
}

/* 徽标 */
.rpwb-badge {
    display: inline-flex; align-items: center; gap: 5px; flex: none;
    height: 22px; padding: 0 8px; border-radius: 999px;
    font-size: 12px; line-height: 18px; font-weight: 700;
}
.rpwb-badge.ok { background: rgb(var(--green-500) / .12); color: var(--rpwb-ok); }
.rpwb-badge.warn { background: rgb(var(--red-500) / .12); color: var(--rpwb-err); }
.rpwb-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

/* 滑块（自绘，弃用 accent-color） */
.rpwb-slider { display: flex; flex-direction: column; gap: 4px; max-width: 420px; }
.rpwb-slider-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rpwb-slider-head > span:first-child { font-size: 13px; line-height: 19px; font-weight: 700; color: var(--c-text-2); letter-spacing: .02em; }
.rpwb-slider-num { min-width: 40px; text-align: right; font-size: 13px; line-height: 19px; font-weight: 700; color: var(--c-text); font-variant-numeric: tabular-nums; }
.rpwb-slider input[type="range"] {
    -webkit-appearance: none; appearance: none;
    width: 100%; height: var(--rpwb-h); margin: 0; background: transparent; cursor: pointer;
    --pct: 50%;
}
.rpwb-slider input[type="range"]::-webkit-slider-runnable-track {
    height: 4px; border-radius: 2px;
    background: linear-gradient(to right, rgb(var(--primary-700)) var(--pct), rgb(var(--gray-500) / .22) var(--pct));
}
.rpwb-slider input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none; appearance: none;
    width: 20px; height: 20px; margin-top: -8px; border-radius: 50%;
    background: rgb(var(--primary-700)); border: 2px solid var(--c-surface); box-shadow: var(--shadow-1);
}
.rpwb-slider input[type="range"]::-moz-range-track {
    height: 4px; border-radius: 2px; background: rgb(var(--gray-500) / .22);
}
.rpwb-slider input[type="range"]::-moz-range-progress { height: 4px; border-radius: 2px; background: rgb(var(--primary-700)); }
.rpwb-slider input[type="range"]::-moz-range-thumb {
    width: 16px; height: 16px; border-radius: 50%;
    background: rgb(var(--primary-700)); border: 2px solid var(--c-surface); box-shadow: var(--shadow-1);
}
.rpwb-share {
    display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 999px;
    background: rgb(var(--amber-500) / .10); color: var(--rpwb-warn);
    font-size: 12px; line-height: 18px; font-weight: 700; letter-spacing: 0;
}
.rpwb-slider-note { margin: 0; font-size: 12px; line-height: 18px; color: var(--c-text-3); }
.rpwb-slider-note.is-warn { color: var(--rpwb-warn); }

/* 站点切换 */
.rpwb-stations { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.rpwb-station {
    display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px;
    height: 48px; padding: 0 12px;
    border: var(--rpwb-line); border-radius: var(--rpwb-r);
    background: transparent; color: var(--c-text-2); cursor: pointer; text-align: left;
}
.rpwb-station > strong { font-size: 13px; line-height: 19px; font-weight: 700; }
.rpwb-station > small { font-size: 12px; line-height: 18px; color: var(--c-text-3); }
.rpwb-station[aria-pressed="true"] {
    background: rgb(var(--primary-600) / .12);
    border: 1px solid rgb(var(--primary-600) / .55);
    color: var(--rpwb-accent-ink);
}
.rpwb-station[aria-pressed="true"] > small { color: var(--rpwb-accent-ink); }

.rpwb-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.rpwb-key-row { display: flex; align-items: flex-end; gap: 8px; }
.rpwb-key-row > .rpwb-field { flex: 1; min-width: 0; }
.rpwb-eye {
    flex: none; width: 44px; height: var(--rpwb-h); padding: 0;
    display: grid; place-items: center;
    border: var(--rpwb-line); border-radius: var(--rpwb-r);
    background: var(--c-surface); color: var(--c-text-2); cursor: pointer;
}
.rpwb-eye > svg { width: 16px; height: 16px; }

/* ── 预览区：标题行 → 按钮行 → 图片网格 ─────────────────────────────────── */
.rpwb-preview { display: none; flex-direction: column; gap: 8px; }
.rpwb-preview.is-shown { display: flex; }
.rpwb-preview-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; }
.rpwb-preview-title { font-size: 13px; line-height: 19px; font-weight: 700; color: var(--c-text); }
.rpwb-preview-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.rpwb-shots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; --rpwb-ar: 3 / 4; }
.rpwb-shots.is-single { grid-template-columns: minmax(0, 1fr); max-width: 340px; margin: 0 auto; width: 100%; }
@container vp (min-width: 720px) {
    .rpwb-shots { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .rpwb-shots.is-single { grid-template-columns: minmax(0, 1fr); }
    .rpwb-shots.is-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 680px; margin: 0 auto; width: 100%; }
    .rpwb-shots.is-tri { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
.rpwb-shot {
    position: relative; width: 100%; aspect-ratio: var(--rpwb-ar);
    border-radius: var(--rpwb-r); border: 1px solid rgb(var(--gray-500) / .45);
    background: var(--c-raised); overflow: hidden;
}
/* 预览占位：真实实现里这里是 <img>。占位用宿主色阶做渐变，不叠任何文字或角标。 */
.rpwb-shot.is-p1 { background-image: linear-gradient(160deg, rgb(var(--primary-200)), rgb(var(--primary-600))); }
.rpwb-shot.is-p2 { background-image: linear-gradient(200deg, rgb(var(--amber-200)), rgb(var(--amber-600))); }
.rpwb-shot.is-p3 { background-image: linear-gradient(140deg, rgb(var(--green-200)), rgb(var(--green-600))); }
.rpwb-shot.is-p4 { background-image: linear-gradient(180deg, rgb(var(--red-200)), rgb(var(--red-600))); }
.rpwb-shot.is-loading::after {
    content: ""; position: absolute; inset: 0;
    background-image: linear-gradient(100deg, transparent 30%, rgb(var(--gray-500) / .16) 50%, transparent 70%);
    background-size: 220% 100%; background-repeat: no-repeat;
    animation: rpwb-shimmer 1.2s linear infinite;
}
@keyframes rpwb-shimmer { from { background-position: 120% 0; } to { background-position: -120% 0; } }
.rpwb-stale {
    margin: 0; font-size: 12px; line-height: 18px; color: var(--c-text-3);
}
.rpwb-shots.is-stale-grid .rpwb-shot { border: 1px dashed var(--c-text-3); }

.rpwb-copy-fallback { display: flex; flex-direction: column; gap: 4px; }
.rpwb-copy-fallback[hidden] { display: none; }
.rpwb-copy-fallback > textarea {
    font-family: var(--font-mono); font-size: 12px; line-height: 16px;
    border: 1px dashed var(--c-text-3); background: var(--c-raised); color: var(--c-text-3);
}

/* ── foot（预算 118px：10 + 44 + 8 + 44 + 12），常驻不滚 ─────────────────── */
.rpwb-foot {
    flex: none;
    padding: 10px max(16px, calc(50% - 340px)) calc(12px + env(safe-area-inset-bottom));
    display: flex; flex-direction: column; gap: 8px;
    background: var(--c-surface);
}
.rpwb-status {
    display: flex; flex-direction: column; justify-content: center; gap: 6px;
    /* 高度只有三档（phase2 §10.1）：A 档 44px / B、C 档 65px。
       上下内边距取 5px 而不是 Phase 1 §6.8 的 6px —— 6px 时 A 档内容是
       6+21+6+4+6+描边2 = 45px，放不进 44px。5px 得到 43px，留 1px 给渲染抖动。 */
    height: 44px; margin: 0; padding: 5px 12px;
    border: 1px solid var(--c-text-3); border-radius: var(--rpwb-r);
    background: var(--c-surface);
    overflow: hidden;
    /* §2.3 规则 5（§10.1 修订）：44↔65 的跳变必须与状态迁移同帧、无过渡动画，
       否则 body 内容会在动画期间被挤压。 */
    transition: none;
}
.rpwb-status.is-tier-b, .rpwb-status.is-tier-c { height: 65px; }
.rpwb-status-row { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.rpwb-status-icon { flex: none; width: 16px; height: 16px; margin-top: 2.5px; }
.rpwb-status-icon > svg { display: block; width: 16px; height: 16px; }
.rpwb-status-text {
    flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 14px; line-height: 21px; color: var(--c-text);
    /* §10.1 硬规则 4：文案最多 2 行，第 3 行起省略；不用 text-overflow:ellipsis 单行截断。 */
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.rpwb-status-note { display: block; margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--c-text-2); }
.rpwb-status-wait { flex: none; font-size: 12px; line-height: 18px; color: var(--c-text-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.rpwb-status-bar { height: 4px; border-radius: 2px; background: rgb(var(--gray-500) / .22); overflow: hidden; position: relative; }
.rpwb-status-bar[hidden] { display: none; }
.rpwb-status-bar > i { display: block; height: 100%; border-radius: 2px; background: rgb(var(--primary-700)); }
.rpwb-status-bar.is-indeterminate > i { width: 32%; animation: rpwb-indeterminate 1.4s linear infinite; }
.rpwb-status-bar.is-determinate > i { transition: width 220ms linear; }
@keyframes rpwb-indeterminate { from { transform: translateX(-100%); } to { transform: translateX(312%); } }

.rpwb-status.is-idle { border: 1px solid var(--c-text-3); background: var(--c-surface); }
.rpwb-status.is-idle .rpwb-status-text { font-size: 12px; line-height: 18px; color: var(--c-text-2); }
.rpwb-status.is-neutral { border: 1px solid var(--c-text-3); background: var(--c-surface); }
.rpwb-status.is-neutral .rpwb-status-text { font-size: 12px; line-height: 18px; color: var(--c-text-2); }
.rpwb-status.is-queue { border: 1px solid var(--rpwb-warn); background: var(--c-raised); }
.rpwb-status.is-queue .rpwb-status-icon { color: var(--rpwb-warn); }
.rpwb-status.is-run { border: 1px solid var(--rpwb-accent-fill); background: var(--c-raised); }
.rpwb-status.is-run .rpwb-status-icon { color: var(--rpwb-accent-ink); }
.rpwb-status.is-run .rpwb-status-icon > svg { animation: rpwb-spin 900ms linear infinite; }
@keyframes rpwb-spin { to { transform: rotate(360deg); } }
.rpwb-status.is-warn { border: 1px solid var(--rpwb-warn); background: rgb(var(--amber-500) / .10); }
.rpwb-status.is-warn .rpwb-status-icon { color: var(--rpwb-warn); }
.rpwb-status.is-ok { border: 1px solid var(--rpwb-ok); background: rgb(var(--green-500) / .10); }
.rpwb-status.is-ok .rpwb-status-icon, .rpwb-status.is-ok .rpwb-status-text { color: var(--rpwb-ok); }
.rpwb-status.is-ok .rpwb-status-note { color: var(--c-text-2); }
.rpwb-status.is-err {
    border: 1px solid var(--rpwb-err); border-left: 3px solid var(--rpwb-err);
    background: rgb(var(--red-500) / .10);
}
.rpwb-status.is-err .rpwb-status-icon, .rpwb-status.is-err .rpwb-status-text { color: var(--rpwb-err); }
.rpwb-status.is-err .rpwb-status-note { color: var(--rpwb-err); }

.rpwb-foot-actions { display: flex; gap: 8px; }
.rpwb-foot-actions > .rpwb-btn.is-primary { flex: 1; }
.rpwb-foot-actions > .rpwb-cancel { flex: 0 0 104px; height: var(--rpwb-h-touch); }
.rpwb-foot-actions > [data-rpwb-alt] { flex: 1; height: var(--rpwb-h-touch); }
.rpwb-foot-actions > [data-rpwb-alt].is-secondary { flex: 0 0 104px; }

.rpwb-sr {
    position: absolute; width: 1px; height: 1px; overflow: hidden;
    clip-path: inset(50%); white-space: nowrap;
}

/* ── 软键盘 / 横屏矮视口精简模式 ────────────────────────────────────────── */
.rpwb.is-kb .rpwb-head-top { display: none; }
.rpwb.is-kb .rpwb-head { padding-top: calc(6px + env(safe-area-inset-top)); }
.rpwb.is-kb .rpwb-tabs { margin-top: 0; }
.rpwb.is-kb .rpwb-status { display: none; }
.rpwb.is-kb .rpwb-foot { padding-bottom: 8px; }

@media (prefers-reduced-motion: reduce) {
    .rpwb-status.is-run .rpwb-status-icon > svg { animation: none; }
    .rpwb-status-bar.is-indeterminate > i { animation: none; transform: translateX(110%); }
    .rpwb-status-bar.is-determinate > i { transition: none; }
    .rpwb-shot.is-loading::after { animation: none; background-position: 50% 0; }
    .rpwb-btn.is-primary { transition: none; }
    .rpwb-btn.is-primary:active { transform: none; }
}
`;

    const HTML = () => `
<div class="rpwb" id="rpwb">

          <div class="rpwb-head">
            <div class="rpwb-head-top">
              <h2 class="rpwb-title">生图台</h2>
              <span class="rpwb-badge ok" data-rpwb-key-badge><i class="rpwb-dot"></i><span data-rpwb-badge-text>已配置</span></span>
            </div>
            <div class="rpwb-tabs" role="tablist" aria-label="生图台分区">
              <button type="button" class="rpwb-tab" role="tab" id="rpwb-tab-compose" aria-controls="rpwb-panel-compose" aria-selected="true" tabindex="0" data-rpwb-tab="compose">生图</button>
              <button type="button" class="rpwb-tab" role="tab" id="rpwb-tab-params" aria-controls="rpwb-panel-params" aria-selected="false" tabindex="-1" data-rpwb-tab="params">参数</button>
              <button type="button" class="rpwb-tab" role="tab" id="rpwb-tab-connection" aria-controls="rpwb-panel-connection" aria-selected="false" tabindex="-1" data-rpwb-tab="connection">连接</button>
            </div>
          </div>

          <div class="rpwb-body" data-rpwb-body>

            <section class="rpwb-page is-active" role="tabpanel" id="rpwb-panel-compose" aria-labelledby="rpwb-tab-compose" data-rpwb-page="compose">
              <div class="rpwb-grid">
                <div class="rpwb-field">
                  <label class="rpwb-label" for="rpwb-style">画风</label>
                  <div class="rpwb-select">
                    <select id="rpwb-style"></select>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                  </div>
                </div>
                <div class="rpwb-field">
                  <label class="rpwb-label" for="rpwb-size">尺寸</label>
                  <div class="rpwb-select">
                    <select id="rpwb-size"></select>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                  </div>
                </div>
              </div>

              <div class="rpwb-field">
                <label class="rpwb-label" for="rpwb-model">生图版本</label>
                <div class="rpwb-select">
                  <select id="rpwb-model"></select>
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                </div>
              </div>

              <div class="rpwb-field">
                <div class="rpwb-label-row">
                  <label class="rpwb-label" for="rpwb-prompt">正面提示词 <span class="rpwb-req" aria-hidden="true">*</span></label>
                  <span class="rpwb-count" data-rpwb-charcount>0 / 8000</span>
                </div>
                <textarea id="rpwb-prompt" class="is-rows-4" rows="4" maxlength="8000" aria-required="true"
                  placeholder="写中文或英文都行。例：雨后的青石巷，暖黄灯火映在积水里，少女撑伞回望"></textarea>
              </div>

              <div class="rpwb-field">
                <button type="button" class="rpwb-fold" data-rpwb-fold aria-expanded="false" aria-controls="rpwb-negative">
                  <span class="rpwb-fold-name">负面提示词</span>
                  <span class="rpwb-fold-meta" data-rpwb-neg-meta>已填 10 项</span>
                  <svg class="rpwb-fold-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                </button>
                <textarea id="rpwb-negative" class="is-rows-3" rows="3" spellcheck="false" hidden>{bad anatomy},{bad hands},{extra fingers},low quality,worst quality,blurry,watermark,signature,text</textarea>
              </div>

              <div>
                <div class="rpwb-counts-row">
                  <span class="rpwb-label" id="rpwb-counts-label">组数</span>
                  <div class="rpwb-chips" role="group" aria-labelledby="rpwb-counts-label" data-rpwb-counts>
                    <button type="button" class="rpwb-chip" data-rpwb-count="1" aria-pressed="false">1</button>
                    <button type="button" class="rpwb-chip" data-rpwb-count="2" aria-pressed="false">2</button>
                    <button type="button" class="rpwb-chip" data-rpwb-count="4" aria-pressed="true">4</button>
                  </div>
                  <span class="rpwb-slots" data-rpwb-slots>聊天输入框空位 3 / 3</span>
                </div>
              </div>

              <div class="rpwb-preview" data-rpwb-preview>
                <div class="rpwb-preview-head">
                  <span class="rpwb-preview-title" data-rpwb-preview-title>本次出图 · 4 张</span>
                  <button type="button" class="rpwb-btn is-slim" data-rpwb-embed>复制嵌入代码</button>
                </div>
                <div class="rpwb-preview-actions">
                  <button type="button" class="rpwb-btn" data-rpwb-insert>插入聊天（不发送）</button>
                  <button type="button" class="rpwb-btn" data-rpwb-download>下载原图</button>
                </div>
                <div class="rpwb-shots" data-rpwb-shots></div>
                <div class="rpwb-copy-fallback" data-rpwb-copy-fallback hidden>
                  <label class="rpwb-label" for="rpwb-copy-text">长按全选后复制</label>
                  <textarea id="rpwb-copy-text" class="is-rows-3" rows="3" readonly></textarea>
                </div>
              </div>
            </section>

            <section class="rpwb-page" role="tabpanel" id="rpwb-panel-params" aria-labelledby="rpwb-tab-params" data-rpwb-page="params" hidden>
              <p class="rpwb-note">下面五项与角色卡生图共用同一份参数，改了立即影响下一次出图；画师前缀随「画风」自动带入，选「自定义」时下面这栏可自己改。</p>

              <div class="rpwb-slider" data-rpwb-slider="steps">
                <div class="rpwb-slider-head">
                  <span>步数 <span class="rpwb-share">共用</span></span>
                  <span class="rpwb-slider-num" data-rpwb-num="steps">28</span>
                </div>
                <input type="range" min="1" max="50" step="1" value="28" aria-label="步数" aria-valuetext="步数 28">
                <p class="rpwb-slider-note" data-rpwb-steps-note>与角色卡生图共用，改了立即影响两边。</p>
              </div>

              <div class="rpwb-slider" data-rpwb-slider="scale">
                <div class="rpwb-slider-head">
                  <span><span lang="en">CFG SCALE</span> <span class="rpwb-share">共用</span></span>
                  <span class="rpwb-slider-num" data-rpwb-num="scale">6</span>
                </div>
                <input type="range" min="1" max="20" step="0.5" value="6" aria-label="CFG SCALE" aria-valuetext="CFG SCALE 6">
              </div>

              <div class="rpwb-slider" data-rpwb-slider="cfg">
                <div class="rpwb-slider-head">
                  <span><span lang="en">CFG RESCALE</span> <span class="rpwb-share">共用</span></span>
                  <span class="rpwb-slider-num" data-rpwb-num="cfg">0.3</span>
                </div>
                <input type="range" min="0" max="1" step="0.1" value="0.3" aria-label="CFG RESCALE" aria-valuetext="CFG RESCALE 0.3">
              </div>

              <div class="rpwb-grid">
                <div class="rpwb-field">
                  <label class="rpwb-label" for="rpwb-sampler">采样器 <span class="rpwb-share">共用</span></label>
                  <div class="rpwb-select">
                    <select id="rpwb-sampler"></select>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                  </div>
                </div>
                <div class="rpwb-field">
                  <label class="rpwb-label" for="rpwb-noise">噪声调度 <span class="rpwb-share">共用</span></label>
                  <div class="rpwb-select">
                    <select id="rpwb-noise"></select>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>
                  </div>
                </div>
              </div>

              <div class="rpwb-field">
                <div class="rpwb-label-row">
                  <label class="rpwb-label" for="rpwb-artist">画师 / 质量前缀</label>
                  <span class="rpwb-ro-tag" data-rpwb-artist-tag>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="10" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>
                    <span>内置</span>
                  </span>
                </div>
                <textarea id="rpwb-artist" class="is-rows-4" rows="4" readonly aria-describedby="rpwb-artist-desc">masterpiece, best quality, very aesthetic, absurdres</textarea>
                <p class="rpwb-note" id="rpwb-artist-desc">该画风的前缀是内置的，选「自定义」后可编辑。</p>
              </div>
            </section>

            <section class="rpwb-page" role="tabpanel" id="rpwb-panel-connection" aria-labelledby="rpwb-tab-connection" data-rpwb-page="connection" hidden>
              <p class="rpwb-note">生图台用自己的密钥与地址，和「设置 → 生图设置」完全隔离，两边互不影响。</p>

              <div class="rpwb-stations" role="group" aria-label="生图站" data-rpwb-stations>
                <button type="button" class="rpwb-station" data-rpwb-station="sta1n" aria-pressed="true">
                  <strong>Sta1n 生图站</strong><small>nai.sta1n.cn</small>
                </button>
                <button type="button" class="rpwb-station" data-rpwb-station="custom" aria-pressed="false">
                  <strong>自定义接口</strong><small>兼容 /api/jobs</small>
                </button>
              </div>

              <div data-rpwb-sta1n>
                <div class="rpwb-key-row">
                  <div class="rpwb-field">
                    <label class="rpwb-label" for="rpwb-sta1n-key">Sta1n 生图站密钥</label>
                    <input id="rpwb-sta1n-key" type="password" autocomplete="new-password" placeholder="nai.sta1n.cn 的密钥" aria-describedby="rpwb-conn-badge">
                  </div>
                  <button type="button" class="rpwb-eye" data-rpwb-eye="rpwb-sta1n-key" aria-label="显示或隐藏密钥">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg>
                  </button>
                </div>
              </div>

              <div data-rpwb-custom hidden>
                <div class="rpwb-field" style="margin-bottom:12px">
                  <label class="rpwb-label" for="rpwb-custom-url">接口地址</label>
                  <input id="rpwb-custom-url" type="text" placeholder="https://你的中转站" autocomplete="off">
                </div>
                <div class="rpwb-key-row">
                  <div class="rpwb-field">
                    <label class="rpwb-label" for="rpwb-custom-key">接口密钥</label>
                    <input id="rpwb-custom-key" type="password" autocomplete="new-password" placeholder="此接口的密钥" aria-describedby="rpwb-conn-badge">
                  </div>
                  <button type="button" class="rpwb-eye" data-rpwb-eye="rpwb-custom-key" aria-label="显示或隐藏密钥">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg>
                  </button>
                </div>
              </div>

              <div class="rpwb-row">
                <div>
                  <span class="rpwb-label" style="margin-bottom:4px">当前配置</span>
                  <span class="rpwb-badge ok" id="rpwb-conn-badge" data-rpwb-key-badge2><i class="rpwb-dot"></i><span data-rpwb-badge-text2>已配置</span></span>
                </div>
                <button type="button" class="rpwb-btn is-slim" data-rpwb-save>保存</button>
              </div>
              <p class="rpwb-note" data-rpwb-conn-note></p>
            </section>

          </div>

          <div class="rpwb-foot">
            <div class="rpwb-status is-idle" data-rpwb-status role="status" aria-live="off" aria-atomic="true">
              <div class="rpwb-status-row">
                <span class="rpwb-status-icon" data-rpwb-status-icon hidden></span>
                <span class="rpwb-status-text" data-rpwb-status-text></span>
                <span class="rpwb-status-wait" data-rpwb-status-wait hidden></span>
              </div>
              <div class="rpwb-status-bar" data-rpwb-status-bar role="progressbar" aria-valuemin="0" aria-valuemax="100" hidden><i></i></div>
            </div>
            <span class="rpwb-sr" data-rpwb-announce role="status" aria-live="polite" aria-atomic="true"></span>
            <span class="rpwb-sr" data-rpwb-alert role="alert"></span>
            <div class="rpwb-foot-actions" data-rpwb-foot-actions></div>
          </div>

        </div>
`;

    const ICONS = {
        queue: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
        run: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 8a6 6 0 1 1-6-6"/></svg>',
        ok: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>',
        warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5l6 11H2z"/><path d="M8 6.5v3"/><path d="M8 11.4v.1"/></svg>',
        err: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4"/></svg>'
    };

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = STYLE;
        (document.head || document.documentElement).appendChild(style);
    }

    /* 状态块三档：idle/neutral 44px；queue/run/warn 65px；ok/err 65px。
       文案最多两行，第三行起省略 —— 撑高会把 360×640 的首屏挤爆。 */
    function setStatus(text, kind, options = {}) {
        lastStatus = { text: text || '', kind: kind || 'idle', options: { ...options } };
        const box = $('[data-rpwb-status]');
        if (!box) return;
        const k = kind || 'idle';
        const tier = (k === 'idle' || k === 'neutral') ? '' : (k === 'ok' || k === 'err' ? ' is-tier-c' : ' is-tier-b');
        box.className = 'rpwb-status is-' + k + tier;
        const textEl = $('[data-rpwb-status-text]');
        if (textEl) textEl.textContent = text || '';
        const iconEl = $('[data-rpwb-status-icon]');
        if (iconEl) {
            iconEl.innerHTML = ICONS[k] || '';
            iconEl.hidden = !ICONS[k];
        }
        const waitEl = $('[data-rpwb-status-wait]');
        if (waitEl) { waitEl.textContent = options.wait || ''; waitEl.hidden = !options.wait; }
        const bar = $('[data-rpwb-status-bar]');
        if (bar) {
            const show = options.progress !== undefined && options.progress !== null;
            bar.hidden = !show;
            bar.className = 'rpwb-status-bar ' + (options.progress === 'indeterminate' ? 'is-indeterminate' : 'is-determinate');
            const fill = bar.querySelector('i');
            if (fill && typeof options.progress === 'number') fill.style.width = Math.max(0, Math.min(100, options.progress)) + '%';
            if (show) bar.setAttribute('aria-valuenow', typeof options.progress === 'number' ? String(options.progress) : '');
        }
        // 屏幕阅读器单独播报：状态块本身 aria-live=off，避免进度百分比刷屏。
        const live = $(k === 'err' ? '[data-rpwb-alert]' : '[data-rpwb-announce]');
        if (live) live.textContent = options.announce !== undefined ? options.announce : (text || '');
    }

    function spec(name, fallback) {
        const b = bridge();
        const s = b && b.imageGenParamSpec ? b.imageGenParamSpec[name] : null;
        return s && s.def !== undefined ? s.def : fallback;
    }

    /* 生图台自己的配置：只从 settings.workbenchImage 读，绝不碰 imageApi / imageGenKey。 */
    function config() {
        const b = bridge();
        const wb = (b && b.workbenchImage ? b.workbenchImage() : {}) || {};
        const station = wb.station === 'custom' ? 'custom' : 'sta1n';
        const url = station === 'custom' ? String(wb.customUrl || '') : STA1N_BASE;
        const key = station === 'custom' ? String(wb.customKey || '') : String(wb.sta1nKey || '');
        return { station, url: url.replace(/\/+$/, ''), key };
    }

    function count() {
        const b = bridge();
        const wb = (b && b.workbenchImage ? b.workbenchImage() : {}) || {};
        return Math.min(8, Math.max(1, Math.round(Number(wb.count) || 1)));
    }

    function slots() {
        const b = bridge();
        return b && b.chatImageSlots ? b.chatImageSlots() : 0;
    }

    function renderStations() {
        const box = $('[data-rpwb-stations]');
        if (!box) return;
        const cur = config();
        const items = [
            { id: 'sta1n', name: 'Sta1n 生图站', hint: 'nai.sta1n.cn' },
            { id: 'custom', name: '自定义接口', hint: '兼容 /api/jobs' }
        ];
        box.innerHTML = items.map(item => '<button type="button" class="rpwb-station" data-rpwb-station="' + item.id + '" '
            + 'aria-pressed="' + (item.id === cur.station ? 'true' : 'false') + '">'
            + '<strong>' + esc(item.name) + '</strong><small>' + esc(item.hint) + '</small></button>').join('');
    }

    function renderCounts() {
        const box = $('[data-rpwb-counts]');
        const b = bridge();
        if (!box || !b) return;
        const current = count();
        const options = [1, 2, 4];
        const list = options.includes(current) ? options : options.concat(current).sort((x, y) => x - y);
        box.innerHTML = list.map(n => '<button type="button" class="rpwb-chip" data-rpwb-count="' + n + '" aria-pressed="'
            + (n === current ? 'true' : 'false') + '">' + n + '</button>').join('');
        renderSlots();
    }

    /* 空位提示并进组数行（phase2 §10.4）：独立一行会让 360×640 首屏超预算。 */
    function renderInsert() {
        const button = $('[data-rpwb-insert]');
        if (!button || !previews.length) return;
        const left = previews.filter(item => !item.inserted).length;
        const n = Math.min(slots(), left);
        button.disabled = inserting || !left;
        button.textContent = inserting ? '正在插入…' : !left ? '已全部插入'
            : !n ? '聊天已满' : '插入聊天（' + n + ' 张）';
    }

    function renderDownload() {
        const button = $('[data-rpwb-download]');
        if (!button || !previews.length) return;
        button.disabled = downloading;
        button.textContent = downloading ? '正在保存…' : '下载原图';
    }

    function renderSlots() {
        renderInsert();
        const el = $('[data-rpwb-slots]');
        if (!el) return;
        const free = slots();
        const max = (bridge() && bridge().state().maxChatImages) || 3;
        const need = count();
        el.textContent = free >= max ? '聊天输入框空位 ' + free + ' / ' + max : '空位 ' + free + ' / ' + max;
        el.classList.toggle('is-warn', need > free);
        el.title = need > free ? '这次要出 ' + need + ' 张，输入框只剩 ' + free + ' 个空位，插不进全部。' : '';
    }

    function renderNegMeta() {
        const el = $('[data-rpwb-neg-meta]');
        const neg = $('#rpwb-negative');
        if (!el || !neg) return;
        const n = neg.value.split(',').map(s => s.trim()).filter(Boolean).length;
        el.textContent = neg.value.trim() ? '已填 ' + n + ' 项' : '未填';
    }

    function renderFootActions(mode) {
        const box = $('[data-rpwb-foot-actions]');
        if (!box) return;
        if (mode === 'busy') {
            box.innerHTML = '<button type="button" class="rpwb-btn is-primary is-busy" data-rpwb-generate aria-disabled="true">生成中…</button>'
                + '<button type="button" class="rpwb-btn rpwb-cancel" data-rpwb-cancel>取消</button>';
        } else {
            box.innerHTML = '<button type="button" class="rpwb-btn is-primary" data-rpwb-generate>生成图片</button>';
        }
    }

    function syncAll() {
        const b = bridge();
        if (!b) return;
        const st = b.state();
        const cur = config();

        const fill = (sel, options) => {
            const el = $(sel);
            if (el && options) {
                const list = options() || [];
                const same = el.options.length === list.length
                    && list.every((o, idx) => el.options[idx].value === String(o.value) && el.options[idx].textContent === String(o.label));
                if (!same) {
                    el.innerHTML = list.map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
                }
            }
            return el;
        };
        const model = fill('#rpwb-model', b.modelOptions);
        const size = fill('#rpwb-size', b.sizeOptions);
        const style = fill('#rpwb-style', b.styleOptions);
        if (model) model.value = String(st.settings.imageModel || '');
        if (size) size.value = String(st.settings.imageSize || '');
        if (style) {
            style.value = String(st.settings.imageStyle || '');
            if (!style.value && style.options.length) {
                style.value = style.options[0].value;
                try { b.setStyle && b.setStyle(style.value); } catch (_) {}
            }
        }

        const artist = $('#rpwb-artist');
        if (artist) {
            const custom = String(st.settings.imageStyle || '') === 'custom';
            artist.readOnly = !custom;
            const tag = $('[data-rpwb-artist-tag]');
            if (tag) {
                tag.className = custom ? 'rpwb-edit-tag' : 'rpwb-ro-tag';
                tag.textContent = custom ? '可编辑' : '内置前缀（选「自定义」后可改）';
            }
            if (document.activeElement !== artist) {
                artist.value = String(b.imageStyleArtists(st.settings.imageStyle, st.settings.customImageArtists) || '');
            }
        }

        const params = st.imageGenParams || {};
        ['steps', 'scale', 'cfg'].forEach(name => {
            const box = $('[data-rpwb-slider="' + name + '"]');
            if (!box) return;
            const range = box.querySelector('input[type="range"]');
            const num = box.querySelector('[data-rpwb-num="' + name + '"]');
            const paramSpec = b.imageGenParamSpec && b.imageGenParamSpec[name];
            if (paramSpec) {
                if (paramSpec.min !== undefined) range.min = String(paramSpec.min);
                if (paramSpec.max !== undefined) range.max = String(paramSpec.max);
                if (paramSpec.step !== undefined) range.step = String(paramSpec.step);
            }
            const value = params[name] !== undefined && params[name] !== '' ? params[name] : spec(name, range.min);
            range.value = String(value);
            if (num) num.textContent = String(value);
            range.setAttribute('aria-valuetext', name + ' ' + value);
            const min = Number(range.min), max = Number(range.max);
            const span = max - min || 1;
            range.style.setProperty('--pct', Math.max(0, Math.min(100, (Number(value) - min) / span * 100)).toFixed(1) + '%');
        });

        const sampler = fill('#rpwb-sampler', () => b.samplerOptions);
        const noise = fill('#rpwb-noise', () => b.noiseOptions);
        if (sampler) sampler.value = String(params.sampler || 'k_dpmpp_2m_sde');
        if (noise) noise.value = String(params.noise_schedule || 'karras');

        const neg = $('#rpwb-negative');
        if (neg && document.activeElement !== neg) neg.value = negativeText;
        renderNegMeta();

        const wb = b.workbenchImage ? b.workbenchImage() : {};
        const sta1nBox = $('[data-rpwb-sta1n]'), customBox = $('[data-rpwb-custom]');
        const sta1nKey = $('#rpwb-sta1n-key'), customUrl = $('#rpwb-custom-url'), customKey = $('#rpwb-custom-key');
        if (sta1nBox) sta1nBox.hidden = cur.station !== 'sta1n';
        if (customBox) customBox.hidden = cur.station !== 'custom';
        const srcConn = connDirty && connDraft ? connDraft : wb;
        if (sta1nKey && document.activeElement !== sta1nKey) sta1nKey.value = String(srcConn.sta1nKey || '');
        if (customUrl && document.activeElement !== customUrl) customUrl.value = String(srcConn.customUrl || '');
        if (customKey && document.activeElement !== customKey) customKey.value = String(srcConn.customKey || '');

        const ready = !!(cur.url && cur.key);
        const label = ready ? '已配置' : (cur.station === 'custom' ? '缺地址或密钥' : '缺密钥');
        ['[data-rpwb-key-badge]', '[data-rpwb-key-badge2]'].forEach(sel => {
            const badge = $(sel);
            if (!badge) return;
            badge.className = 'rpwb-badge ' + (ready ? 'ok' : 'warn');
            const text = badge.querySelector(sel === '[data-rpwb-key-badge]' ? '[data-rpwb-badge-text]' : '[data-rpwb-badge-text2]');
            if (text) text.textContent = label;
        });
        const conn = $('[data-rpwb-conn-note]');
        if (conn) {
            const draftUrl = String((customUrl && customUrl.value) || cur.url || '').trim();
            if (cur.station === 'custom' && draftUrl && !/^https?:\/\//i.test(draftUrl)) {
                conn.textContent = '地址要写完整的 http(s):// 开头。';
                conn.classList.add('is-warn');
            } else if (connDirty) {
                conn.textContent = '有未保存的改动，点「保存」后生效。';
                conn.classList.add('is-warn');
            } else {
                conn.textContent = '';
                conn.classList.remove('is-warn');
            }
        }

        const prompt = $('#rpwb-prompt');
        const counter = $('[data-rpwb-charcount]');
        if (prompt && counter) counter.textContent = prompt.value.length + ' / ' + (prompt.maxLength || 8000);

        renderStations();
        renderCounts();
    }

    function clearPreview() {
        previews.forEach(item => { try { URL.revokeObjectURL(item.url); } catch (_) {} });
        previews = [];
        const wrap = $('[data-rpwb-preview]');
        if (wrap) wrap.classList.remove('is-shown');
        const shots = $('[data-rpwb-shots]');
        if (shots) shots.innerHTML = '';
        ['[data-rpwb-insert]', '[data-rpwb-download]', '[data-rpwb-embed]'].forEach(sel => {
            const el = $(sel);
            if (el) el.hidden = true;
        });
    }

    function gridClass(n) {
        return n <= 1 ? 'is-single' : n === 2 ? 'is-pair' : n === 3 ? 'is-tri' : '';
    }

    /* 每张完成立即进网格（phase2 §2.2 S6）：原来 4 张全跑完才一次性显示，串行 40–56 秒全程空白。 */
    function appendPreview(item, total) {
        previews.push(item);
        renderInsert();
        renderDownload();
        const wrap = $('[data-rpwb-preview]');
        const shots = $('[data-rpwb-shots]');
        if (!wrap || !shots) return;
        const img = document.createElement('img');
        img.className = 'rpwb-shot';
        img.alt = '生图预览 ' + previews.length + ' / ' + total;
        img.src = item.url;
        shots.appendChild(img);
        shots.className = 'rpwb-shots ' + gridClass(previews.length);
        const title = $('[data-rpwb-preview-title]');
        if (title) title.textContent = '本次出图 · ' + previews.length + (previews.length < total ? ' / ' + total : '') + ' 张';
        wrap.classList.add('is-shown');
        ['[data-rpwb-insert]', '[data-rpwb-download]', '[data-rpwb-embed]'].forEach(sel => {
            const el = $(sel);
            if (el) el.hidden = false;
        });
    }

    function applyShotAspect() {
        const shots = $('[data-rpwb-shots]');
        if (!shots) return;
        const size = String((bridge() && bridge().state().settings.imageSize) || '竖图');
        shots.style.setProperty('--rpwb-ar', /横/.test(size) ? '4 / 3' : /方/.test(size) ? '1 / 1' : '3 / 4');
    }

    function scrollPreviewIntoView() {
        const wrap = $('[data-rpwb-preview]');
        const body = $('[data-rpwb-body]');
        if (!wrap || !body) return;
        // offsetTop 会落到外层（.rpwb 未定位），用 rect 差值。
        const delta = wrap.getBoundingClientRect().top - body.getBoundingClientRect().top;
        if (delta > 0) body.scrollTo({ top: body.scrollTop + delta - 12, behavior: 'smooth' });
    }

    function buildParams(prompt) {
        const b = bridge();
        const st = b.state();
        const params = st.imageGenParams || {};
        return {
            tag: prompt,
            model: String(st.settings.imageModel || 'nai-diffusion-4-5-full'),
            artist: String(b.imageStyleArtists(st.settings.imageStyle, st.settings.customImageArtists) || ''),
            size: String(st.settings.imageSize || '竖图'),
            negative: String($('#rpwb-negative') ? $('#rpwb-negative').value.trim() : negativeText.trim()),
            steps: Number(params.steps) || 28,
            scale: Number(params.scale) || 6,
            cfg: Number(params.cfg) || 0,
            sampler: String(params.sampler || 'k_dpmpp_2m_sde'),
            noise_schedule: String(params.noise_schedule || 'karras'),
            // 实测 nocache=0 会命中站点缓存：同参数两次提交返回同一个任务号。固定发 1。
            nocache: '1'
        };
    }

    /* 裸 fetch 没有超时：站点排队时请求会一直 pending，界面永远停在「正在生成」。 */
    // 计时器和外部取消信号一直保留到响应正文完成。即使桥接 fetch 未理会 abort，也不发布迟到结果。
    async function requestBody(url, options, timeoutMs, signal, deadline, label, format = 'json') {
        const remaining = deadline - Date.now();
        if (signal.aborted) throw new Error('已取消');
        if (remaining <= 0) throw new Error('本次任务已超时');
        const controller = new AbortController();
        let onAbort, timer;
        const stop = new Promise((_, reject) => {
            const cancel = message => { reject(new Error(message)); controller.abort(); };
            onAbort = () => cancel('已取消');
            signal.addEventListener('abort', onAbort, { once: true });
            timer = setTimeout(() => cancel(label + '超时'), Math.min(remaining, timeoutMs));
        });
        const read = async () => {
            const response = await fetch(url, { ...options, signal: controller.signal });
            if (controller.signal.aborted) throw new Error('请求已停止');
            if (!response.ok) {
                const detail = await readErrorText(response);
                throw new Error(label + '失败（HTTP ' + response.status + '）' + (detail ? '：' + detail : ''));
            }
            return format === 'blob' ? response.blob() : response.json();
        };
        try {
            const value = await Promise.race([read(), stop]);
            if (signal.aborted) throw new Error('已取消');
            if (Date.now() >= deadline) throw new Error(label + '超时');
            return value;
        } finally {
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
        }
    }

    function waitForPoll(ms, signal) {
        return new Promise((resolve, reject) => {
            if (signal.aborted) return reject(new Error('已取消'));
            const abort = () => { clearTimeout(timer); reject(new Error('已取消')); };
            const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
            signal.addEventListener('abort', abort, { once: true });
        });
    }

    /* 站点报错都放在 JSON 正文里（如 401「密钥无效或已被禁用。」），只看 HTTP 码等于什么都没说。 */
    const readErrorText = async response => {
        let text = '';
        try { text = await response.text(); } catch (_) { return ''; }
        try {
            const payload = JSON.parse(text);
            const detail = payload && (payload.error?.message || payload.error || payload.message || payload.detail);
            if (detail) return String(detail).slice(0, 200);
        } catch (_) { /* 非 JSON，按原文截断 */ }
        return String(text || '').trim().slice(0, 200);
    };

    const SENSITIVE_QUERY_KEY = /^(token|key|api[_-]?key|access[_-]?token|secret|auth|signature|sig)$/i;
    function resolveHttpUrl(raw, base) {
        try {
            const parsed = new URL(String(raw || ''), base);
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
            return parsed;
        } catch (_) {
            return null;
        }
    }
    function sanitizePublicImageUrl(raw, base, secretKey) {
        const parsed = resolveHttpUrl(raw, base);
        if (!parsed || parsed.username || parsed.password) return '';
        const secret = String(secretKey || '').trim();
        for (const [k, v] of parsed.searchParams.entries()) {
            if (SENSITIVE_QUERY_KEY.test(k)) return '';
            if (secret && v && (v === secret || v.includes(secret))) return '';
        }
        if (secret && parsed.href.includes(secret)) return '';
        return parsed.href;
    }
    function detectImageMime(bytes) {
        if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47
            && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) return 'image/png';
        if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'image/jpeg';
        if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
            && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
        if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
        if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4D) return 'image/bmp';
        if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'image/avif';
        return '';
    }
    async function validateImageBlob(blob) {
        if (!blob || !blob.size) throw new Error('站点返回空图片');
        const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
        const detected = detectImageMime(head);
        if (!detected) {
            let detail = '';
            try {
                const preview = (await blob.slice(0, 256).text()).trim();
                if (preview && !/[\x00-\x08\x0E-\x1F]/.test(preview)) detail = preview.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
            } catch (_) {}
            throw new Error('站点返回的不是有效图片' + (detail ? '：' + detail : ''));
        }
        if (blob.type && /^image\//i.test(blob.type)) return blob;
        return new Blob([blob], { type: detected });
    }

    /* 自己走站点原生协议：提交任务 → 轮询 → 取图。不经过宿主的 imageApi，因此与设置彻底隔离。 */
    async function generateOne(cfg, params, onProgress, signal) {
        // 提交必须带密钥：实测默认站 body 不带 token 直接 401「密钥无效或已被禁用。」
        const authHeaders = {};
        if (cfg.key) { authHeaders['x-user-token'] = cfg.key; authHeaders.Authorization = 'Bearer ' + cfg.key; }
        const headers = { 'content-type': 'application/json', ...authHeaders };
        const deadline = Date.now() + JOB_TIMEOUT_MS;
        let job = await requestBody(cfg.url + '/api/jobs', {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...params, token: cfg.key })
        }, 30000, signal, deadline, '提交任务');
        if (!job || !job.id) throw new Error('接口没有返回任务号');
        let failures = 0;
        // 单次请求有超时，但整条任务原来没有：站点一直回 queued 时 while 永远不退出。
        let queuedAt = job.status === 'queued' ? Date.now() : 0;
        while (job.status !== 'done' && job.status !== 'failed') {
            const limit = queuedAt ? Math.min(deadline, queuedAt + QUEUE_TIMEOUT_MS) : deadline;
            await waitForPoll(Math.max(0, Math.min(queuedAt ? 1000 : 450, limit - Date.now())), signal);
            if (Date.now() >= limit) throw new Error(limit < deadline ? '排队超过 2 分钟，请稍后再试。' : '生成超过 5 分钟，已停止。');
            try {
                const next = await requestBody(cfg.url + '/api/jobs/' + encodeURIComponent(job.id)
                    + '?token=' + encodeURIComponent(cfg.key), { headers: authHeaders }, 15000, signal, limit, '轮询');
                if (!next?.status) throw new Error('轮询未返回任务状态');
                job = { ...next, id: next.id || job.id };
                failures = 0;
                queuedAt = job.status === 'queued' ? (queuedAt || Date.now()) : 0;
                if (onProgress) onProgress(job);
            } catch (error) {
                if (signal.aborted || Date.now() >= limit) throw error;
                if (++failures >= 5) throw error;
            }
        }
        if (job.status !== 'done') throw new Error(job.error || job.message || '生成失败');
        // 站点给的 imageUrl 是相对路径（/api/images/xxx/content），直接 fetch 会按当前页面解析到本地页。
        const resolvedFetch = job.imageUrl
            ? resolveHttpUrl(job.imageUrl, cfg.url)
            : resolveHttpUrl(cfg.url + '/api/jobs/' + encodeURIComponent(job.id) + '/content?token=' + encodeURIComponent(cfg.key), cfg.url);
        if (!resolvedFetch) throw new Error('站点返回了无效的图片地址');
        const imageUrl = resolvedFetch.href;
        if (onProgress) onProgress({ status: 'downloading', generationProgress: { percent: 100 } });
        const rawBlob = await requestBody(imageUrl, { headers: authHeaders }, 60000, signal, deadline, '取图', 'blob');
        const blob = await validateImageBlob(rawBlob);
        // 分享只使用确认不含密钥且为 http(s) 的公开地址。
        const publicUrl = job.imageUrl
            ? sanitizePublicImageUrl(job.imageUrl, cfg.url, cfg.key)
            : job.imageId ? sanitizePublicImageUrl(cfg.url + '/api/images/' + encodeURIComponent(job.imageId) + '/content', cfg.url, cfg.key) : '';
        return { blob, requestUrl: imageUrl, publicUrl };
    }

    async function generate() {
        if (busy || inserting) return;
        const b = bridge();
        if (!b) return;
        const prompt = String(($('#rpwb-prompt') && $('#rpwb-prompt').value) || '').trim();
        if (!prompt) { setStatus('先写正面提示词。', 'err', { announce: '还没写正面提示词。' }); return; }
        const cfg = config();
        if (!cfg.url) { setStatus('还没填接口地址。到「连接」页填地址，填完点「保存」。', 'err'); switchTab('connection'); return; }
        if (!cfg.key) { setStatus('还没填密钥。到「连接」页填密钥，填完点「保存」。', 'err'); switchTab('connection'); return; }
        if (!/^https?:\/\//i.test(cfg.url)) { setStatus('接口地址要带 http(s):// 开头。到「连接」页改。', 'err'); switchTab('connection'); return; }

        const total = count();
        runTotal = total;
        busy = true;
        cancelled = false;
        runController = new AbortController();
        const signal = runController.signal;
        renderFootActions('busy');
        clearPreview();
        applyShotAspect();
        let done = 0;
        try {
            for (let i = 0; i < total; i++) {
                const head = total > 1 ? '第 ' + (i + 1) + ' / ' + total + ' 张：' : '';
                setStatus(head + '提交中…', 'run', { progress: 'indeterminate' });
                const params = buildParams(prompt);
                if (i > 0) params.v = String(Date.now()) + '-' + i;
                const item = await generateOne(cfg, params, job => {
                    if (signal.aborted) return;
                    const progress = job && job.generationProgress;
                    if (job.status === 'downloading') {
                        setStatus(head + '取图中…', 'run', { progress: 100 });
                        return;
                    }
                    if (!progress || !progress.total) return;
                    if (job.status === 'queued') {
                        setStatus(head + '排队中' + (job.queuePosition ? '（第 ' + job.queuePosition + ' 位）' : ''), 'queue',
                            { progress: 'indeterminate', wait: job.queuedCount ? '队列 ' + job.queuedCount : '' });
                    } else {
                        setStatus(head + '生成中 ' + progress.percent + '%', 'run', { progress: progress.percent });
                    }
                }, signal);
                if (signal.aborted) throw new Error('已取消');
                appendPreview({ blob: item.blob, url: URL.createObjectURL(item.blob), requestUrl: item.requestUrl, publicUrl: item.publicUrl }, total);
                done += 1;
                setStatus(head + '已出图 ' + done + ' / ' + total, 'ok', { progress: Math.round(done / total * 100) });
            }
            setStatus('生成完成，共 ' + previews.length + ' 张。', 'ok');
            scrollPreviewIntoView();
        } catch (error) {
            if (signal.aborted || cancelled) {
                setStatus(previews.length ? '已取消，已出的 ' + previews.length + ' 张保留。' : '已取消。', 'warn');
            } else {
                setStatus(error && error.message ? error.message : '生成失败', 'err');
            }
        } finally {
            busy = false;
            runTotal = 0;
            runController = null;
            renderFootActions('idle');
            renderSlots();
        }
    }

    function cancel() {
        if (!busy || !runController) return;
        cancelled = true;
        try { runController.abort(); } catch (_) {}
    }

    async function insertToChat() {
        if (!previews.length || inserting) return;
        const b = bridge();
        if (!b) return;
        const pending = previews.filter(item => !item.inserted).sort((a, b) => (a.attempts || 0) - (b.attempts || 0));
        if (!pending.length) return;
        const batch = pending.slice(0, slots());
        if (!batch.length) {
            setStatus('输入框已满。先发送或移除附件，再回来插入剩余 ' + pending.length + ' 张。', 'warn');
            return;
        }
        inserting = true;
        renderInsert();
        try {
            const files = batch.map(item => {
                const type = item.blob.type || 'image/png';
                const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : 'png';
                return new File([item.blob], '生图台-' + Date.now() + '-' + (previews.indexOf(item) + 1) + '.' + ext, { type });
            });
            const result = await b.attachChatImage({ target: { files, value: '' } });
            if (!Array.isArray(result?.acceptedIndexes)) throw new Error('无法确认插入结果，请检查聊天附件。');
            const accepted = new Set(result.acceptedIndexes.filter(i => Number.isInteger(i) && i >= 0 && i < batch.length));
            batch.forEach(item => { item.attempts = (item.attempts || 0) + 1; });
            accepted.forEach(i => { batch[i].inserted = true; });
            const left = previews.filter(item => !item.inserted).length;
            if (!accepted.size) {
                setStatus(result.reason || '未加入任何图片，请检查附件。', 'err');
                return;
            }
            const note = left ? '，剩 ' + left + ' 张待插入' : '';
            setStatus('已加入 ' + accepted.size + ' 张（未发送）' + note + (result.reason ? '。' + result.reason : '。'),
                result.reason ? 'warn' : 'ok');
        } catch (error) {
            setStatus(error?.message || '插入失败', 'err');
        } finally {
            inserting = false;
            renderSlots();
        }
    }

    // [rphub 2.9.186] 不再用 a[download]：WebView 里对 blob / 跨域地址静默失效。
    async function download() {
        if (!previews.length || downloading) return;
        const utils = window.RPHubCardUtils;
        const native = !!(window.AndroidBridge && window.AndroidBridge.isNativeApp && window.AndroidBridge.isNativeApp());
        const batch = previews.slice();
        downloading = true;
        renderDownload();
        try {
            const stamp = Date.now();
            for (let i = 0; i < batch.length; i++) {
                const item = batch[i];
                const type = item.blob.type || 'image/png';
                const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : type.includes('gif') ? 'gif' : 'png';
                const name = '生图台-' + stamp + (batch.length > 1 ? '-' + (i + 1) : '') + '.' + ext;
                if (utils && utils.downloadBlob) {
                    const receipt = await utils.downloadBlob(item.blob, name);
                    if (receipt && receipt.channel === 'native' && receipt.ok === false) {
                        setStatus('保存失败：' + (receipt.error || '未知原因'), 'err');
                        return;
                    }
                } else {
                    const a = document.createElement('a');
                    a.href = item.url;
                    a.download = name;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                }
            }
            setStatus(native ? '已保存，路径见系统提示（下载/RP本地版/导出文件）。' : '已交给浏览器下载。', 'ok');
        } catch (error) {
            setStatus('保存失败：' + (error && error.message ? error.message : '未知原因'), 'err');
        } finally {
            downloading = false;
            renderDownload();
        }
    }

    async function copyEmbed() {
        if (!previews.length) return;
        // 只复制不带密钥的公开地址。
        if (previews.some(item => !item.publicUrl)) {
            setStatus('站点没给公开图片地址，这张不能生成嵌入代码；请用「下载原图」。', 'err');
            return;
        }
        const code = previews.map(item => '<img src="' + esc(item.publicUrl) + '" alt="gen">').join('\n');
        const fallback = $('[data-rpwb-copy-fallback]');
        const fallbackText = $('#rpwb-copy-text');
        try {
            await navigator.clipboard.writeText(code);
            setStatus('已复制 <img> 标签，地址不含密钥，任何人都能直接打开。', 'ok');
            if (fallback) fallback.hidden = true;
            return;
        } catch (_) { /* 往下走兜底 */ }
        try {
            if (window.AndroidBridge && window.AndroidBridge.copyText) {
                window.AndroidBridge.copyText(code);
                setStatus('已复制 <img> 标签，地址不含密钥。', 'ok');
                if (fallback) fallback.hidden = true;
                return;
            }
        } catch (_) { /* 往下走兜底 */ }
        if (fallback && fallbackText) {
            fallbackText.value = code;
            fallback.hidden = false;
            fallbackText.focus();
            fallbackText.select();
            setStatus('这个环境不能直接写剪贴板。已把代码填在下面，长按全选后复制。', 'warn');
        } else {
            setStatus('复制失败：当前环境不支持剪贴板。', 'err');
        }
    }

    function captureConnDraft() {
        const cur = (bridge() && bridge().workbenchImage ? bridge().workbenchImage() : {}) || {};
        connDraft = {
            sta1nKey: $('#rpwb-sta1n-key') ? $('#rpwb-sta1n-key').value : String(cur.sta1nKey || ''),
            customUrl: $('#rpwb-custom-url') ? $('#rpwb-custom-url').value : String(cur.customUrl || ''),
            customKey: $('#rpwb-custom-key') ? $('#rpwb-custom-key').value : String(cur.customKey || '')
        };
    }

    function saveConfig() {
        const b = bridge();
        if (!b || !b.setWorkbenchImage) return;
        const pressed = $('.rpwb-stations [aria-pressed="true"]');
        b.setWorkbenchImage({
            station: (pressed && pressed.dataset.rpwbStation) || config().station,
            sta1nKey: ($('#rpwb-sta1n-key') || {}).value || '',
            customUrl: ($('#rpwb-custom-url') || {}).value || '',
            customKey: ($('#rpwb-custom-key') || {}).value || ''
        });
        connDirty = false;
        connDraft = null;
        syncAll();
        setStatus('已保存。生图台与设置里的生图接口互不影响。', 'ok');
    }

    function switchTab(id) {
        if (!host) return;
        host.querySelectorAll('[data-rpwb-tab]').forEach(tab => {
            const on = tab.getAttribute('data-rpwb-tab') === id;
            tab.setAttribute('aria-selected', on ? 'true' : 'false');
            tab.tabIndex = on ? 0 : -1;
        });
        host.querySelectorAll('[data-rpwb-page]').forEach(page => {
            const on = page.getAttribute('data-rpwb-page') === id;
            page.classList.toggle('is-active', on);
            page.hidden = !on;
        });
        if (id !== 'compose') syncAll();
    }

    function bind() {
        host.addEventListener('click', event => {
            const t = event.target;
            const tab = t.closest && t.closest('[data-rpwb-tab]');
            if (tab) { switchTab(tab.getAttribute('data-rpwb-tab')); return; }
            const station = t.closest && t.closest('[data-rpwb-station]');
            if (station) {
                captureConnDraft();
                const b = bridge();
                if (b && b.setWorkbenchImage) { b.setWorkbenchImage({ station: station.getAttribute('data-rpwb-station') }); syncAll(); }
                return;
            }
            const chip = t.closest && t.closest('[data-rpwb-count]');
            if (chip) {
                const b = bridge();
                if (b && b.setWorkbenchImage) b.setWorkbenchImage({ count: Number(chip.getAttribute('data-rpwb-count')) || 1 });
                renderCounts();
                return;
            }
            const fold = t.closest && t.closest('[data-rpwb-fold]');
            if (fold) {
                const neg = $('#rpwb-negative');
                const open = fold.getAttribute('aria-expanded') !== 'true';
                fold.setAttribute('aria-expanded', open ? 'true' : 'false');
                if (neg) neg.hidden = !open;
                return;
            }
            const eye = t.closest && t.closest('[data-rpwb-eye]');
            if (eye) {
                const input = document.getElementById(eye.getAttribute('data-rpwb-eye'));
                if (input) input.type = input.type === 'password' ? 'text' : 'password';
                return;
            }
            if (t.closest && t.closest('[data-rpwb-generate]')) { generate(); return; }
            if (t.closest && t.closest('[data-rpwb-cancel]')) { cancel(); return; }
            if (t.closest && t.closest('[data-rpwb-insert]')) { insertToChat(); return; }
            if (t.closest && t.closest('[data-rpwb-download]')) { download(); return; }
            if (t.closest && t.closest('[data-rpwb-embed]')) { copyEmbed(); return; }
            if (t.closest && t.closest('[data-rpwb-save]')) { saveConfig(); return; }
        });

        // 页签键盘导航：左右键切换，Home/End 跳首尾。
        host.addEventListener('keydown', event => {
            const tab = event.target.closest && event.target.closest('[data-rpwb-tab]');
            if (!tab) return;
            const tabs = [...host.querySelectorAll('[data-rpwb-tab]')];
            const index = tabs.indexOf(tab);
            let next = -1;
            if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
            else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = tabs.length - 1;
            if (next < 0) return;
            event.preventDefault();
            switchTab(tabs[next].getAttribute('data-rpwb-tab'));
            tabs[next].focus();
        });

        ['steps', 'scale', 'cfg'].forEach(name => {
            const box = $('[data-rpwb-slider="' + name + '"]');
            if (!box) return;
            const range = box.querySelector('input[type="range"]');
            const num = box.querySelector('[data-rpwb-num="' + name + '"]');
            const paint = () => {
                if (num) num.textContent = range.value;
                range.setAttribute('aria-valuetext', name + ' ' + range.value);
                const min = Number(range.min), max = Number(range.max);
                range.style.setProperty('--pct', ((Number(range.value) - min) / (max - min) * 100).toFixed(1) + '%');
            };
            // 拖动只改数字显示，松开才提交：宿主对 steps>28 会弹确认框，用 input 提交会连弹 2–4 次。
            range.addEventListener('input', paint);
            range.addEventListener('change', async () => {
                const b = bridge();
                if (!b || !b.setImageGenParam) return;
                range.disabled = true;
                try { await b.setImageGenParam(name, range.value, range); }
                catch (e) { console.warn('[rphub] 生图参数写入失败', e); }
                finally { range.disabled = false; syncAll(); }
            });
        });
        const sampler = $('#rpwb-sampler');
        if (sampler) sampler.addEventListener('change', () => { try { bridge().setImageGenParam('sampler', sampler.value); } catch (e) {} });
        const noise = $('#rpwb-noise');
        if (noise) noise.addEventListener('change', () => { try { bridge().setImageGenParam('noise_schedule', noise.value); } catch (e) {} });

        const style = $('#rpwb-style');
        if (style) style.addEventListener('change', () => { try { bridge().setStyle(style.value); } catch (e) {} syncAll(); });
        const size = $('#rpwb-size');
        if (size) size.addEventListener('change', () => { try { bridge().setSize(size.value); } catch (e) {} applyShotAspect(); });
        const artistInput = $('#rpwb-artist');
        if (artistInput) artistInput.addEventListener('input', () => {
            const b = bridge();
            if (!b || !b.setCustomArtists) return;
            if (String(b.state().settings.imageStyle || '') !== 'custom') return;
            b.setCustomArtists(artistInput.value);
        });
        const model = $('#rpwb-model');
        if (model) model.addEventListener('change', () => {
            try { bridge().setModel(model.value); } catch (e) {}
            // 换版本后画风列表会变（V5 不支持 r18 / lolita25d / anime），这里重建一遍
            const styleEl = $('#rpwb-style');
            if (styleEl) styleEl.innerHTML = '';
            syncAll();
        });

        const prompt = $('#rpwb-prompt');
        if (prompt) prompt.addEventListener('input', () => {
            saveDraft(prompt.value);
            const counter = $('[data-rpwb-charcount]');
            if (counter) counter.textContent = prompt.value.length + ' / ' + (prompt.maxLength || 8000);
        });
        const neg = $('#rpwb-negative');
        if (neg) neg.addEventListener('input', () => { negativeText = neg.value; renderNegMeta(); });
        ['#rpwb-sta1n-key', '#rpwb-custom-url', '#rpwb-custom-key'].forEach(sel => {
            const el = $(sel);
            if (!el) return;
            el.addEventListener('input', () => {
                connDirty = true;
                captureConnDraft();
                syncAll();
            });
        });
    }

    function attach() {
        const target = document.querySelector(HOST_SELECTOR);
        if (!target || target === host) return;
        host = target;
        host.innerHTML = HTML();
        bind();
        syncAll();
        renderFootActions(busy ? 'busy' : 'idle');
        applyShotAspect();
        // 离开再回来不能丢结果：previews 是模块级变量，能活过 v-if 销毁。
        if (previews.length) {
            const total = busy && runTotal ? runTotal : previews.length;
            const items = previews.slice();
            previews = [];
            items.forEach(item => appendPreview(item, total));
        } else {
            clearPreview();
        }
        const draft = $('#rpwb-prompt');
        if (draft && !draft.value) draft.value = loadDraft();
        syncAll();
        renderDownload();
        const left = previews.filter(item => !item.inserted).length;
        if (busy && lastStatus && (lastStatus.kind === 'run' || lastStatus.kind === 'queue' || lastStatus.kind === 'ok')) {
            setStatus(lastStatus.text, lastStatus.kind, lastStatus.options);
        } else if (busy) {
            setStatus('生成中…', 'run', { progress: 'indeterminate' });
        } else if (left && left < previews.length) {
            setStatus('剩 ' + left + ' 张待插入。', 'warn');
        } else if (lastStatus && lastStatus.text) {
            setStatus(lastStatus.text, lastStatus.kind, lastStatus.options);
        } else {
            setStatus('', 'idle');
        }
    }

    function detach() {
        if (host && !document.contains(host)) host = null;
    }

    function mount() {
        if (!bridge()) return;
        injectStyle();
        attach();
    }

    function open() {
        const b = bridge();
        if (!b) return;
        const px = b.state();
        if (px && px.currentView !== 'image-workbench' && b.navigate) {
            try { b.navigate('image-workbench'); } catch (e) {}
        }
    }

    window.RPImageWorkbench = { mount, open, attach, detach };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
})();
