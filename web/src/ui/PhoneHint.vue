<script setup lang="ts">
// 只读设备上的提示：手机上告诉使用者怎么缩放、切换，以及编辑要去电脑上；其它不能编辑的屏幕说明原因。
// 显示 6 秒后自动消失，点一下立即消失。入口部分不用组件库（手机也会下载它）。
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ui } from '../store';

const message = computed(() =>
  ui.phoneLayout
    ? '手机版：双指缩放和平移，单指点页签切换。编辑请在电脑上操作'
    : '这台设备只能查看。要编辑图纸，请用带鼠标的电脑，并把窗口拉宽到 900 像素以上',
);
// 只在不能编辑的设备上出现
const shown = ref(!ui.canEdit);
let timer: ReturnType<typeof setTimeout> | undefined;
onMounted(() => (timer = setTimeout(() => (shown.value = false), 6000)));
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <div v-if="!ui.canEdit && shown" class="phone-hint" role="status" title="点一下关闭" @click="shown = false">{{ message }}</div>
</template>

<style scoped>
/* 贴在右下角工具条的上方，跟着工具条上移（断线横幅出现时） */
.phone-hint {
  position: fixed;
  right: 12px;
  bottom: calc(var(--toolbar-bottom) + 50px);
  max-width: calc(100vw - 24px);
  padding: 9px 16px;
  border-radius: 12px;
  border: 1px solid rgba(56, 225, 255, 0.4);
  background: rgba(6, 20, 34, 0.95);
  color: var(--text);
  font: 500 13px/1.5 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  pointer-events: auto;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
}
</style>
