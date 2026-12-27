const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const root = path.resolve(__dirname, '..');
const web = path.resolve(process.env.RPHUB_TEST_WEB_DIR || path.join(root, 'web'));
const output = path.resolve(process.env.RPHUB_GALLERY_TEST_OUTPUT || path.join(root, 'verification/gallery-management'));
const origin = 'https://sta1n156.github.io';

async function seed(page, skin) {
  await page.evaluate(async skin => {
    const app = document.getElementById('app').__vue_app__._container._vnode.component.setupState;
    app.closeAnnouncement();
    app.showUserSetupModal = false;
    app.autoBackupConfig.enabled = false;
    app.user.name = '图库测试';
    app.characters = [
      { uuid: 'album-a', name: '青山来信', avatar: '/fixture.png', worldInfo: [], regexScripts: [], uiTemplates: [] },
      { uuid: 'album-b', name: '晚风漫记', avatar: '/fixture.png', worldInfo: [], regexScripts: [], uiTemplates: [] }
    ];
    RPThemePacks.set(skin);
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext('2d');
    const colors = ['#305a65', '#83634e', '#694e73', '#638462'];
    const samples = [];
    for (const color of colors) {
      ctx.fillStyle = color; ctx.fillRect(0, 0, 160, 90);
      ctx.fillStyle = '#e4e8db'; ctx.fillRect(samples.length * 20, 30, 65, 28);
      samples.push(await new Promise(resolve => canvas.toBlob(resolve, 'image/png')));
    }
    const write = (name, schema, entries) => new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => schema(request.result);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('images', 'readwrite');
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
        const store = tx.objectStore('images');
        for (const entry of entries) store.put(entry);
      };
    });
    await write('RPHubImageVaultV1', db => {
      const store = db.createObjectStore('images', { keyPath: 'k' });
      store.createIndex('g', 'g'); store.createIndex('a', 'a'); db.createObjectStore('meta', { keyPath: 'k' });
    }, Array.from({ length: 70 }, (_, i) => ({
      k: 'vault-' + String(i).padStart(3, '0'), owner: i % 8 === 0 ? 'album-b' : 'album-a', b: samples[i % samples.length]
    })));
    await write('RPHubGalleryDB', db => {
      const store = db.createObjectStore('images', { keyPath: 'id' });
      store.createIndex('byCreatedAt', 'createdAt'); store.createIndex('byKind', 'kind');
    }, Array.from({ length: 100 }, (_, i) => ({
      id: 'history-' + i, createdAt: i, thumb: samples[i % colors.length], tag: '图片 ' + i,
      kind: i % 3 === 1 ? 'upload' : 'gen', source: ['remote', 'data', 'content'][i % 3],
      characterId: i % 2 ? 'album-a' : 'album-b', characterName: i % 2 ? '青山来信' : '晚风漫记',
      originUrl: i % 3 === 1 ? '' : '/fixture.png'
    })));
    window.__qa = app;
  }, skin);
}

async function createPage(browser, width, height, skin, errors) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('rp-local-release-shown', String(Number.MAX_SAFE_INTEGER)));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/fixture.png') return route.fulfill({ path: path.join(root, 'dist/app-icon.png'), contentType: 'image/png' });
    const file = path.resolve(web, url.pathname.slice('/RP-Hub/'.length) || 'index.html');
    if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
    return route.fulfill({ path: file, contentType: ({ '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png' })[path.extname(file)] });
  });
  await page.goto(origin + '/RP-Hub/');
  await page.waitForFunction(() => window.__rpDataReady && !document.querySelector('.entry-transition'));
  await seed(page, skin);
  await page.evaluate(() => { __qa.showUserSetupModal = false; });
  return { context, page };
}

function button(scope, name) { return scope.getByRole('button', { name, exact: true }); }
function back(page) { return page.evaluate(() => window.rphubHandleBack()); }
async function batchActionsVisible(bar) {
  await bar.waitFor();
  const result = await bar.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const count = el.querySelector('.shell-gallery-count, .rphub-gal-count');
    const text = document.createRange();
    text.selectNodeContents(count);
    return {
      withinViewport: rect.top >= -1 && rect.left >= -1 && rect.bottom <= innerHeight + 1 && rect.right <= innerWidth + 1,
      countLines: text.getClientRects().length,
      clipped: Array.from(el.querySelectorAll('button')).filter(button => !button.hidden && !button.disabled).flatMap(button => {
        const bounds = button.getBoundingClientRect();
        const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        return button.contains(hit) ? [] : [button.textContent.trim()];
      }),
      barTop: rect.top,
      barBottom: rect.bottom,
      viewportHeight: innerHeight
    };
  });
  assert.ok(result.withinViewport, 'Batch controls left the viewport: ' + JSON.stringify(result));
  assert.equal(result.countLines, 1, 'The selected count should stay on one line');
  assert.deepEqual(result.clipped, [], 'Enabled batch controls must be tappable without scrolling');
  return result;
}

async function noOverflow(page) {
  const overflow = await page.evaluate(() => Array.from(document.querySelectorAll(
    '.shell-image-management, .shell-image-management-tabs, .rphub-gal-filters, .rphub-gal-actions, .shell-gallery-actions'
  )).filter(el => el.offsetWidth && el.scrollWidth > el.clientWidth + 2).map(el => el.className));
  assert.deepEqual(overflow, []);
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  fs.mkdirSync(output, { recursive: true });
  try {
    for (const [width, height, skin] of [[320, 615, 'vampire'], [390, 844, 'classic'], [1280, 844, 'classic']]) {
      const { context, page } = await createPage(browser, width, height, skin, errors);
      const classic = skin === 'classic';
      const nav = page.getByRole('navigation', { name: '主导航' });
      if (classic) {
        await button(page, '打开导航').click();
        assert.equal(await page.locator('.app-navigation-section').filter({ has: page.getByRole('heading', { name: '高级', exact: true }) })
          .getByRole('button', { name: '图片管理', exact: true }).count(), 1);
      } else {
        assert.equal(await button(nav, '画廊').count(), 0);
        assert.equal(await button(nav, '图片管理').count(), 0);
        await button(nav, '高级').click();
      }
      await button(page, '图片管理').click();
      const management = page.locator('.shell-image-management');
      const albumTab = management.getByRole('tab', { name: '角色相册' });
      const historyTab = management.getByRole('tab', { name: '聊天图片历史' });
      await management.getByRole('heading', { name: '图片管理' }).waitFor();
      assert.equal(await albumTab.getAttribute('aria-selected'), 'true');
      await button(management, '打开相簿：青山来信').click();
      await button(management, '第 48 张图片').waitFor();
      assert.equal(await management.locator('.shell-photo-cell').count(), 48);
      assert.equal(await management.locator('.shell-photo-cell img').first().evaluate(el => getComputedStyle(el).objectFit), 'contain');
      await button(management, '第 48 张图片').click();
      const viewer = page.getByRole('dialog', { name: '查看图片' });
      await button(viewer, '下一张图片').click();
      await viewer.getByText('49 / 61', { exact: true }).waitFor();
      assert.equal(await back(page), true);
      await viewer.waitFor({ state: 'hidden' });
      await button(management, '选择').click();
      const albumBatch = management.locator('.shell-gallery-actions');
      const albumGridScroll = management.locator('.shell-gallery-scroll');
      const barAtTop = await batchActionsVisible(albumBatch);
      const scroll = await albumGridScroll.evaluate(el => {
        el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
        return el.scrollTop;
      });
      assert.ok(scroll > 0, 'The album grid should scroll independently');
      const barInMiddle = await batchActionsVisible(albumBatch);
      assert.ok(Math.abs(barInMiddle.barTop - barAtTop.barTop) <= 1, 'The toolbar moved with the scrolling grid');
      const visibleIndex = await albumGridScroll.evaluate(el => {
        const view = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('.shell-photo-cell')).findIndex(tile => {
          const rect = tile.getBoundingClientRect();
          return rect.bottom > view.top + 42 && rect.top < view.bottom - 42;
        });
      });
      assert.ok(visibleIndex > 0);
      await button(management, '第 ' + (visibleIndex + 1) + ' 张图片').click();
      await albumBatch.getByText('已选 1 张', { exact: true }).waitFor();
      const selectedScroll = await albumGridScroll.evaluate(el => el.scrollTop);
      await batchActionsVisible(albumBatch);
      if (width <= 390) await page.screenshot({ path: path.join(output, width + '-角色相册多选.png') });
      await button(albumBatch, '全选当前已加载').click();
      assert.equal(await management.locator('.shell-photo-cell[aria-pressed="true"]').count(), 61);
      assert.equal(await albumGridScroll.evaluate(el => el.scrollTop), selectedScroll, 'Using the toolbar unexpectedly moved the image list');
      await albumGridScroll.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const barAtEnd = await batchActionsVisible(albumBatch);
      const endOfGrid = await management.locator('.shell-photo-cell').last().evaluate(el => el.getBoundingClientRect().bottom);
      assert.ok(endOfGrid <= barAtEnd.barTop + 1, 'The toolbar should not cover the last row');
      const declined = page.waitForEvent('dialog').then(async dialog => {
        assert.match(dialog.message(), /61 张本地图片/);
        await dialog.dismiss();
      });
      await button(albumBatch, '删除').click();
      await declined;
      assert.equal(await management.locator('.shell-photo-cell[aria-pressed="true"]').count(), 61);
      await noOverflow(page);
      assert.equal(await back(page), true);
      await albumBatch.waitFor({ state: 'hidden' });
      assert.equal(await back(page), true);
      await button(management, '打开相簿：青山来信').waitFor();
      await page.evaluate(() => {
        const original = IDBObjectStore.prototype.openCursor;
        IDBObjectStore.prototype.openCursor = function (...args) {
          if (this.transaction.db.name === 'RPHubGalleryDB') {
            IDBObjectStore.prototype.openCursor = original;
            throw new Error('模拟图库读取失败');
          }
          return original.apply(this, args);
        };
      });
      await albumTab.press('ArrowRight');
      assert.equal(await historyTab.getAttribute('aria-selected'), 'true');
      const history = management.getByRole('tabpanel', { name: '聊天图片历史' });
      const firstImage = history.locator('.rphub-gal-item').first();
      await history.getByText('聊天图片历史读取失败，请重试。').waitFor();
      await button(history, '重新读取').click();
      await history.getByText(/共 100 张 · 已加载 48 张/).waitFor();
      assert.equal(await history.locator('.rphub-gal-item').count(), 48);
      assert.equal(await page.evaluate(() => RPHubImageGallery.stats().objectUrls), 48);
      await button(history, '选择').click();
      const historyBatch = history.locator('.rphub-gal-actions');
      const historyBarAtTop = await batchActionsVisible(historyBatch);
      await history.locator('.rphub-gal-body').evaluate(el => { el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; });
      const historyBarMidway = await batchActionsVisible(historyBatch);
      assert.ok(Math.abs(historyBarAtTop.barTop - historyBarMidway.barTop) <= 1, 'History batch controls should also stay in place');
      await button(historyBatch, '取消选择').click();
      const firstUrl = await firstImage.locator('img').getAttribute('src');
      await button(history, '加载更多图片').click();
      await history.getByText(/共 100 张 · 已加载 96 张/).waitFor();
      assert.equal(await firstImage.locator('img').getAttribute('src'), firstUrl);
      await history.getByRole('combobox', { name: '按图片来源筛选' }).selectOption('upload');
      await history.getByText(/共 33 张 · 已加载 33 张/).waitFor();
      await firstImage.press('Enter');
      const preview = page.getByRole('dialog', { name: '查看聊天图片' });
      await preview.getByText('图库只保留上传图的缩略图。').waitFor();
      assert.equal(await back(page), true);
      await preview.waitFor({ state: 'hidden' });
      await history.getByRole('combobox', { name: '按图片来源筛选' }).selectOption('content');
      await history.getByRole('combobox', { name: '按角色卡筛选' }).selectOption(':album-a');
      await history.getByText(/共 16 张 · 已加载 16 张/).waitFor();
      await noOverflow(page);
      if (!classic) await page.screenshot({ path: path.join(output, '手机-聊天图片历史.png') });

      await button(history, '选择').click();
      const selected = history.locator('.rphub-gal-item');
      const failed = await selected.nth(0).getAttribute('data-id');
      const removed = await selected.nth(1).getAttribute('data-id');
      await selected.nth(0).click();
      await selected.nth(1).click();
      await page.evaluate(id => {
        const original = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (entry, ...rest) {
          if (entry?.removed && entry.id === id) {
            IDBObjectStore.prototype.put = original;
            throw new Error('模拟一张图无法移除');
          }
          return original.call(this, entry, ...rest);
        };
      }, failed);
      page.once('dialog', dialog => dialog.accept());
      await button(history, '从图库移除').click();
      await history.getByText('已选 1 张').waitFor();
      await history.getByText(/共 15 张/).waitFor();
      assert.equal(await history.locator('[aria-pressed="true"]').getAttribute('data-id'), failed);
      assert.equal(await history.locator('[data-id="' + removed + '"]').count(), 0);
      assert.ok(await page.evaluate(async id => !(await RPHubImageGallery.records()).some(record => record.id === id), removed));
      await noOverflow(page);
      await back(page);
      await albumTab.click();
      assert.equal(await page.locator('#rphub-gallery-overlay').count(), 0);
      assert.equal(await page.evaluate(() => RPHubImageGallery.stats().objectUrls), 0);
      if (classic) {
        await page.evaluate(() => { __qa.toasts = []; });
        await page.locator('.toast-stack .toast-item').first().waitFor({ state: 'hidden' });
        await page.screenshot({ path: path.join(output, '桌面-角色相册.png') });
      }
      await back(page);
      assert.equal(await page.evaluate(() => __qa.currentView), classic ? 'characters' : 'advanced');
      if (classic) await button(page, '打开导航').click();
      else await button(page, '在线入口').click();
      await button(page, '生图台').click();
      await page.locator('[data-workbench-host]').getByRole('heading', { name: '生图台', exact: true }).waitFor();
      assert.equal(await management.count(), 0);
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS fixed batch actions on narrow and desktop layouts, paging, source filters, retry, previews, partial removal, URL cleanup and independent workbench');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
