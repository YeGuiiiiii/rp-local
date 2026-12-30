(function (root) {
    'use strict';
    const scope = 'rp_hub_moyun_';
    const part = 'library_v20_';
    const manifestKey = part + 'manifest';
    const commonKey = part + 'common';
    const legacyKey = 'rp_hub_novel_library';
    const revisionKey = key => '__rp_rolling__:' + key;
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    const text = value => typeof value === 'string' ? value : '';
    const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 512;
    const keyFor = (kind, book, child) => part + kind + ':' + encodeURIComponent(book)
        + (child === undefined ? '' : ':' + encodeURIComponent(child));
    const stampOf = (epoch, revision) => JSON.stringify([epoch ?? null, revision ?? null]);
    const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');

    function partitionKeys(manifest, includeRegen = true) {
        check(record(manifest) && manifest.version === 1 && Array.isArray(manifest.books)
            && Number.isSafeInteger(manifest.revision) && manifest.revision > 0, '墨韵书库目录无效');
        const ids = new Set();
        const keys = new Set([commonKey]);
        for (const book of manifest.books) {
            check(record(book) && validId(book.id) && !ids.has(book.id), '墨韵书籍编号无效');
            ids.add(book.id);
            keys.add(keyFor('book', book.id));
            const chapters = new Set();
            check(Array.isArray(book.chapterIds) && Array.isArray(book.regenIds) && Array.isArray(book.blockIds), '墨韵书籍目录无效');
            for (const id of book.chapterIds) {
                check(validId(id) && !chapters.has(id), '墨韵章节编号无效');
                chapters.add(id);
                keys.add(keyFor('chapter', book.id, id));
            }
            for (const id of book.regenIds) {
                check(chapters.has(id), '墨韵重生成存档目录无效');
                if (includeRegen) keys.add(keyFor('regen', book.id, id));
            }
            if (book.hasMemory) keys.add(keyFor('memory', book.id));
            for (const id of book.blockIds) {
                check(book.hasMemory && validId(id), '墨韵记忆编号无效');
                keys.add(keyFor('block', book.id, id));
            }
        }
        check(ids.has(manifest.currentBookId), '墨韵当前书籍不在目录中');
        return keys;
    }

    function legacyBooks(value) {
        if (value === undefined) return [];
        const library = typeof value === 'string' ? JSON.parse(value) : value;
        check(record(library) && Array.isArray(library.books), '旧书库格式异常，请先打开旧版小说检查存档');
        const idOf = book => typeof book?.id === 'number' ? String(book.id) : book?.id;
        const counts = new Map();
        for (const book of library.books) counts.set(idOf(book), (counts.get(idOf(book)) || 0) + 1);
        return library.books.map((book, index) => {
            const id = idOf(book);
            const valid = record(book) && validId(id) && counts.get(id) === 1 && record(book.novel)
                && Array.isArray(book.chapters) && Array.isArray(book.characters);
            const title = text(book?.novel?.title).trim() || text(book?.title).trim() || '未命名书稿 ' + (index + 1);
            return { id: valid ? id : null, book, title, chapters: Array.isArray(book?.chapters) ? book.chapters.length : 0,
                characters: Array.isArray(book?.characters) ? book.characters.length : 0,
                issue: valid ? '' : '旧版记录异常，请先在旧版核对原稿' };
        });
    }

    function convertLegacyBook(entry) {
        const { book, title, id } = entry;
        check(validId(id), '此旧书无法确认来源，原稿仍在');
        const novel = { title, rpLocalLegacySource: id };
        for (const key of ['worldView', 'negativePrompt', 'synopsis', 'theme', 'outline']) {
            if (typeof book.novel[key] === 'string') novel[key] = book.novel[key];
        }
        if (typeof book.novel.isAdultMode === 'boolean') novel.isAdultMode = book.novel.isAdultMode;
        const characters = book.characters.map(row => {
            check(record(row) && typeof row.name === 'string', '旧版人物记录异常，原书仍在');
            return { name: row.name, desc: text(row.desc) };
        });
        const chapters = book.chapters.map((row, index) => {
            check(record(row) && typeof row.content === 'string', '旧版第 ' + (index + 1) + ' 章的正文格式异常，原书仍在');
            const chapter = { title: text(row.title) || '第 ' + (index + 1) + ' 章', content: row.content, summary: text(row.summary) };
            if (Array.isArray(row.comments)) chapter.comments = row.comments;
            if (Array.isArray(row.versions)) chapter.versions = row.versions;
            if (Number.isSafeInteger(row.activeVersionIdx)) chapter.activeVersionIdx = row.activeVersionIdx;
            if (Number.isFinite(row.createdAt)) chapter.createdAt = row.createdAt;
            return chapter;
        });
        return { novel, characters, chapters };
    }

    function create(factory) {
        let database;
        function open() {
            if (!database) {
                const task = new Promise((resolve, reject) => {
                    const request = factory.open('RPHubDB');
                    request.onupgradeneeded = () => {
                        if (!request.result.objectStoreNames.contains('store')) request.result.createObjectStore('store');
                    };
                    request.onsuccess = () => {
                        const db = request.result;
                        db.onversionchange = () => { db.close(); database = undefined; };
                        db.onclose = () => { database = undefined; };
                        resolve(db);
                    };
                    request.onerror = () => reject(request.error);
                });
                database = task;
                task.catch(() => { if (database === task) database = undefined; });
            }
            return database;
        }
        async function transaction(mode, run) {
            const db = await open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction('store', mode);
                let output, failure;
                const abort = error => { failure = error; try { tx.abort(); } catch (_) {} };
                tx.onabort = () => reject(failure || tx.error || new Error('墨韵存档事务已中止'));
                tx.oncomplete = () => resolve(output);
                try { run(tx.objectStore('store'), value => { output = value; }, abort); }
                catch (error) { abort(error); }
            });
        }
        function header(store, done, abort) {
            const raw = store.get(scope + manifestKey);
            const marker = store.get(revisionKey(scope + manifestKey));
            const epoch = store.get(revisionKey('epoch'));
            epoch.onsuccess = () => {
                try { done(raw.result ?? null, stampOf(epoch.result, marker.result), epoch.result); }
                catch (error) { abort(error); }
            };
        }
        function read({ lazySnapshots = true, keys } = {}) {
            return transaction('readonly', (store, done, abort) => header(store, (manifest, stamp) => {
                if (!manifest) { done({ manifest, stamp, rows: [] }); return; }
                const allowed = partitionKeys(manifest, !lazySnapshots || Array.isArray(keys));
                const wanted = Array.isArray(keys) ? [...new Set(keys)] : [...allowed];
                check(wanted.every(key => allowed.has(key) && (!Array.isArray(keys) || key.startsWith(part + 'regen:'))), '墨韵存档分块请求无效');
                const rows = [];
                done({ manifest, stamp, rows });
                for (const key of wanted) {
                    const req = store.get(scope + key);
                    req.onsuccess = () => {
                        if (req.result == null) abort(new Error('墨韵存档分块缺失，请从备份恢复'));
                        else rows.push([key, req.result]);
                    };
                }
            }, abort));
        }
        function write({ manifest, stamp, rows } = {}) {
            const newKeys = partitionKeys(manifest);
            check(Array.isArray(rows) && rows.length <= newKeys.size, '墨韵分块写入请求无效');
            const entries = new Map();
            for (const row of rows) {
                check(Array.isArray(row) && row.length === 2 && newKeys.has(row[0]) && record(row[1]) && !entries.has(row[0]), '墨韵分块内容无效');
                entries.set(row[0], row[1]);
            }
            return transaction('readwrite', (store, done, abort) => header(store, (prior, priorStamp, epoch) => {
                if (stamp !== priorStamp || manifest.revision !== (prior?.revision ?? 0) + 1) {
                    const error = new Error('墨韵书库已更新，请重新打开后再保存');
                    error.name = 'MoyunStorageConflict';
                    throw error;
                }
                const oldKeys = prior ? partitionKeys(prior) : new Set();
                for (const key of newKeys) check(oldKeys.has(key) || entries.has(key), '墨韵新书缺少所需存档分块');
                const mark = nonce();
                const put = (key, value) => {
                    store.put(value, scope + key);
                    store.put(mark, revisionKey(scope + key));
                };
                for (const [key, value] of entries) put(key, value);
                for (const key of oldKeys) if (!newKeys.has(key)) {
                    store.delete(scope + key);
                    store.delete(revisionKey(scope + key));
                }
                put(manifestKey, manifest);
                done({ stamp: stampOf(epoch, mark) });
            }, abort));
        }
        const legacy = () => transaction('readonly', (store, done) => {
            const request = store.get(legacyKey);
            request.onsuccess = () => done(request.result);
        }).then(legacyBooks);
        return Object.freeze({ read, write, header: () => transaction('readonly', (store, done, abort) =>
            header(store, (manifest, stamp) => done({ manifest, stamp }), abort)),
        async listLegacy() { return (await legacy()).map(({ book, ...info }) => info); },
        async readLegacy(id) {
            check(validId(id), '旧书编号无效');
            const item = (await legacy()).find(entry => entry.id === id);
            check(item, '旧书已不在书架，请重新打开列表');
            return convertLegacyBook(item);
        } });
    }
    const api = Object.freeze({ create, convertLegacyBook, legacyBooks, partitionKeys });
    if (typeof module === 'object' && module.exports) module.exports = api;
    else Object.defineProperty(root, 'RPLocalMoyunStore', { value: api });
})(globalThis);
