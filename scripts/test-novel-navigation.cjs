const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(__dirname, '..', 'web'));
const origin = 'https://sta1n156.github.io';
const mount = '/RP-Hub/';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css' };

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin || !url.pathname.startsWith(mount)) return route.abort();
            const file = path.resolve(web, url.pathname.slice(mount.length));
            if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                return route.fulfill({ status: 404, body: '' });
            }
            return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
        });
        await page.goto(origin + mount + 'novel/index.html');
        await page.waitForFunction(() => {
            const app = document.getElementById('app').__vue_app__;
            return (app?._instance || app?._container?._vnode?.component)?.setupState?.currentBookId;
        });
        const paragraphBreak = String.fromCharCode(10, 10);
        await page.evaluate(paragraphBreak => {
            const app = document.getElementById('app').__vue_app__;
            window.novelQA = (app._instance || app._container._vnode.component).setupState;
            const filler = ('正文。' + paragraphBreak).repeat(65);
            const matches = ('**远处标记**' + paragraphBreak + '后文。' + paragraphBreak).repeat(6);
            novelQA.chapters = [
                { title: '起点', content: '短章', isExpanded: false },
                { title: '目标', content: filler + matches, isExpanded: false }
            ];
            window.chapterScrolls = [];
            const scrollIntoView = Element.prototype.scrollIntoView;
            Element.prototype.scrollIntoView = function (options) {
                if (this.id.startsWith('match-')) chapterScrolls.push(this.id);
                return scrollIntoView.call(this, options);
            };
            novelQA.searchQuery = '远处标记';
            novelQA.performSearch();
            novelQA.jumpToMatch(2);
        }, paragraphBreak);
        await page.waitForFunction(() => chapterScrolls.includes('match-2'));
        await page.waitForFunction(() => {
            const mark = document.getElementById('match-2').getBoundingClientRect();
            const main = document.querySelector('main').getBoundingClientRect();
            return mark.top >= main.top && mark.bottom <= main.bottom;
        });
        assert.deepEqual(await page.evaluate(() => chapterScrolls), ['match-2']);
        assert.equal(await page.locator('mark.is-current').innerText(), '远处标记');

        await page.evaluate(paragraphBreak => {
            novelQA.chapters[1].content += paragraphBreak + ('新增段落。' + paragraphBreak).repeat(25);
        }, paragraphBreak);
        await page.waitForFunction(() => {
            const content = document.getElementById('chapter-content-1');
            return content.textContent.includes('新增段落。') && content.clientHeight >= content.scrollHeight - 1;
        });
        await page.evaluate(() => {
            novelQA.toggleChapter(1);
            novelQA.jumpToMatch(1);
            novelQA.toggleChapter(1);
        });
        await page.waitForFunction(() => document.querySelectorAll('.chapter-accordion.expanded').length === 0);
        assert.deepEqual(await page.evaluate(() => chapterScrolls), ['match-2']);
        assert.equal(await page.evaluate(() => novelQA.currentChapterIndex), -1);
        assert.deepEqual(errors, []);
        console.log('PASS novel: latest search scroll, dynamic chapter height, collapse cancels pending scroll');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
