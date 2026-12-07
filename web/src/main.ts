//
// 入口：只负责创建并挂载 Vue 应用。
// 画布是 index.html 里的静态元素，运行时在 runtime/，界面从 App.vue 开始。
//
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
