package com.rphub.app;

import java.net.URLDecoder;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * [2.9.198] Resolves a download filename without trusting URLUtil.guessFileName.
 *
 * <p>Why: the plaza now hands cards to the system as a plain http(s) link
 * ({@code <a download="卡名.png" href="https://…/file">}). Android WebView never forwards the
 * {@code download} attribute to {@link android.webkit.DownloadListener}, so the only hints left are
 * Content-Disposition (often RFC 5987 {@code filename*=UTF-8''…} because the name is Chinese) and
 * the URL tail. {@code URLUtil.guessFileName} only understands {@code attachment; filename="…"},
 * so it falls back to the URL tail — which is a generic {@code file} → {@code file.png}, and batch
 * downloads all collide into {@code file (2).png}.
 *
 * <p>Order: caller-provided hint (the anchor's download attribute, see
 * {@code setDownloadName} bridge) → Content-Disposition (filename* before filename) → URL tail.
 * This class is intentionally free of android.* so it can be unit-tested on a desktop JVM.
 */
public final class DownloadNames {
    private static final Pattern STAR = Pattern.compile("filename\\*\\s*=\\s*([^;]+)", Pattern.CASE_INSENSITIVE);
    private static final Pattern QUOTED = Pattern.compile("filename\\s*=\\s*\"([^\"]*)\"", Pattern.CASE_INSENSITIVE);
    private static final Pattern BARE = Pattern.compile("filename\\s*=\\s*([^;\"]+)", Pattern.CASE_INSENSITIVE);
    private static final int MAX_NAME = 90;
    private static final int MAX_EXT = 12;

    private DownloadNames() {}

    /** Full resolution for a download that did not carry a hint. */
    public static String pick(String disposition, String url, String mime) {
        String name = fromDisposition(disposition);
        if (name == null) name = fromUrl(url);
        return finish(name, mime);
    }

    /** Sanitizes a hint (or any raw name) and guarantees an extension. */
    public static String finish(String raw, String mime) {
        String name = sanitize(raw);
        if (name.isEmpty()) name = "rphub-download";
        if (!hasExtension(name)) name = name + extensionFor(mime);
        return name;
    }

    static String fromDisposition(String disposition) {
        if (disposition == null) return null;
        Matcher star = STAR.matcher(disposition);
        if (star.find()) {
            String value = star.group(1).trim();
            int marker = value.indexOf("''");
            if (marker >= 0 && marker + 2 <= value.length()) value = value.substring(marker + 2);
            String decoded = decode(value);
            if (decoded != null && !decoded.trim().isEmpty()) return decoded.trim();
        }
        Matcher quoted = QUOTED.matcher(disposition);
        if (quoted.find()) {
            String value = quoted.group(1).trim();
            if (!value.isEmpty() && !isEncodedWord(value)) return value;
        }
        Matcher bare = BARE.matcher(disposition);
        if (bare.find()) {
            String value = bare.group(1).trim();
            if (!value.isEmpty() && !isEncodedWord(value)) return decode(value);
        }
        return null;
    }

    static String fromUrl(String url) {
        if (url == null) return null;
        String value = url;
        int hash = value.indexOf('#');
        if (hash >= 0) value = value.substring(0, hash);
        int query = value.indexOf('?');
        if (query >= 0) value = value.substring(0, query);
        int slash = value.lastIndexOf('/');
        if (slash >= 0) value = value.substring(slash + 1);
        String decoded = decode(value);
        if (decoded == null) return null;
        decoded = decoded.trim();
        return decoded.isEmpty() ? null : decoded;
    }

    static String sanitize(String raw) {
        if (raw == null) return "";
        String name = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (name.startsWith(".")) name = name.substring(1);
        if (name.length() > MAX_NAME) {
            String ext = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0 && name.length() - dot <= MAX_EXT) {
                ext = name.substring(dot);
                name = name.substring(0, dot);
            }
            int keep = MAX_NAME - ext.length();
            if (keep < 1) keep = 1;
            name = name.substring(0, keep) + ext;
        }
        return name.trim();
    }

    private static boolean hasExtension(String name) {
        int dot = name.lastIndexOf('.');
        return dot > 0 && name.length() - dot <= MAX_EXT;
    }

    private static String extensionFor(String mime) {
        String type = mime == null ? "" : mime.toLowerCase(Locale.US);
        if (type.indexOf("png") >= 0) return ".png";
        if (type.indexOf("jpeg") >= 0 || type.indexOf("jpg") >= 0) return ".jpg";
        if (type.indexOf("webp") >= 0) return ".webp";
        if (type.indexOf("gif") >= 0) return ".gif";
        if (type.indexOf("json") >= 0) return ".json";
        if (type.indexOf("zip") >= 0) return ".zip";
        if (type.indexOf("plain") >= 0) return ".txt";
        if (type.indexOf("pdf") >= 0) return ".pdf";
        return ".bin";
    }

    private static String decode(String value) {
        if (value == null) return null;
        try {
            return URLDecoder.decode(value.replace("+", "%2B"), "UTF-8");
        } catch (Exception error) {
            return value;
        }
    }

    private static boolean isEncodedWord(String value) {
        return value.startsWith("=?") && value.endsWith("?=");
    }
}
