//
// 内置页：代码生成的图纸（"图纸零件"在 views/ 里），以及新建用户图纸的起点。
// 内置页不落盘，id 固定成 builtin:<视图名>；要改内容只能复制成用户图纸再改。
//
import type { Meta2dData } from '@meta2d/core';
import { PAGE_H, PAGE_W } from '../theme';
import { DATA_POINTS } from '../signals';
import { TABS, footer, header, sensors, type ViewName } from '../views/chrome';
import { datasource, type AnyPen } from '../pens';
import { cockpit } from '../views/cockpit';
import { wheels } from '../views/wheels';
import { trends } from '../views/trends';
import { gg } from '../views/gg';
import { MOBILE_H, MOBILE_W, mobileCockpit } from '../views/mobileCockpit';
import { BUILTIN_PREFIX, type DrawingEnvelope, type DrawingKind, type DrawingMeta } from './envelope';

// ---------------------------------------------------------------- 数据源地址
const qs = new URLSearchParams(location.search);
// 默认连"页面所在主机"的 8765 端口：模拟器和 Web 服务跑在同一台机器上时，局域网里的任何设备都能直接打开页面。
// 也可以用 ?ws=ws://192.168.1.10:8765/can 指定别的地址。
let wsUrl = qs.get('ws') ?? `ws://${location.hostname || 'localhost'}:8765/can`;
// 页面地址上的 ?hz=<n>：向工控机申请更低的推送频率（比如手机用 ?hz=20，省电也省流量；规则见 simulator/index.mjs）。
// ?ws= 里自己已经带了 hz 的，以它为准
const hz = qs.get('hz');
if (hz && !/[?&]hz=/.test(wsUrl)) wsUrl += `${wsUrl.includes('?') ? '&' : '?'}hz=${encodeURIComponent(hz)}`;
export const WS_URL = wsUrl;

// ---------------------------------------------------------------- 内置页
/** 铺满整页的深色网格背景 */
const backdrop = (): AnyPen => ({ id: 'backdrop', type: 'backdrop', x: 0, y: 0, width: PAGE_W, height: PAGE_H });

/** 拼出一张电脑端的完整图纸：背景 + 页头页脚 + 传感器 + 页面内容 + 数据源 */
function desktopPage(label: string, view: ViewName, pens: () => AnyPen[]): Meta2dData {
  return {
    name: `车辆状态实时监测 · ${label}`,
    width: PAGE_W,
    height: PAGE_H,
    x: 0,
    y: 0,
    scale: 1,
    pens: [backdrop(), ...header(view), ...footer(), ...sensors(), ...pens()],
    datasources: [datasource(WS_URL, DATA_POINTS)],
  };
}

/** 手机版的背景比图纸大得多：屏幕比图纸高时，上下露出来的也是背景，不是空白 */
const wideBackdrop = (): AnyPen => ({ id: 'backdrop', type: 'backdrop', x: -2 * MOBILE_W, y: -2 * MOBILE_H, width: 5 * MOBILE_W, height: 5 * MOBILE_H });

/** 手机版图纸：背景 + 传感器 + 页面内容 + 数据源 */
function mobilePage(): Meta2dData {
  return {
    name: '车辆状态实时监测 · 手机版',
    width: MOBILE_W,
    height: MOBILE_H,
    x: 0,
    y: 0,
    scale: 1,
    pens: [wideBackdrop(), ...sensors(), ...mobileCockpit()],
    datasources: [datasource(WS_URL, DATA_POINTS)],
  };
}

/** 内置页一览：视图名 → 名称、种类和生成函数 */
const PAGES: Record<string, { name: string; kind: DrawingKind; build: () => Meta2dData }> = {
  cockpit: { name: '驾驶舱', kind: 'desktop', build: () => desktopPage('驾驶舱', 'cockpit', cockpit) },
  wheels: { name: '轮速', kind: 'desktop', build: () => desktopPage('轮速', 'wheels', wheels) },
  trends: { name: '趋势曲线', kind: 'desktop', build: () => desktopPage('趋势曲线', 'trends', trends) },
  gg: { name: 'G-G 图', kind: 'desktop', build: () => desktopPage('G-G 图', 'gg', gg) },
  mobileCockpit: { name: '手机版驾驶舱', kind: 'mobile', build: mobilePage },
};

const VIEWS = Object.keys(PAGES);

export const builtinId = (view: string) => BUILTIN_PREFIX + view;
/** 内置页的 id 去掉前缀后的视图名；不是内置页返回 null */
export function builtinView(id: string): string | null {
  if (!id.startsWith(BUILTIN_PREFIX)) return null;
  const view = id.slice(BUILTIN_PREFIX.length);
  return VIEWS.includes(view) ? view : null;
}
/** 内置页的短名（cockpit）或完整 id（builtin:cockpit）都认，统一成完整 id；不是内置页返回 null */
export function toBuiltinId(nameOrId: string): string | null {
  const view = builtinView(nameOrId) ?? (VIEWS.includes(nameOrId) ? nameOrId : null);
  return view ? builtinId(view) : null;
}

/** 电脑上默认打开的图纸 */
export const DEFAULT_DRAWING = builtinId('cockpit');
/** 手机版布局下默认打开的图纸 */
export const MOBILE_DRAWING = builtinId('mobileCockpit');

/** 地址参数 ?view= 指定的图纸。认三种写法：内置页短名（cockpit）、完整 id（builtin:cockpit、u_xxx）；没写或写错了返回 null */
export function drawingFromUrl(): string | null {
  const raw = qs.get('view');
  if (!raw) return null;
  const builtin = toBuiltinId(raw);
  if (builtin) return builtin;
  return /^u_[A-Za-z0-9_-]{1,64}$/.test(raw) ? raw : null;
}

/** 内置页在页面列表里的样子 */
export const builtinList = (): DrawingMeta[] => VIEWS.map((view) => builtinMeta(builtinId(view))!);

/** 内置页在页面列表里的样子；id 不是内置页时返回 null */
export function builtinMeta(id: string): DrawingMeta | null {
  const view = builtinView(id);
  return view ? { id, name: PAGES[view].name, kind: PAGES[view].kind } : null;
}

/** 生成一张内置页的图纸。id 不是内置页时返回 null */
export function builtinEnvelope(id: string): DrawingEnvelope | null {
  const meta = builtinMeta(id);
  return meta ? { ...meta, data: PAGES[builtinView(id)!].build() } : null;
}

// ---------------------------------------------------------------- 新图纸
/** 用户图纸的 id：u_<6位随机>_<base36时间戳>。Simulator 那边只认这个形状（它同时是文件名） */
export function newId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const rand = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  return `u_${rand}_${Date.now().toString(36)}`;
}

/**
 * 一张空白的电脑端图纸：背景、数据源（demo 的 27 个信号）和 27 个 1×1 的透明"传感器"图元，图元从编辑器里放。
 * 传感器只为把信号带进主线程（断线判定和历史曲线都靠它），看不见、点不到，画的时候不用管。
 */
export function blankDrawing(): DrawingEnvelope {
  return {
    id: newId(),
    name: '新图纸',
    kind: 'desktop',
    data: {
      name: '新图纸',
      width: PAGE_W,
      height: PAGE_H,
      x: 0,
      y: 0,
      scale: 1,
      pens: [backdrop(), ...sensors()],
      datasources: [datasource(WS_URL, DATA_POINTS)],
    },
  };
}
