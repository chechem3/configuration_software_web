//
// 手机版图纸：竖屏可读的驾驶舱精简版。手机浏览器自动打开这一页（判定见 runtime/device.ts）。
//
// 逻辑尺寸按主流手机的宽度设计（390），1:1 显示时字号 12–14，不用放大就能读；
// 屏幕更矮的手机整体等比缩小一点，想看细节可以双指放大。
// 内容：车速表盘、链路状态、三个状态灯、四个数值块；顶部一排页签可以切到电脑版页面。
// 电脑版页面不用页签回来：手机上工具条里有"手机版"按钮，页面列表里也有这一页。
//
import { C, FONT_NUM, FONT_UI } from '../theme';
import { bind, custom, lamp, panel, shape, text, tile, type AnyPen } from '../pens';
import { TABS } from './chrome';

/** 手机版图纸的逻辑尺寸 */
export const MOBILE_W = 390;
export const MOBILE_H = 656;

const MARGIN = 12; // 页签行离屏幕左右边的距离
const TAB_GAP = 6;
const TAB_W = (MOBILE_W - MARGIN * 2 - TAB_GAP * TABS.length) / (TABS.length + 1);

export function mobileCockpit(): AnyPen[] {
  // ── 页签：手机版自己（当前页）+ 电脑版四个页面 ─────────────────────
  const home = shape('nav:mobileCockpit', 'rectangle', MARGIN, 8, TAB_W, 38, {
    borderRadius: 19,
    lineWidth: 1.2,
    color: C.cyan,
    background: 'rgba(56,225,255,0.16)',
    text: '手机版',
    textColor: C.cyan,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT_UI,
    textAlign: 2,
    textVertical: 2,
    textWrap: 2,
  });
  const tabs = TABS.map((t, i) =>
    shape(`nav:${t.key}`, 'rectangle', MARGIN + (i + 1) * (TAB_W + TAB_GAP), 8, TAB_W, 38, {
      borderRadius: 19,
      lineWidth: 1.2,
      color: 'rgba(233,242,255,0.16)',
      background: 'rgba(233,242,255,0.03)',
      text: t.label,
      textColor: C.dim,
      fontSize: 14,
      fontWeight: '500',
      fontFamily: FONT_UI,
      textAlign: 2,
      textVertical: 2,
      textWrap: 2,
      // 点击 → 向宿主发出 "nav:<key>" 事件（PenActionType.Emit = 7）
      events: [{ type: 0, actions: [{ type: 7, payload: { value: `nav:${t.key}` } }] }],
    }),
  );

  // ── 车速：表盘 + 标题行右侧的链路状态 + 表盘下方的三个状态灯 ─────────
  const link = [
    shape('hdr-link', 'circle', 206, 75, 10, 10, { background: C.amber, color: C.amber, lineWidth: 1 }),
    text('hdr-link-text', 224, 66, 70, 28, '等待数据', { size: 13, color: C.dim }),
    text('hdr-hz', 300, 66, 50, 28, '-- Hz', { size: 13, family: FONT_NUM, weight: '600', align: 3 }),
  ];
  const lamps = [lamp('lamp-abs', 72, 317, 16, 'ABS', 'abs', C.amber), lamp('lamp-esp', 172, 317, 16, 'ESP', 'esp', C.violet), lamp('lamp-tc', 272, 317, 16, 'TC', 'tc', C.orange)];

  const speed = panel('p-speed', 20, 56, 350, 296, '车速', '', C.cyan);
  const gauge = custom('m-speed', 'arcGauge', 64, 86, 262, 262, {
    value: 0,
    min: 0,
    max: 280,
    major: 40,
    minor: 8,
    decimals: 0,
    unit: 'km/h',
    accent: C.cyan,
    accent2: C.lime,
    redFrom: 0.82,
    properties: [bind('v')],
  });

  // ── 四个数值块 ────────────────────────────────────────────────────
  const tiles = [
    tile('m-ax', 20, 364, 167, 138, '纵向加速度', 'ax', 'g', 2, { signed: true }),
    tile('m-ay', 203, 364, 167, 138, '横向加速度', 'ay', 'g', 2, { signed: true }),
    tile('m-rpm', 20, 516, 167, 138, '发动机转速', 'rpm', 'rpm', 0),
    tile('m-steer', 203, 516, 167, 138, '方向盘转角', 'steer', '°', 0),
  ];

  return [home, ...tabs, speed, ...link, gauge, ...lamps.flat(), ...tiles];
}
