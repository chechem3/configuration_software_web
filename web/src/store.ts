//
// 界面与运行时共用的状态：两个响应式对象，只在内存里。
//
// 约定：
//   - 运行时负责的字段（编辑模式、链路状态）只有 runtime/ 里的函数能改，界面只读；
//   - 界面自己的状态（面板开合、选中的图元）放在组件里，不进这里；
//   - 画布实例（meta2d）和图元对象不能放进来：引擎靠 postMessage 把图元数据发给工作线程，
//     被 Vue 包装过的对象不能直接克隆。
//
import { reactive } from 'vue';
import type { DrawingMeta } from './drawings/envelope';

/** run：运行，看实时数据；edit：编辑图纸 */
export type RunMode = 'run' | 'edit';
/** waiting：还没收到过报文；online：在收数据；offline：收过数据，现在断了 */
export type LinkStatus = 'waiting' | 'online' | 'offline';

export const ui = reactive({
  mode: 'run' as RunMode,
  /** 当前打开的图纸 id；启动完成前是空串 */
  drawingId: '',
  /** 存在工控机上的图纸列表（内置页不在里面，它们由代码生成） */
  drawings: [] as DrawingMeta[],
  /** 当前图纸有没保存的修改 */
  dirty: false,
  /** 手机版布局（触屏且屏幕小）：打开手机版图纸。判定在 runtime/device.ts，刷新即重算 */
  phoneLayout: false,
  /** 这台设备能不能编辑图纸（鼠标类指针，且窗口够宽）。不能编辑的设备不显示任何编辑入口 */
  canEdit: false,
});

export const link = reactive({
  status: 'waiting' as LinkStatus,
  /** 报文频率（Hz），按 2 秒窗口统计 */
  hz: 0,
  /** 断线横幅里的连接进度文字 */
  retryText: '正在连接…',
});
