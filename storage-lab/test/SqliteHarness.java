package com.rphub.local.storage_lab;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardOpenOption;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/** Desktop test driver only. SQLite and the Store code run in the process killed by test-crash.cjs. */
public final class SqliteHarness implements Store.Sql {
    private final Connection db;
    private String haltAt;

    private SqliteHarness(Connection db) { this.db = db; }

    @Override public void begin() throws SQLException { execute("BEGIN IMMEDIATE"); }

    @Override public void end(boolean success) throws SQLException {
        if (success) {
            if ("before".equals(haltAt)) Runtime.getRuntime().halt(81);
            try { execute("COMMIT"); }
            catch (SQLException e) {
                // A blocked COMMIT may leave the transaction open until explicitly rolled back.
                try { end(false); } catch (SQLException rollback) { e.addSuppressed(rollback); }
                throw e;
            }
            if ("after".equals(haltAt)) Runtime.getRuntime().halt(82);
        } else {
            try { execute("ROLLBACK"); }
            catch (SQLException e) {
                // SQLITE_FULL can roll back the transaction by itself.
                if (!e.getMessage().contains("no transaction is active")) throw e;
            }
        }
    }

    @Override public void execute(String sql, Object... args) throws SQLException {
        try (PreparedStatement statement = db.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) statement.setObject(i + 1, args[i]);
            statement.execute();
        }
    }

    @Override public List<Object[]> query(String sql, String... args) throws SQLException {
        List<Object[]> rows = new ArrayList<>();
        try (PreparedStatement statement = db.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) statement.setString(i + 1, args[i]);
            try (ResultSet result = statement.executeQuery()) {
                int n = result.getMetaData().getColumnCount();
                while (result.next()) {
                    Object[] row = new Object[n];
                    for (int i = 0; i < n; i++) {
                        Object value = result.getObject(i + 1);
                        row[i] = value == null || value instanceof byte[] ? value : value.toString();
                    }
                    rows.add(row);
                }
            }
        }
        return rows;
    }

    @Override public void syncDirectory(File dir) throws Exception {
        // Java cannot open directories as FileChannels on Windows. This is not a power-loss test.
        if (File.separatorChar != '\\') {
            try (FileChannel channel = FileChannel.open(dir.toPath(), StandardOpenOption.READ)) {
                channel.force(true);
            }
        }
    }

    private Object request(Store store, JSONObject req) throws Exception {
        switch (req.getString("op")) {
            case "test.haltAtCommit":
                haltAt = req.getString("point");
                return true;
            case "test.check":
                return query("PRAGMA quick_check").get(0)[0];
            case "test.limit":
                // Restrict only this database, not the host's free space or any other process.
                String pages = req.getBoolean("enabled") ? (String) query("PRAGMA page_count").get(0)[0] : "1000000";
                return Integer.parseInt((String) query("PRAGMA max_page_count=" + pages).get(0)[0]);
            default:
                return store.handle(req);
        }
    }

    public static void main(String[] args) throws Exception {
        File root = new File(args[0]).getCanonicalFile();
        Files.createDirectories(root.toPath());
        try (Connection db = DriverManager.getConnection("jdbc:sqlite:" + new File(root, "lab.db"));
             BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
             PrintWriter output = new PrintWriter(System.out, true, StandardCharsets.UTF_8)) {
            SqliteHarness driver = new SqliteHarness(db);
            Store store = new Store(driver, new File(root, "media"));
            try {
                String line;
                while ((line = input.readLine()) != null) {
                    JSONObject reply = new JSONObject();
                    try {
                        Object value = driver.request(store, new JSONObject(line));
                        reply.put("value", value == null ? JSONObject.NULL : value);
                    } catch (Exception e) {
                        store.abort();
                        reply.put("error", e.toString());
                    }
                    output.println(reply);
                }
            } finally {
                store.abort();
            }
        }
    }
}
