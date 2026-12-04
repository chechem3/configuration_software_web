// G-G 图页：左边一张大图，右边是合成加速度曲线和最近 15 秒的工况统计。
import { C } from '../theme';
import { AnyPen, bindSelf, custom, panel, text, tile } from '../pens';

export function gg(): AnyPen[] {
  const pens: AnyPen[] = [];

  // ── 左：大 G-G 图 + 四个方向的峰值 ────────────────────────
  pens.push(panel('p-gg', 24, 96, 660, 916, 'G-G 图', '最近 10 秒 · 单位 g', C.lime));
  pens.push(
    custom('gg-main', 'ggDiagram', 44, 150, 620, 716, {
      ax: 0,
      ay: 0,
      gMax: 1.2,
      trailX: [],
      trailY: [],
      pkAcc: 0,
      pkBrk: 0,
      pkL: 0,
      pkR: 0,
      properties: bindSelf('ax', 'ay'),
    }),
  );
  // 四个峰值由主线程算好写入（manual：不绑定信号）
  pens.push(tile('pkbox-acc', 44, 880, 148, 104, '加速峰值', '', 'g', 2, { manual: true, signed: true, accent: C.lime }));
  pens.push(tile('pkbox-brk', 204, 880, 148, 104, '制动峰值', '', 'g', 2, { manual: true, signed: true, accent: C.orange }));
  pens.push(tile('pkbox-left', 364, 880, 148, 104, '左弯峰值', '', 'g', 2, { manual: true, signed: true, accent: C.cyan }));
  pens.push(tile('pkbox-right', 524, 880, 148, 104, '右弯峰值', '', 'g', 2, { manual: true, signed: true, accent: C.violet }));

  // ── 右上：合成加速度曲线 ──────────────────────────────────
  pens.push(panel('p-mag', 708, 96, 1188, 440, '合成加速度', '', C.lime));
  pens.push(
    custom('trace:mag', 'traceChart', 708, 96, 1188, 440, {
      series: [[]],
      colors: [C.lime],
      names: ['|a| = √(ax² + ay²)'],
      yMin: 0,
      yMax: 1.4,
      gridY: 7,
      windowSec: 15,
      legendRight: true,
      padTop: 78,
      fillFirst: true,
      boldFirst: true,
      refLines: [{ value: 1, color: 'rgba(233,242,255,0.22)', label: '1g' }],
    }),
  );

  // ── 右下：当前值、窗口峰值、时间占比 ──────────────────────
  pens.push(panel('p-stats', 708, 560, 1188, 452, '工况统计', '最近 15 秒', C.violet));
  pens.push(tile('s-ax', 740, 612, 262, 150, '当前纵向', 'ax', 'g', 2, { signed: true }));
  pens.push(tile('s-ay', 1020, 612, 262, 150, '当前横向', 'ay', 'g', 2, { signed: true }));
  pens.push(tile('s-pk-long', 1300, 612, 262, 150, '纵向峰值', '', 'g  绝对值', 2, { manual: true, signed: true }));
  pens.push(tile('s-pk-lat', 1580, 612, 262, 150, '横向峰值', '', 'g  绝对值', 2, { manual: true, signed: true }));

  const shares = [
    { id: 'acc', name: '加速', color: C.lime },
    { id: 'brk', name: '制动', color: C.orange },
    { id: 'left', name: '左弯', color: C.cyan },
    { id: 'right', name: '右弯', color: C.violet },
  ];
  shares.forEach((s, i) => {
    const y = 808 + i * 48;
    pens.push(text(`share-${s.id}-label`, 760, y, 90, 26, s.name, { size: 15, weight: '600' }));
    pens.push({ id: `share-${s.id}-track`, type: 'rectangle', x: 860, y, width: 760, height: 26, borderRadius: 13, background: 'rgba(233,242,255,0.06)', color: 'transparent', lineWidth: 0 });
    pens.push({
      id: `share-${s.id}-bar`,
      type: 'rectangle',
      x: 860,
      y,
      width: 1,
      height: 26,
      borderRadius: 0.5,
      background: s.color,
      color: 'transparent',
      lineWidth: 0,
      shadowColor: s.color,
      shadowBlur: 10,
    });
    pens.push(text(`share-${s.id}-value`, 1640, y, 236, 26, '--', { size: 18, weight: '600', align: 3, color: s.color, extra: { fontFamily: 'Bahnschrift, "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif' } }));
  });

  return pens;
}
