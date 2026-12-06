// Read-only registry snapshot for the npm-vs-Python research.
// Usage: node registry_facts.mjs <outDir>
// Writes raw JSON responses to <outDir>/raw and prints one line per package.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) { console.error('usage: node registry_facts.mjs <outDir>'); process.exit(2); }
const raw = join(out, 'raw');
mkdirSync(raw, { recursive: true });

const UA = { 'User-Agent': 'research-script (npm-vs-python comparison)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
      if (res.status === 200) return await res.json();
      last = new Error(`HTTP ${res.status} ${url}`);
    } catch (e) { last = e; }
    await sleep(1500 * (i + 1));
  }
  throw last;
}

const npmPkgs = [
  // devices
  'serialport', 'usb', 'node-hid', 'node-can', 'socketcan', 'modbus-serial', 'jsmodbus', 'mqtt', 'node-opcua',
  // data
  'papaparse', 'csv-parse', 'exceljs', 'xlsx', 'parquetjs', 'hyparquet', 'duckdb',
  // gui + packaging
  'electron', '@tauri-apps/cli', 'nw', '@neutralinojs/neu', 'pkg', 'postject', 'nexe', 'esbuild',
];
const pyPkgs = [
  'pyserial', 'pyusb', 'hidapi', 'python-can', 'pyserial-asyncio', 'pymodbus', 'paho-mqtt', 'asyncua', 'pyftdi', 'pywinusb',
  'pandas', 'numpy', 'polars', 'pyarrow', 'openpyxl', 'xlsxwriter', 'h5py', 'scipy',
  'pyinstaller', 'nuitka', 'cx_Freeze', 'py2exe', 'briefcase', 'PySide6', 'PyQt6', 'wxPython',
  'nicegui', 'streamlit', 'flet', 'pywebio', 'dash', 'gradio', 'reflex',
];
const pyWheelDetail = ['pyserial', 'pyusb', 'hidapi', 'python-can', 'numpy', 'pyinstaller', 'PySide6', 'nuitka', 'pyftdi', 'pandas'];
const ghRepos = [
  'vercel/pkg', 'serialport/node-serialport', 'node-usb/node-usb', 'node-hid/node-hid',
  'pyinstaller/pyinstaller', 'Nuitka/Nuitka', 'electron/electron', 'sebi2k1/node-can', 'hardbyte/python-can',
];

const safe = (s) => s.replace(/[@/]/g, '_');
const slug = (s) => s.replace(/[^\w.-]+/g, '_').slice(0, 60);

// ---------- npm ----------
console.log('## npm (registry.npmjs.org)');
console.log('package | latest | released | license | weekly downloads | repository');
// The batched downloads endpoint rejected both plain and percent-encoded scoped names (HTTP 400), so fetch one by one.
const dlCache = {};
async function dlFor(name) {
  if (!(name in dlCache)) {
    try { dlCache[name] = (await get('https://api.npmjs.org/downloads/point/last-week/' + encodeURIComponent(name))).downloads; }
    catch { dlCache[name] = 'n/a'; }
  }
  return dlCache[name];
}
const npmRows = [];
for (const name of npmPkgs) {
  const doc = await get('https://registry.npmjs.org/' + encodeURIComponent(name));
  const latest = doc['dist-tags'].latest;
  const v = doc.versions[latest] || {};
  const published = doc.time?.[latest] ? doc.time[latest].slice(0, 10) : '?';
  const repo = (doc.repository?.url || v.repository?.url || '').replace('git+ssh://git@', 'https://').replace(/^git\+/, '').replace(/\.git$/, '');
  const downloads = await dlFor(name);
  const row = { name, latest, published, license: v.license ?? doc.license ?? '?', downloads, repo };
  npmRows.push(row);
  console.log([name, latest, published, row.license, downloads, repo].join(' | '));
  writeFileSync(join(raw, `npm_${safe(name)}.json`), JSON.stringify(doc));
}
writeFileSync(join(raw, 'npm_downloads.json'), JSON.stringify(dlCache));

// ---------- PyPI ----------
console.log('\n## PyPI');
console.log('package | latest | released | license | weekly downloads | requires_python | files in latest release | wheels for armv7? (latest)');
const pyRows = [];
for (const name of pyPkgs) {
  const doc = await get(`https://pypi.org/pypi/${name}/json`);
  const info = doc.info;
  const files = doc.urls || [];
  const released = (files[0]?.upload_time || '').slice(0, 10);
  let weekly = 'n/a';
  try { weekly = (await get(`https://pypistats.org/api/packages/${name}/recent`)).data.last_week; } catch { /* keep n/a */ }
  const wheels = files.filter((f) => f.packagetype === 'bdist_wheel');
  const armv7 = wheels.filter((f) => /armv7/i.test(f.filename)).map((f) => f.filename);
  const pure = wheels.some((f) => /-none-any\.whl$/.test(f.filename));
  const summary = `${files.length} files${pure ? ' (has pure-python wheel)' : ''}${wheels.length && !pure ? ` (${wheels.length} wheels)` : ''}`;
  const row = { name, version: info.version, released, license: info.license_expression || (typeof info.license === 'string' ? info.license.slice(0, 60) : String(info.license)?.slice(0, 60)), weekly, requires_python: info.requires_python, files: files.length, pure, armv7 };
  pyRows.push(row);
  console.log([name, info.version, released, row.license, weekly, info.requires_python, summary, armv7.length ? armv7.join(', ') : '-'].join(' | '));
  writeFileSync(join(raw, `pypi_${safe(name)}.json`), JSON.stringify(doc));
  if (pyWheelDetail.includes(name)) {
    const tags = [...new Set(wheels.map((f) => f.filename.split('-').slice(-3).join('-')))];
    writeFileSync(join(raw, `pypi_${safe(name)}_wheels.txt`),
      wheels.map((f) => `${f.filename}\t${f.size}\t${f.upload_time}`).join('\n') + '\n');
    console.log(`   ${name} ${info.version}: ${wheels.length} wheels, ${tags.length} distinct platform tags; armv7 tags: ${[...new Set(armv7.map((f) => f.filename.split('-').slice(-3).join('-')))].join(', ') || 'none'}`);
  }
}

// ---------- GitHub repos ----------
console.log('\n## GitHub repositories');
console.log('repo | archived | pushed_at | license | stars');
const ghRows = [];
for (const full of ghRepos) {
  try {
    const r = await get('https://api.github.com/repos/' + full);
    ghRows.push({ repo: full, archived: r.archived, pushed_at: r.pushed_at, license: r.license?.spdx_id, stars: r.stargazers_count });
    console.log([full, r.archived, r.pushed_at, r.license?.spdx_id, r.stargazers_count].join(' | '));
  } catch (e) { console.log(`${full} | ERROR ${e.message}`); }
}

// ---------- Node.js dist ----------
console.log('\n## Node.js dist (nodejs.org/dist/index.json)');
const idx = await get('https://nodejs.org/dist/index.json');
writeFileSync(join(raw, 'node_dist_index.json'), JSON.stringify(idx));
const byMajor = new Map();
for (const v of idx) { const m = v.version.split('.')[0]; if (!byMajor.has(m)) byMajor.set(m, v); }
for (const [m, v] of [...byMajor].sort((a, b) => parseInt(b[0].slice(1)) - parseInt(a[0].slice(1))).slice(0, 7)) {
  console.log(`${m} | latest ${v.version} | date ${v.date} | lts ${v.lts === false ? 'no' : v.lts} | npm ${v.npm} | has linux-armv7l ${v.files.includes('linux-armv7l')} | has win-x64-zip ${v.files.includes('win-x64-zip')}`);
}
// File list of the Node line installed on this machine.
const mine = 'v' + process.versions.node;
const sums = await (await fetch(`https://nodejs.org/dist/${mine}/SHASUMS256.txt`, { headers: UA })).text();
writeFileSync(join(raw, `node_${mine}_SHASUMS256.txt`), sums);
console.log(`files of ${mine}:`);
for (const line of sums.split('\n')) if (/armv7l|win-x64\.zip|win-x64\/node\.exe|win-arm64\.zip|win-x86\.zip/.test(line)) console.log('   ' + line.trim());

writeFileSync(join(out, 'registry_facts.json'), JSON.stringify({ fetched_at: new Date().toISOString(), npm: npmRows, pypi: pyRows, github: ghRows }, null, 2));
