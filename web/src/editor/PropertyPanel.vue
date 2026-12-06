<script setup lang="ts">
// 属性面板：选中一个图元后改它的位置尺寸、样式、控件自己的属性、数据点绑定、点击事件、触发器。
// 没选中时提示怎么用。每改一项就写进画布并进撤销栈；文字和数字在回车或失焦时才写。
//
// pen 是选中图元的一份拷贝（引擎里的对象不进响应式数据）。改完之后编辑器会重新读画布、换一份新拷贝过来。
//
import { computed, reactive, ref, watch } from 'vue';
import { EventType, PenActionType, type Comparison, type Pen, type Property, type Trigger } from '@meta2d/core';
import { NButton, NColorPicker, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui';
import { ui } from '../store';
import { meta2d } from '../runtime/canvas';
import { builtinList, toBuiltinId } from '../drawings/builtin';
import { bindKeysOf, CUSTOM_FIELDS, isCustomType, labelOf, type PropField } from './catalog';
import { datasourceVersion, readHz, stripHz } from './datasource';

const props = defineProps<{ pen: Pen | null; count: number }>();
const emit = defineEmits<{ datasource: [] }>(); // 点了"配置数据源"，由编辑器打开对话框

// ---------------------------------------------------------------- 读写选中的图元
type AnyPen = Pen & Record<string, unknown>;
const pen = computed<AnyPen | null>(() => (props.pen ? (props.pen as AnyPen) : null));
const get = (key: string): unknown => (pen.value ? pen.value[key] : undefined);
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined);
const truthy = (v: unknown) => v === true;

/** 改图元的属性，并进撤销栈 */
function set(patch: Record<string, unknown>) {
  if (!pen.value) return;
  meta2d.setValue({ id: pen.value.id, ...patch } as any, { render: true, record: true });
  meta2d.active(); // 重算选中框的位置和大小
}

// 文字、数字先记在 pending 里，回车或失焦时才写：每敲一个字就写一次的话，撤销栈里会多出一串半截内容
const pending = reactive<Record<string, string | number | null>>({});
const stage = (key: string, value: string | number | null) => (pending[key] = value);
function apply(key: string) {
  const value = pending[key];
  delete pending[key];
  // null = 数字框被清空了（没有有效的数），不写；'' = 文字被清空了（比如去掉标题），照写
  if (value == null || !pen.value) return;
  if (get(key) === value) return;
  set({ [key]: value });
}

const custom = computed(() => isCustomType(String(pen.value?.type)));
const customFields = computed<PropField[]>(() => CUSTOM_FIELDS[String(pen.value?.type)] ?? []);
const LINE_TYPES = new Set(['line', 'polyline', 'curve', 'mind', 'orthogonal']);
const isLine = computed(() => LINE_TYPES.has(String(pen.value?.type)));
const ALIGN = [
  { label: '左', value: 1 },
  { label: '中', value: 2 },
  { label: '右', value: 3 },
];
const VERTICAL = [
  { label: '上', value: 1 },
  { label: '中', value: 2 },
  { label: '下', value: 3 },
];
const isShown = computed(() => pen.value?.visible !== false);

/** 控件属性里的下拉项：带 patch 的选项一次写好几项 */
function selectValue(field: PropField): string | number | null {
  if (!field.options?.some((o) => o.patch)) return (get(field.key) as string | number | null) ?? null;
  return (
    field.options.find((o) => o.patch && Object.keys(o.patch).every((k) => JSON.stringify(get(k)) === JSON.stringify(o.patch![k])))?.value ?? null
  );
}
function applySelect(field: PropField, value: string | number) {
  const option = field.options?.find((o) => o.value === value);
  set(option?.patch ? structuredClone(option.patch) : { [field.key]: value });
}

// ---------------------------------------------------------------- 数据点绑定：{ key: 写进图元的哪个属性, type, bind: { id: 哪个数据点 } }
const bindings = computed<Property[]>(() => pen.value?.properties ?? []);
/** 画布上的第一张数据源。没选中图元时显示它的概况；画布上的数据不是响应式的，数据源写回之后靠 version 重新读 */
const source = computed(() => {
  void datasourceVersion.value;
  const first = meta2d.data.datasources?.[0];
  const url = String(first?.connectConfig?.url ?? '');
  return { type: String(first?.type ?? 'WebSocket'), url: stripHz(url), hz: readHz(url), count: first?.dataPoints?.length ?? 0 };
});

/** 当前图纸的数据源里列了哪些数据点 */
const dataPointOptions = computed(() => {
  void datasourceVersion.value;
  const seen = new Set<string>();
  const out: { label: string; value: string }[] = [];
  for (const source of meta2d.data.datasources ?? []) {
    for (const point of source.dataPoints ?? []) {
      if (!point.key || seen.has(point.key)) continue;
      seen.add(point.key);
      out.push({ label: point.name ? `${point.name}（${point.key}）` : point.key, value: point.key });
    }
  }
  return out;
});
/** 这个图元上，信号可以写进哪些属性（由图元的画法决定） */
const keyOptions = computed(() => bindKeysOf(String(pen.value?.type)).map((k) => ({ label: `${k.label}（${k.value}）`, value: k.value })));
const TYPE_OPTIONS = [
  { label: '浮点数', value: 'float' },
  { label: '整数', value: 'integer' },
  { label: '文本', value: 'string' },
  { label: '布尔', value: 'boolean' },
];
function setBinding(index: number, patch: Partial<Property>) {
  set({ properties: bindings.value.map((b, i) => (i === index ? { ...b, ...patch } : b)) });
}
function addBinding() {
  const first = keyOptions.value[0];
  set({ properties: [...bindings.value, { key: first.value, label: 'v', type: 'float', bind: { id: 'v' } }] });
}
const removeBinding = (index: number) => set({ properties: bindings.value.filter((_, i) => i !== index) });

// ---------------------------------------------------------------- 点击事件：点这个图元时打开另一张图纸
// 写成图纸里的 Emit 事件（值是 nav:<图纸 id>），运行时听到就切过去（见 runtime/canvas.ts）
const NAV = 'nav:';
const isNavAction = (a: { type?: number; payload?: { value?: unknown } }) => a.type === PenActionType.Emit && str(a.payload?.value).startsWith(NAV);
const navEventOf = (p: Pen | null) => (p?.events ?? []).find((e) => e.type === EventType.Click && (e.actions ?? []).some(isNavAction));
const navTarget = computed(() => {
  const value = str(navEventOf(props.pen)?.actions?.find(isNavAction)?.payload?.value).slice(NAV.length);
  return value ? (toBuiltinId(value) ?? value) : null;
});
const navOptions = computed(() => [
  ...builtinList().map((d) => ({ label: `${d.name}（内置页）`, value: d.id })),
  ...ui.drawings.map((d) => ({ label: d.name, value: d.id })),
]);
function setNav(id: string | null) {
  const events = (props.pen?.events ?? []).filter((e) => e !== navEventOf(props.pen));
  if (id) events.push({ name: '打开图纸', type: EventType.Click, actions: [{ type: PenActionType.Emit, payload: { value: NAV + id } }] });
  set({ events });
}

// ---------------------------------------------------------------- 触发器：属性满足条件时，自动改这个图元的属性（比如"ABS 工作为 1 时点亮"）
// 面板上用的是便于编辑的模型（值都是文字），写回画布时换回引擎的结构
type Cond = { key: string; operator: string; target: string };
type Pair = { key: string; value: string };
type Rule = { conditions: Cond[]; actions: Pair[] };
type Trig = { name: string; events: Rule[] };
const triggers = ref<Trig[]>([]);
const OPERATORS = ['==', '!=', '>', '<', '>=', '<='].map((o) => ({ label: o, value: o }));
/** 触发器里常改的几个属性 */
const SET_KEYS = [
  { label: 'background（填充色）', value: 'background' },
  { label: 'color（边框色）', value: 'color' },
  { label: 'textColor（文字颜色）', value: 'textColor' },
  { label: 'shadowColor（发光色）', value: 'shadowColor' },
  { label: 'shadowBlur（发光范围）', value: 'shadowBlur' },
  { label: 'text（文字）', value: 'text' },
  { label: 'visible（是否显示）', value: 'visible' },
];

function toModel(p: Pen | null): Trig[] {
  return (p?.triggers ?? []).map((t) => ({
    name: t.name ?? '',
    events: (t.events ?? []).map((e) => ({
      conditions: (e.conditions ?? []).map((c) => ({ key: c.key ?? '', operator: c.operator ?? '==', target: c.target ?? '' })),
      actions: (e.actions ?? [])
        .filter((a) => a.type === PenActionType.SetProps)
        .flatMap((a) => Object.entries((a.payload?.value ?? {}) as Record<string, unknown>).map(([key, value]) => ({ key, value: str(value) }))),
    })),
  }));
}
function parseValue(text: string): unknown {
  if (text === 'true') return true;
  if (text === 'false') return false;
  return text.trim() !== '' && !Number.isNaN(Number(text)) ? Number(text) : text;
}
function fromModel(list: Trig[]): Trigger[] {
  return list.map((t) => ({
    name: t.name,
    events: t.events.map((rule) => {
      const pairs = rule.actions.filter((a) => a.key.trim());
      return {
        conditions: rule.conditions.filter((c) => c.key.trim()).map((c) => ({ key: c.key.trim(), operator: c.operator as Comparison, target: c.target })),
        actions: pairs.length ? [{ type: PenActionType.SetProps, payload: { value: Object.fromEntries(pairs.map((a) => [a.key.trim(), parseValue(a.value)])) } }] : [],
      };
    }),
  }));
}
let lastTriggers = ''; // 画布上这一份触发器（序列化过），用来分辨"是别处改了"还是"面板正在输入"
function syncTriggers(p: Pen | null) {
  const json = JSON.stringify(p?.triggers ?? []);
  if (json === lastTriggers) return;
  triggers.value = toModel(p);
  lastTriggers = json;
}
function applyTriggers() {
  if (!pen.value) return;
  const next = fromModel(triggers.value);
  lastTriggers = JSON.stringify(next);
  set({ triggers: next });
}
const newRule = (): Rule => ({ conditions: [{ key: 'value', operator: '==', target: '1' }], actions: [{ key: 'background', value: '#38e1ff' }] });
const addTrigger = () => {
  triggers.value.push({ name: '', events: [newRule()] });
  applyTriggers();
};

watch(() => props.pen, syncTriggers, { immediate: true });
watch(
  () => pen.value?.id,
  () => {
    for (const key of Object.keys(pending)) delete pending[key]; // 换了图元，上一个没提交的输入作废
  },
);
</script>

<template>
  <section class="prop" aria-label="属性面板">
    <h3>属性</h3>

    <template v-if="!pen">
      <div class="head">
        <strong>数据源</strong>
        <small>{{ source.type }}</small>
      </div>
      <dl class="facts">
        <dt>地址</dt>
        <dd class="mono">{{ source.url || '—' }}</dd>
        <dt>推送频率</dt>
        <dd>{{ source.hz ? `${source.hz} Hz` : '工控机默认' }}</dd>
        <dt>数据点</dt>
        <dd>{{ source.count }} 个</dd>
      </dl>
      <n-button size="small" secondary block @click="emit('datasource')">配置数据源…</n-button>

      <h4>怎么用</h4>
      <p class="hint">点画布上的图元，在这里改它的属性。</p>
      <p class="hint">从左边的图元库点一下，或者把图元拖到画布上，就是加图元。</p>
    </template>

    <p v-else-if="count > 1" class="hint">选中了 {{ count }} 个图元。这里一次只改一个：点其中一个，或者从下面的图层列表里选。</p>

    <template v-else>
      <div class="head">
        <strong>{{ labelOf(String(pen.type)) }}</strong>
        <small>{{ pen.id }}</small>
      </div>

      <h4>位置与尺寸</h4>
      <div v-if="!isLine" class="grid2">
        <label class="num">X <n-input-number :value="num(pen.x)" size="small" :show-button="false" @update:value="(v) => stage('x', v)" @blur="apply('x')" @keydown.enter="apply('x')" /></label>
        <label class="num">Y <n-input-number :value="num(pen.y)" size="small" :show-button="false" @update:value="(v) => stage('y', v)" @blur="apply('y')" @keydown.enter="apply('y')" /></label>
        <label class="num">宽 <n-input-number :value="num(pen.width)" size="small" :show-button="false" :min="1" @update:value="(v) => stage('width', v)" @blur="apply('width')" @keydown.enter="apply('width')" /></label>
        <label class="num">高 <n-input-number :value="num(pen.height)" size="small" :show-button="false" :min="1" @update:value="(v) => stage('height', v)" @blur="apply('height')" @keydown.enter="apply('height')" /></label>
      </div>
      <p v-else class="hint">连线的位置由它的锚点决定，在画布上拖动端点来改。</p>

      <h4>样式</h4>
      <template v-if="!custom">
        <div class="field">
          <span>文字</span>
          <n-input class="grow" :value="str(pen.text)" size="small" placeholder="图元上显示的字" @update:value="(v) => stage('text', v)" @blur="apply('text')" @keydown.enter="apply('text')" />
        </div>
        <div class="field">
          <span>字号</span>
          <n-input-number class="grow" :value="num(pen.fontSize)" size="small" :show-button="false" :min="1" @update:value="(v) => stage('fontSize', v)" @blur="apply('fontSize')" @keydown.enter="apply('fontSize')" />
          <span>线宽</span>
          <n-input-number class="grow" :value="num(pen.lineWidth)" size="small" :show-button="false" :min="0" @update:value="(v) => stage('lineWidth', v)" @blur="apply('lineWidth')" @keydown.enter="apply('lineWidth')" />
        </div>
        <div class="field">
          <span>圆角</span>
          <n-input-number class="grow" :value="num(pen.borderRadius)" size="small" :show-button="false" :min="0" @update:value="(v) => stage('borderRadius', v)" @blur="apply('borderRadius')" @keydown.enter="apply('borderRadius')" />
          <span>对齐</span>
          <n-select class="grow" :value="pen.textAlign ?? 1" :options="ALIGN" size="small" @update:value="(v) => set({ textAlign: v })" />
          <n-select class="grow" :value="pen.textVertical ?? 1" :options="VERTICAL" size="small" @update:value="(v) => set({ textVertical: v })" />
        </div>
      </template>
      <!-- 自定义图元（面板、仪表…）自己上色，不吃引擎的填充色 -->
      <div v-if="!custom" class="field">
        <span>填充色</span>
        <n-color-picker class="grow" :value="str(get('background'))" :modes="['hex', 'rgb']" size="small" @update:value="(v) => set({ background: v })" />
        <n-button size="tiny" quaternary title="改成透明" @click="set({ background: 'transparent' })">透明</n-button>
      </div>
      <div v-if="!custom" class="field">
        <span>边框色</span>
        <n-color-picker class="grow" :value="str(pen.color)" :modes="['hex', 'rgb']" size="small" @update:value="(v) => set({ color: v })" />
        <n-button size="tiny" quaternary title="改成透明" @click="set({ color: 'transparent' })">透明</n-button>
      </div>
      <div v-if="!custom" class="field">
        <span>文字颜色</span>
        <n-color-picker class="grow" :value="str(pen.textColor)" :modes="['hex', 'rgb']" size="small" @update:value="(v) => set({ textColor: v })" />
      </div>
      <div class="field">
        <span>显示</span>
        <n-switch :value="isShown" size="small" @update:value="(v) => set({ visible: v })" />
      </div>

      <template v-if="customFields.length">
        <h4>控件属性</h4>
        <div v-for="f in customFields" :key="f.key" class="field">
          <span>{{ f.label }}</span>
          <n-input v-if="f.kind === 'text'" class="grow" :value="str(get(f.key))" size="small" :placeholder="f.placeholder" @update:value="(v) => stage(f.key, v)" @blur="apply(f.key)" @keydown.enter="apply(f.key)" />
          <n-input-number
            v-else-if="f.kind === 'number'"
            class="grow"
            :value="num(get(f.key))"
            size="small"
            :show-button="false"
            @update:value="(v) => stage(f.key, v)"
            @blur="apply(f.key)"
            @keydown.enter="apply(f.key)"
          />
          <n-switch v-else-if="f.kind === 'switch'" :value="truthy(get(f.key))" size="small" @update:value="(v) => set({ [f.key]: v })" />
          <n-color-picker v-else-if="f.kind === 'color'" class="grow" :value="str(get(f.key))" :modes="['hex', 'rgb']" size="small" @update:value="(v) => set({ [f.key]: v })" />
          <n-select v-else-if="f.kind === 'select'" class="grow" :value="selectValue(f)" :options="f.options" size="small" @update:value="(v) => applySelect(f, v)" />
        </div>
      </template>

      <h4>
        数据点绑定
        <n-button size="tiny" quaternary title="加一条绑定" @click="addBinding">＋ 绑定</n-button>
      </h4>
      <p class="hint">数据源的某个数据点来了值，就写进这个图元的某个属性。</p>
      <p v-if="!dataPointOptions.length" class="hint">数据源里还没有数据点：点编辑条上的"数据源"按钮，把数据点填进去。</p>
      <p v-else-if="!bindings.length" class="hint">还没绑定，所以不会跟着信号变。</p>
      <div v-for="(b, i) in bindings" :key="i" class="bind">
        <span>把</span>
        <!-- 只能从数据源里选，不许自己输入：绑到一个不存在的数据点上，图元永远不会有数据，界面还不报错 -->
        <n-select
          class="grow"
          :value="b.bind?.id ?? null"
          :options="dataPointOptions"
          size="small"
          filterable
          placeholder="数据点"
          @update:value="(v) => setBinding(i, { bind: { id: String(v) }, label: String(v) })"
        />
        <span>写进</span>
        <n-select class="grow" :value="b.key ?? null" :options="keyOptions" size="small" tag filterable placeholder="属性" @update:value="(v) => setBinding(i, { key: String(v) })" />
        <n-select class="type" :value="b.type ?? 'float'" :options="TYPE_OPTIONS" size="small" @update:value="(v) => setBinding(i, { type: String(v) })" />
        <n-button size="tiny" quaternary title="删除这条绑定" @click="removeBinding(i)">×</n-button>
      </div>

      <h4>点击事件</h4>
      <div class="field">
        <span>点它打开</span>
        <n-select class="grow" :value="navTarget" :options="navOptions" size="small" clearable placeholder="不切图纸" @update:value="(v) => setNav(v == null ? null : String(v))" />
      </div>

      <h4>
        触发器
        <n-button size="tiny" quaternary title="加一个触发器" @click="addTrigger">＋ 触发器</n-button>
      </h4>
      <p class="hint">属性满足条件时，自动改这个图元的属性。比如"ABS 工作为 1 时点亮"。</p>
      <div v-for="(t, ti) in triggers" :key="ti" class="trig">
        <div class="field">
          <span>名称</span>
          <n-input class="grow" v-model:value="t.name" size="small" placeholder="这个触发器做什么" @blur="applyTriggers" @keydown.enter="applyTriggers" />
          <n-button size="tiny" quaternary title="删除这个触发器" @click="triggers.splice(ti, 1); applyTriggers()">删</n-button>
        </div>
        <div v-for="(rule, ri) in t.events" :key="ri" class="rule">
          <div v-for="(c, ci) in rule.conditions" :key="ci" class="line">
            <b>{{ ci === 0 ? '当' : '且' }}</b>
            <n-select class="grow" :value="c.key || null" :options="keyOptions" size="tiny" tag filterable placeholder="属性" @update:value="(v) => {
              c.key = String(v);
              applyTriggers();
            }" />
            <n-select class="op" :value="c.operator" :options="OPERATORS" size="tiny" @update:value="(v) => {
              c.operator = String(v);
              applyTriggers();
            }" />
            <n-input v-model:value="c.target" size="tiny" placeholder="值" class="grow" @blur="applyTriggers" @keydown.enter="applyTriggers" />
            <n-button size="tiny" quaternary title="删除这个条件" @click="rule.conditions.splice(ci, 1); applyTriggers()">×</n-button>
          </div>
          <div class="more">
            <n-button size="tiny" quaternary @click="rule.conditions.push({ key: 'value', operator: '==', target: '1' }); applyTriggers()">＋ 条件</n-button>
          </div>
          <div v-for="(a, ai) in rule.actions" :key="ai" class="line">
            <b>{{ ai === 0 ? '就' : '　' }}</b>
            <span>把</span>
            <n-select class="grow" :value="a.key || null" :options="SET_KEYS" size="tiny" tag filterable placeholder="属性" @update:value="(v) => {
              a.key = String(v);
              applyTriggers();
            }" />
            <span>设为</span>
            <n-input v-model:value="a.value" size="tiny" placeholder="颜色、数字或文字" class="grow" @blur="applyTriggers" @keydown.enter="applyTriggers" />
            <n-button size="tiny" quaternary title="删除这一项" @click="rule.actions.splice(ai, 1); applyTriggers()">×</n-button>
          </div>
          <div class="more">
            <n-button size="tiny" quaternary @click="rule.actions.push({ key: 'background', value: '#38e1ff' }); applyTriggers()">＋ 设置</n-button>
            <n-button size="tiny" quaternary @click="t.events.splice(ri, 1); applyTriggers()">删除规则</n-button>
          </div>
        </div>
        <n-button size="tiny" quaternary @click="t.events.push(newRule()); applyTriggers()">＋ 规则</n-button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.prop {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 54px 14px 14px;
  color: var(--text);
  font: 500 13px/1.5 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
}
h3 {
  margin: 0 0 8px;
  font-size: 15px;
  letter-spacing: 1px;
}
h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 18px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 1px;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(56, 225, 255, 0.1);
}
.head strong {
  font-size: 15px;
}
.head small {
  font: 12px/1.4 Consolas, 'Cascadia Mono', monospace;
  color: var(--dim);
}
.hint {
  margin: 4px 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dim);
}
.facts {
  display: grid;
  grid-template-columns: 64px 1fr;
  gap: 4px 10px;
  margin: 10px 0 10px;
}
.facts dt {
  text-align: right;
  color: var(--dim);
}
.facts dd {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}
.mono {
  font: 12px/1.5 Consolas, 'Cascadia Mono', monospace;
}
.field {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0;
  color: var(--dim);
}
.grow {
  flex: 1;
  min-width: 0;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.num {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dim);
  white-space: nowrap;
}
.bind {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 6px 0;
  color: var(--dim);
}
.bind .type {
  width: 82px;
  flex-shrink: 0;
}
.trig {
  margin: 8px 0;
  padding: 8px;
  border-radius: 10px;
  border: 1px solid rgba(120, 190, 255, 0.16);
}
.rule {
  margin: 6px 0;
  padding: 6px;
  border-radius: 8px;
  background: rgba(233, 242, 255, 0.04);
}
.line {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 4px 0;
  color: var(--dim);
}
.line b {
  width: 14px;
  flex-shrink: 0;
  font-weight: 600;
  color: var(--text);
}
.line .op {
  width: 60px;
  flex-shrink: 0;
}
.more {
  display: flex;
  gap: 4px;
  margin: 2px 0 2px 18px;
}
</style>
