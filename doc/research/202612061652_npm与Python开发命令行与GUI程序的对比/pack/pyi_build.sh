#!/usr/bin/env bash
# pyi_build.sh : build the same two CLIs with PyInstaller (one-directory and one-file) and record sizes and build times.
# Usage: bash pyi_build.sh <tempRoot>
#   tempRoot/bench/.venv   virtual environment that has pyinstaller installed
#   tempRoot/pack/python   sources (cli.py = standard library only, ports.py = uses pyserial)
set -u
ROOT="$1"
OUT="$ROOT/pack/out"
mkdir -p "$OUT"
LOG="$OUT/pyi_build.txt"
: > "$LOG"
log() { printf '%s\n' "$@" | tee -a "$LOG"; }
ms() { echo $(( ($(date +%s%N) - "$1") / 1000000 )); }
dsize() { du -sb "$1" | cut -f1; } # apparent size in bytes
PY="$ROOT/bench/.venv/Scripts/python.exe"
cd "$ROOT/pack/python" || exit 1

log "python $("$PY" -c 'import sys; print(sys.version.split()[0])')   PyInstaller $("$PY" -m PyInstaller --version 2>/dev/null | tr -d '\r')"

run_pyinstaller() { # <label> <distpath> <pyinstaller args...>
  local label="$1" dist="$2"
  shift 2
  local t
  t=$(date +%s%N)
  "$PY" -m PyInstaller --clean --noconfirm --log-level WARN --distpath "$dist" --workpath "build/$label" --specpath "spec/$label" "$@" > "$OUT/pyi_$label.txt" 2>&1
  local rc=$?
  log "$label: exit $rc, build $(ms "$t") ms, output $(dsize "$dist") bytes in $(find "$dist" -type f | wc -l) files"
  grep -i -E 'error|warning' "$OUT/pyi_$label.txt" | tr -d '\r' | head -4 | cut -c1-200 | tee -a "$LOG"
}

run_pyinstaller onedir   dist-onedir   cli.py
run_pyinstaller onefile  dist-onefile  --onefile cli.py
run_pyinstaller ports    dist-ports    --onefile ports.py

log ""
log "== files in the one-directory build (top 12 by size) =="
find dist-onedir -type f -printf '%s %P\n' | sort -rn | head -12 | awk '{printf "%10d  %s\n", $1, $2}' | tee -a "$LOG"
