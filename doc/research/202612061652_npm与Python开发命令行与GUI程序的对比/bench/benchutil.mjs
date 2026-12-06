// benchutil.mjs : shared helpers for the Node.js side of the benchmark.
// - sampler: keeps the highest process.memoryUsage().rss() seen while running (sampled every 5 ms, unref'd).
// - report: prints one machine-readable RESULT line that run_all.mjs parses.
export function startRssSampler() {
  let peak = 0;
  const sample = () => { const rss = process.memoryUsage.rss(); if (rss > peak) peak = rss; };
  sample();
  const timer = setInterval(sample, 5);
  timer.unref();
  return () => { sample(); return peak / 1048576; };
}

export function report(workload, ms, rows, check, peakMB, extra = {}) {
  process.stdout.write('RESULT ' + JSON.stringify({ workload, ms: Math.round(ms), rows, check, peakMB: Math.round(peakMB), ...extra }) + '\n');
}

// Aggregate `value` into `acc` (a Map of group -> {cnt,sum,min,max}); returns the map.
export function agg(acc, group, v) {
  let s = acc.get(group);
  if (s === undefined) { acc.set(group, { cnt: 1, sum: v, min: v, max: v }); return acc; }
  s.cnt++; s.sum += v;
  if (v < s.min) s.min = v; else if (v > s.max) s.max = v;
  return acc;
}

// Same check string as benchutil.py so results can be compared across runtimes.
export function checksum(acc, rows) {
  let sum = 0, cnt = 0, lo = 0, hi = 0;
  for (const s of acc.values()) { cnt += s.cnt; sum += s.sum; lo += s.min; hi += s.max; }
  return `${cnt}|${sum.toFixed(3)}|${lo.toFixed(3)}|${hi.toFixed(3)}|${rows}`;
}
