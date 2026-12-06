import { readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const pensDir = join(root, 'public', 'pens');

// 页面是一个纯静态站点：npm run build 之后用 npm start（vite preview）或任意静态服务器托管即可。
// 局域网里的其他设备直接访问 http://<这台机器的IP>:8080/
export default defineConfig({
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 8080 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  optimizeDeps: {
    // 开发模式专用：@meta2d/core 用 4 个 Worker 渲染，Worker 文件路径依赖"源码相对路径"。
    // 依赖预构建会把这些路径打平，所以把它排除；它依赖的 CommonJS 包 @lvcabral/upng 则单独预构建。
    // 生产构建（vite build）不走这条路，不需要这段配置。
    exclude: ['@meta2d/core'],
    include: ['@meta2d/core > @lvcabral/upng'],
  },
  plugins: [
    // 编译 .vue 文件（界面层）
    vue(),
    {
      name: 'serve-pens-raw',
      configureServer(server) {
        // 开发模式专用：引擎的 Worker 用 import() 加载 /pens/index.js（自定义图元库）。
        // Vite 不允许从源码导入 public 目录里的文件（会报 "This file is in /public"），这里把 /pens/ 下的请求
        // 按静态文件原样返回，绕过它的转换流程。生产构建时 public/pens 原样拷进 dist，不需要这段。
        server.middlewares.use((req, res, next) => {
          const url = req.url ?? '';
          if (!url.startsWith('/pens/')) return next();
          const file = join(pensDir, url.slice('/pens/'.length).split('?')[0]);
          if (!file.startsWith(pensDir + sep)) {
            res.statusCode = 403;
            res.end();
            return;
          }
          try {
            const body = readFileSync(file);
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(body);
          } catch {
            res.statusCode = 404;
            res.end();
          }
        });
      },
    },
  ],
});
