//
// 图纸接口的浏览器端：调用模拟器的 /drawings（接口定义见 simulator/drawings.mjs）。
// 页面（8080 端口）和接口（8765 端口）不同源，靠接口那边的 CORS 头放行。
//
import { WS_URL } from './builtin';
import type { DrawingEnvelope, DrawingMeta } from './envelope';

/** 图纸接口和 WebSocket 广播在同一个端口上：数据源地址把协议换成 http、去掉路径就是 */
export const API_BASE = WS_URL.replace(/^ws/, 'http').replace(/\/[^/]*$/, '');

/** 图纸接口报错。status 是 HTTP 状态码（连不上时为 0）；400 时 field 指出是哪个字段不合法 */
export class DrawingsError extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly field?: string,
  ) {
    super(message);
    this.name = 'DrawingsError';
  }
}

/** 把任意异常变成一句给人看的话 */
export function reason(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

async function call(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(API_BASE + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    // 连不上（模拟器没起、工控机不在了）：fetch 只抛一个 TypeError，不说原因
    throw new DrawingsError(`工控机不可达（${API_BASE.replace(/^https?:\/\//, '')}）`);
  }
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    /* 响应不是 JSON（比如走到了别的服务）：下面按状态码报错 */
  }
  if (!res.ok) {
    const err = isRecord(parsed) ? parsed : {};
    throw new DrawingsError(typeof err.error === 'string' ? err.error : `图纸接口出错（HTTP ${res.status}）`, res.status, typeof err.field === 'string' ? err.field : undefined);
  }
  return parsed;
}

/** 图纸列表（不含图纸内容）。工控机不可达时抛 DrawingsError */
export async function list(): Promise<DrawingMeta[]> {
  const data = await call('GET', '/drawings');
  return Array.isArray(data) ? data.filter((d): d is DrawingMeta => isRecord(d) && typeof d.id === 'string') : [];
}

/** 取一张图纸（完整信封）。只负责取回来，内容是否合法由调用方用 validateEnvelope 判断 */
export function get(id: string): Promise<unknown> {
  return call('GET', `/drawings/${encodeURIComponent(id)}`);
}

/** 保存一张图纸，返回工控机存下来的信封（带着 updatedAt） */
export async function put(envelope: DrawingEnvelope): Promise<DrawingEnvelope> {
  return (await call('PUT', `/drawings/${encodeURIComponent(envelope.id)}`, envelope)) as DrawingEnvelope;
}

/** 删除一张图纸 */
export async function remove(id: string): Promise<void> {
  await call('DELETE', `/drawings/${encodeURIComponent(id)}`);
}
