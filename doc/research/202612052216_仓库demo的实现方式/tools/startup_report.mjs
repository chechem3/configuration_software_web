// 把 startup_trace.mjs 写出的 *.timeline.json 汇总成一份报告。用法见下一行。
// One report from the timeline files written by startup_trace.mjs.
// Usage: node startup_report.mjs <outDir>   (reads <outDir>/<label>.timeline.json, newest run of each label wins)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [outDir] = process.argv.slice(2);
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const files = readdirSync(outDir).filter((f) => f.endsWith('.timeline.json'));
const runs = files.map((f) => JSON.parse(readFileSync(join(outDir, f), 'utf8'))).filter((r) => r.portOpenAfterMs !== null && r.portOpenAfterMs !== undefined);
const o = [];
const p = (...a) => o.push(a.join(' '));

p('Every run: the tracer starts the launcher, polls 127.0.0.1 for the port, takes two process snapshots, then stops the whole chain.');
p('"created" = process creation time relative to tSpawn (Date.now() right before the launcher was created). cpu / rss / threads as of snapshot 2.');
p('');
const groups = [
  ['npm run simulate typed into cmd.exe (cmd.exe /d /s /c "npm run simulate")', (r) => r.mode === 'npm via cmd.exe' && !r.hook],
  ['npm run simulate typed into Git Bash (bash -c "npm run simulate")', (r) => r.mode === 'npm via bash (Git Bash)' && !r.hook],
  ['node simulator/index.mjs started directly, no shell, no npm', (r) => r.mode === 'direct node' && !r.hook],
  ['runs with the in-process observer (NODE_OPTIONS=--import=hook.mjs)', (r) => r.hook],
];
for (const [title, pick] of groups) {
  const rs = runs.filter(pick).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  if (!rs.length) continue;
  p(`=== ${title} ===`);
  for (const r of rs) {
    p(`--- ${r.label}: ${r.cmdline} ---`);
    p(`  tSpawn ${r.tSpawnIso}; tracer pid ${r.tracerPid}; launcher pid ${r.launcherPid}; port ${r.port} answers ${r.portOpenAfterMs} ms after tSpawn (after ${r.pollAttempts} connect attempts)`);
    const st = r.status ?? {};
    p(`  /status right after: service=${st.service}, target_hz=${st.target_hz}, frame.seq=${st.frame_seq}, uptime_s=${st.uptime_s}, endpoint=${JSON.stringify(st.endpoint)}`);
    const s = r.snapshot2?.chain?.length ? r.snapshot2 : r.snapshot1;
    for (const c of list(s.chain)) {
      p(`  ${String(c.depth + 1).padStart(2)}. ${c.name.padEnd(9)} pid ${String(c.pid).padEnd(6)} ppid ${String(c.ppid).padEnd(6)} created +${String(c.createdMs - Date.parse(r.tSpawnIso)).padStart(5)} ms  cpu ${String(c.cpuMs).padStart(7)} ms  rss ${String(c.rssMb).padStart(6)} MB  threads ${String(c.threads).padStart(2)}  ${c.cmd}`);
    }
    const sub = list(r.snapshot2?.subtree);
    p(`  launcher subtree: ${sub.length} process(es)${sub.length ? `: ${sub.map((c) => `${c.name} ${c.pid}`).join(', ')}` : ''}`);
    const a = new Map(list(r.snapshot1?.chain).map((c) => [c.pid, c]));
    const wall = r.snapshot2?.capturedMs && r.snapshot1?.capturedMs ? r.snapshot2.capturedMs - r.snapshot1.capturedMs : null;
    const cpu = list(r.snapshot2?.chain)
      .map((c) => `${c.name} ${c.pid}: ${typeof c.cpuMs === 'number' && typeof a.get(c.pid)?.cpuMs === 'number' ? `+${(c.cpuMs - a.get(c.pid).cpuMs).toFixed(1)} ms` : 'n/a'}`)
      .join(';  ');
    p(`  CPU time used between the two snapshots (${wall} ms apart): ${cpu}`);
    p(`  stop: taskkill /F on pids ${JSON.stringify(r.stop.pids)} at ${r.stop.afterSpawnMs} ms; launcher exit ${JSON.stringify(r.stop.exit)}; port closed again = ${r.stop.portClosed}; left over: simulator = ${r.stop.leftover?.simulators}, "npm run simulate" = ${r.stop.leftover?.npmRunSimulate}`);
  }
  const ms = rs.map((r) => r.portOpenAfterMs);
  p(`  time until the port answers: ${ms.join(', ')} ms (min ${Math.min(...ms)}, max ${Math.max(...ms)})`);
  p('');
}
console.log(o.join('\n'));
