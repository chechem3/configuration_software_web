// Meta2d 引擎加载的入口：导出本图元库的全部自定义图元。
// 用法：await meta2d.register('/pens/index.js')
import { backdrop } from './backdrop.js';
import { glassPanel } from './panel.js';
import { arcGauge } from './arcGauge.js';
import { pedalBars } from './pedalBars.js';
import { carTop } from './carTop.js';
import { ggDiagram } from './ggDiagram.js';
import { traceChart } from './traceChart.js';
import { rpmStrip } from './rpmStrip.js';
import { heatBar } from './heatBar.js';
import { statTile, hBar } from './widgets.js';

export const penDefines = [
  { type: 'backdrop', draw: backdrop },
  { type: 'glassPanel', draw: glassPanel },
  { type: 'arcGauge', draw: arcGauge },
  { type: 'pedalBars', draw: pedalBars },
  { type: 'carTop', draw: carTop },
  { type: 'ggDiagram', draw: ggDiagram },
  { type: 'traceChart', draw: traceChart },
  { type: 'rpmStrip', draw: rpmStrip },
  { type: 'heatBar', draw: heatBar },
  { type: 'statTile', draw: statTile },
  { type: 'hBar', draw: hBar },
];
