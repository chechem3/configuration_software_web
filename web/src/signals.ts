// 模拟器广播的信号清单。key 就是 WebSocket 报文里的字段名，也是数据源里的"数据点"。

const NUMBER_SIGNALS: Record<string, string> = {
  seq: '帧序号',
  t: '模拟时间',
  v: '车速',
  rpm: '发动机转速',
  gear: '档位',
  thr: '油门踏板',
  brk: '刹车踏板',
  steer: '方向盘转角',
  ax: '纵向加速度',
  ay: '横向加速度',
  yaw: '横摆角速度',
  wFL: '左前轮速',
  wFR: '右前轮速',
  wRL: '左后轮速',
  wRR: '右后轮速',
  sFL: '左前滑移率',
  sFR: '右前滑移率',
  sRL: '左后滑移率',
  sRR: '右后滑移率',
  tbFL: '左前刹车盘温度',
  tbFR: '右前刹车盘温度',
  tbRL: '左后刹车盘温度',
  tbRR: '右后刹车盘温度',
  abs: 'ABS 工作',
  esp: 'ESP 工作',
  tc: '牵引力控制工作',
};

/** 交给引擎的数据点表：报文里的 key 只有出现在这里、并且被某个图元绑定，才会分发给图元 */
export const DATA_POINTS = [
  ...Object.entries(NUMBER_SIGNALS).map(([key, name]) => ({ key, name, type: 'float' })),
  { key: 'phase', name: '当前工况', type: 'string' },
];

/** 主线程自己留历史曲线的信号 */
export const HISTORY_KEYS = ['v', 'wFL', 'wFR', 'wRL', 'wRR', 'ax', 'ay', 'thr', 'brk', 'steer'] as const;
export type HistoryKey = (typeof HISTORY_KEYS)[number];
