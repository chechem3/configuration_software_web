// 图元清单分析（只读仓库）：把 web/src 里的页面代码打包后在 Node 里执行，按 main.ts 的 buildPage 拼出四张图纸并统计构成。
// 用法：node inventory.mjs <仓库根目录> <输出目录>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, outDir] = process.argv.slice(2);
const esbuild = createRequire(join(repo, 'package.json'))('esbuild');
const src = join(repo, 'web', 'src').replace(/\\/g, '/');
const entry = join(outDir, 'entry.ts');

writeFileSync(
  entry,
  [
    `export { cockpit } from '${src}/views/cockpit';`,
    `export { wheels } from '${src}/views/wheels';`,
    `export { trends } from '${src}/views/trends';`,
    `export { gg } from '${src}/views/gg';`,
    `export { header, footer, sensors, TABS } from '${src}/views/chrome';`,
    `export { DATA_POINTS, HISTORY_KEYS } from '${src}/signals';`,
    `export { PAGE_W, PAGE_H } from '${src}/theme';`,
    '',
  ].join('\n'),
);
const bundle = join(outDir, 'views.bundle.mjs');
await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'silent' });
const m = await import(pathToFileURL(bundle).href);

// 与 web/public/pens/index.js 的 penDefines 一一对应（11 种自定义图元）
const CUSTOM_TYPES = ['backdrop', 'glassPanel', 'arcGauge', 'pedalBars', 'carTop', 'ggDiagram', 'traceChart', 'rpmStrip', 'heatBar', 'statTile', 'hBar'];
const VIEWS = ['cockpit', 'wheels', 'trends', 'gg'];
const TAB_LABEL = Object.fromEntries(m.TABS.map((t) => [t.key, t.label]));

// 同 web/src/main.ts 的 buildPage：背景 + 页头 + 页脚 + 传感器 + 页面内容
const buildPage = (view) => [
  { id: 'backdrop', type: 'backdrop', x: 0, y: 0, width: m.PAGE_W, height: m.PAGE_H },
  ...m.header(view),
  ...m.footer(),
  ...m.sensors(),
  ...m[view](),
];

function analyze(view) {
  const pens = buildPage(view);
  const byType = {};
  const bound = [];
  const triggered = [];
  const withEvents = [];
  let locked = 0;
  let dup = 0;
  const ids = new Set();
  for (const p of pens) {
    if (ids.has(p.id)) dup++;
    ids.add(p.id);
    byType[p.type] = (byType[p.type] || 0) + 1;
    const props = Array.isArray(p.properties) ? p.properties : [];
    const keys = props.filter((x) => x?.bind?.id).map((x) => `${x.key}←${x.bind.id}`);
    if (keys.length) bound.push({ id: p.id, type: p.type, bindings: keys });
    if (p.triggers?.length) triggered.push({ id: p.id, count: p.triggers.length });
    if (p.events?.length) withEvents.push({ id: p.id, emit: p.events[0]?.actions?.map((a) => a?.payload?.value).filter(Boolean) });
    if (p.locked) locked++;
  }
  const boundPoints = new Set(bound.flatMap((b) => b.bindings.map((k) => k.split('←')[1])));
  return { view, label: TAB_LABEL[view], total: pens.length, dup, byType, bound, boundPoints: [...boundPoints].sort(), triggered, withEvents, locked };
}

const results = VIEWS.map(analyze);
const allPoints = m.DATA_POINTS.map((d) => d.key);
const sum = (byType, list) => list.reduce((n, t) => n + (byType[t] || 0), 0);

const lines = [];
lines.push('# 图元清单（inventory.mjs 生成）', '');
lines.push(`图纸逻辑尺寸 ${m.PAGE_W}×${m.PAGE_H}；每张图纸 = 背景 + 页头 + 页脚 + 27 个传感器 + 页面内容（同 main.ts 的 buildPage）。`, '');
lines.push('| 页面 | 图元总数 | 内置形状 | 自定义图元 | 绑定数据点的图元 | 用到的数据点 | 触发器 | 点击事件 | 重复 id |');
lines.push('|---|---|---|---|---|---|---|---|---|');
for (const r of results) {
  lines.push(`| ${r.label}（${r.view}） | ${r.total} | ${sum(r.byType, Object.keys(r.byType).filter((t) => !CUSTOM_TYPES.includes(t)))} | ${sum(r.byType, CUSTOM_TYPES)} | ${r.bound.length} | ${r.boundPoints.length} | ${r.triggered.length} | ${r.withEvents.length} | ${r.dup} |`);
}
for (const r of results) {
  lines.push('', `## ${r.label}（${r.view}）`, '', '按类型：');
  for (const [t, n] of Object.entries(r.byType).sort((a, b) => b[1] - a[1])) lines.push(`- ${t}：${n}${CUSTOM_TYPES.includes(t) ? '（自定义）' : ''}`);
  lines.push('', '绑定关系（图元 id（类型）：属性←数据点）：');
  for (const b of r.bound) lines.push(`- ${b.id}（${b.type}）：${b.bindings.join('，')}`);
  const unused = allPoints.filter((k) => !r.boundPoints.includes(k));
  lines.push('', `没有被这张图纸的图元绑定、因此不会被分发的数据点：${unused.length ? unused.join('，') : '无'}`);
  if (r.triggered.length) lines.push('', `带触发器的图元：${r.triggered.map((t) => `${t.id}（${t.count} 个）`).join('，')}`);
  if (r.withEvents.length) lines.push('', `带点击事件的图元：${r.withEvents.map((t) => `${t.id} → ${t.emit.join('/')}`).join('，')}`);
}
lines.push('', '## 数据点表（signals.ts）', '', '| key | 名称 | 类型 |', '|---|---|---|');
for (const d of m.DATA_POINTS) lines.push(`| ${d.key} | ${d.name} | ${d.type} |`);
lines.push('', `主线程留历史曲线的信号（HISTORY_KEYS）：${m.HISTORY_KEYS.join('，')}`);

writeFileSync(join(outDir, 'pen_inventory.md'), lines.join('\n') + '\n');
writeFileSync(join(outDir, 'pen_inventory.json'), JSON.stringify({ pageSize: [m.PAGE_W, m.PAGE_H], dataPoints: m.DATA_POINTS, historyKeys: m.HISTORY_KEYS, views: results }, null, 2));
console.log(lines.slice(0, 9).join('\n'));
