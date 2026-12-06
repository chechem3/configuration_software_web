// Collect the doc passages this research quotes, with their line numbers in the downloaded pages.
// Usage: node doc_excerpts.mjs <docsDir> <outFile>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [docs, outFile] = process.argv.slice(2);
const text = (f) => readFileSync(join(docs, f), 'utf8');
const md = (f, from, to) => {
  const lines = text(f).split('\n');
  return [`--- ${f}:${from}-${to}`, ...lines.slice(from - 1, to).map((l) => `    ${l}`)];
};
const html = (f, pats, max = 6) => {
  const lines = text(f).replace(/<[^>]*>/g, '').split('\n').map((l) => l.trim());
  return [`--- ${f}（去掉标签后，按关键词找的行）`, ...lines.filter((l) => pats.some((re) => re.test(l))).filter(Boolean).slice(0, max).map((l) => `    ${l.slice(0, 260)}`)];
};
const out = [
  '# 文档摘录',
  '',
  '下载日期 2026-12-06。Node 页面来自 https://nodejs.org/api/<名字>.md（"main"分支的最新文档，不是 22.22.3 的定版文档，条目里标了引入版本）。',
  'Python 页面来自 https://docs.python.org/3/library/<名字>.html（当时显示为 3.15.2 的文档）和 https://pip.pypa.io/en/stable/user_guide/（v26.3）。',
  '行号是下载文件里的行号。',
  '',
  '## Node：从 node_modules 找包',
  ...md('node_modules.md', 696, 720),
  '',
  '## Node：NODE_PATH',
  ...md('node_modules.md', 732, 744),
  '',
  '## Node：包和 package.json 的范围',
  ...md('node_packages.md', 46, 56),
  '',
  '## Node：三种写法决定 .js 是哪种模块',
  ...md('node_packages.md', 58, 106),
  ...md('node_packages.md', 198, 204),
  ...md('node_packages.md', 225, 230),
  '',
  '## Node：没有标记时按语法判断',
  ...md('node_packages.md', 108, 128),
  '',
  '## Node：直接执行 TypeScript（类型擦除）',
  ...md('node_typescript.md', 67, 98),
  ...md('node_typescript.md', 133, 158),
  ...md('node_typescript.md', 219, 235),
  '',
  '## Python：虚拟环境是什么',
  ...html('py_venv.html.html', [/lightweight/, /created on top of an existing/, /base.* Python/i]),
  '## Python：虚拟环境里的 site-packages 和 pyvenv.cfg',
  ...html('py_site.html.html', [/site-packages/, /pyvenv\.cfg/, /sys\.prefix/], 8),
  '## Python：sys.path 是怎么来的',
  ...html('py_sys.html.html', [/module search path is computed/, /PYTHONPATH/, /directory containing the script/, /installation-dependent/], 8),
  '## pip：推荐写法',
  ...html('py_pip_user_guide.html', [/python -m pip/], 4),
  '',
  '(完)',
];
writeFileSync(outFile, `${out.join('\n')}\n`);
console.log(out.join('\n'));
