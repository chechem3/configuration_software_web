// 踏板图元：油门、刹车两根竖条。属性：thr、brk（0–100）。
import { COL, FONT_NUM } from './theme.js';
import { num, clamp, rr, label, glow, noGlow } from './draw.js';

export function pedalBars(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const bars = [
    { name: '油门', val: clamp(num(pen.thr), 0, 100), color: COL.green, color2: COL.lime },
    { name: '刹车', val: clamp(num(pen.brk), 0, 100), color: COL.red, color2: COL.orange },
  ];
  const pad = w * 0.075;
  const gap = w * 0.12;
  const colW = (w - pad * 2 - gap) / 2;
  const ty = y + h * 0.2;
  const th = h * 0.75;

  ctx.save();
  bars.forEach((b, i) => {
    const bx = x + pad + i * (colW + gap);
    const active = b.val > 1;
    label(ctx, b.name, bx, y + h * 0.065, { size: 18, weight: 600, spacing: '1px' });
    label(ctx, b.val.toFixed(0), bx + colW, y + h * 0.065, {
      size: 30,
      weight: 600,
      family: FONT_NUM,
      align: 'right',
      color: active ? b.color : COL.dim,
    });

    // 轨道
    rr(ctx, bx, ty, colW, th, 14);
    ctx.fillStyle = 'rgba(233,242,255,0.045)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(233,242,255,0.14)';
    ctx.stroke();

    // 每 20% 一道刻度
    for (let k = 1; k < 5; k++) {
      const yy = ty + (th * k) / 5;
      ctx.beginPath();
      ctx.moveTo(bx + colW, yy);
      ctx.lineTo(bx + colW - 12, yy);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(233,242,255,0.22)';
      ctx.stroke();
    }

    // 填充
    if (b.val > 0.2) {
      const fh = Math.max(14, (th * b.val) / 100);
      const g = ctx.createLinearGradient(0, ty + th, 0, ty + th - fh);
      g.addColorStop(0, b.color);
      g.addColorStop(1, b.color2);
      rr(ctx, bx, ty + th - fh, colW, fh, 14);
      glow(ctx, b.color, 22);
      ctx.fillStyle = g;
      ctx.fill();
      noGlow(ctx);
      // 顶端亮线
      ctx.beginPath();
      ctx.moveTo(bx + 14, ty + th - fh + 1);
      ctx.lineTo(bx + colW - 14, ty + th - fh + 1);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.stroke();
    }
  });
  ctx.restore();
}
