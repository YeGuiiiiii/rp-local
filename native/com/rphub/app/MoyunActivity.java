package com.rphub.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.DisplayCutout;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.json.JSONObject;

/** The writer gets its own WebView and origin, with no RP-local main page bridges. */
public final class MoyunActivity extends Activity {
    private static final String APP = "sta1n156.github.io";
    private static final String WRITER = "moyun.rp-local.invalid";
    private static final String HOST_PATH = "/RP-Hub/moyun-host/";
    private static final String ENTRY = "https://" + APP + HOST_PATH + "index.html";
    private static final String HOST_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; "
        + "frame-src https://" + WRITER + "; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private static final String WRITER_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; "
        + "style-src 'self' 'unsafe-inline'; connect-src https: wss: blob: data:; img-src https: data: blob:; "
        + "font-src 'self' data:; worker-src 'self' blob:; frame-src 'self' data: blob:; object-src 'none'; "
        + "base-uri 'none'; form-action 'none'; frame-ancestors https://" + APP;
    private static final int READ_FILE = 712, SAVE_FILE = 713;
    private static final long MAX_EXPORT = 512L * 1024 * 1024;
    private WebView view;
    private ValueCallback<Uri[]> chooser;
    private FilePort files;
    private volatile String token;
    private boolean ready;
    private int cutoutTop;

    static void open(Activity from) {
        from.startActivity(new Intent(from, MoyunActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        configureWriterWindow();
        view = new WebView(this);
        view.setBackgroundColor(Color.WHITE);
        FrameLayout content = new FrameLayout(this);
        content.addView(view, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if (Build.VERSION.SDK_INT >= 28) content.setOnApplyWindowInsetsListener(this::applyWriterInsets);
        setContentView(content);
        applyImmersiveMode();
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        // The bundled writer is a separate origin, and needs its own storage for credentials and attachments.
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, true);
        files = new FilePort();
        view.addJavascriptInterface(files, "RPLocalMoyunFilePort");
        view.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest request) {
                return serve(request.getUrl(), request.getMethod());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView webView, String url) {
                return serve(Uri.parse(url), "GET");
            }
            @Override public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest request) {
                final Uri url = request.getUrl();
                return request.isForMainFrame() ? !isEntry(url) : !isWriterPage(url);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView webView, String url) {
                return !isEntry(Uri.parse(url)) && !isWriterPage(Uri.parse(url));
            }
            @Override public void onPageStarted(WebView webView, String url, android.graphics.Bitmap icon) {
                token = null;
                ready = false;
            }
            @Override public void onPageFinished(WebView webView, String url) {
                String current = webView.getUrl();
                if (url == null || current == null || !isEntry(Uri.parse(url)) || !isEntry(Uri.parse(current))) return;
                token = UUID.randomUUID().toString();
                // Only the bundled top-level host receives the capability. The writer frame can never call it.
                webView.evaluateJavascript("(function(){if(window!==window.top||location.href.split('#')[0]!=="
                    + JSONObject.quote(ENTRY) + ")return false;var b=window.RPLocalMoyunFilePort,k=" + JSONObject.quote(token)
                    + ";Object.defineProperty(window,'RPLocalMoyunDevice',{value:Object.freeze({"
                    + "exit:function(old){return b.exit(k,old);},openLink:function(u){return b.openLink(k,u);},"
                    + "chooseFile:function(i,n,m,s){return b.chooseFile(k,i,n,m,s);},"
                    + "writeFile:function(i,p){return b.writeFile(k,i,p);},completeFile:function(i,ok){return b.completeFile(k,i,ok);}})});return true;})();",
                    result -> {
                        ready = "true".equals(result);
                        if (ready) sendCutoutTop();
                    });
            }
            @Override public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                token = null;
                finish();
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = result;
                try { startActivityForResult(params.createIntent(), READ_FILE); }
                catch (ActivityNotFoundException | SecurityException error) {
                    chooser = null;
                    result.onReceiveValue(null);
                    Toast.makeText(MoyunActivity.this, "无法打开系统文件选择器", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });
        view.loadUrl(ENTRY);
    }

    private static boolean origin(Uri uri, String authority) {
        return uri != null && "https".equals(uri.getScheme()) && authority.equals(uri.getEncodedAuthority());
    }
    private static boolean isEntry(Uri uri) { return origin(uri, APP) && (HOST_PATH + "index.html").equals(uri.getEncodedPath()) && uri.getEncodedQuery() == null; }
    private static boolean isWriterPage(Uri uri) {
        return origin(uri, WRITER) && ("/index.html".equals(uri.getEncodedPath()) || "/".equals(uri.getEncodedPath()));
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse serve(Uri uri, String method) {
        if (uri == null || !"https".equals(uri.getScheme())) return missing();
        final String path = uri.getEncodedPath();
        final String local, csp;
        if (origin(uri, APP)) {
            if (path == null || !path.startsWith(HOST_PATH)) return missing();
            String name = path.substring(HOST_PATH.length());
            if (!name.matches("(?:index\\.html|host\\.(?:css|js)|store\\.js)")) return missing();
            local = "moyun-host/" + name;
            csp = HOST_CSP;
        } else if (origin(uri, WRITER)) {
            if (isWriterPage(uri)) local = "moyun/index.html";
            else if (path != null && path.matches("/assets/(?:css|js|vendor|favicon)/[a-zA-Z0-9_-]+(?:[.][a-zA-Z0-9_-]+)*[.](?:js|css|svg)")) local = "moyun" + path;
            else return missing();
            csp = WRITER_CSP;
        } else return null; // The model endpoint is called by the browser under its own CORS policy.
        if (!"GET".equals(method)) return missing();
        final String mime = local.endsWith(".html") ? "text/html" : local.endsWith(".css") ? "text/css"
            : local.endsWith(".svg") ? "image/svg+xml" : "application/javascript";
        final Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Referrer-Policy", "no-referrer");
        headers.put("X-Content-Type-Options", "nosniff");
        if ("text/html".equals(mime)) headers.put("Content-Security-Policy", csp);
        try { return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, getAssets().open("local-site/" + local)); }
        catch (IOException error) { return missing(); }
    }

    private void configureWriterWindow() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false);
    }

    private WindowInsets applyWriterInsets(View content, WindowInsets insets) {
        DisplayCutout cutout = insets.getDisplayCutout();
        int top = cutout == null ? 0 : cutout.getSafeInsetTop();
        int left = cutout == null ? 0 : cutout.getSafeInsetLeft();
        int right = cutout == null ? 0 : cutout.getSafeInsetRight();
        int bottom = cutout == null ? 0 : cutout.getSafeInsetBottom();
        // Let the header paint behind the cutout. Keep landscape edges safe and shrink the WebView for the IME.
        if (Build.VERSION.SDK_INT >= 30) bottom = Math.max(bottom, insets.getInsets(WindowInsets.Type.ime()).bottom);
        if (left != content.getPaddingLeft() || right != content.getPaddingRight() || bottom != content.getPaddingBottom()) {
            content.setPadding(left, 0, right, bottom);
        }
        if (top != cutoutTop) {
            cutoutTop = top;
            if (ready) sendCutoutTop();
        }
        return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeDisplayCutout();
    }

    private void sendCutoutTop() {
        if (view == null || !ENTRY.equals(view.getUrl())) return;
        view.evaluateJavascript("if(window.RPLocalMoyunHost)window.RPLocalMoyunHost.setCutoutTop(" + cutoutTop + ")", null);
    }

    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                return;
            }
        }
        int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
        if (Build.VERSION.SDK_INT >= 28) flags |= View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersiveMode();
    }

    @Override public void onBackPressed() {
        if (!ready || view == null) { finish(); return; }
        view.evaluateJavascript("if(window.RPLocalMoyunHost)window.RPLocalMoyunHost.back()", null);
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        if (request == READ_FILE && chooser != null) {
            ValueCallback<Uri[]> callback = chooser;
            chooser = null;
            Uri[] selected = WebChromeClient.FileChooserParams.parseResult(result, intent);
            if (selected != null) for (Uri uri : selected) {
                String authority = uri == null ? null : uri.getAuthority();
                if (uri == null || !"content".equals(uri.getScheme()) || authority == null
                    || authority.equals(getPackageName()) || authority.startsWith(getPackageName() + ".")) {
                    selected = null;
                    Toast.makeText(this, "系统返回的文件不能读取，请重新选择", Toast.LENGTH_SHORT).show();
                    break;
                }
            }
            callback.onReceiveValue(selected);
        } else if (request == SAVE_FILE && files != null) {
            files.onTarget(result == RESULT_OK && intent != null ? intent.getData() : null);
        }
    }

    @Override protected void onDestroy() {
        token = null;
        if (chooser != null) { chooser.onReceiveValue(null); chooser = null; }
        if (files != null) files.close();
        if (view != null) { view.removeJavascriptInterface("RPLocalMoyunFilePort"); view.destroy(); view = null; }
        super.onDestroy();
    }

    public final class FilePort {
        private String id;
        private OutputStream output;
        private long bytes, expectedBytes;
        private boolean error;
        private boolean accepts(String key) { String active = token; return active != null && active.equals(key); }

        @JavascriptInterface public boolean exit(String key, boolean legacy) {
            if (!accepts(key)) return false;
            runOnUiThread(() -> {
                if (!accepts(key) || isFinishing()) return;
                if (legacy) ReplyNotifications.openLegacyNovel();
                finish();
            });
            return true;
        }
        @JavascriptInterface public boolean openLink(String key, String href) {
            if (!accepts(key) || href == null || href.length() > 4096) return false;
            Uri uri = Uri.parse(href);
            String scheme = uri.getScheme(), host = uri.getHost();
            if ((!"https".equals(scheme) && !"http".equals(scheme)) || host == null || host.isEmpty()
                || WRITER.equalsIgnoreCase(host) || uri.getUserInfo() != null) return false;
            runOnUiThread(() -> {
                if (!accepts(key) || isFinishing()) return;
                Intent open = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
                try { startActivity(open); }
                catch (ActivityNotFoundException | SecurityException failure) {
                    Toast.makeText(MoyunActivity.this, "找不到可以打开这个链接的浏览器", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface public synchronized boolean chooseFile(String key, String request, String filename, String mime, long size) {
            if (!accepts(key) || id != null || request == null || !request.matches("[0-9]{1,16}")
                || size < 0 || size > MAX_EXPORT) return false;
            id = request;
            expectedBytes = size;
            String type = mime == null ? "" : mime.split(";", 2)[0].trim();
            String format = type.matches("[a-zA-Z0-9_.+-]+/[a-zA-Z0-9_.+-]+") ? type : "application/octet-stream";
            String name = DownloadNames.finish(filename, format);
            runOnUiThread(() -> {
                if (!accepts(key) || isFinishing()) { close(); return; }
                Intent target = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(format).putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(target, SAVE_FILE); }
                catch (ActivityNotFoundException | SecurityException failure) { close(); signal(request, "error"); }
            });
            return true;
        }
        void onTarget(Uri uri) {
            final String request;
            synchronized (this) { request = id; }
            if (request == null) return;
            if (uri == null || !"content".equals(uri.getScheme())) { close(); signal(request, "cancel"); return; }
            new Thread(() -> {
                OutputStream stream = null;
                try {
                    stream = getContentResolver().openOutputStream(uri, "w");
                    if (stream == null) throw new IOException("No output stream");
                    synchronized (this) {
                        if (!request.equals(id) || token == null) { stream.close(); return; }
                        output = new BufferedOutputStream(stream);
                    }
                    signal(request, "open");
                } catch (Exception failure) { close(); signal(request, "error"); }
            }, "moyun-export").start();
        }
        private void signal(String request, String status) {
            runOnUiThread(() -> {
                if (view != null && token != null) view.evaluateJavascript("window.RPLocalMoyunHost?.exportOpened("
                    + JSONObject.quote(request) + "," + JSONObject.quote(status) + ")", null);
            });
        }
        @JavascriptInterface public synchronized boolean writeFile(String key, String request, String chunk) {
            if (!accepts(key) || id == null || !id.equals(request) || output == null || error || chunk == null || chunk.length() > 65536) return false;
            try {
                byte[] data = Base64.decode(chunk, Base64.NO_WRAP);
                if (bytes + data.length > expectedBytes) throw new IOException("Export exceeded limit");
                output.write(data);
                bytes += data.length;
                return true;
            } catch (Exception failure) { error = true; return false; }
        }
        @JavascriptInterface public synchronized boolean completeFile(String key, String request, boolean success) {
            if (!accepts(key) || id == null || !id.equals(request)) return false;
            boolean ok = success && output != null && !error && bytes == expectedBytes;
            return close() && ok;
        }
        synchronized boolean close() {
            boolean ok = true;
            if (output != null) try { output.close(); } catch (IOException failure) { ok = false; }
            output = null; id = null; bytes = expectedBytes = 0; error = false;
            return ok;
        }
    }
}
