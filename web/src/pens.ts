// 组态 JSON 的"零件"：这里返回的都是普通的图元对象，拼起来就是一张图纸（Meta2dData.pens）。
// 引擎对图元属性的校验很宽松，所以这里用一个宽松的类型，重点是读起来像配置。
import type { DataPoint } from '@meta2d/core';
import { C, FONT_NUM, FONT_UI } from './theme';

export type AnyPen = Record<string, unknown> & {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

interface TextOpts {
  size?: number;
  weight?: string;
  family?: string;
  color?: string;
  /** 1 左 2 中 3 右 */
  align?: 1 | 2 | 3;
  /** 1 上 2 中 3 下 */
  valign?: 1 | 2 | 3;
  spacing?: number;
  extra?: Record<string, unknown>;
}

/** 自定义图元（public/pens 里注册的那些类型） */
export function custom(
  id: string,
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
  props: Record<string, unknown> = {},
): AnyPen {
  return { id, type, x, y, width, height, ...props };
}

/** 内置矩形：透明底、透明边，只用它来显示一行文字 */
export function text(id: string, x: number, y: number, width: number, height: number, content: string, o: TextOpts = {}): AnyPen {
  return {
    id,
    type: 'rectangle',
    x,
    y,
    width,
    height,
    text: content,
    color: 'transparent',
    background: 'transparent',
    textColor: o.color ?? C.text,
    fontSize: o.size ?? 16,
    fontFamily: o.family ?? FONT_UI,
    fontWeight: o.weight ?? '400',
    textAlign: o.align ?? 1,
    textVertical: o.valign ?? 2,
    textWrap: 2,
    letterSpacing: o.spacing ?? 0,
    ...(o.extra ?? {}),
  };
}

/** 内置形状（rectangle / circle …），样式随第二个参数给 */
export function shape(id: string, type: string, x: number, y: number, w: number, h: number, o: Record<string, unknown> = {}): AnyPen {
  return { id, type, x, y, width: w, height: h, ...o };
}

/** 数据点绑定：数据源里 id 这个数据点来了值，就写进图元的 key 属性 */
export function bind(id: string, key = 'value', type = 'float') {
  return { key, label: id, type, bind: { id } };
}
/** 一批"同名"绑定：数据点 wFL 写进图元的 wFL 属性。多属性的图元（车身、踏板条…）用这个 */
export function bindSelf(...ids: string[]) {
  return ids.map((k) => ({ key: k, label: k, type: 'float', bind: { id: k } }));
}

/** 一行会跟着信号变的数字（保留 n 位小数） */
export function valueText(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  signal: string,
  o: TextOpts & { decimals?: number } = {},
): AnyPen {
  return {
    ...text(id, x, y, width, height, '--', o),
    keepDecimal: o.decimals ?? 1,
    properties: [bind(signal, 'text')],
  };
}

/**
 * "传感器"图元：一个 1×1 的透明矩形，只为把信号带进主线程。
 * 引擎收到报文后只会分发"被图元绑定过的数据点"，并触发 valueUpdate 事件；
 * 主线程靠它拿到每个信号的最新值，自己存历史曲线。
 */
export function sensor(signal: string, type = 'float'): AnyPen {
  return {
    id: `sig:${signal}`,
    type: 'rectangle',
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    color: 'transparent',
    background: 'transparent',
    locked: true,
    properties: [bind(signal, 'value', type)],
  };
}

/** 玻璃面板（自定义图元） */
export function panel(id: string, x: number, y: number, w: number, h: number, title: string, subtitle = '', accent?: string): AnyPen {
  return custom(id, 'glassPanel', x, y, w, h, { title, subtitle, accent });
}

/**
 * 状态灯 + 名称。灯的亮灭完全由图纸里的触发器（triggers）决定，不写一行页面代码：
 * 信号为 1 时填色并发光，否则熄灭。
 */
export function lamp(id: string, x: number, y: number, size: number, name: string, signal: string, color: string, labelWidth = 150): AnyPen[] {
  const off = 'rgba(233,242,255,0.07)';
  return [
    shape(id, 'circle', x, y, size, size, {
      color: color,
      background: off,
      lineWidth: 1.5,
      properties: [bind(signal, 'lampOn', 'integer')],
      triggers: [
        {
          name,
          events: [
            {
              conditions: [{ key: 'lampOn', operator: '==', target: '1' }],
              actions: [{ type: 1, payload: { value: { background: color, shadowColor: color, shadowBlur: 18 } } }],
            },
            {
              conditions: [{ key: 'lampOn', operator: '!=', target: '1' }],
              actions: [{ type: 1, payload: { value: { background: off, shadowBlur: 0 } } }],
            },
          ],
        },
      ],
    }),
    text(`${id}-label`, x + size + 10, y, labelWidth, size, name, { size: 15, weight: '600' }),
  ];
}

/**
 * 一个数值块：标题 + 大数字 + 单位（自定义图元 statTile）。
 * manual 为 true 时不绑定信号，数值由主线程写入 value 属性。
 */
export function tile(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  signal: string,
  unit: string,
  decimals: number,
  o: { signed?: boolean; manual?: boolean; accent?: string } = {},
): AnyPen {
  return custom(id, 'statTile', x, y, w, h, {
    title,
    unit,
    decimals,
    signed: !!o.signed,
    accent: o.accent,
    value: NaN,
    ...(o.manual ? {} : { properties: [bind(signal)] }),
  });
}

/** 一根带数值的横条（自定义图元 hBar）：条的长度绑定到信号 */
export function hBar(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  signal: string,
  color: string,
  o: { max?: number; unit?: string; decimals?: number } = {},
): AnyPen {
  return custom(id, 'hBar', x, y, w, h, {
    label,
    color,
    max: o.max ?? 300,
    unit: o.unit ?? 'km/h',
    decimals: o.decimals ?? 1,
    value: NaN,
    properties: [bind(signal)],
  });
}

/**
 * 一张图纸的数据源：浏览器直接连模拟器的 WebSocket。
 * maxReconnects：引擎自带的断线重连是"连不上就立刻再连"，没有间隔，服务端没起来时会在后台线程里空转。
 * 这里限制为 2 次，之后的重连交给应用层按退避节奏发起（见 main.ts 的 reconnectIfStale）。
 */
export function datasource(wsUrl: string, dataPoints: DataPoint[]) {
  return {
    id: 'can',
    name: 'CAN 实时数据',
    type: 'WebSocket',
    connectConfig: { url: wsUrl, protocols: [], ping: { topic: '', interval: 10000, text: 'ping' }, maxReconnects: 1 },
    dataPoints,
  };
}
