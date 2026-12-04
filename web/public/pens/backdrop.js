// 背景图元：整页的渐变底、两团柔光、网格和暗角。
import { num } from './draw.js';

function blob(ctx, cx, cy, r, color) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}

export function backdrop(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 1920));
  const h = Math.max(1, num(pen.height, 1080));

  ctx.save();

  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#0b1426');
  g.addColorStop(0.55, '#070c19');
  g.addColorStop(1, '#04070e');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  blob(ctx, x + w * 0.1, y, w * 0.55, 'rgba(56,225,255,0.13)');
  blob(ctx, x + w * 0.94, y + h * 1.02, w * 0.6, 'rgba(167,139,250,0.11)');

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(233,242,255,0.036)';
  ctx.beginPath();
  for (let gx = x + 48; gx < x + w; gx += 48) {
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
  }
  for (let gy = y + 48; gy < y + h; gy += 48) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
  }
  ctx.stroke();

  const v = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.38, x + w / 2, y + h / 2, h * 1.0);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = v;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}
