// 刹车盘温度条：彩色轨道 + 指针。属性：title、value（°C）、accent。
import { COL, FONT_NUM } from './theme.js';
import { num, clamp, rr, label, glow, noGlow, heatColor } from './draw.js';

const T_MIN = 32;
const T_MAX = 800;

export function heatBar(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const t = clamp(num(pen.value, T_MIN), T_MIN, T_MAX);
  const ratio = (t - T_MIN) / (T_MAX - T_MIN);
  const hot = t >= 100;

  ctx.save();
  label(ctx, String(pen.title || '刹车盘温度'), x, y + 2, { size: 14, weight: 600, color: COL.dim, baseline: 'top', spacing: '1px' });
  // 数值右对齐，单位跟在数字后面
  const text = String(Math.round(t));
  const vw = measure(ctx, 30, 600, text);
  const right = x + w - 44; // 数字的右边缘；右边留出放单位的位置
  label(ctx, text, right, y - 2, {
    size: 30,
    weight: 600,
    family: FONT_NUM,
    align: 'right',
    baseline: 'top',
    color: hot ? heatColor(t) : COL.text,
  });
  label(ctx, '°C', right + 7, y + 12, { size: 14, color: COL.dim, align: 'left' });

  const ty = y + 46;
  const th = 10;
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#3a465e');
  g.addColorStop(0.2, '#8a5a1c');
  g.addColorStop(0.42, '#ff7a1a');
  g.addColorStop(0.6, '#ff3b3b');
  g.addColorStop(0.82, '#ffd0b8');
  g.addColorStop(1, '#fff4ec');
  rr(ctx, x, ty, w, th, 5);
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 指针
  const px = x + ratio * w;
  ctx.beginPath();
  ctx.moveTo(px, ty - 2);
  ctx.lineTo(px - 7, ty - 12);
  ctx.lineTo(px + 7, ty - 12);
  ctx.closePath();
  glow(ctx, 'rgba(255,255,255,0.8)', 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  noGlow(ctx);

  for (const v of [32, 200, 400, 600, 800]) {
    const r = (v - T_MIN) / (T_MAX - T_MIN);
    label(ctx, String(v), x + r * w, ty + th + 12, { size: 11, family: FONT_NUM, color: COL.faint, align: v === 32 ? 'left' : 'center' });
  }
  ctx.restore();
}

function measure(ctx, size, weight, str) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_NUM}`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}
