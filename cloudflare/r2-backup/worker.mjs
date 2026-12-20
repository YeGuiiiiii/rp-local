const PREFIX = 'rp-local/v1/';
const ID = /^[0-9]{13}-[a-f0-9-]{36}$/;
const TOKEN = /^[a-f0-9]{64}$/;
const PART_BYTES = 5 * 1024 * 1024;
const MAX_PARTS = 10000;
const encoder = new TextEncoder();
const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-RP-Upload-Id',
    'Access-Control-Max-Age': '600',
    'Cache-Control': 'private, no-store, no-transform',
    'X-Content-Type-Options': 'nosniff'
};

class RequestError extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
    }
}

const json = (data, status = 200) => Response.json(data, { status, headers });

function authorize(request, env) {
    if (!env.BACKUPS || !TOKEN.test(env.BACKUP_TOKEN || '')) throw new RequestError(503, 'setup-required');
    const supplied = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') || '');
    if (!supplied || !crypto.subtle.timingSafeEqual(encoder.encode(supplied[1]), encoder.encode(env.BACKUP_TOKEN))) {
        throw new RequestError(401, 'unauthorized');
    }
}

function requireLength(request, max) {
    const size = Number(request.headers.get('Content-Length'));
    if (!Number.isSafeInteger(size) || size < 1 || size > max) throw new RequestError(400, 'invalid-length');
}

async function readJson(request, max) {
    requireLength(request, max);
    try { return await request.json(); }
    catch (_) { throw new RequestError(400, 'invalid-json'); }
}

function describe(object) {
    const id = object.key.slice(PREFIX.length, -5);
    return {
        id,
        fileName: object.customMetadata?.name || 'RP-local-' + id + '.json',
        sizeBytes: object.size,
        timestamp: object.uploaded.getTime()
    };
}

async function listBackups(url, bucket) {
    const cursor = url.searchParams.get('cursor');
    if (cursor?.length > 4096) throw new RequestError(400, 'invalid-cursor');
    const page = await bucket.list({ prefix: PREFIX, limit: 20, include: ['customMetadata'], ...(cursor ? { cursor } : {}) });
    return json({
        files: page.objects.filter(object => object.key.endsWith('.json')).map(describe).filter(file => ID.test(file.id)),
        cursor: page.truncated ? page.cursor : null
    });
}

async function beginUpload(request, bucket) {
    const body = await readJson(request, 2048);
    if (typeof body?.fileName !== 'string' || !body.fileName.trim() || body.fileName.length > 180) {
        throw new RequestError(400, 'invalid-name');
    }
    // R2 lists keys in lexicographic order. Use the server clock to show newest uploads first.
    const id = String(9999999999999 - Date.now()).padStart(13, '0') + '-' + crypto.randomUUID();
    const pending = await bucket.createMultipartUpload(PREFIX + id + '.json', {
        httpMetadata: { contentType: 'application/json' },
        customMetadata: { name: body.fileName }
    });
    return json({ id, uploadId: pending.uploadId, partBytes: PART_BYTES });
}

function validateParts(body) {
    const { parts, bytes } = body || {};
    if (!Array.isArray(parts) || !parts.length || parts.length > MAX_PARTS
        || !Number.isSafeInteger(bytes) || bytes <= (parts.length - 1) * PART_BYTES || bytes > parts.length * PART_BYTES
        || parts.some((part, index) => part?.partNumber !== index + 1 || typeof part.etag !== 'string' || !part.etag)) {
        throw new RequestError(400, 'invalid-parts');
    }
    return { parts, bytes };
}

async function completeUpload(request, bucket, key, upload) {
    const { parts, bytes } = validateParts(await readJson(request, 2 * 1024 * 1024));
    let object = await bucket.head(key);
    if (!object) {
        try { object = await upload.complete(parts); }
        catch (error) {
            // The original request may have published the object before its response was lost.
            object = await bucket.head(key);
            if (!object) throw error;
        }
    }
    if (bytes !== object.size) throw new RequestError(409, 'size-mismatch');
    return json(describe(object));
}

async function handle(request, bucket) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (request.method === 'GET' && pathname === '/v1/status') {
        await bucket.list({ prefix: PREFIX, limit: 1 });
        return json({ service: 'rp-local-r2-backup', version: 1 });
    }
    if (request.method === 'GET' && pathname === '/v1/backups') return listBackups(url, bucket);
    if (request.method === 'POST' && pathname === '/v1/uploads') return beginUpload(request, bucket);

    const [, version, resource, id, action, extra] = pathname.split('/');
    if (version !== 'v1' || !ID.test(id || '') || extra !== undefined) throw new RequestError(404, 'not-found');
    const key = PREFIX + id + '.json';
    if (resource === 'backups' && action === undefined && request.method === 'GET') {
        const object = await bucket.get(key);
        if (!object) throw new RequestError(404, 'not-found');
        return new Response(object.body, { headers: { ...headers,
            'Content-Type': 'application/json', 'Content-Length': String(object.size),
            'Content-Disposition': 'attachment', 'Content-Security-Policy': "default-src 'none'"
        } });
    }
    if (resource !== 'uploads') throw new RequestError(404, 'not-found');
    const uploadId = request.headers.get('X-RP-Upload-Id');
    if (!uploadId || uploadId.length > 1024) throw new RequestError(400, 'invalid-upload');
    const upload = bucket.resumeMultipartUpload(key, uploadId);
    if (request.method === 'DELETE' && action === undefined) {
        await upload.abort();
        return json({ aborted: true });
    }
    if (request.method === 'PUT' && /^[0-9]{1,5}$/.test(action || '')) {
        const part = Number(action);
        if (part < 1 || part > MAX_PARTS) throw new RequestError(400, 'invalid-parts');
        requireLength(request, PART_BYTES);
        return json(await upload.uploadPart(part, request.body));
    }
    if (request.method === 'POST' && action === 'complete') return completeUpload(request, bucket, key, upload);
    throw new RequestError(404, 'not-found');
}

export default {
    async fetch(request, env) {
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
        try {
            authorize(request, env);
            return await handle(request, env.BACKUPS);
        } catch (error) {
            if (error instanceof RequestError) return json({ error: error.message }, error.status);
            return json({ error: 'storage-unavailable' }, 503);
        }
    }
};
