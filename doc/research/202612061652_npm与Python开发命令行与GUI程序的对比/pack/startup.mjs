// startup.mjs : measure how long a command takes to start and exit (same method for every target).
// Usage: node startup.mjs <targets.json> <runs> [outJson]
//   targets.json = [{ "label": "...", "cmd": "...", "args": ["..."], "cwd": "optional" }]
// Each target gets 2 warm-up runs, then <runs> measured runs; reports median and min of wall-clock time.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [targetsFile, runsArg, outJson] = process.argv.slice(2);
const runs = +(runsArg || 15);
const targets = JSON.parse(readFileSync(targetsFile, 'utf8'));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const rows = [];
for (const t of targets) {
  const once = () => {
    const t0 = performance.now();
    const p = spawnSync(t.cmd, t.args, { encoding: 'utf8', cwd: t.cwd, shell: false });
    const ms = performance.now() - t0;
    if (p.error) throw p.error;
    if (p.status !== 0) throw new Error(`${t.label}: exit ${p.status}\n${p.stderr || ''}${p.stdout || ''}`);
    return ms;
  };
  once(); once();
  const samples = Array.from({ length: runs }, once);
  rows.push({ label: t.label, cmd: t.cmd, args: t.args, medianMs: +median(samples).toFixed(1), minMs: +Math.min(...samples).toFixed(1), runs });
}
console.log('| 启动目标 | 中位数 (ms) | 最小 (ms) | 运行次数 |');
console.log('|---|---|---|---|');
for (const r of rows) console.log(`| ${r.label} | ${r.medianMs} | ${r.minMs} | ${r.runs} |`);
if (outJson) writeFileSync(outJson, JSON.stringify(rows, null, 2));
