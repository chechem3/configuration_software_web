// run_all.mjs : run every benchmark case N times, check that all implementations of a workload agree,
// and print a Markdown table of medians.
// Usage: node run_all.mjs <dataDir> <pythonExe> <rounds> <outJson>
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [dataDir, py, roundsArg, outJson] = process.argv.slice(2);
const rounds = +(roundsArg || 3);
const here = dirname(fileURLToPath(import.meta.url));
const W = 8;
const data = (f) => join(dataDir, f);
const node = (f, ...a) => ({ cmd: process.execPath, args: [join(here, f), ...a] });
const python = (f, ...a) => ({ cmd: py, args: [join(here, f), ...a] });

const cases = [
  { name: 'Node 22 · csv 模块不存在，readline 流 + 手工切分', workload: 'csv', ...node('csv_readline.mjs', data('data.csv')) },
  { name: 'Node 22 · 自写分块读取（4 MiB 缓冲 + 手工切行）', workload: 'csv', ...node('csv_chunk.mjs', data('data.csv')) },
  { name: 'Node 22 · papaparse 流式 step 回调', workload: 'csv', ...node('csv_papaparse.mjs', data('data.csv')) },
  { name: 'Python 3.15 · 标准库 csv.reader', workload: 'csv', ...python('csv_reader.py', data('data.csv')) },
  { name: 'Python 3.15 · pandas read_csv + groupby', workload: 'csv', ...python('csv_pandas.py', data('data.csv')) },
  { name: 'Python 3.15 · polars scan_csv + group_by', workload: 'csv', ...python('csv_polars.py', data('data.csv')) },
  { name: 'Node 22 · Buffer.readInt32LE / readFloatLE 循环', workload: 'bin', ...node('bin_struct.mjs', data('data.bin')) },
  { name: 'Python 3.15 · 标准库 struct.iter_unpack', workload: 'bin', ...python('bin_struct.py', data('data.bin')) },
  { name: 'Python 3.15 · numpy fromfile + bincount', workload: 'bin', ...python('bin_numpy.py', data('data.bin')) },
  { name: 'Node 22 · JSON.parse 整文件 + 循环', workload: 'json', ...node('json_parse.mjs', data('data.json')) },
  { name: 'Python 3.15 · json.load 整文件 + 循环', workload: 'json', ...python('json_load.py', data('data.json')) },
  { name: `Node 22 · worker_threads ×${W}（二进制）`, workload: 'bin-par', ...node('bin_workers.mjs', data('data.bin'), String(W)) },
  { name: `Python 3.15 · multiprocessing.Pool ×${W}（二进制）`, workload: 'bin-par', ...python('bin_pool.py', data('data.bin'), String(W)) },
  { name: `Python 3.15 · ThreadPoolExecutor ×${W}（二进制）`, workload: 'bin-threads', ...python('bin_threads.py', data('data.bin'), String(W)) },
];

const same = (a, b) => {
  const x = a.split('|'), y = b.split('|');
  return x.length === y.length && x.every((p, i) => Math.abs(+p - +y[i]) <= Math.abs(+p) * 1e-9 + 1e-6);
};

const results = cases.map((c) => ({ ...c, runs: [] }));
for (let r = 0; r < rounds; r++) {
  for (const c of results) {
    const t0 = performance.now();
    const p = spawnSync(c.cmd, c.args, { encoding: 'utf8', maxBuffer: 1 << 26, cwd: here });
    const wall = performance.now() - t0;
    const line = (p.stdout || '').split('\n').filter((l) => l.startsWith('RESULT ')).pop();
    c.runs.push({ wallMs: Math.round(wall), result: line ? JSON.parse(line.slice(7)) : null, status: p.status, stderr: (p.stderr || '').slice(0, 400) });
  }
}

let bad = 0;
for (const wl of [...new Set(results.map((c) => c.workload))]) {
  const group = results.filter((c) => c.workload === wl);
  const ref = group[0].runs.map((r) => r.result?.check).filter(Boolean)[0];
  for (const c of group) {
    for (const r of c.runs) {
      if (!r.result) { bad++; console.error(`NO RESULT  ${c.name}  exit=${r.status}  ${r.stderr}`); continue; }
      if (r.status !== 0) { bad++; console.error(`NONZERO    ${c.name}  exit=${r.status}`); }
      if (!same(ref, r.result.check)) { bad++; console.error(`MISMATCH   ${c.name}  ${r.result.check}  vs  ${ref}`); }
    }
  }
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

console.log('| 实现 | 工作负载 | 处理耗时 中位数 (ms) | 峰值常驻内存 (MB) | 进程总耗时 (ms) |');
console.log('|---|---|---|---|---|');
for (const c of results) {
  const rs = c.runs.filter((r) => r.result);
  if (!rs.length) { console.log(`| ${c.name} | ${c.workload} | 无结果 | - | - |`); continue; }
  const ms = median(rs.map((r) => r.result.ms));
  const mem = Math.max(...rs.map((r) => r.result.peakMB));
  const wall = median(rs.map((r) => r.wallMs));
  console.log(`| ${c.name} | ${c.workload} | ${ms} | ${mem} | ${wall} |`);
}
for (const c of results) {
  const first = c.runs.find((r) => r.result)?.result;
  if (first && first.workerPeakMBSum !== undefined) {
    console.log(`\n${c.name}: 主进程峰值 ${first.peakMBMain} MB，子进程峰值合计 ${first.workerPeakMBSum} MB（最大单个 ${first.workerPeakMBMax} MB），进程启动方式 ${first.startMethod}`);
  }
}
console.log(`\nrounds=${rounds}  problems=${bad}  (problems counts missing results, non-zero exits and checksum mismatches)`);
if (outJson) writeFileSync(outJson, JSON.stringify({ rounds, dataDir, python: py, node: process.version, results }, null, 2));
process.exitCode = bad ? 1 : 0;
