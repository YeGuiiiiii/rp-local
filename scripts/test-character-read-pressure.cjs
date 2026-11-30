const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./playwright.cjs');
const web = path.resolve(__dirname, '../web');

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext();
    await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    const page = await context.newPage();
    try {
        await page.goto('https://sta1n156.github.io/RP-Hub/test');
        for (const file of ['assets/vendor/vue.global.prod.js', 'assets/js/stream-import.js'])
            await page.addScriptTag({ path: path.join(web, file) });
        await page.addScriptTag({ content: fs.readFileSync(path.join(web, 'assets/js/data-services.js'), 'utf8')
            .split('// --- Shared summary memory utilities ---')[0] });
        const result = await page.evaluate(async () => {
            const storage = RPHubStorage;
            await storage.initDB();
            const avatar = 'data:image/png;base64,' + 'A'.repeat(1024 * 1024);
            await storage.saveCharacterLibrary([
                { uuid: 'one', name: 'One', avatar, worldInfo: [{ content: 'Original' }], unknown: { keep: [1, 2] } },
                { uuid: 'two', name: 'Two', avatar, worldInfo: [], unknown: { keep: [3] } }
            ]);
            const get = IDBObjectStore.prototype.get;
            let bodyReads = 0, imageReads = 0;
            IDBObjectStore.prototype.get = function (key) {
                if (String(key).startsWith('__rp_card__:')) bodyReads++;
                if (String(key).startsWith('__rp_card_image__:')) imageReads++;
                return get.call(this, key);
            };
            let copies;
            try {
                copies = await Promise.all(Array.from({ length: 8 }, () => storage.getStoredValue('characters')));
            } finally { IDBObjectStore.prototype.get = get; }
            const complete = copies.every(cards => cards.length === 2 && cards[0].avatar === avatar
                && cards[0].worldInfo[0].content === 'Original' && cards[0].unknown.keep.join(',') === '1,2');
            copies[0][0].worldInfo[0].content = 'Edited';
            copies[0][0].unknown.keep.push(9);
            copies[0].pop();
            const isolated = copies.slice(1).every(cards => cards.length === 2
                && cards[0].worldInfo[0].content === 'Original' && cards[0].unknown.keep.join(',') === '1,2');
            await storage.saveCharacterLibrary(copies[0]);
            const after = await storage.getStoredValue('characters');
            return { bodyReads, imageReads, complete, isolated,
                fresh: after.length === 1 && after[0].worldInfo[0].content === 'Edited'
                    && after[0].avatar === avatar && after[0].unknown.keep.join(',') === '1,2,9' };
        });
        assert.equal(result.bodyReads, 2, 'Eight concurrent library readers must load each full card only once');
        assert.equal(result.imageReads, 2, 'Large original covers must not be duplicated per concurrent reader');
        assert.equal(result.complete, true, 'Public reads still return complete cards, original images and extensions');
        assert.equal(result.isolated, true, 'A reader must not mutate another reader snapshot');
        assert.equal(result.fresh, true, 'The next read after saving must see the committed library');
        console.log('PASS concurrent character reads share disk loads, isolate mutable data and observe saved changes');
    } finally { await context.close(); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
