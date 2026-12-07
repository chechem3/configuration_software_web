//
// 设备判定：这块屏幕按"手机版"排吗？能不能编辑？
//
// 两个判定互相独立，刷新页面就重算，不保存：
//   phoneLayout —— 触屏设备（主指针是触摸），且视口最短边 < 720 CSS px：打开手机版图纸（竖屏可读的驾驶舱精简版）；
//   canEdit     —— 鼠标类指针（pointer: fine 且 hover: hover），且视口宽 ≥ 900 CSS px。
// 所以窄窗口的电脑仍然可编辑（只是要放得下编辑模式的两块面板）；大屏平板虽然能触屏，也只查看。
// 结果写进 store.ui，界面只读。监听 matchMedia 的变化事件：横竖屏切换、拖动窗口、DevTools 切换设备模拟时都会重算。
//
import { ui } from '../store';

const SHORT_SIDE = 720; // 视口最短边小于它，算手机版
const EDIT_WIDTH = 900; // 视口宽不小于它才能编辑

// "最短边 ≥ 720" 没有直接的媒体特征：宽、高同时不小于 720 就是
const coarse = matchMedia('(pointer: coarse)');
const mouse = matchMedia('(pointer: fine) and (hover: hover)');
const roomy = matchMedia(`(min-width: ${SHORT_SIDE}px) and (min-height: ${SHORT_SIDE}px)`);
const wide = matchMedia(`(min-width: ${EDIT_WIDTH}px)`);

function judge() {
  return {
    phoneLayout: coarse.matches && !roomy.matches,
    canEdit: mouse.matches && wide.matches,
  };
}

/**
 * 开始判定，结果写进 store.ui。判定结果变了（初次判定也算）就调用 react。
 * react 里不要再调用 startDevice。
 */
export function startDevice(react: () => void): void {
  const update = () => {
    const next = judge();
    if (next.phoneLayout === ui.phoneLayout && next.canEdit === ui.canEdit) return;
    ui.phoneLayout = next.phoneLayout;
    ui.canEdit = next.canEdit;
    react();
  };
  for (const q of [coarse, mouse, roomy, wide]) q.addEventListener('change', update);
  update();
}
