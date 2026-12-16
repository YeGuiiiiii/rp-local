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

    private void append(String data) throws Exception {
        check(data.length() <= 65536 && cursor < size, "Unexpected payload");
        byte[] bytes = Base64.getDecoder().decode(data);
        check(bytes.length == Math.min(FRAME, size - cursor), "Incorrect frame size");
        if (out != null) out.write(bytes);
        else db.execute("INSERT INTO parts(k,i,payload) VALUES(?,?,?)", key, (long)(cursor / FRAME), bytes);
        digest.update(bytes);
        cursor += bytes.length;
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
        List<Object[]> rows = db.query("SELECT n,sha,file FROM records WHERE k=?", k);
        if (rows.isEmpty()) return null;
        Object[] row = rows.get(0);
        start(k, Long.parseLong((String)row[0]));
        expected = (String)row[1];
        check(expected != null && expected.matches("[a-f0-9]{64}"), "Invalid digest");
        if (row[2] != null) {
            File src = path((String)row[2]);
            check(src.isFile() && src.length() == size, "Missing or truncated media");
            in = new FileInputStream(src);
        }
        return metadata(expected);
    }

    private String read() throws Exception {
        int n = Math.min(FRAME, size - cursor);
        byte[] bytes;
        if (in != null) {
            bytes = new byte[n];
            new DataInputStream(in).readFully(bytes);
        } else {
            List<Object[]> rows = db.query("SELECT payload FROM parts WHERE k=? AND i=?", key, Integer.toString(cursor / FRAME));
            check(rows.size() == 1, "Missing fragment");
            bytes = (byte[]) rows.get(0)[0];
            check(bytes.length == n, "Truncated fragment");
        }
        cursor += n;
        digest.update(bytes);
        if (cursor == size) {
            if (in != null) { in.close(); in = null; }
            check(expected.equals(hex(digest.digest())), "Checksum mismatch");
            key = expected = null;
        }
        return Base64.getEncoder().encodeToString(bytes);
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
            if (active) finish(false);
        }
    }

    Object handle(JSONObject req) throws Exception {
        try {
            String op = req.getString("op");
            if (op.equals("rollback")) { abort(); return null; }
            if (op.equals("begin")) {
                check(!active, "Transaction already active");
                writable = req.getBoolean("write");
                db.begin();
                active = true;
                return null;
            }
            check(active, "No transaction");
            if (key != null) {
                if (expected != null && op.equals("read")) return read();
                if (expected == null && op.equals("append")) { append(req.getString("data")); return null; }
                if (expected == null && op.equals("seal")) return seal();
                throw new IOException("Record still in progress");
            }
            if (op.equals("commit")) { finish(true); return null; }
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
