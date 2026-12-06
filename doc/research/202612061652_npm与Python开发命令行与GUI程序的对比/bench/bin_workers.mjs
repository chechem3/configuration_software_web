// bin_workers.mjs : same work split across worker_threads (each worker reads its own byte range).
// Usage: node bin_workers.mjs <data.bin> <workers>
import { statSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { startRssSampler, report, checksum } from './benchutil.mjs';
import { merge } from './binrange.mjs';

const [file, workersArg] = process.argv.slice(2);
const workers = +workersArg;
const peak = startRssSampler();
const t0 = performance.now();
const size = statSync(file).size;
const per = Math.ceil(size / workers / 12) * 12;
const acc = new Map();
let rows = 0, done = 0;
for (let w = 0; w < workers; w++) {
  const start = w * per, end = Math.min(size, start + per);
  if (start >= end) { done++; continue; }
  const wk = new Worker(new URL('./binrange_worker.mjs', import.meta.url), { workerData: { file, start, end } });
  wk.on('message', ({ partial, rows: r }) => { merge(acc, partial); rows += r; });
  wk.on('exit', () => { if (++done === workers) report('bin-par', performance.now() - t0, rows, checksum(acc, rows), peak(), { workers }); });
}
