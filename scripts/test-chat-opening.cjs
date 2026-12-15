// 通过真实页面发消息，只统计合成开场白；不写入真实用户库。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const base = 'https://sta1n156.github.io/RP-Hub/';
const opening = '雪落在钟楼。🌸';
const cases = [
    ['original', [['assistant', opening]], 1],
    ['imported', [['assistant', '<cot>导入时的思考</cot> ' + opening]], 1],
    ['whitespace', [['assistant', '\n  ' + opening + ' \n']], 1],
    ['system', [['system', '提示'], ['assistant', opening]], 1],
    ['missing', [['user', '出门'], ['assistant', '天亮了']], 1],
    ['edited', [['assistant', '改过的首楼']], 1],
    ['repeated', [['assistant', opening], ['user', '再说一次'], ['assistant', opening]], 2],
    ['laterOnly', [['user', '再说一次'], ['assistant', opening]], 2]
];

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ serviceWorkers: 'block' });
        const posts = [], errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(require('./mock-files.cjs'), { persistFiles: false });
        await page.route('**/*', route => {
            const req = route.request(), url = new URL(req.url());
            if (url.hostname === 'chat.test') {
                const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type',
                    'access-control-allow-methods': 'GET,POST,OPTIONS' };
                if (req.method() === 'OPTIONS') return route.fulfill({ headers, body: '' });
                if (req.method() === 'GET') return route.fulfill({ headers, json: { data: [] } });
                posts.push(req.postDataJSON().messages.map(m => m.content).join('\n'));
                return route.fulfill({ headers, json: { choices: [{ message: { content: '收到' } }] } });
            }
            if (!url.href.startsWith(base)) return route.abort();
            const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
            return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
                ? route.fulfill({ path: file }) : route.abort();
        });
        await page.goto(base);
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(async opening => {
            window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            qa.showUserSetupModal = qa.showAnnouncement = qa.memorySettings.enabled = false;
            qa.characters = [{ uuid: 'opening', name: '测试', first_mes: opening, personality: '钟楼守卫',
                worldInfo: [], regexScripts: [], uiTemplates: [] }];
            await RPHubStorage.setStoredValue('characters', RPHubStorage.cloneForStorage(qa.characters));
            await qa.selectCharacter(0);
            Object.assign(qa.settings, { apiUrl: 'https://chat.test/v1', apiKey: 'TEST', model: 'test', stream: false });
        }, opening);
        const actual = {};
        for (const [name, history] of cases) {
            const saved = await page.evaluate(async history => {
                qa.chatHistory = history.map(([role, content], index) => ({ id: 'source-' + index, role, content }));
                qa.userInput = '继续敲钟';
                await Vue.nextTick();
                await qa.sendMessage();
                return qa.chatHistory.slice(0, history.length).map(m => [m.role, m.content]);
            }, history);
            assert.deepEqual(saved, history);
            const text = posts.at(-1);
            assert.ok(text.includes('钟楼守卫') && text.includes('继续敲钟'));
            if (name === 'edited') assert.ok(text.includes('改过的首楼'));
            actual[name] = text.split(opening).length - 1;
        }
        assert.equal(posts.length, cases.length);
        assert.deepEqual(errors, []);
        console.log('Opening counts:', actual);
        assert.deepEqual(actual, Object.fromEntries(cases.map(([name, , n]) => [name, n])));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
