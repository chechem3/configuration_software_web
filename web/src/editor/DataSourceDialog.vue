<script setup lang="ts">
// 数据源配置：地址、推送频率、数据点表。从属性面板（没选中图元时）或编辑条的"数据源"按钮打开。
// 改的是本地的一份拷贝，点"确定"才写回画布。
//
import { reactive, watch } from 'vue';
import { NButton, NInput, NInputNumber, NModal, NSelect } from 'naive-ui';
import { DATA_POINTS } from '../signals';
import { readDatasource, writeDatasource, type DataSourceForm } from './datasource';

const props = defineProps<{ show: boolean }>();
const emit = defineEmits<{ 'update:show': [value: boolean]; changed: [] }>();

const TYPES = [
  { label: '浮点数', value: 'float' },
  { label: '整数', value: 'integer' },
  { label: '文本', value: 'string' },
  { label: '布尔', value: 'boolean' },
];

const form = reactive<DataSourceForm>({ id: 'can', name: '', url: '', hz: null, dataPoints: [] });
const error = reactive({ url: '', hz: '', points: '' });

// 每次打开都从画布重新读
watch(
  () => props.show,
  (show) => {
    if (!show) return;
    Object.assign(form, readDatasource());
    Object.assign(error, { url: '', hz: '', points: '' });
  },
  { immediate: true },
);

const addPoint = () => form.dataPoints.push({ key: '', name: '', type: 'float' });

/** demo 模拟器广播的 27 个信号：26 个数值信号 + 当前工况（文本） */
function fillDemo() {
  form.dataPoints = DATA_POINTS.map((p) => ({ ...p }));
}

function validate() {
  Object.assign(error, { url: '', hz: '', points: '' });
  if (!/^wss?:\/\/\S+$/.test(form.url.trim())) error.url = '地址要以 ws:// 或 wss:// 开头，比如 ws://192.168.1.10:8765/can';
  if (form.hz != null && (!Number.isInteger(form.hz) || form.hz < 1)) error.hz = '推送频率要填正整数（比如 20），或者留空';
  const keys = form.dataPoints.map((p) => p.key.trim());
  if (keys.some((k) => !k)) error.points = '有数据点还没填 key（报文里的字段名）';
  else if (new Set(keys).size !== keys.length) error.points = '数据点的 key 重复了';
  return !error.url && !error.hz && !error.points;
}

function ok() {
  if (!validate()) return;
  writeDatasource(form);
  emit('changed');
  emit('update:show', false);
}
</script>

<template>
  <n-modal :show="show" preset="card" title="数据源" class="ds-dialog" :bordered="false" @update:show="(v: boolean) => emit('update:show', v)">
    <div class="ds">
      <label class="row">
        <span>名称</span>
        <n-input v-model:value="form.name" size="small" maxlength="40" />
      </label>
      <label class="row">
        <span>地址</span>
        <n-input v-model:value="form.url" size="small" placeholder="ws://192.168.1.10:8765/can" />
      </label>
      <p v-if="error.url" class="bad">{{ error.url }}</p>
      <p class="tip">浏览器直接连工控机的 WebSocket。写工控机的 IP 或主机名，别写 localhost：别的设备打开这张图纸时连不上。</p>
      <label class="row">
        <span>推送频率</span>
        <n-input-number v-model:value="form.hz" :min="1" :precision="0" :show-button="false" size="small" placeholder="工控机默认">
          <template #suffix>Hz</template>
        </n-input-number>
      </label>
      <p v-if="error.hz" class="bad">{{ error.hz }}</p>
      <p class="tip">留空 = 用工控机的默认频率。手机可以填低一点（比如 20），省电也省流量。它实际是地址上的 ?hz= 参数。</p>

      <div class="pts-head">
        <strong>数据点</strong>
        <small>报文里的字段名。图元的"数据点绑定"从这里选。</small>
        <n-button size="tiny" secondary @click="fillDemo">填入 demo 的 27 个信号</n-button>
      </div>
      <div class="pts">
        <div v-for="(p, i) in form.dataPoints" :key="i" class="pt">
          <n-input v-model:value="p.key" size="small" placeholder="key" />
          <n-input v-model:value="p.name" size="small" placeholder="名称" />
          <n-select v-model:value="p.type" :options="TYPES" size="small" />
          <n-button size="tiny" quaternary title="删掉这个数据点" @click="form.dataPoints.splice(i, 1)">✕</n-button>
        </div>
        <p v-if="!form.dataPoints.length" class="tip">还没有数据点。点"填入 demo 的 27 个信号"，或者自己加。</p>
      </div>
      <p v-if="error.points" class="bad">{{ error.points }}</p>
      <n-button size="small" dashed @click="addPoint">加一个数据点</n-button>
    </div>

    <template #footer>
      <div class="ds-foot">
        <span class="tip">确定之后回到运行模式，会按新的数据源重新连接。保存图纸时数据源一并存到工控机。</span>
        <n-button size="small" @click="emit('update:show', false)">取消</n-button>
        <n-button size="small" type="primary" @click="ok">确定</n-button>
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
.ds-dialog {
  width: min(760px, calc(100vw - 48px));
}
.ds {
  color: var(--text);
  font: 500 13px/1.5 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 10px 0 2px;
}
.row > span {
  width: 64px;
  flex-shrink: 0;
  text-align: right;
  color: var(--dim);
}
.tip {
  margin: 4px 0 0 74px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dim);
}
.bad {
  margin: 4px 0 0 74px;
  font-size: 12px;
  color: #ff8a8a;
}
.pts-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 18px 0 8px;
}
.pts-head strong {
  font-size: 14px;
}
.pts-head small {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--dim);
}
/* 数据点多的时候表头不动，列表自己滚 */
.pts {
  max-height: min(320px, 38vh);
  overflow-y: auto;
  margin-bottom: 10px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid rgba(120, 190, 255, 0.16);
}
.pt {
  display: grid;
  grid-template-columns: 150px 1fr 110px 28px;
  gap: 6px;
  margin: 2px 0;
}
.ds-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.ds-foot .tip {
  flex: 1;
  margin: 0;
}
</style>
