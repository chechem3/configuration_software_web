#!/usr/bin/env node
/**
 * 一条命令启动整个 demo：同时拉起"CAN 信号模拟器"和"Web 服务"两个独立进程，
 * 任一个退出（或按 Ctrl+C）时把另一个也收掉。
 *
 *   node scripts/demo.mjs            # 生产模式：先用 vite build 打包，再起静态服务（http://localhost:8080）
 *   node scripts/demo.mjs --dev      # 开发模式：起 Vite 开发服务器（http://localhost:5173）
 *   node scripts/demo.mjs --no-build # 生产模式但不重新打包（沿用已有的 web/dist）
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const args = new Set(process.argv.slice(2));
const dev = args.has('--dev');
const skipBuild = args.has('--no-build');
const PORT = dev ? 5173 : 8080;

const children = new Set();
function run(name, cmd, cmdArgs, cwd) {
  const child = spawn(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('exit', (code) => {
    children.delete(child);
    console.log(`[demo] ${name} 已退出（代码 ${code ?? 'null'}）`);
    shutdown(code ?? 0);
  });
  children.add(child);
  return child;
}

let closing = false;
function shutdown(code) {
  if (closing) return;
  closing = true;
  for (const child of children) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

/** 跑一个"跑完就结束"的步骤（比如打包）。它不算常驻服务，退出不触发整体关闭。 */
function runOnce(name, cmd, cmdArgs, cwd) {
  return new Promise((resolve) => {
    const child = spawn(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
    child.on('error', (error) => {
      console.error(`[demo] ${name} 无法启动：${error.message}`);
      resolve(1);
    });
    child.on('exit', (code) => {
      if (code !== 0) console.error(`[demo] ${name} 失败（退出码 ${code ?? 'null'}）`);
      resolve(code ?? 1);
    });
  });
}

function lanUrls(protocol) {
  const urls = [`${protocol}://localhost:${PORT}/`];
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === 'IPv4' && !net.internal) urls.push(`${protocol}://${net.address}:${PORT}/`);
    }
  }
  return urls;
}

function waitHttp(url, timeoutMs = 60000) {
  const start = Date.now();
  return new Promise((resolve) => {
    const probe = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve(true);
        })
        .on('error', () => {
          if (Date.now() - start > timeoutMs) resolve(false);
          else setTimeout(probe, 400);
        });
    };
    probe();
  });
}

// 1) 模拟器（扮演工控机）
run('CAN 信号模拟器', process.execPath, [path.join(ROOT, 'simulator', 'index.mjs')], ROOT);

// 2) Web 服务
if (!dev && !skipBuild) {
  const code = await runOnce('vite build', 'npx', ['vite', 'build'], WEB);
  if (code !== 0) {
    console.error('[demo] 打包失败，demo 不启动。');
    shutdown(1);
  }
}
if (!closing && !dev && !existsSync(path.join(WEB, 'dist', 'index.html'))) {
  console.error('[demo] 没有找到 web/dist。请先执行 npm run build，或去掉 --no-build。');
  shutdown(1);
}
if (!closing) {
  run(dev ? 'Vite 开发服务器' : 'Web 服务', 'npx', dev ? ['vite', '--host', '0.0.0.0'] : ['vite', 'preview'], WEB);
  const ok = await waitHttp(`http://localhost:${PORT}/`);
  if (ok) {
    console.log('\n[demo] 已就绪，在浏览器里打开（局域网内其他设备也可以）：');
    for (const u of lanUrls('http')) console.log(`[demo]   ${u}`);
    console.log('[demo] 按 Ctrl+C 结束。\n');
  } else {
    console.error(`[demo] Web 服务在 60 秒内没有就绪（http://localhost:${PORT}/）。`);
    shutdown(1);
  }
}
