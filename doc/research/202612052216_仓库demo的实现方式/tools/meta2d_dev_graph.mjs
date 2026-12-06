// 开发模式（npm run dev）下引擎怎么到浏览器：在进程内启动项目自己的 Vite 开发服务器（依赖缓存改到临时目录），把入口模块及其全部 import（含 4 个线程入口）转换一遍，按来源计数。用法见下一行。
// How does the engine reach the browser in dev mode ("npm run dev")?
// Starts the project's own Vite dev server in-process, with its dependency cache redirected to <tmpOut>/vite-cache
// (so nothing is written under the repo), transforms the page's entry module and everything it imports
// (including the four worker entries the engine creates by URL), and counts the modules by origin.
// The same list is what a browser requests one by one. Usage: node dev_graph.mjs <repo> <tmpOut>
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const [repo, tmpOut] = process.argv.slice(2);
const web = join(repo, 'web');
const cacheDir = join(tmpOut, 'vite-cache');
const vite = await import(pathToFileURL(join(repo, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
// configLoader 'runner' loads vite.config.ts without writing a temporary bundle into the repo
const server = await vite.createServer({
  root: web,
  configFile: join(web, 'vite.config.ts'),
  configLoader: 'runner',
  cacheDir,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
});
await server.listen();
const port = server.httpServer.address().port;

const classify = (u) => {
  const path = u.split('?')[0];
  const qs = u.includes('?') ? u.slice(u.indexOf('?')) : '';
  if (qs.includes('worker_file')) return 'engine worker entry';
  if (u === '/@vite/client') return 'Vite dev client';
  if (u.startsWith('/src/')) return 'app source (/src/**)';
  if (path.includes('node_modules/@meta2d/core/')) return 'engine source file';
  if (path.includes('/deps/')) return 'pre-bundled dependency';
  if (path.includes('node_modules/')) return 'dependency, not pre-bundled';
  return 'other';
};
const pkgOf = (u) => (u.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/) || [])[1] ?? (u.match(/deps\/((?:@[^_]+(?:___)?[^/]+)?)\.js/) || [])[1] ?? '?';

async function crawl() {
  const seen = new Map();
  const queue = ['/src/main.ts', '/@vite/client'];
  while (queue.length) {
    const u = queue.shift();
    const key = u.replace(/([?&])t=\d+/, '').replace(/([?&])v=[0-9a-f]+/, '');
    if (seen.has(key)) continue;
    seen.set(key, { url: key, bytes: 0 });
    try {
      const m = await server.transformRequest(u);
      seen.get(key).bytes = m?.code?.length ?? 0;
      for (const hit of (m?.code ?? '').matchAll(/["']([^"'\n]*worker_file[^"'\n]*)["']/g)) queue.push(hit[1]);
      const mod = (await server.moduleGraph.getModuleByUrl(u).catch(() => null)) ?? (await server.moduleGraph.getModuleByUrl(u.split('?')[0]).catch(() => null));
      for (const dep of mod?.importedModules ?? []) queue.push(dep.url);
      if (u.includes('@meta2d/core/index.js')) seen.get(key).imports = mod ? mod.importedModules.size : -1;
    } catch (e) {
      seen.get(key).error = String(e.message).slice(0, 120);
    }
  }
  return seen;
}
await crawl(); // first pass lets Vite discover and pre-bundle the engine's dependencies
for (let i = 0; i < 40 && server.depsOptimizer?.isOptimizedDepProcessing?.(); i++) await sleep(250);
await sleep(1500);
const seen = await crawl();

const by = {};
for (const m of seen.values()) {
  const c = classify(m.url);
  by[c] = by[c] || { modules: 0, bytes: 0, packages: new Set() };
  by[c].modules++;
  by[c].bytes += m.bytes;
  if (c !== 'app source (/src/**)' && c !== 'engine source file' && c !== 'engine worker entry') by[c].packages.add(pkgOf(m.url));
}
const total = [...seen.values()].reduce((a, m) => ({ modules: a.modules + 1, bytes: a.bytes + m.bytes }), { modules: 0, bytes: 0 });
const htmlServed = await (await fetch(`http://127.0.0.1:${port}/`)).text();
const cssServed = await fetch(`http://127.0.0.1:${port}/src/style.css?direct`).catch(() => null);
const out = [];
const p = (...a) => out.push(a.join(' '));
p(`vite ${vite.version} dev server started from the project's own vite.config.ts, cache redirected to ${cacheDir}, listening on 127.0.0.1:${port}`);
p(`modules the browser requests for the entry page, the Vite client and the 4 engine workers: ${total.modules}, ${(total.bytes / 1024).toFixed(2)} KB of transformed code (as served, uncompressed)`);
for (const [c, v] of Object.entries(by).sort((a, b) => b[1].bytes - a[1].bytes)) {
  p(`  ${c.padEnd(28)} ${String(v.modules).padStart(4)} modules  ${(v.bytes / 1024).toFixed(2).padStart(9)} KB${v.packages?.size ? `   packages: ${[...v.packages].sort().join(', ')}` : ''}`);
}
const engine = [...seen.values()].filter((m) => classify(m.url) === 'engine source file' || classify(m.url) === 'engine worker entry');
const byExt = {};
for (const m of engine) {
  const path = m.url.split('?')[0];
  const e = path.endsWith('.js') ? '.js' : path.endsWith('package.json') ? 'package.json' : 'other';
  byExt[e] = (byExt[e] || 0) + 1;
}
p(`engine: ${engine.length} modules from the package are requested one by one (${JSON.stringify(byExt)}; the package ships 117 .js files), e.g. ${engine[0]?.url}`);
const workers = [...seen.values()].filter((m) => classify(m.url) === 'engine worker entry');
p(`worker entries as the browser asks for them: ${workers.map((w) => w.url).join('  |  ')}`);
const errors = [...seen.values()].filter((m) => m.error);
p(`modules that failed to transform: ${errors.length}${errors.length ? ` (${errors.slice(0, 3).map((e) => `${e.url}: ${e.error}`).join('; ')})` : ''}`);
const pre = existsSync(join(cacheDir, 'deps')) ? readdirSync(join(cacheDir, 'deps')).filter((f) => f.endsWith('.js')) : [];
p(`pre-bundled dependency files in the dev cache: ${pre.join(', ')}`);
p(`index.html as served over HTTP (${htmlServed.length} bytes): ${(htmlServed.match(/<script[^>]*src="[^"]*"[^>]*>/g) ?? []).join(' | ')}`);
p(`style sheet request: /src/style.css -> HTTP ${cssServed?.status} (${(await cssServed?.text())?.length ?? 0} bytes as served)`);
p(`not in this count: the 13 /pens/ files (loaded by dynamic import with a variable URL, served raw by the plugin in vite.config.ts) and the HMR websocket`);
writeFileSync(join(tmpOut, 'dev_graph.txt'), `${out.join('\n')}\n`);
writeFileSync(join(tmpOut, 'dev_graph.json'), `${JSON.stringify({ total, by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { ...v, packages: v.packages ? [...v.packages] : undefined }])), modules: [...seen.values()] }, null, 2)}\n`);
console.log(out.join('\n'));
await server.close();
process.exit(0);
