package com.rphub.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Environment;
import android.os.StatFs;
import android.provider.DocumentsContract;
import android.util.AtomicFile;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Files belong to a fixed app directory; callers cannot supply absolute paths. */
public final class LocalFiles {
    private final File personal;
    private final File shared;
    private Context context;
    private static final ConcurrentHashMap<String, Uri> backupReads = new ConcurrentHashMap<>();
    private static final String BACKUP_READ_URL = "https://sta1n156.github.io/RP-Hub/__rphub_backup_read__";
    private final Map<String, TextWriteSession> textWrites = new HashMap<>();
    private static final int TEXT_READ_CHUNK_CHARS = 64 * 1024;
    private static final int MAX_TEXT_READ_SESSIONS = 16;
    private final java.util.LinkedHashMap<String, Reader> textReads = new java.util.LinkedHashMap<>();

    private static final class TextWriteSession {
        final AtomicFile atomic;
        final FileOutputStream output;

        TextWriteSession(AtomicFile atomic, FileOutputStream output) {
            this.atomic = atomic;
            this.output = output;
        }
    }

    public LocalFiles(Context context) {
        this(new File(context.getFilesDir(), "RP数据"),
            new File(context.getExternalFilesDir(null) != null
                ? context.getExternalFilesDir(null) : context.getFilesDir(), "RP数据"));
        this.context = context.getApplicationContext();
    }

    public LocalFiles(File privateRoot, File sharedRoot) {
        personal = new File(privateRoot, "个人数据");
        shared = sharedRoot;
    }

    private File file(String relative) throws IOException {
        return LocalPaths.resolve(personal, shared, relative);
    }

    private static String response(Object value, Exception error) {
        try {
            JSONObject result = new JSONObject();
            result.put("ok", error == null);
            if (error == null) result.put("value", value == null ? JSONObject.NULL : value);
            else result.put("error", error.getMessage());
            return result.toString();
        } catch (Exception ignored) { return "{\"ok\":false,\"error\":\"Storage error\"}"; }
    }

    private void write(String relative, byte[] bytes) throws IOException {
        File target = file(relative);
        if (!target.getParentFile().isDirectory() && !target.getParentFile().mkdirs())
            throw new IOException("Cannot create storage directory");
        AtomicFile atomic = new AtomicFile(target);
        FileOutputStream stream = null;
        try {
            stream = atomic.startWrite();
            stream.write(bytes);
            atomic.finishWrite(stream);
        } catch (IOException error) {
            atomic.failWrite(stream);
            throw error;
        }
    }

    private void writeTextFile(String relative, String text) throws IOException {
        File target = file(relative);
        if (!target.getParentFile().isDirectory() && !target.getParentFile().mkdirs())
            throw new IOException("Cannot create storage directory");
        AtomicFile atomic = new AtomicFile(target);
        FileOutputStream stream = null;
        try {
            stream = atomic.startWrite();
            TextFileIO.writeUtf8(text, stream);
            atomic.finishWrite(stream);
        } catch (IOException error) {
            atomic.failWrite(stream);
            throw error;
        }
    }

    private boolean textMatches(String relative, String text) throws IOException {
        File target = file(relative);
        if (!target.isFile() && !new File(target + ".bak").isFile()) return false;
        return TextFileIO.matches(new AtomicFile(target).openRead(), text);
    }

    @JavascriptInterface
    public synchronized String beginTextWrite(String relative) {
        AtomicFile atomic = null;
        FileOutputStream output = null;
        try {
            File target = file(relative);
            if (!target.getParentFile().isDirectory() && !target.getParentFile().mkdirs())
                throw new IOException("Cannot create storage directory");
            atomic = new AtomicFile(target);
            output = atomic.startWrite();
            String token = UUID.randomUUID().toString();
            textWrites.put(token, new TextWriteSession(atomic, output));
            return response(token, null);
        } catch (Exception error) {
            if (atomic != null) atomic.failWrite(output);
            return response(null, error);
        }
    }

    @JavascriptInterface
    public synchronized String appendTextWrite(String token, String text) {
        TextWriteSession session = textWrites.get(token);
        if (session == null) return response(null, new IOException("Text write session expired"));
        try {
            TextFileIO.writeUtf8(text, session.output);
            return response(true, null);
        } catch (Exception error) {
            abortTextWrite(token);
            return response(null, error);
        }
    }

    @JavascriptInterface
    public synchronized String finishTextWrite(String token) {
        TextWriteSession session = textWrites.remove(token);
        if (session == null) return response(null, new IOException("Text write session expired"));
        try {
            session.atomic.finishWrite(session.output);
            return response(true, null);
        } catch (Exception error) {
            session.atomic.failWrite(session.output);
            return response(null, error);
        }
    }

    @JavascriptInterface
    public synchronized String abortTextWrite(String token) {
        TextWriteSession session = textWrites.remove(token);
        if (session == null) return response(false, null);
        session.atomic.failWrite(session.output);
        return response(true, null);
    }

    @JavascriptInterface
    public synchronized String writeText(String relative, String text) {
        try { writeTextFile(relative, text); return response(true, null); }
        catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String writeImage(String relative, String encoded) {
        try {
            if (!relative.startsWith("图片/") || encoded.length() > 48 * 1024 * 1024)
                throw new IOException("Invalid image");
            write(relative, Base64.decode(encoded, Base64.DEFAULT));
            return response(true, null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String readText(String relative) {
        try { return response(read(relative), null); }
        catch (Exception error) { return response(null, error); }
    }

    private String read(String relative) throws IOException {
        File target = file(relative);
        if (!target.isFile() && !new File(target + ".bak").isFile()) return null;
        try (InputStream input = new AtomicFile(target).openRead();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static void closeQuietly(Reader reader) {
        if (reader == null) return;
        try { reader.close(); } catch (Exception ignored) {}
    }

    private static String readChars(Reader reader, int maxChars, boolean[] doneOut) throws IOException {
        char[] buffer = new char[maxChars + 1];
        int total = 0;
        while (total < maxChars) {
            int count = reader.read(buffer, total, maxChars - total);
            if (count == -1) {
                doneOut[0] = true;
                return new String(buffer, 0, total);
            }
            total += count;
        }
        if (total > 0 && Character.isHighSurrogate(buffer[total - 1])) {
            int extra = reader.read();
            if (extra == -1) {
                doneOut[0] = true;
            } else {
                buffer[total++] = (char) extra;
            }
        }
        return new String(buffer, 0, total);
    }

    @JavascriptInterface
    public synchronized String beginTextRead(String relative) {
        Reader reader = null;
        try {
            File target = file(relative);
            if (!target.isFile() && !new File(target + ".bak").isFile()) return response(null, null);
            reader = new BufferedReader(new InputStreamReader(new AtomicFile(target).openRead(), StandardCharsets.UTF_8), 16384);
            boolean[] done = new boolean[] { false };
            String chunk = readChars(reader, TEXT_READ_CHUNK_CHARS, done);
            JSONObject payload = new JSONObject();
            payload.put("text", chunk);
            payload.put("done", done[0]);
            if (done[0]) {
                closeQuietly(reader);
                reader = null;
            } else {
                while (textReads.size() >= MAX_TEXT_READ_SESSIONS) {
                    String oldestKey = textReads.keySet().iterator().next();
                    closeQuietly(textReads.remove(oldestKey));
                }
                String token = UUID.randomUUID().toString();
                textReads.put(token, reader);
                reader = null;
                payload.put("token", token);
            }
            return response(payload, null);
        } catch (Exception error) {
            closeQuietly(reader);
            return response(null, error);
        }
    }

    @JavascriptInterface
    public synchronized String readTextChunk(String token) {
        Reader reader = textReads.get(token);
        if (reader == null) return response(null, new IOException("Text read session expired"));
        try {
            boolean[] done = new boolean[] { false };
            String chunk = readChars(reader, TEXT_READ_CHUNK_CHARS, done);
            if (done[0]) {
                textReads.remove(token);
                closeQuietly(reader);
            }
            JSONObject payload = new JSONObject();
            payload.put("text", chunk);
            payload.put("done", done[0]);
            return response(payload, null);
        } catch (Exception error) {
            textReads.remove(token);
            closeQuietly(reader);
            return response(null, error);
        }
    }

    @JavascriptInterface
    public synchronized String abortTextRead(String token) {
        Reader reader = textReads.remove(token);
        if (reader == null) return response(false, null);
        closeQuietly(reader);
        return response(true, null);
    }

    @JavascriptInterface
    public synchronized String writeTextIfChanged(String relative, String text) {
        try {
            if (textMatches(relative, text)) return response(false, null);
            writeTextFile(relative, text);
            return response(true, null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public synchronized String consumeReleaseNotice() {
        try {
            int version = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionCode;
            android.content.SharedPreferences preferences = context.getSharedPreferences("local_release_notice", Context.MODE_PRIVATE);
            if (preferences.getInt("shown_version", 0) >= version) return response(false, null);
            if (!preferences.edit().putInt("shown_version", version).commit())
                throw new IOException("Cannot save announcement state");
            return response(true, null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public String runtimeInfo() {
        try {
            PackageInfo app = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            JSONObject info = new JSONObject().put("packageName", app.packageName).put("version", app.versionName)
                .put("android", android.os.Build.VERSION.RELEASE);
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                PackageInfo engine = android.webkit.WebView.getCurrentWebViewPackage();
                if (engine != null) info.put("webView", engine.packageName + " " + engine.versionName);
            }
            return response(info, null);
        } catch (Exception error) { return response(null, error); }
    }

    /** Fixed storage volumes only. No caller paths, file enumeration or document-provider guesses. */
    private static JSONObject storageVolume(File path) {
        JSONObject info = new JSONObject();
        try {
            info.put("known", false);
            // A new app directory may not exist yet. Stat an existing ancestor on its volume.
            int parents = 0;
            while (path != null && !path.exists() && parents++ < 32) path = path.getParentFile();
            if (path == null || !path.exists()) return info;
            StatFs stats = new StatFs(path.getAbsolutePath());
            long total = stats.getTotalBytes();
            long available = stats.getAvailableBytes();
            if (total <= 0 || available < 0 || available > total) return info;
            info.put("known", true).put("availableBytes", available).put("totalBytes", total);
        } catch (Exception ignored) { /* Missing/removable volumes remain unknown. */ }
        return info;
    }

    @JavascriptInterface
    public String storageInfo() {
        try {
            JSONObject volumes = new JSONObject()
                .put("database", storageVolume(context == null ? personal : context.getFilesDir()))
                .put("mirror", storageVolume(shared))
                .put("appBackups", storageVolume(context == null ? null : context.getExternalFilesDir(null)));
            File downloadsVolume = null;
            // Older DownloadFiles uses the primary public filesystem directory. API 29+ uses
            // the synthetic MediaStore external collection; do not infer its actual target
            // volume from the primary filesystem, or change the existing download behavior.
            boolean downloadsKnown = context != null && android.os.Build.VERSION.SDK_INT < 29
                && Environment.MEDIA_MOUNTED.equals(Environment.getExternalStorageState());
            if (downloadsKnown)
                downloadsVolume = Environment.getExternalStorageDirectory();
            volumes.put("downloads", storageVolume(downloadsVolume));
            JSONObject targets = new JSONObject().put("downloads", downloadsKnown ? "downloads" : JSONObject.NULL)
                .put("appBackups", "appBackups")
                .put("folder", JSONObject.NULL).put("picker", JSONObject.NULL);
            return response(new JSONObject().put("schema", 1).put("volumes", volumes).put("targets", targets), null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String readImage(String relative) {
        try {
            if (relative == null || !relative.startsWith("图片/") || relative.endsWith(".json"))
                throw new IOException("Not an image");
            File target = file(relative);
            if (!target.isFile() || target.length() > 32 * 1024 * 1024)
                throw new IOException("Image missing or too large");
            String extension = MimeTypeMap.getFileExtensionFromUrl(target.getName());
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
            if (mime == null || !mime.startsWith("image/")) throw new IOException("Not an image");
            try (InputStream input = new FileInputStream(target);
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16384];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                return response(new JSONObject().put("base64", Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP))
                    .put("mime", mime), null);
            }
        } catch (Exception error) { return response(null, error); }
    }

    /** Review downloads are written by the host into 图片/审核; read them without relying on MimeTypeMap. */
    @JavascriptInterface
    public synchronized String readReviewImage(String relative) {
        try {
            if (relative == null || !relative.startsWith("图片/审核/") || relative.endsWith(".json"))
                throw new IOException("Not a review image");
            File target = file(relative);
            if (!target.isFile() || target.length() > 32 * 1024 * 1024)
                throw new IOException("Review image missing or too large");
            try (InputStream input = new FileInputStream(target);
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16384];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                return response(new JSONObject().put("base64", Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP))
                    .put("mime", "image/png"), null);
            }
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String exists(String relative) {
        try { return response(file(relative).isFile(), null); }
        catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String list(String relative) {
        try {
            JSONArray result = new JSONArray();
            File[] children = file(relative).listFiles();
            if (children != null) for (File child : children) {
                if (child.getName().endsWith(".bak") || child.getName().endsWith(".new")) continue;
                JSONObject item = new JSONObject();
                item.put("name", child.getName());
                item.put("directory", child.isDirectory());
                item.put("bytes", child.isFile() ? child.length() : 0);
                item.put("modified", child.lastModified());
                result.put(item);
            }
            return response(result, null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public synchronized String remove(String relative) {
        try {
            File target = file(relative);
            if (target.isDirectory()) throw new IOException("Only individual files may be removed");
            new AtomicFile(target).delete();
            return response(!target.exists(), null);
        } catch (Exception error) { return response(null, error); }
    }

    /** Copies card gallery images between two 图片/ folders without decoding them. */
    @JavascriptInterface
    public synchronized String copyFolder(String from, String to) {
        try {
            if (from == null || to == null) throw new IOException("Invalid folder");
            if (!from.startsWith("图片/") || !to.startsWith("图片/") || from.endsWith("/") || to.endsWith("/"))
                throw new IOException("Only image folders may be copied");
            File source = file(from);
            File target = file(to);
            if (!source.isDirectory()) throw new IOException("Source folder missing");
            if (target.equals(source)) throw new IOException("Source and target are the same folder");
            if (!target.isDirectory() && !target.mkdirs()) throw new IOException("Cannot create target folder");
            int copied = 0;
            int skipped = 0;
            int failed = 0;
            File[] children = source.listFiles();
            if (children != null) for (File child : children) {
                String name = child.getName();
                if (!child.isFile() || name.endsWith(".bak") || name.endsWith(".new")) continue;
                File dest = new File(target, name);
                if (dest.isFile() && dest.length() == child.length()) { skipped += 1; continue; }
                try {
                    copyStream(child, dest);
                    copied += 1;
                } catch (Exception copyError) {
                    failed += 1;
                }
            }
            return response(new JSONObject().put("copied", copied).put("skipped", skipped).put("failed", failed), null);
        } catch (Exception error) {
            return response(null, error);
        }
    }

    private static void copyStream(File from, File to) throws IOException {
        File parent = to.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Cannot create directory");
        try (InputStream input = new FileInputStream(from); OutputStream output = new FileOutputStream(to)) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        }
    }

    /**
     * 广场搜索用的最小 GET。App 页面从 file:// 加载，WebView 里直接 fetch 广场会撞 CORS
     * （接口不返 Access-Control-Allow-Origin，真机报 Failed to fetch），改由原生取文本。
     * 只放行广场域名，避免这个接口变成任意 URL 的代理。
     */
    private static boolean isTrustedPlazaUrl(java.net.URL url) {
        String host = url.getHost();
        return "https".equalsIgnoreCase(url.getProtocol())
            && url.getUserInfo() == null
            && (url.getPort() == -1 || url.getPort() == 443)
            && ("rphforum.sta1n.cn".equalsIgnoreCase(host) || "rphforum.zeabur.app".equalsIgnoreCase(host));
    }

    /** 广场接口统一出口：只放行广场域名，带上 Bearer 令牌与 WebView 里的登录 cookie。 */
    private String requestPlaza(String url, String method, String body, String token) {
        java.net.HttpURLConnection connection = null;
        try {
            if (url == null) throw new IOException("Blocked host");
            java.net.URL target = new java.net.URL(url);
            if (!isTrustedPlazaUrl(target)) throw new IOException("Blocked host");
            connection = (java.net.HttpURLConnection) target.openConnection();
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(15000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "RP-Hub-local");
            if (token != null && !token.isEmpty())
                connection.setRequestProperty("Authorization", "Bearer " + token);
            String cookie = android.webkit.CookieManager.getInstance().getCookie(url);
            if (cookie != null && !cookie.isEmpty()) connection.setRequestProperty("Cookie", cookie);
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json");
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = connection.getResponseCode();
            InputStream input = code >= 200 && code < 300 ? connection.getInputStream() : connection.getErrorStream();
            String text = "";
            if (input != null) {
                try (InputStream stream = input;
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[16384];
                    int count;
                    while ((count = stream.read(buffer)) != -1) {
                        output.write(buffer, 0, count);
                        if (output.size() > 4 * 1024 * 1024) throw new IOException("Response too large");
                    }
                    text = new String(output.toByteArray(), StandardCharsets.UTF_8);
                }
            }
            if (code < 200 || code >= 300) {
                String message = text;
                try {
                    JSONObject parsed = new JSONObject(text);
                    if (parsed.has("error")) message = parsed.getString("error");
                } catch (Exception ignored) { }
                if (message == null || message.isEmpty()) message = "HTTP " + code;
                if (message.length() > 200) message = message.substring(0, 200);
                throw new IOException(message);
            }
            return response(text, null);
        } catch (Exception error) {
            return response(null, error);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /**
     * 下载角色卡：返回 {"base64","bytes"}，上限 32 MB。
     * 文件地址可能是广场同源的相对路径（前端已补全成绝对地址），也可能落在对象存储上，
     * 所以这里只要求 https，不再锁死主机；但令牌与 cookie 只发给广场域名，
     * 免得把登录态带给第三方存储。
     */
    private String requestPlazaFile(String url, String token) {
        java.net.HttpURLConnection connection = null;
        try {
            if (url == null) throw new IOException("下载地址为空");
            java.net.URL target = new java.net.URL(url);
            if (!"https".equalsIgnoreCase(target.getProtocol()))
                throw new IOException("Blocked scheme: " + target.getProtocol());
            boolean plazaHost = isTrustedPlazaUrl(target);
            connection = (java.net.HttpURLConnection) target.openConnection();
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(30000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "*/*");
            connection.setRequestProperty("User-Agent", "RP-Hub-local");
            if (plazaHost && token != null && !token.isEmpty())
                connection.setRequestProperty("Authorization", "Bearer " + token);
            if (plazaHost) {
                String cookie = android.webkit.CookieManager.getInstance().getCookie(url);
                if (cookie != null && !cookie.isEmpty()) connection.setRequestProperty("Cookie", cookie);
            }
            int code = connection.getResponseCode();
            if (code < 200 || code >= 300) throw new IOException("下载失败 HTTP " + code);
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[32768];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    output.write(buffer, 0, count);
                    if (output.size() > 32 * 1024 * 1024) throw new IOException("角色卡超过 32 MB");
                }
                byte[] bytes = output.toByteArray();
                return response(new JSONObject().put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP))
                    .put("bytes", bytes.length), null);
            }
        } catch (Exception error) {
            return response(null, error);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    @JavascriptInterface
    public String httpGetText(String url) {
        return requestPlaza(url, "GET", null, null);
    }

    @JavascriptInterface
    public String httpGetTextAuth(String url, String token) {
        return requestPlaza(url, "GET", null, token);
    }

    @JavascriptInterface
    public String httpPostJson(String url, String body, String token) {
        return requestPlaza(url, "POST", body == null ? "" : body, token);
    }

    @JavascriptInterface
    public String httpGetBase64(String url, String token) {
        return requestPlazaFile(url, token);
    }

    // ── 下载交给后台线程 ──────────────────────────────────────────────
    // 之前的 httpGetBase64 是同步 JS 接口：网络读 30 s 期间整条 JS 线程被占住，
    // 界面（连「下载导入中…」）全冻住，看着就是点下去卡死。
    // 现在拆成 启动 / 轮询 / 分块读，单次调用都只做几十毫秒的活。
    private static final ConcurrentHashMap<String, PlazaDownload> plazaDownloads = new ConcurrentHashMap<>();

    private static final class PlazaDownload {
        volatile String state = "running";
        volatile String error;
        volatile long received;
        volatile long total;
        volatile File file;
    }

    @JavascriptInterface
    public String startPlazaDownload(final String url, final String token, final String key) {
        try {
            if (key == null || !key.matches("[\\w-]{1,64}")) throw new IOException("下载标识无效");
            final java.net.URL target = new java.net.URL(url);
            if (!"https".equalsIgnoreCase(target.getProtocol()))
                throw new IOException("Blocked scheme: " + target.getProtocol());
            final boolean plazaHost = isTrustedPlazaUrl(target);
            File dir = new File(context.getCacheDir(), "plaza-download");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("缓存目录不可用");
            final File out = new File(dir, key + ".png");
            final PlazaDownload task = new PlazaDownload();
            task.file = out;
            plazaDownloads.put(key, task);
            Thread worker = new Thread(new Runnable() {
                @Override
                public void run() {
                    java.net.HttpURLConnection connection = null;
                    try {
                        connection = (java.net.HttpURLConnection) target.openConnection();
                        connection.setConnectTimeout(8000);
                        connection.setReadTimeout(30000);
                        connection.setInstanceFollowRedirects(true);
                        connection.setRequestMethod("GET");
                        connection.setRequestProperty("Accept", "*/*");
                        connection.setRequestProperty("User-Agent", "RP-Hub-local");
                        if (plazaHost && token != null && !token.isEmpty())
                            connection.setRequestProperty("Authorization", "Bearer " + token);
                        if (plazaHost) {
                            String cookie = android.webkit.CookieManager.getInstance().getCookie(url);
                            if (cookie != null && !cookie.isEmpty())
                                connection.setRequestProperty("Cookie", cookie);
                        }
                        int code = connection.getResponseCode();
                        if (code < 200 || code >= 300) throw new IOException("下载失败 HTTP " + code);
                        task.total = connection.getContentLength();
                        long written = 0;
                        try (InputStream input = connection.getInputStream();
                             FileOutputStream output = new FileOutputStream(out)) {
                            byte[] buffer = new byte[32768];
                            int count;
                            while ((count = input.read(buffer)) != -1) {
                                output.write(buffer, 0, count);
                                written += count;
                                task.received = written;
                                if (written > 32L * 1024 * 1024) throw new IOException("角色卡超过 32 MB");
                            }
                        }
                        task.total = written;
                        task.state = "done";
                    } catch (Exception error) {
                        task.error = error.getMessage() == null ? "下载失败" : error.getMessage();
                        task.state = "failed";
                        try { if (out.exists()) out.delete(); } catch (Exception ignored) { }
                    } finally {
                        if (connection != null) connection.disconnect();
                    }
                }
            }, "plaza-download");
            worker.setDaemon(true);
            worker.start();
            return response(true, null);
        } catch (Exception error) {
            return response(null, error);
        }
    }

    @JavascriptInterface
    public String pollPlazaDownload(String key) {
        try {
            PlazaDownload task = plazaDownloads.get(key);
            if (task == null) return response(new JSONObject().put("state", "missing"), null);
            JSONObject value = new JSONObject().put("state", task.state)
                .put("received", task.received)
                .put("total", task.total);
            if ("failed".equals(task.state))
                value.put("error", task.error == null ? "下载失败" : task.error);
            return response(value, null);
        } catch (Exception error) {
            return response(null, error);
        }
    }

    /** 分块读：单次最多 1 MB，避免一次性 20 MB 的 base64 把 JS 线程按住。 */
    @JavascriptInterface
    public String readPlazaDownloadChunk(String key, int offset, int length) {
        java.io.RandomAccessFile handle = null;
        try {
            PlazaDownload task = plazaDownloads.get(key);
            if (task == null || task.file == null || !task.file.isFile())
                throw new IOException("下载文件不存在");
            long size = task.file.length();
            int start = Math.max(0, offset);
            if (start >= size) throw new IOException("已读到文件末尾");
            int want = Math.max(1, Math.min(length, 1024 * 1024));
            byte[] buffer = new byte[(int) Math.min(want, size - start)];
            handle = new java.io.RandomAccessFile(task.file, "r");
            handle.seek(start);
            handle.readFully(buffer);
            JSONObject value = new JSONObject()
                .put("base64", Base64.encodeToString(buffer, Base64.NO_WRAP))
                .put("bytes", buffer.length)
                .put("size", size);
            return response(value, null);
        } catch (Exception error) {
            return response(null, error);
        } finally {
            if (handle != null) { try { handle.close(); } catch (Exception ignored) { } }
        }
    }

    @JavascriptInterface
    public String releasePlazaDownload(String key) {
        PlazaDownload task = plazaDownloads.remove(key);
        if (task != null && task.file != null) {
            try { task.file.delete(); } catch (Exception ignored) { }
        }
        return response(true, null);
    }

    @JavascriptInterface
    public String downloadDirectory() {
        return DownloadFiles.directory(DownloadFiles.BACKUPS);
    }

    @JavascriptInterface
    public String locations() {
        try {
            return response(new JSONObject().put("personal", personal.getAbsolutePath())
                .put("characters", new File(shared, "角色卡数据").getAbsolutePath())
                .put("images", new File(shared, "图片").getAbsolutePath()), null);
        } catch (Exception error) { return response(null, error); }
    }

    @JavascriptInterface
    public String prepareBackupFileRead(String id, boolean treeDocument) {
        try {
            Uri uri;
            if (treeDocument) {
                String folder = context.getSharedPreferences("rphub_settings", 0).getString("backup_folder", "");
                if (folder.isEmpty()) throw new IOException("Backup folder unavailable");
                Uri tree = Uri.parse(folder);
                uri = DocumentsContract.buildDocumentUriUsingTree(tree, id);
            } else {
                File root = new File(context.getExternalFilesDir(null), "backups").getCanonicalFile();
                File target = new File(id).getCanonicalFile();
                if (!target.getPath().startsWith(root.getPath() + File.separator) || !target.isFile())
                    throw new IOException("Backup unavailable");
                uri = Uri.fromFile(target);
            }
            String token = UUID.randomUUID().toString();
            if (backupReads.size() >= 8) backupReads.clear();
            backupReads.put(token, uri);
            return token;
        } catch (Exception error) { return "ERR:" + error.getMessage(); }
    }

    public static WebResourceResponse backupResponse(Context context, String url) {
        if (url == null || !url.startsWith(BACKUP_READ_URL + "?")) return null;
        try {
            Uri uri = backupReads.remove(Uri.parse(url).getQueryParameter("t"));
            if (uri == null) throw new IOException("Backup read expired");
            InputStream stream = context.getContentResolver().openInputStream(uri);
            if (stream == null) throw new IOException("Backup unavailable");
            WebResourceResponse result = new WebResourceResponse("application/json", "UTF-8", stream);
            result.setResponseHeaders(Collections.singletonMap("Cache-Control", "no-store"));
            return result;
        } catch (Exception error) {
            WebResourceResponse result = new WebResourceResponse("application/json", "UTF-8",
                new ByteArrayInputStream("{\"error\":\"Backup unavailable\"}".getBytes(StandardCharsets.UTF_8)));
            result.setStatusCodeAndReasonPhrase(404, "Not Found");
            return result;
        }
    }

    public static WebResourceResponse imageResponse(Context context, String url) {
        String prefix = "https://sta1n156.github.io/RP-Hub/_files/";
        if (url == null || !url.startsWith(prefix)) return null;
        try {
            String relative = Uri.decode(Uri.parse(url).getEncodedPath().substring("/RP-Hub/_files/".length()));
            if (!relative.startsWith("图片/") || relative.endsWith(".json")) throw new IOException("Not an image");
            File target = new LocalFiles(context).file(relative);
            String extension = MimeTypeMap.getFileExtensionFromUrl(target.getName());
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
            if (mime == null || !mime.startsWith("image/")) throw new IOException("Not an image");
            return new WebResourceResponse(mime, null, new FileInputStream(target));
        } catch (Exception error) {
            WebResourceResponse response = new WebResourceResponse("text/plain", "UTF-8",
                new ByteArrayInputStream(new byte[0]));
            response.setStatusCodeAndReasonPhrase(404, "Not Found");
            return response;
        }
    }
}
