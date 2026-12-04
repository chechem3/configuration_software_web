// 趋势曲线页：三块上下排开的滚动曲线。
import { C, WHEELS } from '../theme';
import { AnyPen, custom, panel } from '../pens';

const ROWS = [
  {
    id: 'speed',
    title: '车速与四轮轮速',
    sub: '最近 15 秒 · km/h',
    accent: C.cyan,
    colors: [C.white, ...WHEELS.map((w) => w.color)],
    names: ['车速', 'FL', 'FR', 'RL', 'RR'],
    yMin: 0,
    yMax: 200,
    gridY: 5,
    extra: { boldFirst: true },
  },
  {
    id: 'g',
    title: '纵向 / 横向加速度',
    sub: '最近 15 秒 · g（纵向加速为正，横向左弯为正）',
    accent: C.lime,
    colors: [C.lime, C.violet],
    names: ['纵向 ax', '横向 ay'],
    yMin: -1.2,
    yMax: 1.2,
    gridY: 8,
    extra: {
      refLines: [
        { value: 0, color: 'rgba(233,242,255,0.55)' },
        { value: 1, color: 'rgba(233,242,255,0.16)' },
        { value: -1, color: 'rgba(233,242,255,0.16)' },
        { value: 0.5, color: 'rgba(233,242,255,0.10)' },
        { value: -0.5, color: 'rgba(233,242,255,0.10)' },
      ],
    },
  },
  {
    id: 'pedals',
    title: '踏板与方向盘',
    sub: '最近 15 秒 · %（方向盘 ±540° 折算为 ±100%）',
    accent: C.green,
    colors: [C.green, C.red, C.violet],
    names: ['油门', '刹车', '方向盘'],
    yMin: -110,
    yMax: 110,
    gridY: 4,
    extra: { refLines: [{ value: 0, color: 'rgba(233,242,255,0.55)' }] },
  },
];

export function trends(): AnyPen[] {
  const pens: AnyPen[] = [];
  ROWS.forEach((r, i) => {
    const y = 96 + i * 312;
    pens.push(panel(`p-${r.id}`, 24, y, 1872, 292, r.title, '', r.accent));
    pens.push(
      custom(`trace:${r.id}`, 'traceChart', 24, y, 1872, 292, {
        series: r.names.map(() => []),
        colors: r.colors,
        names: r.names,
        yMin: r.yMin,
        yMax: r.yMax,
        gridY: r.gridY,
        windowSec: 15,
        legendRight: true,
        padTop: 78,
        ...r.extra,
      }),
    );
  });
  return pens;
}
