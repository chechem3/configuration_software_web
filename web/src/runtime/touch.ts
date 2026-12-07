//
// 触屏手势（运行模式）：单指点按 = 点击图元，双指 = 缩放 + 平移。
//
// 引擎自己的触屏处理只在编辑模式生效（handleTouchstart 开头就判断模式）。运行模式下它靠浏览器合成的鼠标事件
// 做点击，但点击处理只认"工作线程拾取回来的图元"——拾取是异步的，而合成出来的 mousedown → click 是连着派发的，
// 等不到回包。实测（手机模拟）：第一次点页签没反应，第二次点才触发上一次要切的那一页。
// 所以这里把点按接过来：手指按下时就让引擎拾取这个点，抬起后等拾取结果回来，再替引擎触发点击。
//
// 只在运行模式工作。编辑模式（只有能编辑的设备进得去）引擎自己处理触屏，这里不插手。
//
import { WorkerMessage, type Meta2d } from '@meta2d/core';
import { ui } from '../store';

const TAP_SLOP = 10; // 单指移动超过这么多像素，就不算点按
const PICK_TIMEOUT = 150; // 拾取结果迟迟不回，就按引擎此刻认的图元触发（毫秒）

/** 画布上的一点（相对画布左上角，CSS 像素） */
interface Point {
  x: number;
  y: number;
}

let canvas: Meta2d;
const rect = () => canvas.getBoundingClientRect();
const pointOf = (t: { clientX: number; clientY: number }): Point => {
  const r = rect();
  return { x: t.clientX - r.left, y: t.clientY - r.top };
};
const points = (list: TouchList): Point[] => Array.from(list, pointOf);

let tap: (Point & { moved: boolean }) | null = null; // 单指按下、还没抬起
let pinch: { dist: number; scale: number; anchor: Point } | null = null; // 进行中的双指手势
let fingers: Point[] = []; // 双指手势里两根手指此刻的位置
let frame = 0; // 双指手势按帧合并：一帧最多缩放一次
let ignored = false; // 双指手势之后剩下的那根手指，不再当作点按

let picking = false; // 已经让引擎拾取，结果还没回来
let waiting: (Point & { timer: ReturnType<typeof setTimeout> }) | null = null; // 等拾取结果的点按

/** 图纸上一个肯定没有图元的地方 */
const NOWHERE: Point = { x: -100000, y: -100000 };

/** 开始监听。canvas 是 index.html 里的 le5le-meta2d：画布在它的 shadow DOM 里，触摸事件从里面冒泡出来 */
export function startTouch(canvas_: Meta2d) {
  canvas = canvas_;
  // 触摸事件的命中点在引擎的 shadow DOM 里，默认手势（滚动、页面缩放）要在那一层到这一层之间禁掉
  canvas.topElement.style.touchAction = 'none';
  canvas.addEventListener('touchstart', onStart, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onEnd, { passive: false });
  canvas.addEventListener('touchcancel', onCancel, { passive: false });
  // 拾取结果回来时引擎自己的处理排在前面（它先注册），所以这里的 canvas.hover 已经是新的
  canvas.calcWorker.addEventListener('message', onPick);
}

// ---------------------------------------------------------------- 单指点按
/** 往引擎的顶层元素派发一次鼠标移动（引擎只在 mousemove 里拾取） */
function moveTo(x: number, y: number) {
  const r = rect();
  const ev = new MouseEvent('mousemove', { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y });
  // 引擎读的是 offsetX / offsetY：合成的事件里浏览器不一定会算这两个值，这里直接写进去
  Object.defineProperty(ev, 'offsetX', { value: x });
  Object.defineProperty(ev, 'offsetY', { value: y });
  canvas.topElement.dispatchEvent(ev);
}

/** 图纸坐标换算成画布上的位置（相对画布左上角，CSS 像素） */
function screenOf(world: Point): Point {
  const d = canvas.data;
  const scale = d.scale ?? 1;
  return { x: world.x * scale + (d.x ?? 0), y: world.y * scale + (d.y ?? 0) };
}

/**
 * 让引擎拾取画布上的一点。结果异步回来（onPick）。
 *
 * 拾取线程自己记着"上一次拾到的是哪个图元"，拾到同一个就不回话——哪怕主线程已经换了图纸、不认识它了
 * （换图纸后点回同一个位置，就永远等不到回包）。所以先拾取一个没有图元的地方把它记的清掉，再拾取手指按的地方。
 */
function pick(at: Point) {
  const far = screenOf(NOWHERE);
  moveTo(far.x, far.y);
  // 同一帧内的拾取请求只发最后一个：手指按的地方留到下一帧再拾取
  requestAnimationFrame(() => moveTo(at.x, at.y));
  picking = true;
}

/** 触发点击。引擎的点击处理只看拾取结果（hover），不读事件里的坐标 */
function fire(at: Point) {
  if (!canvas.hover?.id) return;
  const r = rect();
  canvas.topElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + at.x, clientY: r.top + at.y }));
}

function onPick(e: MessageEvent) {
  if (e.data?.action !== WorkerMessage.Pick) return;
  // 只认带着图元的回包：那是指尖下的位置。清记忆的那次拾取不会命中任何图元
  if (!e.data.hover) return;
  picking = false;
  flushTap();
}

/** 手指抬起：拾取结果已经到了就立即触发，否则等它回来 */
function queueTap(at: Point) {
  if (!picking) {
    fire(at);
    return;
  }
  waiting = { ...at, timer: setTimeout(flushTap, PICK_TIMEOUT) };
}

function flushTap() {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  const { x, y } = waiting;
  waiting = null;
  fire({ x, y });
}

// ---------------------------------------------------------------- 双指缩放 / 平移
/** 记下手势开始时的样子：两指间距、画布比例，以及两指中点对着图纸上的哪一点 */
function beginPinch(a: Point, b: Point) {
  const d = canvas.data;
  const scale = d.scale ?? 1;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  pinch = {
    dist: Math.hypot(a.x - b.x, a.y - b.y),
    scale,
    anchor: { x: (mid.x - (d.x ?? 0)) / scale, y: (mid.y - (d.y ?? 0)) / scale },
  };
  fingers = [a, b];
}

function applyPinch() {
  frame = 0;
  const g = pinch;
  if (!g) return;
  const [a, b] = fingers;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  // 先按原来的比例把中点对过去，再以中点为锚缩放：按下时中点对着的那一点，始终跟在两指中点下面。
  // 引擎会把比例限制在 minScale 与 maxScale 之间
  canvas.setViewPosition(mid.x - g.anchor.x * g.scale, mid.y - g.anchor.y * g.scale);
  canvas.scale((g.scale * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist, { x: rect().left + mid.x, y: rect().top + mid.y });
}

// ---------------------------------------------------------------- 事件
function onStart(e: TouchEvent) {
  if (ui.mode === 'edit') return;
  const pts = points(e.touches);
  if (pts.length >= 2) {
    // 两根手指是缩放/平移手势，不让浏览器拿它去缩放页面
    e.preventDefault();
    tap = null;
    if (!pinch) beginPinch(pts[0], pts[1]);
    return;
  }
  ignored = false;
  tap = { ...pts[0], moved: false };
  // 手指按住的那一会儿通常够引擎拾取完：抬起时结果多半已经到了
  pick(pts[0]);
}

function onMove(e: TouchEvent) {
  if (ui.mode === 'edit') return;
  const pts = points(e.touches);
  if (pts.length >= 2) {
    e.preventDefault();
    if (!pinch) beginPinch(pts[0], pts[1]);
    fingers = [pts[0], pts[1]];
    if (!frame) frame = requestAnimationFrame(applyPinch);
    return;
  }
  if (tap && Math.hypot(pts[0].x - tap.x, pts[0].y - tap.y) > TAP_SLOP) tap.moved = true;
}

function onEnd(e: TouchEvent) {
  if (ui.mode === 'edit') return;
  if (pinch) {
    // 有手指抬起来手势就结束，剩下的那根手指不再当作点按
    if (frame) {
      cancelAnimationFrame(frame);
      applyPinch();
    }
    pinch = null;
    ignored = true;
  }
  if (e.touches.length === 0) {
    if (tap && !tap.moved && !ignored) {
      // 浏览器合成的点击"慢一拍"（见文件头），不让它发，自己来
      e.preventDefault();
      queueTap(tap);
    }
    ignored = false;
  }
  tap = null;
}

function onCancel() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  tap = null;
  pinch = null;
  ignored = false;
  if (waiting) clearTimeout(waiting.timer);
  waiting = null;
}
