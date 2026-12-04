// 绘图小工具：所有自定义图元共用。
import { COL, FONT_UI } from './theme.js';

export const num = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** 圆角矩形路径（不依赖 ctx.roundRect）。 */
export function rr(ctx, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.arcTo(x + w, y, x + w, y + k, k);
  ctx.lineTo(x + w, y + h - k);
  ctx.arcTo(x + w, y + h, x + w - k, y + h, k);
  ctx.lineTo(x + k, y + h);
  ctx.arcTo(x, y + h, x, y + h - k, k);
  ctx.lineTo(x, y + k);
  ctx.arcTo(x, y, x + k, y, k);
  ctx.closePath();
}

/** '#rrggbb' → 'rgba(r,g,b,a)' */
export function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** 两个 '#rrggbb' 之间按 t∈[0,1] 插值。 */
export function lerpColor(a, b, t) {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const k = clamp(t, 0, 1);
  const mix = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `rgb(${mix(16)},${mix(8)},${mix(0)})`;
}

export function setFont(ctx, size, weight, family, spacing) {
  ctx.font = `${weight || 400} ${size}px ${family || FONT_UI}`;
  ctx.letterSpacing = spacing || '0px';
}

/** 写一行字。align: 'left'|'center'|'right'，baseline: 'middle'|'top'|'bottom' */
export function label(ctx, str, x, y, { size, weight, family, color, align, baseline, spacing }) {
  ctx.fillStyle = color || COL.text;
  setFont(ctx, size, weight, family, spacing);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = baseline || 'middle';
  ctx.fillText(str, x, y);
}

/** 刹车盘温度（°C）→ 颜色：冷灰 → 琥珀 → 红 → 亮白 */
export function heatColor(t) {
  if (t < 120) return `rgba(150,170,200,${(0.3 + t / 400).toFixed(2)})`;
  if (t < 420) return `rgb(255,${Math.round(200 - (t - 120) * 0.6)},${Math.round(60 - (t - 120) * 0.1)})`;
  if (t < 700) return `rgb(255,${Math.round(20 + (t - 420) * 0.2)},${Math.round(30 + (t - 420) * 0.35)})`;
  return 'rgb(255,235,225)';
}

export function glow(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}
export function noGlow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
}

/** 玻璃质感面板：渐变底、细描边、顶部高光、两个角上的亮角标。 */
export function glass(ctx, x, y, w, h, { radius = 22, alpha = 1 } = {}) {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `rgba(20,34,64,${0.74 * alpha})`);
  g.addColorStop(1, `rgba(8,14,29,${0.80 * alpha})`);
  rr(ctx, x, y, w, h, radius);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `rgba(120,190,255,${0.22 * alpha})`;
  ctx.stroke();

  // 顶部一道高光
  const hl = ctx.createLinearGradient(x, 0, x + w, 0);
  hl.addColorStop(0, 'rgba(160,220,255,0)');
  hl.addColorStop(0.5, `rgba(160,220,255,${0.55 * alpha})`);
  hl.addColorStop(1, 'rgba(160,220,255,0)');
  ctx.beginPath();
  ctx.moveTo(x + radius, y + 1.2);
  ctx.lineTo(x + w - radius, y + 1.2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = hl;
  ctx.stroke();
  ctx.restore();
}

/** 面板标题：左侧色条 + 标题 + 右侧灰字说明。 */
export function panelTitle(ctx, x, y, w, title, subtitle, accent) {
  const c = accent || COL.cyan;
  ctx.save();
  rr(ctx, x + 22, y + 20, 4, 18, 2);
  ctx.fillStyle = c;
  ctx.fill();
  label(ctx, title, x + 36, y + 29.5, { size: 18, weight: 600, spacing: '1px' });
  if (subtitle) {
    label(ctx, subtitle, x + w - 22, y + 30, { size: 13, color: COL.dim, align: 'right', spacing: '0.5px' });
  }
  ctx.restore();
}
