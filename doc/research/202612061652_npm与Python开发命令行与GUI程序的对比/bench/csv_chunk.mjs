// csv_chunk.mjs : a hand-tuned Node.js CSV reader (fixed-size chunk reads + carry buffer, no readline).
// Usage: node csv_chunk.mjs <data.csv>
import { openSync, readSync, closeSync } from 'node:fs';
import { startRssSampler, report, agg, checksum } from './benchutil.mjs';

const file = process.argv[2];
const peak = startRssSampler();
const t0 = performance.now();
const fd = openSync(file, 'r');
const CH = 4 * 1024 * 1024;
const buf = Buffer.allocUnsafe(CH + 4096);
const acc = new Map();
let rows = 0, carry = 0, firstLine = true;
for (;;) {
  const n = readSync(fd, buf, carry, CH);
  if (n <= 0) break;
  const end = carry + n;
  let lineStart = 0;
  for (;;) {
    const nl = buf.indexOf(10, lineStart);
    if (nl < 0 || nl >= end) break;
    if (firstLine) firstLine = false;
    else {
      const a = buf.indexOf(44, lineStart), b = buf.indexOf(44, a + 1), c = buf.indexOf(44, b + 1);
      agg(acc, buf.toString('latin1', a + 1, b), +buf.toString('latin1', b + 1, c));
      rows++;
    }
    lineStart = nl + 1;
  }
  carry = end - lineStart;
  if (carry) buf.copy(buf, 0, lineStart, end);
}
closeSync(fd);
report('csv', performance.now() - t0, rows, checksum(acc, rows), peak());
