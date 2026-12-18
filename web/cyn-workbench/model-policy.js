(function () {
    'use strict';

    const STA1N_HOSTS = new Set(['api.sta1n.site', 'sta1n.ai']);
    // Both hosts publish the same catalog at /api/pricing. The 公益/免费 group is restricted to RP-Hub.
    const MESSAGE = 'Sta1n 公益模型仅限 RP-Hub 使用。请在紫临工坊切换到付费模型或其他 API 连接。';
    const ERROR_CODE = 'cyn_sta1n_public_model_forbidden';
    const MODEL_METHODS = new Set(['POST', 'PUT', 'PATCH']);
    const nativeFetch = window.fetch.bind(window);

    function sta1nUrl(input) {
        try {
            const url = new URL(input instanceof Request ? input.url : input, location.href);
            return (url.protocol === 'https:' || url.protocol === 'http:')
                && STA1N_HOSTS.has(url.hostname.replace(/\.$/, '')) ? url : null;
        } catch (_) {
            return null;
        }
    }

    function isPublicModel(model) {
        if (typeof model !== 'string') return false;
        return /^(?:\[\s*公益\s*\]|【\s*公益\s*】)/.test(model.normalize('NFKC').trim());
    }

    function isRestricted(endpoint, model) {
        return isPublicModel(model) && !!sta1nUrl(endpoint);
    }

    function allowedModels(endpoint, models) {
        return sta1nUrl(endpoint) ? models.filter(model => !isPublicModel(model)) : models;
    }

    function modelsInText(text) {
        try {
            const model = JSON.parse(text)?.model;
            return Array.isArray(model) ? model : [model];
        } catch (_) {
            return new URLSearchParams(text).getAll('model');
        }
    }

    async function requestModels(request, body) {
        if (typeof body === 'string') return modelsInText(body);
        if (body instanceof URLSearchParams || body instanceof FormData) return body.getAll('model');
        if (body instanceof Blob) return modelsInText(await body.text());
        if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
            return modelsInText(new TextDecoder().decode(body));
        }
        if (body == null && request?.body) {
            const copy = request.clone();
            if (/^(?:application\/x-www-form-urlencoded|multipart\/form-data)\b/i.test(copy.headers.get('content-type') || '')) {
                return (await copy.formData()).getAll('model');
            }
            return modelsInText(await copy.text());
        }
        return [];
    }

    function blockedResponse() {
        return new Response(JSON.stringify({ error: { code: ERROR_CODE, message: MESSAGE } }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    // Install only in Zilin. Its existing network log wrapper and all model call paths share this fetch.
    window.fetch = function (input, init) {
        const request = input instanceof Request ? input : null;
        const method = String(init?.method ?? request?.method ?? 'GET').toUpperCase();
        const url = MODEL_METHODS.has(method) ? sta1nUrl(input) : null;
        if (!url) return nativeFetch(input, init);
        if (url.searchParams.getAll('model').some(isPublicModel)) return Promise.resolve(blockedResponse());
        return requestModels(request, init?.body).then(
            models => models.some(isPublicModel) ? blockedResponse() : nativeFetch(input, init),
            // Let fetch report native body errors (e.g. an already-consumed Request or abort).
            () => nativeFetch(input, init)
        );
    };

    window.CYNModelPolicy = Object.freeze({ isRestricted, allowedModels, message: MESSAGE });
})();
