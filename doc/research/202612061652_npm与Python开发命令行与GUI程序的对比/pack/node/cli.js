#!/usr/bin/env node
'use strict';
// sumcsv CLI, Node.js edition. CommonJS + built-in modules only, so it can be injected into a
// Node single executable application (SEA) as-is.
// usage: sumcsv <file.csv> [--group N] [--value N]
const { createReadStream } = require('node:fs');
const { createInterface } = require('node:readline');

function parseArgs(argv) {
  const out = { group: 1, value: 2, file: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--group') out.group = Number(argv[++i]);
    else if (a === '--value') out.value = Number(argv[++i]);
    else if (out.file === null) out.file = a;
    else { console.error(`unexpected argument: ${a}`); process.exit(2); }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.file) {
    console.log('usage: sumcsv <file.csv> [--group N] [--value N]');
    return args.file ? 0 : 1;
  }
  const rl = createInterface({ input: createReadStream(args.file), crlfDelay: Infinity });
  const acc = new Map();
  let first = true;
  let rows = 0;
  for await (const line of rl) {
    if (first) { first = false; continue; }
    const cols = line.split(',');
    const g = cols[args.group];
    const v = Number(cols[args.value]);
    rows++;
    let s = acc.get(g);
    if (s === undefined) { s = { count: 0, sum: 0, min: v, max: v }; acc.set(g, s); }
    s.count++;
    s.sum += v;
    if (v < s.min) s.min = v;
    if (v > s.max) s.max = v;
  }
  const groups = [...acc].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([group, s]) => ({
    group, count: s.count, sum: +s.sum.toFixed(3), min: s.min, max: s.max, avg: +(s.sum / s.count).toFixed(3),
  }));
  console.log(JSON.stringify({ file: args.file, rows, groups, runtime: process.version, sea: process.execPath }, null, 2));
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 1; });
