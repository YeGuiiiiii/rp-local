package com.rphub.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.MimeTypeMap;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.WeakHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipFile;

/** Optional, signed cumulative overlay on this APK's immutable web assets. */
public final class WebResourceUpdates {
    private static final String ENTRY = "https://sta1n156.github.io/RP-Hub/";
    private static final String FEED = "https://121.40.147.125/rp-software/web-updates/";
    private static final String PACKAGE = "com.rphub.local2";
    private static final long BOOT_TIMEOUT = 60_000, TRANSFER_TIMEOUT = 120_000;
    private static final long STORAGE_RESERVE = 32 * 1024 * 1024;
    private static final Map<WebView, WebResourceUpdates> INSTANCES = Collections.synchronizedMap(new WeakHashMap<>());
    private static final Map<String, String> NO_CACHE = Collections.singletonMap("Cache-Control", "no-store");
    private static final Object DISK = new Object();
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private static final Pattern OWNED = Pattern.compile("([1-9][0-9]{0,9})-([1-9][0-9]{0,7})\\.(zip|meta|part)");

    private final WebView view;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final File folder, baseApk;
    private String cachedApkSha;
    private final SharedPreferences prefs;
    private final PublicKey signer;
    private final int shell;
    private volatile Patch loaded;
    private volatile boolean closed;
    private volatile int progress;
    private volatile WebUpdateBundle offer;
    private volatile String phase = "idle", error = "", notice = "";
    private Channel channel;
    private String watchedUrl;
    private int watchGeneration;
    private boolean watching;

    private static final class Patch {
        final WebUpdateBundle bundle;
        final File zip;
        final Set<String> files;
        Patch(WebUpdateBundle bundle, File zip, Set<String> files) {
            this.bundle = bundle;
            this.zip = zip;
            this.files = files;
        }
    }

    private WebResourceUpdates(Activity activity, WebView view, int shell, PublicKey signer) {
        this.view = view;
        this.shell = shell;
        this.signer = signer;
        baseApk = new File(activity.getApplicationInfo().sourceDir);
        folder = new File(activity.getNoBackupFilesDir(), "web-resource-updates");
        prefs = activity.getSharedPreferences("rpl-web-updates-" + shell, Activity.MODE_PRIVATE);
        synchronized (DISK) { restore(); }
    }

    @SuppressWarnings("deprecation")
    public static void install(Activity activity, WebView view) {
        if (Build.VERSION.SDK_INT < 23 || !PACKAGE.equals(activity.getPackageName())) return;
        try {
            PackageInfo info = activity.getPackageManager().getPackageInfo(PACKAGE, PackageManager.GET_SIGNATURES);
            if ((info.versionCode & 1) != 0 || info.versionName == null || !info.versionName.matches("[0-9]+\\.[0-9]+\\.[0-9]+")
                || info.signatures == null || info.signatures.length != 1) return;
            PublicKey signer = CertificateFactory.getInstance("X.509").generateCertificate(
                new ByteArrayInputStream(info.signatures[0].toByteArray())).getPublicKey();
            if (!"RSA".equals(signer.getAlgorithm())) return;
            WebResourceUpdates manager = new WebResourceUpdates(activity, view, info.versionCode, signer);
            INSTANCES.put(view, manager);
            IO.execute(manager::prune);
        } catch (Exception unavailable) {
            android.util.Log.w("RPWebUpdate", "Web updates unavailable; using bundled resources", unavailable);
        }
    }

    public static void close(WebView view) {
        WebResourceUpdates updates = INSTANCES.remove(view);
        if (updates != null) {
            updates.closed = true;
            updates.closeChannel();
            updates.ui.removeCallbacksAndMessages(null);
        }
    }

    private static boolean trustedEntry(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return "https".equals(uri.getScheme()) && "sta1n156.github.io".equals(uri.getEncodedAuthority())
            && ("/RP-Hub/".equals(uri.getEncodedPath()) || "/RP-Hub/index.html".equals(uri.getEncodedPath()));
    }

    public static void pageStarted(WebView view, String url) {
        WebResourceUpdates updates = INSTANCES.get(view);
        if (updates == null) return;
        updates.closeChannel();
        updates.watching = false;
        ++updates.watchGeneration;
        if (trustedEntry(url) && updates.loaded != null) updates.watchBoot(url);
    }

    public static void pageFinished(WebView view, String url) {
        WebResourceUpdates updates = INSTANCES.get(view);
        if (updates == null || !trustedEntry(url) || !url.equals(view.getUrl())) return;
        updates.closeChannel();
        updates.channel = Channel.attach(updates);
    }

    private void closeChannel() {
        if (channel != null) {
            channel.port.close();
            channel = null;
        }
    }

    // A port delivered only to the trusted main frame; no JavaScript interface is exposed to card frames.
    private static final class Channel extends WebMessagePort.WebMessageCallback {
        final WebResourceUpdates updates;
        final WebMessagePort port;

        private Channel(WebResourceUpdates updates, WebMessagePort port) {
            this.updates = updates;
            this.port = port;
            port.setWebMessageCallback(this);
        }

        static Channel attach(WebResourceUpdates updates) {
            WebMessagePort[] pair = updates.view.createWebMessageChannel();
            Channel channel = new Channel(updates, pair[0]);
            updates.view.postWebMessage(new WebMessage("rplocal-web-update-ready", new WebMessagePort[]{pair[1]}),
                Uri.parse("https://sta1n156.github.io"));
            return channel;
        }

        @Override public void onMessage(WebMessagePort port, WebMessage message) {
            if (updates.closed || updates.channel != this || !trustedEntry(updates.view.getUrl())) return;
            String command = message.getData();
            if (command == null) return;
            switch (command) {
                case "check": updates.check(); break;
                case "download": updates.requestDownload(); break;
                case "apply": updates.apply(false); break;
                case "builtin": updates.apply(true); break;
                case "state": break;
                default: return;
            }
            if (updates.channel == this) port.postMessage(new WebMessage(updates.status()));
        }
    }

    public static void rendererGone(WebView view) {
        WebResourceUpdates updates = INSTANCES.get(view);
        if (updates != null && updates.watching) updates.fallback(false);
    }

    public static WebResourceResponse intercept(WebView view, String url) {
        WebResourceUpdates updates = INSTANCES.get(view);
        Patch current = updates == null ? null : updates.loaded;
        if (current == null || url == null || !url.startsWith(ENTRY)) return null;
        String absolute = Uri.parse(url).getEncodedPath();
        if (absolute == null || !absolute.startsWith("/RP-Hub/")) return null;
        String path = absolute.substring("/RP-Hub/".length());
        if (path.isEmpty()) path = "index.html";
        if (!current.files.contains(path)) return null;
        ZipFile zip = null;
        try {
            zip = new ZipFile(current.zip);
            final ZipFile owned = zip;
            InputStream data = new FilterInputStream(zip.getInputStream(zip.getEntry(path))) {
                @Override public void close() throws IOException {
                    try { super.close(); } finally { owned.close(); }
                }
            };
            String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String mime = "js".equals(ext) ? "application/javascript" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (mime == null) mime = "application/octet-stream";
            String encoding = mime.startsWith("text/") || "js".equals(ext) || "json".equals(ext) || "svg".equals(ext) ? "UTF-8" : null;
            return new WebResourceResponse(mime, encoding, 200, "OK", NO_CACHE, data);
        } catch (IOException | RuntimeException unreadable) {
            if (zip != null) try { zip.close(); } catch (IOException ignored) { }
            updates.ui.post(() -> { if (!updates.closed && updates.loaded == current) updates.fallback(true); });
            // Don't combine a broken overlay with individual older assets.
            return new WebResourceResponse("text/plain", "UTF-8", 503, "Unavailable", NO_CACHE,
                new ByteArrayInputStream(new byte[0]));
        }
    }

    private int rev(String key) { return prefs.getInt(key, 0); }
    private synchronized String apkSha() throws Exception {
        if (cachedApkSha == null) cachedApkSha = WebUpdateBundle.digest(baseApk);
        return cachedApkSha;
    }
    private File file(int revision, String type) { return new File(folder, shell + "-" + revision + "." + type); }

    private Patch open(int revision, boolean fullCheck) {
        if (revision <= 0 || revision > WebUpdateBundle.MAX_REVISION) return null;
        try (InputStream in = new FileInputStream(file(revision, "meta"))) {
            WebUpdateBundle bundle = WebUpdateBundle.parse(WebUpdateBundle.readSmall(in, WebUpdateBundle.MAX_ENVELOPE), signer, PACKAGE, shell, apkSha());
            File zip = file(revision, "zip");
            if (bundle.revision != revision || zip.length() != bundle.size) return null;
            if (fullCheck) bundle.verifyFile(zip);
            return new Patch(bundle, zip, WebUpdateBundle.inspect(zip, false));
        } catch (Exception invalid) { return null; }
    }

    private void restore() {
        if (rev("high") > 0) {
            try {
                if (!apkSha().equals(prefs.getString("baseApk", ""))) {
                    // A same-code rebuild has a different, independent update sequence.
                    prefs.edit().remove("baseApk").remove("high").remove("active").remove("previous")
                        .remove("boot").remove("trial").remove("staged").commit();
                    return;
                }
            } catch (Exception unavailable) { return; }
        }
        int active = rev("active"), previous = rev("previous"), boot = rev("boot");
        SharedPreferences.Editor change = prefs.edit();
        boolean recovered = false;
        if (rev("trial") > 0) {
            change.putInt("trial", 0).putInt("staged", 0);
            recovered = true;
        } else if (active > 0 && boot == active) {
            active = previous;
            previous = 0;
            recovered = true;
        }
        loaded = open(active, true);
        if (active > 0 && loaded == null) {
            loaded = open(previous, true);
            previous = 0;
            recovered = true;
        }
        if (recovered) {
            change.putInt("active", loaded == null ? 0 : loaded.bundle.revision).putInt("previous", previous)
                  .putInt("boot", 0).commit();
            notice = "网页更新未完成启动，已恢复可用界面。";
        }
        int staged = rev("staged");
        if (staged > 0) {
            Patch patch = open(staged, false);
            if (patch != null) { offer = patch.bundle; phase = "ready"; }
            else prefs.edit().putInt("staged", 0).commit();
        }
    }

    private String status() {
        try {
            Patch patch = loaded;
            WebUpdateBundle next = offer;
            return new JSONObject().put("phase", phase).put("progress", progress).put("error", error)
                .put("notice", notice).put("revision", patch == null ? 0 : patch.bundle.revision)
                .put("next", next == null ? 0 : next.revision).put("size", next == null ? 0 : next.size)
                .put("notes", next == null ? "" : next.notes).toString();
        } catch (Exception invalid) { return "{}"; }
    }

    private boolean working() { return "checking".equals(phase) || "downloading".equals(phase) || "applying".equals(phase); }

    private void check() {
        if (working()) return;
        phase = "checking";
        error = "";
        IO.execute(this::fetchOffer);
    }

    private void fetchOffer() {
        HttpURLConnection connection = null;
        try {
            connection = connect("latest.json");
            WebUpdateBundle next = null;
            int status = connection.getResponseCode();
            if (status != 404) {
                if (status != 200) throw new IOException("网页更新服务暂时不可用。");
                long deadline = SystemClock.elapsedRealtime() + 15_000;
                try (InputStream raw = connection.getInputStream(); InputStream in = withDeadline(raw, deadline)) {
                    next = WebUpdateBundle.parse(WebUpdateBundle.readSmall(in, WebUpdateBundle.MAX_ENVELOPE), signer, PACKAGE, shell, apkSha());
                }
            }
            synchronized (DISK) {
                if (closed) return;
                if (next != null && next.revision > rev("high")) { offer = next; phase = "available"; }
                else useStagedOr("current");
            }
        } catch (Exception failed) { fail(failed); }
        finally { if (connection != null) connection.disconnect(); }
    }

    private void requestDownload() {
        WebUpdateBundle candidate = offer;
        if (working() || candidate == null || candidate.revision <= rev("high")) return;
        error = "";
        progress = 0;
        phase = "downloading";
        IO.execute(() -> download(candidate));
    }

    private void download(WebUpdateBundle candidate) {
        File partial = file(candidate.revision, "part");
        HttpURLConnection connection = null;
        try {
            if (!folder.isDirectory() && !folder.mkdir()) throw new IOException("无法创建网页更新目录。");
            if (folder.getUsableSpace() < candidate.size + STORAGE_RESERVE) throw new IOException("剩余空间不足，无法下载网页更新。");
            connection = connect(candidate.remoteName());
            if (connection.getResponseCode() != 200) throw new IOException("暂时无法下载网页更新。");
            long deadline = SystemClock.elapsedRealtime() + TRANSFER_TIMEOUT;
            try (InputStream raw = connection.getInputStream(); InputStream in = withDeadline(raw, deadline);
                 FileOutputStream out = new FileOutputStream(partial)) {
                byte[] buffer = new byte[32 * 1024];
                long written = 0;
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (closed) return;
                    written += count;
                    if (written > candidate.size) throw new IOException("网页更新文件大小不符。");
                    out.write(buffer, 0, count);
                    progress = (int) (written * 100 / candidate.size);
                }
                out.getFD().sync();
            }
            candidate.verifyFile(partial);
            WebUpdateBundle.inspect(partial, true);
            synchronized (DISK) {
                if (closed || candidate.revision <= rev("high")) return;
                File archive = file(candidate.revision, "zip"), metadata = file(candidate.revision, "meta");
                if (!partial.renameTo(archive)) throw new IOException("无法保存网页更新文件。");
                try (FileOutputStream out = new FileOutputStream(metadata)) {
                    out.write(candidate.envelope);
                    out.getFD().sync();
                }
                if (!prefs.edit().putString("baseApk", apkSha())
                    .putInt("staged", candidate.revision).putInt("high", candidate.revision).commit())
                    throw new IOException("无法记录网页更新，请检查剩余空间。");
                phase = "ready";
            }
        } catch (Exception failed) { fail(failed); }
        finally {
            if (connection != null) connection.disconnect();
            partial.delete(); // Only this download's temporary file, under our private directory.
            prune();
        }
    }

    private HttpURLConnection connect(String resource) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(FEED + shell + "/" + resource).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(8_000);
        connection.setReadTimeout(8_000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        return connection;
    }

    private InputStream withDeadline(InputStream in, long deadline) {
        return new FilterInputStream(in) {
            @Override public int read(byte[] b, int off, int len) throws IOException {
                if (closed || SystemClock.elapsedRealtime() >= deadline) throw new IOException("网页更新连接超时。");
                return super.read(b, off, len);
            }
        };
    }

    private void fail(Exception failed) {
        if (closed) return;
        synchronized (DISK) {
            error = failed instanceof IOException && failed.getMessage() != null && failed.getMessage().matches("[\\p{IsHan}，。]+")
                ? failed.getMessage() : "网页更新失败，请检查网络后重试。";
            useStagedOr("error");
        }
    }

    private void useStagedOr(String next) {
        Patch staged = open(rev("staged"), false);
        offer = staged == null ? null : staged.bundle;
        phase = staged != null ? "ready" : next;
    }

    private void apply(boolean builtin) {
        if (working() || watching) return;
        synchronized (DISK) {
            error = "";
            if (builtin) {
                if (loaded == null) return;
                if (!prefs.edit().putInt("active", 0).putInt("previous", 0).putInt("trial", 0).putInt("boot", 0).commit()) {
                    error = "无法切换网页版本，请检查剩余空间。";
                    return;
                }
                loaded = null;
                notice = "已恢复内置网页。";
                useStagedOr("current");
                IO.execute(this::prune);
            } else {
                Patch candidate = open(rev("staged"), true);
                if (candidate == null) {
                    phase = "error";
                    error = "待生效的网页更新已失效，请重新检查。";
                    return;
                }
                if (!prefs.edit().putInt("trial", candidate.bundle.revision).commit()) {
                    error = "无法切换网页版本，请检查剩余空间。";
                    return;
                }
                loaded = candidate;
                phase = "applying";
            }
        }
        reload();
    }

    private void reload() {
        closeChannel();
        view.stopLoading();
        // Clears HTTP resource cache only, not the WebView data directory or the existing site origin.
        view.clearCache(true);
        view.loadUrl(ENTRY + "?rp-web=" + UUID.randomUUID());
    }

    private void watchBoot(String url) {
        watchedUrl = url;
        watching = true;
        int generation = watchGeneration;
        if (rev("trial") == 0) prefs.edit().putInt("boot", loaded.bundle.revision).commit();
        probe(generation, SystemClock.elapsedRealtime() + BOOT_TIMEOUT);
    }

    private void probe(int generation, long deadline) {
        ui.postDelayed(() -> {
            if (closed || generation != watchGeneration || !watching) return;
            if (SystemClock.elapsedRealtime() >= deadline) { fallback(true); return; }
            if (watchedUrl.equals(view.getUrl())) {
                String js = "location.href===" + JSONObject.quote(watchedUrl)
                    + "&&window.__rpDataReady===true&&!window.__rpDataError&&!!document.querySelector('#app[data-v-app]')";
                view.evaluateJavascript(js, ready -> {
                    if (!closed && watching && generation == watchGeneration && "true".equals(ready)) bootOk();
                });
            }
            probe(generation, deadline);
        }, 1100);
    }

    private void bootOk() {
        synchronized (DISK) {
            watching = false;
            SharedPreferences.Editor write = prefs.edit().putInt("boot", 0);
            int trial = rev("trial");
            if (trial != 0) {
                write.putInt("active", trial).putInt("previous", rev("active")).putInt("staged", 0).putInt("trial", 0);
                offer = null;
                phase = "current";
                notice = "网页更新已生效。";
            }
            write.commit();
        }
        IO.execute(this::prune);
    }

    private void fallback(boolean reload) {
        synchronized (DISK) {
            watching = false;
            int trial = rev("trial");
            int revision = trial != 0 ? rev("active") : rev("previous");
            Patch safe = open(revision, true);
            loaded = safe;
            prefs.edit().putInt("active", safe == null ? 0 : safe.bundle.revision)
                .putInt("previous", trial != 0 && safe != null ? rev("previous") : 0)
                .putInt("staged", 0).putInt("trial", 0).putInt("boot", 0).commit();
            offer = null;
            phase = "current";
            notice = "网页更新未能正常启动，已恢复可用界面。";
        }
        if (reload && trustedEntry(view.getUrl())) reload();
        IO.execute(this::prune);
    }

    private void prune() {
        synchronized (DISK) {
            if (closed) return;
            File[] files = folder.listFiles();
            if (files == null) return;
            for (File entry : files) {
                Matcher match = OWNED.matcher(entry.getName());
                if (!entry.isFile() || !match.matches()) continue;
                long version = Long.parseLong(match.group(1));
                int revision = Integer.parseInt(match.group(2));
                if (version < shell || (version == shell && ("part".equals(match.group(3))
                    || (revision != rev("active") && revision != rev("previous") && revision != rev("staged") && revision != rev("trial")))))
                    entry.delete(); // Only retired, app-generated update files with the exact known naming scheme.
            }
        }
    }
}
