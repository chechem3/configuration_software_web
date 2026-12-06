#!/usr/bin/env bash
# 用同一段文本生成 .mjs / .js / .cjs 与不同 package.json 的组合，逐个用 node 执行。
# Build a small matrix of files from template.txt and run each one with node.
# The files differ only in extension and in the nearest package.json.
cd "$(dirname "$0")" || exit 1
T=template.txt
rm -rf cases
mkdir -p cases
mk() { # mk <case dir> <package.json text or ''> <file name>
  mkdir -p "cases/$1"
  if [ -n "$2" ]; then printf '%s\n' "$2" > "cases/$1/package.json"; fi
  cp "$T" "cases/$1/$3"
}
mk no-package_json '' x.mjs
mk no-package_json '' x.js
mk type-commonjs '{"name":"c","private":true,"type":"commonjs"}' x.js
mk type-commonjs '{"name":"c","private":true,"type":"commonjs"}' x.mjs
mk type-module '{"name":"m","private":true,"type":"module"}' x.js
mk type-module '{"name":"m","private":true,"type":"module"}' x.mjs
mk type-module '{"name":"m","private":true,"type":"module"}' x.cjs
echo "node $(node -v): every file below has the same text (a shebang line, one ESM import, one console.log)"
for f in cases/no-package_json/x.mjs cases/no-package_json/x.js cases/type-commonjs/x.js cases/type-commonjs/x.mjs cases/type-module/x.js cases/type-module/x.mjs cases/type-module/x.cjs; do
  d=$(dirname "$f")
  pj=$([ -f "$d/package.json" ] && tr -d '\n' < "$d/package.json" || echo "(no package.json)")
  out=$(node "$f" 2>&1)
  code=$?
  first=$(printf '%s\n' "$out" | head -1 | cut -c1-150)
  printf '%-34s nearest package.json: %-44s exit %d  %s\n' "$f" "$pj" "$code" "$first"
done
