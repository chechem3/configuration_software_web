<script setup lang="ts">
// 右下角小工具条：手机版（只在手机版布局下出现）/ 页面 / 编辑 / 适配 / 导出。落在图纸页脚那一行里，不遮挡内容。
// 电脑之外的设备不能编辑：不渲染编辑按钮。手机版布局下多一个"手机版"按钮，看别的图纸时点它回来。
import { computed, ref, watch } from 'vue';
import { currentName, fit, homeDrawing, meta2d, openDrawing, setEditing } from '../runtime/canvas';
import { MOBILE_DRAWING } from '../drawings/builtin';
import { ui } from '../store';
import PageList from './PageList.vue';

const editing = computed(() => ui.mode === 'edit');
const onMobile = computed(() => ui.phoneLayout && ui.drawingId === MOBILE_DRAWING);
const pagesTitle = computed(() => (ui.canEdit ? '打开别的图纸，或新建、重命名、删除自己的图纸' : '打开别的图纸'));
const pagesOpen = ref(false);
// 进编辑模式时收起页面列表（编辑面板要用这块地方）
watch(editing, (on) => {
  if (on) pagesOpen.value = false;
});

function exportJson() {
  const blob = new Blob([JSON.stringify(meta2d.getData(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `组态-${currentName()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
</script>

<template>
  <PageList v-if="pagesOpen" @close="pagesOpen = false" />
  <div class="tools">
    <button v-if="ui.phoneLayout" :class="{ on: onMobile }" title="回到手机版图纸" @click="openDrawing(homeDrawing())">手机版</button>
    <button :class="{ on: pagesOpen }" :title="pagesTitle" @click="pagesOpen = !pagesOpen">页面</button>
    <button v-if="ui.canEdit" :class="{ on: editing }" title="进入组态编辑模式：可以拖动、缩放、增删图元" @click="setEditing(!editing)">
      {{ editing ? '退出编辑' : '编辑模式' }}
    </button>
    <button title="恢复自动适配窗口" @click="fit()">适配窗口</button>
    <button title="把当前图纸导出为 JSON" @click="exportJson">导出组态 JSON</button>
  </div>
</template>

<style scoped>
.tools {
  position: fixed;
  /* 离窗口底边、右边的距离由 style.css 定：断线横幅出现时上移，编辑模式时让开右边的属性面板 */
  right: var(--toolbar-right);
  bottom: var(--toolbar-bottom);
  display: flex;
  gap: 8px;
  /* 界面层（#app）不拦截鼠标，工具条自己接收 */
  pointer-events: auto;
}
.tools button {
  appearance: none;
  /* 按钮的内边距和字号由 style.css 定：手机上手指点，按钮大一号 */
  padding: var(--tool-pad);
  border-radius: 999px;
  border: 1px solid rgba(120, 190, 255, 0.28);
  background: rgba(10, 18, 36, 0.72);
  color: var(--dim);
  font: 500 var(--tool-font) / 1 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition: color 0.15s, border-color 0.15s, background 0.15s;
}
.tools button:hover {
  color: var(--text);
  border-color: rgba(120, 190, 255, 0.6);
}
.tools button.on {
  color: #061018;
  background: var(--cyan);
  border-color: var(--cyan);
}
</style>
