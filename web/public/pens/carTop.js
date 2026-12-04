// 俯视车身图元：车、四个轮子、每个轮子旁边的轮速标注，以及底部的 ABS / ESP / TC 状态。
//
// 属性：steer（方向盘转角°，左转为正）、brk、wFL wFR wRL wRR（轮速）、sFL sFR sRL sRR（滑移率）、
//       tbFL tbFR tbRL tbRR（刹车盘温度°C）、abs、esp、tc（0/1）
import { COL, FONT_NUM, WHEELS } from './theme.js';
import { num, clamp, rr, label, glow, noGlow, hexA, heatColor } from './draw.js';

const STEER_RATIO = 15; // 与模拟器一致：方向盘转角 / 前轮转角

// 车身轮廓的右半边（从车头到车尾中线）：[离中心线的距离(占车宽), 纵向位置(占车长)]，左右对称
const OUTLINE_R = [
  [0.0, 0.018],
  [0.23, 0.032],
  [0.345, 0.07],
  [0.395, 0.14],
  [0.405, 0.235],
  [0.395, 0.33],
  [0.4, 0.45],
  [0.42, 0.59],
  [0.425, 0.72],
  [0.4, 0.83],
  [0.345, 0.92],
  [0.24, 0.965],
  [0.0, 0.98],
];
const WHEELS_POS = [
  { du: -0.335, v: 0.19, len: 0.115, wid: 0.1 },
  { du: 0.335, v: 0.19, len: 0.115, wid: 0.1 },
  { du: -0.345, v: 0.76, len: 0.125, wid: 0.11 },
  { du: 0.345, v: 0.76, len: 0.125, wid: 0.11 },
];

/** Catmull-Rom 样条转三次贝塞尔，画一条闭合的平滑轮廓。 */
function splineClosed(ctx, pts) {
  const n = pts.length;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
  ctx.closePath();
}

export function carTop(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const cw = Math.min(w * 0.46, h * 0.42); // 车宽（px）
  const ch = cw * 2.08; // 车长
  const ox = x + w / 2; // 中心线
  const oy = y + (h - ch) / 2;
  const P = (du, v) => [ox + du * cw, oy + v * ch];
  const steer = num(pen.steer);
  const brk = num(pen.brk);

  ctx.save();

  // ---- 车身
  const outline = [];
  for (const [du, v] of OUTLINE_R) outline.push(P(du, v));
  for (let i = OUTLINE_R.length - 2; i >= 1; i--) outline.push(P(-OUTLINE_R[i][0], OUTLINE_R[i][1]));
  ctx.beginPath();
  splineClosed(ctx, outline);
  const body = ctx.createLinearGradient(ox - cw * 0.5, 0, ox + cw * 0.5, 0);
  body.addColorStop(0, '#0b1322');
  body.addColorStop(0.26, '#16264a');
  body.addColorStop(0.5, '#253c73');
  body.addColorStop(0.74, '#16264a');
  body.addColorStop(1, '#0b1322');
  ctx.fillStyle = body;
  glow(ctx, 'rgba(56,225,255,0.4)', 36);
  ctx.fill();
  noGlow(ctx);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(150,205,255,0.6)';
  ctx.stroke();

  // 引擎盖上的两道折线
  for (const s of [-1, 1]) {
    const a = P(s * 0.15, 0.055);
    const b = P(s * 0.235, 0.33);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(160,210,255,0.28)';
    ctx.stroke();
  }
  // 后视镜
  for (const s of [-1, 1]) {
    const m = P(s * 0.445, 0.365);
    rr(ctx, m[0] - cw * 0.038, m[1] - ch * 0.012, cw * 0.076, ch * 0.024, cw * 0.012);
    ctx.fillStyle = '#1a2b52';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(150,205,255,0.5)';
    ctx.stroke();
  }

  // ---- 四个轮子
  WHEELS.forEach((wdef, i) => {
    const wp = WHEELS_POS[i];
    const c = P(wp.du, wp.v);
    const ww = wp.wid * cw;
    const wl = wp.len * ch;
    const slip = num(pen['s' + wdef.key]);
    const tb = num(pen['tb' + wdef.key], 32);
    const isFront = i < 2;
    // 前轮随方向盘转动。真实前轮转角很小，这里放大 2.2 倍便于看清
    const rot = isFront ? ((-steer / STEER_RATIO) * 2.2 * Math.PI) / 180 : 0;

    // 轮拱
    rr(ctx, c[0] - ww * 0.8, c[1] - wl * 0.62, ww * 1.6, wl * 1.24, ww * 0.4);
    ctx.fillStyle = '#080d17';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(150,205,255,0.22)';
    ctx.stroke();

    ctx.save();
    ctx.translate(c[0], c[1]);
    ctx.rotate(rot);
    const locking = slip < -0.05; // 抱死（ABS）
    const spinning = slip > 0.05; // 空转（TC）
    if (locking || spinning) {
      glow(ctx, locking ? 'rgba(255,176,32,0.95)' : 'rgba(196,160,255,0.95)', 24);
    }
    rr(ctx, -ww / 2, -wl / 2, ww, wl, ww * 0.3);
    ctx.fillStyle = locking ? '#6a4410' : spinning ? '#4a3a78' : '#0d121d';
    ctx.fill();
    noGlow(ctx);
    ctx.lineWidth = 2;
    ctx.strokeStyle = wdef.color;
    ctx.stroke();
    // 胎面
    ctx.beginPath();
    for (let k = -1; k <= 1; k++) {
      ctx.moveTo(-ww * 0.3, (k * wl) / 3.6);
      ctx.lineTo(ww * 0.3, (k * wl) / 3.6);
    }
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = hexA(wdef.color, 0.45);
    ctx.stroke();
    // 轮毂：颜色表示刹车盘温度
    ctx.beginPath();
    ctx.arc(0, 0, ww * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = heatColor(tb);
    ctx.fill();
    ctx.restore();

    // ---- 轮速标注（文字在车身外侧，一根引线连到轮拱）
    const left = wp.du < 0;
    const lineX = left ? ox - cw * 0.7 : ox + cw * 0.7; // 引线靠文字的一端
    const textX = lineX + (left ? -14 : 14);
    const align = left ? 'right' : 'left';
    const cy0 = c[1];
    const speed = num(pen['w' + wdef.key]);

    ctx.beginPath();
    ctx.moveTo(lineX, cy0 - 22);
    ctx.lineTo(c[0] + (left ? -ww * 0.8 : ww * 0.8), cy0 - 22);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = hexA(wdef.color, 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lineX, cy0 - 22, 3, 0, Math.PI * 2);
    ctx.fillStyle = hexA(wdef.color, 0.8);
    ctx.fill();

    label(ctx, wdef.key, textX, cy0 - 58, { size: 15, weight: 700, color: wdef.color, align, spacing: '2px' });
    label(ctx, speed.toFixed(1), textX, cy0 - 22, { size: 38, weight: 600, family: FONT_NUM, align });
    label(ctx, 'km/h', textX, cy0 + 6, { size: 12, color: COL.dim, align });

    // 滑移率小条：中线两侧，左负（抱死）右正（空转）
    const bw = 64;
    const bx = left ? textX - bw : textX;
    rr(ctx, bx, cy0 + 20, bw, 5, 2.5);
    ctx.fillStyle = 'rgba(233,242,255,0.10)';
    ctx.fill();
    const halfW = (bw / 2) * clamp(Math.abs(slip) / 0.3, 0, 1);
    if (halfW > 0.5) {
      rr(ctx, slip < 0 ? bx + bw / 2 - halfW : bx + bw / 2, cy0 + 20, halfW, 5, 2.5);
      ctx.fillStyle = locking ? COL.amber : spinning ? COL.violet : wdef.color;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(bx + bw / 2, cy0 + 16);
    ctx.lineTo(bx + bw / 2, cy0 + 29);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(233,242,255,0.55)';
    ctx.stroke();
    label(ctx, locking ? '抱死' : spinning ? '空转' : '滑移率', textX, cy0 + 40, {
      size: 11,
      color: locking || spinning ? (locking ? COL.amber : COL.violet) : COL.faint,
      align,
    });
  });

  // ---- 座舱玻璃（压在轮子上面的只有车身中线区域，不遮挡轮子）
  ctx.beginPath();
  const canopy = [
    P(-0.27, 0.35),
    P(0.27, 0.35),
    P(0.315, 0.43),
    P(0.305, 0.56),
    P(0.245, 0.66),
    P(-0.245, 0.66),
    P(-0.305, 0.56),
    P(-0.315, 0.43),
  ];
  splineClosed(ctx, canopy);
  const glass = ctx.createLinearGradient(0, oy + ch * 0.35, 0, oy + ch * 0.66);
  glass.addColorStop(0, 'rgba(56,225,255,0.5)');
  glass.addColorStop(0.4, 'rgba(20,50,90,0.78)');
  glass.addColorStop(1, 'rgba(8,16,34,0.92)');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(140,215,255,0.55)';
  ctx.stroke();

  // 车灯：前灯常亮，刹车灯随刹车亮起
  for (const s of [-1, 1]) {
    const hp = P(s * 0.27, 0.05);
    ctx.beginPath();
    ctx.ellipse(hp[0], hp[1], cw * 0.05, cw * 0.016, 0, 0, Math.PI * 2);
    glow(ctx, 'rgba(180,230,255,0.9)', 14);
    ctx.fillStyle = 'rgba(200,235,255,0.9)';
    ctx.fill();
    noGlow(ctx);

    const bp = P(s * 0.27, 0.957);
    ctx.beginPath();
    ctx.ellipse(bp[0], bp[1], cw * 0.06, cw * 0.014, 0, 0, Math.PI * 2);
    if (brk > 3) glow(ctx, 'rgba(255,60,60,0.95)', 28);
    ctx.fillStyle = brk > 3 ? '#ff3b3b' : 'rgba(140,40,50,0.6)';
    ctx.fill();
    noGlow(ctx);
  }

  // ---- 底部状态灯
  const pills = [
    { name: 'ABS', on: num(pen.abs) === 1, color: COL.amber },
    { name: 'ESP', on: num(pen.esp) === 1, color: COL.violet },
    { name: 'TC', on: num(pen.tc) === 1, color: COL.orange },
  ];
  const pw = 96;
  const pgap = 18;
  const px0 = ox - (pw * 3 + pgap * 2) / 2;
  const py = y + h - 50;
  pills.forEach((p, i) => {
    const px = px0 + i * (pw + pgap);
    rr(ctx, px, py, pw, 32, 16);
    if (p.on) {
      glow(ctx, p.color, 18);
      ctx.fillStyle = hexA(p.color, 0.9);
      ctx.fill();
      noGlow(ctx);
    } else {
      ctx.fillStyle = 'rgba(233,242,255,0.04)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(233,242,255,0.18)';
      ctx.stroke();
    }
    label(ctx, p.name, px + pw / 2, py + 16.5, {
      size: 14,
      weight: 700,
      color: p.on ? '#06090f' : COL.dim,
      align: 'center',
      spacing: '2px',
    });
  });

  ctx.restore();
}
