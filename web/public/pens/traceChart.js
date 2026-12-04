// 滚动曲线图：多序列时间曲线。历史数据由主线程维护，定期把整个窗口的采样点放进 pen.series。
//
// 属性：series（number[][]）、colors、names、yMin、yMax、autoRange、gridY、unit、windowSec、
//       fillFirst（第一条带面积填充）、boldFirst（第一条加粗）、refLines（[{ value, color, label }]）
import { COL, FONT_NUM } from './theme.js';
import { num, rr, label, glow, noGlow, hexA } from './draw.js';

export function traceChart(ctx, pen) {
  const x = num(pen.x);
  const y = num(pen.y);
  const w = Math.max(1, num(pen.width, 100));
  const h = Math.max(1, num(pen.height, 100));
  const series = (Array.isArray(pen.series) ? pen.series : []).map((s) => (Array.isArray(s) ? s : []));
  const colors = Array.isArray(pen.colors) && pen.colors.length ? pen.colors : [COL.cyan];
  const names = Array.isArray(pen.names) ? pen.names : [];
  const padTop = num(pen.padTop, 78);
  const left = x + 84;
  const right = x + w - 30;
  const top = y + padTop;
  const bottom = y + h - 44;
  const pw = Math.max(1, right - left);
  const ph = Math.max(1, bottom - top);

  let yMin = pen.yMin;
  let yMax = pen.yMax;
  if (typeof yMin !== 'number' || typeof yMax !== 'number') {
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of series) {
      for (const v of s) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
    }
    if (!Number.isFinite(lo)) {
      lo = 0;
      hi = 1;
    }
    if (hi - lo < 1e-6) hi = lo + 1;
    const pad = (hi - lo) * 0.18;
    yMin = lo - pad;
    yMax = hi + pad;
  }
  const span = Math.max(1e-9, yMax - yMin);
  const toY = (v) => bottom - ((v - yMin) / span) * ph;

  ctx.save();

  // 绘图区底色
  rr(ctx, left, top, pw, ph, 10);
  ctx.fillStyle = 'rgba(3,6,14,0.45)';
  ctx.fill();

  // 横向网格 + 纵轴刻度
  const gridY = Math.max(2, Math.round(num(pen.gridY, 5)));
  for (let i = 0; i <= gridY; i++) {
    const v = yMin + (span * i) / gridY;
    const yy = toY(v);
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(233,242,255,0.08)';
    ctx.stroke();
    label(ctx, fmtTick(v, span / gridY), left - 12, yy, {
      size: 12,
      family: FONT_NUM,
      color: COL.dim,
      align: 'right',
    });
  }

  // 时间刻度
  const win = num(pen.windowSec, 15);
  const stepSec = win > 20 ? 10 : 5;
  for (let s = 0; s <= win; s += stepSec) {
    const xx = right - (s / win) * pw;
    ctx.beginPath();
    ctx.moveTo(xx, top);
    ctx.lineTo(xx, bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(233,242,255,0.06)';
    ctx.stroke();
    label(ctx, s === 0 ? '现在' : `-${s}s`, xx, bottom + 20, { size: 12, color: COL.dim, align: s === 0 ? 'right' : 'center' });
  }

  // 参考线（零线、阈值线）
  if (Array.isArray(pen.refLines)) {
    for (const rl of pen.refLines) {
      const v = num(rl && rl.value, NaN);
      if (!(v > yMin && v < yMax)) continue;
      ctx.beginPath();
      ctx.moveTo(left, toY(v));
      ctx.lineTo(right, toY(v));
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = (rl && rl.color) || 'rgba(233,242,255,0.35)';
      ctx.stroke();
      ctx.setLineDash([]);
      if (rl && rl.label) {
        label(ctx, String(rl.label), right - 6, toY(v) - 10, { size: 11, color: (rl && rl.color) || COL.dim, align: 'right' });
      }
    }
  }

  // 曲线
  ctx.save();
  rr(ctx, left, top, pw, ph, 10);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  series.forEach((s, si) => {
    const c = colors[si % colors.length];
    const count = s.length;
    if (!count) return;
    const toX = (i) => left + (count <= 1 ? pw : (i / (count - 1)) * pw);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < count; i++) {
      const v = s[i];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        started = false;
        continue;
      }
      const px = toX(i);
      const py = toY(v);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    if (si === 0 && pen.fillFirst) {
      ctx.save();
      ctx.lineTo(left + pw, bottom);
      ctx.lineTo(left, bottom);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, hexA(c, 0.34));
      g.addColorStop(1, hexA(c, 0.02));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
      // 重新描一遍线（上面为了填充把路径闭合了）
      ctx.beginPath();
      started = false;
      for (let i = 0; i < count; i++) {
        const v = s[i];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(toX(i), toY(v));
          started = true;
        } else {
          ctx.lineTo(toX(i), toY(v));
        }
      }
    }
    const bold = si === 0 && pen.boldFirst;
    glow(ctx, hexA(c, 0.9), bold ? 16 : 9);
    ctx.lineWidth = bold ? 3.2 : 2;
    ctx.strokeStyle = c;
    ctx.stroke();
    noGlow(ctx);
  });
  ctx.restore();

  // 图例：色块 + 名称 + 当前值。legendRight 时整排靠右，给面板标题让出左边
  const ly = y + 46;
  const items = series.map((s, si) => {
    const c = colors[si % colors.length];
    const name = names[si] || `序列 ${si + 1}`;
    let last = null;
    for (let i = s.length - 1; i >= 0; i--) {
      if (typeof s[i] === 'number' && Number.isFinite(s[i])) {
        last = s[i];
        break;
      }
    }
    const valText = last === null ? '--' : fmtTick(last, 0.1);
    const nameW = measure(ctx, 14, 400, name);
    const valW = measure(ctx, 16, 600, valText, FONT_NUM);
    return { c, name, valText, nameW, valW, w: 20 + nameW + 10 + valW + 34 };
  });
  let lx = pen.legendRight ? right - items.reduce((sum, it) => sum + it.w, 0) : left;
  for (const it of items) {
    rr(ctx, lx, ly - 5, 12, 10, 3);
    ctx.fillStyle = it.c;
    ctx.fill();
    label(ctx, it.name, lx + 20, ly, { size: 14, color: COL.dim });
    label(ctx, it.valText, lx + 20 + it.nameW + 10, ly, { size: 16, weight: 600, family: FONT_NUM, color: it.c });
    lx += it.w;
  }

  ctx.restore();
}

/** 刻度数字：step 很小时保留一位小数，否则取整。 */
function fmtTick(v, step) {
  if (Math.abs(step) < 1 && Math.abs(step) > 0) return v.toFixed(1);
  return String(Math.round(v));
}

function measure(ctx, size, weight, str, family) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${family || '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif'}`;
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}
