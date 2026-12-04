// 弧形仪表：车速、转速、方向盘转角、四轮轮速共用。
//
// 用到的图元属性：
//   value min max           量程
//   major minor             主刻度间隔、每个主刻度里的小刻度数
//   decimals                数值保留几位小数
//   unit title              单位、标题
//   startAngle endAngle     起止角（度，canvas 坐标：0° 指向右，顺时针）。默认 135°→405°，即 270° 的表盘
//   accent accent2          进度弧的起止颜色（不带 accent2 就是单色）
//   redFrom                 从量程的几分之几开始画红区（可选）
//   peak                    峰值指针位置（量程内的值，可选）
import { COL, FONT_NUM } from './theme.js';
import { num, clamp, label, glow, noGlow, lerpColor } from './draw.js';

const DEG = Math.PI / 180;

export function arcGauge(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const cx = x + w / 2;
  const cy = y + h / 2;
  const R = Math.min(w, h) * 0.46;
  const a0 = num(pen.startAngle, 135);
  const a1 = num(pen.endAngle, 405);
  const sweep = a1 - a0; // 度
  const min = num(pen.min, 0);
  const max = Math.max(min + 1e-6, num(pen.max, 100));
  const value = clamp(num(pen.value, min), min, max);
  const ratio = (value - min) / (max - min);
  const major = Math.max(1e-6, num(pen.major, (max - min) / 10));
  const minor = Math.max(1, Math.round(num(pen.minor, 4)));
  const decimals = Math.max(0, Math.round(num(pen.decimals, 0)));
  const accent = pen.accent || COL.cyan;
  const accent2 = pen.accent2 || null;
  const redFrom = typeof pen.redFrom === 'number' ? clamp(pen.redFrom, 0, 1) : null;
  const half = sweep <= 200; // 半圆表：文字挪到弧线下方

  const tickR = R * 0.94; // 刻度外沿
  const barR = R * 0.815; // 进度弧半径
  const labelR = R * 0.645; // 刻度数字
  const barW = R * 0.062;
  const at = (ang, r) => [cx + Math.cos(ang * DEG) * r, cy + Math.sin(ang * DEG) * r];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 轨道
  ctx.beginPath();
  ctx.arc(cx, cy, barR, a0 * DEG, a1 * DEG);
  ctx.lineWidth = barW;
  ctx.strokeStyle = 'rgba(233,242,255,0.075)';
  ctx.stroke();

  // 红区
  if (redFrom !== null) {
    ctx.beginPath();
    ctx.arc(cx, cy, barR, (a0 + sweep * redFrom) * DEG, a1 * DEG);
    ctx.strokeStyle = 'rgba(255,77,79,0.34)';
    ctx.stroke();
  }

  // 进度弧：先用一层发光铺底，再分段画渐变
  if (ratio > 0.0005) {
    const end = a0 + sweep * ratio;
    ctx.beginPath();
    ctx.arc(cx, cy, barR, a0 * DEG, end * DEG);
    glow(ctx, accent, R * 0.26);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.stroke();
    ctx.globalAlpha = 1;
    noGlow(ctx);

    ctx.lineCap = 'butt';
    const segs = 56;
    for (let i = 0; i < segs; i++) {
      const ra = i / segs;
      const rb = (i + 1) / segs;
      if (ra >= ratio) break;
      const mid = Math.min(ratio, (ra + rb) / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, barR, (a0 + sweep * Math.min(ratio, ra)) * DEG, (a0 + sweep * Math.min(ratio, rb + 0.004)) * DEG);
      ctx.strokeStyle = accent2 ? lerpColor(accent, accent2, mid) : accent;
      ctx.stroke();
    }
    // 两端的圆头
    ctx.fillStyle = accent2 ? lerpColor(accent, accent2, ratio) : accent;
    ctx.beginPath();
    ctx.arc(...at(end, barR), barW / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = 'round';
  }

  // 刻度与数字
  const majorCount = Math.max(1, Math.round((max - min) / major));
  for (let i = 0; i <= majorCount; i++) {
    const r = i / majorCount;
    const ang = a0 + sweep * r;
    const inRed = redFrom !== null && r >= redFrom - 1e-6;
    const p1 = at(ang, tickR);
    const p2 = at(ang, tickR - R * 0.082);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineWidth = R * 0.0115;
    ctx.strokeStyle = inRed ? COL.red : i % 2 === 0 ? 'rgba(233,242,255,0.88)' : 'rgba(233,242,255,0.52)';
    ctx.stroke();

    if (i < majorCount) {
      for (let j = 1; j < minor; j++) {
        const a2 = a0 + sweep * (r + (j / minor) / majorCount);
        const q1 = at(a2, tickR);
        const q2 = at(a2, tickR - R * 0.042);
        ctx.beginPath();
        ctx.moveTo(q1[0], q1[1]);
        ctx.lineTo(q2[0], q2[1]);
        ctx.lineWidth = R * 0.006;
        ctx.strokeStyle = 'rgba(233,242,255,0.26)';
        ctx.stroke();
      }
    }

    const lp = at(ang, labelR);
    label(ctx, String(Math.round(min + (max - min) * r)), lp[0], lp[1], {
      size: R * 0.098,
      weight: 500,
      family: FONT_NUM,
      color: inRed ? COL.red : COL.dim,
      align: 'center',
      baseline: 'middle',
    });
  }

  // 峰值标记
  if (typeof pen.peak === 'number') {
    const pk = clamp((pen.peak - min) / (max - min), 0, 1);
    const q = at(a0 + sweep * pk, barR);
    ctx.beginPath();
    ctx.arc(q[0], q[1], barW * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  // 指针
  const ang = (a0 + sweep * ratio) * DEG;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy;
  const py = ux;
  const len = R * 0.69;
  const back = R * 0.1;
  const halfW = R * 0.024;
  ctx.beginPath();
  ctx.moveTo(cx + ux * len, cy + uy * len);
  ctx.lineTo(cx + px * halfW * 0.35 - ux * back * 0.25, cy + py * halfW * 0.35 - uy * back * 0.25);
  ctx.lineTo(cx + px * halfW * 1.7 - ux * back, cy + py * halfW * 1.7 - uy * back);
  ctx.lineTo(cx - px * halfW * 1.7 - ux * back, cy - py * halfW * 1.7 - uy * back);
  ctx.lineTo(cx - px * halfW * 0.35 - ux * back * 0.25, cy - py * halfW * 0.35 - uy * back * 0.25);
  ctx.closePath();
  ctx.fillStyle = '#f6faff';
  glow(ctx, accent, R * 0.2);
  ctx.fill();
  noGlow(ctx);

  // 轴心
  const hub = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.082);
  hub.addColorStop(0, '#0a1120');
  hub.addColorStop(0.72, '#111c31');
  hub.addColorStop(1, accent);
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.082, 0, Math.PI * 2);
  ctx.fillStyle = hub;
  ctx.fill();

  // 数值、单位、标题（半圆表把文字排在弧线下方，270° 表盘把数值放在表盘中央）
  if (pen.title && !half) {
    label(ctx, String(pen.title), cx, cy - R * 0.215, {
      size: R * 0.105,
      weight: 600,
      color: COL.dim,
      align: 'center',
      baseline: 'middle',
      spacing: `${Math.round(R * 0.02)}px`,
    });
  }
  label(ctx, value.toFixed(decimals), cx, cy + R * (half ? 0.4 : 0.395), {
    size: R * (half ? 0.36 : 0.4),
    weight: 600,
    family: FONT_NUM,
    align: 'center',
    baseline: 'middle',
  });
  if (pen.unit) {
    label(ctx, String(pen.unit), cx, cy + R * (half ? 0.72 : 0.635), {
      size: R * 0.1,
      weight: 500,
      color: COL.dim,
      align: 'center',
      baseline: 'middle',
      spacing: `${Math.round(R * 0.012)}px`,
    });
  }
  if (pen.title && half) {
    label(ctx, String(pen.title), cx, cy + R * 0.94, {
      size: R * 0.095,
      weight: 600,
      color: COL.dim,
      align: 'center',
      baseline: 'middle',
      spacing: `${Math.round(R * 0.02)}px`,
    });
  }

  ctx.restore();
}
