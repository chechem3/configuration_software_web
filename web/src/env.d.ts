/// <reference types="vite/client" />

// 让 TypeScript 认识 .vue 文件（脚本里写 tsc --noEmit 时用；vue-tsc 会直接读 .vue 里的真实类型）
declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}
