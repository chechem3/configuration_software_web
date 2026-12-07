//
// 图纸的数据源：编辑器里读出来、改完写回画布。
// 数据源是图纸的一部分（Meta2dData.datasources），保存图纸时一并存到工控机。
// 这一期只管 WebSocket 一种：地址、推送频率、数据点表。
//
// 推送频率不是单独的字段，而是地址上的参数（ws://<ip>:8765/can?hz=20，规则见 simulator/index.mjs）：
// 界面上拆成"地址"和"推送频率"两项，写回时再拼回地址。
//
import { ref } from 'vue';
import type { DataPoint, Datasource } from '@meta2d/core';
import { datasourceChanged, meta2d } from '../runtime/canvas';
import { WS_URL } from '../drawings/builtin';

export interface DataSourceForm {
  id: string;
  name: string;
  /** 不带 hz 参数的地址 */
  url: string;
  /** 推送频率（Hz）；null = 地址上不带 hz，用服务端的默认频率 */
  hz: number | null;
  dataPoints: DataPoint[];
}

/** 数据源写回画布的次数：属性面板的"数据点绑定"下拉靠它知道该重新读数据点了（画布上的数据不是响应式的） */
export const datasourceVersion = ref(0);

const HZ_PARAM = /[?&]hz=[^&#]*/;

/** 地址上的 hz 参数：正整数才算，其它写法当没写 */
export function readHz(url: string): number | null {
  const raw = /(?:[?&])hz=(\d+)(?=&|#|$)/.exec(url)?.[1];
  return raw && Number(raw) > 0 ? Number(raw) : null;
}

/** 去掉地址上的 hz 参数 */
export function stripHz(url: string): string {
  return url.replace(HZ_PARAM, (_m, sep: string) => (sep === '&' ? '' : '?')).replace(/\?&/, '?').replace(/[?&]$/, '');
}

/** 地址上的 hz 参数换成给定值；null 或 0 = 去掉 */
export function withHz(url: string, hz: number | null): string {
  const base = stripHz(url);
  if (!hz || hz <= 0) return base;
  return `${base}${base.includes('?') ? '&' : '?'}hz=${Math.round(hz)}`;
}

/** 读画布上的第一张数据源。图纸里还没有数据源时，给一张按默认地址的空白配置 */
export function readDatasource(): DataSourceForm {
  const source = meta2d.data.datasources?.[0];
  const url = String(source?.connectConfig?.url ?? WS_URL);
  return {
    id: source?.id || 'can',
    name: source?.name || '实时数据',
    url: stripHz(url),
    hz: readHz(url),
    dataPoints: structuredClone(source?.dataPoints ?? []),
  };
}

/**
 * 写回画布（按 id 合并进图纸的数据源；连接的其它设置——心跳、重连次数——保持原样）。
 * 写回之后回到运行模式时会按新的数据源重新连接（见 runtime/canvas.ts 的 setEditing）。
 */
export function writeDatasource(form: DataSourceForm) {
  const old = meta2d.data.datasources?.find((d) => d.id === form.id);
  const next: Datasource = {
    id: form.id,
    name: form.name.trim() || '实时数据',
    type: 'WebSocket',
    connectConfig: { ...(old?.connectConfig ?? {}), url: withHz(form.url.trim(), form.hz) },
    dataPoints: form.dataPoints.map((p) => ({ key: p.key.trim(), name: (p.name ?? '').trim(), type: p.type || 'float' })),
  };
  meta2d.addOrUpdateDatasource(next, false);
  datasourceVersion.value++;
  datasourceChanged();
}
