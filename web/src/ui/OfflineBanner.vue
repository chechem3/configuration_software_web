<script setup lang="ts">
// 数据中断时页面顶部的一条状态条。出现时画布让出顶部 46px 并降低亮度（body.stale，见 style.css），不遮挡任何内容。
import { WS_URL } from '../drawings/builtin';
import { link } from '../store';

// 横幅里只显示主机和路径，不带 ws://
const wsLabel = WS_URL.replace(/^wss?:\/\//, '');
</script>

<template>
  <div class="offline" role="status">
    <span class="offline-dot"></span>
    <strong>没有收到 CAN 信号</strong>
    <small>
      请确认模拟器已启动：<code>npm run simulate</code>（ws://<span>{{ wsLabel }}</span>）· <span>{{ link.retryText }}</span>
    </small>
  </div>
</template>

<style scoped>
.offline {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: linear-gradient(90deg, rgba(40, 12, 16, 0.96), rgba(52, 14, 18, 0.96), rgba(40, 12, 16, 0.96));
  border-bottom: 1px solid rgba(255, 77, 79, 0.55);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
}
.offline strong {
  font-size: 15px;
  color: #ff8a8a;
  letter-spacing: 0.5px;
}
.offline small {
  font-size: 13px;
  color: var(--dim);
}
.offline code {
  font-family: Consolas, 'Cascadia Mono', monospace;
  color: var(--cyan);
}
.offline-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--red);
  box-shadow: 0 0 14px var(--red);
  animation: blink 0.9s ease-in-out infinite;
}
@keyframes blink {
  50% {
    opacity: 0.25;
  }
}
</style>
