//
// 宿主应用：创建 Meta2d 画布、注册自定义图元、打开图纸、维护历史曲线、响应导航事件。
//
// 数据链路（两个进程）：
//   [simulator/index.mjs]  ──WebSocket 50Hz JSON──▶  引擎的 WebSocket 数据源（utility 线程）
//        按数据点绑定自动写进图元属性 ──▶ 画布刷新
//   主线程监听 valueUpdate 事件 ──▶ 存历史 ──▶ 写给曲线类图元
//
import { createMeta2d, Mode, type Meta2d } from '@meta2d/core';
import { C, PAGE_H, PAGE_W } from './theme';
import { DATA_POINTS, HISTORY_KEYS, type HistoryKey } from './signals';
import { TABS, footer, header, sensors, type ViewName } from './views/chrome';
import { datasource, type AnyPen } from './pens';
import { cockpit } from './views/cockpit';
import { wheels } from './views/wheels';
import { trends } from './views/trends';
import { gg } from './views/gg';

// ---------------------------------------------------------------- 配置
const qs = new URLSearchParams(location.search);
// 默认连"页面所在主机"的 8765 端口：模拟器和 Web 服务跑在同一台机器上时，局域网里的任何设备都能直接打开页面。
// 也可以用 ?ws=ws://192.168.1.10:8765/can 指定别的地址。
const WS_URL = qs.get('ws') ?? `ws://${location.hostname || 'localhost'}:8765/can`;
const SAMPLE_MS = 40; // 历史曲线的采样间隔（25 Hz）
const CAP = 375; // 历史曲线保留的采样点数（15 秒）

const BUILDERS: Record<ViewName, { label: string; pens: () => AnyPen[] }> = {
  cockpit: { label: '驾驶舱', pens: cockpit },
  wheels: { label: '轮速', pens: wheels },
  trends: { label: '趋势曲线', pens: trends },
  gg: { label: 'G-G 图', pens: gg },
};

// ---------------------------------------------------------------- 画布
createMeta2d();
const meta2d = document.querySelector<Meta2d>('#meta2d')!;

const viewParam = qs.get('view');
let current: ViewName = viewParam && viewParam in BUILDERS ? (viewParam as ViewName) : 'cockpit';
let editing = false;

/** 拼出一张完整的图纸（Meta2dData）：背景 + 页头页脚 + 传感器 + 页面内容 + 数据源 */
function buildPage(view: ViewName) {
  return {
    name: `车辆状态实时监测 · ${BUILDERS[view].label}`,
    width: PAGE_W,
    height: PAGE_H,
    x: 0,
    y: 0,
    scale: 1,
    pens: [
      { id: 'backdrop', type: 'backdrop', x: 0, y: 0, width: PAGE_W, height: PAGE_H },
      ...header(view),
      ...footer(),
      ...sensors(),
      ...BUILDERS[view].pens(),
    ],
    datasources: [datasource(WS_URL, DATA_POINTS)],
  };
}

function fit() {
  // 编辑模式下让用户自由缩放、平移，不强拉回"适配窗口"
  if (!editing) meta2d.fitView();
}

// ---------------------------------------------------------------- 历史
const latest: Partial<Record<HistoryKey, number>> = {};
const hist = {} as Record<HistoryKey, number[]>;
for (const k of HISTORY_KEYS) hist[k] = [];
const tail = (k: HistoryKey, n: number) => hist[k].slice(-n);

let lastSampleAt = 0;
let lastMsgAt = 0; // 最近一次收到报文的本地时刻；0 = 还没收到过
let msgCount = 0;
let rateHz = 0;
let rateWindowStart = performance.now();

const has = (id: string) => meta2d.penMap.has(id);
const set = (value: Record<string, unknown>) => {
  if (has(value.id as string)) meta2d.setValue(value as any);
};

function openView(view: ViewName) {
  current = view;
  meta2d.open(buildPage(view));
  fit();
  const version = meta2d.getVersion?.() ?? '';
  set({ id: 'ftr-info', text: `Meta2d.js ${version} · ${meta2d.penMap.size} 个图元 · 4 个渲染线程` });
}

meta2d.on('valueUpdate', (vals: any[]) => {
  let got = false;
  for (const v of vals) {
    const id: string = v.id;
    if (typeof id === 'string' && id.startsWith('sig:')) {
      latest[id.slice(4) as HistoryKey] = v.value;
      got = true;
    }
  }
  if (!got) return;
  lastMsgAt = performance.now();
  msgCount++;

  const now = performance.now();
  if (now - lastSampleAt < SAMPLE_MS) return;
  lastSampleAt = now;
  for (const k of HISTORY_KEYS) {
    const arr = hist[k];
    arr.push(latest[k] ?? NaN);
    if (arr.length > CAP) arr.shift();
  }
  pushDerived();
});

/** 把历史数据写给当前页面上的曲线类图元 */
function pushDerived() {
  switch (current) {
    case 'cockpit': {
      set({ id: 'spark', series: [tail('v', 250)] }); // 10 秒
      const s = windowStats();
      set({ id: 'gg', trailX: tail('ay', 100), trailY: tail('ax', 100), pkAcc: s.pkAcc, pkBrk: s.pkBrk, pkL: s.pkL, pkR: s.pkR }); // 4 秒
      break;
    }
    case 'wheels': {
      const v = tail('v', CAP);
      const diffs = (k: HistoryKey) => tail(k, CAP).map((w, i) => (Number.isFinite(w) && Number.isFinite(v[i]) ? +(w - v[i]).toFixed(2) : NaN));
      set({ id: 'trace:wheel', series: [diffs('wFL'), diffs('wFR'), diffs('wRL'), diffs('wRR')] });
      for (const w of ['FL', 'FR', 'RL', 'RR'] as const) {
        let peak = 0;
        for (const x of hist[`w${w}`]) if (x > peak) peak = x;
        set({ id: `g-${w}`, peak });
      }
      break;
    }
    case 'trends': {
      set({ id: 'trace:speed', series: [tail('v', CAP), tail('wFL', CAP), tail('wFR', CAP), tail('wRL', CAP), tail('wRR', CAP)] });
      set({ id: 'trace:g', series: [tail('ax', CAP), tail('ay', CAP)] });
      set({ id: 'trace:pedals', series: [tail('thr', CAP), tail('brk', CAP), tail('steer', CAP).map((s) => (Number.isFinite(s) ? +(s / 5.4).toFixed(1) : NaN))] });
      break;
    }
    case 'gg': {
      const ax = tail('ax', 250);
      const ay = tail('ay', 250); // 10 秒
      const s = windowStats();
      set({ id: 'gg-main', trailX: ay, trailY: ax, pkAcc: s.pkAcc, pkBrk: s.pkBrk, pkL: s.pkL, pkR: s.pkR });
      set({ id: 'trace:mag', series: [ax.map((a, i) => (Number.isFinite(a) && Number.isFinite(ay[i]) ? +Math.hypot(a, ay[i]).toFixed(3) : NaN))] });
      break;
    }
  }
}

/** 最近 15 秒窗口内的峰值与工况占比 */
function windowStats() {
  let pkAcc = 0;
  let pkBrk = 0;
  let pkL = 0;
  let pkR = 0;
  let n = 0;
  let acc = 0;
  let brk = 0;
  let left = 0;
  let right = 0;
  const ax = hist.ax;
  const ay = hist.ay;
  for (let i = 0; i < ax.length; i++) {
    const a = ax[i];
    const b = ay[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    n++;
    if (a > pkAcc) pkAcc = a;
    if (-a > pkBrk) pkBrk = -a;
    if (b > pkL) pkL = b;
    if (-b > pkR) pkR = -b;
    if (a > 0.1) acc++;
    else if (a < -0.1) brk++;
    if (b > 0.15) left++;
    else if (b < -0.15) right++;
  }
  const pct = (c: number) => (n ? (c / n) * 100 : 0);
  return { pkAcc, pkBrk, pkL, pkR, acc: pct(acc), brk: pct(brk), left: pct(left), right: pct(right) };
}

const signed = (v: number, digits = 2) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(digits);

// ---------------------------------------------------------------- 断线重连
// 数据中断后按 3s → 6s → 10s 的节奏重新发起连接（封顶 10s），一连上就归零。
// 间隔要留够：连一个没人应答的局域网 IP 时，浏览器要等好几秒才会报告失败，间隔太短会把正在建立的连接打断。
const RETRY_STEPS = [3000, 6000, 10000];
const retryText = document.querySelector<HTMLElement>('#offline-retry')!;
let retryCount = 0;
let nextRetryAt = 0;
function reconnectIfStale(now: number, stale: boolean) {
  if (!stale) {
    retryCount = 0;
    nextRetryAt = 0;
    return;
  }
  if (now < nextRetryAt) return;
  // startConnections(true)：先断开现有连接，再按图纸里的数据源重新连接
  meta2d.startConnections(true);
  const wait = RETRY_STEPS[Math.min(retryCount, RETRY_STEPS.length - 1)];
  retryCount++;
  nextRetryAt = now + wait;
  retryText.textContent = retryCount > 1 ? `正在重连（已重试 ${retryCount - 1} 次）` : '正在连接…';
}

// ---------------------------------------------------------------- 页头 / 页脚（低频刷新）
const offline = document.querySelector<HTMLElement>('#offline')!;
document.querySelector('#offline-ws')!.textContent = WS_URL.replace(/^wss?:\/\//, '');

setInterval(() => {
  const now = performance.now();
  // 报文频率按 2 秒窗口统计：窗口太短时，页面被卡一下就会显示成 0 Hz
  if (now - rateWindowStart >= 2000) {
    rateHz = (msgCount * 1000) / (now - rateWindowStart);
    msgCount = 0;
    rateWindowStart = now;
  }
  const t = new Date();
  const clock = [t.getHours(), t.getMinutes(), t.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':');
  // 编辑模式下引擎不往图元写数据（valueUpdate 不触发），这不是断线，不做判定
  const stale = !editing && (lastMsgAt === 0 || now - lastMsgAt > 1200);

  set({ id: 'hdr-clock', text: clock });
  set({ id: 'hdr-hz', text: editing || stale ? '-- Hz' : `${rateHz.toFixed(0)} Hz` });
  set({ id: 'hdr-link-text', text: editing ? '编辑模式' : lastMsgAt === 0 ? '等待数据' : stale ? '重连中…' : '已连接' });
  const lampColor = lastMsgAt === 0 ? C.amber : stale ? C.red : C.green;
  set({ id: 'hdr-link', background: lampColor, color: lampColor, shadowColor: lampColor, shadowBlur: stale ? 0 : 14 });
  const wasStale = document.body.classList.contains('stale');
  offline.hidden = !stale;
  document.body.classList.toggle('stale', stale);
  if (stale !== wasStale) {
    // 状态条出现/消失会改变画布高度，但引擎只监听 window.resize、不观察自身容器，
    // 这里主动同步画布尺寸并重新适配（resize 之后引擎还会再触发一次 resizeView）
    meta2d.resize();
    fit();
  }
  reconnectIfStale(now, stale);

  // G-G 页的统计数字
  if (current === 'gg') {
    const s = windowStats();
    // 峰值块自己带正负号：制动、右弯按定义记为负值
    const pk: Record<string, number> = { acc: s.pkAcc, brk: -s.pkBrk, left: s.pkL, right: -s.pkR };
    for (const key of ['acc', 'brk', 'left', 'right']) {
      set({ id: 'pkbox-' + key, value: Math.abs(pk[key]) > 0.005 ? pk[key] : NaN });
    }
    set({ id: 's-pk-long', value: Math.max(s.pkAcc, s.pkBrk) });
    set({ id: 's-pk-lat', value: Math.max(s.pkL, s.pkR) });
    for (const r of [['acc', s.acc], ['brk', s.brk], ['left', s.left], ['right', s.right]] as const) {
      set({ id: `share-${r[0]}-bar`, width: Math.max(r[1] > 0.5 ? 6 : 0, (r[1] / 100) * 760) });
      set({ id: `share-${r[0]}-value`, text: `${r[1].toFixed(0)}%` });
    }
  }
  if (current === 'cockpit') {
    const s = windowStats();
    // 制动、右弯按定义记为负值
    set({ id: 'pk-acc', text: s.pkAcc > 0.005 ? `${signed(s.pkAcc)} g` : '--' });
    set({ id: 'pk-brk', text: s.pkBrk > 0.005 ? `${signed(-s.pkBrk)} g` : '--' });
    set({ id: 'pk-left', text: s.pkL > 0.005 ? `${signed(s.pkL)} g` : '--' });
    set({ id: 'pk-right', text: s.pkR > 0.005 ? `${signed(-s.pkR)} g` : '--' });
  }
}, 250);

meta2d.on('resizeView', () => fit());

// 导航页签：图纸里的 Emit 事件
for (const tab of TABS) {
  meta2d.on(`nav:${tab.key}`, () => {
    if (!editing && current !== tab.key) openView(tab.key);
  });
}

// ---------------------------------------------------------------- 工具条
const btnEdit = document.querySelector<HTMLButtonElement>('#btn-edit')!;
btnEdit.addEventListener('click', () => {
  editing = !editing;
  meta2d.setMode(editing ? Mode.Edit : Mode.Run);
  btnEdit.classList.toggle('on', editing);
  btnEdit.textContent = editing ? '退出编辑' : '编辑模式';
  if (!editing) {
    // 回到运行模式：断线判定从现在重新计时，避免因为编辑期间的"沉默"闪一下断线提示
    lastMsgAt = performance.now();
    fit();
  }
});
document.querySelector('#btn-fit')!.addEventListener('click', () => fit());
document.querySelector('#btn-export')!.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(meta2d.getData(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `组态-${BUILDERS[current].label}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------------------------------------------------------------- 启动
async function boot() {
  await meta2d.ready;
  // 图元库要在编辑模式下注册一次，calc 线程才会加载它（否则编辑时拾取不到自定义图元）
  meta2d.setMode(Mode.Edit);
  await meta2d.register('/pens/index.js');
  meta2d.setMode(Mode.Run);
  // 数据一到就显示：批量发送的最小间隔 16ms（约 60Hz），上一批没画完则合并为最新值
  meta2d.setOptions({ patchQueueDelay: 16 });
  openView(current);
}
boot();
