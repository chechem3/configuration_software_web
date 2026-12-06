// What can follow "node", and can node run TypeScript directly? Builds small files in <workDir>/cases and runs each one.
// Also inventories the built-in modules of Node and, if Python is installed, of Python. Read-only for the repo.
// Usage: node node_file_types.mjs <workDir>
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [workDir] = process.argv.slice(2);
const dir = join(workDir, 'cases');
mkdirSync(join(dir, 'pkg'), { recursive: true });
const o = [];
const p = (...a) => o.push(a.join(' '));
const run = (cmd, args, cwd = dir) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  const text = `${r.stdout}\n${r.stderr}`.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('at ') && !/^Node\.js v/.test(l));
  const first = text.find((l) => /Error|ERR_[A-Z_]+|Cannot|not supported|Unknown|Unsupported/.test(l)) ?? text.find((l) => !/^\(node:\d+\) Experimental Warning|^\(Use `node --trace-warnings/.test(l)) ?? '';
  return { code: r.status, first: first.replace(dir, '<cases>').slice(0, 150) };
};
const py = (args) => {
  const r = spawnSync('python', args, { cwd: dir, encoding: 'utf8' });
  return r.error ? null : r;
};

p(`node ${process.version}; python ${py(['--version'])?.stdout.trim() ?? 'not found'}`);
p('');
p('=== 1. 同一段 JavaScript 源码，放在不同扩展名的文件里，逐个用 node 执行 ===');
const files = {
  'a.js': 'console.log("a.js ok")',
  'b.mjs': 'import os from "node:os"; console.log("b.mjs ok", typeof os.EOL)',
  'c.cjs': 'const os = require("node:os"); console.log("c.cjs ok", typeof os.EOL)',
  d: 'console.log("no extension ok")',
  'e.txt': 'console.log("e.txt ok")',
  'h.json': '{"a":1}',
  'i.py': 'print("i.py ok")',
};
for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), `${text}\n`);
writeFileSync(join(dir, 'pkg', 'package.json'), '{"name":"m","private":true,"type":"module"}\n');
writeFileSync(join(dir, 'pkg', 'x.js'), 'import os from "node:os"; console.log("pkg/x.js runs as an ES module", typeof os.EOL)\n');
writeFileSync(join(dir, 'pkg', 'y.ts'), 'const n: number = 1; console.log("pkg/y.ts runs as an ES module", n)\n');
writeFileSync(join(dir, 'no-pkg.json'), JSON.stringify({ name: 'c', private: true, type: 'commonjs' }));
mkdirSync(join(dir, 'cjs'));
writeFileSync(join(dir, 'cjs', 'package.json'), '{"name":"c","private":true,"type":"commonjs"}\n');
writeFileSync(join(dir, 'cjs', 'z.js'), 'import os from "node:os"; console.log("cjs/z.js ok", typeof os.EOL)\n');
for (const f of [...Object.keys(files), join('pkg', 'x.js'), join('cjs', 'z.js')]) {
  const r = run(process.execPath, [f]);
  p(`  node ${f.padEnd(10)} 退出码 ${String(r.code).padEnd(3)} ${r.first}`);
}
const e = run(process.execPath, ['-e', 'console.log("eval ok")']);
p(`  node -e 'console.log("eval ok")'  退出码 ${e.code} ${e.first}`);
const pyRun = py(['i.py']);
if (pyRun) p(`  python i.py   退出码 ${pyRun.status} ${pyRun.stdout.trim()}   （同一份文件 node 不认，python 认）`);

p('');
p('=== 2. node 直接执行 TypeScript ===');
const ts = {
  't1_annot.ts': 'const n: number = 1; console.log("类型标注 ok", n)',
  't2_wrong.ts': 'const n: number = "我不是数字"; console.log("类型写错照样运行:", n)',
  't3_imp_ext.ts': 'import { v } from "./lib.ts"; console.log("相对导入带 .ts 扩展名 ok", v)',
  't4_imp_noext.ts': 'import { v } from "./lib"; console.log(v)',
  't5_enum.ts': 'enum E { A } console.log("enum", E.A)',
  't6_paramprop.ts': 'class A { constructor(public x: number) {} } console.log(new A(1).x)',
  't7_angle.ts': 'const x = <number>1; console.log(x)',
  't8_as.ts': 'const x = 1 as number; console.log("as 断言 ok", x)',
  't9_iface.ts': 'interface P { a: number }\nconst q: P = { a: 2 }; console.log("interface ok", q.a)',
  't10_generics.ts': 'function f<T>(x: T): T { return x } console.log("泛型 ok", f(3))',
  'lib.ts': 'export const v: number = 42',
};
for (const [name, text] of Object.entries(ts)) writeFileSync(join(dir, name), `${text}\n`);
for (const f of Object.keys(ts).filter((k) => k.startsWith('t'))) {
  const r = run(process.execPath, [f]);
  p(`  node ${f.padEnd(16)} 退出码 ${String(r.code).padEnd(3)} ${r.first}`);
}
p('  （t1–t10 的文件内容）');
for (const [name, text] of Object.entries(ts).filter(([k]) => k.startsWith('t'))) p(`    ${name}: ${text.replace(/\n/g, ' ⏎ ')}`);
const strip = run(process.execPath, ['--no-experimental-strip-types', 't1_annot.ts']);
p(`  node --no-experimental-strip-types t1_annot.ts  退出码 ${strip.code} ${strip.first}`);
const chk = run(process.execPath, ['--experimental-transform-types', 't5_enum.ts']);
p(`  node --experimental-transform-types t5_enum.ts  退出码 ${chk.code} ${chk.first}`);
const help = execFileSync(process.execPath, ['--help'], { encoding: 'utf8' }).split('\n').filter((l) => /strip-types|transform-types|type$/.test(l)).map((l) => l.trim());
p('  node --help 里与类型擦除有关的行:');
for (const l of help) p(`    ${l}`);

p('');
p('=== 3. 内置模块清单 ===');
const builtins = JSON.parse(execFileSync(process.execPath, ['-e', 'console.log(JSON.stringify(require("node:module").builtinModules))'], { encoding: 'utf8' }));
const plain = builtins.filter((b) => !b.startsWith('_')).sort();
p(`  Node ${process.version}: require('node:module').builtinModules 共 ${builtins.length} 项（去掉下划线开头的内部模块后 ${plain.length} 项）`);
p(`  ${plain.join(' ')}`);
const check = ['http', 'https', 'net', 'http2', 'os', 'fs', 'path', 'child_process', 'worker_threads', 'cluster', 'crypto', 'zlib', 'url', 'querystring', 'dns', 'tls', 'dgram', 'events', 'stream', 'timers', 'readline', 'assert', 'util', 'test', 'sqlite'];
p(`  本次对照里点名的模块在不在: ${check.map((c) => `${c}${plain.includes(c) ? '✓' : '✗'}`).join(' ')}`);
for (const c of ['sqlite', 'test', 'util']) {
  const r = run(process.execPath, ['-e', `const m = require("node:${c}"); console.log("node:${c} 可加载", ${c === 'util' ? 'typeof m.parseArgs' : c === 'sqlite' ? 'typeof m.DatabaseSync' : 'typeof m.test'})`]);
  p(`    node -e require("node:${c}")  退出码 ${r.code} ${r.first}`);
}
const csv = run(process.execPath, ['-e', 'try { require("node:csv") } catch (e) { console.log("node:csv:", e.code) }']);
p(`    ${csv.first}`);
const pyList = py(['-c', 'import sys, json; print(json.dumps(sorted(sys.stdlib_module_names)))']);
if (pyList?.status === 0) {
  const names = JSON.parse(pyList.stdout);
  p(`  Python: sys.stdlib_module_names 共 ${names.length} 项`);
  const pc = ['subprocess', 'threading', 'multiprocessing', 'socket', 'http', 'json', 'hashlib', 'zlib', 'csv', 'sqlite3', 'pathlib', 'tkinter', 'venv', 'asyncio', 'decimal', 'statistics', 'xml', 'email'];
  p(`  本次对照里点名的模块在不在: ${pc.map((c) => `${c}${names.includes(c) ? '✓' : '✗'}`).join(' ')}`);
} else p('  Python: 不可用');
p('  说明：两边的项数不能直接比多少，Node 把 http、https 这类分开计，Python 把 tkinter、idle、test 这类也计入。');

writeFileSync(join(workDir, 'node_file_types.txt'), `${o.join('\n')}\n`);
console.log(o.join('\n'));
