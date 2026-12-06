// measure.mjs : sizes, start-up time and one real run for every packaged artifact built in this study.
// Usage: node measure.mjs <tempRoot> <outDir>
//   1. prints a size table
//   2. writes the start-up target list and runs startup.mjs on it (--help path)
//   3. times each runtime form on the same 255 MB CSV and checks they all compute the same result
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [ROOT, OUT] = process.argv.slice(2);
const py = join(ROOT, 'bench/.venv/Scripts/python.exe');
const bigCsv = join(ROOT, 'bench/data/data.csv');

function walk(p) {
  const s = statSync(p);
  if (!s.isDirectory()) return { size: s.size, files: 1 };
  return readdirSync(p).reduce((a, n) => { const r = walk(join(p, n)); return { size: a.size + r.size, files: a.files + r.files }; }, { size: 0, files: 0 });
}
const mib = (b) => (b / 1048576).toFixed(1);

// ---------- 1. sizes ----------
const artifacts = [
  ['Node SEA · cli.js（只用内置模块）', join(ROOT, 'pack/node/sumcsv.exe')],
  ['Node SEA · TypeScript + commander + papaparse', join(ROOT, 'pack/node/sumcsv2.exe')],
  ['PyInstaller --onedir · cli.py', join(ROOT, 'pack/python/dist-onedir/cli')],
  ['PyInstaller --onefile · cli.py', join(ROOT, 'pack/python/dist-onefile/cli.exe')],
  ['PyInstaller --onefile · ports.py（含 pyserial）', join(ROOT, 'pack/python/dist-ports/ports.exe')],
  ['Nuitka --onefile · cli.py', join(ROOT, 'pack/python/dist-nuitka/cli.exe')],
  ['Nuitka --standalone · cli.py', join(ROOT, 'pack/python/dist-nuitka-std/cli.dist')],
];
let sizes = '| 产物 | 大小 (MiB) | 文件数 |\n|---|---|---|\n';
for (const [label, p] of artifacts) {
  if (!existsSync(p)) { sizes += `| ${label} | 未生成 | - |\n`; continue; }
  const r = walk(p);
  sizes += `| ${label} | ${mib(r.size)} | ${r.files} |\n`;
}
console.log(sizes);
writeFileSync(join(OUT, 'sizes.txt'), sizes);

// ---------- 2. start-up (reading a CSV with only a header line), same method for every target ----------
const startup = [
  ['node -e "0"（空程序）', process.execPath, ['-e', '0']],
  ['python -c ""（空程序）', py, ['-c', '']],
  ['node cli.js 空 CSV（1 行表头）', process.execPath, [join(ROOT, 'pack/node/cli.js'), join(ROOT, 'pack/empty.csv')]],
  ['python cli.py 空 CSV（1 行表头）', py, [join(ROOT, 'pack/python/cli.py'), join(ROOT, 'pack/empty.csv')]],
  ['Node SEA · sumcsv.exe 空 CSV（1 行表头）', join(ROOT, 'pack/node/sumcsv.exe'), [join(ROOT, 'pack/empty.csv')]],
  ['Node SEA · sumcsv2.exe 空 CSV（1 行表头）', join(ROOT, 'pack/node/sumcsv2.exe'), [join(ROOT, 'pack/empty.csv')]],
  ['PyInstaller onedir · cli.exe 空 CSV（1 行表头）', join(ROOT, 'pack/python/dist-onedir/cli/cli.exe'), [join(ROOT, 'pack/empty.csv')]],
  ['PyInstaller onefile · cli.exe 空 CSV（1 行表头）', join(ROOT, 'pack/python/dist-onefile/cli.exe'), [join(ROOT, 'pack/empty.csv')]],
  ['Nuitka onefile · cli.exe 空 CSV（1 行表头）', join(ROOT, 'pack/python/dist-nuitka/cli.exe'), [join(ROOT, 'pack/empty.csv')]],
  ['Nuitka standalone · cli.exe 空 CSV（1 行表头）', join(ROOT, 'pack/python/dist-nuitka-std/cli.dist/cli.exe'), [join(ROOT, 'pack/empty.csv')]],
].filter(([, cmd]) => existsSync(cmd)).map(([label, cmd, args]) => ({ label, cmd, args, cwd: ROOT }));
const targetsFile = join(OUT, 'startup_targets.json');
writeFileSync(targetsFile, JSON.stringify(startup, null, 2));
const st = spawnSync(process.execPath, [join(ROOT, 'pack/startup.mjs'), targetsFile, '15', join(OUT, 'startup.json')], { encoding: 'utf8' });
writeFileSync(join(OUT, 'startup.txt'), st.stdout + st.stderr);
process.stdout.write(st.stdout);
if (st.status !== 0) console.error(st.stderr);

// ---------- 3. real work: the same 255 MB CSV through each runtime form ----------
const work = [
  ['node cli.js', process.execPath, [join(ROOT, 'pack/node/cli.js'), bigCsv]],
  ['python cli.py', py, [join(ROOT, 'pack/python/cli.py'), bigCsv]],
  ['Node SEA · sumcsv.exe', join(ROOT, 'pack/node/sumcsv.exe'), [bigCsv]],
  ['PyInstaller onefile · cli.exe', join(ROOT, 'pack/python/dist-onefile/cli.exe'), [bigCsv]],
  ['Nuitka onefile · cli.exe', join(ROOT, 'pack/python/dist-nuitka/cli.exe'), [bigCsv]],
  ['Nuitka standalone · cli.exe', join(ROOT, 'pack/python/dist-nuitka-std/cli.dist/cli.exe'), [bigCsv]],
].filter(([, cmd]) => existsSync(cmd));

let table = '| 运行形式 | 255 MB CSV 全程 (ms，2 次取小) | 输出 |\n|---|---|---|\n';
let ref = null;
let bad = 0;
for (const [label, cmd, args] of work) {
  const times = [];
  let first = '';
  for (let i = 0; i < 2; i++) {
    const t0 = performance.now();
    const p = spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT, maxBuffer: 1 << 26 });
    times.push(performance.now() - t0);
    let sig = '', note = `exit ${p.status}`;
    if (p.status === 0) {
      const j = JSON.parse(p.stdout);
      sig = JSON.stringify([j.rows, j.groups]);
      note = `${j.rows} 行, ${j.groups.length} 组, 运行时 ${j.runtime}`;
    } else bad++;
    ref ??= sig;
    if (sig !== ref) { bad++; console.error(`MISMATCH ${label}`); }
    first ||= note;
  }
  table += `| ${label} | ${Math.min(...times).toFixed(0)} | ${first} |\n`;
}
console.log(table + `\nreal-work forms: ${work.length}, mismatches=${bad}`);
writeFileSync(join(OUT, 'work.txt'), table + `\nreal-work forms: ${work.length}, mismatches=${bad}\n`);
process.exitCode = bad ? 1 : 0;
