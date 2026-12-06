// json_parse.mjs : read the whole file and JSON.parse it, then aggregate in a loop.
// Usage: node json_parse.mjs <data.json>
import { readFileSync } from 'node:fs';
import { startRssSampler, report, agg, checksum } from './benchutil.mjs';

const file = process.argv[2];
const peak = startRssSampler();
const t0 = performance.now();
const data = JSON.parse(readFileSync(file, 'utf8'));
const acc = new Map();
const rows = data.length;
for (let i = 0; i < rows; i++) agg(acc, data[i].group, data[i].value);
report('json', performance.now() - t0, rows, checksum(acc, rows), peak());
