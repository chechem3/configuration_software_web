//
// 图纸信封：图纸存到工控机、存成草稿时的单位。
// 引擎的图纸格式 Meta2dData 原样放在 data 里，外面包一层 id、名称、种类和更新时间。
//
import type { Meta2dData } from '@meta2d/core';

/** desktop：电脑横屏；mobile：手机竖屏 */
export type DrawingKind = 'desktop' | 'mobile';

export interface DrawingEnvelope {
  /** 内置页 builtin:<视图名>；用户图纸 u_<6位随机>_<base36时间戳>。创建后不变，改名不改 id */
  id: string;
  name: string;
  kind: DrawingKind;
  data: Meta2dData;
  /** 最近一次保存到工控机的时间（ISO 格式），由工控机写入；还没保存过的图纸没有这一项 */
  updatedAt?: string;
}

/** 页面列表里的一项：信封去掉 data */
export type DrawingMeta = Omit<DrawingEnvelope, 'data'>;

/** 内置页的 id 前缀。内置页是代码模板，不落盘，不能覆盖或删除，只能复制成用户图纸再改 */
export const BUILTIN_PREFIX = 'builtin:';
export const isBuiltin = (id: string) => id.startsWith(BUILTIN_PREFIX);
/** 系统图元：背景和传感器。每张图纸都有，编辑器里只展示、不让选中和删除 */
export const isSystemPen = (id: string) => id === 'backdrop' || id.startsWith('sig:');

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export type EnvelopeCheck = { envelope: DrawingEnvelope; error?: undefined } | { envelope?: undefined; error: string };

/**
 * 校验一个从外面读来的信封（工控机的接口、localStorage 里的草稿），规则与 simulator/drawings.mjs 一致。
 * 通过返回整理过的信封（只留信封自己的字段）；不通过返回 error，说明缺什么。
 */
export function validateEnvelope(value: unknown): EnvelopeCheck {
  const bad = (error: string): EnvelopeCheck => ({ error });
  if (!isRecord(value)) return bad('图纸文件不是一个 JSON 对象');
  if (typeof value.id !== 'string' || !value.id) return bad('图纸缺少 id');
  if (typeof value.name !== 'string' || !value.name.trim()) return bad('图纸缺少名称');
  if (value.kind !== 'desktop' && value.kind !== 'mobile') return bad('图纸种类不对（只能是 desktop 或 mobile）');
  if (!isRecord(value.data)) return bad('图纸缺少图纸数据 data');
  if (!Array.isArray(value.data.pens)) return bad('图纸数据缺少 pens 数组');
  if (!value.data.pens.every(isRecord)) return bad('pens 里有不是图元对象的项');
  const updatedAt = typeof value.updatedAt === 'string' ? value.updatedAt : undefined;
  return { envelope: { id: value.id, name: value.name, kind: value.kind, data: value.data as Meta2dData, ...(updatedAt ? { updatedAt } : {}) } };
}
