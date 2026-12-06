// 做一次与 npm run build 相同的生产构建，但带上 source map 并输出到临时目录（不动 web/dist），再按 chunk 列出各有哪些源文件。用法见下一行。
// Where does the engine end up in the production build?
// 1) Runs the same build as "npm run build" (vite build) but with source maps, writing the output to <tmpOut>/dist.
//    The repo is only read: web/dist is not touched.
// 2) Reads the source maps and lists, per output chunk, which source files went into it.
// Usage: node build_sourcemap.mjs <repo> <tmpOut>
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, tmpOut] = process.argv.slice(2);
const web = join(repo, 'web');
const out = join(tmpOut, 'dist');
const vite = await import(pathToFileURL(join(repo, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const t0 = Date.now();
// configLoader 'runner' loads vite.config.ts without writing a temporary bundle into the repo
await vite.build({ root: web, configLoader: 'runner', build: { outDir: out, emptyOutDir: true, sourcemap: true }, logLevel: 'warn' });
const buildMs = Date.now() - t0;

const kb = (n) => `${(n / 1024).toFixed(2)} KB`;
const classify = (s) => {
  if (s.includes('node_modules/@meta2d/core/src/')) return 'engine';
  if (s.includes('node_modules/')) return 'other dependency';
  if (/\.(ts|css)$/.test(s) && !s.includes('node_modules/')) return 'app';
  return 'build helper';
};
const pkgOf = (s) => (s.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/) || [])[1] || s;

const assetsDir = join(out, 'assets');
const maps = readdirSync(assetsDir).filter((f) => f.endsWith('.js.map')).sort((a, b) => a.localeCompare(b));
const lines = [];
const p = (...a) => lines.push(a.join(' '));
const engineFilesInBundle = new Set();
const packages = new Map();
p(`vite ${vite.version}; build took ${buildMs} ms; output written to ${out}`);
p('per output chunk (from the .js.map next to it):');
const rows = [];
for (const m of maps) {
  const js = m.replace(/\.map$/, '');
  const map = JSON.parse(readFileSync(join(assetsDir, m), 'utf8'));
  const jsBytes = statSync(join(assetsDir, js)).size;
  const by = {};
  const engineDirs = {};
  for (const s of map.sources) {
    const c = classify(s);
    by[c] = (by[c] || 0) + 1;
    if (c === 'engine') {
      engineFilesInBundle.add(s.split('node_modules/@meta2d/core/')[1]);
      const d = s.split('node_modules/@meta2d/core/src/')[1].split('/').slice(0, 2).join('/');
      engineDirs[d] = (engineDirs[d] || 0) + 1;
    }
    if (c === 'other dependency') packages.set(pkgOf(s), (packages.get(pkgOf(s)) || 0) + 1);
  }
  rows.push({ chunk: js, bytes: jsBytes, counts: by, engineDirs, sources: map.sources.length });
  p(`  ${js}  ${kb(jsBytes)}  ${map.sources.length} source files: ${JSON.stringify(by)}`);
  p(`      engine folders (files): ${JSON.stringify(engineDirs)}`);
}
const total = rows.reduce((s, r) => s + r.bytes, 0);
p(`6 JS chunks together: ${kb(total)} (the entry chunk holds the page code and the engine's main-thread part)`);
const ENGINE_DIR = join(repo, 'node_modules', '@meta2d', 'core') + '/';
const relOf = (fp) => fp.split('\\').join('/').split('node_modules/@meta2d/core/')[1];
const allEngineJs = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const fp = join(d, f);
    if (statSync(fp).isDirectory()) walk(fp);
    else if (f.endsWith('.js')) allEngineJs.push(relOf(fp));
  }
};
walk(join(repo, 'node_modules', '@meta2d', 'core'));
p(`engine .js files on disk: ${allEngineJs.length}; of these in the bundle: ${[...engineFilesInBundle].filter((f) => allEngineJs.includes(f)).length}`);
const notIn = allEngineJs.filter((f) => !engineFilesInBundle.has(f));
p(`not in any chunk (${notIn.length}): ${notIn.slice(0, 40).join(', ')}${notIn.length > 40 ? ' …' : ''}`);
p(`other dependency packages in the chunks (files): ${JSON.stringify(Object.fromEntries([...packages].sort()))}`);
const entry = readFileSync(join(out, 'index.html'), 'utf8');
p(`index.html script tags: ${(entry.match(/<script[^>]*>/g) || []).join(' | ')}`);

writeFileSync(join(tmpOut, 'build_sourcemap.txt'), `${lines.join('\n')}\n`);
writeFileSync(join(tmpOut, 'build_sourcemap.json'), `${JSON.stringify({ buildMs, rows, packages: Object.fromEntries(packages), engineInBundle: [...engineFilesInBundle].sort(), engineNotInBundle: notIn }, null, 2)}\n`);
console.log(lines.join('\n'));
