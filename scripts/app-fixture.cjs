// 打开隔离的主界面，供数据安全、接口和样式的回归测试共用。所有外部请求都被拦下。
const fs = require('node:fs');
const path = require('node:path');
const installFiles = require('./mock-files.cjs');

const site = 'https://sta1n156.github.io/RP-Hub/';
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

// guest：再开一个域名放同一份网页，酒馆卡的脚本会改到那里运行。
async function newContext(browser, { web = path.join(__dirname, '../web'), persistFiles = false, init = [], guest = '' } = {}) {
    const root = path.resolve(web);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(installFiles, { skin: null, persistFiles });
    if (guest) await context.addInitScript(base => { window.RPLocalGuestBase = base; }, guest);
    for (const script of init) await context.addInitScript(script);
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(site) && !(guest && url.href.startsWith(guest))) return route.abort();
        const file = path.resolve(root, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
    });
    return context;
}

async function openApp(context, { ready = true } = {}) {
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.errors = [];
    page.on('pageerror', error => page.errors.push(error.message));
    await page.goto(site);
    if (!ready) return page;
    await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
    await page.evaluate(() => {
        window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
        window.wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        qa.showUserSetupModal = false;
        qa.closeAnnouncement?.();
        qa.memorySettings.enabled = false;
        // The daily reminder is unrelated and would cover the dialogs under test.
        if (qa.autoBackupConfig) qa.autoBackupConfig.enabled = false;
    });
    return page;
}

module.exports = { newContext, openApp };
