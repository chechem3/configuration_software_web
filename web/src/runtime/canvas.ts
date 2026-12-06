//
// 画布：创建 Meta2d 实例、注册自定义图元、打开图纸、切换运行/编辑模式、适配窗口、响应导航事件。
//
// meta2d 实例是这个模块导出的全局唯一对象，从页面加载到关闭不变。不要把它放进 Vue 的 reactive/ref：
// 引擎靠 postMessage 把图元数据发给工作线程，被 Vue 包装过的对象不能直接克隆。
//
import { createMeta2d, Mode, type Meta2d } from '@meta2d/core';
import { ui } from '../store';
import { DEFAULT_DRAWING, builtinEnvelope, builtinMeta, drawingFromUrl, newId, toBuiltinId } from '../drawings/builtin';
import * as api from '../drawings/client';
import { isBuiltin, validateEnvelope, type DrawingEnvelope } from '../drawings/envelope';
import { startTelemetry } from './telemetry';
import { startLink } from './link';

// ---------------------------------------------------------------- 画布
// index.html 里的 <le5le-meta2d id="meta2d">。它排在模块脚本之前，这里一定取得到。
createMeta2d();
export const meta2d = document.querySelector<Meta2d>('#meta2d')!;

/** 当前打开的图纸 */
let current: DrawingEnvelope | null = null;
let openSeq = 0; // 异步取图纸期间可能又打开了别的图纸，以最后一次为准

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

/** 从工控机取一张用户图纸，并检查内容。取不到或内容不合法时抛错，画布保持原样 */
async function loadUserDrawing(id: string): Promise<DrawingEnvelope> {
  const check = validateEnvelope(await api.get(id));
  if (!check.envelope) throw new api.DrawingsError(`图纸「${id}」内容不合法：${check.error}`);
  if (check.envelope.id !== id) throw new api.DrawingsError(`图纸「${id}」内容不合法：信封里的 id 对不上`);
  return check.envelope;
}

/**
 * 打开一张图纸并回到运行模式。内置页由代码生成；用户图纸从工控机取。
 * 取不到或内容不合法时抛错（Error，message 可以直接给使用者看），画布保持原样。
 */
export async function openDrawing(id: string): Promise<void> {
  const seq = ++openSeq;
  const envelope = isBuiltin(id) ? builtinEnvelope(id) : await loadUserDrawing(id);
  if (seq !== openSeq) return;
  if (!envelope) throw new Error(`没有这张内置页：${id}`);
  setEditing(false);
  current = envelope;
  ui.drawingId = id;
  meta2d.open(envelope.data);
  fit();
  const version = meta2d.getVersion?.() ?? '';
  if (meta2d.penMap.has('ftr-info')) {
    meta2d.setValue({ id: 'ftr-info', text: `Meta2d.js ${version} · ${meta2d.penMap.size} 个图元 · 4 个渲染线程` } as any);
  }
}

/** 当前图纸的名称 */
export function currentName(): string {
  const open = current;
  if (!open) return '图纸';
  return ui.drawings.find((d) => d.id === open.id)?.name ?? builtinMeta(open.id)?.name ?? open.name;
}

/** 当前图纸的副本（新 id、名称加"副本"），用来"复制当前页"：内置页取干净的模板，用户图纸取画布上现在的样子 */
export function copyOfCurrent(): DrawingEnvelope | null {
  if (!current) return null;
  const template = builtinEnvelope(current.id);
  return { id: newId(), name: `${currentName()} 副本`, kind: current.kind, data: template ? template.data : meta2d.getData() };
}

/** 进入（on=true）或退出编辑模式 */
export function setEditing(on: boolean) {
  if ((ui.mode === 'edit') === on) return;
  ui.mode = on ? 'edit' : 'run';
  meta2d.setMode(on ? Mode.Edit : Mode.Run);
  if (!on) fit();
}

// 导航：图纸里图元的 Emit 事件，值写成 nav:<图纸 id>（内置页可以只写短名，如 nav:cockpit）。
// 目标是用户图纸时可能已经被删了：打不开就当没点（一期只有内置页签，风险低）。
meta2d.on('*', (type: string) => {
  if (typeof type !== 'string' || !type.startsWith('nav:')) return;
  const target = type.slice('nav:'.length);
  const id = toBuiltinId(target) ?? target;
  if (ui.mode === 'edit' || id === ui.drawingId) return;
  openDrawing(id).catch((e: unknown) => console.warn(`[canvas] 导航到 ${id} 失败：${api.reason(e)}`));
});

meta2d.on('resizeView', () => fit());

// ---------------------------------------------------------------- 启动
/**
 * 启动：注册图元库、接上数据链路、打开图纸。
 * 打开地址参数 ?view= 指定的图纸；打不开（工控机不可达、图纸不存在或内容不合法）就回到默认页，
 * 把原因作为返回值交给界面显示。
 */
export async function boot(): Promise<string | null> {
  await meta2d.ready;
  // 图元库要在编辑模式下注册一次，calc 线程才会加载它（否则编辑时拾取不到自定义图元）
  meta2d.setMode(Mode.Edit);
  await meta2d.register('/pens/index.js');
  meta2d.setMode(Mode.Run);
  // 数据一到就显示：批量发送的最小间隔 16ms（约 60Hz），上一批没画完则合并为最新值
  meta2d.setOptions({ patchQueueDelay: 16 });
  startTelemetry(meta2d);
  startLink(meta2d);
  const wanted = drawingFromUrl() ?? DEFAULT_DRAWING;
  try {
    await openDrawing(wanted);
    return null;
  } catch (e) {
    await openDrawing(DEFAULT_DRAWING);
    return `${api.reason(e)}，已打开默认页`;
  }
}
