// 运行方式核对（只读仓库）：按 README 的方式启动模拟器，连一个订阅端统计 8 秒，读状态页，然后结束。
// 用法：node run_check.mjs <仓库根目录> <输出目录>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const [repo, outDir] = process.argv.slice(2);
const WebSocket = createRequire(join(repo, 'package.json'))('ws');
const out = [];
const log = (...a) => {
  const line = a.join(' ');
  out.push(line);
  console.log(line);
};

log('$ node simulator/index.mjs   （在仓库根目录，默认 8765 端口、50 Hz）');
const sim = spawn(process.execPath, [join(repo, 'simulator', 'index.mjs')], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
let simOut = '';
sim.stdout.on('data', (d) => (simOut += d));
sim.stderr.on('data', (d) => (simOut += d));

let status;
for (let i = 0; i < 40 && !status; i++) {
  await new Promise((r) => setTimeout(r, 250));
  try {
    status = await (await fetch('http://127.0.0.1:8765/status')).json();
  } catch {}
}
if (!status) {
  log('模拟器 10 秒内没有在 8765 端口应答');
  sim.kill();
  process.exit(1);
}
log('--- 模拟器启动时打印 ---');
log(simOut.trim());

log('--- GET /status（节选） ---');
const { frame, ...rest } = status;
log(JSON.stringify(rest, null, 1));
const page = await fetch('http://127.0.0.1:8765/');
const html = await page.text();
log(`--- GET /（状态页）--- ${page.status} ${page.headers.get('content-type')}，${html.length} 字符，<title>${html.match(/<title>(.*?)<\/title>/)?.[1]}</title>`);

log('--- WebSocket ws://127.0.0.1:8765/can：一个订阅端，逐秒统计 ---');
const ws = new WebSocket('ws://127.0.0.1:8765/can');
await new Promise((resolve, reject) => {
  ws.on('open', resolve);
  ws.on('error', reject);
});
let first = null;
const t0 = Date.now();
let sec = 0;
let n = 0;
let bytes = 0;
let total = 0;
const perSec = [];
ws.on('message', (data) => {
  if (!first) first = data.toString();
  n++;
  bytes += data.length;
  total++;
});
while (sec < 8) {
  await new Promise((r) => setTimeout(r, 1000));
  sec++;
  perSec.push(n);
  log(`第 ${sec} 秒：${n} 条，平均 ${(bytes / Math.max(1, n)).toFixed(0)} 字节/条`);
  n = 0;
  bytes = 0;
}
log(`8 秒共 ${total} 条，平均 ${((total / (Date.now() - t0)) * 1000).toFixed(1)} 条/秒`);
log('--- 第一条报文原文 ---');
log(first);
ws.close();

const status2 = await (await fetch('http://127.0.0.1:8765/status')).json();
log(`--- 订阅端连着时再读 /status：clients=${status2.clients}，measured_hz=${status2.measured_hz} ---`);
writeFileSync(join(outDir, 'status_sample.json'), JSON.stringify(status2, null, 2));

sim.kill();
await new Promise((r) => setTimeout(r, 500));
writeFileSync(join(outDir, 'run_check.txt'), out.join('\n') + '\n');
process.exit(0);
