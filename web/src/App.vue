<script setup lang="ts">
// 应用壳：按 store 里的状态渲染界面组件（界面层盖在画布上，画布本身在 index.html 里），并启动运行时。
//
// 编辑器（editor/）用了界面组件库，体积大：只有能编辑的设备进了编辑模式才下载，所以是动态引入的。
//
import { defineAsyncComponent, nextTick, ref, watch } from 'vue';
import { boot, currentName, relayout, restoreDraft, setEditing } from './runtime/canvas';
import { link, ui } from './store';
import { clearDraft, draftTime, hasDraft } from './drawings/drafts';
import OfflineBanner from './ui/OfflineBanner.vue';
import PhoneHint from './ui/PhoneHint.vue';
import Toolbar from './ui/Toolbar.vue';

const Editor = defineAsyncComponent(() => import('./editor/Editor.vue'));

// 断线横幅出现或消失时，画布要让出或收回顶部的 46px（body.stale，见 style.css）。
// 引擎只监听 window.resize、不观察自身尺寸，所以布局一变就得主动同步：
// 等 Vue 把横幅渲染出来，再让画布重新量尺寸并适配窗口。
watch(
  () => ui.mode === 'run' && link.status !== 'online',
  async (stale) => {
    document.body.classList.toggle('stale', stale);
    await nextTick();
    relayout();
  },
  { immediate: true },
);

// 手机版布局：画布让出底部 56px 给工具条（body.phone，见 style.css）。同步方式同上
watch(
  () => ui.phoneLayout,
  async (phone) => {
    document.body.classList.toggle('phone', phone);
    await nextTick();
    relayout();
  },
  { immediate: true },
);

// 启动时地址参数指定的图纸打不开（工控机不可达、图纸不存在或内容不合法）：画布已经回到默认页，这里把原因告诉使用者
const notice = ref('');
boot().then((message) => (notice.value = message ?? ''));

// 这张图纸在本机留有没保存的草稿：问一下是恢复还是丢弃。
// 不处理就进了编辑模式也没关系，编辑器会直接接着改草稿里的内容。不能编辑的设备上不问（进了编辑模式也没法改）
const draftId = ref('');
const draftAt = ref<Date | null>(null);
watch(
  [() => ui.drawingId, () => ui.mode, () => ui.canEdit],
  ([id]) => {
    const found = ui.mode === 'run' && ui.canEdit && hasDraft(id);
    draftId.value = found ? id : '';
    draftAt.value = found ? draftTime(id) : null;
  },
  { immediate: true },
);
async function restore() {
  if (restoreDraft(draftId.value)) setEditing(true);
  draftId.value = '';
}
function discard() {
  clearDraft(draftId.value);
  draftId.value = '';
}
const when = (d: Date) => d.toLocaleString('zh-CN', { hour12: false });
</script>

<template>
  <OfflineBanner v-if="ui.mode === 'run' && link.status !== 'online'" />
  <div v-if="draftId" class="draft-bar" role="status">
    <span>「{{ currentName() }}」有 {{ draftAt ? when(draftAt) : '' }} 没保存的修改</span>
    <button @click="restore">恢复</button>
    <button @click="discard">丢弃</button>
  </div>
  <div v-if="notice" class="notice" role="alert" title="点一下关闭" @click="notice = ''">{{ notice }}</div>
  <Toolbar />
  <PhoneHint />
  <Editor v-if="ui.mode === 'edit'" />
</template>

<style>
/* 两条提示，显示在断线横幅下方 */
.notice,
.draft-bar {
  position: fixed;
  top: 58px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(760px, calc(100vw - 24px));
  padding: 9px 16px;
  border-radius: 999px;
  font: 500 13px/1.4 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
  pointer-events: auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.notice {
  border: 1px solid rgba(255, 196, 107, 0.55);
  background: rgba(40, 26, 8, 0.95);
  color: #ffc46b;
}
/* 两条提示同时出现时上下排开 */
.draft-bar ~ .notice {
  top: 104px;
}
.draft-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(56, 225, 255, 0.45);
  background: rgba(6, 20, 34, 0.96);
  color: var(--text);
  cursor: default;
  z-index: 20;
  overflow: visible; /* 按钮不裁；文字那一段自己省略 */
}
.draft-bar span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.draft-bar button {
  flex-shrink: 0;
  appearance: none;
  padding: 3px 12px;
  border-radius: 999px;
  border: 1px solid rgba(56, 225, 255, 0.55);
  background: rgba(56, 225, 255, 0.12);
  color: var(--cyan);
  font: 600 12px/1.4 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
}
.draft-bar button:hover {
  background: rgba(56, 225, 255, 0.24);
}
</style>
