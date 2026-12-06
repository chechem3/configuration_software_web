#!/usr/bin/env bash
# sea_build.sh : build Node.js single executable applications the way the Node 22 docs describe
# (blob -> copy of node.exe -> postject injection), and record sizes and build times.
# Usage: bash sea_build.sh <tempRoot>
#   tempRoot/pack/node   sources (cli.js, sumcsv2.ts, serial_probe.js, sea-config*.json)
#   tempRoot/node_modules has postject and esbuild
set -u
ROOT="$1"
OUT="$ROOT/pack/out"
mkdir -p "$OUT"
LOG="$OUT/sea_build.txt"
: > "$LOG"
log() { printf '%s\n' "$@" | tee -a "$LOG"; }
ms() { echo $(( ($(date +%s%N) - "$1") / 1000000 )); }
size() { stat -c %s "$1"; }
strip_ansi() { sed 's/\x1b\[[0-9;]*m//g' | tr -d '\r'; }
cd "$ROOT/pack/node" || exit 1

FUSE=NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
inject() { # inject <exe> <blob> : copy the running node binary, then inject the blob with postject
  local t
  t=$(date +%s%N)
  node -e "require('fs').copyFileSync(process.execPath, '$1')"
  log "  copy node.exe: $(ms "$t") ms"
  t=$(date +%s%N)
  "$ROOT/node_modules/.bin/postject" "$1" NODE_SEA_BLOB "$2" --sentinel-fuse "$FUSE" 2>&1 | strip_ansi | grep -v '^$' | head -4 | tee -a "$LOG"
  log "  postject inject: $(ms "$t") ms"
}

NODE_BIN="$(command -v node)"
log "node $(node -v) at $(cygpath -w "$NODE_BIN")"
log "node.exe size: $(size "$NODE_BIN") bytes"

log ""
log "== A. cli.js (CommonJS, built-in modules only) =="
t=$(date +%s%N); node --experimental-sea-config sea-config.json 2>&1 | tee -a "$LOG"; log "blob step: $(ms "$t") ms"
inject sumcsv.exe sea-prep.blob
log "blob size: $(size sea-prep.blob) bytes; exe size: $(size sumcsv.exe) bytes"

log ""
log "== B. sumcsv2.ts (TypeScript + commander + papaparse): esbuild bundle first, then same steps =="
t=$(date +%s%N); "$ROOT/node_modules/.bin/esbuild" sumcsv2.ts --bundle --platform=node --format=cjs --outfile=dist/sumcsv2.cjs 2>&1 | strip_ansi | grep -v '^$' | head -3 | tee -a "$LOG"; log "esbuild: $(ms "$t") ms"
log "bundle size: $(size dist/sumcsv2.cjs) bytes"
t=$(date +%s%N); node --experimental-sea-config sea-config-ts.json 2>&1 | tee -a "$LOG"; log "blob step: $(ms "$t") ms"
inject sumcsv2.exe sea-prep-ts.blob
log "exe size: $(size sumcsv2.exe) bytes"

log ""
log "== C. serial_probe.js (uses the native add-on behind the npm package serialport) =="
if "$ROOT/node_modules/.bin/esbuild" serial_probe.js --bundle --platform=node --format=cjs --outfile=dist/serial_probe.cjs > "$OUT/esbuild_serial.txt" 2>&1; then
  log "esbuild: ok ($(size dist/serial_probe.cjs) bytes bundle)"
else
  log "esbuild with the .node file bundled: failed ($(strip_ansi < "$OUT/esbuild_serial.txt" | head -8 | cut -c1-200 | tr '\n' ' ')), retrying with --external:*.node"
  "$ROOT/node_modules/.bin/esbuild" serial_probe.js --bundle --platform=node --format=cjs --external:*.node --outfile=dist/serial_probe.cjs > "$OUT/esbuild_serial.txt" 2>&1
  log "esbuild with --external:*.node: ok ($(size dist/serial_probe.cjs) bytes bundle)"
fi
log "lines of the bundle that mention the .node file / prebuilds lookup:"
grep -n 'bindings\.node\|prebuilds' dist/serial_probe.cjs | head -5 | cut -c1-220 | tee -a "$LOG"
printf '{"main":"dist/serial_probe.cjs","output":"sea-prep-serial.blob","useCodeCache":false,"disableExperimentalSEAWarning":true}' > sea-config-serial.json
node --experimental-sea-config sea-config-serial.json 2>&1 | tee -a "$LOG"
inject serialprobe.exe sea-prep-serial.blob
log "exe size: $(size serialprobe.exe) bytes"

log ""
log "== D. running the results on a small CSV (1000 data rows) =="
head -1001 "$ROOT/bench/data/data.csv" > "$ROOT/pack/small.csv"
for exe in sumcsv.exe sumcsv2.exe; do
  log "--- $exe ---"
  ./"$exe" "$ROOT/pack/small.csv" --group 1 --value 2 2>&1 | strip_ansi | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);console.log('rows',j.rows,'groups',j.groups.length,'runtime',j.runtime,'first',JSON.stringify(j.groups[0]))}catch(e){console.log(s.slice(0,600))}})" | tee -a "$LOG"
done
log "--- serialprobe.exe ---"
./serialprobe.exe > "$OUT/serialprobe_run.txt" 2>&1
log "exit code: $?"
strip_ansi < "$OUT/serialprobe_run.txt" | head -14 | cut -c1-300 | tee -a "$LOG"
log "--- the same program run with plain node ---"
node serial_probe.js 2>&1 | strip_ansi | tee -a "$LOG"

log ""
log "== E. does the injected copy keep Node's Authenticode signature? =="
SIGNTOOL="$(ls "/c/Program Files (x86)/Windows Kits/10/bin/"*/x64/signtool.exe 2>/dev/null | tail -1)"
if [ -n "$SIGNTOOL" ]; then
  # MSYS_NO_PATHCONV: without it Git Bash rewrites the /pa option into a path.
  for f in "$NODE_BIN" sumcsv.exe; do
    log "--- signtool verify /pa $(basename "$f") ---"
    MSYS_NO_PATHCONV=1 "$SIGNTOOL" verify /pa "$(cygpath -w "$f")" 2>&1 | strip_ansi | grep -v '^$' | head -8 | iconv -f GBK -t UTF-8 2>/dev/null | tee -a "$LOG"
  done
else
  log "signtool not found"
fi
