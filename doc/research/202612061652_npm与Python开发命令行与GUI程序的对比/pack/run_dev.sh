#!/usr/bin/env bash
# run_dev.sh : compare how the serial / USB / HID libraries install and enumerate on this machine,
# for the npm packages (serialport, usb, node-hid) and the PyPI packages (pyserial, pyusb, hidapi).
# Usage: bash run_dev.sh <tempRoot>
#   tempRoot/node_modules      npm packages (already installed at the root)
#   tempRoot/bench/.venv       Python 3.15 venv that has pyserial, pyusb, hidapi installed
#   tempRoot/dev               the probe scripts (ports/usb/hid, .mjs and .py)
set -u
ROOT="$1"
OUT="$ROOT/pack/out"
mkdir -p "$OUT"
LOG="$OUT/devices.txt"
: > "$LOG"
log() { printf '%s\n' "$@" | tee -a "$LOG"; }
ms() { echo $(( ($(date +%s%N) - "$1") / 1000000 )); }
PY="$ROOT/bench/.venv/Scripts/python.exe"
PYNODE="$(cygpath -w "$ROOT/py315/python/python.exe")"
uv pip uninstall --quiet --python "$(cygpath -w "$PY")" libusb 2>/dev/null; true   # start from the "no backend installed" state so step 5 is reproducible
cd "$ROOT" || exit 1

log "== 1. prebuilt native binaries that came with the npm packages =="
for p in "@serialport/bindings-cpp" "node-hid"; do
  log "--- $p $(node -p "require('$p/package.json').version") (all platforms ship inside the package) ---"
  find "$ROOT/node_modules/$p" -name '*.node' -printf '%s|%P\n' | sort -t'|' -k2 | awk -F'|' '{printf "   %10d  %s\n", $1, $2}' | tee -a "$LOG"
done
log "--- usb $(node -p "require('usb/package.json').version") (native part is one optional package per platform) ---"
log "   optionalDependencies declared: $(node -p "Object.keys(require('usb/package.json').optionalDependencies).join(', ')")"
find "$ROOT/node_modules/@node-usb" -name '*.node' -printf '%s|%P\n' | awk -F'|' '{printf "   %10d  %s   (installed on this machine)\n", $1, $2}' | tee -a "$LOG"

log ""
log "== 2. what the PyPI packages put on disk =="
SP="$ROOT/bench/.venv/Lib/site-packages"
ver() { "$PY" -c "import importlib.metadata as m; print(m.version('$1'))" 2>/dev/null || echo "not installed"; }
log "pyserial $(ver pyserial): $(find "$SP/serial" -name '*.py' | wc -l) .py files, $(find "$SP/serial" \( -name '*.pyd' -o -name '*.dll' \) | wc -l) compiled files"
log "pyusb $(ver pyusb): $(find "$SP/usb" -name '*.py' | wc -l) .py files, $(find "$SP/usb" \( -name '*.pyd' -o -name '*.dll' \) | wc -l) compiled files"
log "hidapi $(ver hidapi) (import name hid):"
find "$SP" -maxdepth 2 \( -path "$SP/hid/*" -o -name '_hid*.pyd' -o -name 'hid*.pyd' \) -type f -printf '%s|%P\n' | sort -rn | head -8 | awk -F'|' '{printf "   %10d  %s\n", $1, $2}' | tee -a "$LOG"
log "libusb (the backend library pyusb needs on Windows): $(ver libusb)"

log ""
log "== 3. fresh install time, device libraries only (package caches already warm from earlier installs) =="
t=$(date +%s%N)
rm -rf "$ROOT/dev/npmfresh" && mkdir -p "$ROOT/dev/npmfresh" && (cd "$ROOT/dev/npmfresh" && npm init -y > /dev/null 2>&1 && npm install --no-audit --no-fund --loglevel=error serialport usb node-hid > npm.log 2>&1)
rc=$?
log "npm install serialport usb node-hid: exit $rc, $(ms "$t") ms, $(cd "$ROOT/dev/npmfresh" && npm ls --all --parseable 2>/dev/null | wc -l) packages in the tree"
grep -i -E 'gyp|build|warn|error' "$ROOT/dev/npmfresh/npm.log" | head -5 | cut -c1-200 | tee -a "$LOG"
t=$(date +%s%N)
rm -rf "$ROOT/dev/pipfresh" && uv venv --quiet --python "$PYNODE" "$ROOT/dev/pipfresh/.venv" && uv pip install --quiet --python "$(cygpath -w "$ROOT/dev/pipfresh/.venv/Scripts/python.exe")" pyserial pyusb hidapi
rc=$?
log "uv pip install pyserial pyusb hidapi: exit $rc, $(ms "$t") ms (includes creating the venv)"

log ""
log "== 4. enumeration =="
for name in ports usb hid; do
  log "--- node $name.mjs ---"
  node "dev/probe_$name.mjs" > "$OUT/dev_node_$name.json" 2> "$OUT/dev_node_$name.err"
  log "exit $?; $(tr -d '\r\n' < "$OUT/dev_node_$name.json" | cut -c1-760)"
  [ -s "$OUT/dev_node_$name.err" ] && head -5 "$OUT/dev_node_$name.err" | cut -c1-300 | tee -a "$LOG"
done
for name in ports usb hid; do
  log "--- python $name.py ---"
  "$PY" "dev/probe_$name.py" > "$OUT/dev_py_$name.json" 2> "$OUT/dev_py_$name.err"
  log "exit $?; $(tr -d '\r\n' < "$OUT/dev_py_$name.json" | cut -c1-760)"
  [ -s "$OUT/dev_py_$name.err" ] && head -8 "$OUT/dev_py_$name.err" | cut -c1-300 | tee -a "$LOG"
done

log ""
log "== 5. pyusb with the libusb-1.0.dll that ships inside the PyPI libusb package (path handed to get_backend explicitly) =="
uv pip install --quiet --python "$(cygpath -w "$PY")" libusb
log "libusb: $(ver libusb)"
find "$SP/libusb" -maxdepth 2 -type f -printf '%s|%P\n' 2>/dev/null | sort -rn | head -6 | awk -F'|' '{printf "   %10d  %s\n", $1, $2}' | tee -a "$LOG"
"$PY" dev/probe_usb.py --libusb-pkg > "$OUT/dev_py_usb_with_libusb.json" 2> "$OUT/dev_py_usb_with_libusb.err"
log "exit $?; $(tr -d '\r\n' < "$OUT/dev_py_usb_with_libusb.json" | cut -c1-760)"
[ -s "$OUT/dev_py_usb_with_libusb.err" ] && head -8 "$OUT/dev_py_usb_with_libusb.err" | cut -c1-300 | tee -a "$LOG"
exit 0
