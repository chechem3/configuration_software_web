// 轮速页：四个轮子各一块表 + 刹车盘温度条；下方是轮速偏差曲线和轮速对比条。
import { C, WHEELS } from '../theme';
import { AnyPen, bind, custom, hBar, panel } from '../pens';

const COL_X = [24, 498, 972, 1446]; // 四列的横坐标，列宽 450，间距 24

export function wheels(): AnyPen[] {
  const pens: AnyPen[] = [];

  // ── 第一行：四个轮子 ─────────────────────────────────────
  WHEELS.forEach((w, i) => {
    const x = COL_X[i];
    pens.push(panel(`p-${w.key}`, x, 96, 450, 500, `${w.name}轮速`, `${w.key} WHEEL SPEED`, w.color));
    pens.push(
      custom(`g-${w.key}`, 'arcGauge', x + 45, 122, 360, 360, {
        value: 0,
        min: 0,
        max: 300,
        major: 50,
        minor: 10,
        decimals: 1,
        unit: 'km/h',
        accent: w.color,
        peak: 0, // 最近 15 秒的峰值，主线程写入
        properties: [bind(`w${w.key}`)],
      }),
    );
    pens.push(
      custom(`tb-${w.key}`, 'heatBar', x + 36, 494, 378, 80, {
        title: `${w.name}刹车盘温度`,
        value: 32,
        properties: [bind(`tb${w.key}`)],
      }),
    );
  });

  // ── 第二行左：轮速相对车速的偏差 ─────────────────────────
  // 纵轴只看 ±8 km/h：转弯时的内外轮差（±1 左右）才看得清；ABS 抱死时 −20 km/h 的凹陷会触底，用"削顶"换分辨率
  pens.push(panel('p-diff', 24, 620, 1240, 392, '四轮轮速相对车速的偏差', '最近 15 秒 · km/h · 纵轴 ±8', C.cyan));
  pens.push(
    custom('trace:wheel', 'traceChart', 24, 620, 1240, 392, {
      series: [[], [], [], []],
      colors: WHEELS.map((w) => w.color),
      names: WHEELS.map((w) => `${w.key} − 车速`),
      yMin: -8,
      yMax: 6,
      gridY: 7,
      windowSec: 15,
      legendRight: true,
      padTop: 78,
      refLines: [{ value: 0, color: 'rgba(233,242,255,0.5)' }],
    }),
  );

  // ── 第二行右：轮速对比条（每根条的长度直接绑定轮速数值）────
  pens.push(panel('p-cmp', 1288, 620, 608, 392, '轮速对比', '条长 = 轮速 · 满量程 300 km/h', C.cyan));
  const rows = [...WHEELS.map((w) => ({ key: w.key, color: w.color, signal: `w${w.key}` })), { key: 'V', color: C.white, signal: 'v' }];
  rows.forEach((r, i) => {
    pens.push(hBar(`cmp-${r.key}`, 1316, 694 + i * 58, 552, 28, r.key, r.signal, r.color, { max: 300 }));
  });

  return pens;
}
