// 加载过程实测（只读仓库）：用带请求日志的静态服务器托管 web/dist，用无头浏览器打开首页 9 秒，
// 记录浏览器按顺序取了哪些文件，以及模拟器是否被连上。需要先 npm run build 生成 web/dist。
// 用法：node load_trace.mjs <仓库根目录> <输出目录> [浏览器可执行文件]
// 默认浏览器路径是 Windows 上的 Edge；其它系统请传入 chrome 或 chromium 的路径。
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [repo, outDir, edgeArg] = process.argv.slice(2);
const browser = edgeArg ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dist = normalize(join(repo, 'web', 'dist'));
const WEB_PORT = 8080;
const SIM_PORT = 8765;
const jsonl = join(outDir, 'load_requests.jsonl');

// ---------- 带请求日志的静态服务器 ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const t0 = Date.now();
let seq = 0;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let file = normalize(join(dist, url.pathname));
  if (file !== dist && !file.startsWith(dist + sep)) {
    res.writeHead(403).end();
    return;
  }
  let body;
  try {
    body = await readFile(file);
  } catch {
    file = join(dist, 'index.html');
    body = await readFile(file);
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(body);
  appendFileSync(jsonl, JSON.stringify({ n: ++seq, ms: Date.now() - t0, path: url.pathname, bytes: body.length }) + '\n');
});

// ---------- 流程 ----------
const sim = spawn(process.execPath, [join(repo, 'simulator', 'index.mjs')], { stdio: 'ignore' });
let status;
for (let i = 0; i < 40 && !status; i++) {
  await delay(250);
  try {
    status = await (await fetch(`http://127.0.0.1:${SIM_PORT}/status`)).json();
  } catch {}
}
if (!status) {
  console.error('模拟器 10 秒内没有应答');
  sim.kill();
  process.exit(1);
}

rmSync(jsonl, { force: true });
await new Promise((resolve) => server.listen(WEB_PORT, '127.0.0.1', resolve));
const profile = join(outDir, 'edge-profile');
mkdirSync(profile, { recursive: true });
const tab = spawn(browser, ['--headless=new', '--no-first-run', `--user-data-dir=${profile}`, '--window-size=1600,900', `http://127.0.0.1:${WEB_PORT}/`], { stdio: 'ignore' });

await delay(6000);
const whileOpen = await (await fetch(`http://127.0.0.1:${SIM_PORT}/status`)).json();
await delay(3000);
try {
  if (process.platform === 'win32') execSync(`taskkill /pid ${tab.pid} /T /F`, { stdio: 'ignore' });
  else tab.kill('SIGKILL');
} catch {}
await delay(800);
await new Promise((resolve) => server.close(resolve));
sim.kill();
await delay(500);
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
} catch {}

// ---------- 输出 ----------
const rows = (await readFile(jsonl, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
const total = rows.reduce((sum, r) => sum + r.bytes, 0);
const span = rows.length ? rows[rows.length - 1].ms - rows[0].ms : 0;
const lines = [
  `无头浏览器打开 http://127.0.0.1:${WEB_PORT}/ 时的 HTTP 请求（${new Date().toISOString()}）`,
  `按响应完成的先后排列；共 ${rows.length} 个请求、${total} 字节，首个到末个相隔 ${span} ms`,
  '',
];
for (const r of rows) lines.push(`${String(r.n).padStart(2)}  ${String(r.ms).padStart(5)} ms  ${String(r.bytes).padStart(7)} B  ${r.path}`);
const text = lines.join('\n') + '\n';
writeFileSync(join(outDir, 'load_requests.txt'), text);
writeFileSync(join(outDir, 'load_status.json'), JSON.stringify(whileOpen, null, 2));
console.log(text);
console.log(`页面打开期间模拟器 /status：clients=${whileOpen.clients}，measured_hz=${whileOpen.measured_hz}`);
process.exit(0);
