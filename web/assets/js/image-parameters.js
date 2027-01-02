/* Small, display-only records for the character album. Never store an entire request or EXIF block. */
(function () {
    'use strict';
    const labels = Object.freeze({
        prompt: '正面提示词', negative: '负面提示词', artist: '画师串', model: '模型', size: '尺寸',
        width: '宽度', height: '高度', seed: '种子', steps: '步数', sampler: '采样器', noise_schedule: '噪声调度',
        scale: '引导强度（CFG）', cfg_rescale: '引导重缩放', uncond_scale: '无条件引导强度',
        n: '张数', sm: 'SMEA', sm_dyn: 'SMEA DYN', dynamic_thresholding: '动态阈值',
        ucPreset: '负面预设', qualityToggle: '质量标签', clip_skip: 'Clip skip', model_hash: '模型哈希',
        denoising_strength: '重绘幅度', hires_upscale: '高清倍率', hires_steps: '高清步数', hires_upscaler: '高清放大器'
    });
    const requestLabels = { novelai: 'NovelAI', openai: 'OpenAI 兼容', jobs: '任务接口' };
    const embeddedLabels = { novelai: 'NovelAI PNG', 'sd-webui': 'Stable Diffusion PNG' };
    const longFields = new Set(['prompt', 'negative', 'artist']);
    const bounded = (text, limit) => text.length <= limit ? text : text.slice(0, limit - 6).replace(/[\uD800-\uDBFF]$/, '') + '…（已截断）';
    const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
    const fieldsOf = (source, secret = '') => {
        const fields = {};
        for (const key of Object.keys(labels)) {
            if (!own(source, key)) continue;
            const value = source[key];
            if (typeof value === 'string') {
                if (value === '' && !longFields.has(key)) continue;
                const text = secret && value === secret ? '（已隐藏）'
                    : secret.length >= 8 ? value.split(secret).join('（已隐藏）') : value;
                fields[key] = bounded(text, longFields.has(key) ? 12288 : 512);
            } else if (typeof value === 'boolean' || (Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER)) {
                fields[key] = value;
            }
        }
        return fields;
    };
    const record = (kind, fields, secret) => {
        const checked = fieldsOf(fields, secret);
        return Object.keys(checked).length ? { kind, fields: checked } : null;
    };
    // 分角色词已经从 input 中移出。将实际发送的角色行并入相册可复制的正、负面记录。
    const requestCaption = (base, prompt, label) => {
        const characters = prompt?.caption?.char_captions;
        if (!Array.isArray(characters) || !characters.length) return base;
        const lines = [base];
        characters.forEach((character, index) => {
            if (!character.char_caption) return;
            const center = prompt.use_coords && character.centers?.[0];
            const grid = center ? '|centers:' + 'ABCDE'[Math.floor(center.x * 5)] + (Math.floor(center.y * 5) + 1) : '';
            lines.push('Character ' + (index + 1) + ' ' + label + ': ' + character.char_caption + grid);
        });
        return lines.filter(Boolean).join('\n');
    };
    const request = (kind, body, secret) => {
        if (!own(requestLabels, kind)) return null;
        if (kind === 'novelai') return record(kind, {
            ...body.parameters,
            prompt: requestCaption(body.input, body.parameters?.v4_prompt, 'Prompt'),
            negative: requestCaption(body.parameters?.negative_prompt, body.parameters?.v4_negative_prompt, 'UC'),
            model: body.model, n: body.parameters?.n_samples
        }, secret);
        if (kind === 'openai') return record(kind, body, secret);
        return record(kind, {
            prompt: body.tag, negative: body.negative, artist: body.artist, model: body.model, size: body.size,
            seed: body.seed, steps: body.steps, sampler: body.sampler, noise_schedule: body.noise_schedule,
            scale: body.scale, cfg_rescale: body.cfg, uncond_scale: body.uncond_scale
        }, secret);
    };
    const clean = value => {
        const embedded = own(embeddedLabels, value?.embedded?.kind) ? record(value.embedded.kind, value.embedded.fields) : null;
        const request = own(requestLabels, value?.request?.kind) ? record(value.request.kind, value.request.fields) : null;
        return embedded || request ? { ...(embedded && { embedded }), ...(request && { request }) } : null;
    };

    const PNG = [137, 80, 78, 71, 13, 10, 26, 10];
    const TEXT_LIMIT = 128 * 1024;
    const textKeys = new Set(['parameters', 'comment', 'software', 'description', 'source']);
    const bytesOf = async (blob, start, length) => new Uint8Array(await blob.slice(start, start + length).arrayBuffer());
    const latin1 = bytes => {
        let result = '';
        for (let i = 0; i < bytes.length; i += 4096) result += String.fromCharCode(...bytes.subarray(i, i + 4096));
        return result;
    };
    const decode = bytes => {
        try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
        catch (_) { return latin1(bytes); }
    };
    const inflateText = async bytes => {
        if (typeof DecompressionStream !== 'function') return '';
        const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
        const chunks = [];
        let total = 0;
        try {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) return decode(new Uint8Array(await new Blob(chunks).arrayBuffer()));
                total += value.length;
                if (total > TEXT_LIMIT) return '';
                chunks.push(value);
            }
        } finally { void reader.cancel().catch(() => {}); }
    };
    const readText = async (bytes, kind, start) => {
        if (kind === 'tEXt') return decode(bytes.subarray(start));
        if (kind === 'zTXt') return bytes[start] === 0 ? inflateText(bytes.subarray(start + 1)) : '';
        const flag = bytes[start], method = bytes[start + 1];
        if ((flag !== 0 && flag !== 1) || method !== 0) return '';
        const endLanguage = bytes.indexOf(0, start + 2);
        const endTranslated = endLanguage < 0 ? -1 : bytes.indexOf(0, endLanguage + 1);
        if (endTranslated < 0) return '';
        const content = bytes.subarray(endTranslated + 1);
        return flag ? inflateText(content) : decode(content);
    };
    const stableKeys = Object.freeze({
        steps: 'steps', sampler: 'sampler', 'cfg scale': 'scale', seed: 'seed', size: 'size', model: 'model',
        'model hash': 'model_hash', 'clip skip': 'clip_skip', 'schedule type': 'noise_schedule',
        'denoising strength': 'denoising_strength', 'hires upscale': 'hires_upscale',
        'hires steps': 'hires_steps', 'hires upscaler': 'hires_upscaler'
    });
    const stableFields = text => {
        const lines = String(text || '').trimEnd().split(/\r?\n/);
        const end = lines.length - 1;
        if (!/^Steps:\s*\d+(?:\s*,|\s*$)/i.test(lines[end])) return null;
        const raw = lines.slice(0, end).join('\n');
        const split = /(?:^|\n)Negative prompt:[ \t]*/i.exec(raw);
        const fields = { prompt: split ? raw.slice(0, split.index) : raw };
        if (split) fields.negative = raw.slice(split.index + split[0].length);
        for (const match of lines[end].matchAll(/(?:^|,\s*)([\w][\w -]*):\s*("(?:[^"\\]|\\.)*"|[^,]*)(?=,|$)/g)) {
            const key = match[1].trim().toLowerCase();
            if (!own(stableKeys, key)) continue;
            const value = match[2].trim();
            fields[stableKeys[key]] = value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;
        }
        return record('sd-webui', fields);
    };
    const novelFields = text => {
        let payload = null;
        try { payload = JSON.parse(text.comment || 'null'); } catch (_) {}
        if (!/novelai/i.test((text.software || '') + ' ' + (text.source || ''))
            && !(payload && own(payload, 'seed') && (own(payload, 'uc') || own(payload, 'v4_prompt')))) return null;
        return record('novelai', {
            ...fieldsOf(payload),
            prompt: payload?.v4_prompt?.caption?.base_caption ?? payload?.prompt ?? text.description,
            negative: payload?.v4_negative_prompt?.caption?.base_caption ?? payload?.negative_prompt ?? payload?.uc,
            model: payload?.model || text.source,
            n: payload?.n_samples
        });
    };
    const readEmbedded = async blob => {
        if (!blob || blob.size < PNG.length) return null;
        const signature = await bytesOf(blob, 0, PNG.length);
        if (!PNG.every((byte, i) => signature[i] === byte)) return null;
        const found = Object.create(null);
        // Seek across pixel chunks with Blob slices rather than decoding pixels to find text.
        for (let pos = PNG.length, count = 0, textChunks = 0; pos + 12 <= blob.size && count++ < 4096;) {
            const header = await bytesOf(blob, pos, 8);
            const length = new DataView(header.buffer).getUint32(0);
            const type = latin1(header.subarray(4));
            const start = pos + 8;
            pos += length + 12;
            if (pos > blob.size || type === 'IEND') break;
            if (!['tEXt', 'zTXt', 'iTXt'].includes(type) || length < 3 || length > TEXT_LIMIT) continue;
            if (++textChunks > 32) break;
            const head = await bytesOf(blob, start, Math.min(length, 80));
            const end = head.indexOf(0);
            const key = end > 0 ? latin1(head.subarray(0, end)).toLowerCase() : '';
            if (!textKeys.has(key) || own(found, key)) continue;
            try {
                const result = await readText(length === head.length ? head : await bytesOf(blob, start, length), type, end + 1);
                if (result) found[key] = result;
            } catch (_) { /* An undecodable chunk must not block the image or its other parameters. */ }
        }
        return stableFields(found.parameters) || novelFields(found);
    };

    const rows = value => Object.entries(value?.fields || {}).map(([key, entry]) => ({
        key, label: labels[key], value: entry === '' ? '（空）' : String(entry), long: longFields.has(key)
    }));
    const describe = (value, source) => (source === 'request' ? requestLabels : embeddedLabels)[value?.kind] || '';
    const format = (value, source) => [
        (source === 'request' ? 'App 请求记录' : '图片内嵌参数') + ' · ' + describe(value, source),
        ...rows(value).map(row => row.label + '：' + row.value)
    ].join('\n');
    const visionImage = async (image, signal) => {
        if (!image) throw new Error('相册图片还没加载完成');
        try { await image.decode(); } catch (_) { throw new Error('无法读取相册图片'); }
        if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
        const { naturalWidth: width, naturalHeight: height } = image;
        if (!width || !height) throw new Error('无法读取相册图片');
        const ratio = Math.min(1, 1280 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * ratio));
        canvas.height = Math.max(1, Math.round(height * ratio));
        try {
            const context = canvas.getContext('2d');
            context.fillStyle = '#fff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.86);
        } catch (_) { throw new Error('无法准备图片，请关掉大图后重试'); }
        finally { canvas.width = canvas.height = 0; }
    };
    const visionResult = value => {
        const text = String(value || '').trim();
        if (!text) return null;
        const content = text.replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
        let payload = content;
        try { payload = JSON.parse(content); } catch (_) {}
        const prompt = typeof payload === 'string' ? payload.trim() : typeof payload?.prompt === 'string' ? payload.prompt.trim() : '';
        const refusal = /^(?:[抱对]歉[，,。 ]*)?(?:我(?:无法|不能|看不到)|(?:当前|此)?模型不支持(?:图片|图像)|请(?:先)?上传(?:图片|图像)|(?:I |This model )(?:cannot|can't|can’t|am unable to) (?:see|view|access|process|analyze)\b)/i;
        if (!prompt || refusal.test(prompt)) return null;
        return {
            prompt: bounded(prompt, 8192),
            description: typeof payload?.description === 'string' ? bounded(payload.description.trim(), 4096) : ''
        };
    };
    window.RPImageParameters = Object.freeze({ request, clean, readEmbedded, rows, describe, format, visionImage, visionResult });
})();
