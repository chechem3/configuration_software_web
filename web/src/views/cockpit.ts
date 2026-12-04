// 驾驶舱：车速表、踏板与方向盘、俯视车身、G-G 图、转速条、车速走势。
import { C, FONT_NUM, WHEELS } from '../theme';
import { AnyPen, bind, bindSelf, custom, lamp, panel, text, tile } from '../pens';

export function cockpit(): AnyPen[] {
  const wheels = WHEELS.flatMap((w) => [`w${w.key}`, `s${w.key}`, `tb${w.key}`]);

  return [
    // ── 左列：车速 + 踏板/转向 ─────────────────────────────
    panel('p-speed', 24, 96, 600, 600, '车速', 'VEHICLE SPEED', C.cyan),
    custom('g-speed', 'arcGauge', 54, 136, 540, 540, {
      value: 0,
      min: 0,
      max: 280,
      major: 20,
      minor: 4,
      decimals: 0,
      unit: 'km/h',
      accent: C.cyan,
      accent2: C.lime,
      redFrom: 0.82,
      properties: [bind('v')],
    }),

    panel('p-pedals', 24, 720, 600, 300, '踏板与转向', 'PEDALS & STEERING', C.green),
    custom('pedals', 'pedalBars', 44, 772, 300, 224, { thr: 0, brk: 0, properties: bindSelf('thr', 'brk') }),
    custom('g-steer', 'arcGauge', 336, 744, 280, 280, {
      value: 0,
      min: -540,
      max: 540,
      major: 270,
      minor: 9,
      decimals: 0,
      unit: '°',
      title: '方向盘',
      accent: C.violet,
      startAngle: 180,
      endAngle: 360,
      properties: [bind('steer')],
    }),

    // ── 中列：车身 + 四个数值块 ─────────────────────────────
    panel('p-car', 648, 96, 576, 752, '车身姿态', '四轮轮速 / 滑移 / 刹车盘温度', C.cyan),
    custom('car', 'carTop', 648, 134, 576, 692, {
      steer: 0,
      brk: 0,
      abs: 0,
      esp: 0,
      tc: 0,
      properties: bindSelf('steer', 'brk', 'abs', 'esp', 'tc', ...wheels),
    }),
    tile('t-ax', 648, 872, 132, 148, '纵向加速度', 'ax', 'g  加速为正', 2, { signed: true }),
    tile('t-ay', 796, 872, 132, 148, '横向加速度', 'ay', 'g  左弯为正', 2, { signed: true }),
    tile('t-yaw', 944, 872, 132, 148, '横摆角速度', 'yaw', '°/s', 1),
    tile('t-steer', 1092, 872, 132, 148, '方向盘转角', 'steer', '°', 0),

    // ── 右列：G-G 图 + 状态灯、发动机、车速走势 ─────────────
    panel('p-gg', 1272, 96, 624, 472, 'G-G 图', '加速度矢量 · 最近 4 秒', C.lime),
    custom('gg', 'ggDiagram', 1290, 142, 384, 384, {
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
    ...lampColumn(),

    panel('p-rpm', 1272, 592, 624, 212, '发动机', 'ENGINE', C.amber),
    custom('rpm', 'rpmStrip', 1292, 632, 584, 154, { rpm: 0, gear: 0, t: 0, properties: bindSelf('rpm', 'gear', 't') }),

    panel('p-spark', 1272, 828, 624, 192, '车速走势', '最近 10 秒 · km/h', C.cyan),
    custom('spark', 'traceChart', 1272, 828, 624, 192, {
      series: [[]],
      colors: [C.cyan],
      names: ['车速'],
      yMin: 0,
      yMax: 200,
      gridY: 4,
      windowSec: 10,
      legendRight: true,
      fillFirst: true,
      boldFirst: true,
      padTop: 62,
    }),
  ];
}

/** G-G 面板右侧：三个状态灯 + 四个方向的峰值 */
function lampColumn(): AnyPen[] {
  const peaks: AnyPen[] = [];
  const rows = [
    { id: 'acc', name: '加速', color: C.lime },
    { id: 'brk', name: '制动', color: C.orange },
    { id: 'left', name: '左弯', color: C.cyan },
    { id: 'right', name: '右弯', color: C.violet },
  ];
  rows.forEach((r, i) => {
    const y = 372 + i * 42;
    peaks.push(text(`pk-${r.id}-label`, 1704, y, 90, 30, `${r.name}峰值`, { size: 13, color: C.dim }));
    peaks.push(text(`pk-${r.id}`, 1790, y, 84, 30, '--', { size: 22, family: FONT_NUM, weight: '600', align: 3, color: r.color }));
  });
  return [
    ...lamp('lamp-abs', 1704, 176, 18, 'ABS 防抱死', 'abs', C.amber),
    ...lamp('lamp-esp', 1704, 238, 18, 'ESP 车身稳定', 'esp', C.violet),
    ...lamp('lamp-tc', 1704, 300, 18, 'TC 牵引力控制', 'tc', C.orange),
    shapeLine('pk-sep', 1704, 348, 170),
    ...peaks,
  ];
}

function shapeLine(id: string, x: number, y: number, w: number): AnyPen {
  return { id, type: 'rectangle', x, y, width: w, height: 1, background: C.hair, color: 'transparent', lineWidth: 0 };
}
