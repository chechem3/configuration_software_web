// 玻璃面板图元：一块带标题的卡片，其他图元摆在它上面。
import { num, glass, panelTitle } from './draw.js';

export function glassPanel(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  ctx.save();
  glass(ctx, x, y, w, h, { radius: num(pen.radius, 22), alpha: num(pen.alpha, 1) });
  if (pen.title) panelTitle(ctx, x, y, w, String(pen.title), pen.subtitle ? String(pen.subtitle) : '', pen.accent);
  ctx.restore();
}
