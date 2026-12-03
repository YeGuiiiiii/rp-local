package com.rphub.app;

import android.app.Activity;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import org.json.JSONObject;

/** Routes a card download from the plaza to the local review desk instead of public Downloads. */
public final class ReviewDownloads {
    private static final int MAX_BYTES = 32 * 1024 * 1024;
    private static volatile boolean capture = true;

    private ReviewDownloads() {}

    public static void setCapture(boolean value) {
        capture = value;
    }

    public static boolean isCapture() {
        return capture;
    }

    public static boolean handle(WebView webView, String url, String userAgent, String disposition, String mime) {
        if (webView == null || url == null) return false;
        String lower = url.toLowerCase(Locale.US);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) return false;
        boolean cardApi = lower.contains("/api/cards/");
        if (!capture && !cardApi) return false;
        String guessed = URLUtil.guessFileName(url, disposition, mime);
        String guessedLower = guessed == null ? "" : guessed.toLowerCase(Locale.US);
        if (guessedLower.endsWith(".apk") || guessedLower.endsWith(".zip")) return false;
        boolean isCard = cardApi
            || "image/png".equalsIgnoreCase(mime)
            || guessedLower.endsWith(".png");
        if (!isCard) return false;
        final String finalMime = mime == null ? "" : mime;
        final String finalDisposition = disposition == null ? "" : disposition;
        final String finalAgent = userAgent == null ? "" : userAgent;
        final String finalUrl = url;
        final String name = cardName(url, finalDisposition, finalMime);
        final WebView target = webView;
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    byte[] bytes = fetch(finalUrl, finalAgent);
                    String relative = "图片/审核/" + name;
                    LocalFiles files = new LocalFiles(target.getContext());
                    JSONObject saved = new JSONObject(files.writeImage(relative,
                        Base64.encodeToString(bytes, Base64.NO_WRAP)));
                    if (!saved.optBoolean("ok")) throw new IOException("写入审卡缓存失败");
                    showInReview(target, relative, name);
                } catch (Exception error) {
                    final String message = error.getMessage() == null ? "下载角色卡失败" : error.getMessage();
                    target.post(new Runnable() {
                        @Override public void run() {
                            target.evaluateJavascript("window.rphubReviewDownloadError&&window.rphubReviewDownloadError("
                                + JSONObject.quote(message) + ")", null);
                        }
                    });
                }
            }
        }, "rphub-review-download").start();
        return true;
    }

    public static boolean handleBase64(WebView webView, String encoded, String name, String mime) {
        if (webView == null || encoded == null || encoded.isEmpty()) return false;
        String lowerName = name == null ? "" : name.toLowerCase(Locale.US);
        try {
            byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
            if (bytes.length == 0 || bytes.length > MAX_BYTES) return false;
            boolean pngMagic = bytes.length >= 8 && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47;
            boolean cardPng = pngMagic && hasCardMetadata(bytes);
            if (!capture && !cardPng) return false;
            if (!lowerName.endsWith(".png") && !"image/png".equalsIgnoreCase(mime) && !pngMagic) return false;
            String cardName = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
            if (!cardName.toLowerCase(Locale.US).endsWith(".png")) {
                cardName = "审核卡-" + System.currentTimeMillis() + ".png";
            }
            String relative = "图片/审核/" + cardName;
            LocalFiles files = new LocalFiles(webView.getContext());
            JSONObject saved = new JSONObject(files.writeImage(relative,
                Base64.encodeToString(bytes, Base64.NO_WRAP)));
            if (!saved.optBoolean("ok")) return false;
            showInReview(webView, relative, cardName);
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    private static boolean hasCardMetadata(byte[] bytes) {
        byte[][] needles = { "chara".getBytes(), "ccv3".getBytes(), "ccv2".getBytes() };
        for (byte[] needle : needles) {
            outer:
            for (int i = 0; i + needle.length <= bytes.length; i++) {
                for (int j = 0; j < needle.length; j++) {
                    if (bytes[i + j] != needle[j]) continue outer;
                }
                return true;
            }
        }
        return false;
    }

    private static void showInReview(WebView view, String relative, String name) {
        if (view != null && view.getContext() instanceof Activity) {
            ReviewWindow.show((Activity) view.getContext(), relative, name);
            return;
        }
        if (view == null) return;
        final String script = "window.rphubReceiveReviewDownload&&window.rphubReceiveReviewDownload("
            + JSONObject.quote(relative) + "," + JSONObject.quote(name) + ")";
        view.post(new Runnable() {
            @Override public void run() { view.evaluateJavascript(script, null); }
        });
    }

    private static String cardName(String url, String disposition, String mime) {
        String guessed = URLUtil.guessFileName(url, disposition, mime);
        String name = guessed == null ? "" : guessed.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (!name.toLowerCase(Locale.US).endsWith(".png")) name = "审核卡-" + System.currentTimeMillis() + ".png";
        return name;
    }

    private static byte[] fetch(String url, String userAgent) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setInstanceFollowRedirects(true);
        connection.setConnectTimeout(20000);
        connection.setReadTimeout(120000);
        if (!userAgent.isEmpty()) connection.setRequestProperty("User-Agent", userAgent);
        String cookie = CookieManager.getInstance().getCookie(url);
        if (cookie != null) connection.setRequestProperty("Cookie", cookie);
        try {
            int code = connection.getResponseCode();
            if (code < 200 || code >= 400) throw new IOException("下载角色卡失败：HTTP " + code);
            InputStream input = connection.getInputStream();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
                if (output.size() > MAX_BYTES) throw new IOException("角色卡超过 32 MB，无法送入审卡台");
            }
            return output.toByteArray();
        } finally {
            connection.disconnect();
        }
    }
}
