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

        await page.evaluate(() => localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER)));
        await page.goto(origin + mount + 'index.html');
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            const app = document.getElementById('app').__vue_app__;
            const state = (app._instance || app._container._vnode.component).setupState;
            state.showUserSetupModal = false;
            state.navigateWorkspace('novel');
        });
        const frameElement = await page.waitForSelector('iframe[src*="novel/index.html"]');
        const novelFrame = await frameElement.contentFrame();
        await novelFrame.waitForFunction(() => {
            const app = document.getElementById('app')?.__vue_app__;
            return (app?._instance || app?._container?._vnode?.component)?.setupState?.currentBookId;
        });
        const chapter = { title: '第一章 · 雨夜', content: '**灯亮了。**\n\n第二段 🌙', isExpanded: true };
        const expected = chapter.title + '\n\n' + chapter.content;
        await novelFrame.evaluate(chapter => {
            const app = document.getElementById('app').__vue_app__;
            window.novelQA = (app._instance || app._container._vnode.component).setupState;
            novelQA.chapters = [chapter];
        }, chapter);
        const scenarios = [
            { native: 'success', browser: 'denied', calls: ['native'], success: true },
            { native: 'success', browser: 'missing', calls: ['native'], success: true },
            { native: 'missing', browser: 'success', calls: ['browser'], success: true },
            { native: 'false', browser: 'success', calls: ['native', 'browser'], success: true },
            { native: 'throws', browser: 'success', calls: ['native', 'browser'], success: true },
            { native: 'false', browser: 'denied', calls: ['native', 'browser'], success: false },
            { native: 'missing', browser: 'missing', calls: [], success: false },
        ];
        for (const scenario of scenarios) {
            await novelFrame.evaluate(({ native, browser }) => {
                novelQA.toast.show = false;
                window.copyAttempts = [];
                window.AndroidBridge = native === 'missing' ? undefined : {
                    copyText(text) {
                        copyAttempts.push(['native', text]);
                        if (native === 'throws') throw new Error('Native clipboard unavailable');
                        return native === 'success';
                    }
                };
                Object.defineProperty(navigator, 'clipboard', { configurable: true,
                    value: browser === 'missing' ? undefined : {
                        async writeText(text) {
                            copyAttempts.push(['browser', text]);
                            if (browser === 'denied') throw new DOMException('Write permission denied', 'NotAllowedError');
                        }
                    }
                });
            }, scenario);
            await novelFrame.getByRole('button', { name: '复制', exact: true }).click({ timeout: 5000 });
            const toast = await novelFrame.waitForFunction(() => novelQA.toast.show && {
                message: novelQA.toast.message, type: novelQA.toast.type
            }, null, { timeout: 4000 });
            assert.deepEqual(await toast.jsonValue(), scenario.success
                ? { message: '章节内容已复制', type: 'success' }
                : { message: '复制失败，请长按正文手动复制', type: 'error' },
                'Novel clipboard: native ' + scenario.native + ', browser ' + scenario.browser);
            assert.deepEqual(await novelFrame.evaluate(() => copyAttempts), scenario.calls.map(kind => [kind, expected]));
        }
        assert.deepEqual(errors, []);
        console.log('PASS novel: embedded chapter clipboard with native priority, browser fallback and failure feedback');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
