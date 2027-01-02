package com.rphub.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.MediaStore;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import org.json.JSONObject;

/** Publishes a new managed backup only after its staged stream closes successfully. */
public final class BackupOutput extends OutputStream {
    private static final String PREFS = "rp_managed_backup";
    private static final String STAGE_PREFIX = ".rp-backup-";
    private static BackupOutput active;
    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
    public final File temporaryFile;
    public final Uri temporaryUri;
    private final Context context;
    private final Uri tree;
    private final File destination;
    private final String name;
    private final OutputStream output;
    private long bytes;
    private boolean closed;
    private boolean published;
    private boolean renameRequested;

    private BackupOutput(Context context, Uri tree, File destination, String name, OutputStream output,
                         File temporaryFile, Uri temporaryUri) {
        this.context = context;
        this.tree = tree;
        this.destination = destination;
        this.name = name;
        this.output = output;
        this.temporaryFile = temporaryFile;
        this.temporaryUri = temporaryUri;
    }

    public static synchronized BackupOutput open(Context context, String selected, String name) throws IOException {
        if (!BackupPaths.isBackupName(name))
            throw new IOException("备份文件名无效");
        if (active != null) throw new IOException("另一项备份仍未结束，请稍后重试");
        reclaimInterruptedOutput(context);
        if (selected != null && !selected.trim().isEmpty()) {
            Uri tree = Uri.parse(selected.trim());
            ContentResolver resolver = context.getContentResolver();
            Uri staged = null;
            try {
                String parent = DocumentsContract.getTreeDocumentId(tree);
                requireFreeName(resolver, tree, name);
                staged = DocumentsContract.createDocument(resolver, DocumentsContract.buildDocumentUriUsingTree(tree, parent),
                        "application/octet-stream", STAGE_PREFIX + UUID.randomUUID() + ".partial");
                if (staged == null) throw new IOException("无法创建备份临时文件，请更换目录");
                try (Cursor cursor = resolver.query(staged, new String[]{Document.COLUMN_FLAGS}, null, null, null)) {
                    if (cursor == null || !cursor.moveToFirst()
                            || (cursor.getInt(0) & Document.FLAG_SUPPORTS_RENAME) == 0)
                        throw new IOException("此目录不支持完成后发布备份，请更换目录或使用另存为");
                }
                OutputStream stream = resolver.openOutputStream(staged, "w");
                if (stream == null) throw new IOException("无法写入备份目录，请更换位置");
                return register(new BackupOutput(context, tree, null, name, stream, null, staged));
            } catch (IOException | RuntimeException error) {
                discard(resolver, staged);
                if (error instanceof IOException) throw (IOException) error;
                throw new IOException("无法访问备份目录，请重新授权或更换位置", error);
            }
        }
        if (Build.VERSION.SDK_INT >= 29) {
            BackupPaths.requireFreeName(context, name);
            DownloadFiles.Target target = DownloadFiles.open(context, name, "application/json", DownloadFiles.BACKUPS);
            return register(new BackupOutput(context, null, null, name, target.output, null, target.uri));
        }
        DownloadFiles.requireLegacyStorage(context);
        File folder = BackupPaths.publicFolder();
        if (!folder.isDirectory() && !folder.mkdirs() && !folder.isDirectory())
            throw new IOException("无法创建下载目录中的备份文件夹，请更换位置");
        File destination = new File(folder, name);
        if (destination.exists()) throw new IOException("备份文件已存在，请更换文件名");
        File staged = File.createTempFile(STAGE_PREFIX, ".partial", folder);
        try {
            return register(new BackupOutput(context, null, destination, name, new FileOutputStream(staged), staged, null));
        } catch (IOException | RuntimeException error) {
            staged.delete(); // Only the temporary file created in this call.
            throw error;
        }
    }

    private static BackupOutput register(BackupOutput stage) throws IOException {
        String pending = stage.temporaryFile != null ? stage.temporaryFile.getAbsolutePath() : stage.temporaryUri.toString();
        if (!preferences(stage.context).edit().putString("pending", pending)
                .putString("pendingName", stage.name).commit()) {
            stage.close();
            throw new IOException("无法记录备份进度，请检查本机存储空间");
        }
        active = stage;
        return stage;
    }

    // Only the exact file reserved by this app may be reclaimed. Some providers retain
    // the same document ID after rename, so check its current display name before deletion.
    private static void reclaimInterruptedOutput(Context context) {
        SharedPreferences prefs = preferences(context);
        String pending = prefs.getString("pending", "");
        if (pending.isEmpty()) return;
        try {
            if (pending.startsWith("content://")) {
                Uri uri = Uri.parse(pending);
                ContentResolver resolver = context.getContentResolver();
                if (MediaStore.AUTHORITY.equals(uri.getAuthority()) && Build.VERSION.SDK_INT >= 29) {
                    BackupPaths.discardPending(context, uri, prefs.getString("pendingName", ""));
                } else if (isStagedDocument(resolver, uri)) discard(resolver, uri);
            } else {
                File file = new File(pending);
                File canonical = file.getCanonicalFile();
                if (isStagedName(file.getName()) && file.getName().equals(canonical.getName())
                        && BackupPaths.isBackupFolder(context, canonical.getParentFile()) && file.isFile()) file.delete();
            }
        } catch (Exception ignored) { /* A revoked provider may leave only its unpublished temp. */ }
        finally { prefs.edit().remove("pending").remove("pendingName").apply(); }
    }

    private static boolean isStagedName(String name) {
        return name != null && name.startsWith(STAGE_PREFIX) && (name.endsWith(".partial") || name.endsWith(".partial.bin"));
    }

    private static boolean isStagedDocument(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            return cursor != null && cursor.moveToFirst() && isStagedName(cursor.getString(0));
        } catch (RuntimeException ignored) { return false; }
    }

    private synchronized void release(boolean reclaimed) {
        synchronized (BackupOutput.class) {
            if (active == this) {
                if (reclaimed) preferences(context).edit().remove("pending").remove("pendingName").apply();
                active = null;
            }
        }
    }

    public static void abandon(Context owner) {
        new Thread(() -> {
            BackupOutput stage;
            synchronized (BackupOutput.class) { stage = active; }
            if (stage == null || stage.context != owner) return;
            try { stage.close(); }
            catch (IOException ignored) { /* Next run will reclaim the staged output. */ }
        }, "rp-backup-abort").start();
    }

    private static void requireFreeName(ContentResolver resolver, Uri tree, String name) throws IOException {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        try (Cursor cursor = resolver.query(children, new String[]{Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (cursor == null) throw new IOException("无法读取备份目录，请重新授权或更换位置");
            while (cursor.moveToNext()) {
                if (name.equalsIgnoreCase(cursor.getString(0))) throw new IOException("备份文件已存在，请更换文件名");
            }
        }
    }

    @Override public synchronized void write(int value) throws IOException {
        output.write(value);
        bytes++;
    }

    @Override public synchronized void write(byte[] value, int offset, int length) throws IOException {
        output.write(value, offset, length);
        bytes += length;
    }

    private void closeStream() throws IOException {
        if (!closed) {
            closed = true;
            output.close();
        }
    }

    private static boolean discard(ContentResolver resolver, Uri staged) {
        if (staged == null) return true;
        try { return DocumentsContract.deleteDocument(resolver, staged); }
        catch (Exception ignored) { return false; }
    }

    @Override public synchronized void close() throws IOException {
        try { closeStream(); }
        finally {
            boolean reclaimed = published || (temporaryFile != null ? !temporaryFile.exists() || temporaryFile.delete()
                    : discardUnpublished());
            release(reclaimed);
        }
    }

    private boolean discardUnpublished() {
        if (tree == null) return BackupPaths.discardPending(context, temporaryUri, name);
        ContentResolver resolver = context.getContentResolver();
        // The provider can complete a rename yet fail before reporting success.
        return (!renameRequested || isStagedDocument(resolver, temporaryUri)) && discard(resolver, temporaryUri);
    }

    String outputInfo() {
        return DownloadFiles.backupOutputInfo(output, temporaryFile, temporaryUri,
                tree == null ? "application/json" : null, tree != null);
    }

    public synchronized String finish() throws IOException {
        if (closed || bytes <= 0) throw new IOException("备份数据没有完整写入");
        output.flush();
        if (tree == null && output instanceof FileOutputStream) ((FileOutputStream) output).getFD().sync();
        closeStream();
        String id, displayName = name;
        long modified = 0;
        if (temporaryFile != null) {
            if (temporaryFile.length() != bytes) throw new IOException("备份文件大小不符，请重试");
            synchronized (BackupPaths.class) {
                if (destination.exists() || !temporaryFile.renameTo(destination))
                    throw new IOException("无法完成备份保存，可能已存在同名文件");
            }
            published = true;
            id = destination.getAbsolutePath();
            modified = destination.lastModified();
            try { MediaScannerConnection.scanFile(context, new String[]{id}, new String[]{"application/json"}, null); }
            catch (RuntimeException ignored) { /* The file itself is already complete. */ }
        } else if (tree == null) {
            // MediaStore updates its SIZE column only after publishing. Inspect the closed file first.
            ContentResolver resolver = context.getContentResolver();
            try (ParcelFileDescriptor fd = resolver.openFileDescriptor(temporaryUri, "r")) {
                if (fd == null || fd.getStatSize() != bytes) throw new IOException("备份文件大小不符，请重试");
            }
            DownloadFiles.publish(context, temporaryUri);
            published = true;
            id = BackupPaths.mediaUri(ContentUris.parseId(temporaryUri)).toString();
            try (Cursor row = resolver.query(temporaryUri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.DATE_MODIFIED}, null, null, null)) {
                if (row != null && row.moveToFirst()) {
                    displayName = row.getString(0);
                    modified = row.getLong(1) * 1000L;
                }
            } catch (RuntimeException ignored) { /* The history still checks the receipt against the actual row. */ }
        } else {
            ContentResolver resolver = context.getContentResolver();
            try (Cursor cursor = resolver.query(temporaryUri, new String[]{Document.COLUMN_SIZE}, null, null, null)) {
                if (cursor == null || !cursor.moveToFirst()) throw new IOException("无法回读备份临时文件");
                if (cursor.isNull(0) || cursor.getLong(0) < 0)
                    throw new IOException("此目录无法核对备份文件大小，请更换目录或使用另存为");
                if (cursor.getLong(0) != bytes)
                    throw new IOException("备份文件大小不符，请重试");
            }
            requireFreeName(resolver, tree, name);
            renameRequested = true;
            Uri result = DocumentsContract.renameDocument(resolver, temporaryUri, name);
            if (result == null) throw new IOException("无法完成备份保存，请更换目录或使用另存为");
            published = true;
            id = DocumentsContract.getDocumentId(result);
            try (Cursor cursor = resolver.query(result, new String[]{Document.COLUMN_DISPLAY_NAME,
                    Document.COLUMN_LAST_MODIFIED}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    if (!cursor.isNull(0)) displayName = cursor.getString(0);
                    if (!cursor.isNull(1)) modified = cursor.getLong(1);
                }
            } catch (RuntimeException ignored) { /* History will not mark an unlisted file as verified. */ }
        }
        try {
            String receipt = new JSONObject().put("id", id).put("name", displayName).put("size", bytes)
                    .put("time", System.currentTimeMillis()).put("modified", modified)
                    .put("folder", tree == null ? "" : tree.toString()).toString();
            preferences(context).edit().putString("latest", receipt).apply();
            return receipt;
        } catch (Exception error) {
            Log.w("BackupOutput", "Backup completed; could not record its location", error);
            return "";
        } finally { release(true); }
    }

    public static String latest(Context context) {
        return preferences(context).getString("latest", "");
    }
}
