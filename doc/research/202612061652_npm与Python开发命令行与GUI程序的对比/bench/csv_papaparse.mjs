// csv_papaparse.mjs : the common "just use the library" way (papaparse streaming a Node stream, step per row).
// Usage: node csv_papaparse.mjs <data.csv>
import { createReadStream } from 'node:fs';
import Papa from 'papaparse';
import { startRssSampler, report, agg, checksum } from './benchutil.mjs';

const file = process.argv[2];
const peak = startRssSampler();
const t0 = performance.now();
const acc = new Map();
let rows = 0;
let first = true;
Papa.parse(createReadStream(file), {
  header: false,
  skipEmptyLines: true,
  step: (results) => {
    if (first) { first = false; return; } // header row
    const r = results.data; agg(acc, r[1], +r[2]); rows++;
  },
  complete: () => report('csv', performance.now() - t0, rows, checksum(acc, rows), peak()),
  error: (e) => { console.error(e); process.exit(1); },
});
