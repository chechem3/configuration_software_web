<script setup lang="ts">
// 图层列表：按图层从上到下列出图纸上的图元。点一行选中；可以调上下顺序、显示/隐藏、锁定。
// 背景和传感器是图纸自带的系统图元，单独放在最下面，只看不动。
//
import { computed, ref } from 'vue';
import { NButton } from 'naive-ui';
import { meta2d } from '../runtime/canvas';
import { isSystemPen } from '../drawings/envelope';
import { labelOf, penLabel } from './catalog';

const props = defineProps<{ version: number }>();

interface Row {
  id: string;
  name: string;
  type: string;
  shown: boolean;
  locked: boolean;
  active: boolean;
}
/** 把画布上的图元抄成一份列表（引擎里的对象不进响应式数据） */
function readRows(): Row[] {
  const active = new Set(meta2d.activePens.map((p) => p.id));
  return Array.from(meta2d.penMap.values())
    .filter((p) => !p.parentId)
    .sort((a, b) => (b.index ?? 0) - (a.index ?? 0))
    .map((p) => ({ id: p.id ?? '', name: penLabel(p), type: labelOf(String(p.type)), shown: p.visible !== false, locked: !!p.locked, active: active.has(p.id) }));
}
// 引擎里的变化不是响应式的：编辑器每看到一次变化就把 version 加一，这里重读
const rows = computed<Row[]>(() => {
  void props.version;
  return readRows();
});
const layers = computed(() => rows.value.filter((r) => !isSystemPen(r.id)));
const system = computed(() => rows.value.filter((r) => isSystemPen(r.id)));
const hasSelection = computed(() => {
  void props.version;
  return meta2d.activePens.length > 0;
});

const select = (id: string) => {
  const pen = meta2d.penMap.get(id);
  if (pen) meta2d.active([pen]);
};
/** 显示/隐藏、锁定/解锁：直接改图元的属性（进撤销栈）。被隐藏或锁住的图元在画布上点不到，只能在这里改回来 */
const flip = (row: Row, key: 'visible' | 'locked') => meta2d.setValue({ id: row.id, [key]: key === 'visible' ? !row.shown : !row.locked } as any, { render: true, record: true });

const showSystem = ref(false);
</script>

<template>
  <section class="layers" aria-label="图层列表">
    <h3>
      图层
      <span v-if="hasSelection" class="ops">
        <n-button size="tiny" quaternary title="上移一层" @click="meta2d.moveLayer(true)">上移</n-button>
        <n-button size="tiny" quaternary title="下移一层" @click="meta2d.moveLayer(false)">下移</n-button>
        <n-button size="tiny" quaternary title="移到最上面" @click="meta2d.toFrontOrBack(true)">置顶</n-button>
        <n-button size="tiny" quaternary title="移到最下面" @click="meta2d.toFrontOrBack(false)">置底</n-button>
      </span>
    </h3>
    <div class="list">
      <div v-for="row in layers" :key="row.id" class="row" :class="{ on: row.active, off: !row.shown }" :title="`${row.name}（${row.type}）`" @click="select(row.id)">
        <span class="name">{{ row.name }}</span>
        <small>{{ row.type }}</small>
        <button class="icon" :class="{ lit: !row.shown }" :title="row.shown ? '隐藏' : '显示'" @click.stop="flip(row, 'visible')">{{ row.shown ? '显示' : '隐藏' }}</button>
        <button class="icon" :class="{ lit: row.locked }" :title="row.locked ? '解锁（锁住的图元在画布上点不到）' : '锁定'" @click.stop="flip(row, 'locked')">{{ row.locked ? '已锁' : '锁定' }}</button>
      </div>
      <p v-if="!layers.length" class="hint">这张图纸还没有图元，从图元库里加。</p>
    </div>
    <button class="sys" @click="showSystem = !showSystem">系统图元（背景和传感器，不可改）{{ showSystem ? '▲' : '▼' }}</button>
    <p v-if="showSystem" class="hint syslist">{{ system.map((r) => r.name).join('、') }}</p>
  </section>
</template>

<style scoped>
.layers {
  flex-shrink: 0;
  height: 38%;
  display: flex;
  flex-direction: column;
  padding: 8px 10px 10px;
  border-top: 1px solid rgba(120, 190, 255, 0.16);
  color: var(--text);
  font: 500 13px/1.5 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
}
h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 6px;
  font-size: 15px;
  letter-spacing: 1px;
}
.ops {
  display: flex;
  gap: 2px;
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 8px;
  cursor: default;
}
.row:hover {
  background: rgba(120, 190, 255, 0.08);
}
.row.on {
  background: rgba(56, 225, 255, 0.12);
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row.off .name {
  color: var(--dim);
  text-decoration: line-through;
}
small {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--dim);
}
.icon {
  flex-shrink: 0;
  appearance: none;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dim);
  font: 500 11px/1.4 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
}
.icon:hover {
  border-color: rgba(120, 190, 255, 0.5);
  color: var(--text);
}
.icon.lit {
  color: var(--cyan);
  border-color: rgba(56, 225, 255, 0.45);
}
.sys {
  margin-top: 6px;
  padding: 2px 0;
  appearance: none;
  border: 0;
  background: none;
  color: var(--dim);
  font: 500 11px/1.5 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  cursor: pointer;
  text-align: left;
}
.sys:hover {
  color: var(--text);
}
.hint {
  margin: 4px 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dim);
}
.syslist {
  max-height: 64px;
  overflow-y: auto;
}
</style>
