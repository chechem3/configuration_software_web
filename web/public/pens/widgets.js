// 数值块 statTile 与横条 hBar：显示动态数字的图元都自己画文字（引擎的内置文字在数值为 0 时不显示）。
import { COL, FONT_NUM } from './theme.js';
import { num, clamp, rr, label, glow, noGlow, hexA } from './draw.js';

/**
 * 数值块。属性：title、value、unit、decimals、signed（正数带 + 号）、accent（可选，值不为 0 时数字的颜色）
 */
export function statTile(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const value = num(pen.value, NaN);
  const decimals = Math.max(0, Math.round(num(pen.decimals, 1)));
  const has = Number.isFinite(value);
  const signed = !!pen.signed;
  const text = !has
    ? '--'
    : signed
      ? (value >= 0 ? '+' : '−') + Math.abs(value).toFixed(decimals)
      : value.toFixed(decimals);
  const lit = has && Math.abs(value) > 1e-9;
  const color = lit && pen.accent ? pen.accent : COL.text;

  ctx.save();
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(20,34,64,0.55)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(120,190,255,0.18)';
  ctx.stroke();

  label(ctx, String(pen.title || ''), x + w / 2, y + 24, { size: 13, color: COL.dim, align: 'center' });
  const size = Math.min(h * 0.31, w * 0.26);
  ctx.save();
  if (lit) glow(ctx, hexA(color.startsWith('#') ? color : '#e9f2ff', 0.55), 14);
  label(ctx, text, x + w / 2, y + h * 0.5 + 4, { size, weight: 600, family: FONT_NUM, align: 'center', color });
  ctx.restore();
  label(ctx, String(pen.unit || ''), x + w / 2, y + h - 24, { size: 12, color: COL.faint, align: 'center', spacing: '0.5px' });
  ctx.restore();
}

/**
 * 横条：标签 + 轨道 + 填充 + 数值。属性：label、value、max、color、unit、decimals
 */
export function hBar(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 28));
  const value = num(pen.value, NaN);
  const max = Math.max(1e-6, num(pen.max, 100));
  const color = pen.color || COL.cyan;
  const decimals = Math.max(0, Math.round(num(pen.decimals, 1)));
  const labelW = num(pen.labelWidth, 72);
  const valueW = num(pen.valueWidth, 120);
  const trackX = x + labelW;
  const trackW = w - labelW - valueW;
  const ratio = Number.isFinite(value) ? clamp(value / max, 0, 1) : 0;

  ctx.save();
  label(ctx, String(pen.label || ''), x, y + h / 2, { size: h * 0.68, weight: 700, family: FONT_NUM, color });

  rr(ctx, trackX, y, trackW, h, h / 2);
  ctx.fillStyle = 'rgba(233,242,255,0.06)';
  ctx.fill();
  if (ratio > 0.002) {
    const fw = Math.max(h, trackW * ratio);
    rr(ctx, trackX, y, fw, h, h / 2);
    glow(ctx, color, 14);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
    noGlow(ctx);
  }

  const text = Number.isFinite(value) ? value.toFixed(decimals) : '--';
  const tx = x + w - num(pen.unitWidth, 52);
  label(ctx, text, tx, y + h / 2 + 1, { size: h * 0.82, weight: 600, family: FONT_NUM, align: 'right', color });
  label(ctx, String(pen.unit || ''), tx + 6, y + h / 2 + 2, { size: 11, color: COL.dim });
  ctx.restore();
}
