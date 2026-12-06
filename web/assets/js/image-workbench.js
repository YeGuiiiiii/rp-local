/* RP-local 生图台：独立页面。自己的密钥与地址，不读写设置里的生图接口。 */
(function () {
    'use strict';

    const STYLE_ID = 'rpwb-theme';
    const HOST_SELECTOR = '[data-workbench-host]';
    const STA1N_BASE = 'https://nai.sta1n.cn';
    const DEFAULTS = {
        negative: '{bad anatomy},{bad hands},{extra fingers},low quality,worst quality,blurry,watermark,signature,text'
    };

    let host = null;
    let busy = false;
    let previews = [];
    let observer = null;

    const bridge = () => window.RPImageWorkbenchBridge || null;
    const $ = sel => (host ? host.querySelector(sel) : null);
    const esc = text => String(text == null ? '' : text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const STYLE = `
.rpwb{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--c-text,#1b1b23);background:var(--c-surface,#fff)}
.rpwb-head{flex:none;padding:14px 16px 0;border-bottom:1px solid var(--c-border,rgba(127,127,127,.18))}
.rpwb-title{margin:0 0 10px;font-size:16px;font-weight:800}
.rpwb-stations{display:flex;gap:6px;flex-wrap:wrap}
.rpwb-station{border:1px solid var(--c-border,rgba(127,127,127,.26));background:transparent;color:var(--c-text-2,#565667);
  border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
.rpwb-station[aria-pressed="true"]{background:rgb(var(--primary-600,70 89 226)/.12);border-color:rgb(var(--primary-600,70 89 226)/.45);color:rgb(var(--primary-600,70 89 226))}
.rpwb-station small{font-weight:500;opacity:.7;margin-left:4px}
.rpwb-tabs{display:flex;gap:4px;overflow-x:auto;padding-bottom:10px}
.rpwb-tab{flex:none;border:0;background:transparent;color:var(--c-text-2,#565667);border-radius:9px;
  padding:6px 12px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}
.rpwb-tab[aria-selected="true"]{background:rgb(var(--primary-600,70 89 226)/.1);color:rgb(var(--primary-600,70 89 226))}
.rpwb-body{flex:1;min-height:0;overflow-y:auto;padding:14px 16px 24px;display:flex;flex-direction:column;gap:12px}
.rpwb-page{display:none;flex-direction:column;gap:12px}
.rpwb-page.is-active{display:flex}
.rpwb-label{display:block;font-size:12px;font-weight:700;color:var(--c-text-2,#565667);margin-bottom:6px}
.rpwb textarea,.rpwb input[type="text"],.rpwb input[type="password"],.rpwb select{width:100%;box-sizing:border-box;
  border:1px solid var(--c-border,rgba(127,127,127,.26));border-radius:11px;
  background:var(--c-raised,rgba(127,127,127,.06));color:inherit;padding:9px 11px;font-size:13px;font-family:inherit;outline:none}
.rpwb textarea{resize:vertical;line-height:1.5}
.rpwb textarea:focus,.rpwb input:focus,.rpwb select:focus{border-color:rgb(var(--primary-600,70 89 226)/.6)}
.rpwb textarea[readonly]{opacity:.85}
.rpwb-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.rpwb-actions{display:flex;gap:8px;flex-wrap:wrap}
.rpwb-btn{flex:1;min-width:104px;border:1px solid var(--c-border,rgba(127,127,127,.26));border-radius:11px;
  background:var(--c-surface,#fff);color:inherit;padding:10px 12px;font-size:13px;font-weight:700;cursor:pointer}
.rpwb-btn:disabled{opacity:.5;cursor:default}
.rpwb-btn.is-primary{background:rgb(var(--primary-600,70 89 226));border-color:transparent;color:#fff}
.rpwb-btn.is-slim{flex:0 0 auto;min-width:0;padding:7px 10px;font-size:12px}
.rpwb-note{font-size:11.5px;line-height:1.6;color:var(--c-text-2,#565667);margin:0}
.rpwb-status{font-size:12px;line-height:1.5;color:var(--c-text-2,#565667);min-height:18px;margin:0}
.rpwb-status.is-error{color:#d8455f}
.rpwb-status.is-success{color:#2fae6d}
.rpwb-preview{display:none;flex-direction:column;gap:10px}
.rpwb-preview.is-shown{display:flex}
.rpwb-shots{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rpwb-shots.is-single{grid-template-columns:1fr}
.rpwb-shots img{width:100%;border-radius:10px;display:block;background:rgba(127,127,127,.08)}
.rpwb-slider{display:flex;flex-direction:column;gap:4px}
.rpwb-slider-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:var(--c-text-2,#565667)}
.rpwb-slider input[type="range"]{width:100%;accent-color:rgb(var(--primary-600,70 89 226))}
.rpwb-chips{display:flex;gap:6px;flex-wrap:wrap}
.rpwb-chip{border:1px solid var(--c-border,rgba(127,127,127,.26));background:transparent;color:var(--c-text-2,#565667);
  border-radius:10px;padding:5px 12px;font-size:12px;font-weight:700;cursor:pointer;min-width:32px}
.rpwb-chip[aria-pressed="true"]{background:rgb(var(--primary-600,70 89 226)/.12);border-color:rgb(var(--primary-600,70 89 226)/.45);color:rgb(var(--primary-600,70 89 226))}
.rpwb-badge{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;border-radius:999px;padding:3px 9px}
.rpwb-badge.ok{background:rgba(47,174,109,.12);color:#2fae6d}
.rpwb-badge.warn{background:rgba(216,69,95,.12);color:#d8455f}
.rpwb-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
`;

    const HTML = () => `
<div class="rpwb">
  <div class="rpwb-head">
    <h2 class="rpwb-title">生图台</h2>
    <div class="rpwb-tabs" role="tablist">
      <button type="button" class="rpwb-tab" role="tab" data-rpwb-tab="compose" aria-selected="true">生图</button>
      <button type="button" class="rpwb-tab" role="tab" data-rpwb-tab="params" aria-selected="false">参数</button>
      <button type="button" class="rpwb-tab" role="tab" data-rpwb-tab="connection" aria-selected="false">连接</button>
    </div>
  </div>
  <div class="rpwb-body">
    <section class="rpwb-page is-active" data-rpwb-page="compose">
      <div class="rpwb-grid">
        <div><label class="rpwb-label" for="rpwb-style">画风</label><select id="rpwb-style"></select></div>
        <div><label class="rpwb-label" for="rpwb-size">尺寸</label><select id="rpwb-size"></select></div>
      </div>
      <div><label class="rpwb-label" for="rpwb-model">生图版本</label><select id="rpwb-model"></select></div>
      <div>
        <label class="rpwb-label" for="rpwb-prompt">正面提示词</label>
        <textarea id="rpwb-prompt" rows="5" maxlength="8000" placeholder="写中文或英文都行。例：雨后的青石巷，暖黄灯火映在积水里，少女撑伞回望"></textarea>
      </div>
      <div>
        <label class="rpwb-label" for="rpwb-negative">负面提示词</label>
        <textarea id="rpwb-negative" rows="3" spellcheck="false"></textarea>
      </div>
      <div class="rpwb-row">
        <div>
          <span class="rpwb-label" style="margin-bottom:4px">组数</span>
          <div class="rpwb-chips" data-rpwb-counts role="group" aria-label="生成组数"></div>
        </div>
        <button type="button" class="rpwb-btn is-slim" data-rpwb-embed disabled>复制嵌入代码</button>
      </div>
      <div class="rpwb-actions">
        <button type="button" class="rpwb-btn is-primary" data-rpwb-generate>生成图片</button>
      </div>
      <p class="rpwb-status" data-rpwb-status role="status" aria-live="polite"></p>
      <div class="rpwb-preview" data-rpwb-preview>
        <div class="rpwb-shots is-single" data-rpwb-shots></div>
        <div class="rpwb-actions">
          <button type="button" class="rpwb-btn" data-rpwb-insert disabled>插入聊天（不发送）</button>
          <button type="button" class="rpwb-btn" data-rpwb-download disabled>下载原图</button>
        </div>
      </div>
    </section>

    <section class="rpwb-page" data-rpwb-page="params">
      <p class="rpwb-note">下面四项与角色卡生图共用同一份参数，改了立即影响下一次出图；画师前缀随「画风」自动带入；选「自定义」时下面这栏可自己改。</p>
      <div class="rpwb-grid">
        <div class="rpwb-slider" data-rpwb-slider="steps">
          <div class="rpwb-slider-head"><span>步数</span><span data-rpwb-num="steps"></span></div>
          <input type="range" min="1" max="50" step="1">
        </div>
        <div class="rpwb-slider" data-rpwb-slider="scale">
          <div class="rpwb-slider-head"><span>CFG SCALE</span><span data-rpwb-num="scale"></span></div>
          <input type="range" min="1" max="20" step="0.5">
        </div>
        <div class="rpwb-slider" data-rpwb-slider="cfg">
          <div class="rpwb-slider-head"><span>CFG RESCALE</span><span data-rpwb-num="cfg"></span></div>
          <input type="range" min="0" max="1" step="0.1">
        </div>
      </div>
      <div class="rpwb-grid">
        <div><label class="rpwb-label" for="rpwb-sampler">采样器</label><select id="rpwb-sampler"></select></div>
        <div><label class="rpwb-label" for="rpwb-noise">噪声调度</label><select id="rpwb-noise"></select></div>
      </div>
      <div>
        <label class="rpwb-label" for="rpwb-artist">画师 / 质量前缀</label>
        <textarea id="rpwb-artist" rows="4" placeholder="非自定义画风用内置前缀；选「自定义」后可直接编辑"></textarea>
      </div>
    </section>

    <section class="rpwb-page" data-rpwb-page="connection">
      <p class="rpwb-note">生图台用自己的密钥与地址，和「设置 → 生图设置」完全隔离，两边互不影响。</p>
      <div class="rpwb-stations" role="group" aria-label="生图站"></div>
      <div data-rpwb-sta1n>
        <label class="rpwb-label" for="rpwb-sta1n-key">Sta1n 生图站密钥</label>
        <input id="rpwb-sta1n-key" type="password" autocomplete="new-password" placeholder="nai.sta1n.cn 的密钥">
      </div>
      <div data-rpwb-custom hidden>
        <div style="margin-bottom:10px"><label class="rpwb-label" for="rpwb-custom-url">接口地址</label>
          <input id="rpwb-custom-url" type="text" placeholder="https://你的中转站" autocomplete="off"></div>
        <div><label class="rpwb-label" for="rpwb-custom-key">接口密钥</label>
          <input id="rpwb-custom-key" type="password" autocomplete="new-password" placeholder="此接口的密钥"></div>
      </div>
      <div class="rpwb-row">
        <div><span class="rpwb-label" style="margin-bottom:4px">当前配置</span>
          <span class="rpwb-badge" data-rpwb-key-badge></span>
        </div>
        <button type="button" class="rpwb-btn is-slim" data-rpwb-save>保存</button>
      </div>
      <p class="rpwb-note" data-rpwb-conn-note></p>
    </section>
  </div>
</div>`;

    function injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = STYLE;
        (document.head || document.documentElement).appendChild(style);
    }

    function setStatus(text, kind) {
        const el = $('[data-rpwb-status]');
        if (!el) return;
        el.textContent = text || '';
        el.classList.toggle('is-error', kind === 'error');
        el.classList.toggle('is-success', kind === 'success');
    }

    function spec(name, fallback) {
        const b = bridge();
        const s = b && b.imageGenParamSpec ? b.imageGenParamSpec[name] : null;
        return s && s.def !== undefined ? s.def : fallback;
    }

    /* 生图台自己的配置：只从 settings.workbenchImage 读，绝不碰 imageApi / imageGenKey。 */
    function config() {
        const b = bridge();
        const wb = (b && b.workbenchImage ? b.workbenchImage() : {}) || {};
        const station = wb.station === 'custom' ? 'custom' : 'sta1n';
        const url = station === 'custom' ? String(wb.customUrl || '') : STA1N_BASE;
        const key = station === 'custom' ? String(wb.customKey || '') : String(wb.sta1nKey || '');
        return { station, url: url.replace(/\/+$/, ''), key };
    }

    function renderStations() {
        const box = $('.rpwb-stations');
        if (!box) return;
        const cur = config();
        const items = [
            { id: 'sta1n', name: 'Sta1n 生图站', hint: 'nai.sta1n.cn' },
            { id: 'custom', name: '自定义接口', hint: '自己填地址' }
        ];
        box.innerHTML = items.map(item => '<button type="button" class="rpwb-station" data-rpwb-station="' + item.id + '" '
            + 'aria-pressed="' + (item.id === cur.station ? 'true' : 'false') + '">'
            + item.name + '<small>' + esc(item.hint) + '</small></button>').join('');
    }

    function renderCounts() {
        const box = $('[data-rpwb-counts]');
        const b = bridge();
        if (!box || !b) return;
        const current = Number(b.state().settings.imageGenCount) || 1;
        const options = [1, 2, 4];
        const list = options.includes(current) ? options : options.concat(current);
        box.innerHTML = list.map(n => '<button type="button" class="rpwb-chip" data-rpwb-count="' + n + '" aria-pressed="'
            + (n === current ? 'true' : 'false') + '">' + n + '</button>').join('');
    }

    function syncAll() {
        const b = bridge();
        if (!b) return;
        const st = b.state();
        const cur = config();

        const model = $('#rpwb-model'), size = $('#rpwb-size'), style = $('#rpwb-style');
        if (model && !model.options.length && b.modelOptions) {
            model.innerHTML = (b.modelOptions() || []).map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
        }
        if (model) model.value = String(st.settings.imageModel || '');
        if (size && !size.options.length && b.sizeOptions) {
            size.innerHTML = (b.sizeOptions() || []).map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
        }
        if (style && !style.options.length && b.styleOptions) {
            style.innerHTML = (b.styleOptions() || []).map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
        }
        if (size) size.value = String(st.settings.imageSize || '');
        if (style) style.value = String(st.settings.imageStyle || '');

        const artist = $('#rpwb-artist');
        if (artist) {
            const custom = String(st.settings.imageStyle || '') === 'custom';
            artist.readOnly = !custom;
            artist.title = custom ? '' : '该画风的前缀是内置的，选「自定义」后可编辑。';
            // 正在输入时别覆盖：syncAll 在切页签、换画风时也会跑。
            if (document.activeElement !== artist) {
                artist.value = String(b.imageStyleArtists(st.settings.imageStyle, st.settings.customImageArtists) || '');
            }
        }

        const params = st.imageGenParams || {};
        ['steps', 'scale', 'cfg'].forEach(name => {
            const box = $('[data-rpwb-slider="' + name + '"]');
            if (!box) return;
            const range = box.querySelector('input[type="range"]');
            const num = box.querySelector('[data-rpwb-num="' + name + '"]');
            const value = params[name] !== undefined && params[name] !== '' ? params[name] : spec(name, range.min);
            range.value = String(value);
            num.textContent = String(value);
        });

        const sampler = $('#rpwb-sampler'), noise = $('#rpwb-noise');
        if (sampler && !sampler.options.length && b.samplerOptions) {
            sampler.innerHTML = (b.samplerOptions || []).map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
        }
        if (noise && !noise.options.length && b.noiseOptions) {
            noise.innerHTML = (b.noiseOptions || []).map(o => '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>').join('');
        }
        if (sampler) sampler.value = String(params.sampler || 'k_dpmpp_2m_sde');
        if (noise) noise.value = String(params.noise_schedule || 'karras');

        const neg = $('#rpwb-negative');
        if (neg && !neg.value) neg.value = DEFAULTS.negative;

        const wb = b.workbenchImage ? b.workbenchImage() : {};
        const sta1nBox = $('[data-rpwb-sta1n]'), customBox = $('[data-rpwb-custom]');
        const sta1nKey = $('#rpwb-sta1n-key'), customUrl = $('#rpwb-custom-url'), customKey = $('#rpwb-custom-key');
        if (sta1nBox) sta1nBox.hidden = cur.station !== 'sta1n';
        if (customBox) customBox.hidden = cur.station !== 'custom';
        if (sta1nKey && !sta1nKey.value) sta1nKey.value = String(wb.sta1nKey || '');
        if (customUrl && !customUrl.value) customUrl.value = String(wb.customUrl || '');
        if (customKey && !customKey.value) customKey.value = String(wb.customKey || '');

        const badge = $('[data-rpwb-key-badge]');
        if (badge) {
            const ready = !!(cur.url && cur.key);
            badge.className = 'rpwb-badge ' + (ready ? 'ok' : 'warn');
            badge.textContent = ready ? '已配置' : (cur.station === 'custom' ? '缺地址或密钥' : '缺密钥');
        }
        const conn = $('[data-rpwb-conn-note]');
        if (conn) conn.textContent = cur.station === 'custom' && cur.url && !/^https?:\/\//i.test(cur.url)
            ? '地址要写完整的 http(s):// 开头。' : '';

        renderStations();
        renderCounts();
    }

    function clearPreview() {
        previews = [];
        const wrap = $('[data-rpwb-preview]');
        if (wrap) wrap.classList.remove('is-shown');
        const shots = $('[data-rpwb-shots]');
        if (shots) shots.innerHTML = '';
        ['[data-rpwb-insert]', '[data-rpwb-download]', '[data-rpwb-embed]'].forEach(sel => {
            const el = $(sel);
            if (el) el.disabled = true;
        });
    }

    function showPreviews(items) {
        previews = items;
        const wrap = $('[data-rpwb-preview]');
        const shots = $('[data-rpwb-shots]');
        if (!wrap || !shots) return;
        shots.classList.toggle('is-single', items.length <= 1);
        shots.innerHTML = items.map(item => '<img alt="生图预览" src="' + item.url + '">').join('');
        wrap.classList.add('is-shown');
        $('[data-rpwb-insert]').disabled = false;
        $('[data-rpwb-download]').disabled = false;
        $('[data-rpwb-embed]').disabled = false;
    }

    function buildParams(prompt) {
        const b = bridge();
        const st = b.state();
        const params = st.imageGenParams || {};
        return {
            tag: prompt,
            model: String(st.settings.imageModel || 'nai-diffusion-4-5-full'),
            artist: String(b.imageStyleArtists(st.settings.imageStyle, st.settings.customImageArtists) || ''),
            size: String(st.settings.imageSize || '竖图'),
            negative: String(($('#rpwb-negative') && $('#rpwb-negative').value.trim()) || DEFAULTS.negative),
            steps: Number(params.steps) || 28,
            scale: Number(params.scale) || 6,
            cfg: Number(params.cfg) || 0,
            sampler: String(params.sampler || 'k_dpmpp_2m_sde'),
            noise_schedule: String(params.noise_schedule || 'karras'),
            nocache: '0'
        };
    }

    /* 自己走站点原生协议：提交任务 → 轮询 → 取图。不经过宿主的 imageApi，因此与设置彻底隔离。 */
    async function generateOne(cfg, params) {
        const submit = await fetch(cfg.url + '/api/jobs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(params)
        });
        if (!submit.ok) throw new Error('提交任务失败（HTTP ' + submit.status + '）');
        let job = await submit.json();
        if (!job || !job.id) throw new Error('接口没有返回任务号');
        let failures = 0;
        while (job.status !== 'done' && job.status !== 'failed') {
            await new Promise(resolve => setTimeout(resolve, 300));
            try {
                const poll = await fetch(cfg.url + '/api/jobs/' + encodeURIComponent(job.id) + '?token=' + encodeURIComponent(cfg.key));
                if (!poll.ok) { if (++failures >= 5) throw new Error('轮询失败（HTTP ' + poll.status + '）'); continue; }
                job = await poll.json();
                failures = 0;
            } catch (error) {
                if (++failures >= 5) throw error;
            }
        }
        if (job.status !== 'done') throw new Error(job.error || job.message || '生成失败');
        const imageUrl = job.imageUrl || (cfg.url + '/api/jobs/' + encodeURIComponent(job.id) + '/content?token=' + encodeURIComponent(cfg.key));
        const image = await fetch(imageUrl);
        if (!image.ok) throw new Error('取图失败（HTTP ' + image.status + '）');
        return { blob: await image.blob(), requestUrl: imageUrl };
    }

    async function generate() {
        if (busy) return;
        const b = bridge();
        if (!b) return;
        const prompt = String(($('#rpwb-prompt') && $('#rpwb-prompt').value) || '').trim();
        if (!prompt) { setStatus('先写正面提示词。', 'error'); return; }
        const cfg = config();
        if (!cfg.url) { setStatus('先在「连接」里填接口地址。', 'error'); switchTab('connection'); return; }
        if (!cfg.key) { setStatus('先在「连接」里填密钥。', 'error'); switchTab('connection'); return; }
        if (!/^https?:\/\//i.test(cfg.url)) { setStatus('接口地址要带 http(s)://', 'error'); switchTab('connection'); return; }

        const count = Math.max(1, Number(b.state().settings.imageGenCount) || 1);
        busy = true;
        const btn = $('[data-rpwb-generate]');
        btn.disabled = true;
        clearPreview();
        try {
            const items = [];
            for (let i = 0; i < count; i++) {
                setStatus(count > 1 ? '正在生成第 ' + (i + 1) + ' / ' + count + ' 张…' : '正在生成图片…');
                const params = buildParams(prompt);
                if (i > 0) { params.nocache = '1'; params.v = String(Date.now()) + '-' + i; }
                const item = await generateOne(cfg, params);
                items.push({ blob: item.blob, url: URL.createObjectURL(item.blob), requestUrl: item.requestUrl });
            }
            showPreviews(items);
            setStatus('生成完成，共 ' + items.length + ' 张。', 'success');
        } catch (error) {
            setStatus(error && error.message ? error.message : '生成失败', 'error');
        } finally {
            busy = false;
            btn.disabled = false;
        }
    }

    async function insertToChat() {
        if (!previews.length) return;
        const b = bridge();
        if (!b) return;
        const btn = $('[data-rpwb-insert]');
        btn.disabled = true;
        try {
            const files = previews.map((item, i) => {
                const type = item.blob.type || 'image/png';
                const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : 'png';
                return new File([item.blob], '生图台-' + Date.now() + '-' + (i + 1) + '.' + ext, { type });
            });
            await b.attachChatImage({ target: { files, value: '' } });
            setStatus('已加入聊天输入框（' + files.length + ' 张，未发送）。', 'success');
        } catch (error) {
            setStatus(error && error.message ? error.message : '插入失败', 'error');
            btn.disabled = false;
        }
    }

    // [rphub 2.9.186] 不再用 a[download]：WebView 里对 blob / 跨域地址静默失效。
    // 预览里本来就留着 blob，直接交给 cardUtils.downloadBlob —— 原生走 saveFile，浏览器走下载器。
    async function download() {
        if (!previews.length) return;
        const utils = window.RPHubCardUtils;
        const native = !!(window.AndroidBridge && window.AndroidBridge.isNativeApp && window.AndroidBridge.isNativeApp());
        for (let i = 0; i < previews.length; i++) {
            const item = previews[i];
            const type = item.blob.type || 'image/png';
            const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : 'png';
            const name = '生图台-' + Date.now() + (previews.length > 1 ? '-' + (i + 1) : '') + '.' + ext;
            if (utils && utils.downloadBlob) {
                const receipt = await utils.downloadBlob(item.blob, name);
                if (receipt && receipt.channel === 'native' && receipt.ok === false) {
                    setStatus('保存失败：' + (receipt.error || '未知原因'), 'error');
                    return;
                }
            } else {
                const a = document.createElement('a');
                a.href = item.url;
                a.download = name;
                document.body.appendChild(a);
                a.click();
                a.remove();
            }
        }
        setStatus(native ? '已保存，路径见系统提示（下载/RP本地版/导出文件）。' : '已交给浏览器下载。', 'success');
    }

    async function copyEmbed() {
        if (!previews.length) return;
        const code = previews.map(item => '<img src="' + item.requestUrl + '" alt="gen">').join('\n');
        try {
            await navigator.clipboard.writeText(code);
            setStatus('已复制 <img> 标签。地址里不含密钥，对方用自己的密钥才能打开。', 'success');
        } catch (error) {
            setStatus('复制失败：' + (error && error.message ? error.message : error), 'error');
        }
    }

    function saveConfig() {
        const b = bridge();
        if (!b || !b.setWorkbenchImage) return;
        b.setWorkbenchImage({
            station: (($('.rpwb-stations [aria-pressed="true"]') || {}).dataset || {}).rpwbStation || config().station,
            sta1nKey: ($('#rpwb-sta1n-key') || {}).value || '',
            customUrl: ($('#rpwb-custom-url') || {}).value || '',
            customKey: ($('#rpwb-custom-key') || {}).value || ''
        });
        syncAll();
        setStatus('已保存。生图台与设置里的生图接口互不影响。', 'success');
    }

    function switchTab(id) {
        if (!host) return;
        host.querySelectorAll('[data-rpwb-tab]').forEach(tab => {
            tab.setAttribute('aria-selected', tab.getAttribute('data-rpwb-tab') === id ? 'true' : 'false');
        });
        host.querySelectorAll('[data-rpwb-page]').forEach(page => {
            page.classList.toggle('is-active', page.getAttribute('data-rpwb-page') === id);
        });
        if (id !== 'compose') syncAll();
    }

    function bind() {
        host.addEventListener('click', event => {
            const t = event.target;
            const tab = t.closest && t.closest('[data-rpwb-tab]');
            if (tab) { switchTab(tab.getAttribute('data-rpwb-tab')); return; }
            const station = t.closest && t.closest('[data-rpwb-station]');
            if (station) {
                const id = station.getAttribute('data-rpwb-station');
                const b = bridge();
                if (b && b.setWorkbenchImage) {
                    b.setWorkbenchImage({ station: id });
                    syncAll();
                }
                return;
            }
            const chip = t.closest && t.closest('[data-rpwb-count]');
            if (chip) {
                const b = bridge();
                if (b) b.setCount(Number(chip.getAttribute('data-rpwb-count')) || 1);
                renderCounts();
                return;
            }
            if (t.closest && t.closest('[data-rpwb-generate]')) { generate(); return; }
            if (t.closest && t.closest('[data-rpwb-insert]')) { insertToChat(); return; }
            if (t.closest && t.closest('[data-rpwb-download]')) { download(); return; }
            if (t.closest && t.closest('[data-rpwb-embed]')) { copyEmbed(); return; }
            if (t.closest && t.closest('[data-rpwb-save]')) { saveConfig(); return; }
        });

        ['steps', 'scale', 'cfg'].forEach(name => {
            const box = $('[data-rpwb-slider="' + name + '"]');
            if (!box) return;
            const range = box.querySelector('input[type="range"]');
            const num = box.querySelector('[data-rpwb-num="' + name + '"]');
            range.addEventListener('input', () => {
                num.textContent = range.value;
                try { bridge().setImageGenParam(name, range.value); } catch (e) {}
            });
        });
        const sampler = $('#rpwb-sampler');
        if (sampler) sampler.addEventListener('change', () => { try { bridge().setImageGenParam('sampler', sampler.value); } catch (e) {} });
        const noise = $('#rpwb-noise');
        if (noise) noise.addEventListener('change', () => { try { bridge().setImageGenParam('noise_schedule', noise.value); } catch (e) {} });

        const style = $('#rpwb-style');
        if (style) style.addEventListener('change', () => { try { bridge().setStyle(style.value); } catch (e) {} syncAll(); });
        const size = $('#rpwb-size');
        if (size) size.addEventListener('change', () => { try { bridge().setSize(size.value); } catch (e) {} });
        const artistInput = $('#rpwb-artist');
        if (artistInput) artistInput.addEventListener('input', () => {
            const b = bridge();
            if (!b || !b.setCustomArtists) return;
            if (String(b.state().settings.imageStyle || '') !== 'custom') return;
            b.setCustomArtists(artistInput.value);
        });
        const model = $('#rpwb-model');
        if (model) model.addEventListener('change', () => {
            try { bridge().setModel(model.value); } catch (e) {}
            // 换版本后画风列表会变（V5 不支持 r18 / lolita25d / anime），这里重建一遍
            const style = $('#rpwb-style');
            if (style) style.innerHTML = '';
            syncAll();
        });
    }

    function attach() {
        const target = document.querySelector(HOST_SELECTOR);
        if (!target || target === host) return;
        host = target;
        host.innerHTML = HTML();
        bind();
        syncAll();
        clearPreview();
        setStatus('');
    }

    function watchHost() {
        if (observer || !document.body) return;
        observer = new MutationObserver(() => {
            if (document.querySelector(HOST_SELECTOR)) attach();
            else if (host && !document.contains(host)) host = null;
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    function mount() {
        if (!bridge()) return;
        injectStyle();
        watchHost();
        attach();
    }

    function open() {
        const b = bridge();
        if (!b) return;
        const px = b.state();
        if (px && px.currentView !== 'image-workbench' && b.navigate) {
            try { b.navigate('image-workbench'); } catch (e) {}
        }
    }

    window.RPImageWorkbench = { mount, open, attach };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
})();
