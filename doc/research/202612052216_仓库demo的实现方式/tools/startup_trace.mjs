// 按"人在终端里敲 npm run simulate"的方式启动模拟器：记录进程链、各进程的创建时刻、端口何时可连，再按 PID 收掉整条链。对仓库只读。用法见下一行。
// Start the simulator the way a person does ("npm run simulate" typed into a shell, or directly with node),
// record how the process chain comes up and when the port answers, then stop every process of the chain.
// Read-only for the repo: scripts and outputs live in the temp folder given as <outDir>.
//
// Usage: node trace_run.mjs <repo> <outDir> <label> [--hook] [--direct] [--shell=cmd|bash] [--ports=8765,18765] [-- <args after "npm run simulate">]
//   --direct          node simulator/index.mjs, no shell, no npm
//   --shell=cmd|bash  which shell stands in for the terminal (default bash = Git Bash)
//   --hook            preload hook.mjs into every node process through NODE_OPTIONS
//   --raw=<text>      text appended verbatim after "npm run simulate" (to try argument forms without "--")
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const extra = sep >= 0 ? argv.slice(sep + 1) : [];
const own = sep >= 0 ? argv.slice(0, sep) : argv;
const pos = own.filter((a) => !a.startsWith('--'));
const flag = (name) => own.find((a) => a.startsWith(`${name}=`));
const flags = new Set(own.filter((a) => a.startsWith('--') && !a.includes('=')));
const [repo, outDir, label] = pos;
if (!repo || !outDir || !label) {
  console.error('usage: node trace_run.mjs <repo> <outDir> <label> [--hook] [--direct] [--shell=cmd|bash] [--ports=8765,18765] [-- <args>]');
  process.exit(2);
}
const hook = flags.has('--hook');
const direct = flags.has('--direct');
const shellName = flag('--shell') ? flag('--shell').split('=')[1] : 'bash';
const ports = (flag('--ports') ? flag('--ports').split('=')[1] : '8765').split(',').map(Number);
const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

const ps = (args) =>
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'startup_process_tree.ps1'), ...args], { encoding: 'utf8' });
const psJson = (args) => {
  const t = Date.now();
  const r = ps(args);
  try {
    return { ...JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1)), powershellMs: Date.now() - t };
  } catch (e) {
    return { error: `${e.message}: ${String(r.stdout).slice(0, 300)} ${String(r.stderr).slice(0, 300)}`, powershellMs: Date.now() - t, subtree: [], chain: [] };
  }
};
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);

function canConnect(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    let done = false;
    const end = (ok) => {
      if (done) return;
      done = true;
      s.destroy();
      resolve(ok);
    };
    s.setTimeout(1000, () => end(false));
    s.on('connect', () => end(true));
    s.on('error', () => end(false));
  });
}

const before = psJson(['-CheckOnly']);
if ((before.simulators ?? 0) > 0 || (before.npmRunSimulate ?? 0) > 0) {
  console.error(`a simulator or "npm run simulate" process already exists (${JSON.stringify(before)}), not running ${label}`);
  process.exit(4);
}
for (const p of ports) {
  if (await canConnect(p)) {
    console.error(`port ${p} is already in use, not running ${label}`);
    process.exit(3);
  }
}

const stdoutPath = path.join(outDir, `${label}.stdout.txt`);
const stderrPath = path.join(outDir, `${label}.stderr.txt`);
const out = openSync(stdoutPath, 'w');
const err = openSync(stderrPath, 'w');
const env = { ...process.env };
let traceFile = null;
if (hook) {
  traceFile = path.join(outDir, `${label}.hook.jsonl`);
  writeFileSync(traceFile, '');
  env.NODE_OPTIONS = `--import=${pathToFileURL(path.join(here, 'startup_hook.mjs')).href}`;
  env.GSW_TRACE_OUT = traceFile;
  env.GSW_REPO_URL = pathToFileURL(repo + path.sep).href;
}

let child;
let launcher;
const extraText = extra.map((a) => (/^[A-Za-z0-9_./:\\=-]+$/.test(a) ? a : JSON.stringify(a))).join(' ');
if (direct) {
  const entry = path.join(repo, 'simulator', 'index.mjs');
  const tSpawn = Date.now();
  child = spawn(process.execPath, [entry, ...extra], { cwd: repo, env, stdio: ['ignore', out, err], windowsHide: true });
  launcher = { kind: 'node (no shell)', cmdline: `${process.execPath} simulator/index.mjs${extraText ? ` ${extraText}` : ''}`, tSpawn };
} else if (shellName === 'cmd') {
  const raw = flag('--raw') ? ` ${flag('--raw').slice('--raw='.length)}` : '';
  const script = `npm run simulate${extraText ? ` -- ${extraText}` : ''}${raw}`;
  const tSpawn = Date.now();
  child = spawn('cmd.exe', ['/d', '/s', '/c', script], { cwd: repo, env, stdio: ['ignore', out, err], windowsHide: true });
  launcher = { kind: 'cmd.exe', cmdline: `cmd.exe /d /s /c "${script}"`, tSpawn };
} else {
  const raw = flag('--raw') ? ` ${flag('--raw').slice('--raw='.length)}` : '';
  const script = `npm run simulate${extraText ? ` -- ${extra.map(shq).join(' ')}` : ''}${raw}`;
  const tSpawn = Date.now();
  child = spawn('bash', ['-c', script], { cwd: repo, env, stdio: ['ignore', out, err], windowsHide: true });
  launcher = { kind: 'bash (Git Bash)', cmdline: `bash -c "${script}"`, tSpawn };
}
const tSpawn = launcher.tSpawn;
launcher.pid = child.pid;
const exited = new Promise((r) => child.once('exit', (code, signal) => r({ code, signal, afterSpawnMs: Date.now() - tSpawn })));
const failed = new Promise((r) => child.once('error', (e) => r({ error: e.message })));

let open = null;
let attempts = 0;
while (!open) {
  attempts++;
  const results = await Promise.all(ports.map(canConnect));
  const i = results.indexOf(true);
  if (i >= 0) open = ports[i];
  if (Date.now() - tSpawn > 15000) break;
}
const tPort = Date.now();
const portOpenAfterMs = open ? tPort - tSpawn : null;
let status = null;
if (open) {
  try {
    status = await (await fetch(`http://127.0.0.1:${open}/status`)).json();
  } catch (e) {
    status = { error: e.message };
  }
}

const waitUntil = async (ms) => {
  const d = ms - (Date.now() - tSpawn);
  if (d > 0) await sleep(d);
};
await waitUntil(900);
const s1At = Date.now() - tSpawn;
const snap1 = psJson(['-Root', String(child.pid), '-StopPid', String(process.pid)]);
const s1Done = Date.now() - tSpawn;
await waitUntil(3000);
const s2At = Date.now() - tSpawn;
const snap2 = psJson(['-Root', String(child.pid), '-StopPid', String(process.pid)]);
const s2Done = Date.now() - tSpawn;

// Stop the run: every process in the launcher's subtree plus every parent of the simulator up to (not including) the tracer.
const ours = new Set();
const isOurs = (c) =>
  (c.name === 'node.exe' && /simulator[\\/]index\.mjs/.test(c.cmd || '')) ||
  (c.name === 'node.exe' && /npm-cli\.js.{0,2}run simulate/.test(c.cmd || '')) ||
  (c.name === 'cmd.exe' && /node +simulator[\\/]index\.mjs/.test(c.cmd || '')) ||
  (c.name === 'bash.exe' && /npm run simulate/.test(c.cmd || '')) ||
  (c.name === 'cmd.exe' && /npm run simulate/.test(c.cmd || ''));
for (const c of [...list(snap2.subtree), ...list(snap2.chain)]) {
  if (c.pid !== process.pid && (c.createdMs ?? 0) >= tSpawn - 2000 && isOurs(c)) ours.add(c.pid);
}
if (ours.size === 0 || !open) ours.add(child.pid);
const killPids = [...ours];
const killAt = Date.now() - tSpawn;
spawnSync('taskkill', [...killPids.flatMap((p) => ['/PID', String(p)]), '/F'], { stdio: 'ignore' });
let exit = await Promise.race([exited, sleep(6000).then(() => ({ timeout: true }))]);
closeSync(out);
closeSync(err);
let portClosed = open ? !(await canConnect(open)) : null;
let leftover = psJson(['-CheckOnly']);
if ((leftover.simulators ?? 0) > 0 || (leftover.npmRunSimulate ?? 0) > 0 || portClosed === false) {
  // second pass, in case something was missed
  const again = psJson(['-Root', String(child.pid), '-StopPid', String(process.pid)]);
  const more = [...list(again.subtree), ...list(again.chain)].filter(isOurs).map((c) => c.pid);
  if (more.length) spawnSync('taskkill', [...more.flatMap((p) => ['/PID', String(p)]), '/F'], { stdio: 'ignore' });
  await sleep(800);
  portClosed = open ? !(await canConnect(open)) : null;
  leftover = psJson(['-CheckOnly']);
}

const readJsonl = (f) =>
  readFileSync(f, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const r2 = (x) => Math.round(x * 100) / 100;
const iso = (ms) => new Date(ms).toISOString();

const result = {
  label,
  mode: direct ? 'direct node' : `npm via ${launcher.kind}`,
  cmdline: launcher.cmdline,
  hook,
  tracerPid: process.pid,
  launcherPid: child.pid,
  tSpawnIso: iso(tSpawn),
  portOpenAfterMs,
  pollAttempts: attempts,
  port: open,
  status: status && { service: status.service, target_hz: status.target_hz, endpoint: status.endpoint, frame_seq: status.frame?.seq, uptime_s: status.uptime_s, error: status.error },
  snapshot1: { requestedAfterSpawnMs: s1At, doneAfterSpawnMs: s1Done, ...snap1 },
  snapshot2: { requestedAfterSpawnMs: s2At, doneAfterSpawnMs: s2Done, ...snap2 },
  stop: { afterSpawnMs: killAt, pids: killPids, exit, portClosed, leftover },
};
writeFileSync(path.join(outDir, `${label}.timeline.json`), `${JSON.stringify(result, null, 2)}\n`);

const o = [];
const p = (...a) => o.push(a.join(' '));
p(`=== ${label}: ${launcher.cmdline} ===`);
p(`tSpawn = ${result.tSpawnIso} (Date.now() right before the launcher was created); tracer pid ${process.pid}; launcher pid ${child.pid}; mode = ${result.mode}; hook = ${hook}`);
p(`before the run: simulator processes = ${before.simulators ?? '?'}, "npm run simulate" processes = ${before.npmRunSimulate ?? '?'}`);
p(`ports watched = ${ports.join(',')}; connect attempts until one answered = ${attempts}`);
p(`port ${open} answers ${portOpenAfterMs} ms after tSpawn (first successful TCP connect to 127.0.0.1)`);
if (status) p(`/status: ${status.error ? `error ${status.error}` : `service=${status.service}, target_hz=${status.target_hz}, frame.seq=${result.status.frame_seq}, uptime_s=${status.uptime_s}, endpoint=${JSON.stringify(status.endpoint)}`}`);
for (const [name, s] of [['snapshot 1', result.snapshot1], ['snapshot 2', result.snapshot2]]) {
  p(`--- ${name}: requested ${s.requestedAfterSpawnMs} ms after tSpawn, PowerShell took ${s.powershellMs} ms ---`);
  if (s.error) p(`(snapshot failed: ${s.error})`);
  p(`subtree of the launcher (pid ${child.pid}):`);
  for (const c of list(s.subtree)) {
    p(`  ${'  '.repeat(c.depth)}+- ${c.name.padEnd(9)} pid ${String(c.pid).padEnd(6)} ppid ${String(c.ppid).padEnd(6)} created +${String(c.createdMs - tSpawn).padStart(5)} ms  cpu ${String(c.cpuMs).padStart(7)} ms  rss ${String(c.rssMb).padStart(6)} MB  threads ${String(c.threads).padStart(2)}  ${c.cmd}`);
  }
  p(`chain, from the simulator's node.exe up to the tracer:`);
  list(s.chain).forEach((c) => {
    const inSubtree = list(s.subtree).some((x) => x.pid === c.pid);
    p(`  ${String(c.depth + 1).padStart(2)}. ${c.name.padEnd(9)} pid ${String(c.pid).padEnd(6)} ppid ${String(c.ppid).padEnd(6)} created +${String(c.createdMs - tSpawn).padStart(5)} ms  cpu ${String(c.cpuMs).padStart(7)} ms  rss ${String(c.rssMb).padStart(6)} MB  threads ${String(c.threads).padStart(2)}  ${inSubtree ? '' : '(not in the launcher subtree) '}${c.cmd}`);
  });
}
{
  const rows1 = [...list(result.snapshot1.subtree), ...list(result.snapshot1.chain)];
  const rows2 = [...list(result.snapshot2.subtree), ...list(result.snapshot2.chain)];
  const wall = result.snapshot1.capturedMs && result.snapshot2.capturedMs ? result.snapshot2.capturedMs - result.snapshot1.capturedMs : null;
  const done = new Set();
  p(`--- CPU time each process used between the two snapshots (${wall} ms of wall time apart) ---`);
  for (const c of rows1) {
    if (done.has(c.pid)) continue;
    done.add(c.pid);
    const d = rows2.find((x) => x.pid === c.pid);
    if (d && typeof c.cpuMs === 'number' && typeof d.cpuMs === 'number') p(`  ${c.name.padEnd(9)} pid ${String(c.pid).padEnd(6)}: +${(d.cpuMs - c.cpuMs).toFixed(1)} ms  (${(((d.cpuMs - c.cpuMs) / wall) * 100).toFixed(2)}% of one core)`);
  }
}
p(`--- stop: taskkill /F on pids ${JSON.stringify(killPids)} at ${killAt} ms after tSpawn; launcher exit ${JSON.stringify(exit)}; port ${open} closed again = ${portClosed}; left over: simulator processes = ${leftover.simulators ?? '?'}, "npm run simulate" processes = ${leftover.npmRunSimulate ?? '?'} ---`);

if (hook && traceFile) {
  let evs = [];
  try {
    evs = readJsonl(traceFile);
  } catch (e) {
    p(`(hook file unreadable: ${e.message})`);
  }
  for (const role of ['npm', 'simulator']) {
    const st = evs.find((e) => e.ev === 'start' && e.role === role);
    p(`--- inside the ${role} process ---`);
    if (!st) {
      p('(no start record)');
      continue;
    }
    p(`  pid ${st.pid}, parent pid ${st.ppid}, node ${st.node}`);
    p(`  argv = ${JSON.stringify(st.argv)}`);
    p(`  execPath = ${st.execPath}`);
    p(`  execArgv = ${JSON.stringify(st.execArgv)}   (the observer's --import arrives through NODE_OPTIONS and is not listed here)`);
    p(`  cwd = ${st.cwd}`);
    p(`  timeOrigin = ${iso(st.timeOrigin)} = ${Math.round(st.timeOrigin - tSpawn)} ms after tSpawn; the observer's own code started ${st.hookAtMs} ms after process start`);
    p(`  active resources when the observer started = ${JSON.stringify(st.activeResources)}`);
    p(`  PATH: ${st.pathCount} entries; first entry holding node.exe is #${st.nodeExeAt + 1}; first entries = ${JSON.stringify(st.pathHead)}`);
    const ek = Object.keys(st.env);
    p(`  npm-related environment (${ek.length} keys):`);
    for (const k of ek) p(`    ${k}=${JSON.stringify(st.env[k])}`);
    if (role !== 'simulator') continue;
    const t0 = st.timeOrigin;
    for (const e of evs.filter((x) => x.ev === 'resolve' && (x.from === undefined || /simulator[\\/]index\.mjs$/.test(x.from || '')))) {
      p(`  resolve +${e.atMs} ms  "${e.specifier}" (imported by ${e.from === '' ? '<main entry>' : e.from}) -> ${e.url}${e.format ? ` [${e.format}]` : ''}`);
    }
    const allRes = evs.filter((x) => x.ev === 'resolve');
    const wsRes = allRes.filter((x) => x.url?.startsWith('node_modules/ws/'));
    const builtins = new Set(allRes.filter((x) => x.url?.startsWith('node:')).map((x) => x.url));
    p(`  module resolves in total: ${allRes.length}; under node_modules/ws/: ${wsRes.length} (ESM-hooked imports only: require() calls inside ws are not visible); built-in modules reached: ${[...builtins].sort().join(', ')}`);
    const fa = evs.find((e) => e.ev === 'firstArm');
    if (fa) p(`  first setTimeout armed +${fa.atMs} ms after process start (delay ${fa.requestedMs} ms): top-level code had reached index.mjs:308; active resources then = ${JSON.stringify(fa.activeResources)}`);
    for (const e of evs.filter((x) => x.ev === 'stdout')) p(`  printed +${e.atMs} ms after process start (${Math.round(t0 + e.atMs - tSpawn)} ms after tSpawn): ${e.text}   active resources = ${JSON.stringify(e.activeResources)}`);
    for (const e of evs.filter((x) => x.ev === 'resources')) p(`  resources +${e.atMs} ms (${e.label}): ${JSON.stringify(e.activeResources)}; simulator timers pending = ${e.pendingTimers}`);
    const arms = evs.filter((x) => x.ev === 'arm');
    const fires = evs.filter((x) => x.ev === 'fire');
    const hist = {};
    for (const x of arms) hist[x.requestedMs] = (hist[x.requestedMs] || 0) + 1;
    const gaps = fires.slice(1).map((x, i) => r2(x.atMs - fires[i].atMs));
    const sorted = [...gaps].sort((x, y) => x - y);
    const q = (f) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))] : null);
    p(`  setTimeout: armed ${arms.length} times, fired ${fires.length} times; requested delays (ms -> count) = ${JSON.stringify(hist)}`);
    if (fires.length > 2) {
      const span = fires.at(-1).atMs - fires[0].atMs;
      p(`  loop fired ${fires.length} times in ${r2(span)} ms = ${r2(((fires.length - 1) / span) * 1000)} per second; gaps between fires: min ${q(0)} ms, median ${q(0.5)} ms, p90 ${q(0.9)} ms, max ${sorted.at(-1)} ms`);
      p(`  first 20 gaps = ${JSON.stringify(gaps.slice(0, 20))}`);
    }
  }
}
p('');
console.log(o.join('\n'));
