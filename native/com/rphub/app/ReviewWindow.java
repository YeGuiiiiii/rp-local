package com.rphub.app;

import android.app.Activity;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

/** A top-level review desk WebView, independent of the main page's iframe routing. */
public final class ReviewWindow {
    private static FrameLayout layer;
    private static WebView webView;
    private static boolean pageLoaded;
    private static String pendingRelative;
    private static String pendingName;

    private ReviewWindow() {}

    public static void show(Activity activity) {
        show(activity, null, null);
    }

    public static void show(final Activity activity, String relative, String name) {
        if (activity == null || activity.isFinishing()) return;
        pendingRelative = relative;
        pendingName = name;
        activity.runOnUiThread(new Runnable() {
            @Override public void run() {
                ensureLayer(activity);
                layer.setVisibility(View.VISIBLE);
                layer.bringToFront();
                deliverPending();
            }
        });
    }

    public static void bringToFront() {
        if (layer == null) return;
        layer.post(new Runnable() {
            @Override public void run() {
                layer.setVisibility(View.VISIBLE);
                layer.bringToFront();
            }
        });
    }

    private static void ensureLayer(final Activity activity) {
        if (layer != null) return;
        layer = new FrameLayout(activity);
        layer.setBackgroundColor(Color.WHITE);
        webView = new WebView(activity);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setSupportMultipleWindows(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.addJavascriptInterface(new LocalFiles(activity), "RPLocalFiles");
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverPending();
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        FrameLayout.LayoutParams fill = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        layer.addView(webView, fill);

        Button close = new Button(activity);
        close.setText("退出审卡台");
        close.setTextSize(12);
        close.setAlpha(0.88f);
        FrameLayout.LayoutParams closeParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM | Gravity.END);
        closeParams.setMargins(0, 0, 16, 24);
        layer.addView(close, closeParams);
        close.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View view) {
                layer.setVisibility(View.GONE);
            }
        });

        ViewGroup root = activity.findViewById(android.R.id.content);
        root.addView(layer, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        pageLoaded = false;
        String html = readAsset(activity, "local-site/review.html");
        if (html == null) html = readAsset(activity, "local-site/review/index.html");
        if (html != null) {
            webView.loadDataWithBaseURL("https://sta1n156.github.io/RP-Hub/", html, "text/html", "UTF-8", null);
        }
    }

    private static void deliverPending() {
        if (!pageLoaded || webView == null || pendingRelative == null) return;
        final String relative = pendingRelative;
        final String name = pendingName == null ? "审核卡.png" : pendingName;
        pendingRelative = null;
        pendingName = null;
        String script = "window.rphubReceiveReviewDownload&&window.rphubReceiveReviewDownload("
            + JSONObject.quote(relative) + "," + JSONObject.quote(name) + ")";
        webView.evaluateJavascript(script, null);
    }

    private static String readAsset(Activity activity, String path) {
        try (InputStream input = activity.getAssets().open(path);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toString("UTF-8");
        } catch (Exception error) {
            return null;
        }
    }
}
