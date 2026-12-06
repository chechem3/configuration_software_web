// gen.mjs : generate the benchmark inputs used by the npm-vs-Python file-processing comparison.
// Usage: node gen.mjs <outDir>
//   data.csv  5,000,000 rows   id,group,value,ts                 (~215 MB text)
//   data.bin 20,000,000 records of <int32 group, int32 tick, float32 value>   (240 MB)
//   data.json 1,000,000 objects [{id, group, value, ...}]          (~45 MB)
import { mkdirSync, openSync, writeSync, closeSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) { console.error('usage: node gen.mjs <outDir>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const GROUPS = 32;
const value = (i) => (Math.sin(i * 0.001) * 50 + 20).toFixed(4);
const ts = (i) => new Date(1796000000000 + i * 17).toISOString();

// ---- CSV ----
let t0 = performance.now();
{
  const fd = openSync(join(out, 'data.csv'), 'w');
  const parts = ['id,group,value,ts\n'];
  let bytes = 0;
  for (let i = 0; i < 5_000_000; i++) {
    parts.push(`${i},sensor_${String(i % GROUPS).padStart(2, '0')},${value(i)},${ts(i)}\n`);
    if (parts.length > 50_000) { const s = parts.join(''); bytes += Buffer.byteLength(s); writeSync(fd, s); parts.length = 0; }
  }
  const s = parts.join(''); bytes += Buffer.byteLength(s); writeSync(fd, s); closeSync(fd);
  console.log(`data.csv  ${bytes} bytes  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

// ---- binary records ----
t0 = performance.now();
{
  const fd = openSync(join(out, 'data.bin'), 'w');
  const CHUNK = 1_000_000; // records per write
  const buf = Buffer.alloc(CHUNK * 12);
  for (let base = 0; base < 20_000_000; base += CHUNK) {
    for (let k = 0; k < CHUNK; k++) {
      const i = base + k;
      const o = k * 12;
      buf.writeInt32LE(i % GROUPS, o);
      buf.writeInt32LE(i, o + 4);
      buf.writeFloatLE(Math.fround(Math.sin(i * 0.001) * 50 + 20), o + 8);
    }
    writeSync(fd, buf);
  }
  closeSync(fd);
  console.log(`data.bin  20,000,000 records = ${20_000_000 * 12} bytes  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

// ---- JSON ----
t0 = performance.now();
{
  const fd = openSync(join(out, 'data.json'), 'w');
  const parts = ['[\n'];
  let bytes = 0;
  for (let i = 0; i < 1_000_000; i++) {
    parts.push(`{"id":${i},"group":"sensor_${String(i % GROUPS).padStart(2, '0')}","value":${value(i)},"ts":"${ts(i)}"}${i < 999_999 ? ',' : ''}\n`);
    if (parts.length > 50_000) { const s = parts.join(''); bytes += Buffer.byteLength(s); writeSync(fd, s); parts.length = 0; }
  }
  parts.push(']\n');
  const s = parts.join(''); bytes += Buffer.byteLength(s); writeSync(fd, s); closeSync(fd);
  console.log(`data.json ${bytes} bytes  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
