(function () {
    'use strict';
    const detectProtocol = address => /\/ai\/generate-image\/?$/i.test(String(address).trim()) ? 'novelai'
        : /\/images\/generations\/?$/i.test(String(address).trim()) ? 'openai'
        : /\/api\/jobs\/?$/i.test(String(address).trim()) ? 'jobs' : '';
    const file = '个人数据/生图接口.json';
    const native = (method, ...args) => {
        const result = JSON.parse(window.RPLocalFiles[method](...args));
        if (!result.ok) throw new Error(result.error || '生图接口保存失败');
        return result.value;
    };
    const protocols = ['jobs', 'openai', 'novelai'];
    const browserStore = (mode, value) => new Promise((resolve, reject) => {
        const request = indexedDB.open('RPLocalImageProviders', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('config');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result, tx = db.transaction('config', mode);
            const entry = mode === 'readonly' ? tx.objectStore('config').get('providers')
                : tx.objectStore('config').put(value, 'providers');
            tx.oncomplete = () => { db.close(); resolve(entry.result); };
            tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error('生图接口保存失败')); };
        };
    });
    function validateConfig(value) {
        const ids = new Set();
        if (!Array.isArray(value?.profiles) || value.profiles.some(item => {
            if (!item?.id || ids.has(item.id) || !protocols.includes(item.protocol)
                || ['id', 'name', 'url', 'key', 'model', 'size'].some(key => typeof item[key] !== 'string')) return true;
            ids.add(item.id);
            return false;
        }) || !ids.has('builtin')) throw new Error('生图接口记录损坏，请保留数据并重试');
        return { ...value, selectedId: ids.has(value.selectedId) ? value.selectedId : 'builtin' };
    }
    function persistConfig(snapshot) {
        if (window.RPLocalFiles) return native('writeTextIfChanged', file, JSON.stringify(snapshot));
        return browserStore('readwrite', snapshot);
    }
    function create(baseUrl) {
        let pending = Promise.resolve();
        let modelController, modelTimer;
        let configExtras = {};
        const snapshot = () => validateConfig(JSON.parse(JSON.stringify({
            ...configExtras, selectedId: api.selectedId, profiles: api.profiles
        })));
        const api = Vue.reactive({
            ready: false, error: '', selectedId: 'builtin', models: [], modelsLoading: false, modelsError: '',
            profiles: [{ id: 'builtin', name: '默认站点（STA1N）', protocol: 'jobs', url: baseUrl, key: '', model: '', size: 'auto' }],
            get current() { return this.profiles.find(item => item.id === this.selectedId) || this.profiles[0]; },
            get nativeAvailable() { return window.RPHubAndroidApi?.supported?.() === true; },
            async load(legacyKey, legacyWorkbench) {
                try {
                    const saved = window.RPLocalFiles ? JSON.parse(native('readText', file) || 'null')
                        : await browserStore('readonly');
                    if (saved) {
                        const { profiles, selectedId, ...extras } = validateConfig(saved);
                        configExtras = extras;
                        api.profiles = profiles;
                        api.profiles.forEach(provider => { provider.protocol = detectProtocol(provider.url) || provider.protocol; });
                        Object.assign(api.profiles.find(item => item.id === 'builtin'), { url: baseUrl, protocol: 'jobs' });
                        api.selectedId = selectedId;
                    } else api.current.key = String(legacyKey || '');
                    const needsMigration = legacyWorkbench && !legacyWorkbench.sharedConfigMigrated
                        && (legacyWorkbench.sta1nKey || legacyWorkbench.customUrl || legacyWorkbench.customKey);
                    if (needsMigration) {
                        try {
                            const config = migrateWorkbench(snapshot(), legacyWorkbench);
                            await persistConfig(config);
                            api.profiles = config.profiles;
                            api.selectedId = config.selectedId;
                            api.error = '';
                            api.ready = true;
                            return true;
                        } catch (_) { api.error = '旧生图台的接口暂未同步，请重启后重试'; }
                    }
                    api.ready = true;
                    if (!needsMigration && !saved && legacyKey) await save();
                } catch (error) { api.error = error.message; }
            },
            select(id) {
                if (!api.ready || !api.profiles.some(item => item.id === id)) return;
                api.selectedId = id;
                return save();
            },
            add() {
                if (!api.ready) return;
                const profile = { id: window.RPHubUtils.generateUUID(), name: '自定义接口', protocol: 'openai',
                    url: '', key: '', model: '', size: '1024x1024', nativeConnection: false };
                api.profiles.push(profile);
                api.selectedId = profile.id;
                return save();
            },
            update(field, value) {
                if (!api.ready || !['name', 'protocol', 'url', 'key', 'model', 'size', 'customNegativesOnly', 'nativeConnection'].includes(field)) return;
                if (field === 'protocol' && !protocols.includes(value)) return;
                api.current[field] = field === 'customNegativesOnly' || field === 'nativeConnection' ? value === true : String(value);
                if (field === 'url') api.current.protocol = detectProtocol(value) || api.current.protocol;
                return save();
            },
            remove() {
                if (!api.ready || api.selectedId === 'builtin') return;
                api.profiles = api.profiles.filter(item => item.id !== api.selectedId);
                api.selectedId = 'builtin';
                return save();
            },
            endpoint(provider = api.current) {
                const url = new URL(provider.url.trim());
                if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
                    throw new Error('请填写有效的生图 API 地址，不要包含密钥或查询参数');
                let address = url.href.replace(/\/+$/, '');
                if (provider.protocol === 'openai') {
                    if (url.pathname === '/') address += '/v1/images/generations';
                    else if (!address.endsWith('/images/generations')) address += '/images/generations';
                }
                if (provider.protocol === 'novelai' && !address.endsWith('/ai/generate-image')) address += '/ai/generate-image';
                if (provider.protocol === 'jobs') address = address.replace(/\/api\/jobs$/i, '');
                return address;
            },
            modelsEndpoint(provider = api.current) {
                return api.endpoint(provider).replace(/\/images\/generations$/, '/models');
            },
            requestOpenAI(provider, url, { body, signal, onQueued, onStart } = {}) {
                const apiKey = provider.key.trim();
                const generate = typeof body === 'string';
                if (provider.nativeConnection === true && api.nativeAvailable) {
                    const target = new URL(url);
                    if (target.protocol !== 'https:' || target.origin !== new URL(api.endpoint(provider)).origin)
                        throw new Error('安卓原生连接需要当前站点的 HTTPS 地址');
                    if (!apiKey) throw new Error('请先填写此生图站点的 API 密钥');
                    return window.RPHubAndroidApi.request(url, { apiKey, body, signal, onQueued, onStart,
                        operation: generate ? 'image-generation' : undefined });
                }
                return fetch(url, { method: generate ? 'POST' : 'GET', body, signal, headers: {
                    ...(generate ? { 'Content-Type': 'application/json' } : {}),
                    ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {})
                } });
            },
            async fetchModels() {
                modelController?.abort();
                const controller = modelController = new AbortController();
                const provider = { ...api.current };
                api.modelsError = '';
                if (provider.protocol !== 'openai') return;
                api.modelsLoading = true;
                const timer = setTimeout(() => controller.abort(), 15000);
                try {
                    const response = await api.requestOpenAI(provider, api.modelsEndpoint(provider), { signal: controller.signal });
                    const payload = await response.json();
                    if (!response.ok) throw new Error(window.RPHubUtils.formatApiErrorMessage(response.status, payload.error?.message || payload.message || ''));
                    const models = [...new Set((Array.isArray(payload.data) ? payload.data : [])
                        .map(item => item?.id).filter(id => typeof id === 'string' && id.trim()))];
                    if (modelController === controller) {
                        api.models = models;
                        if (!models.length) api.modelsError = '此接口未返回模型列表，可手动填写';
                    }
                } catch (error) {
                    if (modelController === controller) {
                        const reason = String(error?.message || '');
                        const key = provider.key.trim();
                        const detail = (key ? reason.split(key).join('…') : reason).slice(0, 160);
                        api.modelsError = detail && provider.nativeConnection && api.nativeAvailable && error.name !== 'AbortError'
                            ? '模型列表读取失败：' + detail : '模型列表读取失败，可手动填写或重试';
                    }
                } finally {
                    clearTimeout(timer);
                    if (modelController === controller) api.modelsLoading = false;
                }
            },
            flush: () => pending,
            async backupSnapshot() {
                if (!api.ready) throw new Error(api.error || '生图接口尚未读取完成');
                const current = snapshot();
                await pending;
                return current;
            }
        });
        Vue.watch(() => [api.ready, api.selectedId, api.current.url, api.current.key, api.current.protocol, api.current.nativeConnection], () => {
            clearTimeout(modelTimer);
            modelController?.abort();
            modelController = null;
            api.models = [];
            api.modelsError = '';
            api.modelsLoading = false;
            if (api.ready && api.current.protocol === 'openai' && api.current.url.trim())
                modelTimer = setTimeout(() => api.fetchModels(), 600);
        });
        function migrateWorkbench(config, legacy) {
            const { profiles } = config;
            const keepSelection = api.selectedId !== 'builtin' || !!api.current.key.trim();
            const builtin = profiles.find(item => item.id === 'builtin');
            if (!builtin.key.trim() && legacy.sta1nKey) builtin.key = legacy.sta1nKey;
            if (!legacy.customUrl && !legacy.customKey) return config;

            const protocol = detectProtocol(legacy.customUrl) || 'jobs';
            const profile = { id: window.RPHubUtils.generateUUID(), name: '生图台旧接口', protocol,
                url: legacy.customUrl, key: legacy.customKey, model: '', size: protocol === 'openai' ? '1024x1024' : 'auto',
                ...(protocol === 'jobs' ? { jobsAuthHeaders: true } : {}) };
            const addressOf = item => {
                try { return api.endpoint(item); } catch (_) { return item.url.trim(); }
            };
            const address = addressOf(profile);
            const match = address && profiles.find(item => item.protocol === protocol && addressOf(item) === address);
            if (!match) profiles.push(profile);
            else if (!match.key.trim()) match.key = profile.key;
            if (!keepSelection && legacy.station === 'custom') config.selectedId = (match || profile).id;
            return config;
        }
        function save() {
            try {
                const current = snapshot();
                if (window.RPLocalFiles) {
                    persistConfig(current);
                    pending = Promise.resolve();
                } else pending = pending.catch(() => {}).then(() => persistConfig(current));
            } catch (error) { pending = Promise.reject(error); }
            return pending.then(() => { api.error = ''; return true; }, error => {
                api.error = '生图接口未保存，请重试：' + error.message;
                return false;
            });
        }
        return api;
    }
    // 只接收完整的单行场景协议。普通 tag 中的 UC、分号、井号等均保留原样。
    const parseAutoImagePrompt = tag => {
        const scene = /^\s*Scene\s+Composition\s*[:：]([^;；\r\n]+)[;；]/i.exec(tag);
        if (!scene || !scene[1].trim()) return null;
        const slots = new Map();
        const negatives = [];
        for (const raw of tag.slice(scene[0].length).split(/[;；]/)) {
            const field = raw.trim();
            if (!field) continue;
            const global = /^(?:(?:global|scene)\s+)?(?:UC|negative\s+prompt)\s*[:：](.*)$/i.exec(field);
            if (global) {
                if (global[1].trim()) negatives.push(global[1].trim());
                continue;
            }
            const part = /^Character\s+([1-9]\d*)\s+(Prompt|UC|Negative\s+Prompt)\s*[:：](.*)$/i.exec(field);
            if (!part) return null;
            const number = Number(part[1]);
            const slot = slots.get(number) || {};
            slots.set(number, slot);
            const value = part[3].trim();
            if (part[2].toLowerCase() !== 'prompt') {
                if (slot.uc !== undefined) return null;
                slot.uc = value;
                continue;
            }
            if (slot.prompt !== undefined) return null;
            const grid = /\|\s*centers\s*[:：]\s*([A-E])([1-5])$/i.exec(value);
            slot.prompt = grid ? value.slice(0, grid.index).trim() : value;
            if (!slot.prompt || /\|\s*centers\s*[:：]/i.test(slot.prompt)) return null;
            if (grid) {
                const column = 'ABCDE'.indexOf(grid[1].toUpperCase());
                slot.center = { x: (column * 2 + 1) / 10, y: (Number(grid[2]) * 2 - 1) / 10 };
            }
        }
        if (!slots.size && !negatives.length) return null;
        // 负面词按编号配对，允许先写 UC，缺失的正向槽位不能错配到其他人。
        const characters = [];
        for (let number = 1; number <= slots.size; number++) {
            const slot = slots.get(number);
            if (!slot?.prompt) return null;
            characters.push(slot);
        }
        return { scene: scene[1].trim(), negatives, characters };
    };
    const applyAutoImagePrompt = (params, provider) => {
        const parsed = parseAutoImagePrompt(params.tag);
        if (!parsed) return;
        const { scene, negatives, characters } = parsed;
        const model = params.model || 'nai-diffusion-4-5-full';
        const hasSlots = provider.protocol === 'novelai' && /nai-diffusion-[45]/.test(model)
            && characters.length > 0 && characters.length <= (/nai-diffusion-5/.test(model) ? 22 : 6);
        if (provider.customNegativesOnly === true) {
            for (const character of characters) character.uc = '';
        } else if (provider.protocol !== 'openai') {
            // Jobs 和旧版 NAI 只有一组负面词。
            if (!hasSlots) negatives.push(...characters.map(character => character.uc));
            params.negative = [params.negative, ...negatives].filter(Boolean).join(', ');
        }
        params.tag = scene;
        if (hasSlots) params.characters = characters;
        else params.tag = [scene, ...characters.map(character => character.prompt)].join(', ');
    };
    const generateNovelImage = async (provider, params, signal) => {
        const minimal = String(params.minimal || '') === '1';
        const characters = Array.isArray(params.characters) ? params.characters : [];
        const tag = minimal && characters.length
            ? [params.tag, ...characters.map(character => character.prompt)].join(', ') : params.tag;
        // Match the STA1N jobs adapter: artist preset first and normalize typed line breaks.
        const input = [params.artist, tag]
            .map(part => String(part ?? '').replace(/\\n/g, '\n').trim())
            .filter(Boolean).join('\n');
        const size = params.size;
        let [width, height] = /横/.test(size) ? [1216, 832] : /方/.test(size) ? [1024, 1024] : [832, 1216];
        const dimensions = /^(\d+)[x×](\d+)$/i.exec(size || '');
        if (dimensions) [width, height] = dimensions.slice(1).map(Number);
        else if (/^[24]K/i.test(size || '')) { const factor = Number(size[0]); width *= factor; height *= factor; }
        const model = params.model || 'nai-diffusion-4-5-full';
        const seed = params.seed !== '' && params.seed != null && Number(params.seed) >= 0
            ? Math.floor(Number(params.seed)) : crypto.getRandomValues(new Uint32Array(1))[0];
        // 站点对 medium / curated 这类模型锁死了 sampler、steps、noise_schedule：
        // 只要带上这些字段就报「不支持修改」。这种情况改成只发必需字段，其余交给站点默认值。
        const parameters = minimal ? { width, height, n_samples: 1, seed } : {
            params_version: 3, width, height, n_samples: 1, seed,
            steps: Number(params.steps) || 28, scale: Number(params.scale) || 6, cfg_rescale: Number(params.cfg) || 0,
            sampler: params.sampler || 'k_dpmpp_2m_sde', noise_schedule: params.noise_schedule || 'karras',
            negative_prompt: params.negative || '', sm: String(params.sm) === 'true', sm_dyn: String(params.sm_dyn) === 'true',
            dynamic_thresholding: String(params.decrisper) === 'true',
            ucPreset: 0, qualityToggle: false, add_original_image: false, legacy: false, legacy_v3_extend: false,
            prefer_brownian: true, deliberate_euler_ancestral_bug: false, controlnet_strength: 1, uncond_scale: 1,
            reference_image_multiple: [], reference_information_extracted_multiple: [], reference_strength_multiple: []
        };
        if (!minimal && /nai-diffusion-[45]/.test(model)) {
            parameters.v4_prompt = { caption: { base_caption: input, char_captions: [] }, use_coords: false, use_order: true };
            parameters.v4_negative_prompt = { caption: { base_caption: parameters.negative_prompt, char_captions: [] } };
            if (characters.length) {
                if (/nai-diffusion-5/.test(model)) parameters.params_version = 4;
                parameters.v4_prompt.use_coords = characters.some(character => character.center);
                parameters.v4_negative_prompt.legacy_uc = false;
                for (const character of characters) {
                    const centers = [character.center || { x: 0.5, y: 0.5 }];
                    parameters.v4_prompt.caption.char_captions.push({ char_caption: character.prompt, centers });
                    parameters.v4_negative_prompt.caption.char_captions.push({ char_caption: character.uc || '', centers });
                }
            }
        }
        const body = { action: 'generate', input, model, parameters };
        const complete = imageUrl => ({ imageUrl, generation: window.RPImageParameters?.request('novelai', body, provider.key.trim()) });
        const controller = new AbortController();
        const abort = () => controller.abort();
        if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
        signal?.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(abort, 180000);
        const limit = 32 * 1024 * 1024;
        try {
            const response = await (window.RPNativeNetwork?.fetch || window.fetch.bind(window))(provider.endpoint, {
                method: 'POST', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', Accept: 'application/zip, image/png, application/json',
                    ...(provider.key.trim() ? { Authorization: 'Bearer ' + provider.key.trim() } : {}) },
                body: JSON.stringify(body)
            }, { ...window.RPNativeContext?.(), kind: 'image', label: 'NovelAI 生图' });
            const reader = response.body?.getReader(), chunks = [];
            let bytes = 0;
            if (reader) {
                try {
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        bytes += value.byteLength;
                        if (bytes > limit) throw new Error('生图响应超过 32 MB，请降低输出尺寸');
                        chunks.push(value);
                    }
                } finally { await reader.cancel().catch(() => {}); }
            } else chunks.push(await response.arrayBuffer());
            let blob = new Blob(chunks, { type: response.headers.get('content-type')?.split(';')[0] || '' });
            if (blob.size > limit) throw new Error('生图响应超过 32 MB，请降低输出尺寸');
            const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
            if (response.ok && (signature[0] === 80 && signature[1] === 75)) {
                const zip = await window.JSZip.loadAsync(blob);
                const image = Object.values(zip.files).find(file => !file.dir && /\.(png|jpe?g|webp)$/i.test(file.name));
                if (!image) throw new Error('生图接口返回的 ZIP 中没有图片');
                if (image._data.uncompressedSize > limit) throw new Error('解压后的图片超过 32 MB，请降低输出尺寸');
                blob = new Blob([await image.async('uint8array')], {
                    type: /\.jpe?g$/i.test(image.name) ? 'image/jpeg' : /\.webp$/i.test(image.name) ? 'image/webp' : 'image/png'
                });
            } else if (!response.ok || !blob.type.startsWith('image/')) {
                let payload;
                const raw = await blob.text(), { describeInvalidResponse, formatApiErrorMessage } = window.RPHubUtils;
                try { payload = JSON.parse(raw); }
                catch (_) { throw new Error(response.ok ? describeInvalidResponse(raw, response.status) : formatApiErrorMessage(response.status, raw.slice(0, 2000))); }
                if (!response.ok) throw new Error(formatApiErrorMessage(response.status, payload.error?.message || payload.error || payload.detail || payload.message || '').slice(0, 400));
                const image = payload.data?.[0] || payload.images?.[0] || payload;
                if (image.url) return complete(new URL(image.url, provider.endpoint).href);
                const base64 = typeof image === 'string' ? image : image.b64_json || image.image;
                if (!base64) throw new Error('生图接口未返回图片，请检查接口格式和模型');
                return complete(base64.startsWith('data:image/') ? base64 : 'data:image/png;base64,' + base64);
            }
            return await new Promise((resolve, reject) => {
                const file = new FileReader(); file.onload = () => resolve(complete(file.result)); file.onerror = () => reject(file.error);
                file.readAsDataURL(blob);
            });
        } catch (error) {
            if (controller.signal.aborted && !signal?.aborted) throw new Error('生图请求超时，请稍后重试');
            if (error?.name === 'TypeError') throw new Error(window.RPHubUtils.describeNetworkError({ url: provider.endpoint, nativeReason: error.nativeReason }));
            throw error;
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
        }
    };
    window.RPImageProviders = Object.freeze({ create, applyAutoImagePrompt, generateNovelImage, validateConfig, persistConfig });
})();
