#!/usr/bin/env node
/**
 * CAN 信号模拟器 —— 在这个 demo 里扮演"工控机"。
 *
 * 它做四件事：
 *   1. 按一段预设的驾驶循环，算出车速、四轮轮速、纵/横向加速度、转速、档位、踏板、方向盘转角等信号；
 *   2. 以固定频率（默认 50 Hz）把一帧 JSON 通过 WebSocket 广播给所有订阅者：ws://<本机IP>:<端口>/can。
 *      每条连接可以用地址参数申请更低的推送频率：ws://<本机IP>:<端口>/can?hz=20（电脑 50 Hz、手机 20 Hz，各取所需）；
 *   3. 在 http://<本机IP>:<端口>/ 提供一个状态页（每条连接的推送频率、积压字节数，以及进程内存）；
 *   4. 提供图纸存取接口 http://<本机IP>:<端口>/drawings（见 drawings.mjs），图纸文件放在仓库根目录的 drawings/
 *
 * 它不认识任何 Web 服务：Web 端只是它的一个 WebSocket 客户端。
 * 真实项目里把 step() 换成"读 CAN 帧 + 按 DBC 解码"即可，广播部分不用动。
 *
 * 用法：
 *   node simulator/index.mjs                 # 默认 8765 端口、50 Hz
 *   node simulator/index.mjs --port 9000 --hz 20
 */
import http from 'node:http';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { handleDrawings } from './drawings.mjs';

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
const PORT = Number(args.port ?? process.env.PORT ?? 8765);
const HZ = Math.min(200, Math.max(5, Number(args.hz ?? 50)));
const DT = 1 / HZ;

// ---------------------------------------------------------------- 车辆模型常量
const G = 9.81;
const WHEELBASE = 2.7; // 轴距 m
const TRACK = 1.6; // 轮距 m
const STEER_RATIO = 15; // 方向盘转角 / 前轮转角
const AMBIENT = 32; // 环境温度 °C
const K_RPM = [100, 60, 42.5, 31.6, 23.5, 16.7]; // 各档位的 rpm / (km/h)
const WHEEL_FACTOR = [1.0007, 0.9993, 1.0003, 0.9996]; // 四个轮子滚动半径的微小差异：FL FR RL RR
const BRAKE_HEAT = [0.7, 0.7, 0.42, 0.42]; // 制动时每个轮子的升温系数（前轴负荷大）

// ---------------------------------------------------------------- 工况脚本
// target：目标车速 km/h；fullThrottle：油门到底直到该车速；brakeMax：制动踏板上限；
// lat(u)：期望的横向加速度 m/s²（正值 = 左弯），u 是本工况的进度 0→1
const ramp = (u) => Math.max(0, Math.min(1, u / 0.18, (1 - u) / 0.18)); // 缓入缓出的平台
const PHASES = [
  { name: '怠速', dur: 3, target: () => 0 },
  { name: '全油门加速', dur: 15, target: () => 125, fullThrottle: 125 },
  { name: '定速巡航', dur: 7, target: () => 125 },
  { name: '高速变道', dur: 6, target: () => 125, lat: (u) => 2.4 * Math.sin(u * Math.PI * 2) },
  { name: '紧急制动 ABS', dur: 7, target: () => 20, brakeMax: 100, abs: true },
  { name: '出弯加速', dur: 6, target: () => 72 },
  { name: '右弯', dur: 7, target: () => 72, lat: (u) => -4.9 * ramp(u) },
  { name: '左弯', dur: 7, target: () => 72, lat: (u) => 5.3 * ramp(u) },
  { name: '高速巡航', dur: 10, target: () => 168, fullThrottle: 168 },
  { name: '全力制动 ABS', dur: 7, target: () => 35, brakeMax: 100, abs: true },
  { name: '起步烧胎 TC', dur: 5, target: () => 55, fullThrottle: 55, tc: true },
  { name: '蛇形绕桩', dur: 9, target: () => 78, lat: (u) => 3.6 * Math.sin(u * Math.PI * 4) },
  { name: '缓刹停车', dur: 9, target: () => 0 },
];
const CYCLE = PHASES.reduce((sum, p) => sum + p.dur, 0);

// ---------------------------------------------------------------- 小工具
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let seed = 20261203;
function rand() {
  // 固定种子的 LCG，保证每次运行的"噪声"可复现
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const gauss = () => (rand() + rand() + rand() + rand() - 2) * 1.732; // 近似正态，σ≈1
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------- 车辆状态
const car = {
  v: 0, // 车速 km/h
  ax: 0, // 纵向加速度 m/s²（滤波后）
  gear: 1,
  shiftCut: 0, // 升挡断油的剩余时间 s
  tb: [AMBIENT, AMBIENT, AMBIENT, AMBIENT], // 四个刹车盘温度 °C
};

/** 推进 dt 秒，返回这一帧的信号（纯数据，不涉及通信）。 */
function step(t, dt, phase, u) {
  // ---- 驾驶员的脚：纵向控制器
  let thr = 0;
  let brk = 0;
  if (phase.fullThrottle !== undefined) {
    if (car.v < phase.fullThrottle - 0.5) {
      thr = 100;
    } else {
      thr = clamp((phase.fullThrottle - car.v) * 8, 0, 45);
      brk = clamp((car.v - phase.fullThrottle) * 6, 0, 25);
    }
  } else {
    const err = phase.target() - car.v;
    if (err > 0.6) {
      thr = clamp(err * 9, 0, 100);
    } else if (err < -0.6) {
      brk = clamp(-err * 9, 0, phase.brakeMax ?? 65);
    }
  }
  if (car.shiftCut > 0) {
    thr *= 0.25;
    car.shiftCut -= dt;
  }

  // ---- 纵向动力学
  const vms = car.v / 3.6;
  const aMax = 3.6 * clamp(1 - car.v / 240, 0.1, 1); // 全油门可用的加速度 m/s²，随车速衰减
  const drag = car.v > 0.3 ? 0.05 + (car.v / 100) ** 2 * 0.14 + (thr < 5 ? 0.35 : 0) : 0;
  const a = (thr / 100) * aMax - (brk / 100) * 9.2 - drag;
  car.v = Math.max(0, car.v + a * dt * 3.6);
  if (car.v < 0.3 && thr < 5) car.v = 0;
  car.ax += (a - car.ax) * clamp(dt * 10, 0, 1);

  // ---- 横向：由期望横向加速度反推出方向盘转角
  const lat = phase.lat ? phase.lat(clamp(u, 0, 1)) : 0;
  const yaw = vms > 1 ? lat / vms : 0; // 横摆角速度 rad/s
  const roadWheel = Math.atan((WHEELBASE * lat) / Math.max(vms * vms, 4)); // 前轮转角 rad
  const steer = r1(STEER_RATIO * roadWheel * 57.2958 + gauss() * 0.25); // 方向盘转角 °，左转为正
  const ay = lat + gauss() * 0.012;

  // ---- 四个轮子的轮速
  const side = (TRACK / 2) * yaw * 3.6; // 内外轮的轮速差 km/h
  const absOn = !!phase.abs && brk > 80 && car.v > 8;
  const tcOn = !!phase.tc && thr > 95 && car.v < 48;
  const w = [car.v - side, car.v + side, car.v - side, car.v + side]; // FL FR RL RR，左弯时右侧更快
  for (let i = 0; i < 4; i++) {
    if (absOn) {
      // ABS 泵油：轮速在车速的 80% 附近以约 9.5 Hz 抖动，每个轮子相位不同
      w[i] = car.v * (0.8 + 0.09 * Math.sin(t * Math.PI * 19 + i * 1.7));
    } else if (tcOn && i >= 2) {
      // 起步烧胎：后轮打滑空转
      w[i] = car.v * 1.14 + 1.4 * Math.sin(t * Math.PI * 14 + i);
    }
    // 车轮停转时轮速信号就是 0：真实的轮速传感器不会报负值，也没有零点几的抖动
    const still = car.v < 1 && !absOn && !(tcOn && i >= 2);
    w[i] = still ? 0 : Math.max(0, Math.round(w[i] * WHEEL_FACTOR[i] * 10 + gauss() * 0.7) / 10); // 轮速信号分辨率 0.1 km/h
  }

  // ---- 刹车盘温度
  for (let i = 0; i < 4; i++) {
    const heat = (brk / 100) * car.v * BRAKE_HEAT[i] * dt;
    const cool = (car.tb[i] - AMBIENT) * (0.045 + car.v * 0.004) * dt;
    car.tb[i] += heat - cool;
  }

  // ---- 变速箱： sport 模式（油门深）转速拉到 6650 再升挡，平时 3100 升挡
  const shiftUp = thr > 55 ? 6650 : 3100;
  let rpm = Math.max(850, car.v * K_RPM[car.gear - 1]);
  if (rpm > shiftUp && car.gear < 6) {
    car.gear++;
    car.shiftCut = 0.16;
    rpm = Math.max(850, car.v * K_RPM[car.gear - 1]);
  } else if (rpm < 1350 && car.gear > 1) {
    car.gear--;
    rpm = Math.max(850, car.v * K_RPM[car.gear - 1]);
  }
  if (car.v < 1) {
    rpm = 850 + Math.sin(t * 7) * 12 + gauss() * 6;
  }

  const slip = w.map((x) => r2((x - car.v) / Math.max(car.v, 8)));
  return {
    seq: 0, // 由调用方填
    t: r2(t),
    phase: phase.name,
    v: r1(car.v),
    rpm: Math.round(rpm),
    gear: car.v < 0.5 && thr < 5 ? 0 : car.gear, // 0 表示空挡
    thr: r1(thr),
    brk: r1(brk),
    steer,
    ax: r2(car.ax / G), // 单位 g，加速为正
    ay: r2(ay / G), // 单位 g，左弯为正
    yaw: r1(yaw * 57.2958), // 横摆角速度 °/s
    wFL: w[0],
    wFR: w[1],
    wRL: w[2],
    wRR: w[3],
    sFL: slip[0],
    sFR: slip[1],
    sRL: slip[2],
    sRR: slip[3],
    tbFL: Math.round(car.tb[0]),
    tbFR: Math.round(car.tb[1]),
    tbRL: Math.round(car.tb[2]),
    tbRR: Math.round(car.tb[3]),
    abs: absOn ? 1 : 0,
    esp: Math.abs(lat) > 0.45 * G && (brk > 15 || thr > 70) ? 1 : 0,
    tc: tcOn ? 1 : 0,
  };
}

// ---------------------------------------------------------------- WebSocket 广播
const server = http.createServer(async (req, res) => {
  // 图纸存取接口归 drawings.mjs 管，其余的在这里应答
  if (await handleDrawings(req, res)) return;
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(status(), null, 2));
    return;
  }
  if (url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://localhost').pathname !== '/can') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

let seq = 0;
let lastFrame = null;
const startedAt = Date.now();
let phaseIdx = 0;
let phaseT = 0;
let simT = 0;
let ticks = 0;
let rateWindowStart = Date.now();
let measuredHz = 0;

// ---------------------------------------------------------------- 每条连接的推送节奏与拥塞保护
// 一条连接的积压（ws.bufferedAmount：已经交给 WebSocket、还没写进网络的字节数）超过 16 KB，说明对面收得比这边发得慢
// （设备卡死、浏览器标签页被挂起、网络拥塞）。再发也只是排队占内存：丢掉这一帧，等下一个发送时刻发最新的一帧。
// 积压一直不退、持续 30 秒，就认定对面已经不读了：断开这条连接（浏览器端会按 3s → 6s → 10s 自动重连）。
const BACKLOG_LIMIT = 16 * 1024;
const STALL_LIMIT_MS = 30000;

/** 每条连接的推送节奏和积压情况。键是 wss.clients 里的 WebSocket，值里不放它（/status 要把值序列化出来） */
const peers = new Map();
let peerSeq = 0;

/**
 * 连接地址上的 ?hz=<n>：这条连接申请的推送频率（比如手机用 ?hz=20）。
 * 不写、或不是正整数（0、负数、小数、abc）→ 服务端默认频率；超过服务端上限 → 按上限。
 */
function clientHz(raw) {
  if (!/^\d+$/.test(raw ?? '')) return HZ;
  return Math.min(Number(raw), HZ) || HZ;
}

/** 把最新的一帧推给所有连接。每条连接按自己的节奏发：到了它的发送时刻就发这一帧，中间的帧直接丢，不排队 */
function broadcast(payload, now) {
  for (const ws of wss.clients) {
    if (ws.readyState !== ws.OPEN) continue;
    const p = peers.get(ws);
    if (!p) continue;
    if (now - p.windowStart >= 1000) {
      p.sentHz = r1((p.sent * 1000) / (now - p.windowStart));
      p.sent = 0;
      p.windowStart = now;
    }
    if (now < p.nextAt) continue;
    p.nextAt += p.intervalMs;
    if (now - p.nextAt > p.intervalMs * 4) p.nextAt = now + p.intervalMs; // 进程被卡住过：不连着补发

    const backlog = ws.bufferedAmount;
    p.backlogBytes = backlog;
    if (backlog > BACKLOG_LIMIT) {
      p.dropped++;
      if (!p.dropping) {
        p.dropping = true;
        console.log(`[simulator] 连接 #${p.id}（${p.remote}）积压 ${(backlog / 1024).toFixed(1)} KB，超过 16 KB：开始丢帧`);
      }
    } else {
      ws.send(payload);
      p.sent++;
    }
    if (backlog > 0) {
      if (!p.stalledSince) p.stalledSince = now;
      else if (now - p.stalledSince >= STALL_LIMIT_MS) {
        console.log(`[simulator] 连接 #${p.id}（${p.remote}）的积压 ${STALL_LIMIT_MS / 1000} 秒没有退：已断开`);
        ws.terminate();
      }
    } else {
      p.stalledSince = 0;
    }
  }
}

function status() {
  const mem = process.memoryUsage();
  const now = Date.now();
  const mb = (n) => r1(n / 1048576);
  return {
    service: 'CAN 信号模拟器',
    endpoint: { http: `http://<本机IP>:${PORT}/`, websocket: `ws://<本机IP>:${PORT}/can（可用 ?hz=<n> 申请更低的推送频率）` },
    uptime_s: Math.round((Date.now() - startedAt) / 1000),
    target_hz: HZ,
    measured_hz: measuredHz,
    clients: peers.size,
    // 每条连接：申请的频率、实际发出去了多少、积压字节数；积压不退持续了多久（用来在现场确认拥塞保护生效）
    connections: [...peers.values()].map((p) => ({
      id: p.id,
      remote: p.remote,
      hz: p.hz,
      sent_hz: p.sentHz,
      backlog_bytes: p.backlogBytes,
      dropped: p.dropped,
      stalled_s: p.stalledSince ? Math.floor((now - p.stalledSince) / 1000) : 0,
      connected_s: Math.round((now - p.connectedAt) / 1000),
    })),
    memory_mb: { rss: mb(mem.rss), heap_used: mb(mem.heapUsed), heap_total: mb(mem.heapTotal), external: mb(mem.external) },
    phase: PHASES[phaseIdx].name,
    phase_index: phaseIdx,
    cycle_s: CYCLE,
    frame: lastFrame,
  };
}

const PAGE = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<title>CAN 信号模拟器</title>
<style>
body{margin:0;background:#070b14;color:#e8f1ff;font:15px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}
main{max-width:760px;margin:48px auto;padding:0 24px}
h1{font-size:26px;margin:0 0 4px}p.dim{color:rgba(232,241,255,.55);margin:0 0 24px}
dl{display:grid;grid-template-columns:140px 1fr;gap:6px 16px;background:rgba(255,255,255,.04);
border:1px solid rgba(96,170,255,.2);border-radius:14px;padding:20px 24px}
dt{color:rgba(232,241,255,.55)}dd{margin:0;font-family:Bahnschrift,Consolas,monospace}
pre{background:rgba(255,255,255,.04);border:1px solid rgba(96,170,255,.2);border-radius:14px;padding:20px 24px;
font:13px/1.5 Consolas,monospace;white-space:pre-wrap;word-break:break-all}
.lamp{display:inline-block;width:10px;height:10px;border-radius:50%;background:#3dff9a;box-shadow:0 0 10px #3dff9a;margin-right:8px}
</style></head><body><main>
<h1><span class="lamp"></span>CAN 信号模拟器</h1>
<p class="dim">这个进程扮演"工控机"：按驾驶循环生成车辆信号，通过 WebSocket 广播。</p>
<dl id="stats">加载中…</dl>
<h2>连接</h2><pre id="peers">加载中…</pre>
<h2>当前帧</h2><pre id="frame"></pre>
</main><script>
function kb(n){ return (n / 1024).toFixed(1) + ' KB'; }
async function tick(){
  try{
    const s = await (await fetch('/status')).json();
    const rows = [
      ['WebSocket 地址', s.endpoint.websocket],
      ['已运行', s.uptime_s + ' s'],
      ['广播频率', s.measured_hz + ' Hz（上限 ' + s.target_hz + '）'],
      ['订阅端数', s.clients],
      ['进程内存', s.memory_mb.rss + ' MB'],
      ['当前工况', s.phase + '（第 ' + (s.phase_index + 1) + ' 段，整圈 ' + s.cycle_s + ' s）'],
    ];
    document.getElementById('stats').innerHTML = rows.map(r => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('');
    document.getElementById('peers').textContent = s.connections.length ? s.connections.map(c =>
      '#' + c.id + '  ' + c.remote + '\\n'
      + '    推送 ' + c.sent_hz + ' Hz（申请 ' + c.hz + '）  已连 ' + c.connected_s + ' s\\n'
      + '    积压 ' + kb(c.backlog_bytes) + '  丢帧 ' + c.dropped
      + (c.stalled_s ? '  积压已持续 ' + c.stalled_s + ' s（30 s 断开）' : '')
    ).join('\\n') : '还没有订阅端';
    document.getElementById('frame').textContent = JSON.stringify(s.frame, null, 1);
  }catch(e){ document.getElementById('stats').textContent = '读取状态失败：' + e; }
}
tick(); setInterval(tick, 500);
</script></body></html>`;

// ---------------------------------------------------------------- 主循环
// 不用 setInterval(1000 / HZ)：Windows 的系统定时器步长约 15.6 ms，setInterval(20) 实际每 31 ms 才触发一次，
// 50 Hz 会变成 33 Hz。这里按"下一帧的目标时刻"排定时器，平均频率精确等于 HZ，帧间隔在 1~2 个系统节拍之间交替。
// 每帧用真实流逝的 dt 推进，车速不会因为定时器抖动而失真。
let last = Date.now();
let nextAt = last;
function loop() {
  const now = Date.now();
  if (now >= nextAt) {
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    nextAt += 1000 / HZ;
    if (now - nextAt > 200) nextAt = now; // 进程被卡住过：不追发积压的帧
    tick(dt, now);
  }
  setTimeout(loop, Math.max(1, nextAt - Date.now() - 1));
}

function tick(dt, now) {
  phaseT += dt;
  simT += dt;
  if (phaseT >= PHASES[phaseIdx].dur) {
    phaseT -= PHASES[phaseIdx].dur;
    phaseIdx = (phaseIdx + 1) % PHASES.length;
  }
  const phase = PHASES[phaseIdx];
  lastFrame = step(simT, dt, phase, phaseT / phase.dur);
  lastFrame.seq = ++seq;

  ticks++;
  if (now - rateWindowStart >= 1000) {
    measuredHz = r1((ticks * 1000) / (now - rateWindowStart));
    ticks = 0;
    rateWindowStart = now;
  }
  broadcast(JSON.stringify(lastFrame), now);
}
loop();

wss.on('connection', (ws, req) => {
  const now = Date.now();
  const hz = clientHz(new URL(req.url, 'http://localhost').searchParams.get('hz'));
  const peer = {
    id: ++peerSeq,
    remote: `${req.socket.remoteAddress}:${req.socket.remotePort}`,
    hz,
    intervalMs: 1000 / hz,
    nextAt: now + 1000 / hz, // 过一个发送间隔再发第一帧
    backlogBytes: 0,
    dropping: false, // 已经因为积压超过上限在丢帧（日志只打一次）
    dropped: 0,
    stalledSince: 0, // 积压开始不退的时刻；0 = 没有积压
    connectedAt: now,
    sent: 0,
    windowStart: now,
    sentHz: 0,
  };
  peers.set(ws, peer);
  // 订阅端可能发来心跳（比如 Meta2d 的 WebSocket 数据源每 10 秒发一个 "ping"）。
  // 不要回复：订阅端发心跳只是为了保活，它会把收到的任何消息都当作数据去解析。
  ws.on('message', () => {});
  console.log(`[simulator] 订阅端已连接（${peer.remote}，推送 ${hz} Hz），当前 ${peers.size} 个`);
  ws.on('close', () => {
    peers.delete(ws);
    console.log(`[simulator] 订阅端断开（${peer.remote}），当前 ${peers.size} 个`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  console.log(`[simulator] CAN 信号模拟器已启动：${HZ} Hz，驾驶循环 ${CYCLE} s`);
  console.log(`[simulator]   本机   ws://localhost:${PORT}/can`);
  for (const ip of ips) {
    console.log(`[simulator]   局域网 ws://${ip}:${PORT}/can    状态页 http://${ip}:${PORT}/`);
  }
  console.log('[simulator]   连接可以申请更低的推送频率：ws://<本机IP>:' + PORT + '/can?hz=20');
  console.log(`[simulator]   图纸接口 http://<本机IP>:${PORT}/drawings（文件在仓库根目录的 drawings/）`);
});

process.on('SIGINT', () => {
  for (const ws of wss.clients) ws.close();
  wss.close();
  server.close();
  console.log('\n[simulator] 已停止');
  process.exit(0);
});
