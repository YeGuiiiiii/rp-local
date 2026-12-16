package com.rphub.local.storage_lab;

import android.app.Activity;
import android.database.sqlite.SQLiteFullException;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.URLConnection;
import java.util.concurrent.*;

/** Isolated, offline lab. Only top-level packaged pages receive a port, never card iframes. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://storage-lab.invalid";
    private static final String HOME = ORIGIN + "/RP-Hub/lab.html";
    private static final String APP = ORIGIN + "/RP-Hub/index.html";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private WebView web;
    private WebMessagePort channel, fileChannel;
    private LabFiles files;
    private AndroidSql sql;
    private Store store;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        files = new LabFiles(this);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && !trusted(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return asset(request.getUrl());
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) { disconnect(); }
            @Override public void onPageFinished(WebView view, String url) {
                if (trusted(url) && url.equals(view.getUrl()) && channel == null) connect();
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    private static boolean trusted(String url) { return HOME.equals(url) || APP.equals(url); }

    private WebResourceResponse asset(Uri uri) {
        String path = uri.getPath();
        if ("https".equals(uri.getScheme()) && "storage-lab.invalid".equals(uri.getAuthority()) && path != null
                && path.startsWith("/RP-Hub/") && !path.contains("..") && !path.contains("\\")) {
            String file = path.substring("/RP-Hub/".length());
            try {
                if (file.startsWith("lab-file/")) return files.open(file.substring("lab-file/".length()));
                String mime = URLConnection.guessContentTypeFromName(file);
                if (file.endsWith(".js")) mime = "application/javascript";
                if (file.endsWith(".css")) mime = "text/css";
                if (file.endsWith(".woff2")) mime = "font/woff2";
                if (file.endsWith(".svg")) mime = "image/svg+xml";
                InputStream content = getAssets().open(file);
                if (file.equals("assets/js/data-services.js")) {
                    content = new SequenceInputStream(getAssets().open("lab-store.js"),
                            new SequenceInputStream(getAssets().open("lab-bridge.js"), content));
                }
                return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, "UTF-8", content);
            } catch (IOException ignored) { /* offline: missing resources never fall through to a network request */ }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Missing", null, new ByteArrayInputStream(new byte[0]));
    }

    private void connect() {
        WebMessagePort[] ports = web.createWebMessageChannel();
        channel = ports[0];
        channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                if (port != channel) return;
                IO.execute(() -> {
                    String reply = answer(message.getData());
                    runOnUiThread(() -> { if (port == channel) port.postMessage(new WebMessage(reply)); });
                });
            }
        });
        web.postWebMessage(new WebMessage("rp-lab-v1", new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
        // A backup can ask for more rows between writes. Its port must not consume
        // the database's outstanding response or hold a SQLite transaction open.
        WebMessagePort[] downloads = web.createWebMessageChannel();
        fileChannel = downloads[0];
        fileChannel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                if (port != fileChannel) return;
                IO.execute(() -> {
                    String reply = files.reply(message.getData());
                    runOnUiThread(() -> { if (port == fileChannel) port.postMessage(new WebMessage(reply)); });
                });
            }
        });
        web.postWebMessage(new WebMessage("rp-lab-files", new WebMessagePort[]{downloads[1]}), Uri.parse(ORIGIN));
    }

    private String answer(String text) {
        try {
            if (text == null || text.length() > (text.startsWith("~") ? 8192 + 262144 : 70000))
                throw new IOException("Invalid frame");
            if (store == null) {
                File base = getNoBackupFilesDir();
                sql = new AndroidSql(new File(base, "lab.db"));
                store = new Store(sql, new File(base, "media"));
            }
            // Parse only the small control header, never a whole card or image as Android JSON.
            JSONObject request;
            if (text.startsWith("~")) {
                int sep = text.indexOf('\n');
                if (sep < 2 || sep >= 8192) throw new IOException("Invalid write header");
                request = new JSONObject(text.substring(1, sep)).put("op", "writeWindow").put("data", text.substring(sep + 1));
            } else request = text.startsWith(":")
                    ? new JSONObject().put("op", "append").put("data", text.substring(1)) : new JSONObject(text);
            Object result = store.handle(request);
            if (result instanceof String && ((String) result).startsWith("!")) return (String) result;
            if ("read".equals(request.optString("op"))) return ":" + result;
            if ("get".equals(request.optString("op")) && result != null)
                return "+" + result + "\n" + store.handle(new JSONObject().put("op", "read"));
            return new JSONObject().put("value", result == null ? JSONObject.NULL : result).toString();
        } catch (Exception e) {
            // Closing the failed connection also releases a transaction if COMMIT itself failed.
            releaseStore();
            if (e instanceof Store.StaleRead) return "{\"error\":\"StorageConflictError\"}";
            if (e instanceof SQLiteFullException || String.valueOf(e.getMessage()).contains("ENOSPC"))
                return "{\"error\":\"QuotaExceededError\"}";
            return "{\"error\":\"StorageDataError\"}";
        }
    }

    private void releaseStore() {
        try { if (store != null) store.abort(); } catch (Exception ignored) { }
        if (sql != null) sql.close();
        sql = null;
        store = null;
    }

    private void disconnect() {
        if (channel != null) { channel.close(); channel = null; }
        if (fileChannel != null) { fileChannel.close(); fileChannel = null; }
        IO.execute(files::abort);
        IO.execute(this::releaseStore);
    }
    @Override public void onBackPressed() {
        if (APP.equals(web.getUrl())) web.evaluateJavascript("window.rpLabBack?.()", null);
        else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        disconnect();
        web.destroy();
        super.onDestroy();
    }
}
