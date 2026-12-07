<script setup lang="ts">
// 页面列表：内置页 + 存在工控机上的图纸。可以打开、新建（空白，或复制当前页）、重命名、删除。
// 入口部分不用组件库（手机也会下载它），样式与工具条一致。
// 电脑之外的设备只能查看：不渲染新建、重命名、删除。
//
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ui } from '../store';
import { copyOfCurrent, homeDrawing, openDrawing, setEditing } from '../runtime/canvas';
import { blankDrawing, builtinList } from '../drawings/builtin';
import { get, list, put, reason, remove } from '../drawings/client';
import { clearDraft, listDrafts } from '../drawings/drafts';
import { validateEnvelope, type DrawingMeta } from '../drawings/envelope';

const emit = defineEmits<{ close: [] }>();

/** 手机版布局下把手机版图纸排在最前面 */
const builtin = computed(() => {
  const all = builtinList();
  if (!ui.phoneLayout) return all;
  return [...all.filter((d) => d.kind === 'mobile'), ...all.filter((d) => d.kind !== 'mobile')];
});
/** 本机留有没保存草稿的图纸（打开面板时看一眼） */
const drafts = new Set(listDrafts());
const busy = ref(false); // 正在和工控机通信
const unreachable = ref(false); // 图纸列表取不到（工控机不可达）
const error = ref(''); // 最近一次操作失败的原因
const renaming = ref(''); // 正在改名的图纸 id；空串 = 没有
const newName = ref('');
const confirming = ref(''); // 等着确认删除的图纸 id
const renameInput = ref<HTMLInputElement | null>(null);
// 输入框在 v-for 里，用函数式 ref 拿到元素（同一时刻只有一行在改名）
const setRenameInput = (el: unknown) => (renameInput.value = el as HTMLInputElement | null);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(reload);
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => {
  window.removeEventListener('keydown', onKey);
  clearTimeout(confirmTimer);
});
watch(renaming, async (id) => {
  if (!id) return;
  await nextTick();
  renameInput.value?.focus();
  renameInput.value?.select();
});

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !renaming.value) emit('close');
}

/** 重新取图纸列表。工控机不可达不算失败：列表清空并提示，内置页照常可用 */
async function reload() {
  try {
    ui.drawings = await list();
    unreachable.value = false;
  } catch {
    unreachable.value = true;
    ui.drawings = [];
  }
}

/** 做一件要和工控机通信的事：失败时把原因留在面板上 */
async function run(label: string, task: () => Promise<void>) {
  error.value = '';
  busy.value = true;
  try {
    await task();
  } catch (e) {
    error.value = `${label}失败：${reason(e)}`;
  } finally {
    busy.value = false;
  }
}

const isOpen = (id: string) => ui.drawingId === id;

function open(id: string) {
  void run('打开图纸', async () => {
    await openDrawing(id);
    emit('close');
  });
}

function create(copy: boolean) {
  void run('新建图纸', async () => {
    const drawing = copy ? copyOfCurrent() : blankDrawing();
    if (!drawing) return;
    await put(drawing);
    await reload();
    await openDrawing(drawing.id);
    setEditing(true); // 新建的图纸直接进编辑模式，马上可以往上放图元
    emit('close');
  });
}

function startRename(d: DrawingMeta) {
  renaming.value = d.id;
  newName.value = d.name;
}

function saveRename() {
  const id = renaming.value;
  const name = newName.value.trim();
  if (!name) {
    error.value = '名称不能为空';
    return;
  }
  if (name === ui.drawings.find((d) => d.id === id)?.name) {
    renaming.value = '';
    return;
  }
  void run('重命名', async () => {
    // 接口按整张图纸保存，改名也要先取回来再存回去
    const check = validateEnvelope(await get(id));
    if (!check.envelope) throw new Error(`图纸「${id}」内容不合法：${check.error}`);
    await put({ ...check.envelope, name });
    renaming.value = '';
    await reload();
  });
}

function askDelete(id: string) {
  if (confirming.value !== id) {
    // 两步确认：第一次点变成"确认删除"，3 秒内不再点就恢复
    confirming.value = id;
    clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => (confirming.value = ''), 3000);
    return;
  }
  clearTimeout(confirmTimer);
  confirming.value = '';
  void run('删除图纸', async () => {
    await remove(id);
    clearDraft(id); // 它的草稿也不留了
    drafts.delete(id);
    await reload();
    if (ui.drawingId === id) await openDrawing(homeDrawing());
  });
}

const time = (iso?: string) => (iso ? new Date(iso).toLocaleString('zh-CN', { hour12: false }) : '');
</script>

<template>
  <div class="pages-mask" @click="emit('close')"></div>
  <aside class="pages" aria-label="页面列表">
    <header class="pages-head">
      <strong>页面</strong>
      <button class="pages-x" title="关闭（Esc）" @click="emit('close')">✕</button>
    </header>

    <h4>内置页</h4>
    <div v-for="p in builtin" :key="p.id" :class="{ row: true, on: isOpen(p.id) }">
      <button class="grow" @click="open(p.id)">
        <span class="name">{{ p.name }}</span>
        <span v-if="isOpen(p.id)" class="now">正在显示</span>
      </button>
    </div>

    <h4>我的图纸<small>存在工控机上</small></h4>
    <p v-if="unreachable" class="warn">工控机不可达，图纸列表取不到；内置页照常可用。请确认模拟器已启动（<code>npm run simulate</code>）。</p>
    <p v-else-if="!ui.drawings.length" class="dim">{{ ui.canEdit ? '还没有自己的图纸，从下面新建一张。' : '还没有自己的图纸。新建和修改请在电脑上操作。' }}</p>
    <div v-for="d in ui.drawings" :key="d.id" :class="{ row: true, on: isOpen(d.id) }">
      <form v-if="renaming === d.id" class="rename" @submit.prevent="saveRename" @keydown.esc.stop="renaming = ''">
        <input :ref="setRenameInput" v-model="newName" maxlength="40" aria-label="新的图纸名称" />
        <button type="submit">保存</button>
        <button type="button" @click="renaming = ''">取消</button>
      </form>
      <template v-else>
        <button class="grow" @click="open(d.id)">
          <span class="name">{{ d.name }}</span>
          <small>{{ time(d.updatedAt) }}</small>
          <span v-if="drafts.has(d.id)" class="unsaved" title="本机有没保存的修改">未保存</span>
          <span v-if="isOpen(d.id)" class="now">正在显示</span>
        </button>
        <template v-if="ui.canEdit">
          <button title="重命名" @click="startRename(d)">重命名</button>
          <button :class="{ danger: confirming === d.id }" :title="confirming === d.id ? '再点一次确认删除' : '删除'" @click="askDelete(d.id)">
            {{ confirming === d.id ? '确认删除' : '删除' }}
          </button>
        </template>
      </template>
    </div>

    <div v-if="ui.canEdit" class="actions">
      <button :disabled="busy" @click="create(false)">新建空白图纸</button>
      <button :disabled="busy" @click="create(true)">复制当前页</button>
    </div>

    <p v-if="error" class="error">{{ error }}</p>
  </aside>
</template>

<style scoped>
/* 面板盖在画布上：蒙层接住画布上的点击（点到外面就关），面板自己接收事件 */
.pages-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: calc(var(--toolbar-bottom) + 44px);
  pointer-events: auto;
}
.pages {
  position: fixed;
  right: var(--toolbar-right);
  bottom: calc(var(--toolbar-bottom) + 44px);
  width: min(400px, calc(100vw - 24px));
  max-height: min(72vh, 600px);
  overflow-y: auto;
  padding: 12px 12px 10px;
  border-radius: 14px;
  border: 1px solid rgba(120, 190, 255, 0.28);
  background: rgba(10, 18, 36, 0.94);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
  pointer-events: auto;
  color: var(--text);
}
.pages-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 6px 6px 10px;
}
.pages-head strong {
  font-size: 15px;
  letter-spacing: 1px;
}
.pages h4 {
  margin: 10px 10px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 1px;
}
.pages h4 small {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 400;
}
.row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 10px;
}
.row:hover {
  background: rgba(120, 190, 255, 0.08);
}
.row.on {
  background: rgba(56, 225, 255, 0.1);
}
.pages button {
  appearance: none;
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(120, 190, 255, 0.22);
  background: transparent;
  color: var(--dim);
  font: 500 13px/1.2 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s, background 0.15s;
}
.pages button:hover {
  color: var(--text);
  border-color: rgba(120, 190, 255, 0.6);
}
.pages button:disabled {
  opacity: 0.5;
  cursor: default;
}
.pages button.grow {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 12px;
  border-color: transparent;
  text-align: left;
}
.row.on button.grow {
  border-color: transparent;
}
.pages button.grow:hover {
  border-color: transparent;
  background: transparent;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  color: var(--text);
}
.pages button.grow small {
  font-size: 11px;
  color: var(--dim);
  white-space: nowrap;
}
.now {
  font-size: 11px;
  color: var(--cyan);
  white-space: nowrap;
}
.unsaved {
  font-size: 11px;
  color: #ffc46b;
  white-space: nowrap;
}
.pages button.danger {
  color: #ff8a8a;
  border-color: rgba(255, 77, 79, 0.6);
}
.pages button.danger:hover {
  background: rgba(255, 77, 79, 0.14);
}
.pages-x {
  width: 28px;
  height: 28px;
  padding: 0 !important;
  border-radius: 50% !important;
}
.rename {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.rename input {
  flex: 1;
  min-width: 0;
  appearance: none;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--cyan);
  background: rgba(4, 7, 14, 0.8);
  color: var(--text);
  font: 500 14px/1.2 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  outline: none;
}
.actions {
  display: flex;
  gap: 8px;
  margin: 10px 10px 2px;
}
.actions button {
  flex: 1;
  padding: 7px 10px;
  background: rgba(56, 225, 255, 0.1);
  color: var(--text);
  border-color: rgba(56, 225, 255, 0.45);
}
.actions button:hover {
  background: rgba(56, 225, 255, 0.18);
}
.pages p {
  margin: 8px 10px 2px;
  font-size: 13px;
  line-height: 1.5;
}
.pages .dim {
  color: var(--dim);
}
.pages .warn {
  color: #ffc46b;
}
.pages .error {
  color: #ff8a8a;
}
.pages code {
  font-family: Consolas, 'Cascadia Mono', monospace;
  color: var(--cyan);
}
@media (max-width: 600px) {
  .pages {
    right: 12px;
  }
}
</style>
