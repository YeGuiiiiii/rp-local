package com.rphub.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructStatVfs;
import java.io.*;

/** A download's location comes from its created row or file, never a translated folder name. */
public final class DownloadFiles {
    public static final String EXPORTS = "Download/RP本地版/导出文件";
    public static final String BACKUPS = "Download/RP本地版/数据备份";
    public static final class Target {
        public OutputStream output;
        public File file;
        public Uri uri;
    }
    private static final int EXPORT_PERMISSION = 7416;
    private DownloadFiles() {}

    /**
     * Android 6-9 keeps the shared Download/ and Pictures/ folders behind a runtime permission.
     * The bridge call is synchronous and cannot wait for the dialog, so ask here and tell the player to export again.
     */
    public static void requireLegacyStorage(Context context) throws IOException {
        if (Build.VERSION.SDK_INT < 23 || Build.VERSION.SDK_INT >= 29) return;
        final String permission = Manifest.permission.WRITE_EXTERNAL_STORAGE;
        if (context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return;
        if (context instanceof Activity) {
            final Activity activity = (Activity) context;
            activity.runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (!activity.isFinishing()) activity.requestPermissions(new String[] {permission}, EXPORT_PERMISSION);
                }
            });
        }
        throw new IOException("需要存储权限才能保存到手机。请在弹出的窗口点「允许」，再保存一次；没有弹窗时，请到系统设置的应用权限里打开「存储」");
    }

    /** Inspect the actual destination, including the stream inside a staged backup. */
    public static String backupOutputInfo(OutputStream output, File file, Uri uri, String scanMime, boolean folder) {
        if (output instanceof BackupOutput) return ((BackupOutput) output).outputInfo();
        String target = scanMime != null ? "downloads" : file != null ? "appBackups"
            : uri == null ? "unknown" : folder ? "folder" : "picker";
        Long available = null;
        try {
            // A cloud provider can expose a local staging file. Never report that volume as the destination.
            boolean local = file != null || (uri != null && "content".equals(uri.getScheme())
                && ((scanMime != null && MediaStore.AUTHORITY.equals(uri.getAuthority()))
                    || "com.android.externalstorage.documents".equals(uri.getAuthority())));
            if (local && output instanceof FileOutputStream) {
                FileDescriptor fd = ((FileOutputStream) output).getFD();
                if (OsConstants.S_ISREG(Os.fstat(fd).st_mode)) {
                    StructStatVfs fs = Os.fstatvfs(fd);
                    // Only send exact, nonnegative byte counts to JavaScript, including a real zero.
                    if (fs.f_frsize > 0 && fs.f_bavail >= 0 && fs.f_bavail <= 9007199254740991L / fs.f_frsize)
                        available = fs.f_bavail * fs.f_frsize;
                }
            }
        } catch (ErrnoException | IOException | RuntimeException ignored) {
            // A diagnostic must not consume, close or interrupt the writer.
        }
        return "{\"target\":\"" + target + "\",\"availableBytes\":" + available + "}";
    }

    public static String directory(String relative) {
        return Build.VERSION.SDK_INT >= 29 ? "手机存储/" + relative
            : Environment.getExternalStoragePublicDirectory(relative).getAbsolutePath();
    }

    public static Target open(Context context, String name, String mime, String relative) throws IOException {
        Target target = new Target();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues row = new ContentValues();
                row.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                row.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                row.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
                row.put(MediaStore.MediaColumns.IS_PENDING, 1);
                target.uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, row);
                if (target.uri == null) throw new IOException("无法创建下载文件");
                target.output = context.getContentResolver().openOutputStream(target.uri);
                if (target.output == null) throw new IOException("无法打开下载文件");
            } else {
                requireLegacyStorage(context);
                File dir = Environment.getExternalStoragePublicDirectory(relative);
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("无法创建下载目录");
                int dot = name.lastIndexOf('.');
                String stem = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
                File candidate = new File(dir, name);
                int suffix = 1;
                // Reserve a new file so failure cleanup can never delete an earlier export.
                while (!candidate.createNewFile()) candidate = new File(dir, stem + "-" + suffix++ + ext);
                target.file = candidate;
                target.output = new FileOutputStream(target.file);
            }
            return target;
        } catch (IOException | RuntimeException error) {
            discard(context, target);
            throw error;
        }
    }

    public static String location(Context context, Uri uri, File file) {
        if (file != null) return file.getAbsolutePath();
        try (Cursor cursor = context.getContentResolver().query(uri,
                new String[] {MediaStore.MediaColumns.RELATIVE_PATH, MediaStore.MediaColumns.DISPLAY_NAME},
                null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                String relative = cursor.getString(0), name = cursor.getString(1);
                if (relative != null && name != null)
                    return "手机存储/" + relative + (relative.endsWith("/") ? "" : "/") + name;
            }
        } catch (RuntimeException ignored) {}
        return uri.toString();
    }

    static void publish(Context context, Uri uri) throws IOException {
        ContentValues row = new ContentValues();
        row.put(MediaStore.MediaColumns.IS_PENDING, 0);
        if (context.getContentResolver().update(uri, row, null, null) != 1)
            throw new IOException("下载文件发布未完成");
    }

    public static String finish(Context context, OutputStream output, File file, Uri uri, String mime) throws IOException {
        Target target = new Target();
        target.output = output; target.file = file; target.uri = uri;
        try {
            output.flush();
            if (output instanceof FileOutputStream) ((FileOutputStream) output).getFD().sync();
            output.close();
            if (uri != null && Build.VERSION.SDK_INT >= 29) publish(context, uri);
            String saved = location(context, uri, file);
            if (file != null) {
                try { MediaScannerConnection.scanFile(context, new String[] {saved}, new String[] {mime}, null); }
                catch (RuntimeException ignored) { /* The complete file still exists at the reported path. */ }
            }
            return saved;
        } catch (IOException | RuntimeException error) {
            discard(context, target);
            throw error;
        }
    }

    public static void discard(Context context, Target target) {
        try { if (target.output != null) target.output.close(); } catch (IOException ignored) {}
        if (target.file != null) target.file.delete();
        if (target.uri != null) {
            try { context.getContentResolver().delete(target.uri, null, null); } catch (RuntimeException ignored) {}
        }
    }

    public static String save(Context context, byte[] bytes, String name, String mime) throws IOException {
        if (bytes.length == 0) throw new IOException("文件内容为空");
        Target target = open(context, name, mime, EXPORTS);
        try {
            target.output.write(bytes);
        } catch (IOException | RuntimeException error) {
            discard(context, target);
            throw error;
        }
        return finish(context, target.output, target.file, target.uri, mime);
    }
}
