//
// 画布：创建 Meta2d 实例、注册自定义图元、打开图纸、切换运行/编辑模式、适配窗口、响应导航事件。
//
// meta2d 实例是这个模块导出的全局唯一对象，从页面加载到关闭不变。不要把它放进 Vue 的 reactive/ref：
// 引擎靠 postMessage 把图元数据发给工作线程，被 Vue 包装过的对象不能直接克隆。
//
import { createMeta2d, Mode, type Meta2d } from '@meta2d/core';
import { ui } from '../store';
import { DEFAULT_DRAWING, MOBILE_DRAWING, builtinEnvelope, builtinMeta, builtinView, drawingFromUrl, newId, toBuiltinId } from '../drawings/builtin';
import * as api from '../drawings/client';
import { loadDraft } from '../drawings/drafts';
import { isBuiltin, validateEnvelope, type DrawingEnvelope } from '../drawings/envelope';
import { startDevice } from './device';
import { startTelemetry, markAlive } from './telemetry';
import { startLink } from './link';
import { startTouch } from './touch';

// ---------------------------------------------------------------- 画布
// index.html 里的 <le5le-meta2d id="meta2d">。它排在模块脚本之前，这里一定取得到。
createMeta2d();
export const meta2d = document.querySelector<Meta2d>('#meta2d')!;

/** 当前打开的图纸 */
let current: DrawingEnvelope | null = null;
let openSeq = 0; // 异步取图纸期间可能又打开了别的图纸，以最后一次为准
let chosen = false; // 地址参数或使用者指定过要看的图纸：之后设备判定变了也不再自动换页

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

/** 屏幕坐标（浏览器客户区）换算成图纸坐标 */
export function toWorld(clientX: number, clientY: number) {
  const rect = meta2d.getBoundingClientRect();
  const { x, y } = meta2d.data;
  const scale = meta2d.data.scale ?? 1;
  return { x: (clientX - rect.left - (x ?? 0)) / scale, y: (clientY - rect.top - (y ?? 0)) / scale };
}

/** 让地址栏跟着当前图纸走：刷新页面、把地址发给别人，打开的都是这一张 */
function syncUrl() {
  const qs = new URLSearchParams(location.search);
  const value = builtinView(ui.drawingId) ?? ui.drawingId;
  if ((qs.get('view') ?? 'cockpit') === value) return;
  if (value === 'cockpit') qs.delete('view'); // 默认页不带参数
  else qs.set('view', value);
  history.replaceState(null, '', `${location.pathname}${qs.size ? `?${qs}` : ''}${location.hash}`);
}

/** 在画布上显示一张图纸（不动模式以外的状态） */
function show(envelope: DrawingEnvelope) {
  setEditing(false);
  current = envelope;
  ui.drawingId = envelope.id;
  ui.dirty = false;
  syncUrl();
  meta2d.open(envelope.data);
  fit();
  const version = meta2d.getVersion?.() ?? '';
  if (meta2d.penMap.has('ftr-info')) {
    meta2d.setValue({ id: 'ftr-info', text: `Meta2d.js ${version} · ${meta2d.penMap.size} 个图元 · 4 个渲染线程` } as any);
  }
}

/** 从工控机取一张用户图纸，并检查内容。取不到或内容不合法时抛错，画布保持原样 */
async function loadUserDrawing(id: string): Promise<DrawingEnvelope> {
  const check = validateEnvelope(await api.get(id));
  if (!check.envelope) throw new api.DrawingsError(`图纸「${id}」内容不合法：${check.error}`);
  if (check.envelope.id !== id) throw new api.DrawingsError(`图纸「${id}」内容不合法：信封里的 id 对不上`);
  return check.envelope;
}

/** 这种屏幕默认打开的图纸：手机版布局用手机版图纸，其余用电脑版驾驶舱 */
export function homeDrawing(): string {
  return ui.phoneLayout ? MOBILE_DRAWING : DEFAULT_DRAWING;
}

/**
 * 打开一张图纸并回到运行模式。内置页由代码生成；用户图纸从工控机取。
 * 取不到或内容不合法时抛错（Error，message 可以直接给使用者看），画布保持原样。
 */
export async function openDrawing(id: string): Promise<void> {
  chosen = true;
  const seq = ++openSeq;
  const envelope = isBuiltin(id) ? builtinEnvelope(id) : await loadUserDrawing(id);
  if (seq !== openSeq) return;
  if (!envelope) throw new Error(`没有这张内置页：${id}`);
  show(envelope);
}

/**
 * 用本机的草稿替换画布内容，图纸 id 不变，模式也不变。
 * 没有草稿或草稿坏了返回 false。
 */
export function restoreDraft(id: string): boolean {
  if (!current || ui.drawingId !== id) return false;
  const draft = loadDraft(id);
  if (!draft) return false;
  current = { ...current, ...draft, name: draft.name || current.name };
  meta2d.open(draft.data);
  fit();
  ui.dirty = true; // 草稿里的内容还没保存
  return true;
}

/**
 * 内置页不能覆盖：改过之后"保存"是另存成一张用户图纸。
 * 存好之后画布上的内容不动，只是把当前图纸换成这张新的（之后保存就写它）。
 */
export function adoptDrawing(envelope: DrawingEnvelope) {
  current = envelope;
  ui.drawingId = envelope.id;
  syncUrl();
}

/** 当前图纸的名称 */
export function currentName(): string {
  const open = current;
  if (!open) return '图纸';
  return ui.drawings.find((d) => d.id === open.id)?.name ?? builtinMeta(open.id)?.name ?? open.name;
}

/**
 * 画布上当前内容的信封：保存、写草稿、"复制当前页"都用它。
 * 去掉引擎的运行期字段（数据点绑定的缓存、选中标记），只留图纸本身。
 */
export function snapshot(): DrawingEnvelope | null {
  const open = current;
  if (!open) return null;
  const data = meta2d.getData();
  delete (data as Record<string, unknown>).boundDataPoints;
  for (const pen of data.pens ?? []) {
    delete (pen as Record<string, unknown>).active;
    delete (pen as Record<string, unknown>).patchFlag;
  }
  return { id: open.id, name: currentName(), kind: open.kind, ...(open.updatedAt ? { updatedAt: open.updatedAt } : {}), data };
}

/** 当前图纸的副本（新 id、名称加"副本"），用来"复制当前页"。内置页没改过时取干净的模板，否则取画布上现在的样子 */
export function copyOfCurrent(): DrawingEnvelope | null {
  if (!current) return null;
  const template = meta2d.actionIndex < 0 ? builtinEnvelope(current.id) : null;
  return { id: newId(), name: `${currentName()} 副本`, kind: current.kind, data: template ? template.data : snapshot()!.data };
}

let reconnectNeeded = false; // 编辑期间改过数据源：回到运行模式时按新的数据源重新连接

/** 编辑器改了图纸的数据源。连接在打开图纸时建立，改了要重新连一次才生效 */
export function datasourceChanged() {
  reconnectNeeded = true;
}

/** 进入（on=true）或退出编辑模式。电脑之外的设备不能编辑：进入的请求直接拒绝 */
export function setEditing(on: boolean) {
  if (on && !ui.canEdit) return;
  if ((ui.mode === 'edit') === on) return;
  ui.mode = on ? 'edit' : 'run';
  meta2d.setMode(on ? Mode.Edit : Mode.Run);
  if (!on) {
    // 编辑时新加的数据点绑定要告诉引擎的通信线程，回到运行模式后数据才会流到新绑定的图元上
    meta2d.calcBoundDataPoints();
    if (reconnectNeeded) {
      reconnectNeeded = false;
      // startConnections(true)：先断开现有连接，再按图纸里的数据源重新连接。
      // 刚连上要等一小会儿才有数据，断线判定从现在重新计时
      meta2d.startConnections(true);
      markAlive();
    }
    fit();
  }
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

// ---------------------------------------------------------------- 设备变化
/**
 * 设备判定变了（横竖屏切换、窗口大小跨过阈值、DevTools 切换设备模拟）。
 * 变得不能编辑了就退出编辑模式（没保存的修改编辑器已经写进草稿）。
 * 看的是自动打开的首页时，换成这种屏幕对应的首页；使用者自己选过图纸就不动。
 */
function onDevice() {
  if (!ui.canEdit && ui.mode === 'edit') setEditing(false);
  const home = homeDrawing();
  const onHome = ui.drawingId === DEFAULT_DRAWING || ui.drawingId === MOBILE_DRAWING;
  if (chosen || ui.mode !== 'run' || !onHome || ui.drawingId === home) return;
  void openDrawing(home)
    .then(() => (chosen = false))
    .catch((e: unknown) => console.warn(`[canvas] 打开首页 ${home} 失败：${api.reason(e)}`));
}

// ---------------------------------------------------------------- 启动
/**
 * 启动：注册图元库、接上数据链路、打开图纸。
 * 打开地址参数 ?view= 指定的图纸；没写就打开这种屏幕的首页（手机版布局是手机版图纸，其余是电脑版驾驶舱）。
 * 打不开（工控机不可达、图纸不存在或内容不合法）就回到首页，把原因作为返回值交给界面显示。
 */
export async function boot(): Promise<string | null> {
  await meta2d.ready;
  // 图元库要在编辑模式下注册一次，calc 线程才会加载它（否则编辑时拾取不到自定义图元）
  meta2d.setMode(Mode.Edit);
  await meta2d.register('/pens/index.js');
  meta2d.setMode(Mode.Run);
  // 数据一到就显示：批量发送的最小间隔 16ms（约 60Hz），上一批没画完则合并为最新值
  meta2d.setOptions({ patchQueueDelay: 16 });
  startDevice(onDevice);
  startTelemetry(meta2d);
  startLink(meta2d);
  startTouch(meta2d);
  const wanted = drawingFromUrl();
  try {
    await openDrawing(wanted ?? homeDrawing());
    chosen = wanted !== null; // 没指定图纸时打开的是首页：之后设备判定变了，首页跟着换
    return null;
  } catch (e) {
    await openDrawing(homeDrawing());
    return `${api.reason(e)}，已打开默认页`;
  }
}
