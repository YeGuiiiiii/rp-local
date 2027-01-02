(function () {
    'use strict';
    const { ref, computed, onMounted, onBeforeUnmount, watch, h, nextTick } = Vue;
    const ClockFace = {
        props: { time: String, stacked: Boolean },
        template: `<span v-if="stacked" class="cb-clock-text cb-clock-stack" aria-hidden="true">
            <span>{{ time.slice(0, 2) }}</span><span>{{ time.slice(3) }}</span>
        </span><span v-else class="cb-clock-text" aria-hidden="true">{{ time }}</span>`
    };
    const PageClock = {
        components: { ClockFace },
        props: { ball: Object, disabled: Boolean },
        template: `<div class="cb-root cb-clock-float" :class="['cb-shape-' + ball.shape, {'cb-drag': ball.dragging}]"
            :style="{ left: ball.x + 'px', top: ball.y + 'px' }" :inert="disabled">
            <div role="timer" class="cb-handle" :aria-label="'当前时间 ' + ball.clockText"
                @pointerdown="ball.down" @pointermove="ball.move" @pointerup="ball.up" @pointercancel="ball.up"
                @lostpointercapture="ball.up">
                <clock-face :time="ball.clockText" :stacked="ball.shape === 'clock-vertical'"></clock-face>
            </div>
        </div>`
    };
    const ChatArtistPicker = {
        props: { groups: { type: Array, required: true } },
        emits: ['close', 'select'],
        setup(props) {
            const dialog = ref(null);
            const current = computed(() => props.groups.flatMap(group => group.options).find(option => option.active)?.label);
            onMounted(() => dialog.value.showModal());
            onBeforeUnmount(() => dialog.value?.close());
            return { dialog, current };
        },
        template: `<dialog ref="dialog" class="cb-artist-dialog" aria-label="切换画师串"
            @cancel.prevent="$emit('close')" @click.self="$emit('close')">
          <header class="cb-artist-head">
            <div><strong>切换画师串</strong><small v-if="current" :title="current">当前：{{ current }}</small></div>
            <button class="cb-artist-close" type="button" autofocus @click="$emit('close')">关闭</button>
          </header>
          <div class="cb-artist-list">
            <section v-for="group in groups" :key="group.label" :aria-label="group.label">
              <h3>{{ group.label }}</h3>
              <button v-for="option in group.options" :key="option.id" class="cb-artist-option" type="button"
                :aria-pressed="option.active" @click="$emit('select', option)">
                <span>{{ option.label }}</span><span v-if="option.active" aria-hidden="true">✓</span>
              </button>
            </section>
          </div>
        </dialog>`
    };
    const ChatFloorPicker = {
        props: { floor: { type: Object, required: true }, total: { type: Number, required: true } },
        setup() {
            const dialog = ref(null);
            const frame = ref(null);
            const id = Vue.useId();
            const viewport = window.visualViewport;
            const updateViewport = () => {
                if (!frame.value || !viewport) return;
                frame.value.style.setProperty('--chat-picker-height', viewport.height + 'px');
                frame.value.style.setProperty('--chat-picker-top', viewport.offsetTop + 'px');
            };
            onMounted(() => {
                updateViewport();
                viewport?.addEventListener('resize', updateViewport);
                viewport?.addEventListener('scroll', updateViewport);
                dialog.value.showModal();
            });
            onBeforeUnmount(() => {
                viewport?.removeEventListener('resize', updateViewport);
                viewport?.removeEventListener('scroll', updateViewport);
                dialog.value?.close();
            });
            return { dialog, frame, id };
        },
        template: `<dialog ref="dialog" class="cf-floor-dialog" :aria-labelledby="id + '-title'"
            @cancel.prevent="floor.closePanel()" @click.self="floor.closePanel()">
            <div ref="frame" class="cf-floor-frame" @click.self="floor.closePanel()">
                <section class="cf-floor-sheet">
                    <header class="cf-floor-head">
                        <div><h2 :id="id + '-title'">定位楼层</h2><p>共 {{ total }} 楼</p></div>
                        <button class="cf-floor-close" type="button" aria-label="关闭定位楼层" autofocus @click="floor.closePanel()">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
                        </button>
                    </header>
                    <form class="cf-floor-form" @submit.prevent="floor.submit()">
                        <label :for="id + '-number'">目标楼层</label>
                        <div class="cf-floor-row">
                            <input :id="id + '-number'" type="text" inputmode="numeric" autocomplete="off"
                                class="cf-floor-input" v-model="floor.input" :placeholder="'1–' + total"
                                :aria-invalid="floor.invalidInput || undefined" :aria-describedby="id + '-hint'">
                            <button type="submit" class="chat-reading-primary cf-floor-go" :disabled="!floor.validFloor">跳转</button>
                        </div>
                        <input type="range" class="cf-floor-range" :min="1" :max="total" :value="floor.clamped"
                            :disabled="total < 2" @input="floor.setInput($event.target.value)" aria-label="滑动选择楼层"
                            :aria-valuetext="'第 ' + floor.clamped + ' 楼，共 ' + total + ' 楼'">
                    </form>
                    <div class="cf-floor-preview" :id="id + '-hint'" :class="{'has-error': floor.invalidInput}">
                        <template v-if="floor.preview">
                            <strong>第 {{ floor.preview.floor }} 楼<span> · {{ floor.preview.who }}</span></strong>
                            <p>{{ floor.preview.text }}</p>
                        </template>
                        <p v-else>请输入 1 到 {{ total }} 之间的楼层号。</p>
                    </div>
                    <div class="cf-floor-quick" role="group" aria-label="快速定位">
                        <button type="button" class="cf-floor-end" @click="floor.jump(1)">首楼</button>
                        <div class="cf-floor-steps" role="group" aria-label="调整目标楼层">
                            <button type="button" aria-label="目标减 10 楼" :disabled="floor.clamped === 1" @click="floor.step(-10)">−10 楼</button>
                            <button type="button" aria-label="目标加 10 楼" :disabled="floor.clamped === total" @click="floor.step(10)">+10 楼</button>
                        </div>
                        <button type="button" class="cf-floor-end" @click="floor.jump(total)">最新楼</button>
                    </div>
                </section>
            </div>
        </dialog>`
    };
    const ChatFloorReader = {
        props: { floor: { type: Object, required: true }, total: { type: Number, required: true } },
        template: `<nav class="cf-nav cf-floor-nav" aria-label="历史楼层导航">
            <button type="button" class="cf-floor-target" @click="floor.openPanel($event)"
                :aria-label="'重新定位，当前目标第 ' + (floor.pos + 1) + ' 楼，共 ' + total + ' 楼'">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h9M5 18h5m5-1 2 2 4-4"/></svg>
                <span>第 {{ floor.pos + 1 }} 楼</span>
            </button>
            <div class="cf-floor-nav-steps" role="group" aria-label="按十楼翻阅">
                <button type="button" aria-label="前翻 10 楼" :disabled="floor.pos <= 0" @click="floor.jump(Math.max(1, floor.pos + 1 - 10))">−10</button>
                <button type="button" aria-label="后翻 10 楼" :disabled="floor.pos >= total - 1" @click="floor.jump(Math.min(total, floor.pos + 1 + 10))">+10</button>
            </div>
            <button class="cf-bottom" type="button" @click="floor.exitWindow()">回到最新</button>
        </nav>`
    };
    const ChatMessageEditor = {
        props: { floor: { type: Number, required: true }, height: Number, modelValue: String },
        emits: ['update:modelValue', 'focus', 'cancel', 'save'],
        setup(props, { emit }) {
            const content = computed({ get: () => props.modelValue, set: value => emit('update:modelValue', value) });
            return { fieldId: Vue.useId(), content };
        },
        template: `<div class="chat-message-editor">
            <div class="chat-edit-head">
                <label :for="fieldId">编辑第 {{ floor }} 楼</label>
                <div class="chat-edit-actions">
                    <button type="button" @click="$emit('cancel')">取消</button>
                    <button type="button" class="chat-reading-primary" @click="$emit('save')">保存</button>
                </div>
            </div>
            <textarea :id="fieldId" v-model="content" :style="{ height: (height || 160) + 'px' }"
                class="chat-edit-field custom-scrollbar" placeholder="编辑消息..."
                @focus="$emit('focus', $event)"></textarea>
        </div>`
    };
    const ReplyNotificationSetting = {
        setup() {
            const status = ref(null);
            const helpId = Vue.useId();
            const supportsBanner = computed(() => typeof status.value?.banner === 'boolean' &&
                typeof window.RPReplyNotifications?.setReplyNotificationBanner === 'function');
            const stateEvent = 'rplocal-reply-notifications-change';
            const refresh = () => {
                try {
                    const bridge = window.RPReplyNotifications;
                    if (!bridge?.getReplyNotificationState || !bridge.setReplyNotificationsEnabled ||
                        !bridge.openReplyNotificationSettings) {
                        status.value = null;
                        return;
                    }
                    const value = JSON.parse(bridge.getReplyNotificationState());
                    status.value = typeof value?.enabled === 'boolean' && ['ready', 'permission', 'blocked'].includes(value.access)
                        ? value : null;
                } catch { status.value = null; }
            };
            const setEnabled = enabled => {
                try { window.RPReplyNotifications?.setReplyNotificationsEnabled(enabled); }
                finally { refresh(); }
            };
            const toggle = event => {
                try { setEnabled(event.target.checked); }
                finally { event.target.checked = status.value?.enabled === true; }
            };
            const toggleBanner = event => {
                try { window.RPReplyNotifications?.setReplyNotificationBanner(event.target.checked); }
                finally { refresh(); event.target.checked = status.value?.banner === true; }
            };
            const openSettings = () => {
                try { window.RPReplyNotifications?.openReplyNotificationSettings(); }
                finally { refresh(); }
            };
            const openChannel = () => {
                try { window.RPReplyNotifications?.openReplyNotificationChannelSettings?.(); }
                finally { refresh(); }
            };
            onMounted(() => {
                window.addEventListener(stateEvent, refresh);
                window.addEventListener('focus', refresh);
                document.addEventListener('visibilitychange', refresh);
                refresh();
            });
            onBeforeUnmount(() => {
                window.removeEventListener(stateEvent, refresh);
                window.removeEventListener('focus', refresh);
                document.removeEventListener('visibilitychange', refresh);
            });
            return { status, helpId, supportsBanner, toggle, toggleBanner, setEnabled, openSettings, openChannel };
        },
        template: `<div v-if="status" class="reply-notification-setting">
          <label class="settings-toggle-row group">
            <span>后台回复提醒<small :id="helpId">切出应用后，回复生成并保存完成时提醒。不显示聊天内容。</small></span>
            <span class="relative inline-flex flex-none">
              <input class="settings-toggle-input sr-only" type="checkbox" role="switch" aria-label="后台回复提醒"
                :aria-describedby="helpId" :checked="status.enabled" @change="toggle">
              <span class="settings-toggle" aria-hidden="true"></span>
            </span>
          </label>
          <label v-if="status.enabled && supportsBanner" class="settings-toggle-row group">
            <span>顶部横幅<small :id="helpId + '-banner'">关闭后，回复提醒只显示在通知栏。</small></span>
            <span class="relative inline-flex flex-none">
              <input class="settings-toggle-input sr-only" type="checkbox" role="switch" aria-label="顶部横幅"
                :aria-describedby="helpId + '-banner'" :checked="status.banner" @change="toggleBanner">
              <span class="settings-toggle" aria-hidden="true"></span>
            </span>
          </label>
          <div v-if="status.enabled && status.access !== 'ready'" class="flex flex-wrap items-center justify-between gap-2 px-4 pb-2">
            <small role="status">{{status.access === 'permission' ? '需要允许系统通知。' : '系统已关闭此通知。'}}</small>
            <button v-if="status.access === 'permission'" type="button" @click="setEnabled(true)">允许通知</button>
            <button v-else type="button" @click="openSettings">打开系统通知设置</button>
          </div>
          <div v-else-if="status.enabled && supportsBanner && status.banner" class="flex flex-wrap items-center justify-between gap-2 px-4 pb-2">
            <small>横幅也受安卓通知设置控制。</small>
            <button type="button" @click="openChannel">系统横幅设置</button>
          </div>
        </div>`
    };
    const ImageArtistEditor = {
        props: { items: Array, active: Object, expanded: Boolean },
        emits: ['update:expanded', 'add', 'select', 'remove', 'preview'],
        template: `<div class="custom-artist-editor-container rounded-2xl border border-gray-200/80 bg-white/60 dark:bg-gray-800/60 shadow-sm backdrop-blur-sm overflow-hidden transition-all">
          <button type="button" @click="$emit('update:expanded', !expanded)" :aria-expanded="expanded"
              class="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-gray-50/50 dark:hover:bg-gray-700/50 active:scale-[0.99] transition-all">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <span class="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-gradient-to-br from-indigo-500 to-primary-600 text-white shadow-sm shadow-primary-500/20 flex-shrink-0">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"></path>
                      </svg>
                  </span>
                  <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                          <span class="block text-xs font-bold text-gray-700 dark:text-gray-200">自定义画师串管理</span>
                          <span class="px-1.5 py-0.2 rounded-full text-[10px] font-semibold bg-primary-50 text-primary-600 border border-primary-100/80">{{ items.length }}</span>
                      </div>
                      <span class="mt-0.5 block truncate text-[11px] text-gray-400 dark:text-gray-400">使用中：<b class="font-medium text-gray-600 dark:text-gray-300">{{ active.name || active.artists || '（未填写）' }}</b></span>
                  </div>
              </div>
              <svg class="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200" :class="{ 'rotate-180': expanded }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
              </svg>
          </button>
          <div v-if="expanded"
              class="border-t border-gray-100 dark:border-gray-700/60 bg-gradient-to-b from-gray-50/50 to-white/80 dark:from-gray-800/80 dark:to-gray-900/60 p-3 space-y-2.5 max-h-96 overflow-y-auto custom-scrollbar">
              <div v-for="(customArtistEntry, customArtistIdx) in items"
                  :key="'rphub-custom-artist-' + customArtistIdx"
                  :class="['rounded-xl border p-3 shadow-sm transition-all space-y-2', customArtistEntry.selected ? 'bg-primary-50/40 dark:bg-primary-950/20 border-primary-300 dark:border-primary-700/80 ring-1 ring-primary-400/30' : 'bg-white/90 dark:bg-gray-800/90 border-gray-200/70 dark:border-gray-700 hover:border-gray-300']">
                  <div class="flex items-center justify-between gap-2">
                      <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left group cursor-pointer"
                          @click="$emit('select', customArtistIdx)" :aria-pressed="customArtistEntry.selected">
                          <span :class="['flex-none w-4 h-4 rounded-full border flex items-center justify-center transition-all', customArtistEntry.selected ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-transparent group-hover:border-primary-400']">
                              <span v-if="customArtistEntry.selected" class="w-1.5 h-1.5 rounded-full bg-white"></span>
                          </span>
                          <span :class="['truncate text-xs font-bold transition-colors', customArtistEntry.selected ? 'text-primary-700 dark:text-primary-300' : 'text-gray-700 dark:text-gray-300 group-hover:text-primary-600']">
                              {{ customArtistEntry.name || ('画师串 ' + (customArtistIdx + 1)) }}
                          </span>
                          <span v-if="customArtistEntry.selected" class="flex-shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-primary-600 text-white shadow-2xs">
                              生效中
                          </span>
                      </button>
                      <div class="flex flex-none items-center gap-1.5">
                          <button type="button"
                              class="inline-flex items-center gap-1 rounded-lg border border-gray-200/80 bg-white/80 px-2 py-1 text-[11px] font-bold text-gray-600 hover:bg-gray-50 active:scale-95 transition-all shadow-2xs"
                              @click.stop="$emit('preview', customArtistIdx)" title="查看画风示例" aria-label="查看画风示例">
                              <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M4 5h16v14H4zM4 15l4.5-4.5L13 15l2.5-2.5L20 17"></path><circle cx="9" cy="9" r="1.5"></circle></svg>
                              预览
                          </button>
                          <button v-if="items.length > 1" type="button"
                              class="rounded-lg border border-red-200/80 bg-red-50/80 hover:bg-red-100 text-red-600 px-2 py-1 text-[11px] font-bold active:scale-95 transition-all shadow-2xs"
                              @click="$emit('remove', customArtistIdx)">删除</button>
                      </div>
                  </div>
                  <input type="text" v-model="customArtistEntry.name" aria-label="画师串名称" class="settings-control !py-1.5 !text-xs !bg-white/90 dark:!bg-gray-700/80" placeholder="条目备注名称（如：厚涂水彩 / 赛博朋克）">
                  <textarea v-model="customArtistEntry.artists" aria-label="正面画师串" rows="2"
                      class="settings-control resize-y custom-scrollbar !text-xs !bg-white/90 dark:!bg-gray-700/80 leading-relaxed font-mono"
                      :placeholder="'正面画师串（用英文逗号分隔，如：artgerm, wlop, greg rutkowski）'"></textarea>
                  <textarea v-model="customArtistEntry.negative" aria-label="画师串负面词" rows="2"
                      class="settings-control resize-y custom-scrollbar !text-xs !bg-white/90 dark:!bg-gray-700/80 leading-relaxed font-mono"
                      :placeholder="'该画师串绑定的专属负面词（选填，例如：worst quality, low quality）'"></textarea>
              </div>
              <button type="button"
                  class="w-full py-2 px-3 rounded-xl border border-dashed border-primary-300 dark:border-primary-700/80 bg-primary-50/60 hover:bg-primary-50 dark:bg-primary-950/20 text-xs font-bold text-primary-600 dark:text-primary-400 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                  @click="$emit('add')">
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                  + 添加新画师串
              </button>
          </div>
      </div>`
    };
    const ImageWorldbookPicker = {
        props: { books: { type: Object, required: true } },
        setup(props) {
            const expanded = ref(false);
            const form = ref('');
            const draft = ref('');
            const nameField = ref(null);
            const page = ref(1);
            const pageSize = 20;
            const enabledCount = computed(() => props.books.entries.reduce((sum, entry) => sum + Number(entry.enabled !== false), 0));
            const pageCount = computed(() => Math.max(1, Math.ceil(props.books.entries.length / pageSize)));
            const rows = computed(() => {
                const offset = (page.value - 1) * pageSize;
                return props.books.entries.slice(offset, offset + pageSize).map((entry, index) => ({
                    entry, index: offset + index, name: entry.comment || ('条目 ' + (offset + index + 1))
                }));
            });
            watch(() => props.books.selectedId, () => {
                page.value = 1;
                form.value = '';
            });
            watch(pageCount, pages => { if (page.value > pages) page.value = pages; });
            const startForm = mode => {
                form.value = mode;
                draft.value = mode === 'rename' ? props.books.current.name : '';
                nextTick(() => nameField.value?.focus());
            };
            const saveName = async () => {
                const name = draft.value.trim();
                if (!name || !form.value) return;
                const saved = form.value === 'rename' ? await props.books.rename(name) : await props.books.create(name);
                if (saved !== false) form.value = '';
            };
            return { expanded, form, draft, nameField, page, pageCount, enabledCount, rows, startForm, saveName };
        },
        template: `<section class="image-worldbook-picker" aria-label="生图世界书">
          <div class="image-book-row">
            <strong class="settings-subheading">生图世界书</strong>
            <span v-if="books.current" class="image-book-count">已启用 {{ enabledCount }}/{{ books.entries.length }} 条</span>
            <label class="image-book-switch">自动生图
              <input class="settings-toggle-input sr-only" type="checkbox" role="switch" aria-label="自动生图"
                :checked="books.enabled" @change="books.toggle()">
              <span class="settings-toggle settings-toggle--compact"></span>
            </label>
          </div>
          <div class="image-book-row">
            <select class="image-book-field" aria-label="生图世界书组" :value="books.selectedId" @change="books.select($event.target.value)">
              <option value="">内置自动生图</option>
              <option v-for="group in books.groups" :key="group.id" :value="group.id">{{ group.name }}</option>
            </select>
            <label class="settings-action image-book-import">导入
              <input type="file" aria-label="导入生图世界书" accept=".json,application/json" @change="books.importFile($event)">
            </label>
            <button type="button" class="settings-action" :aria-expanded="expanded" @click="expanded = !expanded">
              {{ expanded ? '收起' : '管理' }}<shell-icon name="ChevronDown"/>
            </button>
          </div>
          <p v-if="books.current || expanded">所有角色共用当前组。选用自定义组后，生图规则和张数由组内条目决定。</p>
          <div v-if="expanded" class="image-book-manager">
            <p>开启自动生图后，已启用的条目按各自的条件触发。请让模型按 <code>image###提示词###</code> 格式输出。</p>
            <p v-if="!books.current">内置规则可在世界书列表中编辑「自动生图」条目。</p>
            <form v-if="form" class="image-book-row" @submit.prevent="saveName">
              <input ref="nameField" class="image-book-field" type="text" aria-label="生图世界书组名" placeholder="输入组名"
                v-model="draft" required @keydown.esc.stop="form = ''">
              <button type="submit" class="settings-action" :disabled="!draft.trim()">保存</button>
              <button type="button" class="settings-action" @click="form = ''">取消</button>
            </form>
            <div v-else class="image-book-row image-book-actions">
              <button type="button" class="settings-action" @click="startForm('create')">新建组</button>
              <template v-if="books.current">
                <button type="button" class="settings-action" @click="startForm('rename')">重命名</button>
                <button type="button" class="settings-action image-book-delete" @click="books.remove()">删除组</button>
              </template>
            </div>
            <template v-if="books.current">
              <div class="image-book-row image-book-entries">
                <strong>组内条目</strong>
                <button type="button" class="settings-action" @click="books.edit()">新增条目</button>
              </div>
              <p v-if="!books.entries.length">此组为空，添加条目后即可使用。</p>
              <div v-if="pageCount > 1" class="image-book-row image-book-pager">
                <button type="button" class="settings-action" :disabled="page === 1" @click="page--">上一页</button>
                <span aria-live="polite">{{ page }} / {{ pageCount }}</span>
                <button type="button" class="settings-action" :disabled="page === pageCount" @click="page++">下一页</button>
              </div>
              <ul v-if="rows.length" :key="books.selectedId + ':' + page" class="image-book-list custom-scrollbar">
                <li v-for="row in rows" :key="row.index" class="image-book-row">
                  <button type="button" class="image-book-entry" :aria-label="'编辑 ' + row.name" @click="books.edit(row.index)">
                    <span>{{ row.name }}</span>
                    <small>{{ row.entry.constant ? '常驻' : row.entry.useRegex ? '正则匹配' : '关键词匹配' }}</small>
                  </button>
                  <label class="image-book-switch">
                    <input type="checkbox" role="switch" class="settings-toggle-input sr-only" :aria-label="'启用 ' + row.name"
                      :checked="row.entry.enabled !== false" @change="books.setEntryEnabled(row.index, $event.target.checked)">
                    <span class="settings-toggle settings-toggle--compact"></span>
                  </label>
                  <button type="button" class="settings-icon-button" :aria-label="'编辑条目 ' + row.name" title="编辑条目" @click="books.edit(row.index)"><shell-icon name="Pencil"/></button>
                  <button type="button" class="settings-icon-button image-book-delete" :aria-label="'删除条目 ' + row.name" title="删除条目" @click="books.removeEntry(row.index)"><shell-icon name="Trash2"/></button>
                </li>
              </ul>
            </template>
          </div>
        </section>`
    };
    const ImageProviderSettings = {
        props: { api: Object },
        emits: ['remove'],
        setup: () => ({ fieldId: Vue.useId(),
            sizes: ['', '1024x1024', '832x1216', '1216x832', '1024x1536', '1536x1024', 'auto'] }),
        template: `<div class="mb-4">
          <label class="settings-label" :for="'image-provider-' + fieldId">生图接口</label>
          <div class="flex items-center gap-2">
            <select :id="'image-provider-' + fieldId" class="settings-control min-w-0 flex-1" :value="api.selectedId" :disabled="!api.ready" @change="$event.target.value === '__add_image_provider__' ? api.add() : api.select($event.target.value)">
              <option v-for="item in api.profiles" :key="item.id" :value="item.id">{{item.name}}</option>
              <option value="__add_image_provider__" :disabled="!api.ready">＋ 新增生图接口…</option>
            </select>
            <!-- [rphub 2.9.142] 去掉右侧的加号：新增入口挪进下拉列表末尾。 -->
            <!--   直接删掉按钮会让人没法新建接口，所以保留能力、只换位置。 -->
            <button v-if="api.selectedId !== 'builtin'" type="button" class="settings-icon-button" aria-label="删除生图接口" title="删除生图接口" @click="$emit('remove')"><shell-icon name="Trash2"/></button>
          </div>
          <div v-if="api.selectedId !== 'builtin'" class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <label class="min-w-0"><span class="settings-label">接口名称</span>
              <input class="settings-control" aria-label="接口名称" :value="api.current.name" @input="api.update('name', $event.target.value)"></label>
            <label class="min-w-0"><span class="settings-label">接口格式</span>
              <select class="settings-control" aria-label="接口格式" :value="api.current.protocol" @change="api.update('protocol', $event.target.value)">
                <option value="openai">OpenAI 兼容</option><option value="novelai">NovelAI 兼容</option><option value="jobs">原站任务格式</option>
              </select></label>
            <label class="min-w-0 md:col-span-2"><span class="settings-label">API 地址</span>
              <input type="url" class="settings-control" aria-label="生图 API 地址" :placeholder="api.current.protocol === 'jobs' ? 'https://example.com' : api.current.protocol === 'novelai' ? 'https://example.com/ai/generate-image' : 'https://example.com/v1/images/generations'" autocomplete="off" autocapitalize="none" spellcheck="false" :value="api.current.url" @input="api.update('url', $event.target.value)"></label>
            <template v-if="api.current.protocol === 'openai'">
              <label v-if="api.nativeAvailable" class="flex items-start gap-2 md:col-span-2">
                <input type="checkbox" role="switch" class="mt-1" aria-label="生图安卓原生连接"
                    :checked="api.current.nativeConnection === true" @change="api.update('nativeConnection', $event.target.checked)">
                <span><span class="settings-label">安卓原生连接</span><small class="block text-gray-500">适合网页无法连接的 HTTPS 站点，当前站点的模型列表和生图都使用此连接。</small></span>
              </label>
              <div class="min-w-0">
                <label class="settings-label" :for="'image-model-' + fieldId">生图模型</label>
                <div class="flex items-center gap-2">
                  <input :id="'image-model-' + fieldId" class="settings-control min-w-0 flex-1" aria-label="生图模型" placeholder="模型名称" :value="api.current.model" @input="api.update('model', $event.target.value)">
                  <button type="button" class="settings-icon-button" aria-label="读取生图模型列表" title="读取生图模型列表" :disabled="api.modelsLoading || !api.current.url.trim()" @click="api.fetchModels()"><shell-icon name="RefreshCw"/></button>
                </div>
                <select v-if="api.models.length" class="settings-control mt-2" aria-label="可用生图模型" :value="api.models.includes(api.current.model) ? api.current.model : ''" @change="$event.target.value && api.update('model', $event.target.value)">
                  <option value="" disabled>选择模型</option><option v-for="model in api.models" :key="model" :value="model">{{model}}</option>
                </select>
                <p v-if="api.modelsLoading || api.modelsError" class="mt-2 text-sm text-gray-500" role="status">{{api.modelsLoading ? '正在读取模型…' : api.modelsError}}</p>
              </div>
              <div class="min-w-0">
                <label class="settings-label" :for="'image-size-' + fieldId">输出尺寸</label>
                <select class="settings-control mb-2" aria-label="常用输出尺寸" :value="sizes.includes(api.current.size) ? api.current.size : 'custom'" @change="api.update('size', $event.target.value)">
                  <option v-if="!sizes.includes(api.current.size)" value="custom" disabled>自定义尺寸</option>
                  <option v-for="size in sizes" :key="size" :value="size">{{size || '服务端默认'}}</option>
                </select>
                <input :id="'image-size-' + fieldId" class="settings-control" aria-label="输出尺寸" placeholder="服务端默认" :value="api.current.size" @input="api.update('size', $event.target.value)">
              </div>
            </template>
          </div>
          <label v-if="api.ready && api.current.protocol !== 'openai'" class="settings-toggle-row mt-4">
            <span class="min-w-0">仅发送自定义负面词
              <small :id="'image-custom-negatives-help-' + fieldId" class="mt-0.5 block text-xs text-gray-500">使用「生图风格」里的自定义负面词。</small>
            </span>
            <span class="relative inline-flex flex-none">
              <input type="checkbox" role="switch" aria-label="仅发送自定义负面词" class="settings-toggle-input sr-only"
                :aria-describedby="'image-custom-negatives-help-' + fieldId" :checked="api.current.customNegativesOnly === true"
                @change="api.update('customNegativesOnly', $event.target.checked)">
              <span class="settings-toggle" aria-hidden="true"></span>
            </span>
          </label>
          <p v-if="api.error" class="mt-2 text-sm text-red-600" role="alert">{{api.error}}</p>
        </div>`
    };
    const useCardNight = () => {
        const cardNightEnabled = ref(window.RPCardNight.enabled), cardNightMode = ref(window.RPCardNight.mode);
        const sync = () => { cardNightEnabled.value = window.RPCardNight.enabled; cardNightMode.value = window.RPCardNight.mode; };
        window.addEventListener('rp-card-night-change', sync);
        onBeforeUnmount(() => window.removeEventListener('rp-card-night-change', sync));
        return { cardNightEnabled, cardNightMode,
            setCardNightEnabled: event => window.RPCardNight.setEnabled(event.target.checked),
            setCardNightMode: event => window.RPCardNight.setMode(event.target.value) };
    };
    const CardNightSelect = {
        props: { disabled: Boolean },
        setup: useCardNight,
        template: `<label class="shell-form-row shell-card-night"><span>当前卡片夜间显示</span>
          <select aria-label="当前卡片夜间显示" :value="cardNightMode" :disabled="disabled" @change="setCardNightMode">
            <option value="follow">跟随外观</option><option value="auto">自动变暗</option><option value="original">保留原色</option>
          </select>
        </label>`
    };
    const useThemePack = () => {
        const selected = ref(window.RPThemePacks.current);
        const night = ref(window.RPThemePacks.mode === 'night');
        const ink = ref(window.RPThemePacks.ink);
        const layout = ref(window.RPThemePacks.layout);
        const preferredLayout = ref(window.RPThemePacks.preferredLayout);
        const sync = () => {
            selected.value = window.RPThemePacks.current;
            night.value = window.RPThemePacks.mode === 'night';
            ink.value = window.RPThemePacks.ink;
            layout.value = window.RPThemePacks.layout;
            preferredLayout.value = window.RPThemePacks.preferredLayout;
        };
        window.addEventListener('rp-ui-theme-change', sync);
        onBeforeUnmount(() => window.removeEventListener('rp-ui-theme-change', sync));
        return { selected, night, ink, layout, preferredLayout, packs: window.RPThemePacks.catalog,
            layouts: window.RPThemePacks.layouts,
            layoutLocked: computed(() => { selected.value; return window.RPThemePacks.layoutLocked; }),
            mascots: computed(() => { selected.value; return window.RPThemePacks.mascots; }),
            variant: computed(() => { selected.value; night.value; return window.RPThemePacks.variant(); }),
            announcementArt: computed(() => { selected.value; night.value;
                return window.RPThemePacks.variant().announcement || window.RPThemePacks.asset('welcome'); }),
            toggleDayNight: () => window.RPThemePacks.toggleMode(),
            preview: pack => {
                if (!pack.inks) return pack.variants[night.value ? 'night' : 'day'].preview;
                const color = pack.inks.find(option => option.id === ink.value) || pack.inks[0];
                return night.value ? { background: color.night, accent: color.nightAccent }
                    : { background: color.day, accent: color.accent };
            } };
    };
    const ThemeMascot = {
        props: { pose: { type: String, default: 'welcome' }, alt: { type: String, default: '陈玥' } },
        setup(props) {
            const skin = ref(document.documentElement.dataset.uiPack + ':' + document.documentElement.dataset.uiSkin);
            const sync = () => { skin.value = document.documentElement.dataset.uiPack + ':' + document.documentElement.dataset.uiSkin; };
            window.addEventListener('rp-ui-theme-change', sync);
            onBeforeUnmount(() => window.removeEventListener('rp-ui-theme-change', sync));
            return { source: computed(() => { skin.value; return window.RPThemePacks.asset(props.pose); }) };
        },
        template: `<img v-if="source" :src="source" :alt="alt" data-rphub-no-save>`
    };
    const PokeMascot = {
        components: { ThemeMascot },
        props: { pose: { type: String, default: 'welcome' }, context: String, active: { type: Boolean, default: true } },
        setup(props) {
            const { mascots } = useThemePack();
            const target = ref(null), speech = ref(''), emotion = ref(''), position = ref({});
            let timer, animation, anchor;
            const clear = () => {
                clearTimeout(timer);
                speech.value = ''; emotion.value = '';
                animation?.cancel();
            };
            const say = response => {
                if (!response || !props.active || !mascots.value || !target.value) return;
                clear();
                const bounds = target.value.getBoundingClientRect();
                anchor = { x: bounds.x, y: bounds.y };
                const width = Math.min(240, innerWidth - 24);
                position.value = {
                    width: width + 'px',
                    left: Math.max(12, Math.min(innerWidth - width - 12, bounds.x + bounds.width / 2 - width / 2)) + 'px',
                    ...(bounds.top >= 80 ? { bottom: innerHeight - bounds.top + 6 + 'px' } : { top: bounds.bottom + 6 + 'px' })
                };
                speech.value = response.text; emotion.value = response.emotion;
                timer = setTimeout(clear, 1500);
            };
            const poke = () => {
                if (!mascots.value) return;
                say(window.RPMascotDialogue.poke(props.context));
                if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    animation = target.value.querySelector('img').animate([
                        { transform: 'translateY(0)' }, { transform: 'translateY(-9px)', offset: .35 },
                        { transform: 'translateY(2px)', offset: .72 }, { transform: 'translateY(0)' }
                    ], { duration: 340, easing: 'ease-out' });
                }
            };
            const greet = () => {
                if (mascots.value && props.context === 'characters' && props.active && window.__rpDataReady && !document.querySelector('.entry-transition')
                    && ![...document.querySelectorAll('[role="dialog"]')].some(el => el.getClientRects().length)) {
                    say(window.RPMascotDialogue.greeting());
                }
            };
            const hidden = () => { if (document.hidden) clear(); };
            const scroll = () => {
                if (!speech.value) return;
                const bounds = target.value?.getBoundingClientRect();
                if (bounds && (bounds.x !== anchor.x || bounds.y !== anchor.y)) clear();
            };
            watch(() => props.active, active => { if (!active) clear(); else nextTick(greet); });
            watch(mascots, enabled => { if (!enabled) clear(); });
            onMounted(() => {
                greet();
                window.addEventListener('rp:startup-finished', greet);
                window.addEventListener('resize', clear);
                window.addEventListener('scroll', scroll, true);
                document.addEventListener('visibilitychange', hidden);
            });
            onBeforeUnmount(() => {
                clear();
                window.removeEventListener('rp:startup-finished', greet);
                window.removeEventListener('resize', clear);
                window.removeEventListener('scroll', scroll, true);
                document.removeEventListener('visibilitychange', hidden);
            });
            return { target, speech, emotion, position, poke, mascots };
        },
        template: `
          <button v-if="mascots" ref="target" type="button" class="yy-poke-mascot" aria-label="戳戳玥玥" title="戳戳玥玥" @click.stop="poke">
            <theme-mascot :pose="emotion ? 'poke-'+emotion : pose" alt=""></theme-mascot>
            <teleport to="body">
              <transition name="yy-speech">
                <p v-if="speech && active" class="yy-mascot-speech" role="status" aria-live="polite" :style="position">{{speech}}</p>
              </transition>
            </teleport>
          </button>`
    };
    function useDialogFocus(open, selector, initial = 'button:not(:disabled)') {
        let previous;
        watch(open, async value => {
            if (value) previous = document.activeElement;
            await nextTick();
            if (open() !== value) return;
            if (value) {
                document.querySelector(selector)?.querySelector(initial)?.focus({ preventScroll: true });
            } else if (previous?.isConnected) previous.focus({ preventScroll: true });
        });
        return event => {
            if (event.key !== 'Tab') return;
            const dialog = document.querySelector(selector);
            const buttons = [...(dialog?.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') || [])].filter(item => item.getClientRects().length);
            const first = buttons[0], last = buttons[buttons.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
    }
    const iconSkin = ref(document.documentElement.dataset.uiSkin);
    window.addEventListener('rp-ui-theme-change', () => { iconSkin.value = document.documentElement.dataset.uiSkin; });
    const Icon = {
        props: { name: String },
        render() {
            const engraving = iconSkin.value === 'dieqi' && window.RPDieqiIcons[this.name];
            const paths = engraving || window.RPShellIcons[this.name] || window.RPShellIcons.CircleHelp;
            return h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8,
                'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
                class: engraving ? 'shell-icon dieqi-engraving' : 'shell-icon' },
            paths.map(([tag, attrs]) => h(tag, attrs)));
        }
    };
    const ResourceBatchActions = {
        components: { Icon },
        props: { api: Object, label: String },
        template: `<div class="resource-batch-actions">
          <button type="button" class="settings-icon-button" :aria-label="(api.all?'全不选':'全选')+label" :title="api.all?'全不选':'全选'" :aria-pressed="api.all" :disabled="!api.total" @click="api.toggleAll()"><icon name="CheckCheck"/></button>
        </div>`
    };
    const ReturnChat = {
        components: { Icon },
        setup: () => ({ chatReturn: Vue.inject('chatReturn', null) }),
        template: `<button v-if="chatReturn?.available" type="button" class="chat-return-button"
          @click="chatReturn.go"><icon name="ArrowLeft"/><span>返回聊天</span></button>`
    };
    const MascotHeader = {
        components: { PokeMascot },
        props: { title: String, count: String, pose: { type: String, default: 'welcome' }, active: { type: Boolean, default: true } },
        template: `
          <header class="yy-page-header">
            <div class="yy-page-heading"><h1>{{title}}<span v-if="count" class="yy-heading-count">{{count}}</span></h1></div>
            <poke-mascot :pose="pose" :active="active" :context="({'设置':'settings','高级功能':'advanced','画廊':'gallery','关于与鸣谢':'about'})[title]" class="yy-page-mascot"></poke-mascot>
          </header>`
    };
    const Dock = {
        components: { Icon },
        props: { active: String, folded: Boolean, online: Boolean },
        emits: ['navigate', 'fold', 'online', 'close-online'],
        setup(props, { emit }) {
            const theme = useThemePack();
            const trigger = ref(null), highlighted = ref(''), origin = ref({ x: 0, y: 0 });
            const destinations = [
                { view: 'lighthouse', name: '灯塔', icon: 'Lighthouse', dx: -22, dy: -116 },
                { view: 'square', name: '万相广场', icon: 'Globe2', dx: -108, dy: -54 },
                { view: 'image-workbench', name: '生图台', icon: 'Image', dx: -112, dy: -143 },
                { view: 'character-workshops', name: '角色卡工坊', icon: 'NotebookPen', dx: -22, dy: -209 }
            ];
            const choices = computed(() => destinations.map(item => ({
                ...item,
                x: Math.max(40, Math.min(innerWidth - 40, origin.value.x + item.dx)),
                y: Math.max(40, Math.min(innerHeight - 64, origin.value.y + item.dy))
            })));
            let timer, pointer, held = false, suppressClick = false;
            const reset = () => {
                clearTimeout(timer);
                pointer = null; held = false; highlighted.value = '';
            };
            const close = () => { reset(); emit('close-online'); };
            const locate = () => {
                const rect = trigger.value?.getBoundingClientRect();
                if (rect) origin.value = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
            };
            const hit = event => choices.value.find(item => Math.hypot(event.clientX - item.x, event.clientY - item.y) <= 40)?.view || '';
            const press = event => {
                if (!event.isPrimary || event.button !== 0) return;
                reset(); suppressClick = false;
                pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
                timer = setTimeout(() => {
                    held = true; suppressClick = true;
                    locate(); emit('online');
                }, 360);
            };
            const move = event => {
                if (pointer?.id !== event.pointerId) return;
                if (held) highlighted.value = hit(event);
                else if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 12) {
                    clearTimeout(timer); suppressClick = true;
                }
            };
            const release = event => {
                if (pointer?.id !== event.pointerId) return;
                const destination = held && props.online ? hit(event) : '';
                const wasHeld = held;
                reset();
                if (destination) emit('navigate', destination);
                else if (wasHeld) emit('close-online');
            };
            const cancel = event => {
                if (pointer?.id !== event.pointerId) return;
                suppressClick = true; close();
            };
            const click = event => {
                if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
                locate(); emit('online');
            };
            const hidden = () => { if (document.hidden) close(); };
            watch(() => props.online, open => { if (open) locate(); else reset(); });
            watch(() => props.folded, folded => { if (folded) close(); });
            onMounted(() => {
                window.addEventListener('resize', close);
                window.addEventListener('blur', close);
                document.addEventListener('visibilitychange', hidden);
            });
            onBeforeUnmount(() => {
                reset();
                window.removeEventListener('resize', close);
                window.removeEventListener('blur', close);
                document.removeEventListener('visibilitychange', hidden);
            });
            const dockActive = computed(() => props.active === 'image-management' ? 'advanced' : props.active);
            return { trigger, highlighted, origin, choices, press, move, release, cancel, click, close, dockActive,
                hasNavigationArt: computed(() => !!theme.variant.value.navigation),
                nightNavigation: computed(() => theme.variant.value.navigationNightArt),
                navigation: view => theme.variant.value.navigation + view + '.webp',
                trapFocus: useDialogFocus(() => props.online, '#shell-online-wheel'), tabs: [
                { view: 'characters', name: '角色卡', icon: 'Users' },
                { view: 'advanced', name: '高级', icon: 'SlidersHorizontal' },
                { view: 'settings', name: '设置', icon: 'UserRound' }
            ] };
        },
        template: `
          <div class="shell-dock-wrap" :class="{'is-folded':folded}">
            <button type="button" class="shell-dock-fold" @click="$emit('fold',!folded)"
              :aria-label="folded?'展开底部快捷栏':'收起底部快捷栏'" :title="folded?'展开底部快捷栏':'收起底部快捷栏'">
              <icon :name="folded?'ChevronUp':'ChevronDown'"/>
            </button>
            <transition name="shell-dock-fold">
            <div v-if="!folded" class="shell-dock-row">
              <nav class="shell-dock" aria-label="主导航" :style="{'--dock-index':Math.max(0,tabs.findIndex(tab=>tab.view===dockActive)), '--dock-count':tabs.length}">
                <span class="shell-dock-indicator" aria-hidden="true"></span>
                <button v-for="tab in tabs" :key="tab.view" type="button"
                  :class="{'is-active':dockActive===tab.view}" :aria-current="active===tab.view?'page':dockActive===tab.view?'location':null"
                  :aria-label="tab.name" :title="tab.name" @click="$emit('navigate',tab.view)">
                  <img v-if="nightNavigation" :src="navigation(tab.view)" alt="" class="shell-dock-night-art" data-rphub-no-save>
                  <img v-else-if="hasNavigationArt" :src="navigation(tab.view)" alt="" class="shell-dock-art" data-rphub-no-save>
                  <icon :name="tab.icon" class="shell-dock-symbol"/><span>{{tab.name}}</span>
                </button>
              </nav>
              <button ref="trigger" type="button" class="shell-online-trigger" aria-label="在线入口" title="在线入口"
                :aria-expanded="online" aria-controls="shell-online-wheel" @click="click" @contextmenu.prevent
                @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="cancel" @lostpointercapture="cancel">
                <icon :name="online?'X':'Globe2'"/>
              </button>
            </div>
            </transition>
          </div>
          <teleport to="body">
            <transition name="shell-online">
            <div v-if="online" class="shell-online-mask" @keydown.esc.stop.prevent="close" @keydown="trapFocus">
              <section id="shell-online-wheel" class="shell-online-wheel" role="dialog" aria-modal="true" aria-label="在线入口">
                <div class="shell-online-dismiss" @click="close"></div>
                <button type="button" class="shell-wheel-close" aria-label="关闭在线入口" @click="close"
                  :style="{left:(origin.x-27)+'px',top:(origin.y-27)+'px'}"><icon name="X"/></button>
                <button v-for="item in choices" :key="item.view" type="button" class="shell-online-choice"
                  :class="{'is-target':highlighted===item.view}" :aria-label="item.name" :title="item.name"
                  :aria-haspopup="item.view==='character-workshops' ? 'dialog' : null"
                  :style="{left:(item.x-32)+'px',top:(item.y-32)+'px','--from-x':(origin.x-item.x)+'px','--from-y':(origin.y-item.y)+'px'}"
                  @click="$emit('navigate',item.view)">
                  <icon :name="item.icon"/><span>{{item.name}}</span>
                </button>
              </section>
            </div>
            </transition>
          </teleport>`
    };
    const WorkshopPicker = {
        components: { Icon },
        props: { show: Boolean },
        emits: ['close', 'select'],
        setup(props) {
            const dialog = ref(null);
            const choices = [
                { view: 'generator', label: '原版工坊', detail: '生成并导入角色卡', icon: 'Wand2' },
                { view: 'zilin', label: '紫临工坊', detail: '协作编写角色卡', icon: 'NotebookPen' }
            ];
            const sync = () => {
                if (props.show && !dialog.value.open) dialog.value.showModal();
                else if (!props.show && dialog.value.open) dialog.value.close();
            };
            watch(() => props.show, sync, { flush: 'post' });
            onMounted(sync);
            onBeforeUnmount(() => dialog.value?.close());
            return { dialog, choices, trapFocus: useDialogFocus(() => props.show, '.shell-workshop-picker') };
        },
        template: `
          <teleport to="body">
            <dialog ref="dialog" class="shell-workshop-picker" aria-labelledby="shell-workshop-title" data-rphub-no-save
              @cancel.prevent="$emit('close')" @click.self="$emit('close')" @keydown="trapFocus">
              <div class="shell-workshop-panel">
                <header class="shell-workshop-header">
                  <h2 id="shell-workshop-title">角色卡工坊</h2>
                  <button type="button" class="shell-icon-button" aria-label="关闭" @click="$emit('close')">
                    <icon name="X"/>
                  </button>
                </header>
                <div class="shell-workshop-choices">
                  <button v-for="item in choices" :key="item.view" type="button" class="shell-workshop-choice"
                    :aria-label="item.label" :aria-describedby="'workshop-description-' + item.view" @click="$emit('select',item.view)">
                    <icon :name="item.icon"/>
                    <strong>{{item.label}}</strong>
                    <small :id="'workshop-description-' + item.view">{{item.detail}}</small>
                  </button>
                </div>
              </div>
            </dialog>
          </teleport>`
    };
    const ChatMenu = {
        components: { Icon, PokeMascot },
        props: { show: Boolean, inChat: Boolean, name: String, editing: Boolean },
        emits: ['close', 'navigate', 'search', 'read', 'clear'],
        setup(props) {
            const theme = useThemePack();
            const panel = ref(null);
            watch(() => props.show, show => { if (!show && panel.value) panel.value.scrollTop = 0; });
            return {
                panel, mascots: theme.mascots, layout: theme.layout, night: theme.night, toggleDayNight: theme.toggleDayNight,
                version: window.RP_LOCAL_VERSION,
                trapFocus: useDialogFocus(() => props.show, '.shell-chat-menu', '.yy-menu-close'),
                items: [
                    { view: 'worldinfo', name: '世界书', label: '当前角色世界书', icon: 'BookOpen' },
                    { view: 'regex', name: '正则', label: '当前角色正则', icon: 'Code2' },
                    { view: 'uitemplates', name: 'UI 模板', label: '当前角色 UI', icon: 'PanelsTopLeft' },
                    { view: 'memory', name: '记忆系统', label: '记忆系统', icon: 'Brain' }
                ]
            };
        },
        template: `
          <teleport to="body">
            <div v-if="inChat || show" v-show="show" class="shell-menu-mask" @click.self="$emit('close')" @keydown.esc.stop.prevent="$emit('close')" @keydown="trapFocus">
              <section ref="panel" id="shell-chat-menu" class="shell-chat-menu" role="dialog" aria-modal="true" aria-label="聊天菜单">
                <header class="yy-menu-header">
                  <div><small>{{mascots?'玥玥的快捷手账':'当前对话'}}</small><strong>{{name || '聊天'}}</strong></div>
                  <poke-mascot pose="welcome" context="menu" :active="show"></poke-mascot>
                  <button type="button" class="shell-icon-button yy-menu-close" aria-label="关闭聊天菜单" @click="$emit('close')"><icon name="X"/></button>
                </header>
                <div v-if="layout==='reader'" class="reader-shortcuts">
                  <button type="button" @click="$emit('navigate','image-workbench')"><icon name="Image"/>生图台</button>
                  <button type="button" :disabled="editing" @click="$emit('close'); $emit('search')"><icon name="Search"/>搜索</button>
                  <button type="button" :disabled="editing" @click="$emit('close'); $emit('read')"><icon name="BookOpen"/>自动阅读</button>
                  <button type="button" @click="toggleDayNight"><icon :name="night?'Sun':'Moon'"/>{{night?'日间':'夜间'}}</button>
                </div>
                <button type="button" class="yy-menu-return" @click="$emit('navigate','characters')"><icon name="ArrowLeft"/><span>返回角色卡目录</span><icon name="FolderOpen"/></button>
                <p class="yy-menu-section">{{name?'当前角色':'尚未选择角色卡'}}</p>
                <div class="yy-menu-grid">
                  <button v-for="item in items" :key="item.view" type="button" :aria-label="item.label" :disabled="!name"
                    @click="$emit('navigate',item.view)">
                    <icon :name="item.icon"/><span>{{item.name}}</span>
                  </button>
                </div>
                <div class="yy-menu-bottom">
                  <button v-if="layout==='reader'" type="button" @click="$emit('navigate','appearance')"><icon name="Palette"/><span>外观</span></button>
                  <button type="button" @click="$emit('navigate','advanced')"><icon name="SlidersHorizontal"/><span>高级功能</span></button>
                  <button v-if="layout!=='reader'" type="button" @click="toggleDayNight" :aria-label="night?'切换到日间模式':'切换到夜间模式'"
                    :title="night?'切换到日间模式':'切换到夜间模式'"><icon :name="night?'Sun':'Moon'"/><span>{{night?'日间':'夜间'}}</span></button>
                  <button type="button" @click="$emit('navigate','settings')"><icon name="Settings2"/><span>设置</span></button>
                  <button v-if="layout==='reader'" type="button" :disabled="editing" @click="$emit('close'); $emit('clear')"><icon name="Trash2"/><span>清空聊天</span></button>
                </div>
                <p class="yy-menu-signature">RP-Local {{version}}</p>
              </section>
            </div>
          </teleport>`
    };
    function useCompetitionClock() {
        const now = ref(Date.now());
        const refresh = () => { now.value = Date.now(); };
        let timer;
        onMounted(() => {
            timer = setInterval(refresh, 60000);
            document.addEventListener('visibilitychange', refresh);
        });
        onBeforeUnmount(() => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        });
        return event => window.RPCompetitions.phase(event, now.value);
    }
    const competitionSlide = ref(0);
    const CompetitionList = {
        components: { Icon },
        props: { compact: Boolean },
        emits: ['select'],
        setup() {
            const events = window.RPCompetitions.events, selected = competitionSlide;
            const step = (direction, event) => {
                const track = event?.target.closest('.competition-entry--banner')?.parentElement;
                selected.value = (selected.value + direction + events.length) % events.length;
                if (track) nextTick(() => track.querySelectorAll('.competition-entry')[selected.value]?.focus({ preventScroll: true }));
            };
            return { events, selected, step, phase: useCompetitionClock() };
        },
        template: `
          <div class="competition-list" :class="{'competition-list--compact':compact,'competition-carousel':!compact}" role="group" aria-label="灯塔赛事">
            <div class="competition-slides" @keydown.left.prevent="step(-1,$event)" @keydown.right.prevent="step(1,$event)">
            <button v-for="(event,index) in events" v-show="compact || index===selected" :key="event.id" type="button" class="competition-entry"
              :class="compact?'':'competition-entry--banner competition-entry--'+event.id"
              :aria-label="event.name" @click="$emit('select',event.id)">
              <img v-if="!compact" :src="event.banner" alt="" width="1200" height="450" loading="lazy" data-rphub-no-save>
              <span class="competition-entry-copy"><strong>{{event.name}}</strong>
                <span v-if="!compact">{{event.reward}}</span>
                <small>{{phase(event)}} · {{event.deadline}} 截稿</small>
              </span><icon v-if="compact" name="ChevronRight"/>
            </button>
            <template v-if="!compact">
              <button type="button" class="competition-carousel-arrow competition-carousel-arrow--previous" aria-label="上一场赛事" title="上一场赛事" @click="step(-1)"><icon name="ChevronLeft"/></button>
              <button type="button" class="competition-carousel-arrow competition-carousel-arrow--next" aria-label="下一场赛事" title="下一场赛事" @click="step(1)"><icon name="ChevronRight"/></button>
            </template>
            </div>
            <div v-if="!compact" class="competition-carousel-dots" role="group" aria-label="选择赛事" @keydown.left.prevent="step(-1,$event)" @keydown.right.prevent="step(1,$event)">
              <button v-for="(event,index) in events" :key="event.id" type="button" :aria-label="'查看'+event.name"
                :title="event.name" :aria-pressed="index===selected" @click="selected=index"><span></span></button>
            </div>
          </div>`
    };
    const CompetitionDetail = {
        components: { Icon, SettingsPageHeader: window.RPHubComponents.SettingsPageHeader },
        props: { event: Object },
        emits: ['back', 'visit'],
        setup() { return { phase: useCompetitionClock() }; },
        template: `
          <main class="management-view competition-page" data-rphub-no-save>
            <settings-page-header :title="event.name" @menu="$emit('back')"></settings-page-header>
            <article class="competition-detail">
              <div class="competition-intro">
                <p class="competition-subtitle">{{event.subtitle}}</p>
                <p>{{event.introduction}}</p>
                <dl class="competition-facts"><div><dt>投稿状态</dt><dd>{{phase(event)}}</dd></div>
                  <div v-for="fact in event.facts" :key="fact[0]"><dt>{{fact[0]}}</dt><dd>{{fact[1]}}</dd></div></dl>
              </div>
              <section class="competition-section">
                <h2>赛事奖励</h2>
                <dl class="competition-prizes"><div v-for="prize in event.prizes" :key="prize[0]"><dt>{{prize[0]}}</dt><dd>{{prize[1]}}</dd></div></dl>
                <p v-if="event.extraPrize">{{event.extraPrize}}</p>
              </section>
              <section class="competition-section"><h2>参赛规则</h2><ul><li v-for="rule in event.rules" :key="rule">{{rule}}</li></ul></section>
              <details v-if="event.submission" class="competition-section">
                <summary>作品提交格式<icon name="ChevronDown"/></summary>
                <p>邮件标题：【科技杯】作品名 - 作者昵称</p>
                <pre class="competition-submission">{{event.submission}}</pre>
                <p>阅读参赛须知后，在邮件中填写是否同意，并署名、填写日期。作品文件需另行添加到邮件附件。</p>
                <a class="competition-mail" :href="event.mailto">打开投稿邮件草稿<icon name="ArrowUpRight"/></a>
              </details>
              <details v-if="event.notice" class="competition-section">
                <summary>参赛须知<icon name="ChevronDown"/></summary>
                <p>本人已阅读以下条款并承诺遵守：</p>
                <ol><li v-for="item in event.notice" :key="item">{{item}}</li></ol>
                <p>参赛者昵称：＿＿＿＿＿　日期：＿＿＿＿＿</p>
              </details>
              <details v-if="event.examples" class="competition-section">
                <summary>脑洞参考<icon name="ChevronDown"/></summary>
                <ul><li v-for="example in event.examples" :key="example">{{example}}</li></ul>
              </details>
              <img :src="event.poster" :alt="event.name+'赛事海报'" class="competition-poster" loading="lazy" data-rphub-no-save>
              <button type="button" class="competition-visit" @click="$emit('visit',event.url)">
                <icon name="Lighthouse"/><span>前往灯塔查看赛事</span><icon name="ArrowUpRight"/>
              </button>
            </article>
          </main>`
    };
    const Advanced = {
        components: { Icon, MascotHeader, CompetitionList },
        props: { characters: Array, selected: Number, busy: Boolean },
        emits: ['navigate', 'event'],
        setup(props) {
            const card = computed(() => props.characters?.[props.selected]);
            const plugins = computed(() => [
                { name: '向量缓存', icon: 'Database', view: 'cache', installed: !!window.RPHubEmbeddingCache },
                { name: '用量统计', icon: 'ChartNoAxesCombined', view: 'usage', installed: true }
            ]);
            return { card, plugins, cardItems: [
                { label: '世界书', icon: 'BookOpen', view: 'worldinfo' },
                { label: '正则', icon: 'Code2', view: 'regex' },
                { label: 'UI 模板', icon: 'PanelsTopLeft', view: 'uitemplates' },
                { label: '记忆', icon: 'Brain', view: 'memory' }
            ] };
        },
        template: `
          <main class="shell-page shell-advanced">
            <mascot-header title="高级功能" pose="workshop"></mascot-header>
            <div class="shell-action-grid shell-character-actions">
              <button v-for="item in cardItems" :key="item.view" type="button" :disabled="!card || busy"
                @click="$emit('navigate',item.view)">
                <span class="shell-action-icon"><icon :name="item.icon"/></span><strong>{{item.label}}</strong>
              </button>
            </div>
            <div class="shell-section-heading"><h2>预设与工具</h2><span>软件通用</span></div>
            <div class="shell-action-grid">
              <button type="button" @click="$emit('navigate','image-management')">
                <span class="shell-action-icon"><icon name="Images"/></span><strong>图片管理</strong>
              </button>
              <button type="button" @click="$emit('navigate','presets')"><span class="shell-action-icon"><icon name="NotebookPen"/></span><strong>预设管理</strong></button>
              <button type="button" @click="$emit('navigate','tools')"><span class="shell-action-icon"><icon name="Wrench"/></span><strong>工具管理</strong></button>
            </div>
            <div class="shell-section-heading"><h2>灯塔赛事</h2>
              <button type="button" class="competition-lighthouse-link" @click="$emit('navigate','lighthouse')"><icon name="Lighthouse"/>逛灯塔<icon name="ArrowUpRight"/></button>
            </div>
            <competition-list @select="$emit('event',$event)"></competition-list>
            <div class="shell-section-heading"><h2>已接入功能</h2></div>
            <div class="shell-row-list">
              <button v-for="plugin in plugins" :key="plugin.view" type="button" :disabled="!plugin.installed" @click="$emit('navigate',plugin.view)">
                <span class="shell-row-icon"><icon :name="plugin.icon"/></span><span>{{plugin.name}}</span><small>{{plugin.installed?'已接入':'不可用'}}</small><icon name="ChevronRight"/>
              </button>
            </div>
          </main>`
    };
    const ImageManagement = {
        components: { Icon },
        props: { characters: { type: Array, default: () => [] } },
        emits: ['back'],
        setup(props, { expose }) {
            const activeTab = ref('album');
            const galleryPage = ref(null);
            const historyHost = ref(null);
            const historyError = ref('');
            const tabs = [
                { id: 'album', label: '角色相册', icon: 'Images' },
                { id: 'history', label: '聊天图片历史', icon: 'Image' }
            ];
            const mountHistory = () => {
                if (activeTab.value !== 'history' || !historyHost.value?.isConnected) return;
                try {
                    historyError.value = window.RPHubImageGallery?.mount?.(historyHost.value) ? '' : '聊天图片历史暂不可用';
                } catch (_) {
                    historyError.value = '聊天图片历史打开失败';
                }
            };
            const closeHistory = () => {
                if (historyHost.value) window.RPHubImageGallery?.close?.(historyHost.value);
            };
            const selectTab = tab => {
                if (activeTab.value === tab) return;
                activeTab.value = tab;
                if (tab === 'history') nextTick(mountHistory);
                else closeHistory();
            };
            const onTabKey = event => {
                const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
                if (!keys.includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'Home' ? 'album' : event.key === 'End' ? 'history'
                    : activeTab.value === 'album' ? 'history' : 'album';
                selectTab(next);
                event.currentTarget.querySelector('#image-tab-' + next)?.focus();
            };
            const back = () => activeTab.value === 'album'
                ? galleryPage.value?.back?.() === true
                : !!historyHost.value && window.RPHubImageGallery?.back?.(historyHost.value) === true;
            onBeforeUnmount(closeHistory);
            expose({ back });
            return { tabs, activeTab, galleryPage, historyHost, historyError, selectTab, onTabKey, mountHistory };
        },
        template: `
          <main class="shell-page shell-image-management">
            <header class="shell-page-header shell-image-management-header">
              <button type="button" class="shell-icon-button" aria-label="返回" @click="$emit('back')"><icon name="ArrowLeft"/></button>
              <h1>图片管理</h1>
            </header>
            <div class="shell-image-management-tabs" role="tablist" aria-label="图片管理分类" @keydown="onTabKey">
              <button v-for="tab in tabs" :key="tab.id" type="button" role="tab" :id="'image-tab-' + tab.id"
                :aria-controls="'image-panel-' + tab.id" :aria-selected="activeTab===tab.id" :tabindex="activeTab===tab.id ? 0 : -1"
                :class="{'is-active':activeTab===tab.id}" @click="selectTab(tab.id)">
                <icon :name="tab.icon"/><span>{{tab.label}}</span>
              </button>
            </div>
            <section v-show="activeTab==='album'" id="image-panel-album" class="shell-image-management-panel" role="tabpanel" aria-labelledby="image-tab-album">
              <gallery-page ref="galleryPage" :characters="characters" :active="activeTab==='album'" embedded></gallery-page>
            </section>
            <section v-show="activeTab==='history'" id="image-panel-history" class="shell-image-management-panel shell-image-history-panel" role="tabpanel" aria-labelledby="image-tab-history">
              <p v-if="historyError" class="shell-error" role="alert">{{historyError}}</p>
              <button v-if="historyError" type="button" class="shell-button" @click="mountHistory">重新打开</button>
              <div ref="historyHost" class="shell-image-history-host"></div>
            </section>
          </main>`
    };
    const PersonaAvatar = {
        components: { ThemeMascot, Icon },
        props: { src: String },
        setup: useThemePack,
        template: `
          <span class="persona-avatar" :class="{'persona-avatar--default':!src}" data-rphub-no-save>
            <img v-if="src" :src="src" alt="">
            <theme-mascot v-else-if="mascots" pose="poke-happy" alt=""></theme-mascot>
            <icon v-else name="UserRound"/>
          </span>`
    };
    const BackupPage = {
        components: { Icon },
        props: { state: { type: Object, required: true } },
        setup(props) {
            return { s: props.state };
        },
        // [rphub 2.9.044] 占用统计与「历史备份」共用同一份目录清单。原来只在展开
        //   「历史备份」时才读，于是刚清完再进页面看到的还是旧数字（甚至根本不显示）。
        mounted() { this.s.refreshPage?.(); },
        methods: {
            toggleR2(event) {
                const { r2 } = this.s;
                r2.revealToken = false;
                if (event.currentTarget.open) r2.load();
            }
        },
        template: `
          <div class="backup-page">
            <header class="backup-header">
              <button type="button" class="shell-icon-button" aria-label="返回" title="返回" @click="s.back"><icon name="ArrowLeft"/></button>
              <h1>数据与备份</h1>
              <return-chat></return-chat>
            </header>
            <div class="backup-content">
                <section class="backup-section">
                  <div class="backup-line backup-location">
                    <span class="backup-path">保存到：{{s.folder || s.defaultFolder}}</span>
                    <button v-if="s.canChooseFolder" class="shell-icon-button" type="button" aria-label="更改备份目录" title="更改备份目录" @click="s.chooseFolder"><icon name="FolderOpen"/></button>
                  </div>
                  <div class="backup-line">
                    <span class="backup-muted">最近成功：{{s.latest ? s.time(s.latest.timestamp) + ' · ' + s.size(s.latest.sizeBytes) + (s.latest.legacy ? ' · 旧版应用目录' : '') : '此目录暂无核对完成的备份'}}</span>
                    <button v-if="s.latest" type="button" class="backup-button" @click="s.viewLatest">查看文件</button>
                  </div>
                  <p class="backup-muted">备份范围：{{s.scopeText}}。角色相册可在下方单独备份。</p>
                  <p v-if="s.mirrorText" class="shell-error" role="status">{{s.mirrorText}}</p>
                  <p v-if="s.compactText" class="backup-muted" role="status">{{s.compactText}}</p>
                  <div class="backup-actions">
                    <button type="button" class="backup-button backup-primary" :disabled="s.exporting" @click="s.create"><icon name="Save"/>立即备份</button>
                    <label class="backup-button backup-file-picker"><icon name="Upload"/>导入备份<input type="file" accept=".json,.zip,application/json,application/zip" aria-label="选择备份文件" @change="s.importJson"></label>
                  </div>
                  <label class="backup-field"><span>备份文件名</span><input type="text" aria-label="备份文件名" v-model="s.filename" placeholder="留空使用日期和时间"></label>
                  <label class="backup-field"><span>导入档位</span><select v-model="s.profile" aria-label="导入档位"><option v-for="profile in s.profiles" :key="profile.id" :value="profile.id">{{profile.name}} · 下限 {{Math.round(profile.unitBytes / 1048576)}}MB</option></select></label>
                  <p class="backup-muted">实际单条上限取<b>本机实测 {{s.importCapText || '—'}}</b>与档位下限的较大者（最高 128MB），分块大小也随可用内存自适应。档位只是下限：选「省内存」更稳，选「高速」更快。</p>
                  <details class="backup-details">
                    <summary>备份内容</summary>
                    <label v-for="option in s.scopes" :key="option.key" class="backup-check"><input type="checkbox" v-model="s.scope[option.key]">{{option.label}}</label>
                    <button type="button" class="backup-button" @click="s.resetScope"><icon name="CheckCheck"/>全部包含</button>
                    <button type="button" class="backup-button" :disabled="s.exporting" @click="s.saveAsNew"><icon name="Download"/>另存到其他位置</button>
                  </details>
                </section>
                <section v-if="s.album" class="backup-section" aria-label="角色相册备份">
                  <h2>角色相册备份</h2>
                  <p class="backup-muted">单独保存相册里的本地图片及生图参数。换设备时，先恢复原来的角色卡和聊天备份，再恢复相册。</p>
                  <div class="backup-actions">
                    <button type="button" class="backup-button" :disabled="s.album.busy" @click="s.album.export"><icon name="Download"/>导出相册备份</button>
                    <label class="backup-button backup-file-picker"><icon name="Upload"/>恢复相册备份<input type="file" :disabled="s.album.busy" accept=".rpalbum,application/octet-stream" aria-label="选择相册备份文件" @change="s.album.import"></label>
                  </div>
                  <p v-if="s.album.status" class="backup-muted" role="status">{{s.album.status}}</p>
                  <p v-if="s.album.error" class="shell-error" role="alert">{{s.album.error}}</p>
                </section>
                <section v-if="s.rolling.state.available" class="backup-section" aria-label="增量自动备份">
                  <label class="backup-line backup-switch">
                    <span><strong>增量自动备份</strong><small>应用打开时定期更新，并保留约一天前的旧备份</small></span>
                    <span class="relative inline-flex"><input class="settings-toggle-input sr-only" type="checkbox" role="switch"
                      aria-label="增量自动备份" :checked="s.rolling.state.enabled" :disabled="!!s.rolling.state.action"
                      @click.prevent="s.rolling.setEnabled(!s.rolling.state.enabled)"><span class="settings-toggle"></span></span>
                  </label>
                  <label v-if="s.rolling.state.enabled" class="backup-field"><span>备份间隔</span>
                    <select aria-label="自动备份间隔" :value="s.rolling.state.minutes" @change="s.rolling.setMinutes(Number($event.target.value))">
                      <option value="15">15 分钟</option><option value="30">30 分钟</option>
                    </select>
                  </label>
                  <p class="backup-muted">{{s.rolling.state.folder}}。换设备时，请复制整个文件夹。</p>
                  <p v-if="s.rolling.state.lastAt" class="backup-muted">最近写入 {{s.time(s.rolling.state.lastAt)}}</p>
                  <p v-else-if="s.rolling.state.enabled && !s.rolling.state.error" class="backup-muted">首份备份尚未完成。出现「最近写入」后，即可从本机备份目录恢复。</p>
                  <p v-if="s.rolling.state.error" class="shell-error" role="status">{{s.rolling.state.error}}</p>
                  <div class="backup-actions">
                    <button type="button" class="backup-button" :disabled="!!s.rolling.state.action" @click="s.rolling.open()"><icon name="FolderOpen"/>查看目录</button>
                    <button type="button" class="backup-button" :disabled="!!s.rolling.state.action" @click="s.rolling.restore()"><icon name="RotateCcw"/>从自动备份目录恢复</button>
                  </div>
                </section>
                <section v-if="s.cloud.enabled" class="backup-section" aria-label="云端备份">
                  <h2>云端备份</h2>
                  <p class="backup-muted">与 RP 网页共用备份码，包含角色卡和聊天，不含记忆与设置。</p>
                  <div class="backup-actions">
                    <button type="button" class="backup-button" :disabled="s.cloud.busy" @click="s.openCloud('upload')"><icon name="Upload"/>云端上传</button>
                    <button type="button" class="backup-button" :disabled="s.cloud.busy" @click="s.openCloud('download')"><icon name="Download"/>云端下载</button>
                  </div>
                </section>
                <section v-if="s.r2" class="backup-section backup-r2-section" aria-label="Cloudflare R2 备份">
                  <details @toggle="toggleR2">
                    <summary class="backup-line"><span>Cloudflare R2 备份</span><icon name="ChevronDown"/></summary>
                    <p class="backup-muted">把上面选定的内容备份到自己的 R2。换设备时，连接同一个接口即可选档恢复。导出时移除已知 API 密钥。</p>
                    <p v-if="s.r2.error" class="shell-error" role="alert">{{s.r2.error}}</p>
                    <p v-if="s.r2.loadingConfig" class="backup-muted" role="status">正在读取连接设置…</p>
                    <form v-else-if="s.r2.editing" @submit.prevent="s.r2.save()">
                      <template v-if="s.r2.firstSetup">
                        <p class="backup-muted">复制备份口令并留存。Cloudflare 会引导你授权 GitHub 或 GitLab、开通 R2，然后创建存储桶和 Worker。把口令填入 BACKUP_TOKEN，部署后将 Worker 地址填回这里。</p>
                        <div class="backup-actions">
                          <button type="button" class="backup-button" :disabled="!!s.r2.action" @click="s.r2.makeToken()">{{s.r2.draftToken ? '复制备份口令' : '生成并复制口令'}}</button>
                          <a class="backup-button backup-primary" :href="s.r2.deployUrl" target="_blank" rel="noopener noreferrer" @click="!s.r2.draftToken && s.r2.makeToken()">前往 Cloudflare 开通</a>
                        </div>
                      </template>
                      <label class="backup-field"><span>Worker 地址</span><input type="url" v-model="s.r2.draftUrl" placeholder="https://rp-local-backup.example.workers.dev" autocomplete="off" spellcheck="false" required :disabled="!!s.r2.action"></label>
                      <label class="backup-field"><span>备份口令</span><input :type="s.r2.revealToken ? 'text' : 'password'" v-model="s.r2.draftToken" autocomplete="off" spellcheck="false" required :disabled="!!s.r2.action"></label>
                      <label class="backup-check"><input type="checkbox" v-model="s.r2.revealToken">显示口令</label>
                      <div class="backup-actions">
                        <button type="button" class="backup-button" :disabled="!!s.r2.action" @click="s.r2.closeSettings()">取消</button>
                        <button type="submit" class="backup-button backup-primary" :disabled="!!s.r2.action || s.r2.blocked">{{s.r2.action === 'connect' ? '正在验证…' : '验证并保存'}}</button>
                      </div>
                    </form>
                    <div v-else-if="!s.r2.endpoint" class="backup-actions">
                      <button type="button" class="backup-button backup-primary" @click="s.r2.openSettings(true)">开通 R2 备份</button>
                      <button type="button" class="backup-button" @click="s.r2.openSettings()">连接已有接口</button>
                    </div>
                    <template v-else>
                      <div class="backup-line">
                        <span class="backup-muted">{{s.r2.endpoint}}</span>
                        <button type="button" class="backup-button" :disabled="!!s.r2.action || s.r2.blocked" @click="s.r2.openSettings()">连接设置</button>
                      </div>
                      <div class="backup-actions">
                        <button type="button" class="backup-button backup-primary" :disabled="!!s.r2.action || s.r2.blocked" @click="s.r2.upload()"><icon name="Upload"/>备份到 R2</button>
                        <button type="button" class="backup-button" :disabled="!!s.r2.action || s.r2.blocked" @click="s.r2.refresh()"><icon name="RefreshCw"/>刷新云端列表</button>
                      </div>
                      <p v-if="s.r2.action === 'list' || s.r2.action === 'load' || s.r2.action === 'connect'" class="backup-muted" role="status">正在读取云端列表…</p>
                      <p v-else-if="s.r2.listed && !s.r2.files.length && !s.r2.cursor" class="backup-muted">存储桶还没有备份。</p>
                      <article v-for="record in s.r2.files" :key="record.id" class="backup-file">
                        <div class="backup-line">
                          <div class="backup-file-info"><strong>{{record.fileName}}</strong><small>{{s.time(record.timestamp)}} · {{s.size(record.sizeBytes)}}</small></div>
                          <button type="button" class="backup-button" :disabled="!!s.r2.action || s.r2.blocked" @click="s.r2.restore(record)">查看并恢复</button>
                        </div>
                      </article>
                      <button v-if="s.r2.cursor" type="button" class="backup-button" :disabled="!!s.r2.action || s.r2.blocked" @click="s.r2.refresh(true)">加载更多</button>
                    </template>
                  </details>
                </section>
                <section class="backup-section">
                <label class="backup-line backup-switch"><span><strong>每日备份提醒</strong><small>{{s.config.enabled?'每天提醒一次，确认后才备份':'已关闭提醒'}}</small></span><span class="relative inline-flex"><input class="settings-toggle-input sr-only" type="checkbox" role="switch" aria-label="每日备份提醒" v-model="s.config.enabled"><span class="settings-toggle"></span></span></label>
                <p v-if="s.config.enabled" class="backup-muted backup-note backup-reminder-note">{{s.overdue<0?'此目录没有已核对的备份':s.overdue===0?'今天已备份':'距上次备份 '+s.overdue+' 天'}}</p>
                <label class="backup-line backup-switch"><span><strong>浏览备份文件</strong><small>{{s.usage.count?'已有 '+s.usage.count+' 份，可查看日期并删除':'查看已有备份的日期和大小'}}</small></span><span class="relative inline-flex"><input class="settings-toggle-input sr-only" type="checkbox" role="switch" aria-label="浏览备份文件" v-model="s.browser" @change="s.browser && s.refresh()"><span class="settings-toggle"></span></span></label>
                <div v-if="s.browser" class="backup-browser">
                  <div class="backup-line backup-browser-tools">
                    <label class="backup-filter"><span>来源</span><select v-model="s.source" aria-label="备份来源"><option value="all">全部</option><option value="manual">手动</option><option value="daily">每日</option></select></label>
                    <button class="shell-icon-button" aria-label="刷新备份列表" title="刷新备份列表" :disabled="s.loading" @click="s.refresh()"><icon name="RefreshCw"/></button>
                  </div>
                  <p v-if="s.listError" class="shell-error" role="alert">{{s.listError}}</p>
                  <p v-else-if="s.loading" class="backup-muted" role="status">正在读取备份目录…</p>
                  <p v-else-if="!s.files.length" class="backup-empty">此目录暂无{{s.source==='daily'?'每日':s.source==='manual'?'手动':''}} JSON 备份。</p>
                  <article v-for="record in s.files" :key="record.id" class="backup-file" :class="{ 'is-latest': record.id === s.latest?.id }">
                    <form v-if="s.renameId===record.id" class="backup-rename" @submit.prevent="s.commitRename(record)">
                      <input v-model="s.renameDraft" aria-label="新文件名"><button type="submit" class="backup-button">确定</button><button type="button" class="backup-button" @click="s.cancelRename">取消</button>
                    </form>
                    <template v-else>
                      <div class="backup-line"><div class="backup-file-info"><strong>{{record.fileName}}</strong><small>{{s.time(record.timestamp)}} · {{s.size(record.sizeBytes)}} · {{record.id === s.latest?.id ? '已核对写入' : '未核对'}}</small><small v-if="record.legacy">旧版应用目录 · 卸载应用时会移除，可另存到下载目录</small></div>
                        <button class="shell-icon-button" :aria-label="record.fileName+' 的操作'" title="备份操作" :aria-expanded="s.menu===record.id" @click="s.menu=s.menu===record.id?'':record.id"><icon name="Ellipsis"/></button></div>
                      <div v-if="s.menu===record.id" class="backup-file-actions">
                        <button class="backup-button" :disabled="s.restoring" @click="s.restore(record)"><icon name="RotateCcw"/>查看内容并恢复</button>
                        <button class="backup-button" @click="s.rename(record)"><icon name="Pencil"/>重命名</button>
                        <button class="backup-button" @click="s.saveAs(record)"><icon name="Download"/>另存</button>
                        <button class="backup-button backup-danger" @click="s.remove(record)"><icon name="Trash2"/>删除</button>
                      </div>
                    </template>
                  </article>
                  <details class="backup-details backup-browser-rules">
                    <summary>整理规则与占用</summary>
                    <div class="backup-settings-grid"><label class="backup-field"><span>保留天数</span><select v-model.number="s.config.retentionDays"><option :value="3">3 天</option><option :value="7">7 天</option><option :value="14">14 天</option><option :value="30">30 天</option><option :value="0">永久保留</option></select></label>
                    <label class="backup-field"><span>最多保留</span><select v-model.number="s.config.maxCopies"><option :value="2">2 份</option><option :value="3">3 份</option><option :value="5">5 份</option><option :value="10">10 份</option><option :value="20">20 份</option><option :value="0">不限份数</option></select></label></div>
                    <div v-if="s.usage.count" class="backup-line backup-usage">
                      <span class="backup-muted">备份合计 <strong>{{s.usage.size}}</strong>：每日 {{s.usage.daily}} 份 · {{s.usage.dailySize}}<template v-if="s.usage.manual">，手动导出 {{s.usage.manual}} 份 · {{s.usage.manualSize}}</template></span>
                      <button type="button" class="backup-button" :disabled="s.working || s.cleaning" @click="s.clean">{{s.cleaning ? '清理中…' : '清理旧备份'}}</button>
                    </div>
                  </details>
                </div>
                </section>
                <section class="backup-section">
                  <h2>本地数据</h2>
                  <local-files-panel compact></local-files-panel>
                  <button v-if="s.tasks" type="button" class="backup-button" @click="s.tasks"><icon name="ListTodo"/>查看运行中的任务</button>
                </section>
                <details class="backup-details"><summary>数据整理</summary><slot name="maintenance"></slot>
                </details>
            </div>
          </div>`
    };
    const UpdatePanel = {
        components: { Icon },
        setup() {
            const updates = window.RPUpdates;
            const isIosApp = location.protocol === 'rplocal:' || !!window.webkit?.messageHandlers?.rplocal;
            const webUpdates = window.RPWebUpdates;
            const web = webUpdates.state;
            webUpdates.refresh();
            const webBusy = computed(() => web.preparing || ['checking', 'downloading', 'applying'].includes(web.phase));
            const webStatus = computed(() => web.preparing ? '正在保存数据…' : ({
                checking: '正在检查网页更新…', current: web.notice ? '' : '暂无可用的网页更新。',
                available: '发现网页更新 · 第 ' + web.next + ' 版',
                downloading: '正在下载网页更新 ' + web.progress + '%',
                ready: '网页更新已下载，等待生效。', applying: '正在切换网页…'
            })[web.phase] || '');
            return { updates, state: updates.state, isIosApp, web, webUpdates, webBusy, webStatus,
                busy: computed(() => ['checking', 'downloading', 'verifying'].includes(updates.state.phase)),
                status: computed(() => ({
                    idle: '', checking: '正在检查更新...', current: '已是最新版本',
                    available: '发现新版本 ' + (updates.state.latest?.versionName || ''),
                    downloading: '正在下载 ' + updates.state.progress + '%',
                    verifying: '正在校验安装包...', ready: '更新已下载，可以安装',
                    permission: '请允许安装更新，返回后点击安装。'
                })[updates.state.phase] || '')
            };
        },
        template: `<section class="app-update-controls" aria-label="软件更新">
          <div class="app-update-line">
            <label class="app-update-toggle">
              <span>更新提醒</span>
              <span class="relative inline-flex flex-none items-center">
                <input type="checkbox" role="switch" aria-label="更新提醒" class="settings-toggle-input sr-only"
                  :checked="state.automatic" @change="updates.setAutomatic($event.target.checked)">
                <span class="settings-toggle"></span>
              </span>
            </label>
            <button type="button" class="shell-button" :disabled="busy || webBusy" @click="updates.check()">
              <icon name="RefreshCw"/>检查更新
            </button>
          </div>
          <p class="app-update-hint">发现新版本时提醒，下载前由你确认。</p>
          <p v-if="status" class="app-update-status" role="status">{{status}}</p>
          <progress v-if="state.phase==='downloading'" :value="state.progress" max="100" aria-label="更新下载进度"></progress>
          <p v-if="state.error" class="shell-error" role="alert">{{state.error}}</p>
          <div v-if="state.latest" class="app-update-result">
            <details v-if="state.latest.notes"><summary>更新内容 · {{state.latest.versionName}}</summary><p>{{state.latest.notes}}</p></details>
            <button v-if="['ready','permission'].includes(state.phase)" type="button" class="shell-button" :disabled="webBusy" @click="updates.install()"><icon name="PackageCheck"/>安装更新</button>
            <button v-else-if="!busy && updates.native" type="button" class="shell-button" :disabled="webBusy" @click="updates.download()"><icon name="Download"/>下载更新</button>
            <p v-else-if="!busy && isIosApp" class="app-update-hint">iOS 端请前往发布页获取新版安装包。</p>
            <a v-else-if="!busy" class="shell-button" :href="state.latest.url" target="_blank" rel="noopener"><icon name="Download"/>下载安装包</a>
          </div>
          <div v-if="web.supported" class="app-update-web" aria-label="网页更新">
            <div class="app-update-line">
              <strong>网页更新<small v-if="web.revision"> · 第 {{web.revision}} 版</small></strong>
              <button type="button" class="shell-button" :disabled="webBusy || busy" @click="webUpdates.check()">
                <icon name="RefreshCw"/>检查网页更新
              </button>
            </div>
            <p class="app-update-hint">只刷新软件界面，无需重新安装。</p>
            <p v-if="web.notice" class="app-update-status" role="status">{{web.notice}}</p>
            <p v-if="webStatus" class="app-update-status" role="status">{{webStatus}}</p>
            <progress v-if="web.phase==='downloading'" :value="web.progress" max="100" aria-label="网页更新下载进度"></progress>
            <p v-if="web.error" class="shell-error" role="alert">{{web.error}}</p>
            <div v-if="['available','ready'].includes(web.phase)" class="app-update-result">
              <details v-if="web.notes"><summary>更新内容</summary><p>{{web.notes}}</p></details>
              <button v-if="web.phase==='ready'" type="button" class="shell-button" :disabled="webBusy || busy" @click="webUpdates.apply()">立即生效</button>
              <button v-else type="button" class="shell-button" :disabled="webBusy || busy" @click="webUpdates.download()">下载网页更新</button>
            </div>
            <button v-if="web.revision" type="button" class="shell-button app-update-reset" :disabled="webBusy || busy" @click="webUpdates.apply(true)">恢复内置网页</button>
          </div>
        </section>`
    };
    const UpdateNotice = {
        components: { Icon },
        props: { blocked: Boolean },
        setup(props) {
            const updates = window.RPUpdates, state = updates.state;
            const themePack = useThemePack();
            const isIosApp = location.protocol === 'rplocal:' || !!window.webkit?.messageHandlers?.rplocal;
            const dialog = ref(null), ready = ref(false), imageFailed = ref(false);
            const sync = () => {
                const visible = ready.value && !props.blocked && state.showNotice && !!state.latest;
                if (visible && !dialog.value.open) dialog.value.showModal();
                else if (!visible && dialog.value.open) dialog.value.close();
            };
            const finish = () => { ready.value = true; };
            watch([ready, () => props.blocked, () => state.showNotice], sync, { flush: 'post' });
            watch([() => state.mascot, themePack.variant], () => { imageFailed.value = false; });
            onMounted(() => {
                if (window.__rpDataReady && !document.querySelector('.entry-transition')) finish();
                window.addEventListener('rp:startup-finished', finish, { once: true });
            });
            onBeforeUnmount(() => {
                window.removeEventListener('rp:startup-finished', finish);
                dialog.value?.close();
            });
            const dismiss = () => { updates.dismiss(); dialog.value.close(); };
            return { updates, state, dialog, imageFailed, dismiss, isIosApp, ...themePack,
                trapFocus: useDialogFocus(() => state.showNotice && !props.blocked, '.update-notice'),
                closed: () => { if (!props.blocked && state.showNotice) updates.dismiss(); },
                busy: computed(() => ['checking', 'downloading', 'verifying'].includes(state.phase)),
                installable: computed(() => ['ready', 'permission'].includes(state.phase)),
                status: computed(() => ({
                    checking: '正在检查最新版本…', downloading: '正在下载 ' + state.progress + '%',
                    verifying: '正在校验安装包…', ready: '更新已下载，可以安装',
                    permission: '请允许安装更新，返回后点击安装。'
                })[state.phase] || '')
            };
        },
        template: `<teleport to="body">
          <dialog ref="dialog" class="update-notice" aria-labelledby="update-notice-title"
            data-rphub-no-save @cancel.prevent="dismiss" @close="closed" @click.self="dismiss" @keydown="trapFocus">
            <template v-if="state.latest">
              <button type="button" class="update-notice-close" aria-label="关闭更新提醒" title="关闭更新提醒"
                @click="dismiss" autofocus><icon name="X"/></button>
              <div class="update-notice-art" aria-hidden="true">
                <img v-if="mascots && !imageFailed" :src="variant.update || 'assets/images/updates/' + state.mascot + '.webp'"
                  alt="" width="720" height="540" data-rphub-no-save @error="imageFailed = true">
                <icon v-else name="BellRing"/>
              </div>
              <header class="update-notice-header">
                <h2 id="update-notice-title">发现新版本</h2>
                <p>RP-Local <strong>{{state.latest.versionName}}</strong></p>
              </header>
              <footer class="update-notice-actions">
                <p v-if="status" role="status">{{status}}</p>
                <progress v-if="state.phase === 'downloading'" :value="state.progress" max="100" aria-label="更新下载进度"></progress>
                <p v-if="state.error" role="alert">{{state.error}}</p>
                <div>
                  <button type="button" class="shell-button" @click="dismiss">暂不更新</button>
                  <button v-if="installable" type="button" class="shell-button update-notice-primary"
                    @click="updates.install()"><icon name="PackageCheck"/>安装更新</button>
                  <button v-else-if="updates.native" type="button" class="shell-button update-notice-primary"
                    :disabled="busy" @click="state.phase === 'error' ? updates.check() : updates.download()">
                    <icon :name="state.phase === 'error' ? 'RefreshCw' : 'Download'"/>{{state.phase === 'error' ? '重新检查' : '下载更新'}}</button>
                  <span v-else-if="isIosApp" class="app-update-hint">iOS 请前往发布页获取新版</span>
                  <a v-else class="shell-button update-notice-primary" :href="state.latest.url"
                    target="_blank" rel="noopener"><icon name="Download"/>下载安装包</a>
                </div>
              </footer>
            </template>
          </dialog>
        </teleport>`
    };
    const CoverBackgroundSetting = {
        props: { enabled: Boolean, blur: Number, maxBlur: Number },
        emits: ['update:enabled', 'update:blur'],
        template: `<div class="cover-background-setting">
            <label class="settings-toggle-row group">
                <span class="text-sm font-medium text-gray-600 group-hover:text-gray-900 transition-colors">使用封面背景</span>
                <span class="relative inline-flex flex-none items-center">
                    <input type="checkbox" :checked="enabled" @change="$emit('update:enabled', $event.target.checked)" class="settings-toggle-input sr-only">
                    <span class="settings-toggle"></span>
                </span>
            </label>
            <label v-if="enabled" class="cover-background-level">
                <span class="cover-background-level-summary"><span>背景模糊</span><output aria-hidden="true">{{ blur }} px</output></span>
                <input class="compact-range w-full h-1.5 bg-primary-100 rounded-lg appearance-none accent-primary-500" aria-label="背景模糊"
                    type="range" :value="blur" min="0" :max="maxBlur" step="1" @input="$emit('update:blur', $event.target.valueAsNumber)">
            </label>
        </div>`
    };

    const Settings = {
        components: { Icon, MascotHeader, PersonaAvatar, UpdatePanel },
        props: { user: Object },
        emits: ['section', 'navigate'],
        setup() {
            const rows = [
                { label: 'API 连接与服务', key: 'api', icon: 'KeyRound' },
                { label: '生图设置', key: 'image', icon: 'Image' },
                { label: '阅读与性能', key: 'reading', icon: 'Settings2' },
                { label: '记忆系统', view: 'memory', icon: 'Brain' },
                { label: '外观', key: 'appearance', icon: 'Palette' },
                { label: '向量缓存', view: 'cache', icon: 'Database' },
                { label: '数据与备份', view: 'backup', icon: 'HardDrive' },
                { label: '用量统计', view: 'usage', icon: 'ChartNoAxesCombined' },
                { label: '关于与鸣谢', view: 'patchlist', icon: 'Info' }
            ];
            return { chatReturn: Vue.inject('chatReturn', null), groups: [
                { title: '对话与创作', rows: rows.slice(0, 4) },
                { title: '空间与存档', rows: rows.slice(4, 7) },
                { title: '记录与支持', rows: rows.slice(7) }
            ] };
        },
        template: `
          <main class="shell-page shell-settings-home">
            <div class="settings-home-heading" :class="{ 'has-chat-return': chatReturn?.available }"><mascot-header title="设置" pose="peek"></mascot-header><return-chat></return-chat></div>
            <button type="button" class="shell-profile" @click="$emit('section','persona')">
              <persona-avatar :src="user.avatar"></persona-avatar>
              <span><small>个人设定</small><strong>{{user.name==='请前往设置自定义你的名称'?'设置你的人设':user.name}}</strong></span><icon name="ChevronRight"/>
            </button>
            <section v-for="group in groups" :key="group.title" class="shell-settings-group">
            <div class="shell-section-heading"><h2>{{group.title}}</h2></div>
            <div class="shell-row-list">
              <button v-for="row in group.rows" :key="row.key || row.view" type="button" @click="row.key?$emit('section',row.key):$emit('navigate',row.view)">
                <span class="shell-row-icon"><icon :name="row.icon"/></span><span>{{row.label}}</span><icon name="ChevronRight"/>
              </button>
            </div>
            </section>
            <update-panel></update-panel>
            <details class="shell-compat"><summary>其他功能</summary><div class="shell-row-list">
              <button type="button" @click="$emit('navigate','image-workbench')"><icon name="Image"/><span>生图台</span><icon name="ChevronRight"/></button>
              <button type="button" @click="$emit('navigate','novel')"><icon name="BookOpen"/><span>小说生成</span><icon name="ChevronRight"/></button>
              <button type="button" @click="$emit('section','legacy')"><icon name="FolderOpen"/><span>旧版共享配置</span><icon name="ChevronRight"/></button>
            </div></details>
          </main>`
    };
    const Utilities = {
        components: { Icon },
        props: { section: String },
        emits: ['navigate'],
        setup(props) {
            const themePack = useThemePack();
            const error = ref('');
            const info = ref(null);
            const loading = ref(false);
            const accent = ref(window.RPHubThemeKit?.accent || '');
            // [rphub 2.9.068] 预置色不能依赖 kit 的 getter 是否可用：那个 getter 挂在整个
            //   主题脚本的最后，脚本任何一处初始化失败都会让 window.RPHubThemeKit 缺席，
            //   结果就是这一排色点整行消失、只剩取色器和「恢复默认」。这里内置一份兜底，
            //   kit 有数据时优先用 kit 的（名字/顺序以那边为准）。
            const ACCENT_PRESETS_FALLBACK = [
                { name: '鸢尾蓝', color: '#5a6ff0' }, { name: '青碧', color: '#0f9b8e' },
                { name: '苔绿', color: '#4f8f4a' }, { name: '琥珀', color: '#d98324' },
                { name: '玫瑰', color: '#e05a76' }, { name: '紫罗兰', color: '#8b5cf6' },
                { name: '石板', color: '#64748b' }, { name: '赭红', color: '#c2410c' }
            ];
            const accentPresets = (() => {
                try {
                    const list = window.RPHubThemeKit?.presets;
                    return Array.isArray(list) && list.length ? list : ACCENT_PRESETS_FALLBACK;
                } catch (_) { return ACCENT_PRESETS_FALLBACK; }
            })();
            const syncAccent = () => { accent.value = window.RPHubThemeKit?.accent || ''; };
            const setAccentColor = value => { window.RPHubThemeKit?.setAccent(value); syncAccent(); };
            window.addEventListener('rphub-theme-change', syncAccent);
            onBeforeUnmount(() => window.removeEventListener('rphub-theme-change', syncAccent));
            const originalVisual = ref(window.RPLVisual.original);
            const setOriginalVisual = event => {
                originalVisual.value = event.target.checked;
                window.RPLVisual.setOriginal(originalVisual.value);
            };
            const tiltEnabled = ref(window.RPGalleryMotion.enabled);
            const syncTilt = () => { tiltEnabled.value = window.RPGalleryMotion.enabled; };
            window.addEventListener('rp-gallery-motion-change', syncTilt);
            onBeforeUnmount(() => window.removeEventListener('rp-gallery-motion-change', syncTilt));
            const load = async () => {
                loading.value = true;
                try { info.value = await window.RPHubEmbeddingCache?.stats(); error.value = ''; }
                catch (failure) { error.value = failure.message; }
                finally { loading.value = false; }
            };
            const clear = async () => {
                const msg = '清空向量缓存？角色卡、聊天和记忆不会删除。';
                const confirmed = window.AndroidBridge?.isNativeApp?.() && typeof window.__rpConfirmAction === 'function'
                    ? await window.__rpConfirmAction(msg, '清空向量缓存')
                    : confirm(msg);
                if (!confirmed) return;
                loading.value = true;
                try {
                    if (!await window.RPHubEmbeddingCache.clear()) throw new Error('缓存清理失败');
                    await load();
                } catch (failure) { error.value = failure.message; }
                finally { loading.value = false; }
            };
            onMounted(() => {
                if (props.section === 'cache') load();
                if (props.section === 'runtime' && typeof window.RPLocalFiles?.runtimeInfo === 'function') {
                    try { info.value = window.RPLocalStore.call('runtimeInfo'); }
                    catch (failure) { error.value = failure.message; }
                }
            });
            return {
                info, error, loading, load, clear, tiltEnabled, originalVisual, setOriginalVisual,
                accent, accentPresets, setAccentColor,
                ...themePack, ...useCardNight(),
                setTilt: event => window.RPGalleryMotion.set(event.target.checked),
                selectPack: id => window.RPThemePacks.set(id),
                selectLayout: id => window.RPThemePacks.setLayout(id),
                layoutHint: computed(() => {
                    const layouts = window.RPThemePacks.layouts;
                    const preferred = layouts.find(item => item.id === themePack.preferredLayout.value);
                    return themePack.layoutLocked.value
                        ? '当前皮肤固定使用玥玥布局，换回通用皮肤后恢复「' + preferred.name + '」。'
                        : preferred.hint;
                }),
                dieqiInks: window.RPThemePacks.catalog.find(pack => pack.id === 'dieqi').inks,
                setInk: id => window.RPThemePacks.setInk(id),
                version: window.RP_LOCAL_VERSION
            };
        },
        template: `
          <div class="shell-utility">
            <template v-if="section==='runtime'">
              <dl class="shell-runtime-info">
                <div><dt>页面版本</dt><dd>{{version}}</dd></div>
                <div><dt>安装包版本</dt><dd>{{info?.version || '未检测到新版安卓壳'}}</dd></div>
                <div v-if="info?.packageName"><dt>包名</dt><dd>{{info.packageName}}</dd></div>
                <div v-if="info?.android"><dt>Android</dt><dd>{{info.android}}</dd></div>
                <div v-if="info?.webView"><dt>网页引擎</dt><dd>{{info.webView}}</dd></div>
              </dl>
              <p v-if="error" role="alert" class="shell-error">{{error}}</p>
            </template>
            <template v-if="section==='cache'">
              <dl class="shell-facts"><div><dt>已缓存向量</dt><dd>{{info?.count || 0}}</dd></div><div><dt>占用空间</dt><dd>{{((info?.bytes || 0)/1024/1024).toFixed(2)}} MB</dd></div></dl>
              <p class="shell-muted">清理仅影响重复请求缓存，不删除角色记忆。</p>
              <div class="workspace-links"><button type="button" class="shell-button" :disabled="loading" @click="load"><icon name="RefreshCw"/>刷新统计</button><button type="button" class="shell-button" :disabled="loading" @click="clear"><icon name="Trash2"/>清空缓存</button></div>
              <p v-if="error" role="alert" class="shell-error">{{error}}</p>
            </template>
            <template v-if="section==='appearance'">
              <fieldset class="layout-picker" :disabled="layoutLocked" aria-describedby="layout-hint">
                <legend>布局</legend>
                <div class="layout-choices">
                  <label v-for="item in layouts" :key="item.id" :class="{'is-current':layout===item.id}">
                    <input class="sr-only" type="radio" name="ui-layout" :value="item.id" :checked="layout===item.id" @change="selectLayout(item.id)">
                    <icon :name="item.icon"/><span>{{item.name}}</span>
                  </label>
                </div>
                <p id="layout-hint" aria-live="polite">{{layoutHint}}</p>
              </fieldset>
              <section class="theme-library" aria-labelledby="theme-library-title">
                <h3 id="theme-library-title">皮肤</h3>
                <div class="theme-pack-grid">
                  <label v-for="pack in packs" :key="pack.id" class="theme-pack" :class="{'is-selected':selected===pack.id,'studio-pack':pack.studio}">
                    <div class="theme-pack-preview" :style="{'--preview-bg':preview(pack).background,'--preview-accent':preview(pack).accent}">
                      <span v-if="pack.id==='dieqi'" class="dieqi-theme-preview" aria-hidden="true"></span>
                      <img v-else-if="preview(pack).image" :src="preview(pack).image" alt="" data-rphub-no-save>
                      <span v-else class="theme-classic-preview" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                      <span class="theme-preview-lines" aria-hidden="true"><i></i><i></i><i></i></span>
                      <span class="theme-mode-badge">{{pack.fixedLayout?'固定布局':(night?'夜间':'日间')}}</span>
                    </div>
                    <span class="theme-pack-name"><input type="radio" name="ui-pack" :value="pack.id" :aria-label="pack.name" :checked="selected===pack.id" @change="selectPack(pack.id)">{{pack.name}}</span>
                    <span class="theme-pack-subtitle">{{pack.subtitle}}</span>
                    <span class="theme-pack-palette" aria-hidden="true"><i :style="{background:preview(pack).background}"></i><i :style="{background:preview(pack).accent}"></i><i></i></span>
                  </label>
                </div>
              </section>
              <fieldset v-if="selected==='dieqi'" class="dieqi-ink-options">
                <legend>蝶栖配色</legend>
                <div class="dieqi-ink-grid">
                  <label v-for="option in dieqiInks" :key="option.id" class="dieqi-ink-option" :class="{'is-selected':ink===option.id}">
                    <input type="radio" name="dieqi-ink" :value="option.id" :checked="ink===option.id" @change="setInk(option.id)">
                    <span class="dieqi-ink-swatch" :style="{background:option.accent}" aria-hidden="true"></span>
                    <span>{{option.name}}</span>
                  </label>
                </div>
              </fieldset>
              <label class="shell-form-row" v-if="selected==='classic'">
                <span>使用原版启动页和菜单</span>
                <span class="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" role="switch" aria-label="使用原版启动页和菜单" class="settings-toggle-input sr-only" :checked="originalVisual" @change="setOriginalVisual">
                  <span class="settings-toggle"></span>
                </span>
              </label>
              <label class="shell-form-row"><span class="dieqi-setting-label"><icon v-if="selected==='dieqi'" name="Sparkles"/>倾斜反光</span>
                <span class="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" role="switch" aria-label="倾斜反光" class="settings-toggle-input sr-only" :checked="tiltEnabled" @change="setTilt">
                  <span class="settings-toggle"></span>
                </span>
              </label>
              <label class="shell-form-row"><span class="dieqi-setting-label"><icon v-if="selected==='dieqi'" name="Moon"/>夜间模式</span>
                <span class="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" role="switch" aria-label="夜间模式" class="settings-toggle-input sr-only" :checked="night" @change="toggleDayNight">
                  <span class="settings-toggle"></span>
                </span>
              </label>
              <label class="shell-form-row"><span class="dieqi-setting-label"><icon v-if="selected==='dieqi'" name="PanelsTopLeft"/>卡片自动变暗</span>
                <span class="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" role="switch" aria-label="卡片自动变暗" class="settings-toggle-input sr-only" :checked="cardNightEnabled" @change="setCardNightEnabled">
                  <span class="settings-toggle"></span>
                </span>
              </label>
              <div class="shell-form-row shell-accent-row" v-if="selected==='classic'">
                <span>主题色</span>
                <div class="shell-accent-swatches">
                  <button v-for="preset in accentPresets" :key="preset.color" type="button"
                    class="shell-accent-dot" :class="{'is-active': accent===preset.color}"
                    :style="{background:preset.color}" :title="preset.name" :aria-label="preset.name"
                    @click="setAccentColor(preset.color)"></button>
                  <label class="shell-accent-custom" title="自定义颜色">
                    <input type="color" :value="accent||'#5a6ff0'" aria-label="自定义主题色"
                      @input="setAccentColor($event.target.value)">
                  </label>
                  <button type="button" class="shell-accent-reset" @click="setAccentColor('')">恢复默认</button>
                </div>
              </div>
              <!-- [rphub 2.9.072] 「当前卡片夜间显示」从侧边菜单并进外观分区。
                   不传 disabled：这个组件里没有 characterName，传了会让整个分区渲染失败。 -->
              <card-night-select></card-night-select>
            </template>
            <template v-if="section==='legacy'">
              <div class="shell-row-list">
                <button type="button" @click="$emit('navigate',{view:'worldinfo',scope:'global'})"><icon name="BookOpen"/><span>共享世界书</span><icon name="ChevronRight"/></button>
                <button type="button" @click="$emit('navigate',{view:'regex',scope:'global'})"><icon name="Code2"/><span>共享正则</span><icon name="ChevronRight"/></button>
                <button type="button" @click="$emit('navigate',{view:'uitemplates',scope:'global'})"><icon name="PanelsTopLeft"/><span>共享 UI</span><icon name="ChevronRight"/></button>
              </div>
            </template>
          </div>`
    };
    const ImageDownloadSheet = {
        components: { Icon },
        setup() {
            const dialog = ref(null);
            let image = null, backdropPressed = false;
            const close = () => dialog.value.close();
            const request = event => {
                if (!(event.detail instanceof HTMLImageElement) || !event.detail.isConnected) return;
                image = event.detail;
                backdropPressed = false;
                dialog.value.showModal();
            };
            const download = () => {
                const selected = image;
                close();
                if (selected?.isConnected && window.RPImagePolicy.isContentImage(selected))
                    window.RPImageDownload.run(selected).catch(() => {});
            };
            const backdropDown = event => { backdropPressed = event.target === dialog.value; };
            const backdropClick = event => {
                if (!backdropPressed || event.target !== dialog.value) return;
                const box = dialog.value.getBoundingClientRect();
                if (event.clientY < box.top || event.clientY > box.bottom
                    || event.clientX < box.left || event.clientX > box.right) close();
                backdropPressed = false;
            };
            onMounted(() => window.addEventListener('rp:image-download', request));
            onBeforeUnmount(() => {
                window.removeEventListener('rp:image-download', request);
                if (dialog.value.open) close();
            });
            return { dialog, close, download, backdropDown, backdropClick,
                clear: () => { image = null; } };
        },
        template: `<teleport to="body">
          <dialog ref="dialog" class="image-download-sheet" aria-labelledby="image-download-title"
            @pointerdown="backdropDown" @click="backdropClick" @close="clear">
            <h2 id="image-download-title">下载这张图片？</h2>
            <button type="button" class="shell-button image-download-confirm" @click="download"><icon name="Download"/>下载图片</button>
            <button type="button" class="shell-button" @click="close">取消</button>
          </dialog>
        </teleport>`
    };
    const ReleaseAnnouncement = {
        components: { Icon, CompetitionList },
        props: { show: Boolean },
        emits: ['close', 'event'],
        setup(props) {
            watch(() => props.show, show => { document.getElementById('app').inert = show; });
            onBeforeUnmount(() => { document.getElementById('app').inert = false; });
            return {
                ...useThemePack(),
                notes: window.RPReleaseNotes.notes,
                trapFocus: useDialogFocus(() => props.show, '.release-notice')
            };
        },
        template: `
          <teleport to="body">
            <transition name="release">
              <div v-if="show" class="release-overlay" data-rphub-no-save @click.self="$emit('close')"
                @keydown.esc.stop.prevent="$emit('close')" @keydown="trapFocus">
                <section class="release-notice" role="dialog" aria-modal="true" aria-labelledby="release-title">
                  <header class="release-header">
                    <div><h2 id="release-title">{{mascots ? notes.title : '更新公告'}}</h2><p>RP-Local {{notes.version}} <span>与 {{notes.baseline}} 对照</span></p></div>
                    <button type="button" class="release-close" aria-label="关闭更新公告" title="关闭更新公告" @click="$emit('close')"><icon name="X"/></button>
                  </header>
                  <div class="release-reading" tabindex="0" role="region" aria-label="更新内容">
                    <section v-for="section in notes.sections" :key="section.title" class="release-section">
                      <h3>{{section.title}}</h3><p v-if="section.text">{{section.text}}</p>
                      <competition-list v-if="section.events" compact @select="$emit('event',$event)"></competition-list>
                    </section>
                  </div>
                  <footer v-if="mascots" class="release-footer">
                    <img :src="announcementArt" alt="" class="release-mascot" data-rphub-no-save>
                  </footer>
                </section>
              </div>
            </transition>
          </teleport>`
    };
    const ReviewDeskFloatingBall = {
        props: {
            clockSide: { type: String, default: 'right' },
            clockVisible: Boolean,
            disabled: Boolean,
            open: Function
        },
        setup(props) {
            const key = 'rp-review-desk-bubble-v1';
            const size = 46;
            const margin = 8;
            const element = ref(null);
            const pixel = Vue.reactive({ left: margin, top: 160 });
            const positionStyle = computed(() => ({ left: pixel.left + 'px', top: pixel.top + 'px' }));
            const saved = (() => {
                try {
                    const point = JSON.parse(localStorage.getItem(key));
                    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return point;
                } catch (_) {}
                return { x: props.clockSide === 'left' ? 0.98 : 0.02, y: 0.46 };
            })();
            const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
            const bounds = () => {
                const viewport = window.visualViewport;
                const left = (viewport?.offsetLeft || 0) + margin;
                const top = (viewport?.offsetTop || 0) + 58;
                return {
                    left,
                    top,
                    right: Math.max(left, (viewport?.offsetLeft || 0) + (viewport?.width || innerWidth) - size - margin),
                    bottom: Math.max(top, (viewport?.offsetTop || 0) + (viewport?.height || innerHeight) - size - 70)
                };
            };
            let drag;
            let suppressClick = false;
            const persist = () => {
                const box = bounds();
                saved.x = clamp((pixel.left - box.left) / (box.right - box.left || 1), 0, 1);
                saved.y = clamp((pixel.top - box.top) / (box.bottom - box.top || 1), 0, 1);
                try { localStorage.setItem(key, JSON.stringify(saved)); } catch (_) {}
            };
            const avoidClockOverlap = () => {
                const clock = document.querySelector('.cb-clock-float');
                if (!clock || !element.value) return false;
                const clockRect = clock.getBoundingClientRect();
                const bubbleRect = element.value.getBoundingClientRect();
                const overlaps = bubbleRect.left < clockRect.right + 6 && bubbleRect.right > clockRect.left - 6
                    && bubbleRect.top < clockRect.bottom + 6 && bubbleRect.bottom > clockRect.top - 6;
                if (!overlaps) return false;
                const box = bounds();
                const clockOnRight = clockRect.left + clockRect.width / 2 >= (box.left + box.right + size) / 2;
                pixel.left = clockOnRight ? box.left : box.right;
                return true;
            };
            function place() {
                if (drag) return;
                const box = bounds();
                pixel.left = box.left + clamp(saved.x, 0, 1) * (box.right - box.left);
                pixel.top = box.top + clamp(saved.y, 0, 1) * (box.bottom - box.top);
                nextTick(() => {
                    if (avoidClockOverlap()) persist();
                });
            }
            watch([() => props.clockSide, () => props.clockVisible], () => nextTick(place));
            function down(event) {
                if (!event.isPrimary || event.button !== 0) return;
                suppressClick = false;
                drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: pixel.left, top: pixel.top, moved: false };
                element.value?.setPointerCapture(event.pointerId);
            }
            function move(event) {
                if (drag?.id !== event.pointerId) return;
                const dx = event.clientX - drag.x;
                const dy = event.clientY - drag.y;
                if (!drag.moved && Math.hypot(dx, dy) < 6) return;
                drag.moved = true;
                const box = bounds();
                pixel.left = clamp(drag.left + dx, box.left, box.right);
                pixel.top = clamp(drag.top + dy, box.top, box.bottom);
            }
            function up(event) {
                if (drag?.id !== event.pointerId) return;
                suppressClick = drag.moved;
                const moved = drag.moved && event.type === 'pointerup';
                drag = null;
                if (moved) nextTick(() => { avoidClockOverlap(); persist(); });
            }
            function isTap(event) { return !suppressClick || event.detail === 0; }
            onMounted(() => {
                place();
                window.addEventListener('resize', place);
                window.visualViewport?.addEventListener('resize', place);
            });
            onBeforeUnmount(() => {
                window.removeEventListener('resize', place);
                window.visualViewport?.removeEventListener('resize', place);
            });
            return { element, pixel, positionStyle, down, move, up, isTap };
        },
        template: '<button ref="element" type="button" class="review-desk-bubble" aria-label="打开审卡台" title="点击打开审卡台，拖动调整位置" :style="positionStyle" :inert="disabled" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @lostpointercapture="up" @click="isTap($event) && open()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h8l4 4v14H7z"></path><path d="M15 3v5h5M10 12h6M10 16h6"></path></svg></button>'
    };
    window.RPAppShell = Object.freeze({ Icon, ReturnChat, ResourceBatchActions, ThemeMascot, PersonaAvatar, PokeMascot, MascotHeader, Dock, WorkshopPicker, ChatMenu, CardNightSelect, ImageArtistEditor, ImageWorldbookPicker, ImageProviderSettings, ReplyNotificationSetting, BackupPage, CompetitionList, CompetitionDetail, Advanced, ImageManagement, CoverBackgroundSetting, Settings, Utilities, UpdatePanel, UpdateNotice, ImageDownloadSheet, ClockFace, PageClock, ChatArtistPicker, ChatFloorPicker, ChatFloorReader, ChatMessageEditor, ReviewDeskFloatingBall, ReleaseAnnouncement });
})();
