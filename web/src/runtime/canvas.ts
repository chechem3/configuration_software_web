//
// 画布：创建 Meta2d 实例、注册自定义图元、打开图纸、切换运行/编辑模式、适配窗口、响应导航事件。
//
// meta2d 实例是这个模块导出的全局唯一对象，从页面加载到关闭不变。不要把它放进 Vue 的 reactive/ref：
// 引擎靠 postMessage 把图元数据发给工作线程，被 Vue 包装过的对象不能直接克隆。
//
import { createMeta2d, Mode, type Meta2d } from '@meta2d/core';
import { PAGE_H, PAGE_W } from '../theme';
import { DATA_POINTS } from '../signals';
import { TABS, footer, header, sensors, type ViewName } from '../views/chrome';
import { datasource, type AnyPen } from '../pens';
import { cockpit } from '../views/cockpit';
import { wheels } from '../views/wheels';
import { trends } from '../views/trends';
import { gg } from '../views/gg';
import { ui } from '../store';
import { startTelemetry } from './telemetry';
import { startLink } from './link';

// ---------------------------------------------------------------- 配置
const qs = new URLSearchParams(location.search);
// 默认连"页面所在主机"的 8765 端口：模拟器和 Web 服务跑在同一台机器上时，局域网里的任何设备都能直接打开页面。
// 也可以用 ?ws=ws://192.168.1.10:8765/can 指定别的地址。
export const WS_URL = qs.get('ws') ?? `ws://${location.hostname || 'localhost'}:8765/can`;

const BUILDERS: Record<ViewName, { label: string; pens: () => AnyPen[] }> = {
  cockpit: { label: '驾驶舱', pens: cockpit },
  wheels: { label: '轮速', pens: wheels },
  trends: { label: '趋势曲线', pens: trends },
  gg: { label: 'G-G 图', pens: gg },
};

// ---------------------------------------------------------------- 画布
// index.html 里的 <le5le-meta2d id="meta2d">。它排在模块脚本之前，这里一定取得到。
createMeta2d();
export const meta2d = document.querySelector<Meta2d>('#meta2d')!;

const viewParam = qs.get('view');
let current: ViewName = viewParam && viewParam in BUILDERS ? (viewParam as ViewName) : 'cockpit';

/** 拼出一张完整的图纸（Meta2dData）：背景 + 页头页脚 + 传感器 + 页面内容 + 数据源 */
function buildPage(view: ViewName) {
  return {
    name: `车辆状态实时监测 · ${BUILDERS[view].label}`,
    width: PAGE_W,
    height: PAGE_H,
    x: 0,
    y: 0,
    scale: 1,
    pens: [
      { id: 'backdrop', type: 'backdrop', x: 0, y: 0, width: PAGE_W, height: PAGE_H },
      ...header(view),
      ...footer(),
      ...sensors(),
      ...BUILDERS[view].pens(),
    ],
    datasources: [datasource(WS_URL, DATA_POINTS)],
  };
}

export function fit() {
  // 编辑模式下让用户自由缩放、平移，不强拉回"适配窗口"
  if (ui.mode !== 'edit') meta2d.fitView();
}

/**
 * 界面布局变了（断线横幅出现/消失、编辑面板开合）之后调用。
 * 引擎只监听 window.resize、不观察自身尺寸，要让画布重新量尺寸；量完再适配一次窗口。
 */
export function relayout() {
  meta2d.resize();
  fit();
}

export function openView(view: ViewName) {
  current = view;
  meta2d.open(buildPage(view));
  fit();
  const version = meta2d.getVersion?.() ?? '';
  meta2d.setValue({ id: 'ftr-info', text: `Meta2d.js ${version} · ${meta2d.penMap.size} 个图元 · 4 个渲染线程` } as any);
}

/** 进入（on=true）或退出编辑模式 */
export function setEditing(on: boolean) {
  if ((ui.mode === 'edit') === on) return;
  ui.mode = on ? 'edit' : 'run';
  meta2d.setMode(on ? Mode.Edit : Mode.Run);
  if (!on) fit();
}

/** 当前图纸的名字（导出文件名用） */
export const currentName = () => BUILDERS[current].label;

// 导航页签：图纸里的 Emit 事件
for (const tab of TABS) {
  meta2d.on(`nav:${tab.key}`, () => {
    if (ui.mode !== 'edit' && current !== tab.key) openView(tab.key);
  });
}

meta2d.on('resizeView', () => fit());

// ---------------------------------------------------------------- 启动
export async function boot() {
  await meta2d.ready;
  // 图元库要在编辑模式下注册一次，calc 线程才会加载它（否则编辑时拾取不到自定义图元）
  meta2d.setMode(Mode.Edit);
  await meta2d.register('/pens/index.js');
  meta2d.setMode(Mode.Run);
  // 数据一到就显示：批量发送的最小间隔 16ms（约 60Hz），上一批没画完则合并为最新值
  meta2d.setOptions({ patchQueueDelay: 16 });
  startTelemetry(meta2d);
  startLink(meta2d);
  openView(current);
}
