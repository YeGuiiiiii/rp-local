// Test the shipped JS in Edge. Byte limits are retention estimates, not measurements of the JS heap.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(installFiles, { persistFiles: false });
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.href === base + 'standalone') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body>' });
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
            if (file === path.join(web, 'assets/js/app.js')) {
                // Expose the real app closure only in this offline page; keep production exports unchanged.
                const body = fs.readFileSync(file, 'utf8').replace('const getPostprocessedChatMessages =',
                    'window.__styleTest = { filter: getStyleFilteredContent, cache: styleFilteredContentCache, settings }; $&');
                return route.fulfill({ contentType: 'application/javascript', body });
            }
            return route.fulfill({ path: file });
        });

        // Several storage/recovery tests boot just the storage section without core-utils.
        await page.goto(base + 'standalone');
        for (const name of ['vendor/vue.global.prod.js', 'js/runtime-services.js', 'js/local-files.js', 'js/stream-import.js'])
            await page.addScriptTag({ path: path.join(web, 'assets', name) });
        const storage = fs.readFileSync(path.join(web, 'assets/js/data-services.js'), 'utf8').split('// --- Shared summary memory utilities ---')[0];
        await page.addScriptTag({ content: storage });
        const hashes = await page.evaluate(() => {
            if (window.RPHubUtils || typeof window.RPHubMessageRenderer?.createMessageRenderer !== 'function')
                throw Error('Unexpected standalone dependencies');
            const key = RPHubStorage.storageContentKey;
            const strings = Array.from({ length: 5 }, (_, i) => '哈'.repeat(470000) + i);
            // Observe actual retained keys rather than timing repeated hashes under varying CPU loads.
            const set = Map.prototype.set;
            let retained, initial;
            try {
                Map.prototype.set = function (k, v) { if (k === strings[0]) retained = this; return set.call(this, k, v); };
                initial = key(strings[0]);
            } finally { Map.prototype.set = set; }
            const values = strings.map(key);
            const big = '超'.repeat(560000);
            const stableBig = key(big) === key(big);
            const kept = strings.map(s => retained.has(s));
            return { kept, stableBig, keptBig: retained.has(big), distinct: new Set(values).size, stable: initial === key(strings[0]) };
        });
        assert.deepEqual(hashes, { kept: [false, true, true, true, true], stableBig: true, keptBig: false, distinct: 5, stable: true });
        assert.deepEqual(errors, []);

        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async () => {
            const check = (ok, message) => { if (!ok) throw Error(message); };
            const { createTextCache, parseCot, clearParseCache } = RPHubUtils;
            const small = createTextCache(400);
            for (const k of 'abcd') small.set(k, '字'); // Four 100-byte entries just fit.
            check(small.has('a') && small.has('d'), 'Exact budget rejected');
            small.set('d', '🌸'); // UTF-16 surrogate pair pushes the total over the limit.
            check(!small.has('a') && small.has('b') && small.get('d') === '🌸', 'Replacement was charged incorrectly');
            small.set('b', '大'.repeat(60));
            check(!small.has('b') && small.get('c') === '字' && small.has('d'), 'Oversized replacement left stale data or flushed peers');
            small.clear();
            for (const k of 'abcd') small.set(k, '文');
            check([...'abcd'].every(k => small.get(k) === '文'), 'clear failed to reset the budget');
            const many = createTextCache(1048576);
            for (let i = 0; i <= 2000; i++) many.set(String(i), false);
            check(!many.has('0') && many.has('1') && many.get('2000') === false, 'Count ceiling or cached false lost');

            clearParseCache();
            const samples = [0, 1, 2].map(i => `<think>${i}</think>` + '文'.repeat(390000));
            const parsed = samples.map(parseCot);
            check(parseCot(samples[1]) === parsed[1] && parseCot(samples[0]) !== parsed[0], 'CoT cache did not evict just the oldest result');
            const prompt = '<think>甲<乙</think>正文';
            const normal = parseCot(prompt);
            const big = '<think>' + '意'.repeat(370000) + '</think>保留';
            const first = parseCot(big);
            check(first.main === '保留' && first.rawCot.length === 370000 && first !== parseCot(big), 'Oversized CoT was lost or retained');
            check(parseCot(prompt) === normal && normal.main === '正文' && normal.cot === '甲&lt;乙' && normal.isFinished, 'CoT parsing or normal hit changed');
            clearParseCache();
            check(parseCot(prompt) !== normal, 'CoT invalidation failed');

            const { filter, cache, settings } = window.__styleTest;
            settings.styleFilterEnabled = true;
            await Vue.nextTick();
            const sentence = '这里极其安静。';
            check(filter(sentence) === '这里安静。' && cache.has(sentence), 'Style filter missed');
            settings.styleFilterEnabled = false;
            await Vue.nextTick();
            check(!cache.has(sentence) && filter(sentence) === sentence, 'Stale filtered text after changing settings');
            check(!cache.has(sentence), 'Disabled filter retained a new entry');
            settings.styleFilterEnabled = true;
            const row = { content: sentence };
            check(filter(row.content, row) === '这里安静。', 'Stale input after re-enabling');
            row.content = '出发。';
            check(filter(row.content, row) === row.content && !cache.has(row.content), 'Unchanged row entered the strong cache');
            row.content = sentence;
            check(filter(row.content, row) === '这里安静。', 'Edited row skipped the filter');
            cache.clear();
            // 6 MiB, single copy for identical input/output. Standalone HTML bypasses sentence scanning.
            const texts = [0, 1, 2].map(i => '<div>' + '风'.repeat(1100000) + i + '</div>');
            texts.forEach(text => filter(text));
            const huge = '<div>' + '静'.repeat(1600000) + '</div>';
            check(filter(huge) === huge && !cache.has(huge) && !cache.has(texts[0]) && cache.has(texts[1]) && cache.has(texts[2]), 'Style cache budget mismatch');
        });
        await page.evaluate(() => {
            const check = (ok, message) => { if (!ok) throw Error(message); };
            let calls = 0, version = 1;
            const { contentUsesHtmlFrame: frame, renderMarkdown: render, clearCaches } = RPHubMessageRenderer.createMessageRenderer({
                replaceUserPlaceholder: text => { calls++; return text; },
                processRegex: text => text, getMemoryCitationLabel: () => String(version), getMemoryCitationVersion: () => version,
                marked: { Renderer: marked.Renderer, parse: (text, opts) => text.startsWith('扩展:')
                    ? '雨'.repeat(Number(text.slice(3))) : marked.parse(text, opts) }, DOMPurify
            });
            const hit = (fn, input, expected) => {
                const before = calls;
                const value = fn(input);
                check(calls - before === (expected ? 0 : 1), `Unexpected cache ${expected ? 'miss' : 'hit'}: ${input.slice(0, 12)}`);
                return value;
            };
            const frames = [0, 1, 2].map(i => '窗'.repeat(370000) + i);
            frames.forEach(text => hit(frame, text, false));
            check(!hit(frame, frames[1], true), 'Cached false returned as true');
            hit(frame, frames[0], false);
            const largeFrame = '<html>' + '窗'.repeat(550000) + '</html>';
            check(hit(frame, largeFrame, false) && hit(frame, largeFrame, false), 'Oversized HTML frame was misclassified');
            hit(frame, frames[2], true);

            // Short source expanded by a renderer: the retained value counts, not only the key.
            const markdown = text => render(text, 'assistant', false, false);
            const expanded = ['扩展:1500000', '扩展:1500001', '扩展:1500002'];
            expanded.forEach(text => hit(markdown, text, false));
            hit(markdown, expanded[1], true);
            hit(markdown, expanded[0], false);
            hit(markdown, '扩展:2200000', false);
            check(hit(markdown, '扩展:2200000', false).length === 2200000, 'Oversized Markdown output truncated');
            hit(markdown, expanded[2], true);
            const cite = '**线索**[M1]';
            check(hit(render, cite, false).includes('<strong>线索</strong>'), 'Markdown lost formatting');
            check(hit(render, cite, true).includes('第 1 轮'), 'Cached citation label changed');
            version++;
            check(hit(render, cite, false).includes('第 2 轮'), 'Stale citation label after renumbering');
            clearCaches();
            hit(render, cite, false);
            hit(frame, frames[2], false);
        });
        assert.deepEqual(errors, []);
        console.log('PASS standalone storage/renderer load, cache budgets, replacement, invalidation, large-item bypass, CoT, style, frames, Markdown, hashes');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
