// 主界面用到的 Tailwind 样式在打包时已经生成（assets/css/tailwind*.css，见 scripts/build-tailwind.cjs）。
// 角色卡的正文里也可能直接写 Tailwind 样式名。碰到没有生成过的，才加载原来的编译器现场生成，
// 平时不必在每次启动和每次页面变动时都重新扫描、编译。
(function () {
    'use strict';
    // tailwind-theme.js 和编译后的模板会往这里写配置，需要编译器时原样交给它。
    window.tailwind = { config: {} };

    // 词汇照随包编译器的全部写法整理。漏一个，只用到它的角色卡就会缺样式；多认一个，只是多加载一次编译器。
    // scripts/test-tailwind-on-demand.cjs 会拿编译器本身逐个核对，换了编译器或主题后要重跑。
    const any = text => '(?:' + text.trim().split(/\s+/).join('|') + ')';
    const edge = '(?:-(?:[trblxyse]|tl|tr|bl|br|ss|se|es|ee))?';
    const steps = '(?:xs|sm|md|base|lg|xl|[2-9]xl|none|full)';
    const color = '(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)'
        + '|primary-(?:50|[1-9]00)|black|white|transparent|current|inherit)';
    const place = any('start end center between around evenly stretch baseline normal auto');
    const corner = '(?:center|(?:top|bottom)(?:-(?:left|right))?|(?:left|right)(?:-(?:top|bottom))?)';
    const line = any('solid dashed dotted double wavy hidden none');
    const blend = any('color color-burn color-dodge darken difference exclusion hard-light hue lighten luminosity multiply normal overlay plus-darker plus-lighter saturation screen soft-light');
    const utility = new RegExp('^(?:' + [
        // 距离、尺寸
        any(`[pm][trblxyse]? scroll-[pm][trblxyse]? (?:gap|inset|space|translate|border-spacing)(?:-[xy])? top right bottom left start end
            basis indent columns w h size (?:min|max)-[wh]`) + `-(?:\\d+(?:\\.5)?|\\d+\\/\\d+|px|auto|screen|min|max|fit|prose|reverse|[sdl]v[hw]|${steps})`,
        // 只带数字
        any(`(?:backdrop-)?(?:blur|brightness|contrast|grayscale|hue-rotate|invert|opacity|saturate|sepia) (?:bg|border|divide|placeholder|ring|text)-opacity
            z order duration delay rotate (?:skew|scale)(?:-[xy])? line-clamp leading grid-(?:cols|rows) (?:col|row)-(?:span|start|end) flex (?:flex-)?(?:grow|shrink)
            stroke outline(?:-offset)? underline-offset ring(?:-offset)? decoration divide-[xy] border${edge}`) + '-\\d+',
        `(?:from|via|to)-\\d+%`,
        // 大小档位、颜色
        `(?:(?:backdrop-)?blur|drop-shadow|shadow|text|rounded${edge})-${steps}`,
        `(?:text|bg|border${edge}|ring(?:-offset)?|from|via|to|fill|stroke|divide|outline|decoration|accent|caret|shadow|placeholder)-${color}`,
        // 方括号里直接写值，或直接写属性
        '[a-z][a-z-]*-\\[.+\\]', '\\[-{0,2}[a-z][\\w-]*:.+\\]',
        // 固定取值
        `(?:items|justify(?:-items|-self)?|content|self|place-(?:content|items|self))-${place}`, 'content-none',
        `text-${any('left center right justify start end ellipsis clip wrap nowrap balance pretty')}`,
        `font-${any('sans serif mono thin extralight light normal medium semibold bold extrabold black')}`,
        `tracking-${any('tighter tight normal wide wider widest')}`, `leading-${any('none tight snug normal relaxed loose')}`,
        `(?:overflow|overscroll)(?:-[xy])?-${any('auto hidden clip visible scroll contain none')}`, 'overflow-ellipsis',
        `object-(?:contain|cover|fill|none|scale-down|${corner})`, `origin-${corner}`,
        `bg-(?:auto|cover|contain|none|fixed|local|scroll|no-repeat|repeat(?:-(?:x|y|round|space))?|gradient-to-(?:[trbl]|tr|br|bl|tl)|clip-(?:border|padding|content|text)|origin-(?:border|padding|content)|${corner})`,
        `(?:mix|bg)-blend-${blend}`,
        `(?:border|divide|outline|decoration)-${line}`, 'border-(?:collapse|separate)', 'decoration-(?:auto|from-font|clone|slice)', 'box-(?:border|content|decoration-(?:clone|slice))',
        'shadow-(?:inner|card|soft)', `animate-${any('spin ping pulse bounce none fade-in slide-up')}`, 'ring-(?:inset|offset)', 'divide-[xy]-reverse', '(?:fill|stroke|list-image|line-clamp)-none', 'accent-auto',
        'transition(?:-(?:all|colors|none|opacity|shadow|transform))?', 'ease-(?:linear|in|out|in-out|spring|modal-fade)',
        `will-change-${any('auto scroll contents transform')}`, 'aspect-(?:auto|square|video)',
        `flex-${any('row row-reverse col col-reverse wrap wrap-reverse nowrap auto initial none grow shrink')}`,
        `grid-flow-${any('row col dense row-dense col-dense')}`, 'grid-(?:cols|rows)-(?:none|subgrid)', 'auto-(?:cols|rows)-(?:auto|min|max|fr)',
        '(?:col|row)-(?:auto|span-full|start-auto|end-auto)', '(?:order|z|underline-offset)-(?:first|last|none|auto)',
        `list-${any('none disc decimal inside outside item')}`, `align-${any('baseline top middle bottom text-top text-bottom sub super')}`,
        `whitespace-${any('normal nowrap pre pre-line pre-wrap break-spaces')}`, 'break-(?:normal|words|all|keep)',
        `break-(?:before|after|inside)-${any('auto avoid all avoid-page avoid-column page left right column')}`, 'hyphens-(?:none|manual|auto)',
        `cursor-${any('auto default pointer wait text move help not-allowed none context-menu progress cell crosshair vertical-text alias copy no-drop grab grabbing all-scroll zoom-in zoom-out (?:col|row|n|e|s|w|ne|nw|se|sw|ew|ns|nesw|nwse)-resize')}`,
        'select-(?:none|text|all|auto)', 'pointer-events-(?:none|auto)', 'resize(?:-(?:none|x|y))?', 'appearance-(?:none|auto)',
        '(?:float|clear)-(?:left|right|both|none|start|end)', 'caption-(?:top|bottom)', 'scroll-(?:auto|smooth)', 'isolation-auto', 'forced-color-adjust-(?:auto|none)',
        `snap-${any('start end center align-none normal always none x y both mandatory proximity')}`,
        `touch-${any('auto none manipulation pinch-zoom pan-(?:x|y|up|down|left|right)')}`,
        `contain-${any('none content strict size inline-size layout paint style')}`,
        'table-(?:auto|fixed|caption|cell|column|column-group|footer-group|header-group|row-group|row)', 'inline-(?:block|flex|grid|table)', 'flow-root',
        // 单个词
        any(`container block inline flex grid table contents hidden visible invisible collapse static fixed absolute relative sticky isolate
            border border-[trblxyse] rounded rounded-(?:[trblse]|tl|tr|bl|br|ss|se|es|ee) divide-[xy] ring shadow drop-shadow outline grow shrink flex-grow flex-shrink
            transform transform-(?:cpu|gpu|none) filter filter-none backdrop-filter backdrop-filter-none (?:backdrop-)?(?:blur|grayscale|invert|sepia)
            truncate uppercase lowercase capitalize normal-case italic not-italic underline overline line-through no-underline antialiased subpixel-antialiased
            sr-only not-sr-only ordinal slashed-zero (?:normal|lining|oldstyle|proportional|tabular)-nums (?:diagonal|stacked)-fractions`)
    ].join('|') + ')(?:\\/(?:[\\w.%-]+|\\[.+\\]))?$');
    // 去掉 md:、hover:、[&>p]: 这类前缀；方括号里的冒号是取值的一部分。
    const baseName = name => {
        let depth = 0, start = 0;
        for (let i = 0; i < name.length; i++) {
            if (name[i] === '[') depth++;
            else if (name[i] === ']') depth--;
            else if (name[i] === ':' && !depth) start = i + 1;
        }
        return name.slice(start).replace(/^!?-?/, '');
    };

    let known = null, started = false;
    const verdicts = new Map();
    const unescape = name => name.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_, hex, char) => hex ? String.fromCodePoint(parseInt(hex, 16)) : char);
    const collect = rules => {
        for (const rule of rules) {
            if (rule.selectorText) {
                for (const [, name] of rule.selectorText.matchAll(/\.((?:\\[0-9a-f]{1,6}\s?|\\.|[^\s.#:[\]>+~,(){}\\])+)/gi)) known.add(unescape(name));
            }
            if (rule.cssRules) collect(rule.cssRules);
        }
    };
    const readGenerated = () => {
        try {
            const { cssRules } = document.getElementById('rp-tailwind').sheet;
            known = new Set();
            collect(cssRules);
        } catch (_) { known = null; }
        return !!known;
    };
    const needsCompiler = name => {
        let verdict = verdicts.get(name);
        if (verdict === undefined) {
            verdict = !known.has(name) && utility.test(baseName(name));
            if (verdicts.size > 4000) verdicts.clear();
            verdicts.set(name, verdict);
        }
        return verdict;
    };

    function load() {
        started = true;
        observer.disconnect();
        const { config } = window.tailwind, anchor = document.getElementById('rp-tailwind');
        // 编译器把结果追加在 head 末尾；挪到预先生成的样式后面，保持和其他样式表的先后次序。
        const place = new MutationObserver(() => {
            const style = [...document.head.children].find(item => item.localName === 'style' && !item.type && item.textContent.includes('--tw-'));
            if (!style || !anchor) return;
            place.disconnect();
            anchor.after(style);
        });
        place.observe(document.head, { childList: true, subtree: true, characterData: true });
        const script = document.createElement('script');
        script.src = '/RP-Hub/assets/vendor/tailwind.js';
        script.onload = () => { window.tailwind.config = config; };
        script.onerror = () => { place.disconnect(); console.warn('Tailwind compiler could not be loaded for card styles'); };
        document.head.append(script);
    }
    const ownStyles = 'style[type="text/tailwindcss"]';
    const styled = element => [...element.classList].some(needsCompiler);
    const inspect = element => element.nodeType === 1
        && (styled(element) || element.matches(ownStyles) || !!element.querySelector(ownStyles) || [...element.querySelectorAll('[class]')].some(styled));
    // 监听范围与编译器自己的一致：新出现的元素，以及已有元素换了样式名。
    const observer = new MutationObserver(records => {
        if (records.some(({ type, target, addedNodes }) => type === 'attributes' ? styled(target) : [...addedNodes].some(inspect))) load();
    });
    // 样式文件此时已经加载完。它没能加载时用编译器兜底，界面不至于没有样式。
    const start = () => {
        if (!readGenerated() || styled(document.documentElement) || inspect(document.body)) load();
        else observer.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
    window.RPTailwind = Object.freeze({ get compilerLoaded() { return started; }, needsCompiler });
})();
