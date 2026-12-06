<script setup lang="ts">
// 应用壳：按 store 里的状态渲染界面组件（界面层盖在画布上，画布本身在 index.html 里），并启动运行时。
import { nextTick, ref, watch } from 'vue';
import { boot, relayout } from './runtime/canvas';
import { link, ui } from './store';
import OfflineBanner from './ui/OfflineBanner.vue';
import Toolbar from './ui/Toolbar.vue';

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

// 启动时地址参数指定的图纸打不开（工控机不可达、图纸不存在或内容不合法）：画布已经回到默认页，这里把原因告诉使用者
const notice = ref('');
boot().then((message) => (notice.value = message ?? ''));
</script>

<template>
  <OfflineBanner v-if="ui.mode === 'run' && link.status !== 'online'" />
  <div v-if="notice" class="notice" role="alert" title="点一下关闭" @click="notice = ''">{{ notice }}</div>
  <Toolbar />
</template>

<style>
/* 一条可以点掉的提示，显示在断线横幅下方 */
.notice {
  position: fixed;
  top: 58px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(720px, calc(100vw - 24px));
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid rgba(255, 196, 107, 0.55);
  background: rgba(40, 26, 8, 0.95);
  color: #ffc46b;
  font: 500 13px/1.4 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
  pointer-events: auto;
}
</style>
