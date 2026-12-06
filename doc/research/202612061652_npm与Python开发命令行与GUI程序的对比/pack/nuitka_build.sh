#!/usr/bin/env bash
# nuitka_build.sh : compile cli.py with Nuitka (one-file and standalone) and record sizes and build times.
# Usage: bash nuitka_build.sh <tempRoot>
#   Nuitka needs a C compiler; on Windows it looks for Visual Studio through vswhere.
set -u
ROOT="$1"
OUT="$ROOT/pack/out"
mkdir -p "$OUT"
LOG="$OUT/nuitka_build.txt"
: > "$LOG"
log() { printf '%s\n' "$@" | tee -a "$LOG"; }
ms() { echo $(( ($(date +%s%N) - "$1") / 1000000 )); }
dsize() { du -sb "$1" | cut -f1; }
PY="$ROOT/bench/.venv/Scripts/python.exe"
cd "$ROOT/pack/python" || exit 1

log "python $("$PY" -c 'import sys; print(sys.version.split()[0])')   Nuitka $("$PY" -m nuitka --version 2>/dev/null | tr -d '\r' | head -3 | tr '\n' ';' | cut -c1-200))"

run_nuitka() { # <label> <outdir> <nuitka args...>
  local label="$1" dir="$2"
  shift 2
  local t
  t=$(date +%s%N)
  "$PY" -m nuitka --assume-yes-for-downloads --remove-output --output-dir="$dir" "$@" cli.py > "$OUT/nuitka_$label.txt" 2>&1
  local rc=$?
  log "$label: exit $rc, build $(ms "$t") ms, output $(dsize "$dir") bytes in $(find "$dir" -type f | wc -l) files"
  grep -i -E 'error|warning|compiler|msvc|Visual Studio|cl\.exe' "$OUT/nuitka_$label.txt" | tr -d '\r' | head -6 | cut -c1-200 | tee -a "$LOG"
}

run_nuitka onefile    dist-nuitka     --onefile
run_nuitka standalone dist-nuitka-std --standalone
