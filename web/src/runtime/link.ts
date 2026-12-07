//
// 链路巡检：每 250 ms 看一次数据有没有断（超过 1.2 s 没收到报文），断了几秒后就重新发起连接，
// 并把链路状态写进 store.link（界面上的断线横幅读它）。页头页脚的低频刷新也由这个巡检驱动。
//
// 重连节奏沿用原 main.ts：数据中断后按 3s → 6s → 10s 重新发起连接（封顶 10s），一连上就归零。
// 间隔要留够：连一个没人应答的局域网 IP 时，浏览器要等好几秒才会报告失败，间隔太短会把正在建立的连接打断。
//
import type { Meta2d } from '@meta2d/core';
import { link, ui } from '../store';
import { lastMessageAt, markAlive, tick } from './telemetry';

const STALE_MS = 1200; // 超过这么久没收到报文，算数据中断
const TICK_MS = 250;
const RETRY_STEPS = [3000, 6000, 10000];

export function startLink(m: Meta2d) {
  let retryCount = 0;
  let nextRetryAt = 0;
  let wasEditing = ui.mode === 'edit';

  const reconnectIfStale = (now: number, stale: boolean) => {
    if (!stale) {
      retryCount = 0;
      nextRetryAt = 0;
      return;
    }
    if (now < nextRetryAt) return;
    // startConnections(true)：先断开现有连接，再按图纸里的数据源重新连接
    m.startConnections(true);
    const wait = RETRY_STEPS[Math.min(retryCount, RETRY_STEPS.length - 1)];
    retryCount++;
    nextRetryAt = now + wait;
    link.retryText = retryCount > 1 ? `正在重连（已重试 ${retryCount - 1} 次）` : '正在连接…';
  };

  setInterval(() => {
    const now = performance.now();
    const editing = ui.mode === 'edit';
    // 刚从编辑模式回到运行模式：断线判定从现在重新计时，避免因为编辑期间的"沉默"闪一下断线提示
    if (wasEditing && !editing) markAlive();
    wasEditing = editing;

    // 编辑模式下引擎不往图元写数据，这不是断线，不做判定；
    // 图纸上一个信号都没绑（纯静态页）时也没有报文可等，同样不判定
    const bound = Object.keys(m.data.boundDataPoints ?? {}).length > 0;
    const lastMsgAt = lastMessageAt();
    const stale = bound && !editing && (lastMsgAt === 0 || now - lastMsgAt > STALE_MS);
    // 没绑信号的图纸按 online 记：界面只拿它决定要不要挂断线横幅
    link.status = !bound ? 'online' : lastMsgAt === 0 ? 'waiting' : stale ? 'offline' : 'online';

    tick(stale);
    reconnectIfStale(now, stale);
  }, TICK_MS);
}
