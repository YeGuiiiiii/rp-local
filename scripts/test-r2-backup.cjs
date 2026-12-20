const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');

// Point this test at a disposable Wrangler local HTTPS Worker and test bucket.
const endpoint = process.env.RPHUB_TEST_R2_URL || 'https://127.0.0.1:17837';
const token = process.env.RPHUB_TEST_R2_TOKEN || '2'.repeat(64);
const sourceWeb = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const targetWeb = path.resolve(process.argv[3] || sourceWeb);
const androidOrigin = 'https://sta1n156.github.io/RP-Hub/';
const desktopOrigin = 'http://127.0.0.1:17838/RP-Hub/';
const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html' };
const backupName = 'R2_双端验证-' + Date.now() + '.json';

async function openApp(browser, site, viewport, web) {
    const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true, serviceWorkers: 'block' });
    await context.grantPermissions(['local-network-access'], { origin: new URL(site).origin });
    await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER)));
    await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin === endpoint) return route.continue();
        if (!url.href.startsWith(site)) return route.abort();
        const file = path.resolve(web, decodeURIComponent(url.pathname.slice('/RP-Hub/'.length)) || 'index.html');
        return file.startsWith(web + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()
            ? route.fulfill({ path: file, ...(mime[path.extname(file)] ? { contentType: mime[path.extname(file)] } : {}) }) : route.abort();
    });
    const page = await context.newPage();
    await page.goto(site);
    const section = page.getByRole('region', { name: 'Cloudflare R2 备份' });
    const summary = section.locator('summary');
    const enter = async () => {
        await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
        await page.evaluate(() => {
            const setup = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
            window.__qa = setup;
            setup.showAnnouncement = false;
            setup.showUserSetupModal = false;
            setup.showConfirmModal = false;
            setup.autoBackupConfig.enabled = false;
            setup.isNavigationOpen = false;
            setup.onlineOpen = false;
            setup.navigateWorkspace('backup');
        });
        await summary.waitFor();
        assert.equal(await section.locator('details').evaluate(details => details.open), false);
        assert.ok((await section.boundingBox()).height <= (await summary.boundingBox()).height + 2,
            'the folded R2 entry only occupies its header');
    };
    await enter();
    const connect = async (valid, first = false) => {
        await summary.press('Enter');
        await section.getByRole('button', { name: first ? '开通 R2 备份' : '连接已有接口' }).click();
        if (first) {
            const deploy = new URL(await section.getByRole('link', { name: '前往 Cloudflare 开通' }).getAttribute('href'));
            assert.equal(deploy.origin, 'https://deploy.workers.cloudflare.com');
            assert.ok(deploy.searchParams.get('url').endsWith('/cloudflare/r2-backup'));
        }
        const address = section.getByLabel('Worker 地址', { exact: true });
        const secret = section.getByLabel('备份口令', { exact: true });
        const draft = valid ? token : '3'.repeat(64);
        await address.fill(endpoint);
        await secret.fill(draft);
        if (first) {
            await section.getByLabel('显示口令', { exact: true }).check();
            assert.equal(await secret.getAttribute('type'), 'text');
            await summary.click();
            await secret.waitFor({ state: 'hidden' });
            await summary.click();
            await secret.waitFor();
            assert.equal(await secret.getAttribute('type'), 'password');
            assert.equal(await address.inputValue(), endpoint);
            assert.equal(await secret.inputValue(), draft);
        }
        await section.getByRole('button', { name: '验证并保存' }).click();
        if (valid) await section.getByRole('button', { name: '备份到 R2' }).waitFor();
        else {
            const alert = section.getByRole('alert');
            await alert.waitFor();
            assert.match(await alert.innerText(), /备份口令不匹配/);
        }
    };
    return { page, context, section, summary, enter, connect };
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-certificate-errors'] });
    try {
        const source = await openApp(browser, androidOrigin, { width: 390, height: 844 }, sourceWeb);
        const target = await openApp(browser, desktopOrigin, { width: 1280, height: 900 }, targetWeb);
        await source.connect(false, true);
        assert.equal(await source.section.getByRole('button', { name: '备份到 R2' }).count(), 0);
        await source.section.getByLabel('备份口令', { exact: true }).fill(token);
        await source.section.getByRole('button', { name: '验证并保存' }).click();
        await source.section.getByRole('button', { name: '备份到 R2' }).waitFor();
        await source.page.evaluate(async name => {
            __qa.settings.apiKey = 'qa-known-api-secret';
            __qa.backupScope.secrets = true;
            __qa.backupUi.filename = name;
            localStorage.setItem('qa-r2-preference', '保留🪷');
            await RPHubStorage.setStoredValue('characters', [{ uuid: 'r2-source', name: 'R2 测试卡',
                first_mes: '开场', extensionField: { title: '未知字段🌒' } }]);
            const memoryState = await RPHubStorage.readMemoryState('r2-source');
            await RPHubStorage.setScopedStoredValue('classic_memories', 'r2-source', [{ classicMemory: true, turn: 1, summary: '已恢复记忆' }], { memoryState });
            await RPHubStorage.setScopedStoredValue('chat', 'r2-source', Array.from({ length: 12 }, (_, index) => ({
                id: 'r2-chat-' + index, role: index % 2 === 0 ? 'user' : 'assistant',
                content: index + ' ' + '云🌘'.repeat(138000) + ' 唯一末尾'
            })));
        }, backupName);
        await target.page.evaluate(() => RPHubStorage.setStoredValue('characters', [{ uuid: 'r2-existing', name: '本机保留卡' }]));

        const progress = source.page.getByRole('region', { name: '导出备份' });
        const upload = () => source.section.getByRole('button', { name: '备份到 R2' }).click();
        let partWrites = 0, publishes = 0, cancellations = 0;
        let mode = 'retry';
        let releasePart, reachedPart;
        const partStarted = new Promise(resolve => { reachedPart = resolve; });
        const holdPart = new Promise(resolve => { releasePart = resolve; });
        await source.page.route(endpoint + '/v1/uploads/**', async route => {
            const method = route.request().method();
            const pathname = new URL(route.request().url()).pathname;
            if (method === 'PUT') {
                partWrites++;
                if (mode === 'cancel') {
                    reachedPart();
                    await holdPart;
                    return route.abort().catch(() => {});
                }
                if (partWrites === 1) {
                    const receipt = await route.fetch();
                    if (!receipt.ok()) return route.fulfill({ response: receipt });
                    return route.abort('connectionreset');
                }
            } else if (method === 'POST' && pathname.endsWith('/complete')) {
                publishes++;
                if (publishes === 1) {
                    const receipt = await route.fetch();
                    if (!receipt.ok()) {
                        console.error('complete rejected:', receipt.status(), await receipt.text());
                        return route.fulfill({ response: receipt });
                    }
                    return route.abort('connectionreset');
                }
            } else if (method === 'DELETE') cancellations++;
            return route.continue();
        });
        await upload();
        await progress.getByText('R2 备份已保存', { exact: true }).waitFor({ timeout: 45000 });
        assert.ok(partWrites >= 3, 'at least two parts plus a retried part');
        assert.equal(publishes, 2, 'the completion receipt can be retried');
        await source.section.getByText(backupName, { exact: true }).waitFor();

        const api = source.context.request;
        assert.equal((await api.get(endpoint + '/v1/backups')).status(), 401);
        const preflight = await api.fetch(endpoint + '/v1/uploads', { method: 'OPTIONS', headers: {
            Origin: new URL(androidOrigin).origin, 'Access-Control-Request-Method': 'PUT',
            'Access-Control-Request-Headers': 'authorization,x-rp-upload-id'
        } });
        assert.equal(preflight.status(), 204);
        assert.equal(preflight.headers()['access-control-allow-origin'], '*');
        const headers = { Authorization: 'Bearer ' + token };
        const getFiles = async () => (await (await api.get(endpoint + '/v1/backups', { headers })).json()).files;
        const files = await getFiles();
        const matching = files.filter(file => file.fileName === backupName);
        assert.equal(matching.length, 1);
        const [file] = matching;
        const downloadUrl = endpoint + '/v1/backups/' + file.id;
        assert.equal((await api.get(downloadUrl)).status(), 401);
        const output = await (await api.get(downloadUrl, { headers })).body();
        assert.equal(output.length, file.sizeBytes);
        assert.ok(output.length > 5 * 1048576);
        assert.ok(!output.includes(token) && !output.includes('qa-known-api-secret'));
        const decoded = JSON.parse(output);
        assert.equal(decoded.version, 8);
        assert.equal(decoded.entries.find(entry => entry.key === '__ls__:qa-r2-preference').value, '保留🪷');
        assert.equal(decoded.webStorage.localStorage['qa-r2-preference'], '保留🪷');

        mode = 'cancel';
        await upload();
        await Promise.race([partStarted, progress.getByRole('button', { name: '重试备份' }).waitFor({ timeout: 15000 })]);
        try { await progress.getByRole('button', { name: '取消备份' }).click({ timeout: 5000 }); }
        finally { releasePart(); }
        await progress.getByText('备份已取消', { exact: true }).waitFor();
        assert.equal(cancellations, 1);
        assert.deepEqual(await getFiles(), files);

        await target.connect(true);
        const restore = () => target.section.locator('.backup-file').filter({ hasText: backupName }).getByRole('button', { name: '查看并恢复' }).click();
        const dialog = target.page.getByRole('dialog', { name: '导入备份' });
        const openRestore = async () => {
            await restore();
            await dialog.getByRole('heading', { name: '快速恢复' }).waitFor();
            await dialog.getByRole('button', { name: '确认恢复', exact: true }).click();
        };
        let downloadAttempts = 0;
        await target.page.route(downloadUrl, async route => {
            if (route.request().method() !== 'GET') return route.continue();
            downloadAttempts++;
            if (downloadAttempts === 1) {
                return route.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' });
            }
            return route.continue();
        });
        await openRestore();
        await dialog.getByRole('heading', { name: '这次没有导入成功' }).waitFor();
        assert.deepEqual(await target.page.evaluate(async () => (await RPHubStorage.readCharacterDirectory()).map(item => item.uuid)), ['r2-existing']);
        await dialog.getByRole('button', { name: '关闭导入弹窗' }).click();
        await Promise.all([target.page.waitForEvent('domcontentloaded', { timeout: 45000 }), openRestore()]);
        await target.enter();
        await target.summary.click();
        await target.section.getByText(backupName, { exact: true }).waitFor();
        const restored = await target.page.evaluate(async () => {
            const cards = await RPHubStorage.readCharacterDirectory();
            const card = await RPHubStorage.readCharacter(cards.find(item => item.uuid === 'r2-source'));
            const chats = await RPHubStorage.getScopedStoredValue('chat', 'r2-source');
            const memory = await RPHubStorage.getScopedStoredValue('classic_memories', 'r2-source');
            return { ids: cards.map(item => item.uuid), extensionField: card.extensionField,
                count: chats.length, last: chats[11]?.content.slice(-5), memory: memory[0]?.summary };
        });
        assert.deepEqual(restored.ids, ['r2-source'], 'confirmed quick restore follows the complete-backup replacement behavior');
        assert.deepEqual(restored.extensionField, { title: '未知字段🌒' });
        assert.equal(restored.count, 12);
        assert.equal(restored.last, ' 唯一末尾');
        assert.equal(restored.memory, '已恢复记忆');
        console.log(JSON.stringify({ ok: true, bytes: output.length, partWrites, publishes, cancellations, downloadAttempts }));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
