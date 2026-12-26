package com.rphub.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Process;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.WeakHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** The main frame can update only its dedicated Downloads backup. Picked folders are read-only. */
public final class RollingBackupFiles {
    private static final String ORIGIN = "https://sta1n156.github.io";
    private static final String FOLDER = "Download/RP本地版/自动备份";
    private static final String MIME = "application/octet-stream";
    private static final int PICK_DIRECTORY = 17351;
    private static final int WRITE_PERMISSION = 17352;
    private static final int BLOCK = 48 * 1024;
    private static final Pattern NAME = Pattern.compile("rp-(?:b[0-9a-f]{32}\\.part|s[0-9]{13}-[0-9a-f]{32}\\.json)");

    private RollingBackupFiles() {}

    public static void pageFinished(WebView view, String url) {
        if (Build.VERSION.SDK_INT < 23 || !(view.getContext() instanceof Activity)) return;
        Uri uri = Uri.parse(url == null ? "" : url);
        String path = uri.getEncodedPath();
        if (!ORIGIN.equals(uri.getScheme() + "://" + uri.getEncodedAuthority()) ||
                !("/RP-Hub/".equals(path) || "/RP-Hub".equals(path) || "/RP-Hub/index.html".equals(path))) return;
        Channel.install(view);
    }

    public static void close(WebView view) {
        if (Build.VERSION.SDK_INT >= 23) Channel.closeFor(view);
    }

    public static boolean activityResult(Activity activity, int request, int result, Intent data) {
        if (request != PICK_DIRECTORY) return false;
        if (Build.VERSION.SDK_INT >= 23) Channel.picked(activity, result == Activity.RESULT_OK && data != null ? data.getData() : null);
        return true;
    }

    public static void permissionResult(Activity activity, int request, int[] grants) {
        if (Build.VERSION.SDK_INT >= 23 && request == WRITE_PERMISSION)
            Channel.permissionResult(activity, grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED);
    }

    private static final class Entry {
        final Uri uri;
        final File file;
        final long size;

        Entry(Uri uri, File file, long size) {
            this.uri = uri;
            this.file = file;
            this.size = size;
        }

        InputStream open(ContentResolver resolver) throws IOException {
            InputStream stream = file == null ? resolver.openInputStream(uri) : new FileInputStream(file);
            if (stream == null) throw new IOException("无法读取备份文件");
            return new BufferedInputStream(stream);
        }
    }

    private static final class Channel extends WebMessagePort.WebMessageCallback {
        private static final Map<WebView, Channel> ACTIVE = new WeakHashMap<>();
        private static final ExecutorService IO = Executors.newSingleThreadExecutor(task -> new Thread(() -> {
            Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
            task.run();
        }, "RP-rolling-backup"));
        private final Activity activity;
        private final WebMessagePort port;
        private final ContentResolver resolver;
        private Uri pickedTree;
        private String pickId;
        private String permissionId;
        private volatile boolean closed;
        private boolean busy;
        private DownloadFiles.Target output;
        private String outputName;
        private MessageDigest writtenHash;
        private long writtenBytes;
        private InputStream input;
        private byte[] readBuffer;
        private MessageDigest readHash;
        private String readSha;
        private long readSize;
        private long readBytes;
        private Map<String, Entry> ownFiles;
        private Map<String, Entry> pickedFiles;

        private Channel(Activity activity, WebMessagePort port) {
            this.activity = activity;
            this.port = port;
            this.resolver = activity.getContentResolver();
            port.setWebMessageCallback(this);
        }

        static void install(WebView view) {
            if (ACTIVE.containsKey(view)) return;
            WebMessagePort[] pair = view.createWebMessageChannel();
            Channel channel = new Channel((Activity) view.getContext(), pair[0]);
            ACTIVE.put(view, channel);
            view.postWebMessage(new WebMessage("rphub-rolling-backup", new WebMessagePort[]{pair[1]}), Uri.parse(ORIGIN));
        }

        static void closeFor(WebView view) {
            Channel channel = ACTIVE.remove(view);
            if (channel == null) return;
            channel.closed = true;
            channel.port.close();
            IO.execute(() -> { channel.abortWrite(); channel.closeRead(); });
        }

        static void picked(Activity activity, Uri tree) {
            for (Channel channel : ACTIVE.values()) {
                if (channel.activity != activity || channel.pickId == null) continue;
                String id = channel.pickId;
                channel.pickId = null;
                channel.pickedTree = tree;
                channel.send(id, tree != null, tree == null ? "已取消选择目录" : true);
                return;
            }
        }

        static void permissionResult(Activity activity, boolean granted) {
            for (Channel channel : ACTIVE.values()) {
                if (channel.activity != activity || channel.permissionId == null) continue;
                String id = channel.permissionId;
                channel.permissionId = null;
                channel.send(id, granted, granted ? true : "请授予存储权限以写入下载目录");
                return;
            }
        }

        private void send(String id, boolean ok, Object value) {
            if (closed) return;
            try {
                JSONObject result = new JSONObject().put("id", id).put("ok", ok)
                        .put(ok ? "value" : "error", value == null ? JSONObject.NULL : value);
                port.postMessage(new WebMessage(result.toString()));
            } catch (Exception ignored) { }
        }

        @Override
        public void onMessage(WebMessagePort source, WebMessage message) {
            String id = "";
            try {
                JSONObject request = new JSONObject(message.getData());
                id = request.getString("id");
                String operation = request.getString("op");
                if (busy || pickId != null || permissionId != null) throw new IOException("备份目录正在处理另一项操作");
                if ("authorize".equals(operation)) {
                    authorize(id);
                    return;
                }
                if ("open".equals(operation) || "pick".equals(operation)) {
                    openFolder(id, "pick".equals(operation));
                    return;
                }
                final String callId = id;
                busy = true;
                IO.execute(() -> {
                    Object value = null;
                    String failure = null;
                    try { if (!closed) value = operate(operation, request); }
                    catch (Exception error) {
                        failure = error.getMessage() == null ? "备份文件操作失败" : error.getMessage();
                    }
                    final Object response = failure == null ? value : failure;
                    final boolean ok = failure == null;
                    activity.runOnUiThread(() -> { busy = false; send(callId, ok, response); });
                });
            } catch (Exception error) {
                send(id, false, error.getMessage() == null ? "备份请求无效" : error.getMessage());
            }
        }

        private void authorize(String id) throws IOException {
            String permission = Manifest.permission.WRITE_EXTERNAL_STORAGE;
            if (Build.VERSION.SDK_INT >= 29 || activity.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
                send(id, true, true);
                return;
            }
            try {
                permissionId = id;
                activity.requestPermissions(new String[]{permission}, WRITE_PERMISSION);
            } catch (RuntimeException error) {
                permissionId = null;
                throw new IOException("请在系统设置中授予存储权限", error);
            }
        }

        private void openFolder(String id, boolean select) throws IOException {
            Uri initial = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:" + FOLDER);
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (Build.VERSION.SDK_INT >= 26) intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initial);
            try {
                if (select) {
                    pickId = id;
                    activity.startActivityForResult(intent, PICK_DIRECTORY);
                } else {
                    Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(initial, DocumentsContract.Document.MIME_TYPE_DIR);
                    if (view.resolveActivity(activity.getPackageManager()) != null) activity.startActivity(view);
                    else activity.startActivity(intent);
                    send(id, true, true);
                }
            } catch (RuntimeException error) {
                pickId = null;
                throw new IOException("请在文件管理器打开「下载 / RP本地版 / 自动备份」", error);
            }
        }

        private Object operate(String operation, JSONObject request) throws Exception {
            if ("list".equals(operation)) {
                boolean picked = request.optBoolean("picked");
                Map<String, Entry> files = picked ? listTree() : listOwn();
                if (picked) pickedFiles = files; else ownFiles = files;
                JSONArray result = new JSONArray();
                for (Map.Entry<String, Entry> file : files.entrySet()) {
                    result.put(new JSONArray().put(file.getKey()).put(file.getValue().size));
                }
                return result;
            }
            if ("writeStart".equals(operation)) {
                if (output != null) throw new IOException("上一份分块尚未写完");
                outputName = name(request);
                if (files(false).containsKey(outputName)) throw new IOException("备份文件已存在");
                output = DownloadFiles.open(activity, Build.VERSION.SDK_INT >= 29 ? outputName : outputName + ".partial", MIME, FOLDER);
                writtenHash = MessageDigest.getInstance("SHA-256");
                writtenBytes = 0;
                return true;
            }
            if ("append".equals(operation)) {
                requireOutput();
                String text = request.getString("text");
                if (text.length() > BLOCK) throw new IOException("备份分块超出写入大小");
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                output.output.write(bytes);
                writtenHash.update(bytes);
                writtenBytes += bytes.length;
                return true;
            }
            if ("finish".equals(operation)) return finishWrite(request.getLong("bytes"));
            if ("abort".equals(operation)) { abortWrite(); return true; }
            if ("remove".equals(operation)) {
                String fileName = name(request);
                Entry file = files(false).get(fileName);
                if (file == null) return true;
                if (file.file != null) {
                    if (file.file.exists() && !file.file.delete()) throw new IOException("无法整理自动备份的旧分块");
                } else if (resolver.delete(file.uri, null, null) != 1) {
                    ownFiles = null;
                    throw new IOException("无法整理自动备份的旧分块");
                }
                ownFiles.remove(fileName);
                return true;
            }
            if ("readStart".equals(operation)) {
                closeRead();
                Entry file = files(request.optBoolean("picked")).get(name(request));
                if (file == null) throw new IOException("备份缺少数据分块，请选择完整的自动备份目录");
                input = file.open(resolver);
                readBuffer = new byte[BLOCK];
                readSha = request.optString("sha");
                readSize = request.optLong("bytes", file.size);
                readBytes = 0;
                readHash = readSha.isEmpty() ? null : MessageDigest.getInstance("SHA-256");
                return true;
            }
            if ("readNext".equals(operation)) {
                if (input == null) throw new IOException("备份文件尚未打开");
                int bytes = input.read(readBuffer);
                if (bytes == -1) {
                    boolean valid = (readSize < 0 || readBytes == readSize)
                            && (readHash == null || hex(readHash.digest()).equals(readSha));
                    closeRead();
                    if (!valid) throw new IOException("自动备份文件校验失败，请检查目录是否完整");
                    return JSONObject.NULL;
                }
                readBytes += bytes;
                if (readSize >= 0 && readBytes > readSize) {
                    closeRead();
                    throw new IOException("自动备份文件大小发生变化");
                }
                if (readHash != null) readHash.update(readBuffer, 0, bytes);
                return Base64.encodeToString(readBuffer, 0, bytes, Base64.NO_WRAP);
            }
            if ("readClose".equals(operation)) { closeRead(); return true; }
            throw new IOException("无法识别备份操作");
        }

        private void requireOutput() throws IOException {
            if (output == null) throw new IOException("备份文件尚未打开");
        }

        private JSONObject finishWrite(long expectedBytes) throws Exception {
            requireOutput();
            DownloadFiles.Target target = output;
            try {
                if (expectedBytes != writtenBytes) throw new IOException("自动备份写入大小校验失败");
                String expectedSha = hex(writtenHash.digest());
                target.output.flush();
                if (target.output instanceof FileOutputStream) ((FileOutputStream) target.output).getFD().sync();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[64 * 1024];
                long size = 0L;
                try (InputStream check = new Entry(target.uri, target.file, 0).open(resolver)) {
                    for (int count; (count = check.read(buffer)) != -1;) {
                        size += count;
                        if (size > expectedBytes) throw new IOException("自动备份写入大小校验失败");
                        digest.update(buffer, 0, count);
                    }
                }
                if (size != expectedBytes || !hex(digest.digest()).equals(expectedSha)) throw new IOException("自动备份写入校验失败");
                if (target.uri == null) {
                    target.output.close();
                    File destination = new File(target.file.getParentFile(), outputName);
                    if (destination.exists() || !target.file.renameTo(destination)) throw new IOException("无法提交自动备份文件");
                    target.file = destination;
                } else {
                    String path = DownloadFiles.finish(activity, target.output, target.file, target.uri, MIME);
                    if (!path.endsWith("/" + outputName)) throw new IOException("自动备份文件名发生变化");
                }
                files(false).put(outputName, new Entry(target.uri, target.file, size));
                output = null;
                return new JSONObject().put("bytes", size).put("sha", expectedSha);
            } finally { abortWrite(); }
        }

        private static String hex(byte[] bytes) {
            StringBuilder result = new StringBuilder(bytes.length * 2);
            for (byte value : bytes) result.append(Character.forDigit((value & 0xff) >>> 4, 16))
                    .append(Character.forDigit(value & 15, 16));
            return result.toString();
        }

        private Map<String, Entry> files(boolean fromPicker) throws IOException {
            if (fromPicker) {
                if (pickedFiles == null) pickedFiles = listTree();
                return pickedFiles;
            }
            if (ownFiles == null) ownFiles = listOwn();
            return ownFiles;
        }

        private Map<String, Entry> listOwn() throws IOException {
            Map<String, Entry> entries = new HashMap<>();
            if (Build.VERSION.SDK_INT >= 29) {
                Uri downloads = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                String[] columns = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE };
                String filter = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.IS_PENDING + "=0 AND "
                        + MediaStore.MediaColumns.OWNER_PACKAGE_NAME + "=?";
                try (Cursor rows = resolver.query(downloads, columns, filter, new String[]{FOLDER + "/", activity.getPackageName()}, null)) {
                    if (rows == null) throw new IOException("无法列出自动备份目录");
                    while (rows.moveToNext()) {
                        String file = rows.getString(1);
                        if (validName(file)) add(entries, file, new Entry(ContentUris.withAppendedId(downloads, rows.getLong(0)), null,
                                rows.isNull(2) ? -1 : rows.getLong(2)));
                    }
                }
            } else {
                File folder = Environment.getExternalStoragePublicDirectory(FOLDER);
                File[] files = folder.listFiles();
                if (files == null && folder.exists()) throw new IOException("无法列出自动备份目录");
                if (files != null) for (File file : files) {
                    if (validName(file.getName()) && file.isFile() && file.getCanonicalFile().getParentFile().equals(folder.getCanonicalFile()))
                        add(entries, file.getName(), new Entry(null, file, file.length()));
                }
            }
            return entries;
        }

        private Map<String, Entry> listTree() throws IOException {
            if (pickedTree == null) throw new IOException("请先选择自动备份目录");
            Map<String, Entry> entries = new HashMap<>();
            Uri tree = pickedTree;
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            String[] columns = { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_MIME_TYPE };
            try (Cursor rows = resolver.query(children, columns, null, null, null)) {
                if (rows == null) throw new IOException("无法读取所选自动备份目录");
                while (rows.moveToNext()) {
                    String file = rows.getString(1);
                    if (validName(file) && !DocumentsContract.Document.MIME_TYPE_DIR.equals(rows.getString(3)))
                        add(entries, file, new Entry(DocumentsContract.buildDocumentUriUsingTree(tree, rows.getString(0)), null,
                                rows.isNull(2) ? -1 : rows.getLong(2)));
                }
            }
            return entries;
        }

        private static void add(Map<String, Entry> files, String name, Entry entry) throws IOException {
            if (files.put(name, entry) != null) throw new IOException("备份目录中存在同名文件");
        }

        private static boolean validName(String name) { return name != null && NAME.matcher(name).matches(); }

        private static String name(JSONObject request) throws Exception {
            String name = request.getString("name");
            if (!validName(name)) throw new IOException("无效的自动备份文件名");
            return name;
        }

        private void closeRead() {
            try { if (input != null) input.close(); } catch (IOException ignored) { }
            input = null;
            readBuffer = null;
            readHash = null;
        }

        private void abortWrite() {
            if (output == null) return;
            DownloadFiles.discard(activity, output);
            output = null;
        }
    }
}
