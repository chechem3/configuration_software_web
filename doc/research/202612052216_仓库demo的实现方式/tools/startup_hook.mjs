// 进程内观察脚本：经 NODE_OPTIONS=--import 预载进每个 node 进程，只记录、不改动——启动时的 argv、环境变量、父进程，以及模拟器进程里的模块解析、每一次 setTimeout 的挂起与触发、打印时刻、活动资源。
// Observer for the processes started by "npm run simulate".
// Preloaded with NODE_OPTIONS=--import=<this file>. It only records what the process does:
// argv / env / parent pid at start, then (simulator process only) module resolves,
// every global setTimeout the simulator arms and fires, what it prints and when,
// and which active resources keep it alive. Nothing is changed in the repo.
//
// Env set by trace_run.mjs: GSW_TRACE_OUT=<jsonl path>, GSW_REPO_URL=<file URL of the repo root>.
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

const OUT = process.env.GSW_TRACE_OUT;
const REPO_URL = process.env.GSW_REPO_URL || '';
const rawSetTimeout = globalThis.setTimeout;
const entry = process.argv[1] || '';
const role = /[\\/]simulator[\\/]index\.mjs$/.test(entry)
  ? 'simulator'
  : /npm-cli\.js$/.test(entry)
    ? 'npm'
    : 'other';
const now = () => performance.now();
const short = (u) => (typeof u === 'string' ? u.replace(REPO_URL, '').replace(/^file:\/\/\//, '') : u);

let lines = '';
const log = (ev) => {
  lines += `${JSON.stringify(ev)}\n`;
};
const flush = () => {
  if (!OUT || !lines) return;
  try {
    appendFileSync(OUT, lines);
    lines = '';
  } catch {}
};

const env = process.env;
const envKeys = Object.keys(env)
  .filter((k) => /^(npm_|node$|init_cwd$|project_root$)/i.test(k))
  .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
const envOut = {};
for (const k of envKeys) envOut[k] = env[k];
const pathKey = Object.keys(env).find((k) => /^path$/i.test(k));
const pathDirs = pathKey && env[pathKey] ? env[pathKey].split(';') : [];
const nodeExeAt = pathDirs.findIndex((d) => {
  try {
    return existsSync(path.join(d, 'node.exe'));
  } catch {
    return false;
  }
});

log({
  ev: 'start',
  role,
  node: process.versions.node,
  pid: process.pid,
  ppid: process.ppid,
  argv: process.argv,
  execPath: process.execPath,
  execArgv: process.execArgv,
  cwd: process.cwd(),
  title: process.title,
  timeOrigin: performance.timeOrigin,
  hookAtMs: Math.round(now() * 100) / 100,
  env: envOut,
  pathHead: pathDirs.slice(0, 7),
  pathCount: pathDirs.length,
  nodeExeAt,
  activeResources: process.getActiveResourcesInfo(),
});

if (role === 'simulator') {
  const r2 = (x) => Math.round(x * 100) / 100;

  const write = process.stdout.write.bind(process.stdout);
  process.stdout.write = (chunk, ...rest) => {
    log({ ev: 'stdout', atMs: r2(now()), text: String(chunk).replace(/\r?\n$/, ''), activeResources: process.getActiveResourcesInfo() });
    return write(chunk, ...rest);
  };

  registerHooks({
    resolve(specifier, context, nextResolve) {
      const r = nextResolve(specifier, context);
      log({ ev: 'resolve', atMs: r2(now()), specifier, from: short(context.parentURL), url: short(r.url), format: r.format });
      return r;
    },
  });

  let timerSeq = 0;
  let pending = 0;
  globalThis.setTimeout = (fn, ms = 1, ...rest) => {
    const seq = ++timerSeq;
    pending++;
    if (seq === 1) log({ ev: 'firstArm', atMs: r2(now()), requestedMs: ms, activeResources: process.getActiveResourcesInfo() });
    log({ ev: 'arm', atMs: r2(now()), seq, requestedMs: ms });
    const wrapped = function (...a) {
      pending--;
      log({ ev: 'fire', atMs: r2(now()), seq, pending });
      return fn.apply(this, a);
    };
    return rawSetTimeout(wrapped, ms, ...rest);
  };

  const sample = (label) => {
    log({ ev: 'resources', atMs: r2(now()), label, pendingTimers: pending, activeResources: process.getActiveResourcesInfo() });
  };
  rawSetTimeout(() => sample('500ms'), 500);
  rawSetTimeout(() => sample('1500ms'), 1500);
  rawSetTimeout(() => sample('2500ms'), 2500);
  const flushTimer = rawSetTimeout(function again() {
    flush();
    rawSetTimeout(again, 200);
  }, 200);
  flushTimer.unref?.();
  process.on('exit', flush);
  process.on('SIGINT', flush);
}

flush();
if (role !== 'simulator') {
  // npm itself gets this preload too (NODE_OPTIONS is inherited); record once and stay out of the way.
}
