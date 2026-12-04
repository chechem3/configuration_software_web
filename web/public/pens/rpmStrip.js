// 转速条：数字 + 分段 LED 条 + 换挡指示灯 + 档位徽标。属性：rpm、gear（0 = 空挡）、t（模拟器时间，用来做闪烁）。
import { COL, FONT_NUM } from './theme.js';
import { num, clamp, rr, label, glow, noGlow, hexA } from './draw.js';

const MAX_RPM = 8200;

export function rpmStrip(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const rpm = clamp(num(pen.rpm), 0, MAX_RPM);
  const gear = num(pen.gear);
  const t = num(pen.t);
  const ratio = rpm / MAX_RPM;

  ctx.save();

  // 左侧数字
  label(ctx, '转速', x, y + 8, { size: 15, weight: 600, color: COL.dim, spacing: '1px', baseline: 'top' });
  label(ctx, rpm.toLocaleString('en-US'), x, y + 28, { size: 50, weight: 600, family: FONT_NUM, baseline: 'top' });
  label(ctx, 'rpm', x + 150, y + 58, { size: 14, color: COL.dim, baseline: 'middle' });

  // 分段条
  const sx = x + 196;
  const sw = w - 196 - 128;
  const sy = y + h * 0.42;
  const sh = h * 0.3;
  const segs = 44;
  const gap = 4;
  const segW = (sw - gap * (segs - 1)) / segs;
  const lit = Math.round(ratio * segs);
  for (let i = 0; i < segs; i++) {
    const r = i / segs;
    const on = i < lit;
    const c = r >= 0.8 ? COL.red : r >= 0.64 ? COL.amber : COL.cyan;
    rr(ctx, sx + i * (segW + gap), sy, segW, sh, 3);
    if (on) {
      glow(ctx, c, 12);
      ctx.fillStyle = c;
      ctx.fill();
      noGlow(ctx);
    } else {
      ctx.fillStyle = hexA(c, 0.13);
      ctx.fill();
    }
  }
  label(ctx, '0', sx, sy + sh + 16, { size: 11, family: FONT_NUM, color: COL.faint });
  label(ctx, '4', sx + sw * 0.5, sy + sh + 16, { size: 11, family: FONT_NUM, color: COL.faint, align: 'center' });
  label(ctx, '8 ×1000', sx + sw, sy + sh + 16, { size: 11, family: FONT_NUM, color: COL.faint, align: 'right' });

  // 换挡指示灯：转速越高点亮越多，进入红区后整排闪烁
  const leds = 5;
  const ledOn = rpm < 1000 ? 0 : clamp(Math.ceil((ratio - 0.62) / 0.07), 0, leds);
  const blink = rpm > 7000 && Math.sin(t * Math.PI * 12) < 0;
  for (let i = 0; i < leds; i++) {
    const lx = sx + sw - (leds - i) * 22 + 8;
    const c = i < 3 ? COL.green : i === 3 ? COL.amber : COL.red;
    const on = i < ledOn && !(blink && i % 2 === 0);
    ctx.beginPath();
    ctx.arc(lx, sy - 18, 5, 0, Math.PI * 2);
    if (on) {
      glow(ctx, c, 12);
      ctx.fillStyle = c;
    } else {
      ctx.fillStyle = 'rgba(233,242,255,0.10)';
    }
    ctx.fill();
    noGlow(ctx);
  }

  // 档位徽标
  const gx = x + w - 64;
  const gy = y + h / 2;
  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 46);
  g.addColorStop(0, 'rgba(56,225,255,0.26)');
  g.addColorStop(1, 'rgba(56,225,255,0.03)');
  ctx.beginPath();
  ctx.arc(gx, gy, 46, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, gy, 46, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56,225,255,0.55)';
  ctx.stroke();
  label(ctx, gear === 0 ? 'N' : String(gear), gx, gy + 2, { size: 50, weight: 600, family: FONT_NUM, align: 'center' });
  label(ctx, '档位', gx, gy + 64, { size: 12, color: COL.dim, align: 'center', spacing: '2px' });

  ctx.restore();
}
