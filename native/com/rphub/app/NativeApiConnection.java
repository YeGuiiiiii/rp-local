package com.rphub.app;

import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLException;
import org.json.JSONException;
import org.json.JSONObject;

/** HTTPS access for the selected chat, memory and image APIs from the bundled main page. */
public final class NativeApiConnection {
    private static final String ORIGIN = "https://sta1n156.github.io";
    private static final String READY = "rplocal-native-api-ready";

    public static void pageFinished(WebView view, String url) {
        if (Build.VERSION.SDK_INT >= 23 && isLocalEntry(url) && isLocalEntry(view.getUrl())) {
            Channel.install(view);
        }
    }

    public static void close(WebView view) {
        if (Build.VERSION.SDK_INT >= 23) Channel.closeFor(view);
    }

    private static boolean isLocalEntry(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) || !"sta1n156.github.io".equals(uri.getEncodedAuthority())) return false;
        String path = uri.getEncodedPath();
        return "/RP-Hub".equals(path) || "/RP-Hub/".equals(path) || "/RP-Hub/index.html".equals(path);
    }

    static boolean isApiRequestUrlAllowed(URL url, String operation, String body) {
        boolean imageGeneration = "image-generation".equals(operation);
        boolean memoryEmbedding = "memory-embedding".equals(operation);
        if (!operation.isEmpty() && (body == null || url.getQuery() != null || (!imageGeneration && !memoryEmbedding))) return false;
        if (imageGeneration && body.length() > 256 * 1024) return false;
        String suffix = body == null ? "/models" : (imageGeneration ? "/images/generations"
                : (memoryEmbedding ? "/embeddings" : "/chat/completions"));
        return "https".equals(url.getProtocol()) && !url.getHost().isEmpty() && url.getUserInfo() == null
                && url.getRef() == null && url.getPath().endsWith(suffix);
    }

    // Keep the API 23 WebMessagePort references out of the older-OS entry points.
    private static final class Channel extends WebMessagePort.WebMessageCallback {
        private static final Map<WebView, Channel> ACTIVE = new HashMap<>();
        private static final Handler MAIN = new Handler(Looper.getMainLooper());
        private static final ExecutorService NETWORK = Executors.newCachedThreadPool();
        private static final int MAX_ACTIVE_REQUESTS = 4;
        private static final int SOCKET_TIMEOUT_MS = 30 * 60 * 1000;

        private final Map<String, Call> calls = new HashMap<>();
        private final WebMessagePort port;

        private Channel(WebMessagePort port) {
            this.port = port;
            port.setWebMessageCallback(this);
        }

        static void install(WebView view) {
            if (ACTIVE.containsKey(view)) return;
            WebMessagePort[] ports = view.createWebMessageChannel();
            Channel channel = new Channel(ports[0]);
            // Only the bundled main frame receives the port.
            view.postWebMessage(new WebMessage(READY, new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
            ACTIVE.put(view, channel);
        }

        static void closeFor(WebView view) {
            Channel channel = ACTIVE.remove(view);
            if (channel == null) return;
            for (Call call : channel.calls.values()) call.cancel();
            channel.calls.clear();
            channel.port.close();
        }

        @Override
        public void onMessage(WebMessagePort source, WebMessage message) {
            String id = "";
            try {
                JSONObject data = new JSONObject(message.getData());
                id = data.getString("id");
                Call call = calls.get(id);
                switch (data.getString("type")) {
                    case "request":
                        if (call == null) start(id, data);
                        break;
                    case "pull":
                        if (call != null) call.readNext();
                        break;
                    case "cancel":
                        if (call != null) {
                            calls.remove(id);
                            call.cancel();
                        }
                        break;
                }
            } catch (IOException | JSONException | IllegalArgumentException error) {
                if (!id.isEmpty()) send(id, "error", "error", "安卓原生连接需要有效的 HTTPS 模型接口和密钥");
            }
        }

        private void start(String id, JSONObject data) throws IOException, JSONException {
            if (calls.size() >= MAX_ACTIVE_REQUESTS) {
                send(id, "error", "error", "安卓原生连接正在处理其他请求，请稍后重试");
                return;
            }
            URL url = new URL(data.getString("url"));
            String body = data.has("body") ? data.getString("body") : null;
            String operation = data.optString("operation", "");
            String apiKey = data.getString("apiKey");
            if (!isApiRequestUrlAllowed(url, operation, body) || apiKey.isEmpty()
                    || apiKey.indexOf('\r') >= 0 || apiKey.indexOf('\n') >= 0) {
                throw new IllegalArgumentException();
            }
            // Only chat POSTs may opt out of the socket timeout.
            boolean noTimeout = body != null && operation.isEmpty() && data.optBoolean("noTimeout", false);
            Call call = new Call(id, url, apiKey, body, noTimeout ? 0 : SOCKET_TIMEOUT_MS);
            calls.put(id, call);
            NETWORK.execute(call::run);
        }

        private void send(String id, String type, Object... fields) {
            Map<String, Object> values = new HashMap<>();
            values.put("id", id);
            values.put("type", type);
            for (int i = 0; i < fields.length; i += 2) values.put((String) fields[i], fields[i + 1]);
            port.postMessage(new WebMessage(new JSONObject(values).toString()));
        }

        private final class Call {
            private final String id;
            private final URL url;
            private final String apiKey;
            private final String body;
            private final int socketTimeoutMs;
            private final Semaphore reads = new Semaphore(0);
            private volatile boolean cancelled;
            private volatile HttpsURLConnection connection;

            Call(String id, URL url, String apiKey, String body, int socketTimeoutMs) {
                this.id = id;
                this.url = url;
                this.apiKey = apiKey;
                this.body = body;
                this.socketTimeoutMs = socketTimeoutMs;
            }

            void readNext() {
                if (reads.availablePermits() == 0) reads.release();
            }

            void cancel() {
                cancelled = true;
                reads.release();
                HttpsURLConnection active = connection;
                if (active != null) NETWORK.execute(active::disconnect);
            }

            private void emit(String type, boolean terminal, Object... fields) {
                MAIN.post(() -> {
                    if (calls.get(id) != this || cancelled) return;
                    if (terminal) calls.remove(id);
                    send(id, type, fields);
                });
            }

            void run() {
                try {
                    connection = (HttpsURLConnection) url.openConnection();
                    if (cancelled) return;
                    // Leave credentials on the configured origin and honor cancellation from the page.
                    connection.setInstanceFollowRedirects(false);
                    connection.setUseCaches(false);
                    connection.setConnectTimeout(socketTimeoutMs);
                    connection.setReadTimeout(socketTimeoutMs);
                    connection.setRequestProperty("Authorization", "Bearer " + apiKey);
                    connection.setRequestProperty("Content-Type", "application/json");
                    if (body != null) {
                        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                        connection.setRequestMethod("POST");
                        connection.setDoOutput(true);
                        connection.setFixedLengthStreamingMode(bytes.length);
                        try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
                    }
                    if (cancelled) return;
                    int status = connection.getResponseCode();
                    if (status < 200 || status > 599) throw new IOException();
                    emit("headers", false, "status", status, "contentType", connection.getContentType());
                    if (status != 204 && status != 205 && status != 304) {
                        try (InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream()) {
                            if (input != null) stream(input);
                        }
                    }
                    emit("end", true);
                } catch (SSLException error) {
                    emit("error", true, "error", "安卓原生连接的 TLS 握手失败");
                } catch (SocketTimeoutException error) {
                    emit("error", true, "error", "安卓原生连接等待超时");
                } catch (IOException | InterruptedException | RuntimeException error) {
                    emit("error", true, "error", "安卓原生连接中断");
                } finally {
                    if (connection != null) connection.disconnect();
                }
            }

            private void stream(InputStream input) throws IOException, InterruptedException {
                byte[] buffer = new byte[8192];
                // Wait for the WebView stream to request each chunk so a slow reader cannot queue a full response.
                while (!cancelled) {
                    reads.acquire();
                    if (cancelled) break;
                    int length = input.read(buffer);
                    if (length < 0) break;
                    emit("chunk", false, "data", Base64.encodeToString(buffer, 0, length, Base64.NO_WRAP));
                }
            }
        }
    }
}
