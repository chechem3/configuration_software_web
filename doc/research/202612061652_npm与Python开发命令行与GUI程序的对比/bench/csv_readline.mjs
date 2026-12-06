// csv_readline.mjs : the simplest idiomatic Node.js way to stream a CSV file (readline + manual split).
// Usage: node csv_readline.mjs <data.csv>
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { startRssSampler, report, agg, checksum } from './benchutil.mjs';

const file = process.argv[2];
const peak = startRssSampler();
const t0 = performance.now();
const rl = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
const acc = new Map();
let rows = 0;
let first = true;
rl.on('line', (line) => {
  if (first) { first = false; return; }
  const a = line.indexOf(','), b = line.indexOf(',', a + 1);
  agg(acc, line.slice(a + 1, b), +line.slice(b + 1, line.indexOf(',', b + 1)));
  rows++;
});
rl.on('close', () => report('csv', performance.now() - t0, rows, checksum(acc, rows), peak()));
