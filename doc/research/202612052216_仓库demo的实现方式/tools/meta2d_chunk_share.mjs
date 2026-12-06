// 按 source map 的映射统计：每个 chunk 的代码有多少来自引擎、依赖包和页面代码。用法见下一行。
// How much of each production chunk comes from which origin?
// Reads the source maps of the build made by build_sourcemap.mjs and attributes the characters of the
// generated (minified) code to their sources, using the map's mappings. Usage: node chunk_share.mjs <tmpOut>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [tmpOut] = process.argv.slice(2);
const assetsDir = join(tmpOut, 'dist', 'assets');
const pkgOf = (s) => (s.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/) || [])[1] || s;
const classify = (s) => {
  if (s.includes('node_modules/@meta2d/core/')) return 'engine';
  if (s.includes('node_modules/')) return `dependency ${pkgOf(s)}`;
  if (/\.(ts|css)$/.test(s) && !s.includes('node_modules/')) return 'app';
  return 'helper';
};
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const decodeVlq = (str) => {
  const out = [];
  let shift = 0, value = 0;
  for (const ch of str) {
    const d = B64.indexOf(ch);
    const cont = d & 32;
    value += (d & 31) << shift;
    if (cont) {
      shift += 5;
    } else {
      const negate = value & 1;
      value >>= 1;
      out.push(negate ? -value : value);
      shift = 0;
      value = 0;
    }
  }
  return out;
};
// segments: [generatedColumn, sourceIndex, sourceLine, sourceColumn] with running deltas; generated lines split by ';'
// For each mapped segment, count the generated characters up to the next segment on the same line.
const shareByLength = (map, code) => {
  const by = {};
  const lines = map.mappings.split(';');
  const codeLines = code.split('\n');
  let src = 0;
  lines.forEach((line, li) => {
    const segs = [];
    let col = 0;
    for (const seg of line.split(',')) {
      if (!seg) continue;
      const f = decodeVlq(seg);
      col += f[0];
      if (f.length >= 4) src += f[1];
      segs.push({ col, src: f.length >= 4 ? src : -1 });
    }
    const len = (codeLines[li] ?? '').length;
    segs.forEach((s, i) => {
      const end = i + 1 < segs.length ? segs[i + 1].col : len;
      const sname = s.src >= 0 ? map.sources[s.src] : null;
      const c = sname ? classify(sname) : 'unattributed';
      by[c] = (by[c] || 0) + Math.max(0, end - s.col);
    });
  });
  return by;
};
const out = [];
const p = (...a) => out.push(a.join(' '));
const res = {};
for (const m of readdirSync(assetsDir).filter((f) => f.endsWith('.js.map')).sort()) {
  const map = JSON.parse(readFileSync(join(assetsDir, m), 'utf8'));
  const code = readFileSync(join(assetsDir, m.replace(/\.map$/, '')), 'utf8');
  const by = shareByLength(map, code);
  const total = Object.values(by).reduce((a, b) => a + b, 0);
  const entry = code.includes('le5le-meta2d') && code.includes('Meta2d.js ');
  p(`${m.replace(/\.map$/, '')} (${(code.length / 1024).toFixed(2)} KB of code)${entry ? '  <- entry chunk' : ''}`);
  for (const [c, n] of Object.entries(by).sort((a, b) => b[1] - a[1])) p(`    ${c.padEnd(12)} ${((n / total) * 100).toFixed(1).padStart(5)} %  (${(n / 1024).toFixed(2)} KB)`);
  res[m] = { bytes: code.length, share: by };
}
writeFileSync(join(tmpOut, 'chunk_share.txt'), `${out.join('\n')}\n`);
writeFileSync(join(tmpOut, 'chunk_share.json'), `${JSON.stringify(res, null, 2)}\n`);
console.log(out.join('\n'));
