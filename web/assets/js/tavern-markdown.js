// 酒馆卡的正文按酒馆的规则排版。
// 酒馆用的排版组件和软件自己的不同：井号后面不空格也算标题，外框里的段落、图片、列表照样转换，引号里的话单独标出来。
// 作者是对着酒馆的效果写的，所以这类卡换成同一个组件；用到时才载入，别的卡不受影响。
(() => {
    'use strict';

    const SOURCE = 'assets/vendor/tavern/showdown.min.js';
    const OPTIONS = { emoji: true, literalMidWordUnderscores: true, parseImgDimensions: true, tables: true, underline: true, simpleLineBreaks: true, strikethrough: true, disableForced4SpacesIndentedSublists: true };

    // 引号里的话包上 <q>，卡片的样式常用它给台词上色。代码和样式里的引号不算，标签属性里的先换成占位字符，免得被配成一对。
    const VERBATIM = '<(style|script)\\b[\\s\\S]*?</\\1>|```[\\s\\S]*?```|~~~[\\s\\S]*?~~~|``[\\s\\S]*?``|`[\\s\\S]*?`';
    const PAIRS = ['""', '“”', '«»', '「」', '『』', '＂＂'], HELD = '\uE0F1';
    const SPEECH = new RegExp([VERBATIM, ...PAIRS.map(([open, close]) => `${open}.*?${close}`)].join('|'), 'gi'), OPENERS = new Set(PAIRS.map(pair => pair[0]));
    const markSpeech = text => text
        .replace(/<[^>]+>/g, tag => tag.replace(/"/g, HELD))
        .replace(SPEECH, part => OPENERS.has(part[0]) ? `<q>${part}</q>` : part)
        .replace(new RegExp(HELD, 'g'), '"');

    // 单个下划线夹着的词是斜体。组件开了双下划线以后不再管单下划线，这里补上；太旧的浏览器不认这种写法，就不补。
    let italic = null;
    try { italic = new RegExp('<(code|style|script|textarea)\\b[\\s\\S]*?</\\1>|<[^>]*>|(?<!\\w)_(?!_)(.*?[^_])_(?!\\w)', 'gi'); } catch (_) { /* 没有斜体也能看 */ }
    const markItalic = html => italic ? html.replace(italic, (whole, _tag, text) => text === undefined ? whole : `<em>${text}</em>`) : html;
    // 代码里已经转过义的符号，组件会再转一遍，显示出来就成了乱码。整页界面的源码不能动。
    const tidyCode = html => html.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, block => /&lt;(?:!doctype|html|head|body|script)\b/i.test(block) ? block : block.replace(/&amp;/g, '&'));

    // 脚本用的那个页面里组件已经一起载入了，直接就能用。
    const build = () => window.showdown ? new window.showdown.Converter(OPTIONS) : null;
    let converter = build(), loading = null;
    const load = () => loading ||= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(SOURCE, document.baseURI).href;
        script.onload = () => { converter = build(); resolve(); };
        script.onerror = () => { loading = null; script.remove(); reject(new Error('排版组件没有载入')); };
        document.head.append(script);
    });
    const toHtml = text => tidyCode(markItalic(converter.makeHtml(markSpeech(String(text ?? '')))).trim());

    window.RPTavernMarkdown = Object.freeze({ load, toHtml, get ready() { return !!converter; } });
})();
