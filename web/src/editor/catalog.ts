//
// 图元库目录：编辑器里能往画布上放的图元，以及每类图元"自己的属性"在属性面板里怎么编辑。
// 只给编辑器用（手机不下载）。自定义图元的画法在 public/pens/ 里，这里只列默认值。
//
import { bind, bindSelf } from '../pens';
import { C, FONT_UI, WHEELS } from '../theme';

export interface PropField {
  /** 图元上的属性名 */
  key: string;
  label: string;
  kind: 'text' | 'number' | 'color' | 'switch' | 'select';
  /** kind 为 select 时的选项；选项带 patch 的，选中后写入 patch 里的全部属性（用来一次配好几项） */
  options?: { label: string; value: string | number; patch?: Record<string, unknown> }[];
  placeholder?: string;
}

export interface LibraryItem {
  /** 图元类型：引擎内置形状的名字，或 public/pens 里注册的自定义图元名 */
  type: string;
  label: string;
  width: number;
  height: number;
  /** 放到画布上时的默认属性 */
  props?: Record<string, unknown>;
}

/** 拖动图元时放在拖拽数据里的类型标记 */
export const PEN_MIME = 'application/x-meta2d-pen';

const GLASS = 'rgba(56,225,255,0.08)';
const shape = (type: string, label: string, width: number, height: number, color = C.cyan, background = GLASS): LibraryItem => ({
  type,
  label,
  width,
  height,
  props: { color, background, lineWidth: 1.5 },
});

/** 状态灯：绑定的信号为 1 时点亮，否则熄灭（触发器写在图元上，运行时不需要页面代码） */
function lamp(color: string): LibraryItem {
  const off = 'rgba(233,242,255,0.07)';
  return {
    type: 'circle',
    label: '状态灯',
    width: 24,
    height: 24,
    props: {
      color,
      background: off,
      lineWidth: 1.5,
      properties: [bind('abs', 'lampOn', 'integer')],
      triggers: [
        {
          name: '信号为 1 时点亮',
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
    },
  };
}

export const LIBRARY: { group: string; items: LibraryItem[] }[] = [
  {
    group: '基础形状',
    items: [
      { type: 'rectangle', label: '矩形', width: 220, height: 110, props: { color: C.cyan, background: GLASS, lineWidth: 1.5, borderRadius: 12 } },
      shape('circle', '圆形', 120, 120),
      shape('triangle', '三角形', 140, 120),
      shape('diamond', '菱形', 140, 100),
      shape('pentagram', '五角星', 140, 140, C.amber, 'rgba(255,176,32,0.12)'),
      shape('leftArrow', '左箭头', 180, 60),
      shape('rightArrow', '右箭头', 180, 60),
      shape('twowayArrow', '双向箭头', 200, 60),
      // 文字：透明矩形 + 一行字，与内置页里的文字图元是同一种做法
      {
        type: 'rectangle',
        label: '文字',
        width: 240,
        height: 40,
        props: { text: '文字', color: 'transparent', background: 'transparent', textColor: C.text, fontSize: 20, fontFamily: FONT_UI, textAlign: 1, textVertical: 2, textWrap: 2 },
      },
      lamp(C.green),
    ],
  },
  {
    group: '数据控件',
    items: [
      { type: 'glassPanel', label: '面板', width: 420, height: 260, props: { title: '面板', subtitle: '' } },
      { type: 'statTile', label: '数值块', width: 132, height: 148, props: { title: '数值', unit: '', decimals: 1, value: NaN } },
      { type: 'hBar', label: '横条', width: 320, height: 28, props: { label: '数值', max: 100, unit: '', decimals: 1, value: NaN } },
      { type: 'arcGauge', label: '弧形仪表', width: 300, height: 300, props: { title: '仪表', unit: '', min: 0, max: 100, major: 20, minor: 5, decimals: 0, accent: C.cyan, value: NaN } },
      { type: 'heatBar', label: '温度条', width: 300, height: 56, props: { title: '温度', unit: '°C', value: NaN } },
      // 以下几种自带多个属性，放进画布时就把各自的信号绑好
      { type: 'rpmStrip', label: '转速条', width: 584, height: 154, props: { rpm: 0, gear: 0, t: 0, properties: bindSelf('rpm', 'gear', 't') } },
      { type: 'pedalBars', label: '踏板条', width: 120, height: 220, props: { thr: 0, brk: 0, properties: bindSelf('thr', 'brk') } },
      {
        type: 'carTop',
        label: '俯视车身',
        width: 300,
        height: 420,
        props: { properties: bindSelf('steer', 'brk', 'wFL', 'wFR', 'wRL', 'wRR', 'sFL', 'sFR', 'sRL', 'sRR', 'tbFL', 'tbFR', 'tbRL', 'tbRR', 'abs', 'esp', 'tc') },
      },
      { type: 'ggDiagram', label: 'G-G 图', width: 360, height: 360, props: { properties: bindSelf('ax', 'ay') } },
      // 趋势曲线：history 写着要画哪些信号的历史，主线程按它往 series 里写数据（见 runtime/telemetry.ts）
      {
        type: 'traceChart',
        label: '趋势曲线',
        width: 560,
        height: 200,
        props: { series: [[]], colors: [C.cyan], names: ['车速'], yMin: 0, yMax: 200, gridY: 4, windowSec: 10, fillFirst: true, history: ['v'] },
      },
    ],
  },
];

/** public/pens 里注册的自定义图元。它们自己画文字，不吃引擎的内置文字样式 */
const CUSTOM_TYPES = new Set(['backdrop', 'glassPanel', 'arcGauge', 'pedalBars', 'carTop', 'ggDiagram', 'traceChart', 'rpmStrip', 'heatBar', 'statTile', 'hBar']);
export const isCustomType = (type: string) => CUSTOM_TYPES.has(type);

/** 图元在界面上的叫法（标题、图层列表用）：先找图元库里的名字 */
const LABELS: Record<string, string> = { rectangle: '矩形', circle: '圆', line: '连线', text: '文字', backdrop: '背景' };
for (const g of LIBRARY) for (const it of g.items) LABELS[it.type] ??= it.label;
export const labelOf = (type: string) => LABELS[type] ?? type;

/** 图元在图层列表里显示的名字：自己的名字 → 图上的文字（得像个词，"--"这种不算）→ 控件标题 → id */
export function penLabel(pen: { id?: string; name?: string; text?: string; title?: unknown; type?: string }): string {
  if (pen.name) return pen.name;
  const text = typeof pen.text === 'string' ? pen.text.replace(/\s+/g, ' ').trim() : '';
  if (/[\p{L}]/u.test(text)) return text.slice(0, 24);
  if (typeof pen.title === 'string' && pen.title.trim()) return pen.title;
  return pen.id || labelOf(pen.type ?? '');
}

// ---------------------------------------------------------------- 自定义图元的属性
const text = (key: string, label: string, placeholder = ''): PropField => ({ key, label, kind: 'text', placeholder });
const number = (key: string, label: string): PropField => ({ key, label, kind: 'number' });
const color = (key: string, label: string): PropField => ({ key, label, kind: 'color' });
const toggle = (key: string, label: string): PropField => ({ key, label, kind: 'switch' });

/** 每类自定义图元"自己的属性"（画法用到的那些） */
export const CUSTOM_FIELDS: Record<string, PropField[]> = {
  glassPanel: [text('title', '标题'), text('subtitle', '副标题'), color('accent', '强调色'), number('radius', '圆角')],
  statTile: [text('title', '标题'), text('unit', '单位'), number('decimals', '小数位'), toggle('signed', '正数带 + 号'), color('accent', '非零时的颜色')],
  hBar: [text('label', '标签'), number('max', '满量程'), text('unit', '单位'), number('decimals', '小数位'), color('color', '颜色')],
  arcGauge: [
    text('title', '标题'),
    text('unit', '单位'),
    number('min', '最小值'),
    number('max', '最大值'),
    number('major', '主刻度间隔'),
    number('minor', '每格小刻度数'),
    number('decimals', '小数位'),
    color('accent', '起始色'),
    color('accent2', '终止色（可不填）'),
  ],
  heatBar: [text('title', '标题'), text('unit', '单位'), color('accent', '指针颜色')],
  ggDiagram: [number('gMax', '外圈量程（g）')],
  traceChart: [
    {
      key: 'history',
      label: '画哪条曲线',
      kind: 'select',
      options: [
        { label: '车速（10 秒）', value: 'v', patch: { history: ['v'], names: ['车速'], colors: [C.cyan], yMin: 0, yMax: 200, windowSec: 10 } },
        { label: '四轮轮速（15 秒）', value: 'wFL', patch: { history: ['wFL', 'wFR', 'wRL', 'wRR'], names: ['左前', '右前', '左后', '右后'], colors: WHEELS.map((w) => w.color), yMin: 0, yMax: 200, windowSec: 15 } },
        { label: '纵向加速度（15 秒）', value: 'ax', patch: { history: ['ax'], names: ['纵向加速度'], colors: [C.lime], yMin: -1.5, yMax: 1.5, windowSec: 15 } },
        { label: '横向加速度（15 秒）', value: 'ay', patch: { history: ['ay'], names: ['横向加速度'], colors: [C.violet], yMin: -1.5, yMax: 1.5, windowSec: 15 } },
        { label: '油门与刹车（15 秒）', value: 'thr', patch: { history: ['thr', 'brk'], names: ['油门', '刹车'], colors: [C.green, C.red], yMin: 0, yMax: 100, windowSec: 15 } },
      ],
    },
    number('yMin', 'Y 轴最小'),
    number('yMax', 'Y 轴最大'),
    number('gridY', '横向网格线数'),
    text('unit', '单位'),
  ],
};

// ---------------------------------------------------------------- 数据点绑定
/** 绑定数据点时，这类图元上的属性各是什么意思（图元的画法决定） */
const BIND_KEYS: Record<string, { value: string; label: string }[]> = {
  statTile: [{ value: 'value', label: '数值' }],
  hBar: [{ value: 'value', label: '数值' }],
  arcGauge: [{ value: 'value', label: '数值' }],
  heatBar: [{ value: 'value', label: '数值' }],
  rpmStrip: [
    { value: 'rpm', label: '转速' },
    { value: 'gear', label: '档位' },
  ],
  pedalBars: [
    { value: 'thr', label: '油门' },
    { value: 'brk', label: '刹车' },
  ],
  carTop: [
    { value: 'steer', label: '方向盘转角' },
    { value: 'brk', label: '刹车踏板' },
    { value: 'wFL', label: '左前轮速' },
    { value: 'wFR', label: '右前轮速' },
    { value: 'wRL', label: '左后轮速' },
    { value: 'wRR', label: '右后轮速' },
    { value: 'sFL', label: '左前滑移率' },
    { value: 'sFR', label: '右前滑移率' },
    { value: 'sRL', label: '左后滑移率' },
    { value: 'sRR', label: '右后滑移率' },
    { value: 'abs', label: 'ABS 工作' },
    { value: 'esp', label: 'ESP 工作' },
    { value: 'tc', label: '牵引力控制' },
  ],
  ggDiagram: [
    { value: 'ax', label: '纵向加速度' },
    { value: 'ay', label: '横向加速度' },
  ],
};
/** 基础形状这类没有专门定义的图元：文字、数值两个属性最常用 */
const COMMON_KEYS = [
  { value: 'text', label: '文字' },
  { value: 'value', label: '数值' },
  { value: 'background', label: '填充色' },
  { value: 'visible', label: '是否显示' },
];
export const bindKeysOf = (type: string) => BIND_KEYS[type] ?? COMMON_KEYS;
