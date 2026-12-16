package com.rphub.local.storage_lab;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.StatFs;
import android.provider.MediaStore;
import android.webkit.WebResourceResponse;

import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Offline lab only. Never accepts paths or content URIs from a page. All writes run on the IO queue. */
final class LabFiles {
    private static final String DIR = Environment.DIRECTORY_DOWNLOADS + "/RP-Storage-Lab";
    private final ContentResolver resolver;
    private final File sandbox;
    private volatile Snapshot last;
    private Uri pending;
    private ParcelFileDescriptor.AutoCloseOutputStream output;
    private MessageDigest writerHash;
    private String name;
    private long written, limit;

    private static final class Snapshot {
        final Uri uri;
        final String name, sha256, ticket = UUID.randomUUID().toString();
        final long bytes;

        Snapshot(Uri uri, String name, String sha256, long bytes) {
            this.uri = uri;
            this.name = name;
            this.sha256 = sha256;
            this.bytes = bytes;
        }

        JSONObject info() throws Exception {
            return new JSONObject().put("name", name).put("bytes", bytes).put("sha256", sha256)
                    .put("url", "https://storage-lab.invalid/RP-Hub/lab-file/" + ticket);
        }
    }

    LabFiles(Context context) {
        resolver = context.getContentResolver();
        sandbox = context.getNoBackupFilesDir();
    }

    // The only address served is the last completed download from this activity.
    // Re-opening it (including worker reads) never materializes the whole file in Java.
    WebResourceResponse open(String ticket) throws IOException {
        Snapshot snap = last;
        if (snap == null || !snap.ticket.equals(ticket)) throw new IOException("Unknown lab download");
        InputStream stream = resolver.openInputStream(snap.uri);
        if (stream == null) throw new IOException("Missing lab download");
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Content-Length", Long.toString(snap.bytes));
        return new WebResourceResponse("application/json", "UTF-8", 200, "OK", headers, stream);
    }

    private void begin(long maxBytes) throws Exception {
        if (Build.VERSION.SDK_INT < 29 || pending != null || maxBytes < 0) throw new IOException("Unavailable");
        name = "RP-Lab-" + UUID.randomUUID() + ".json";
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, DIR);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        pending = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (pending == null) throw new IOException("Cannot create download");
        ParcelFileDescriptor fd = resolver.openFileDescriptor(pending, "w");
        if (fd == null) throw new IOException("Cannot open download");
        output = new ParcelFileDescriptor.AutoCloseOutputStream(fd);
        writerHash = MessageDigest.getInstance("SHA-256");
        written = 0;
        limit = maxBytes; // Nonzero only for deterministic short-write tests; never fill the device.
    }

    private void write(String text) throws IOException {
        if (output == null || text.length() > 131072) throw new IOException("Bad output chunk");
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (limit > 0 && written + bytes.length > limit) throw new IOException("LabOutputLimit");
        output.write(bytes);
        writerHash.update(bytes);
        written += bytes.length;
    }

    private void finish() throws Exception {
        if (output == null || written == 0) throw new IOException("No backup data");
        output.getFD().sync();
        output.close();
        output = null;
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        long size = 0;
        try (InputStream in = resolver.openInputStream(pending)) {
            if (in == null) throw new IOException("Missing output");
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) {
                hash.update(buf, 0, n);
                size += n;
            }
        }
        byte[] digest = hash.digest();
        if (written != size || !MessageDigest.isEqual(writerHash.digest(), digest)) throw new IOException("Read-back failed");
        StringBuilder hex = new StringBuilder(64);
        for (byte b : digest) hex.append(Integer.toHexString((b & 255) + 256).substring(1));
        Snapshot next = new Snapshot(pending, name, hex.toString(), size);
        ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        if (resolver.update(pending, done, null, null) != 1) throw new IOException("Cannot publish download");
        pending = null;
        last = next;
    }

    void abort() {
        if (output != null) try { output.close(); } catch (IOException ignored) { }
        output = null;
        // Only the exact uncommitted row created by begin(), never an old download.
        if (pending != null) try { resolver.delete(pending, null, null); }
        catch (RuntimeException ignored) { /* MediaStore expires abandoned pending rows. */ }
        pending = null;
    }

    String reply(String text) {
        try {
            if (text == null || text.length() > 131073) throw new IOException("Bad file request");
            if (text.startsWith("=")) { write(text.substring(1)); return "{}"; }
            JSONObject req = new JSONObject(text);
            switch (req.getString("op")) {
                case "status": break;
                case "create": begin(req.optLong("maxBytes", 0)); break;
                case "finish": finish(); break;
                case "abort": abort(); break;
                default: throw new IOException("Unknown file operation");
            }
            return new JSONObject().put("available", new StatFs(sandbox.getAbsolutePath()).getAvailableBytes())
                    .put("supported", Build.VERSION.SDK_INT >= 29).put("pending", pending != null)
                    .put("last", last == null ? JSONObject.NULL : last.info()).toString();
        } catch (Exception e) {
            abort();
            if ("LabOutputLimit".equals(e.getMessage())) return "{\"error\":\"LabOutputLimit\"}";
            if (String.valueOf(e.getMessage()).contains("ENOSPC")) return "{\"error\":\"NoSpace\"}";
            return "{\"error\":\"FileError\"}";
        }
    }
}
