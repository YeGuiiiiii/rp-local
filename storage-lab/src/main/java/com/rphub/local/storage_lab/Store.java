package com.rphub.local.storage_lab;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** One owner thread, one SQLite connection, one transaction at a time. No SQL from the page. */
final class Store {
    interface Sql {
        void begin() throws Exception;
        void end(boolean success) throws Exception;
        void execute(String sql, Object... args) throws Exception;
        List<Object[]> query(String sql, String... args) throws Exception;
        void syncDirectory(File dir) throws Exception;
    }

    private static final int FRAME = 48 * 1024;
    private static final int WINDOW = 4;
    private static final int MAX_KEYS = 32;
    private final String instance = UUID.randomUUID().toString();
    private long writes;
    private String readVersion;
    private boolean automatic;
    private final Deque<byte[]> parts = new ArrayDeque<>();
    private final Sql db;
    private final File media;
    private final Set<String> before = new HashSet<>(), created = new HashSet<>();
    private boolean active, writable;
    private String key, file, expected;
    private int size, cursor;
    private MessageDigest digest;
    private FileOutputStream out;
    private FileInputStream in;

    Store(Sql db, File media) throws Exception {
        this.db = db;
        this.media = media;
        if (!media.isDirectory() && !media.mkdirs()) throw new IOException("Media directory unavailable");
        String[] names = media.list();
        if (names == null) throw new IOException("Media directory unreadable");
        List<Object[]> tables = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('records','parts','authority')");
        if (tables.isEmpty()) {
            check(names.length == 0, "Database missing; media preserved");
            db.begin();
            boolean ok = false;
            try {
                db.execute("CREATE TABLE records (k TEXT PRIMARY KEY NOT NULL, n INTEGER NOT NULL, sha TEXT NOT NULL, file TEXT UNIQUE)");
                db.execute("CREATE TABLE parts (k TEXT NOT NULL, i INTEGER NOT NULL, payload BLOB NOT NULL, PRIMARY KEY(k,i)) WITHOUT ROWID");
                db.execute("CREATE TABLE authority (slot INTEGER PRIMARY KEY CHECK(slot=1), source TEXT NOT NULL, id TEXT NOT NULL)");
                db.execute("INSERT INTO authority VALUES(1,'fresh',?)", UUID.randomUUID().toString().replace("-", ""));
                ok = true;
            } finally { db.end(ok); }
        } else check(tables.size() == 3, "Incomplete storage schema; media preserved");
        String id = identity();
        File marker = new File(media, ".store-" + id);
        String current = source();
        if (names.length == 0 && current.equals("fresh")) {
            check(marker.createNewFile(), "Cannot create storage marker");
            db.syncDirectory(media);
        }
        check(marker.isFile(), "Database identity mismatch; media preserved");
        // Only this database's media directory, after a committed identity and schema check.
        if (!current.equals("fresh")) for (String name : names) if (owned(name)) collect(name);
    }

    private static boolean owned(String name) { return name.matches("[0-9a-f]{32}\\.blob"); }
    private File path(String name) throws IOException {
        if (!owned(name)) throw new IOException("Invalid media reference");
        File f = new File(media, name);
        if (!media.getCanonicalFile().equals(f.getCanonicalFile().getParentFile())) throw new IOException("Invalid media path");
        return f;
    }

    private void collect(String name) {
        // A failed cleanup must never turn an acknowledged commit into an apparent rollback.
        try {
            if (db.query("SELECT k FROM records WHERE file=?", name).isEmpty()) {
                File f = path(name);
                if (f.isFile() && !f.delete()) return; // retry on next open
            }
        } catch (Exception ignored) { /* keep if ownership or reference state is uncertain */ }
    }

    private static void check(boolean ok, String message) throws IOException {
        if (!ok) throw new IOException(message);
    }

    private static String validKey(String k) throws IOException {
        check(!k.isEmpty() && k.length() <= 1024 && k.indexOf(0) < 0 && StandardCharsets.UTF_8.newEncoder().canEncode(k)
                && k.getBytes(StandardCharsets.UTF_8).length <= 1024, "Invalid key");
        return k;
    }

    private static String hex(byte[] bytes) {
        String digits = "0123456789abcdef";
        StringBuilder text = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) text.append(digits.charAt((b & 255) >>> 4)).append(digits.charAt(b & 15));
        return text.toString();
    }

    private void remove(String k) throws Exception {
        for (Object[] row : db.query("SELECT file FROM records WHERE k=? AND file IS NOT NULL", k))
            before.add((String) row[0]);
        db.execute("DELETE FROM parts WHERE k=?", k);
        db.execute("DELETE FROM records WHERE k=?", k);
    }

    private void start(String k, long n) throws Exception {
        check(n > 0 && n <= Integer.MAX_VALUE, "Invalid record size");
        key = k;
        size = (int) n;
        cursor = 0;
        digest = MessageDigest.getInstance("SHA-256");
    }

    private void prepare(String k, long n) throws Exception {
        start(k, n);
        remove(k);
        // Keep large card bodies (including templates) and covers out of SQLite's rollback journal.
        if (k.startsWith("__rp_card_image__:") || (n > FRAME && (k.startsWith("__rp_card__:") || k.equals("rp_hub_global_ui_templates")))) {
            file = UUID.randomUUID().toString().replace("-", "") + ".blob";
            File target = path(file);
            check(target.createNewFile(), "Cannot reserve media file");
            created.add(file);
            out = new FileOutputStream(target);
        }
    }

    private void append(byte[] bytes) throws Exception {
        check(cursor < size, "Unexpected payload");
        check(bytes.length == Math.min(FRAME, size - cursor), "Incorrect frame size");
        if (out != null) out.write(bytes);
        else db.execute("INSERT INTO parts(k,i,payload) VALUES(?,?,?)", key, (long)(cursor / FRAME), bytes);
        digest.update(bytes);
        cursor += bytes.length;
    }

    // The first window opens the record and the last seals it. The enclosing
    // transaction still commits separately, after the page has checked the receipt.
    private JSONObject writeWindow(JSONObject req) throws Exception {
        check(writable, "Read-only transaction");
        String k = validKey(req.getString("key"));
        long n = req.getLong("bytes"), offset = req.getLong("offset");
        if (key == null && offset == 0) prepare(k, n);
        check(k.equals(key) && expected == null && n == size && offset == cursor, "Invalid write position");
        String text = req.getString("data");
        check(text.length() <= WINDOW * 65536, "Oversized payload");
        byte[] data = req.optBoolean("base64") ? Base64.getDecoder().decode(text) : text.getBytes(StandardCharsets.UTF_8);
        check(data.length == Math.min(FRAME * WINDOW, size - cursor), "Incorrect window size");
        if (data.length <= FRAME) append(data);
        else for (int i = 0; i < data.length; i += FRAME)
            append(Arrays.copyOfRange(data, i, Math.min(i + FRAME, data.length)));
        return cursor == size ? seal() : null;
    }

    private JSONObject metadata(String hash) throws Exception {
        return new JSONObject().put("bytes", size).put("sha256", hash);
    }

    private JSONObject seal() throws Exception {
        check(cursor == size, "Incomplete record");
        if (out != null) {
            out.getFD().sync();
            out.close();
            out = null;
        }
        String hash = hex(digest.digest());
        db.execute("INSERT INTO records(k,n,sha,file) VALUES(?,?,?,?)", key, (long)size, hash, file);
        key = file = null;
        return metadata(hash);
    }

    private JSONObject get(String k) throws Exception {
        // Read only the requested record's first window with its metadata. The LEFT
        // JOIN distinguishes a missing key from a present key with no fragments.
        List<Object[]> rows = db.query("SELECT p.i,p.payload,r.n,r.sha,r.file FROM records r "
                + "LEFT JOIN parts p ON r.file IS NULL AND p.k=r.k AND p.i>=0 AND p.i<" + WINDOW
                + " WHERE r.k=? ORDER BY p.i", k);
        if (rows.isEmpty()) return null;
        Object[] row = rows.get(0);
        start(k, Long.parseLong((String)row[2]));
        expected = (String)row[3];
        check(expected != null && expected.matches("[a-f0-9]{64}"), "Invalid digest");
        if (row[4] != null) {
            File src = path((String)row[4]);
            check(src.isFile() && src.length() == size, "Missing or truncated media");
            in = new FileInputStream(src);
        } else if (size > FRAME * WINDOW) {
            // A bad catalog size must not trigger a huge JS allocation after
            // just four valid fragments. Check the physical extent first.
            Object[] extent = db.query("SELECT COUNT(*),SUM(length(payload)) FROM parts WHERE k=?", k).get(0);
            check(Long.parseLong((String) extent[0]) == (size - 1) / FRAME + 1
                    && Long.parseLong((String) extent[1]) == size, "Invalid record extent");
        }
        if (in == null) bufferParts(rows, 0);
        return metadata(expected);
    }

    private void bufferParts(List<Object[]> rows, int first) throws IOException {
        check(rows.size() == Math.min(WINDOW, (size - cursor - 1) / FRAME + 1), "Missing fragment");
        for (Object[] row : rows) {
            check(row[0] != null && row[1] instanceof byte[], "Missing fragment");
            check(Integer.toString(first++).equals(row[0]), "Unexpected fragment");
            parts.add((byte[]) row[1]);
        }
    }

    private byte[] readFrame() throws Exception {
        int n = Math.min(FRAME, size - cursor);
        byte[] bytes;
        if (in != null) {
            bytes = new byte[n];
            new DataInputStream(in).readFully(bytes);
        } else {
            if (parts.isEmpty()) {
                int first = cursor / FRAME;
                bufferParts(db.query("SELECT i,payload FROM parts WHERE k=? AND i>=? AND i<? ORDER BY i",
                        key, Integer.toString(first), Integer.toString(first + WINDOW)), first);
            }
            bytes = parts.remove();
            check(bytes.length == n, "Truncated fragment");
        }
        cursor += n;
        digest.update(bytes);
        if (cursor == size) {
            if (in != null) { in.close(); in = null; }
            check(expected.equals(hex(digest.digest())), "Checksum mismatch");
            key = expected = null;
        }
        return bytes;
    }

    // A page has one Store and a single serial queue. A callback may enqueue another
    // batch after the first read. Reject a changed snapshot, including a reopened Store.
    private void beginRead(JSONObject request) throws Exception {
        check(!active, "Nested read");
        db.begin();
        automatic = active = true;
        writable = false;
        readVersion = instance + ":" + writes + ":" + db.query("PRAGMA data_version").get(0)[0];
        if (!request.isNull("version") && !readVersion.equals(request.getString("version")))
            throw new StaleRead();
    }

    static final class StaleRead extends IOException {
        StaleRead() { super("Read snapshot changed"); }
    }

    private static int binary(StringBuilder data, byte[] bytes) {
        String encoded = Base64.getEncoder().encodeToString(bytes);
        data.append(encoded);
        return -encoded.length();
    }

    // Each 48 KiB fragment remains self-contained. Carry only a split UTF-8
    // character's edge bytes as Base64, never fetching the adjacent fragment.
    // Lengths count UTF-16 units; a negative length denotes Base64.
    private static Object pack(StringBuilder data, byte[] frame) {
        int start = 0, end = frame.length;
        while (start < end && start < 3 && (frame[start] & 0xc0) == 0x80) start++;
        int last = end - 1;
        while (last > start && last >= end - 3 && (frame[last] & 0xc0) == 0x80) last--;
        int lead = frame[last] & 0xff;
        int width = lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 1;
        if (last + width > end) end = last;
        if (start >= end) return binary(data, frame);
        String text = new String(frame, start, end - start, StandardCharsets.UTF_8);
        if (text.indexOf('\uFFFD') >= 0) return binary(data, frame); // malformed or literal U+FFFD
        if (start == 0 && end == frame.length) {
            data.append(text);
            return text.length();
        }
        JSONArray pieces = new JSONArray();
        if (start > 0) pieces.put(binary(data, Arrays.copyOf(frame, start)));
        data.append(text);
        pieces.put(text.length());
        if (end < frame.length) pieces.put(binary(data, Arrays.copyOfRange(frame, end, frame.length)));
        return pieces;
    }

    private String readBatch(JSONObject req, boolean more) throws Exception {
        JSONArray queries = more ? null : req.getJSONArray("items");
        int count = more ? 1 : queries.length();
        check(count > 0 && count <= MAX_KEYS, "Invalid batch");
        JSONArray results = new JSONArray();
        StringBuilder data = new StringBuilder();
        int remaining = FRAME * WINDOW;
        for (int i = 0; i < count && remaining >= FRAME; i++) {
            JSONObject meta;
            if (more) {
                check(key != null && expected != null, "Unexpected continuation");
                meta = metadata(expected);
            } else {
                JSONObject item = queries.getJSONObject(i);
                String k = validKey(item.getString("key"));
                if (item.optBoolean("count")) {
                    results.put(db.query("SELECT k FROM records WHERE k=?", k).size());
                    continue;
                }
                meta = get(k);
                if (meta == null) { results.put(JSONObject.NULL); continue; }
                if (automatic && expected.equals(item.optString("known")) && size <= 3 * 1024 * 1024) {
                    // A digest match alone is not proof that the media or SQLite parts
                    // still exist and are intact. Verify disk bytes even on a cache hit.
                    while (key != null) readFrame();
                    results.put(meta.put("same", true));
                    continue;
                }
            }
            JSONArray frames = new JSONArray();
            while (key != null && remaining >= FRAME) {
                byte[] frame = readFrame();
                remaining -= frame.length;
                frames.put(pack(data, frame));
            }
            results.put(meta.put("frames", frames));
        }
        JSONObject header = new JSONObject().put("items", results);
        if (automatic) {
            header.put("version", readVersion);
            if (key == null) finish(true);
        }
        return "!" + header + "\n" + data;
    }

    private JSONArray keys(JSONObject req) throws Exception {
        String after = req.isNull("after") ? "" : validKey(req.getString("after"));
        JSONArray page = new JSONArray();
        for (Object[] row : db.query("SELECT k FROM records WHERE k>? ORDER BY k LIMIT 128", after)) {
            page.put(row[0]);
            if (page.length() % 8 == 0 && page.toString().length() > 12000) break;
        }
        return page;
    }

    private String identity() throws Exception {
        List<Object[]> rows = db.query("SELECT id FROM authority WHERE slot=1");
        check(rows.size() == 1 && ((String)rows.get(0)[0]).matches("[0-9a-f]{32}"), "Invalid lab identity");
        return (String)rows.get(0)[0];
    }

    private String source() throws Exception {
        List<Object[]> rows = db.query("SELECT source FROM authority WHERE slot=1");
        check(rows.size() == 1, "Missing authority");
        String name = (String)rows.get(0)[0];
        check(name.equals("fresh") || name.equals("RPHubDB") || name.equals("sqlite") || name.equals("RPHubReturn_" + identity()), "Invalid authority");
        return name;
    }

    // The lab promotes one isolated snapshot, then allows a verified return to a new browser DB.
    // The switch itself is journalled in the transaction that verified all destination values.
    private void select(String next) throws Exception {
        String old = source();
        check(writable && ((old.equals("fresh") && next.equals("RPHubDB"))
                || (old.equals("RPHubDB") && next.equals("sqlite"))
                || (old.equals("sqlite") && next.equals("RPHubReturn_" + identity()))), "Invalid backend transition");
        db.execute("UPDATE authority SET source=? WHERE slot=1", next);
    }

    private void finish(boolean commit) throws Exception {
        try {
            if (commit && !created.isEmpty()) db.syncDirectory(media);
            active = false;
            automatic = false;
            if (commit && writable) writes++;
            db.end(commit);
            for (String name : commit ? before : created) collect(name);
        } finally {
            if (!active) { before.clear(); created.clear(); }
        }
    }

    void abort() throws Exception {
        try {
            if (in != null) in.close();
            if (out != null) out.close();
        } finally {
            in = null; out = null; key = expected = file = null;
            parts.clear();
            if (active) finish(false);
        }
    }

    Object handle(JSONObject req) throws Exception {
        try {
            String op = req.getString("op");
            if (op.equals("rollback")) { abort(); return null; }
            if (op.equals("readBatch")) {
                beginRead(req);
                return readBatch(req, false);
            }
            if (op.equals("readKeys")) {
                beginRead(req);
                JSONObject page = new JSONObject().put("version", readVersion).put("keys", keys(req));
                finish(true);
                return page;
            }
            if (op.equals("begin")) {
                check(!active, "Transaction already active");
                writable = req.getBoolean("write");
                db.begin();
                active = true;
                return null;
            }
            check(active, "No transaction");
            if (op.equals("writeWindow")) return writeWindow(req);
            if (key != null) {
                if (expected != null && op.equals("readMore")) return readBatch(req, true);
                if (expected != null && !automatic && op.equals("read")) return Base64.getEncoder().encodeToString(readFrame());
                if (expected == null && op.equals("append")) {
                    String data = req.getString("data");
                    check(data.length() <= 65536, "Oversized payload");
                    append(Base64.getDecoder().decode(data));
                    return null;
                }
                if (expected == null && op.equals("seal")) return seal();
                throw new IOException("Record still in progress");
            }
            if (op.equals("commit")) { finish(true); return null; }
            if (op.equals("fetch")) return readBatch(req, false);
            if (op.equals("source")) return source();
            if (op.equals("staging")) {
                check(source().equals("sqlite"), "Not staging a return");
                return "RPHubReturn_" + identity();
            }
            if (op.equals("select")) { select(req.getString("source")); return null; }
            if (op.equals("keys")) return keys(req);
            String k = validKey(req.getString("key"));
            if (op.equals("get")) return get(k);
            if (op.equals("count")) return db.query("SELECT k FROM records WHERE k=?", k).size();
            check(writable, "Read-only transaction");
            if (op.equals("put")) prepare(k, req.getLong("bytes"));
            else if (op.equals("delete")) remove(k);
            else throw new IOException("Unknown operation");
            return null;
        } catch (Exception e) {
            try { abort(); } catch (Exception rollback) { e.addSuppressed(rollback); }
            throw e;
        }
    }
}
