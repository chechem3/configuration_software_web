// 核对引擎包的来源：声明、锁文件、镜像站与官方源的元数据、下载包的哈希、已安装的副本、npm 的下载缓存。对仓库只读。用法见下一行。
// Where does the engine package come from and is the installed copy the published one?
// Read-only for the repo. Network: reads the packument of @meta2d/core@2.0.1 from the mirror and from the
// official registry, and downloads the tarball into a fresh folder under <workDir> (it is only hashed and listed).
// Usage: node meta2d_package_check.mjs <repo> <workDir>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [repo, workDir] = process.argv.slice(2);
// npm is the npm that ships with the running node, called through node (no shell needed)
const npm = (...args) => execFileSync(process.execPath, [join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), ...args], { encoding: 'utf8', cwd: repo }).trim();
const filesUnder = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name));
const lock = JSON.parse(readFileSync(join(repo, 'package-lock.json'), 'utf8'));
const pkgDir = join(repo, 'node_modules', '@meta2d', 'core');
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
const entry = lock.packages['node_modules/@meta2d/core'];
const o = [];
const p = (...a) => o.push(a.join(' '));

p(`checked at ${new Date().toISOString()}`);
p('--- declaration ---');
p(`web/package.json: ${readFileSync(join(repo, 'web', 'package.json'), 'utf8').match(/"@meta2d\/core":\s*"[^"]+"/)[0]}`);
p(`.npmrc: ${readFileSync(join(repo, '.npmrc'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('//') && !l.startsWith('#')).join(' | ')}`);
p(`npm config get registry: ${npm('config', 'get', 'registry')}`);
p(`npm config get cache: ${npm('config', 'get', 'cache')}`);
p(`package-lock.json entry: version ${entry.version}, resolved ${entry.resolved}`);
p(`  integrity ${entry.integrity}`);
p(`  dependencies ${JSON.stringify(entry.dependencies)}`);
const hosts = {};
let ws = 0;
let noUrl = 0;
for (const [k, v] of Object.entries(lock.packages)) {
  if (!k) continue;
  if (v.link) {
    ws++;
    continue;
  }
  if (!v.resolved) {
    noUrl++;
    continue;
  }
  const h = new URL(v.resolved).host;
  hosts[h] = (hosts[h] || 0) + 1;
}
p(`lock: lockfileVersion ${lock.lockfileVersion}; workspace entries ${ws}; third-party packages ${Object.values(hosts).reduce((a, b) => a + b, 0)}; hosts of their "resolved" URLs ${JSON.stringify(hosts)}${noUrl ? `; ${noUrl} entries without a "resolved" URL` : ''}`);

p('--- registry metadata ---');
const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
};
const mirror = await get('https://registry.npmmirror.com/@meta2d/core/2.0.1');
const official = await get('https://registry.npmjs.org/@meta2d/core/2.0.1');
for (const [name, j] of [['registry.npmmirror.com', mirror], ['registry.npmjs.org', official]]) {
  p(`${name}: tarball ${j.dist.tarball}`);
  p(`  integrity ${j.dist.integrity}`);
  p(`  shasum ${j.dist.shasum}; tarball size ${j.dist.size ?? 'not listed'} bytes; unpacked ${j.dist.unpackedSize} bytes; fileCount ${j.dist.fileCount}`);
  p(`  gitHead ${j.gitHead}; _npmVersion ${j._npmVersion}; _npmUser ${j._npmUser?.name}${j._npmUser?.trustedPublisher ? ' (trusted publisher via GitHub OIDC)' : ''}; published to ${j._npmOperationalInternal?.host ?? '?'}`);
}
p(`same integrity in lock, mirror and official registry: ${entry.integrity === mirror.dist.integrity && entry.integrity === official.dist.integrity}`);

p('--- the tarball itself ---');
const dl = join(workDir, `tarball_${Date.now()}`);
mkdirSync(dl, { recursive: true });
const tgz = Buffer.from(await (await fetch(mirror.dist.tarball)).arrayBuffer());
writeFileSync(join(dl, 'core-2.0.1.tgz'), tgz);
const sha512 = `sha512-${createHash('sha512').update(tgz).digest('base64')}`;
const sha1 = createHash('sha1').update(tgz).digest('hex');
p(`downloaded ${tgz.length} bytes from ${mirror.dist.tarball} into ${dl}`);
p(`computed sha512 ${sha512}`);
p(`computed sha1   ${sha1}`);
p(`matches lock / mirror / official: sha512 ${sha512 === entry.integrity}, sha1 ${sha1 === official.dist.shasum}`);
let count = '?';
try {
  // a relative name with cwd, so that neither bsdtar nor GNU tar reads the drive letter as a remote host
  count = execFileSync('tar', ['-tzf', 'core-2.0.1.tgz'], { encoding: 'utf8', cwd: dl }).trim().split('\n').length;
} catch (e) {
  p(`(tarball listing failed: ${String(e.message).split('\n')[0].slice(0, 120)})`);
}
p(`entries in the tarball: ${count}`);

p('--- installed copy ---');
p(`folder ${pkgDir}; package.json: name ${pkg.name}, version ${pkg.version}, description "${pkg.description}", main ${pkg.main}, types ${pkg.types}, license ${pkg.license}, repository ${pkg.repository?.url}`);
const files = filesUnder(pkgDir);
const byExt = {};
let bytes = 0;
for (const f of files) {
  const name = f.split('\\').join('/').split('/').pop();
  const ext = name === 'package.json' ? 'package.json' : name.endsWith('.d.ts') ? '.d.ts' : name.endsWith('.js.map') ? '.js.map' : name.endsWith('.js') ? '.js' : `other (${name})`;
  byExt[ext] = (byExt[ext] || 0) + 1;
  bytes += readFileSync(f).length;
}
p(`files on disk: ${files.length} (${JSON.stringify(byExt)}), ${bytes} bytes in total`);
p(`installed version equals lock and registry: ${pkg.version === entry.version && pkg.version === official.version}`);
const map = JSON.parse(readFileSync(join(pkgDir, 'src', 'meta2d.js.map'), 'utf8'));
p(`src/meta2d.js.map: sources[0] = ${map.sources[0]}, sourcesContent ${map.sourcesContent ? 'present' : 'absent'} (the TypeScript sources are not in the package)`);
p(`installed beside it (direct dependencies of the engine, as resolved in the lock): ${Object.keys(entry.dependencies).map((d) => `${d}@${lock.packages[`node_modules/${d}`]?.version ?? '?'}`).join(', ')}`);
p(`web/node_modules contains: ${readdirSync(join(repo, 'web', 'node_modules')).join(', ')} (the package itself is hoisted to the root node_modules)`);

p('--- npm download cache (read-only lookup) ---');
p(`cache folder from npm config; index entries mentioning the package:`);
const cache = npm('config', 'get', 'cache');
try {
  const keys = new Set();
  let record = null;
  for (const f of filesUnder(join(cache, '_cacache', 'index-v5'))) {
    for (const line0 of readFileSync(f, 'utf8').split('\n')) {
      const line = decodeURIComponent(line0);
      if (!line.includes('meta2d/core')) continue;
      const key = (line0.match(/"key":"make-fetch-happen:request-cache:([^"]*)"/) || [])[1];
      if (key) keys.add(key);
      if (line.includes('cdn.npmmirror.com/packages/@meta2d/core/2.0.1/core-2.0.1.tgz') && !record) record = line0;
    }
  }
  for (const k of [...keys].sort()) p(`  ${k}`);
  if (record) {
    const j = JSON.parse(record.slice(record.indexOf('{')));
    p(`  tarball cache record: integrity ${j.integrity}; fetched at ${new Date(j.time).toISOString()}; ${j.size} bytes; response url ${j.metadata?.url}`);
  }
} catch (e) {
  p(`  (cache lookup failed: ${String(e.message).slice(0, 120)})`);
}
writeFileSync(join(workDir, 'meta2d_package.txt'), `${o.join('\n')}\n`);
console.log(o.join('\n'));
