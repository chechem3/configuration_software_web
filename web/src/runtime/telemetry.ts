//
// 数据链路在主线程的这一半：
//   引擎的 utility 线程每收到一批报文就转回主线程（MessageCallback）──▶ 数报文、取传感器图元带来的最新值
//   ──▶ 存历史 ──▶ 写给曲线类图元；
//   每 250 ms 刷新一次页头页脚的数值（时钟、频率、链路状态、峰值统计）。
//
// 写图元一律"图元存在才写"，所以同一套代码对任何图纸都安全：页面上没有那个图元就跳过那一项。
//
import { WorkerMessage, type Meta2d, type Pen } from '@meta2d/core';
import { C } from '../theme';
import { HISTORY_KEYS, type HistoryKey } from '../signals';
import { link, ui } from '../store';

const SAMPLE_MS = 40; // 历史曲线的采样间隔（25 Hz）
const CAP = 375; // 历史曲线保留的采样点数（15 秒）

let m: Meta2d;
const has = (id: string) => m.penMap.has(id);
const set = (value: Record<string, unknown>) => {
  if (has(value.id as string)) m.setValue(value as any);
};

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

/** 最近一次收到报文的时刻（performance.now()）；0 = 还没收到过 */
export const lastMessageAt = () => lastMsgAt;

/** 把"最近一次收到报文"记成现在。刚从编辑模式回到运行模式时用：编辑期间的沉默不是断线 */
export function markAlive() {
  lastMsgAt = performance.now();
}

/**
 * 开始监听数据。
 * 直接数 utility 线程转回来的报文（MessageCallback），不用画布的 valueUpdate 事件：那个事件分不清
 * "网络上报文带来的值"和"页面代码自己写进画布的值"（时钟、曲线都在写），而且只列出了被图元绑定过的数据点。
 * 引擎自己的处理排在前面（它先注册监听），所以这里看到的值与画布上是同一批。
 */
export function startTelemetry(canvas: Meta2d) {
  m = canvas;
  canvas.utilityWorker.addEventListener('message', (e) => {
    const msg = e.data;
    if (msg?.action !== WorkerMessage.MessageCallback || !Array.isArray(msg.values)) return;
    onMessage(msg.values);
  });
}

/** 一批报文到了（网络数据，按数据点绑定整理成 { 图元 id, 属性: 值 }） */
function onMessage(vals: { id?: string; [key: string]: unknown }[]) {
  lastMsgAt = performance.now();
  msgCount++;
  // 编辑模式下引擎不往图元写数据，历史和曲线也不动（与引擎一致）
  if (ui.mode === 'edit') return;

  for (const v of vals) {
    const id: string = v.id as string;
    if (typeof id === 'string' && id.startsWith('sig:')) {
      latest[id.slice(4) as HistoryKey] = v.value as number;
    }
  }

  const now = performance.now();
  if (now - lastSampleAt < SAMPLE_MS) return;
  lastSampleAt = now;
  for (const k of HISTORY_KEYS) {
    const arr = hist[k];
    arr.push(latest[k] ?? NaN);
    if (arr.length > CAP) arr.shift();
  }
  pushDerived();
}

/** 把历史数据写给页面上有的曲线类图元 */
function pushDerived() {
  if (has('spark')) set({ id: 'spark', series: [tail('v', 250)] }); // 10 秒
  if (has('gg')) {
    const s = windowStats();
    set({ id: 'gg', trailX: tail('ay', 100), trailY: tail('ax', 100), pkAcc: s.pkAcc, pkBrk: s.pkBrk, pkL: s.pkL, pkR: s.pkR }); // 4 秒
  }
  if (has('trace:wheel')) {
    const v = tail('v', CAP);
    const diffs = (k: HistoryKey) => tail(k, CAP).map((w, i) => (Number.isFinite(w) && Number.isFinite(v[i]) ? +(w - v[i]).toFixed(2) : NaN));
    set({ id: 'trace:wheel', series: [diffs('wFL'), diffs('wFR'), diffs('wRL'), diffs('wRR')] });
    for (const w of ['FL', 'FR', 'RL', 'RR'] as const) {
      const id = `g-${w}`;
      if (!has(id)) continue;
      let peak = 0;
      for (const x of hist[`w${w}`]) if (x > peak) peak = x;
      set({ id, peak });
    }
  }
  if (has('trace:speed')) {
    set({ id: 'trace:speed', series: [tail('v', CAP), tail('wFL', CAP), tail('wFR', CAP), tail('wRL', CAP), tail('wRR', CAP)] });
    set({ id: 'trace:g', series: [tail('ax', CAP), tail('ay', CAP)] });
    set({ id: 'trace:pedals', series: [tail('thr', CAP), tail('brk', CAP), tail('steer', CAP).map((s) => (Number.isFinite(s) ? +(s / 5.4).toFixed(1) : NaN))] });
  }
  if (has('gg-main')) {
    const ax = tail('ax', 250);
    const ay = tail('ay', 250); // 10 秒
    const s = windowStats();
    set({ id: 'gg-main', trailX: ay, trailY: ax, pkAcc: s.pkAcc, pkBrk: s.pkBrk, pkL: s.pkL, pkR: s.pkR });
    set({ id: 'trace:mag', series: [ax.map((a, i) => (Number.isFinite(a) && Number.isFinite(ay[i]) ? +Math.hypot(a, ay[i]).toFixed(3) : NaN))] });
  }
  // 图元上写了 history: [信号…] 的曲线图（从图元库加的），把这几路信号的历史写进它的 series
  for (const pen of m.penMap.values()) {
    const extra = pen as Pen & { history?: unknown; windowSec?: number };
    if (!Array.isArray(extra.history) || !extra.history.length) continue;
    const sec = extra.windowSec && extra.windowSec > 0 ? extra.windowSec : 15;
    const n = Math.min(CAP, Math.max(10, Math.round((sec * 1000) / SAMPLE_MS)));
    set({ id: pen.id, series: extra.history.map((k: HistoryKey) => (hist[k] ? tail(k, n) : [])) });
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

// ---------------------------------------------------------------- 页头 / 页脚（低频刷新）
/** 每 250 ms 调用一次（由 link.ts 的巡检驱动）。stale：当前是否判定为数据中断 */
export function tick(stale: boolean) {
  const now = performance.now();
  // 报文频率按 2 秒窗口统计：窗口太短时，页面被卡一下就会显示成 0 Hz
  if (now - rateWindowStart >= 2000) {
    rateHz = (msgCount * 1000) / (now - rateWindowStart);
    msgCount = 0;
    rateWindowStart = now;
    link.hz = rateHz;
  }
  const editing = ui.mode === 'edit';
  const t = new Date();
  const clock = [t.getHours(), t.getMinutes(), t.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':');

  set({ id: 'hdr-clock', text: clock });
  set({ id: 'hdr-hz', text: editing || stale ? '-- Hz' : `${rateHz.toFixed(0)} Hz` });
  set({ id: 'hdr-link-text', text: editing ? '编辑模式' : lastMsgAt === 0 ? '等待数据' : stale ? '重连中…' : '已连接' });
  const lampColor = lastMsgAt === 0 ? C.amber : stale ? C.red : C.green;
  set({ id: 'hdr-link', background: lampColor, color: lampColor, shadowColor: lampColor, shadowBlur: stale ? 0 : 14 });

  // G-G 页的统计数字
  if (has('pkbox-acc')) {
    const s = windowStats();
    // 峰值块自己带正负号：制动、右弯按定义记为负值
    const pk: Record<string, number> = { acc: s.pkAcc, brk: -s.pkBrk, left: s.pkL, right: -s.pkR };
    for (const key of ['acc', 'brk', 'left', 'right']) {
      set({ id: 'pkbox-' + key, value: Math.abs(pk[key]) > 0.005 ? pk[key] : NaN });
    }
    set({ id: 's-pk-long', value: Math.max(s.pkAcc, s.pkBrk) });
    set({ id: 's-pk-lat', value: Math.max(s.pkL, s.pkR) });
    for (const r of [
      ['acc', s.acc],
      ['brk', s.brk],
      ['left', s.left],
      ['right', s.right],
    ] as const) {
      set({ id: `share-${r[0]}-bar`, width: Math.max(r[1] > 0.5 ? 6 : 0, (r[1] / 100) * 760) });
      set({ id: `share-${r[0]}-value`, text: `${r[1].toFixed(0)}%` });
    }
  }
  if (has('pk-acc')) {
    const s = windowStats();
    // 制动、右弯按定义记为负值
    set({ id: 'pk-acc', text: s.pkAcc > 0.005 ? `${signed(s.pkAcc)} g` : '--' });
    set({ id: 'pk-brk', text: s.pkBrk > 0.005 ? `${signed(-s.pkBrk)} g` : '--' });
    set({ id: 'pk-left', text: s.pkL > 0.005 ? `${signed(s.pkL)} g` : '--' });
    set({ id: 'pk-right', text: s.pkR > 0.005 ? `${signed(-s.pkR)} g` : '--' });
  }
}
