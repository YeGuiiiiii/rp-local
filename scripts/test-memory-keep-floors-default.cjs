const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '..');
const web = process.env.RPHUB_TEST_WEB_ROOT || path.join(root, 'web');
const output = process.env.RPHUB_TEST_OUTPUT_DIR || path.join(root, 'verification/memory-keep-floors');
const marker = 'rphub.memory.keep-floors-80-migrated';
fs.mkdirSync(output, { recursive: true });

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await context.addInitScript(require('./mock-files.cjs'), { skin: null, persistFiles: false });
    await context.addInitScript(() => {
        try { localStorage.setItem('rp-local-release-shown', '500'); } catch (_) {}
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'https://sta1n156.github.io') return route.abort();
        const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
        if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            return route.fulfill({ status: 404, body: '' });
        }
        return route.fulfill({ path: file, contentType: ({
            '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css'
        })[path.extname(file)] || 'application/octet-stream' });
    });
    const boot = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            window.__qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            __qa.showUserSetupModal = false;
            __qa.showAnnouncement = false;
            __qa.closeAnnouncement();
        });
    };
    const seed = async (floors, markMigrated) => {
        await page.evaluate(async ({ floors, markMigrated, marker }) => {
            await RPHubStorage.setStoredValue('memory_settings', { summaryKeepFloors: floors, enabled: false });
            if (markMigrated) localStorage.setItem(marker, '1');
            else localStorage.removeItem(marker);
        }, { floors, markMigrated, marker });
        await page.reload();
        await boot();
        return page.evaluate(() => __qa.memorySettings.summaryKeepFloors);
    };

    try {
        await page.goto('https://sta1n156.github.io/RP-Hub/');
        await boot();
        const fresh = await page.evaluate(() => __qa.memorySettings.summaryKeepFloors);
        assert.equal(fresh, 80, 'Fresh install must use official default 80');
        assert.equal(await page.evaluate(() => __qa.keepFloorsSliderMax), 80,
            'Slider maximum must be capped at 80');

        const migrated = await seed(20, false);
        assert.equal(migrated, 80, 'Legacy default 20 must migrate to 80 once');

        const custom = await seed(64, false);
        assert.equal(custom, 64, 'A non-default custom value must not be overwritten');

        const capped = await seed(300, false);
        assert.equal(capped, 80, 'An existing value above 80 must be clamped to 80');

        const keptTwenty = await seed(20, true);
        assert.equal(keptTwenty, 20, 'An explicitly chosen 20 must survive after the one-time migration marker');

        assert.deepEqual(pageErrors, []);
        const report = { fresh, max: 80, migrated, custom, capped, keptTwenty, marker, pageErrors };
        fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report, null, 2));
        console.log('PASS memory keep-floors default 80 and one-time migration');
    } finally {
        await context.close();
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
