<script setup lang="ts">
// 右下角小工具条：编辑 / 适配 / 导出。落在图纸页脚那一行里，不遮挡内容。
import { computed } from 'vue';
import { currentName, fit, meta2d, setEditing } from '../runtime/canvas';
import { ui } from '../store';

const editing = computed(() => ui.mode === 'edit');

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
  <div class="tools">
    <button :class="{ on: editing }" title="进入组态编辑模式：可以拖动、缩放、增删图元" @click="setEditing(!editing)">
      {{ editing ? '退出编辑' : '编辑模式' }}
    </button>
    <button title="恢复自动适配窗口" @click="fit()">适配窗口</button>
    <button title="把当前图纸导出为 JSON" @click="exportJson">导出组态 JSON</button>
  </div>
</template>

<style scoped>
.tools {
  position: fixed;
  right: 26px;
  bottom: 7px;
  display: flex;
  gap: 8px;
  /* 界面层（#app）不拦截鼠标，工具条自己接收 */
  pointer-events: auto;
}
/* 断线横幅占了顶部，画布整体下移，工具条跟着画布底边走 */
:global(body.stale) .tools {
  bottom: 53px;
}
.tools button {
  appearance: none;
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(120, 190, 255, 0.28);
  background: rgba(10, 18, 36, 0.72);
  color: var(--dim);
  font: 500 13px/1 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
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
