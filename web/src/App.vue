<script setup lang="ts">
// 应用壳：按 store 里的状态渲染界面组件（界面层盖在画布上，画布本身在 index.html 里），并启动运行时。
import { nextTick, watch } from 'vue';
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

boot();
</script>

<template>
  <OfflineBanner v-if="ui.mode === 'run' && link.status !== 'online'" />
  <Toolbar />
</template>
