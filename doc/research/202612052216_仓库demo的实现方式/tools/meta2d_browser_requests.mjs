// 浏览器取的文件是不是都来自页面自己的服务器：读上一轮实测的请求日志（附件目录里的 load_requests.jsonl），再扫描 web/dist 里像网址的字符串。用法见下一行。
// Do the browser's requests all come from the page's own server? Reads the request log of the earlier measurement
// (load_requests.jsonl in the attachment folder) and scans web/dist for strings that look like URLs.
// Usage: node meta2d_browser_requests.mjs <repo> <attachmentFolder> <outDir>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [repo, attach, outDir] = process.argv.slice(2);
const o = [];
const p = (...a) => o.push(a.join(' '));
const rows = readFileSync(join(attach, 'load_requests.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
p(`request log: ${rows.length} requests, ${rows.reduce((s, r) => s + r.bytes, 0)} bytes (load_requests.jsonl, measured 2026-12-05 with a static server + headless Edge)`);
p(`requests written as an absolute URL (http:// or https://): ${rows.filter((r) => /^[a-z]+:\/\//i.test(r.path)).length}`);
const groups = {};
for (const r of rows) {
  const seg = r.path.split('?')[0].split('/').filter(Boolean);
  const key = seg[0] === 'assets' ? '/assets/*' : seg[0] === 'pens' ? '/pens/*' : seg.length ? `/${seg[0]}` : '/';
  groups[key] = groups[key] || { n: 0, bytes: 0 };
  groups[key].n++;
  groups[key].bytes += r.bytes;
}
for (const [k, v] of Object.entries(groups).sort((a, b) => b[1].bytes - a[1].bytes)) p(`  ${k.padEnd(12)} ${String(v.n).padStart(3)} requests ${String(v.bytes).padStart(9)} bytes`);

p('');
p('strings that look like URLs inside web/dist (index.html, assets/*.js, assets/*.css):');
const dist = join(repo, 'web', 'dist');
const files = [join(dist, 'index.html'), ...readdirSync(join(dist, 'assets')).map((f) => join(dist, 'assets', f))];
const hits = new Map();
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/https?:\/\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]+/g)) {
    const h = hits.get(m[0]) || { count: 0, files: new Set(), context: '' };
    h.count++;
    h.files.add(f.split('\\').join('/').split('/').pop());
    if (!h.context) h.context = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 40).replace(/\s+/g, ' ');
    hits.set(m[0], h);
  }
}
for (const [url, h] of [...hits].sort((a, b) => b[1].count - a[1].count)) p(`  ${String(h.count).padStart(2)}x ${url}   in ${[...h.files].join(', ')}`);
p('');
p('first context of each non-namespace URL:');
for (const [url, h] of hits) if (!/w3\.org|localhost\/$/.test(url)) p(`  ${url}: …${h.context}…`);
p('');
p(`web/dist total: ${files.reduce((s, f) => s + statSync(f).size, 0)} bytes in index.html + assets; built ${statSync(join(dist, 'index.html')).mtime.toISOString()}`);
writeFileSync(join(outDir, 'meta2d_browser_requests.txt'), `${o.join('\n')}\n`);
console.log(o.join('\n'));
