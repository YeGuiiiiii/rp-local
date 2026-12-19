package com.rphub.app;

import android.util.Base64;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Validation shared by the download, staging and local boot paths. */
final class WebUpdateBundle {
    static final int MAX_ENVELOPE = 16 * 1024;
    static final long MAX_ZIP = 16 * 1024 * 1024;
    static final long MAX_EXPANDED = 40 * 1024 * 1024;
    static final int MAX_ENTRIES = 256;
    static final int MAX_REVISION = 99_999_999;
    private static final Pattern PATH = Pattern.compile(
        "(?:index\\.html|assets/(?:js|css|themes|images)/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(?:js|css|html|json|png|jpg|jpeg|webp|gif|svg|ico|woff2))");
    final int revision;
    final long size;
    final String sha256, notes;
    final byte[] envelope;

    private WebUpdateBundle(int revision, long size, String sha256, String notes, byte[] envelope) {
        this.revision = revision;
        this.size = size;
        this.sha256 = sha256;
        this.notes = notes;
        this.envelope = envelope;
    }

    static boolean allows(String path) {
        return path != null && path.length() <= 240 && PATH.matcher(path).matches();
    }

    static WebUpdateBundle parse(byte[] envelope, PublicKey key, String packageName, int shellCode, String apkSha) throws Exception {
        JSONObject signed = new JSONObject(new String(envelope, StandardCharsets.UTF_8));
        byte[] payload = Base64.decode(signed.getString("payload"), Base64.NO_WRAP);
        byte[] proof = Base64.decode(signed.getString("signature"), Base64.NO_WRAP);
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update(payload);
        if (!verifier.verify(proof)) throw new IOException("网页更新签名不匹配，未采用此更新。");
        JSONObject info = new JSONObject(new String(payload, StandardCharsets.UTF_8));
        if (readInteger(info, "schema") != 1 || !"web-stable".equals(info.getString("channel"))
            || !packageName.equals(info.getString("packageName")) || readInteger(info, "shellCode") != shellCode
            || !apkSha.equals(info.getString("apkSha256")))
            throw new IOException("网页更新与当前安装包不兼容。");
        long revision = readInteger(info, "revision"), size = readInteger(info, "size");
        String sha = info.getString("sha256"), notes = info.optString("notes", "");
        if (revision <= 0 || revision > MAX_REVISION || size <= 0 || size > MAX_ZIP
            || !sha.matches("[0-9a-f]{64}") || notes.length() > 2400)
            throw new IOException("网页更新信息不完整。");
        return new WebUpdateBundle((int) revision, size, sha, notes, envelope);
    }

    private static long readInteger(JSONObject json, String name) throws Exception {
        Object value = json.get(name);
        if (!(value instanceof Integer || value instanceof Long)) throw new IOException("网页更新信息不完整。");
        return ((Number) value).longValue();
    }

    String remoteName() { return "patch-" + revision + "-" + sha256 + ".zip"; }

    static byte[] readSmall(InputStream in, int limit) throws IOException {
        byte[] block = new byte[4096];
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        int read;
        while ((read = in.read(block)) != -1) {
            if (output.size() + read > limit) throw new IOException("网页更新信息过大。");
            output.write(block, 0, read);
        }
        return output.toByteArray();
    }

    static String hex(byte[] bytes) {
        char[] alphabet = "0123456789abcdef".toCharArray();
        char[] result = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            result[2 * i] = alphabet[(bytes[i] >>> 4) & 15];
            result[2 * i + 1] = alphabet[bytes[i] & 15];
        }
        return new String(result);
    }

    void verifyFile(File file) throws Exception {
        if (!file.isFile() || file.length() != size) throw new IOException("网页更新文件未下载完整。");
        if (!sha256.equals(digest(file))) throw new IOException("网页更新文件校验失败。");
    }

    static String digest(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] bytes = new byte[32768];
        try (InputStream in = new java.io.FileInputStream(file)) {
            int count;
            while ((count = in.read(bytes)) != -1) digest.update(bytes, 0, count);
        }
        return hex(digest.digest());
    }

    static Set<String> inspect(File file, boolean readEntries) throws IOException {
        Set<String> names = new HashSet<>(), caseFolded = new HashSet<>();
        long total = 0;
        byte[] bytes = readEntries ? new byte[32768] : null;
        try (ZipFile zip = new ZipFile(file)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry entry = entries.nextElement();
                String name = entry.getName();
                long size = entry.getSize();
                if (entry.isDirectory() || !allows(name) || !names.add(name)
                    || !caseFolded.add(name.toLowerCase(Locale.ROOT)) || names.size() > MAX_ENTRIES
                    || size < 0 || size > MAX_EXPANDED - total)
                    throw new IOException("网页更新包含不支持的文件。");
                total += size;
                if (readEntries) {
                    CRC32 crc = new CRC32();
                    long seen = 0;
                    try (InputStream in = zip.getInputStream(entry)) {
                        int count;
                        while ((count = in.read(bytes)) != -1) {
                            seen += count;
                            if (seen > size) throw new IOException("网页更新解压大小不符。");
                            crc.update(bytes, 0, count);
                        }
                    }
                    if (seen != size || crc.getValue() != entry.getCrc()) throw new IOException("网页更新资源不完整。");
                }
            }
        }
        if (names.isEmpty()) throw new IOException("网页更新没有可用资源。");
        return names;
    }
}
