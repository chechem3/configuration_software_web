// 应用层（TypeScript）用的配色和字体。与 public/pens/theme.js 保持一致：
// 那份给 Worker 里的自定义图元用，这份给内置图元的 JSON 配置用。

export const C = {
  text: '#e9f2ff',
  dim: 'rgba(233,242,255,0.62)',
  faint: 'rgba(233,242,255,0.32)',
  hair: 'rgba(233,242,255,0.12)',
  cyan: '#38e1ff',
  lime: '#b6ff3c',
  amber: '#ffb020',
  rose: '#ff5d8f',
  red: '#ff4d4f',
  green: '#3dff9a',
  violet: '#a78bfa',
  orange: '#ff7a45',
  white: '#ffffff',
};

export const FONT_NUM =
  'Bahnschrift, "DIN Alternate", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
export const FONT_UI =
  '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif';

/** 四个轮子的固定配色：FL FR RL RR */
export const WHEELS = [
  { key: 'FL', name: '左前', color: C.cyan },
  { key: 'FR', name: '右前', color: C.lime },
  { key: 'RL', name: '左后', color: C.amber },
  { key: 'RR', name: '右后', color: C.rose },
];

/** 整张图纸的逻辑尺寸：窗口大小不一，引擎按比例缩放铺满 */
export const PAGE_W = 1920;
export const PAGE_H = 1080;

/** '#rrggbb' → 'rgba(r,g,b,a)' */
export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
