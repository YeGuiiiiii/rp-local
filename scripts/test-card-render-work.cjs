'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const url = 'https://message-render-fixture.invalid/';
const assets = name => path.join(web, 'assets', name);
const runtime = fs.readFileSync(assets('js/runtime-services.js'), 'utf8').split('// --- Application composables ---')[0];
const counted = runtime
    .replace(/(const parseStyleRules = text => \{)/, '$1 window.renderWork.parses++;')
    .replace(/(const compileScoped = \([^\n]+\) => \{)/, '$1 window.renderWork.compiles++;');
assert.notEqual(counted, runtime, 'Measure the actual CSS parser and compiler');

async function openFixture(context) {
    const page = await context.newPage();
    await page.goto(url);
    await page.addScriptTag({ content: 'window.RPHubBuiltinContent = { imageStyleArtists: [] }; window.renderWork = { parses: 0, compiles: 0, fragmentCalls: 0 };' });
    for (const file of ['js/core-utils.js', 'vendor/marked.min.js', 'vendor/purify.min.js']) {
        await page.addScriptTag({ path: assets(file) });
    }
    await page.addScriptTag({ content: counted });
    await page.evaluate(() => {
        window.RPHubUiTemplateUtils = { normalizeNetEasePlayerFrames: html => html };
        window.regexCalls = 0;
        const sanitize = DOMPurify.sanitize.bind(DOMPurify);
        DOMPurify.sanitize = (html, config) => {
            if (config?.RETURN_DOM_FRAGMENT) renderWork.fragmentCalls++;
            return sanitize(html, config);
        };
        window.rendererFixture = RPHubMessageRenderer.createMessageRenderer({
            processRegex: (value, { role }) => {
                window.regexCalls++;
                return window.fixtureDisplayRegex?.(value, role) ?? value;
            },
            replaceUserPlaceholder: value => value,
            createExecutableHtmlIframe: html => {
                const frame = document.createElement('iframe');
                frame.className = 'executable-html-frame';
                frame.srcdoc = html;
                return frame;
            },
            marked, DOMPurify,
            getMemoryCitationLabel: no => String(no),
            getMemoryCitationVersion: () => 'fixture'
        });
    });
    return page;
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        await context.route('**/*', route => route.request().url() === url
            ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' })
            : route.abort());
        const page = await openFixture(context);
        const shared = await page.evaluate(() => {
            const filler = Array.from({ length: 36 }, (_, i) => '.probe .extra-' + i + ' { padding-left: ' + i + 'px; }').join('\n');
            const css = '@layer tones { .probe { --fixture-color: warm; } }\n'
                + '@keyframes movement { from { opacity: .8; } to { opacity: 1; } }\n' + filler;
            const fixture = (text, sheet = css) => '<style>' + sheet + '</style><div class="probe" style="animation-name: movement !important">' + text + '</div>';
            const floors = [];
            for (let i = 0; i < 8; i++) {
                const host = document.createElement('div');
                host.innerHTML = rendererFixture.renderMarkdown(fixture('floor ' + i));
                document.body.append(host);
                floors.push(host);
            }
            const rowStyles = floors.map(host => {
                const node = host.querySelector('.probe');
                const style = getComputedStyle(node);
                return { color: style.getPropertyValue('--fixture-color').trim(), animation: style.animationName,
                    priority: node.style.getPropertyPriority('animation-name'), scope: node.closest('[data-rphub-css-scope]').dataset.rphubCssScope };
            });
            const repeated = { ...renderWork };
            const other = document.createElement('div');
            other.className = 'probe';
            document.body.append(other);
            const outside = getComputedStyle(other).getPropertyValue('--fixture-color').trim();
            for (let i = 0; i < 29; i++) rendererFixture.renderMarkdown(fixture('unique ' + i, css + '\n.probe { --variant: ' + i + '; }'));
            const beforeReturn = renderWork.compiles;
            rendererFixture.renderMarkdown(fixture('reload an evicted style'));
            return { repeated, rowStyles, outside, recompiled: renderWork.compiles - beforeReturn };
        });
        assert.deepEqual(shared.repeated, { parses: 2, compiles: 2, fragmentCalls: 8 });
        assert.ok(shared.rowStyles.every(row => row.color === 'warm' && row.priority === 'important' && row.animation !== 'none'));
        assert.equal(new Set(shared.rowStyles.map(row => row.scope)).size, 8);
        assert.equal(new Set(shared.rowStyles.map(row => row.animation)).size, 8);
        assert.equal(shared.outside, '');
        assert.equal(shared.recompiled, 1);
        await page.close();

        const collisionPage = await openFixture(context);
        const collision = await collisionPage.evaluate(() => {
            const literal = 'rphub-inline-style-1';
            const fill = Array.from({ length: 40 }, (_, i) => '.probe .marker-' + i + '{ padding: ' + i + 'px; }').join('\n');
            const actual = [];
            for (let i = 0; i < 4; i++) {
                const host = document.createElement('template');
                host.innerHTML = rendererFixture.renderMarkdown('<style>.probe::before { content: "' + literal
                    + '"; } ' + fill + '</style><div class="probe">floor ' + i + '</div>');
                actual.push(host.content.querySelector('style').textContent.includes('content: "' + literal + '"'));
            }
            return { actual, ...renderWork };
        });
        assert.deepEqual(collision.actual, [true, true, true, true]);
        assert.equal(collision.compiles, 4, 'An authored scope literal must fall back to normal compilation');
        await collisionPage.close();

        const largePage = await openFixture(context);
        const large = await largePage.evaluate(() => {
            const doc = '<!doctype html><meta charset="utf-8"><p>' + 'x'.repeat(270000) + '</p>';
            const attr = doc.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
            const body = '<style>.hero { color: rgb(11, 22, 33); }</style><div class="hero">';
            const oldFrame = '<iframe sandbox="" onload="return false" srcdoc="' + attr + '"></iframe>';
            const wrap = text => {
                const template = document.createElement('template');
                template.innerHTML = rendererFixture.renderMarkdown(text);
                return template.content;
            };
            const opening = wrap(body + 'Opening ' + oldFrame + '</div>');
            const withCitation = wrap(body + 'See &#91;M12&#93; ' + oldFrame + '</div>');
            const withLeadingLines = wrap(body + '<pre>\n\n\ncode</pre><textarea>\n\n\ndraft</textarea>'
                + oldFrame + '</div>');
            const fenced = String.fromCharCode(96).repeat(3);
            const embedded = wrap(fenced + 'html\n<!doctype html><html><body><p>real frame</p></body></html>\n' + fenced);
            const plain = wrap('A **normal** message');
            const frame = opening.querySelector('iframe');
            return {
                calls: renderWork.fragmentCalls,
                oldFrame: frame.getAttribute('sandbox') === '' && frame.getAttribute('srcdoc') === doc && !frame.hasAttribute('onload'),
                style: opening.querySelector('.hero')?.closest('[data-rphub-css-scope]')?.querySelector('style')?.textContent.includes('rgb(11, 22, 33)'),
                citation: withCitation.querySelector('.memory-cite')?.dataset.memoryNos,
                citedStyleRetained: Boolean(withCitation.querySelector('[data-rphub-css-scope] .hero')),
                code: withLeadingLines.querySelector('pre')?.textContent,
                draft: withLeadingLines.querySelector('textarea')?.value,
                fullHtmlFrame: Boolean(embedded.querySelector('iframe.executable-html-frame')),
                plain: plain.querySelector('strong')?.textContent
            };
        });
        assert.deepEqual(large, { calls: 3, oldFrame: true, style: true, citation: '12', citedStyleRetained: true,
            code: 'code', draft: 'draft', fullHtmlFrame: true, plain: 'normal' });
        await largePage.close();

        const displayPage = await openFixture(context);
        const display = await displayPage.evaluate(() => {
            const { renderMarkdown, contentUsesHtmlFrame, clearCaches } = rendererFixture;
            const fence = String.fromCharCode(96).repeat(3);
            const tag = '[[status panel]]';
            const panel = text => fence + 'html\n<!doctype html><html><body>' + text + '</body></html>\n' + fence;
            window.fixtureDisplayRegex = (value, role) => role === 'assistant'
                ? value.replace(tag, () => panel('live status')).replace('[M12]', () => panel('false match'))
                : value;
            const render = (...args) => {
                const root = document.createElement('template');
                root.innerHTML = renderMarkdown(...args);
                return root.content;
            };
            const usesFrame = contentUsesHtmlFrame(tag);
            const iframe = render(tag).querySelector('iframe')?.getAttribute('srcdoc')?.trim();
            const panelCalls = window.regexCalls;
            const userText = render(tag, 'user').textContent.trim();
            const skippedText = render(tag, 'assistant', true).textContent.trim();
            const hasCitationFrame = contentUsesHtmlFrame('[M12]');
            const citation = render('[M12]').querySelector('.memory-cite')?.dataset.memoryNos;
            const citationCalls = window.regexCalls;

            // Simulate a card rule change: both caches must invalidate, even for a message with the same text.
            window.fixtureDisplayRegex = value => value;
            clearCaches();
            const newFrame = contentUsesHtmlFrame(tag);
            const newText = render(tag).textContent.trim();
            return { usesFrame, iframe, panelCalls, userText, skippedText, hasCitationFrame, citation,
                citationCalls, newFrame, newText, totalCalls: window.regexCalls };
        });
        assert.deepEqual(display, { usesFrame: true, iframe: 'live status',
            panelCalls: 1, userText: '[[status panel]]', skippedText: '[[status panel]]', hasCitationFrame: false,
            citation: '12', citationCalls: 3, newFrame: false, newText: '[[status panel]]', totalCalls: 4 });
        console.log('PASS shared display regex, scoped styles, distinct animations, eviction, HTML fragments, citations and iframe compatibility');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
