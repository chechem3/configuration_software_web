<script setup lang="ts">
// 图元库：列着能放进图纸的图元。点一下加到画布中央；或者拖到画布上，落在哪儿就放哪儿。
//
import { LIBRARY, PEN_MIME, type LibraryItem } from './catalog';

const emit = defineEmits<{ add: [item: LibraryItem] }>();

function onDragStart(e: DragEvent, item: LibraryItem) {
  if (!e.dataTransfer) return;
  e.dataTransfer.setData(PEN_MIME, JSON.stringify(item));
  e.dataTransfer.effectAllowed = 'copy';
}
</script>

<template>
  <aside class="lib" aria-label="图元库">
    <h3>图元库</h3>
    <p class="tip">点一下加到画布中间，或者拖到画布上。</p>
    <section v-for="g in LIBRARY" :key="g.group">
      <h4>{{ g.group }}</h4>
      <div class="grid">
        <button
          v-for="it in g.items"
          :key="it.label"
          class="item"
          draggable="true"
          :title="`${it.label}（${it.width} × ${it.height}）`"
          :aria-label="`添加${it.label}`"
          @click="emit('add', it)"
          @dragstart="onDragStart($event, it)"
        >
          <i class="glyph" :data-shape="it.type"></i>
          <span>{{ it.label }}</span>
        </button>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.lib {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: var(--panel-left);
  overflow-y: auto;
  padding: 54px 12px 12px;
  pointer-events: auto;
  background: rgba(2, 5, 12, 0.9);
  border-right: 1px solid rgba(120, 190, 255, 0.16);
  color: var(--text);
}
h3 {
  margin: 0 0 4px;
  font-size: 15px;
  letter-spacing: 1px;
}
.tip {
  margin: 0 0 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dim);
}
h4 {
  margin: 14px 2px 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 1px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 7px 8px;
  border-radius: 10px;
  border: 1px solid rgba(120, 190, 255, 0.18);
  background: rgba(233, 242, 255, 0.03);
  color: var(--text);
  font: 500 13px/1.2 'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
  text-align: left;
  cursor: grab;
  transition: border-color 0.15s, background 0.15s;
}
.item:hover {
  border-color: rgba(56, 225, 255, 0.6);
  background: rgba(56, 225, 255, 0.08);
}
.item:active {
  cursor: grabbing;
}
.item span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 每个图元一个小示意图：形状按类型画个轮廓，数据控件用一个亮点 */
.glyph {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  box-sizing: border-box;
  border: 1.5px solid var(--cyan);
  background: rgba(56, 225, 255, 0.12);
}
.glyph[data-shape='circle'],
.glyph[data-shape='pentagram'],
.glyph[data-shape='diamond'],
.glyph[data-shape='triangle'] {
  border-radius: 50%;
}
.glyph[data-shape='triangle'] {
  border-radius: 0;
  clip-path: polygon(50% 0, 100% 100%, 0 100%);
}
.glyph[data-shape='diamond'] {
  border-radius: 0;
  clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
}
.glyph[data-shape='leftArrow'],
.glyph[data-shape='rightArrow'],
.glyph[data-shape='twowayArrow'] {
  border-radius: 0;
  clip-path: polygon(0 50%, 30% 0, 30% 35%, 100% 35%, 100% 65%, 30% 65%, 30% 100%);
}
.glyph[data-shape='rectangle'] {
  border-radius: 5px;
}
/* 数据控件（public/pens 里的自定义图元） */
.glyph[data-shape='statTile'],
.glyph[data-shape='hBar'],
.glyph[data-shape='arcGauge'],
.glyph[data-shape='heatBar'],
.glyph[data-shape='rpmStrip'],
.glyph[data-shape='pedalBars'],
.glyph[data-shape='carTop'],
.glyph[data-shape='ggDiagram'],
.glyph[data-shape='traceChart'],
.glyph[data-shape='glassPanel'] {
  border-color: var(--lime);
  background: radial-gradient(circle at 50% 50%, var(--lime) 0 3px, rgba(182, 255, 60, 0.14) 4px);
}
.glyph[data-shape='glassPanel'] {
  border-color: var(--dim);
  background: none;
}
</style>
