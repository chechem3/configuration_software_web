// 车辆状态实时监测 demo 的自定义图元库。
//
// 这些文件被 Meta2d 引擎的 4 个 Worker（render / calc / hover / utility）各自 import 一次，
// 所以：不能有模块级的可变状态（每个线程各有一份），也不能 import 任何 npm 包（浏览器直接按 URL 加载）。
// 图元需要的数据都放在 pen 对象上。

export const FONT_NUM =
  'Bahnschrift, "DIN Alternate", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
export const FONT_UI = '"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif';

export const COL = {
  text: '#e9f2ff',
  dim: 'rgba(233,242,255,0.62)',
  faint: 'rgba(233,242,255,0.30)',
  hair: 'rgba(233,242,255,0.10)',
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

// 四个轮子的固定配色：FL FR RL RR
export const WHEELS = [
  { key: 'FL', name: '左前轮', color: COL.cyan },
  { key: 'FR', name: '右前轮', color: COL.lime },
  { key: 'RL', name: '左后轮', color: COL.amber },
  { key: 'RR', name: '右后轮', color: COL.rose },
];
