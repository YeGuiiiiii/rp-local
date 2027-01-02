package com.rphub.app;

import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.MediaStore.MediaColumns;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Only expose completed JSON backups in the default and previous app folders to the WebView. */
public final class BackupPaths {
    private BackupPaths() {}

    static File legacyFolder(Context context) {
        File root = context.getExternalFilesDir(null);
        return new File(root == null ? context.getFilesDir() : root, "backups");
    }

    static File publicFolder() {
        return Environment.getExternalStoragePublicDirectory(DownloadFiles.BACKUPS);
    }

    static boolean isBackupFolder(Context context, File folder) throws IOException {
        return legacyFolder(context).getCanonicalFile().equals(folder)
                || (Build.VERSION.SDK_INT < 29 && publicFolder().getCanonicalFile().equals(folder));
    }

    static boolean isBackupName(String name) {
        return name != null && name.toLowerCase(Locale.ROOT).endsWith(".json")
                && !name.contains("/") && name.indexOf(92) < 0 && name.indexOf(0) < 0;
    }

    private static void addFiles(JSONArray list, File folder, boolean legacy) throws JSONException, IOException {
        File[] files = folder.listFiles();
        if (files == null) return;
        File parent = folder.getCanonicalFile();
        for (File file : files) {
            if (!isBackupName(file.getName()) || !file.isFile()) continue;
            File canonical = file.getCanonicalFile();
            if (!parent.equals(canonical.getParentFile()) || !file.getName().equals(canonical.getName())) continue;
            list.put(new JSONObject().put("id", file.getAbsolutePath()).put("name", file.getName())
                    .put("size", file.length()).put("time", file.lastModified())
                    .put("isTreeDoc", false).put("legacy", legacy));
        }
    }

    // The URI supplied by JS must be a single Downloads row. Recheck its current
    // folder, owner and publication state every time, even for a previously listed id.
    private static Cursor query(Context context, Uri uri, boolean pending) throws IOException {
        String filter = MediaColumns.RELATIVE_PATH + "=? AND " + MediaColumns.OWNER_PACKAGE_NAME + "=? AND "
                + MediaColumns.IS_PENDING + "=?";
        String[] args = { DownloadFiles.BACKUPS + "/", context.getPackageName(), pending ? "1" : "0" };
        String[] columns = { MediaColumns._ID, MediaColumns.DISPLAY_NAME, MediaColumns.SIZE, MediaColumns.DATE_MODIFIED };
        Cursor rows = context.getContentResolver().query(uri, columns, filter, args, null);
        if (rows == null) throw new IOException("无法读取下载目录中的备份");
        return rows;
    }

    static Uri mediaUri(long id) {
        return ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id);
    }

    static long modified(Cursor rows) {
        return rows.getLong(3) * 1000L;
    }

    public static void appendFiles(Context context, JSONArray list, boolean useDefault) throws Exception {
        // A previously selected document tree already supplied its own list.
        if (useDefault && Build.VERSION.SDK_INT >= 29) {
            try (Cursor rows = query(context, MediaStore.Downloads.EXTERNAL_CONTENT_URI, false)) {
                while (rows.moveToNext()) {
                    String name = rows.getString(1);
                    if (isBackupName(name)) list.put(new JSONObject().put("id", mediaUri(rows.getLong(0)).toString())
                            .put("name", name).put("size", rows.getLong(2)).put("time", modified(rows))
                            .put("isTreeDoc", false));
                }
            }
        } else if (useDefault) {
            addFiles(list, publicFolder(), false);
        }
        addFiles(list, legacyFolder(context), true);
    }

    static void requireFreeName(Context context, String name) throws IOException {
        try (Cursor rows = query(context, MediaStore.Downloads.EXTERNAL_CONTENT_URI, false)) {
            while (rows.moveToNext()) {
                if (name.equalsIgnoreCase(rows.getString(1))) throw new IOException("备份文件已存在，请更换文件名");
            }
        }
    }

    static boolean discardPending(Context context, Uri uri, String name) {
        try (Cursor rows = query(context, uri, true)) {
            if (!rows.moveToFirst()) return true;
            if (!name.equals(rows.getString(1))) return false;
            return context.getContentResolver().delete(uri, MediaColumns.IS_PENDING + "=1", null) == 1;
        } catch (Exception ignored) { return false; }
    }

    static Uri resolve(Context context, String id) throws IOException {
        if (id != null && id.startsWith("/") && isBackupName(new File(id).getName())) {
            File file = new File(id).getCanonicalFile();
            if (file.getPath().equals(id) && isBackupFolder(context, file.getParentFile()) && file.isFile())
                return Uri.fromFile(file);
        } else if (id != null && id.startsWith("content://") && Build.VERSION.SDK_INT >= 29) {
            Uri uri = mediaUri(ContentUris.parseId(Uri.parse(id)));
            if (id.equals(uri.toString())) {
                try (Cursor rows = query(context, uri, false)) {
                    if (rows.moveToFirst() && isBackupName(rows.getString(1))) return uri;
                }
            }
        }
        throw new IOException("备份文件不存在或不在备份目录内");
    }

    public static InputStream open(Context context, String id) throws IOException {
        return context.getContentResolver().openInputStream(resolve(context, id));
    }

    public static boolean delete(Context context, String id) throws IOException {
        Uri uri = resolve(context, id);
        if ("file".equals(uri.getScheme())) return new File(uri.getPath()).delete();
        return context.getContentResolver().delete(uri, null, null) == 1;
    }

    public static synchronized String rename(Context context, String id, String name) throws IOException {
        if (!isBackupName(name)) throw new IOException("备份文件名无效");
        Uri uri = resolve(context, id);
        if ("file".equals(uri.getScheme())) {
            File from = new File(uri.getPath());
            File to = new File(from.getParentFile(), name);
            if (from.equals(to)) return "OK";
            if (to.exists()) throw new IOException("该目录下已存在同名文件");
            if (!from.renameTo(to)) throw new IOException("重命名失败");
        } else {
            requireFreeName(context, name);
            ContentValues values = new ContentValues();
            values.put(MediaColumns.DISPLAY_NAME, name);
            if (context.getContentResolver().update(uri, values, null, null) != 1)
                throw new IOException("重命名失败");
        }
        return "OK";
    }
}
