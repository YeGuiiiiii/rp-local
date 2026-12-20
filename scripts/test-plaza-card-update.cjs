const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const installFiles = require('./mock-files.cjs');
const web = path.resolve(process.argv[2] || path.join(__dirname, '..', 'web'));
const origin = 'https://sta1n156.github.io';
const plaza = 'https://rphforum.sta1n.cn';
const plazaLegacy = 'https://rphforum.zeabur.app';
const authKey = 'rphub-plaza-auth-v1';
const file = '/api/cards/plaza-fixture/download/file?receipt=fixture';
const cardName = '广场专项测试 v2.0';
const testName = 'fixture-account';

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const skin of ['classic', 'journal']) {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
            try {
                await context.addInitScript(installFiles, { skin });
                await context.addInitScript(({ authKey, testName }) => {
                    if (window.top === window)
                        localStorage.setItem(authKey, JSON.stringify({ token: 'expired-fixture', username: testName }));
                }, { authKey, testName });
                await context.route('**/*', route => {
                    const url = new URL(route.request().url());
                    if (url.origin !== origin || !url.pathname.startsWith('/RP-Hub/')) return route.abort();
                    const local = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
                    if (!local.startsWith(web + path.sep) || !fs.existsSync(local) || !fs.statSync(local).isFile())
                        return route.fulfill({ status: 404, body: '' });
                    return route.fulfill({ path: local, contentType: { '.js': 'application/javascript', '.css': 'text/css',
                        '.html': 'text/html' }[path.extname(local)] || 'application/octet-stream' });
                });
                const page = await context.newPage();
                const pageErrors = [];
                page.on('pageerror', error => pageErrors.push(error.message));
                await page.goto(origin + '/RP-Hub/');
                await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
                await page.evaluate(async ({ skin, plaza, plazaLegacy, file, cardName, testName }) => {
                    const qa = window.qa = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
                    qa.closeAnnouncement();
                    qa.showUserSetupModal = false;
                    qa.characters = [{ uuid: 'old-plaza-card', name: '广场专项测试 v1.0', first_mes: '旧开场',
                        worldInfo: [], regexScripts: [] }];
                    await RPHubStorage.saveCharacterLibrary(qa.characters);
                    await RPHubStorage.setScopedStoredValue('chat', 'old-plaza-card', [
                        { id: 'fixture-chat', role: 'user', content: '原有聊天应当保留' }
                    ]);
                    const canvas = document.createElement('canvas');
                    canvas.width = 2; canvas.height = 3;
                    canvas.getContext('2d').fillRect(0, 0, 2, 3);
                    const image = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), c => c.charCodeAt(0));
                    const data = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: cardName, first_mes: '新开场' } };
                    const png = RPHubCardUtils.injectPngTextChunk(image, 'chara', RPHubCardUtils.encodeBase64Utf8(JSON.stringify(data)));
                    const log = window.plazaLog = { searches: 0, requests: [], logins: [], files: [], released: [], checks: [] };
                    window.plazaPlan = { mode: 'ok', fileStatus: 0, sessionExpired: false };
                    const ok = value => JSON.stringify({ ok: true, value });
                    const json = value => ok(JSON.stringify(value));
                    const error = message => JSON.stringify({ ok: false, error: message });
                    const tasks = new Map();
                    Object.assign(window.RPLocalFiles, {
                        httpGetTextAuth(url, token) {
                            if (url === plaza + '/api/user/me') {
                                log.checks.push(token);
                                return plazaPlan.sessionExpired ? error('令牌无效或已过期') : json({ user: { username: testName } });
                            }
                            if (!url.startsWith(plaza + '/api/cards?')) throw Error('Unexpected search: ' + url);
                            log.searches++;
                            return json([{ id: 'plaza-fixture', name: cardName, updated_at: '2026-12-14T06:30:00Z' }]);
                        },
                        httpPostJson(url, body, token) {
                            if (url === plaza + '/api/user/login') {
                                log.logins.push({ token, username: JSON.parse(body).username });
                                return json({ token: 'fresh-fixture', user: { id: 1, username: testName } });
                            }
                            if (url !== plaza + '/api/cards/plaza-fixture/download') throw Error('Unexpected POST: ' + url);
                            log.requests.push({ token, delivery: JSON.parse(body).delivery });
                            if (token === 'expired-fixture') return error('令牌无效或已过期');
                            if (plazaPlan.mode === 'quota') return error('今日下载次数已用完');
                            if (plazaPlan.mode === 'network') return error('Read timed out');
                            if (plazaPlan.mode === 'invalid-url') return json({ download_url: 'https://outside.invalid' + file });
                            if (JSON.parse(body).delivery !== 'import') return error('此回执不能用于直接导入');
                            return json({ download_url: skin === 'classic' ? file : plazaLegacy + file });
                        },
                        startPlazaDownload(url, token, key) {
                            log.files.push({ url, token, key });
                            tasks.set(key, plazaPlan.fileStatus);
                            return ok(true);
                        },
                        pollPlazaDownload(key) {
                            const status = tasks.get(key);
                            return status ? ok({ state: 'failed', error: '下载失败 HTTP ' + status })
                                : ok({ state: 'done', received: png.byteLength, total: png.byteLength });
                        },
                        readPlazaDownloadChunk(key, offset, length) {
                            if (!tasks.has(key)) return error('Missing download task');
                            return ok({ base64: btoa(String.fromCharCode(...png.slice(offset, offset + length))) });
                        },
                        releasePlazaDownload(key) { tasks.delete(key); log.released.push(key); return ok(true); }
                    });
                    if (qa.classicUi !== (skin === 'classic')) throw Error('Wrong layout: ' + skin);
                    await qa.openCardUpdateCheck(0);
                }, { skin, plaza, plazaLegacy, file, cardName, testName });

                const download = page.getByRole('button', { name: '下载并导入', exact: true });
                const username = page.getByPlaceholder('广场用户名');
                const token = () => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.token || null, authKey);
                const log = () => page.evaluate(() => plazaLog);
                const signIn = async () => {
                    const before = await log();
                    assert.equal(await username.inputValue(), testName);
                    await page.getByPlaceholder('密码', { exact: true }).fill('fixture-password');
                    await page.getByRole('button', { name: '登录广场', exact: true }).click();
                    await username.waitFor({ state: 'hidden' });
                    assert.equal(await token(), 'fresh-fixture');
                    const after = await log();
                    assert.deepEqual(after.logins.at(-1), { token: '', username: testName });
                    assert.equal(after.searches, before.searches, 'Signing in must retain search results');
                    assert.equal(after.requests.length, before.requests.length, 'Signing in must not reissue a download');
                };

                await page.getByText(cardName, { exact: true }).waitFor();
                await download.click();
                await username.waitFor({ timeout: 4000 });
                assert.equal(await token(), null, 'The rejected token must be removed');
                assert.equal((await log()).files.length, 0);
                if (skin === 'classic') {
                    await page.getByRole('button', { name: '收起', exact: true }).click();
                    await username.waitFor({ state: 'hidden' });
                    await download.click();
                    await username.waitFor();
                    assert.equal((await log()).requests.length, 1, 'Guest click must only open the login form');
                }
                await signIn();

                if (skin === 'classic') {
                    const failDownload = async (plan, text) => {
                        await page.evaluate(plan => { plazaPlan = plan; }, plan);
                        await download.click();
                        await page.getByRole('status').getByText(text, { exact: true }).waitFor();
                        assert.equal(await token(), 'fresh-fixture', 'Unrelated failures must keep the session');
                        assert.equal(await username.isVisible(), false);
                    };
                    await failDownload({ mode: 'quota' }, '今日下载次数已用完');
                    await failDownload({ mode: 'network' }, 'Read timed out');
                    await failDownload({ mode: 'invalid-url' }, '广场返回的下载地址无效');
                    assert.equal((await log()).files.length, 0, 'A foreign URL must not receive the token');
                    await failDownload({ fileStatus: 403 }, '下载失败 HTTP 403');
                    await page.evaluate(() => { plazaPlan = { fileStatus: 401, sessionExpired: true }; });
                    await download.click();
                    await username.waitFor();
                    assert.equal(await token(), null);
                    assert.deepEqual((await log()).checks, ['fresh-fixture', 'fresh-fixture']);
                    await signIn();
                    await page.evaluate(() => { plazaPlan = {}; });
                }

                const autoMigrate = skin === 'classic';
                if (!autoMigrate) await page.getByRole('checkbox', { name: /下载导入后直接迁移/ }).uncheck();
                const before = await log();
                await download.evaluate(button => { button.click(); button.click(); });
                await page.waitForFunction(name => !qa.migrateDownloadState.busy && qa.characters.some(card => card.name === name), cardName);
                if (autoMigrate) await page.getByText('迁移结果', { exact: true }).waitFor();
                const after = await log();
                assert.deepEqual(after.requests.slice(before.requests.length), [{ token: 'fresh-fixture', delivery: 'import' }]);
                assert.equal(after.files.length, before.files.length + 1);
                assert.equal(after.files.at(-1).url, (skin === 'classic' ? plaza : plazaLegacy) + file);
                assert.equal(after.files.at(-1).token, 'fresh-fixture');
                assert.deepEqual(after.released, after.files.map(entry => entry.key));
                const saved = await page.evaluate(async name => {
                    const list = await RPHubStorage.getStoredValue('characters');
                    const id = list.find(card => card.name === name)?.uuid;
                    return { old: list.some(card => card.uuid === 'old-plaza-card'), found: !!id,
                        source: (await RPHubStorage.getScopedStoredValue('chat', 'old-plaza-card'))?.[0]?.content,
                        copied: !!id && (await RPHubStorage.getScopedStoredValue('chat', id))?.[0]?.content };
                }, cardName);
                assert.equal(saved.old && saved.found, true);
                assert.equal(saved.source, '原有聊天应当保留');
                assert.equal(saved.copied, autoMigrate ? saved.source : undefined);
                assert.deepEqual(pageErrors, []);
                console.log('PASS ' + skin + ': stale login recovery, single import request, ' + (autoMigrate ? 'saved migration and failure handling' : 'manual migration choice'));
            } finally { await context.close(); }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
