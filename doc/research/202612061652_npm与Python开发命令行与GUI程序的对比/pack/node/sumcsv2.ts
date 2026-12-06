// sumcsv2.ts : same CLI in TypeScript, using two npm packages (commander for arguments, papaparse for CSV).
// Single executable applications need one self-contained file, so this is bundled with esbuild first:
//   npx esbuild sumcsv2.ts --bundle --platform=node --format=cjs --outfile=dist/sumcsv2.cjs
import { createReadStream } from 'node:fs';
import { Command } from 'commander';
import Papa from 'papaparse';

interface Stats { count: number; sum: number; min: number; max: number }

const program = new Command()
  .name('sumcsv2')
  .description('Group a CSV file by one column and summarise another.')
  .argument('<file>', 'CSV file to read')
  .option('--group <n>', 'group column index', '1')
  .option('--value <n>', 'value column index', '2');

program.parse();
const [file] = program.args;
const opts = program.opts();
const group = Number(opts.group);
const value = Number(opts.value);

const acc = new Map<string, Stats>();
let rows = 0;
let first = true;
Papa.parse<number[]>(createReadStream(file), {
  header: false,
  skipEmptyLines: true,
  step: (result) => {
    if (first) { first = false; return; } // header row
    const r = result.data;
    const g = String(r[group]);
    const v = Number(r[value]);
    rows++;
    const s = acc.get(g);
    if (s === undefined) { acc.set(g, { count: 1, sum: v, min: v, max: v }); return; }
    s.count++; s.sum += v;
    if (v < s.min) s.min = v;
    if (v > s.max) s.max = v;
  },
  complete: () => {
    const groups = [...acc].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([name, s]) => ({
      group: name, count: s.count, sum: +s.sum.toFixed(3), min: s.min, max: s.max, avg: +(s.sum / s.count).toFixed(3),
    }));
    console.log(JSON.stringify({ file, rows, groups, runtime: process.version }, null, 2));
  },
});
