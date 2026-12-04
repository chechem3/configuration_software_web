// 每张图纸共有的部分：页头（标题、导航、链路状态）、页脚（图例、提示）和"传感器"图元。
import { C, FONT_NUM, PAGE_W, WHEELS } from '../theme';
import { sensor, shape, text } from '../pens';
import { DATA_POINTS } from '../signals';

export type ViewName = 'cockpit' | 'wheels' | 'trends' | 'gg';

export const TABS: { key: ViewName; label: string }[] = [
  { key: 'cockpit', label: '驾驶舱' },
  { key: 'wheels', label: '轮速' },
  { key: 'trends', label: '趋势曲线' },
  { key: 'gg', label: 'G-G 图' },
];

const TAB_W = 150;
const TAB_GAP = 12;
const TAB_X0 = (PAGE_W - (TAB_W * TABS.length + TAB_GAP * (TABS.length - 1))) / 2;

/** 页头。导航页签是普通图元，点击时通过图元事件（Emit）通知宿主切换图纸。 */
export function header(active: ViewName) {
  const brand = shape('brand', 'rectangle', 24, 20, 44, 44, {
    borderRadius: 12,
    background: 'rgba(56,225,255,0.14)',
    color: 'rgba(56,225,255,0.6)',
    lineWidth: 1.5,
    text: 'CAN',
    textColor: C.cyan,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT_NUM,
    textAlign: 2,
    textVertical: 2,
    textWrap: 2,
  });
  const title = text('hdr-title', 84, 13, 520, 34, '车辆状态实时监测', { size: 27, weight: '700', spacing: 2 });
  const subtitle = text(
    'hdr-sub',
    86,
    49,
    560,
    18,
    'VEHICLE TELEMETRY · CAN → WEBSOCKET · META2D.JS 组态引擎',
    { size: 11.5, color: C.faint, spacing: 2.6 },
  );

  const tabs = TABS.map((t, i) => {
    const on = t.key === active;
    return shape(`nav:${t.key}`, 'rectangle', TAB_X0 + i * (TAB_W + TAB_GAP), 21, TAB_W, 42, {
      borderRadius: 21,
      lineWidth: 1.2,
      color: on ? C.cyan : 'rgba(233,242,255,0.16)',
      background: on ? 'rgba(56,225,255,0.16)' : 'rgba(233,242,255,0.03)',
      text: t.label,
      textColor: on ? C.cyan : C.dim,
      fontSize: 16,
      fontWeight: on ? '600' : '500',
      fontFamily: '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", sans-serif',
      textAlign: 2,
      textVertical: 2,
      textWrap: 2,
      letterSpacing: 1,
      // 点击 → 向宿主发出 "nav:<key>" 事件（PenActionType.Emit = 7）
      events: [{ type: 0, actions: [{ type: 7, payload: { value: `nav:${t.key}` } }] }],
    });
  });

  // 右侧：链路状态 / 频率 / 工况 / 时钟
  const divider = (x: number) => shape(`hdr-div-${x}`, 'rectangle', x, 33, 1, 20, { background: C.hair, color: 'transparent', lineWidth: 0 });
  const status = [
    shape('hdr-status', 'rectangle', 1296, 21, 600, 42, {
      borderRadius: 21,
      background: 'rgba(233,242,255,0.03)',
      color: C.hair,
      lineWidth: 1,
    }),
    shape('hdr-link', 'circle', 1318, 37, 10, 10, { background: C.amber, color: C.amber, lineWidth: 1 }),
    text('hdr-link-text', 1338, 21, 92, 42, '等待数据', { size: 14, color: C.dim }),
    divider(1436),
    text('hdr-hz', 1452, 21, 80, 42, '-- Hz', { size: 16, family: FONT_NUM, weight: '600' }),
    divider(1540),
    text('hdr-phase-label', 1556, 21, 44, 42, '工况', { size: 12, color: C.faint, spacing: 1 }),
    {
      ...text('hdr-phase', 1602, 21, 136, 42, '—', { size: 15, weight: '600', color: C.amber }),
      keepDecimal: 0,
      properties: [{ key: 'text', label: '工况', type: 'string', bind: { id: 'phase' } }],
    },
    divider(1748),
    text('hdr-clock', 1762, 21, 118, 42, '--:--:--', { size: 18, family: FONT_NUM, weight: '600', align: 3 }),
  ];

  return [brand, title, subtitle, ...tabs, ...status];
}

/** 页脚：轮子配色图例、引擎信息、操作提示 */
export function footer() {
  const y = 1034;
  const legend = WHEELS.flatMap((w, i) => [
    shape(`ftr-dot-${w.key}`, 'circle', 24 + i * 124, y + 13, 10, 10, { background: w.color, color: w.color, lineWidth: 1 }),
    text(`ftr-legend-${w.key}`, 24 + i * 124 + 18, y, 100, 36, `${w.key} ${w.name}`, { size: 13, color: C.dim, spacing: 0.5 }),
  ]);
  // 右下角的工具条是固定像素的 DOM 按钮：窗口越窄，图纸缩得越小，它占掉的图纸宽度就越大。
  // 所以文字都排在页脚左半边，窗口缩到 50% 时也不会被按钮压住。
  const info = text('ftr-info', 560, y, 300, 36, '', { size: 12, color: C.faint });
  const hint = text(
    'ftr-hint',
    880,
    y,
    380,
    36,
    '滚轮缩放 · 按住空格拖动平移 · 右下角可进入组态编辑模式',
    { size: 12, color: C.faint, align: 2 },
  );
  return [...legend, info, hint];
}

/** 把所有信号都"绑定"一遍的透明图元：让主线程的 valueUpdate 事件里能拿到每个信号 */
export function sensors() {
  return DATA_POINTS.map((p) => sensor(p.key, p.type));
}
