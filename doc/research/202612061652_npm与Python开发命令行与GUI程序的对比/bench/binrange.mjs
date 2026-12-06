// binrange.mjs : aggregate a byte range of data.bin (<int32 group, int32 tick, float32 value> records, 12 bytes each).
// Shared by the single-threaded and worker_threads variants so both do identical work.
import { openSync, readSync, closeSync } from 'node:fs';

const CH = 4 * 1024 * 1024 - (4 * 1024 * 1024) % 12; // whole records per read

export function processRange(file, start, end) {
  const fd = openSync(file, 'r');
  const buf = Buffer.allocUnsafe(CH);
  const acc = new Map();
  let rows = 0;
  for (let pos = start; pos < end;) {
    const n = readSync(fd, buf, 0, Math.min(CH, end - pos), pos);
    if (n <= 0) break;
    for (let o = 0; o + 12 <= n; o += 12) {
      const g = buf.readInt32LE(o);
      const v = buf.readFloatLE(o + 8);
      rows++;
      const s = acc.get(g);
      if (s === undefined) acc.set(g, { cnt: 1, sum: v, min: v, max: v });
      else { s.cnt++; s.sum += v; if (v < s.min) s.min = v; else if (v > s.max) s.max = v; }
    }
    pos += n;
  }
  closeSync(fd);
  return { acc, rows };
}

// Merge partial aggregates coming from several workers into one Map (same shape).
export function merge(into, partial) {
  for (const [g, p] of partial) {
    const s = into.get(g);
    if (s === undefined) into.set(g, p);
    else { s.cnt += p.cnt; s.sum += p.sum; if (p.min < s.min) s.min = p.min; if (p.max > s.max) s.max = p.max; }
  }
  return into;
}
