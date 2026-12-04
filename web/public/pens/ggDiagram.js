// G-G 图：横轴是横向加速度（左弯在左），纵轴是纵向加速度（加速在上、制动在下）。
//
// 属性：ax、ay（单位 g，ay 正值 = 左弯）、gMax（外圈量程，默认 1.2g）、
//       trailX / trailY（轨迹点的 ay / ax 序列，由主线程按时间推入）、
//       pkAcc pkBrk pkL pkR（四个方向的峰值 g，可选）、inset（外圈到图元边框的留白）
// 轨迹按受力方向着色：加速 = 绿、制动 = 橙、左弯 = 青、右弯 = 紫，和页面上的峰值图例一致。
import { COL, FONT_NUM } from './theme.js';
import { num, label, glow, noGlow } from './draw.js';

const STEP = 0.2; // 网格环间隔（g）
const LIMIT = 1.0; // 附着极限所在的环（g），画成虚线
const DIRS = [
  { weight: (ax, ay) => Math.max(ax, 0), hex: COL.lime },
  { weight: (ax, ay) => Math.max(-ax, 0), hex: COL.orange },
  { weight: (ax, ay) => Math.max(ay, 0), hex: COL.cyan },
  { weight: (ax, ay) => Math.max(-ay, 0), hex: COL.violet },
];

/** 按 (ax, ay) 在四个方向上的分量混合出颜色 */
function dirColor(ax, ay, alpha) {
  let r = 0;
  let g = 0;
  let b = 0;
  let sum = 0;
  for (const d of DIRS) {
    const w = d.weight(ax, ay);
    if (w <= 0) continue;
    const n = parseInt(d.hex.slice(1), 16);
    r += ((n >> 16) & 255) * w;
    g += ((n >> 8) & 255) * w;
    b += (n & 255) * w;
    sum += w;
  }
  if (sum < 1e-6) return `rgba(233,242,255,${alpha})`;
  return `rgba(${Math.round(r / sum)},${Math.round(g / sum)},${Math.round(b / sum)},${alpha})`;
}

export function ggDiagram(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const cx = x + w / 2;
  const cy = y + h / 2;
  const R = Math.max(20, Math.min(w, h) / 2 - num(pen.inset, 22));
  const gMax = Math.max(0.5, num(pen.gMax, 1.2));
  const k = R / gMax; // 每 1g 对应的像素
  const ax = num(pen.ax);
  const ay = num(pen.ay);
  const trailX = Array.isArray(pen.trailX) ? pen.trailX : [];
  const trailY = Array.isArray(pen.trailY) ? pen.trailY : [];
  const n = Math.min(trailX.length, trailY.length);
  const small = R < 220; // 小尺寸（驾驶舱里那张）：刻度字小一号

  ctx.save();

  // 网格环：从内到外每 0.2g 一圈。用整数计数，避免 1.2 - 0.25×4 这类浮点误差把刻度挪偏
  for (let i = 1; i * STEP <= gMax + 1e-9; i++) {
    const g = i * STEP;
    const isLimit = Math.abs(g - LIMIT) < 1e-9;
    const isOuter = gMax - g < 1e-9;
    ctx.beginPath();
    ctx.arc(cx, cy, g * k, 0, Math.PI * 2);
    ctx.lineWidth = isOuter ? 1.4 : 1;
    ctx.strokeStyle = isOuter ? 'rgba(233,242,255,0.26)' : isLimit ? 'rgba(233,242,255,0.30)' : 'rgba(233,242,255,0.085)';
    if (isLimit) ctx.setLineDash([6, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!isOuter) {
      // 刻度数字写在纵轴左侧，不挡轴上的轨迹
      label(ctx, g.toFixed(1) + (isLimit ? ' g' : ''), cx - 9, cy - g * k, {
        size: small ? 10 : 11,
        family: FONT_NUM,
        color: isLimit ? COL.dim : COL.faint,
        align: 'right',
      });
    }
  }
  label(ctx, '附着极限', cx + 9, cy - LIMIT * k, { size: small ? 10 : 11, color: COL.faint, spacing: '1px' });

  // 坐标轴
  ctx.beginPath();
  ctx.moveTo(cx - R, cy);
  ctx.lineTo(cx + R, cy);
  ctx.moveTo(cx, cy - R);
  ctx.lineTo(cx, cy + R);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(233,242,255,0.22)';
  ctx.stroke();

  // 象限标签：贴在外圈内侧。纵向最多到 1g（约 0.83R），标签放在 0.94R 处不会被极限点压住
  const qy = cy - R * 0.94;
  label(ctx, '加速', cx, qy, { size: 14, weight: 600, color: COL.dim, align: 'center', spacing: '3px' });
  label(ctx, '制动', cx, cy + R * 0.94, { size: 14, weight: 600, color: COL.dim, align: 'center', spacing: '3px' });
  label(ctx, '左弯', cx - R * 0.94, cy, { size: 14, weight: 600, color: COL.dim, align: 'center', spacing: '3px' });
  label(ctx, '右弯', cx + R * 0.94, cy, { size: 14, weight: 600, color: COL.dim, align: 'center', spacing: '3px' });

  // 四个方向的峰值：轴上一枚圆点 + 旁边的数值
  const peaks = [
    { v: pen.pkAcc, at: (d) => [cx, cy - d], dx: 9, dy: 0, align: 'left', hex: COL.lime },
    { v: pen.pkBrk, at: (d) => [cx, cy + d], dx: 9, dy: 0, align: 'left', hex: COL.orange },
    { v: pen.pkL, at: (d) => [cx - d, cy], dx: 0, dy: -13, align: 'center', hex: COL.cyan },
    { v: pen.pkR, at: (d) => [cx + d, cy], dx: 0, dy: -13, align: 'center', hex: COL.violet },
  ];
  for (const p of peaks) {
    const v = num(p.v, 0);
    if (v < 0.05) continue;
    const d = Math.min(R, v * k);
    const [px, py] = p.at(d);
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = p.hex;
    ctx.fill();
    label(ctx, v.toFixed(2), px + p.dx, py + p.dy, { size: small ? 10 : 11, weight: 600, family: FONT_NUM, color: p.hex, align: p.align });
  }

  // 轨迹：越新的点越亮，颜色跟随受力方向
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < n; i++) {
    const a = i / n;
    const ax0 = num(trailY[i - 1], NaN);
    const ay0 = num(trailX[i - 1], NaN);
    const ax1 = num(trailY[i], NaN);
    const ay1 = num(trailX[i], NaN);
    if (!(Number.isFinite(ax0) && Number.isFinite(ay0) && Number.isFinite(ax1) && Number.isFinite(ay1))) continue;
    ctx.beginPath();
    ctx.moveTo(cx - ay0 * k, cy - ax0 * k);
    ctx.lineTo(cx - ay1 * k, cy - ax1 * k);
    ctx.lineWidth = 1 + a * 2.2;
    ctx.strokeStyle = dirColor((ax0 + ax1) / 2, (ay0 + ay1) / 2, a * a * 0.95);
    ctx.stroke();
  }
  // 当前点：中心引线 + 光晕 + 白点
  const px = cx - ay * k;
  const py = cy - ax * k;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(px, py);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.strokeStyle = 'rgba(233,242,255,0.35)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(px, py, 13, 0, Math.PI * 2);
  ctx.fillStyle = dirColor(ax, ay, 0.22);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, py, 6.5, 0, Math.PI * 2);
  glow(ctx, dirColor(ax, ay, 1), 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  noGlow(ctx);
  ctx.restore();

  // 外圈下方：合成加速度（数字 + 单位 + 名称）
  const mag = Math.hypot(ax, ay);
  const numText = mag.toFixed(2);
  const numW = measure(ctx, 30, 600, numText);
  const total = numW + 6 + 12;
  const tx = cx - total / 2;
  const ty = cy + R + 28;
  label(ctx, numText, tx, ty, { size: 30, weight: 600, family: FONT_NUM, align: 'left' });
  label(ctx, 'g', tx + numW + 6, ty + 4, { size: 14, color: COL.dim, align: 'left' });
  label(ctx, '合成加速度', cx, ty + 24, { size: 12, color: COL.dim, align: 'center', spacing: '1px' });

  ctx.restore();
}

function measure(ctx, size, weight, str) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_NUM}`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}
