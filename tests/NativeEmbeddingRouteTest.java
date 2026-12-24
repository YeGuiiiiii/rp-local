package com.rphub.app;

import java.net.URL;

public final class NativeEmbeddingRouteTest {
    private static void check(String url, String operation, String body, boolean expected) throws Exception {
        if (NativeApiConnection.isApiRequestUrlAllowed(new URL(url), operation, body) != expected) {
            throw new AssertionError(operation + " against " + url);
        }
    }

    public static void main(String[] args) throws Exception {
        String base = "https://vector.example.test/relay/v2";
        String body = "{\"model\":\"embedding-fixture\",\"input\":\"hello\"}";
        check(base + "/embeddings", "memory-embedding", body, true);
        check(base + "/models", "", null, true);
        check(base + "/chat/completions", "", "{}", true);
        check(base + "/images/generations", "image-generation", "{}", true);
        check(base + "/embeddings", "", body, false);
        check(base + "/embeddings", "memory-embedding", null, false);
        check(base + "/embeddings", "unknown", body, false);
        check(base + "/chat/completions", "memory-embedding", body, false);
        check(base + "/embeddings?elsewhere", "memory-embedding", body, false);
        check(base + "/embeddings#anchor", "memory-embedding", body, false);
        check("https://user@vector.example.test/v1/embeddings", "memory-embedding", body, false);
        check("http://vector.example.test/v1/embeddings", "memory-embedding", body, false);
        System.out.println("Native HTTPS vector endpoint and operation checks passed");
    }
}
