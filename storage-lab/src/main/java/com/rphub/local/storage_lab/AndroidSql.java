package com.rphub.local.storage_lab;

import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;
import android.system.Os;
import android.system.OsConstants;
import java.io.*;
import java.util.*;

final class AndroidSql implements Store.Sql, Closeable {
    private final SQLiteDatabase db;

    AndroidSql(File path) throws IOException {
        // The default Android corruption handler deletes database files. An experiment must fail closed.
        db = SQLiteDatabase.openDatabase(path.getAbsolutePath(), null,
                SQLiteDatabase.CREATE_IF_NECESSARY | SQLiteDatabase.NO_LOCALIZED_COLLATORS,
                broken -> { throw new IllegalStateException("Database damaged; preserve originals"); });
        try {
            db.execSQL("PRAGMA synchronous=FULL");
            if (db.getVersion() == 0) db.setVersion(1);
            if (db.getVersion() != 1) throw new IOException("Unsupported lab schema");
        } catch (IOException | RuntimeException failure) {
            db.close();
            throw failure;
        }
    }

    public void begin() { db.beginTransaction(); }
    public void end(boolean success) {
        try { if (success) db.setTransactionSuccessful(); }
        finally { db.endTransaction(); }
    }
    public void execute(String sql, Object... args) {
        try (SQLiteStatement statement = db.compileStatement(sql)) {
            for (int i = 0; i < args.length; i++) DatabaseUtils.bindObjectToProgram(statement, i + 1, args[i]);
            statement.execute();
        }
    }
    public List<Object[]> query(String sql, String... args) {
        List<Object[]> rows = new ArrayList<>();
        try (Cursor c = db.rawQuery(sql, args)) {
            while (c.moveToNext()) {
                Object[] row = new Object[c.getColumnCount()];
                for (int i = 0; i < row.length; i++) row[i] = c.getType(i) == Cursor.FIELD_TYPE_BLOB ? c.getBlob(i) : c.getString(i);
                rows.add(row);
            }
        }
        return rows;
    }
    public void syncDirectory(File dir) throws Exception {
        if (!dir.isDirectory()) throw new IOException("Missing media directory");
        FileDescriptor fd = Os.open(dir.getAbsolutePath(), OsConstants.O_RDONLY, 0);
        try { Os.fsync(fd); } finally { Os.close(fd); }
    }
    public void close() { db.close(); }
}
