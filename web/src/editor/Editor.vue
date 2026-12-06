<script setup lang="ts">
// 编辑器：进了编辑模式才下载、才挂载的界面（图元库、属性面板、图层列表，以及保存、撤销、重做、删除、适配）。
// 只有能编辑的设备会走到这里；界面组件库只在这个目录里用。
//
// 这里直接用引擎的编辑 API（与运行时是同一个 meta2d 实例）。图元对象属于引擎，不放进 Vue 的响应式数据：
// 选中的是什么，只留一份拷贝（selection）。
//
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { Mode, type Pen } from '@meta2d/core';
import { darkTheme, dateZhCN, NButton, NConfigProvider, zhCN, type GlobalThemeOverrides } from 'naive-ui';
import { ui } from '../store';
import { adoptDrawing, meta2d, relayout, restoreDraft, snapshot, toWorld } from '../runtime/canvas';
import { newId } from '../drawings/builtin';
import { DrawingsError, list, put, reason } from '../drawings/client';
import { clearDraft, saveDraft } from '../drawings/drafts';
import { isBuiltin, isSystemPen } from '../drawings/envelope';
import { PEN_MIME, type LibraryItem } from './catalog';
import DataSourceDialog from './DataSourceDialog.vue';
import LayersPanel from './LayersPanel.vue';
import LibraryPanel from './LibraryPanel.vue';
import PropertyPanel from './PropertyPanel.vue';

// 组件库的深色主题，主色换成现有界面的青色
const THEME: GlobalThemeOverrides = {
  common: {
    primaryColor: '#38e1ff',
    primaryColorHover: '#6bebff',
    primaryColorPressed: '#20c4e0',
    primaryColorSuppl: '#38e1ff',
    borderRadius: '10px',
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', 'Microsoft YaHei', system-ui, sans-serif",
  },
};

// ---- 画布上的状态（每次有变化重新读一遍）
const selection = shallowRef<Pen[]>([]); // 选中的图元（拷贝，不是引擎里的对象）
const version = ref(0); // 画布内容变一次加一：图层列表靠它知道该重读了
const history = reactive({ canUndo: false, canRedo: false });

function readHistory() {
  history.canUndo = meta2d.actionIndex >= 0;
  history.canRedo = meta2d.actionIndex < (meta2d.actions?.length ?? 0) - 1;
}
function refresh() {
  selection.value = meta2d.activePens.map((p) => structuredClone(p));
  version.value++;
  readHistory();
}

// ---- 没保存的修改：记在 store 里，并写一份草稿到本机
// 撤销栈的位置就是"改到哪一步"：引擎每做一步（拖动、改属性、加减图元）都会往栈里压一条。
// 页头的时钟每 250 ms 也会写画布，但那不进撤销栈，所以不会算成修改。
let savedIndex = -1; // 上次保存（或打开）时撤销栈的位置；-2 = 画布上的内容来自没保存的草稿
let seen = { index: -1, length: 0 }; // 上次看到的撤销栈位置
let draftTimer: ReturnType<typeof setTimeout> | undefined;
let added = 0;
// 数据源的修改不进引擎的撤销栈：单独记一个"改过"，保存之后才清
const sourceDirty = ref(false);
const dsOpen = ref(false); // 数据源配置对话框开着没

const saving = ref(false);
const status = reactive({ text: '', error: false });
const say = (text: string, error = false) => {
  status.text = text;
  status.error = error;
};

function writeDraft() {
  draftTimer = undefined;
  const envelope = snapshot();
  if (!envelope) return;
  if (ui.dirty) {
    if (!saveDraft(envelope)) say('草稿没能写进本机浏览器（存储空间不够），请及时点保存', true);
  } else {
    clearDraft(envelope.id); // 改回原样了（比如撤销到底），草稿就不需要了
  }
}

function onPatch() {
  refresh();
  // 撤销、重做之后，引擎要过一小会儿才把值写回主线程上的图元，再读一次才是新值
  setTimeout(refresh, 80);
  const index = meta2d.actionIndex;
  const length = meta2d.actions?.length ?? 0;
  if (index === seen.index && length === seen.length) return;
  seen = { index, length };
  ui.dirty = sourceDirty.value || index !== savedIndex;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 600); // 连续拖动时不用每一下都写
}

/** 数据源改了：算作没保存的修改，也写一份草稿 */
function onDatasource() {
  sourceDirty.value = true;
  ui.dirty = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 600);
  say('数据源已改：回到运行模式时按新的数据源重新连接，记得保存');
}

// ---- 加图元：点图元库加在画布中央，或者从图元库拖到画布上
async function add(item: LibraryItem, x: number, y: number) {
  const pen = { type: item.type, x: Math.round(x), y: Math.round(y), width: item.width, height: item.height, ...structuredClone(item.props ?? {}) };
  await meta2d.addPens([pen] as Pen[], Mode.Edit);
}
function addAtCenter(item: LibraryItem) {
  const rect = meta2d.getBoundingClientRect();
  const center = toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
  const n = added++ % 5; // 连着加同一个图元时错开一点，不至于全叠在一起
  void add(item, center.x - item.width / 2 + n * 24, center.y - item.height / 2 + n * 24);
}
function onDragOver(e: DragEvent) {
  if (!e.dataTransfer?.types.includes(PEN_MIME)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
}
function onDrop(e: DragEvent) {
  const raw = e.dataTransfer?.getData(PEN_MIME);
  if (!raw) return;
  e.preventDefault();
  try {
    const item = JSON.parse(raw) as LibraryItem;
    const p = toWorld(e.clientX, e.clientY);
    void add(item, p.x - item.width / 2, p.y - item.height / 2);
  } catch {
    /* 拖过来的不是图元库里的东西 */
  }
}

async function removeSelected() {
  // 背景和传感器是图纸的一部分，不删
  const pens = meta2d.activePens.filter((p) => !isSystemPen(String(p.id)));
  if (pens.length) await meta2d.deletePens(pens, Mode.Edit);
}

// ---- 保存到工控机
const onBuiltin = computed(() => isBuiltin(ui.drawingId));
const note = computed(() => {
  if (status.text) return status.text;
  if (onBuiltin.value) return '内置页不能覆盖：点保存会另存成一张新图纸';
  return ui.dirty ? '有没保存的修改' : '点画布上的图元改属性；从左边的图元库加图元';
});

async function save() {
  const envelope = snapshot();
  if (!envelope || saving.value) return;
  saving.value = true;
  status.text = '';
  try {
    const sourceId = envelope.id;
    if (isBuiltin(sourceId)) {
      envelope.id = newId();
      envelope.name = `${envelope.name} 副本`;
    }
    const saved = await put(envelope);
    if (draftTimer !== undefined) clearTimeout(draftTimer);
    clearDraft(sourceId);
    if (sourceId !== envelope.id) adoptDrawing(saved);
    savedIndex = meta2d.actionIndex; // 保存期间又改了的话，下一次改动照样会标成"没保存"
    sourceDirty.value = false;
    ui.dirty = false;
    say(sourceId === envelope.id ? '已保存到工控机' : `内置页不能覆盖，已另存为「${saved.name}」`);
    void list().then((all) => (ui.drawings = all), () => {});
  } catch (e) {
    say(e instanceof DrawingsError ? `${e.message}${e.field ? `（字段：${e.field}）` : ''}` : `保存失败：${reason(e)}`, true);
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  meta2d.on('active', refresh);
  meta2d.on('patch', onPatch);
  meta2d.addEventListener('dragover', onDragOver);
  meta2d.addEventListener('drop', onDrop);
  // 画布让出左右两块面板的宽度（body.editing，见 style.css）；面板渲染出来后让引擎重新量尺寸
  document.body.classList.add('editing');
  await nextTick();
  relayout();
  if (restoreDraft(ui.drawingId)) {
    // 运行模式下的"恢复草稿"提示没处理就进了编辑模式：按恢复处理，直接接着改
    savedIndex = -2;
    say('已载入上次没保存的修改，记得保存');
  } else {
    meta2d.fitView(); // 整页放进两块面板之间
  }
  seen = { index: meta2d.actionIndex, length: meta2d.actions?.length ?? 0 };
  refresh();
});

onUnmounted(() => {
  meta2d.off('active', refresh);
  meta2d.off('patch', onPatch);
  meta2d.removeEventListener('dragover', onDragOver);
  meta2d.removeEventListener('drop', onDrop);
  if (draftTimer !== undefined) {
    clearTimeout(draftTimer);
    writeDraft(); // 最后一下改动还没写草稿就退出了编辑模式：现在写
  }
  document.body.classList.remove('editing');
  relayout();
});
</script>

<template>
  <n-config-provider :theme="darkTheme" :theme-overrides="THEME" :locale="zhCN" :date-locale="dateZhCN">
    <div class="ed-bar">
      <span class="ed-note" :class="{ bad: status.error, ok: !status.error && status.text }">{{ note }}</span>
      <div class="ed-tools">
        <n-button type="primary" size="small" :loading="saving" :disabled="!ui.dirty" title="保存到工控机" @click="save">保存</n-button>
        <n-button size="small" :disabled="!history.canUndo" title="撤销（画布上按 Ctrl+Z）" @click="meta2d.undo()">撤销</n-button>
        <n-button size="small" :disabled="!history.canRedo" title="重做（画布上按 Ctrl+Y）" @click="meta2d.redo()">重做</n-button>
        <n-button size="small" :disabled="!selection.length" title="删除选中的图元（背景和传感器不会删）" @click="removeSelected">删除</n-button>
        <n-button size="small" title="整页放进窗口" @click="meta2d.fitView()">适配</n-button>
        <n-button size="small" title="这张图纸的数据从哪来：地址、推送频率、数据点" @click="dsOpen = true">数据源</n-button>
      </div>
    </div>
    <DataSourceDialog v-model:show="dsOpen" @changed="onDatasource" />
    <LibraryPanel @add="addAtCenter" />
    <div class="ed-right">
      <PropertyPanel :pen="selection[0] ?? null" :count="selection.length" @datasource="dsOpen = true" />
      <LayersPanel :version="version" />
    </div>
  </n-config-provider>
</template>

<style scoped>
/* 界面层（#app）不拦截鼠标，编辑器的每块自己接收 */
/* 编辑条贴在画布区域的左下角，和右下角的主工具条同一行：
   图纸顶部是页头和页签，不放东西压着（竖屏的图纸填满画布高度时，页签就在画布最上沿） */
.ed-bar {
  position: fixed;
  left: calc(var(--panel-left) + 12px);
  right: calc(var(--toolbar-right) + 384px); /* 给主工具条让出位置 */
  bottom: var(--toolbar-bottom);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  pointer-events: none;
}
.ed-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  pointer-events: auto;
}
.ed-note {
  padding-left: 2px;
  font: 500 13px/1.4 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  color: var(--dim);
}
.ed-note:empty {
  display: none;
}
/* 画布区域窄到放不下并排的两条（窗口不到 1240px）时，编辑条挪到主工具条上方 */
@media (max-width: 1239px) {
  .ed-bar {
    right: var(--toolbar-right);
    bottom: calc(var(--toolbar-bottom) + 36px);
  }
}
.ed-note.ok {
  color: var(--cyan);
}
.ed-note.bad {
  color: #ff8a8a;
}
.ed-right {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--panel-right);
  display: flex;
  flex-direction: column;
  gap: 1px;
  pointer-events: auto;
  background: rgba(2, 5, 12, 0.9);
  border-left: 1px solid rgba(120, 190, 255, 0.16);
}
</style>
