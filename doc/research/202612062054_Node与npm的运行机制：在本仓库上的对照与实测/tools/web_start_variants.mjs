// Ways to serve the built web page: through npm, with plain node, and without Vite at all.
// Starts each one, waits for HTTP 200, records the process chain, stops the whole tree. Read-only for the repo.
// Usage: node web_start_variants.mjs <repo> <workDir>
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [repo, workDir] = process.argv.slice(2);
const o = [];
const p = (...a) => o.push(a.join(' '));
const strip = (s) => s.replaceAll('\\', '/').replaceAll(repo.replaceAll('\\', '/'), '<仓库根>').trim();
const tree = (pid) => {
  const ps = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(workDir, 'process_tree.ps1'), String(pid)], { encoding: 'utf8' });
  return ps.stdout.trim().split('\n').filter(Boolean);
};
const snapshot = () => {
  try {
    return readdirSync(join(repo, 'web', 'node_modules')).sort().join(',');
  } catch {
    return '(不存在)';
  }
};
const before = snapshot();
p(`开始前 web/node_modules 下的内容: ${before}`);

const variants = [
  ['A 仓库根执行 npm start（根 scripts 转发给 web，web 的 start 是 vite preview）', repo, 'cmd.exe', ['/d', '/s', '/c', 'npm start'], 8080],
  ['B 在 web/ 里执行 node ../node_modules/vite/bin/vite.js preview', join(repo, 'web'), process.execPath, ['../node_modules/vite/bin/vite.js', 'preview'], 8080],
  ['C 在仓库根执行 node node_modules/vite/bin/vite.js preview web --config web/vite.config.ts', repo, process.execPath, ['node_modules/vite/bin/vite.js', 'preview', 'web', '--config', 'web/vite.config.ts'], 8080],
  ['D 在仓库根执行 node node_modules/vite/bin/vite.js preview（不带 web 和配置）', repo, process.execPath, ['node_modules/vite/bin/vite.js', 'preview'], 4173],
  ['E 在 web/dist 里执行 python -m http.server 8081（不用 Vite，只发静态文件）', join(repo, 'web', 'dist'), 'python', ['-m', 'http.server', '8081'], 8081],
];
for (const [label, cwd, cmd, args, port] of variants) {
  const t0 = Date.now();
  const child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  let status = null;
  let exited = false;
  child.on('exit', (code) => {
    exited = true;
    out += `\n(进程已退出，退出码 ${code})`;
  });
  let ms = null;
  for (let i = 0; i < 60 && status !== 200 && !exited; i++) {
    await sleep(250);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      status = r.status;
      if (r.ok) ms = Date.now() - t0;
    } catch {}
  }
  const lines = out.split('\n').map((l) => l.replace(/\u001b\[[0-9;]*m/g, '')).map((l) => l.trim()).filter(Boolean);
  p('');
  p(`=== ${label} ===`);
  p(`  监听 ${port} 端口并返回 200: ${status === 200 ? `是，用时 ${ms} ms` : '否'}`);
  const chain = exited ? [] : tree(child.pid);
  if (chain.length) {
    p('  进程链（缩进表示父子关系）:');
    for (const l of chain) p(`    ${strip(l)}`);
  }
  p('  输出（前 8 行）:');
  for (const l of lines.slice(0, 8)) p(`    ${strip(l).slice(0, 160)}`);
  spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  if (!exited) child.kill();
  await sleep(1500);
}
p('');
p(`结束后 web/node_modules 下的内容: ${snapshot()}`);
writeFileSync(join(workDir, 'web_start_variants.txt'), `${o.join('\n')}\n`);
console.log(o.join('\n'));
