#!/usr/bin/env node
/**
 * 卡死的订阅端：连上模拟器，正常收几秒数据，然后停止读取（相当于浏览器标签页被挂起、手机卡死、设备不再收数据）。
 * 用来在现场确认模拟器的拥塞保护有没有生效（见 simulator/index.mjs 里的 broadcast）：
 *
 *   node scripts/stalled-client.mjs                          # 连 ws://localhost:8765/can，收 5 秒后停止读取，再观察 2 分钟
 *   node scripts/stalled-client.mjs --url ws://192.168.1.10:8765/can --stall-after 3000 --duration 60000
 *   node scripts/stalled-client.mjs --require-disconnect    # 停止读取 30 秒后还没被服务端断开 → 以非零码退出（给验收脚本用）
 *
 * 期间每 10 秒打印一次 /status 里这条连接的积压字节数、丢帧数，以及模拟器的进程内存。
 * 没有拥塞保护的模拟器：积压和内存一直涨，连接也不会断。积压涨到 16 KB 左右就不再涨、内存基本不变、
 * 30 秒后被断开，说明保护生效了。
 */
import http from 'node:http';
import { WebSocket } from 'ws';

// ---------------------------------------------------------------- 参数
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const URL_CAN = args.url ?? 'ws://localhost:8765/can';
const STALL_AFTER = Number(args['stall-after'] ?? 5000);
const DURATION = Number(args.duration ?? 120000);
const REQUIRE_DISCONNECT = args['require-disconnect'] === true;
const SAMPLE_MS = 10000;
// 同一台模拟器上的 /status（地址头从 ws 换成 http，去掉路径）
const base = URL_CAN.replace(/^ws/, 'http').replace(/\/[^/]*$/, '');

// ---------------------------------------------------------------- 小工具
const t0 = Date.now();
const at = () => `+${((Date.now() - t0) / 1000).toFixed(1)} s`;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const say = (text) => console.log(`[stalled-client ${at()}] ${text}`);

function status() {
  return new Promise((resolve, reject) => {
    http
      .get(`${base}/status`, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => (body += d));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error(`/status 不是 JSON：${e.message}`));
          }
        });
      })
      .on('error', reject);
  });
}

// ---------------------------------------------------------------- 订阅
let frames = 0;
let firstAt = 0;
let lastAt = 0;
let stalledAt = 0; // 停止读取的时刻；0 = 还没停
let lostAt = 0; // 被服务端断开的时刻；0 = 还没断
const ws = new WebSocket(URL_CAN);
ws.on('message', () => {
  frames++;
  if (!firstAt) firstAt = Date.now();
  lastAt = Date.now();
});
ws.on('close', (code) => {
  if (stalledAt && !lostAt) lostAt = Date.now();
  say(`连接已关闭（code ${code}）`);
});
ws.on('error', (e) => say(`连接出错（${e.message}）`));

// ---------------------------------------------------------------- 采样与汇总
let memStart = 0; // 停止读取那一刻的进程内存（MB）
let memMax = 0;
let maxBacklog = 0;
let maxStalledS = 0;
let dropped = 0;
let seenOnce = false; // 在 /status 的连接列表里见过自己这条连接

/** 读一次 /status，顺手记下自己这条连接的积压、丢帧和模拟器的内存。读不到返回 null */
async function poll() {
  let s;
  try {
    s = await status();
  } catch {
    return null;
  }
  // 按本机的端口号认出自己这条连接
  const mine = (s.connections ?? []).find((c) => String(c.remote).endsWith(`:${ws._socket?.localPort}`));
  if (mine) {
    seenOnce = true;
    maxBacklog = Math.max(maxBacklog, mine.backlog_bytes ?? 0);
    maxStalledS = Math.max(maxStalledS, mine.stalled_s ?? 0);
    dropped = mine.dropped ?? dropped;
  } else if (seenOnce && !lostAt) {
    // 上一次还在列表里、这次没了：被服务端断开了（停止读取的连接自己感知不到对端关闭）
    lostAt = Date.now();
    say('这条连接已经不在模拟器的连接列表里了：被服务端断开');
    ws.terminate();
  }
  const mem = s.memory_mb?.rss;
  if (typeof mem === 'number') memMax = Math.max(memMax, mem);
  return { s, mine };
}

async function sample() {
  const r = await poll();
  if (!r) {
    say('读 /status 失败');
    return;
  }
  const { s, mine } = r;
  const mem = s.memory_mb?.rss;
  const peer = mine
    ? `推送 ${mine.sent_hz} Hz，积压 ${kb(mine.backlog_bytes ?? 0)}，丢帧 ${mine.dropped ?? 0}${mine.stalled_s ? `，积压已持续 ${mine.stalled_s} s` : ''}`
    : lostAt
      ? '这条连接已经被服务端断开'
      : seenOnce
        ? '在 /status 里找不到这条连接'
        : '这台模拟器的 /status 不报告连接明细';
  const memory = typeof mem === 'number' ? `进程内存 ${mem} MB（停止读取时 ${memStart} MB）` : '这台模拟器的 /status 不报告内存';
  say(`${peer}；${memory}；共 ${s.clients} 个订阅端`);
}

function finish() {
  const rate = frames / Math.max(0.001, (lastAt - firstAt) / 1000);
  const result = {
    被服务端断开: lostAt > 0,
    停止读取多久后被断开_s: lostAt ? Number(((lostAt - stalledAt) / 1000).toFixed(1)) : null,
    停读前报文频率_Hz: Number(rate.toFixed(1)),
    积压峰值_KB: Number((maxBacklog / 1024).toFixed(1)),
    积压持续峰值_s: maxStalledS,
    丢帧数: dropped,
    停读时进程内存_MB: memStart,
    观察期间进程内存峰值_MB: memMax,
    进程内存增长_MB: memStart ? Number((memMax - memStart).toFixed(1)) : null,
  };
  say(`结束：${JSON.stringify(result)}`);
  if (REQUIRE_DISCONNECT && !lostAt) {
    say('停止读取 30 秒后连接没有被服务端断开（没有拥塞保护的模拟器才会这样）');
    process.exit(1);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- 主流程
await new Promise((resolve) => {
  ws.once('open', () => resolve());
  ws.once('error', () => resolve()); // 连不上：照样往下走，由定时器收尾
});
say(`已连接 ${URL_CAN}，${STALL_AFTER / 1000} 秒后停止读取`);
await new Promise((r) => setTimeout(r, STALL_AFTER));
// ws 没有公开的"暂停接收"：停掉底层 socket 的读取，数据就堆在网络缓冲里，服务端很快就发不出去
ws._socket?.pause();
stalledAt = Date.now();
// 停读前先在 /status 里认一次自己这条连接（之后它从列表里消失，就是被断开了）
const first = await poll();
memStart = first?.s.memory_mb?.rss ?? 0;
memMax = memStart;
say(`停止读取（停读前收到 ${frames} 帧，约 ${(frames / Math.max(0.001, (lastAt - firstAt) / 1000)).toFixed(1)} Hz）`);

// 每 2 秒看一眼连接还在不在（记下被断开的时刻），每 10 秒打印一次
const sampler = setInterval(() => sample().catch(() => {}), SAMPLE_MS);
const watcher = setInterval(() => poll().catch(() => {}), 2000);
await new Promise((r) => setTimeout(r, DURATION));
clearInterval(sampler);
clearInterval(watcher);
await sample().catch(() => {});
finish();
