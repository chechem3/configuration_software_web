#!/usr/bin/env bash
# extract_quotes.sh : print the exact lines this research quotes from each downloaded documentation page.
# Usage: bash extract_quotes.sh <textDir> <rawDir>
#   <textDir>  documentation pages already converted to text with h2t.py (page.html -> page.txt)
#   <rawDir>   README / BUILDING.md files fetched as raw markdown (no conversion needed)
# Each block gives the source id used in the research document, the URL, the access date, and the lines.
# The pages themselves are not archived (they are other people's documents); only these lines are.
set -u
TXT="$1"
RAW="$2"
DATE='2026-12-06'

q() { # q <id> <url> <file> <maxLines> <ERE pattern>
  local id="$1" url="$2" f="$3" max="$4" pat="$5"
  echo "### [$id] $url"
  echo "accessed $DATE; local text: $(basename "$f")"
  grep -n -a -i -E "$pat" "$f" | cut -c1-760 | head -n "$max"
  echo
}

# qrange <id> <url> <file> <firstERE> <lastERE> : tables that come out one cell per line, joined again with spaces
qrange() {
  local id="$1" url="$2" f="$3" first="$4" last="$5"
  echo "### [$id] $url"
  echo "accessed $DATE; local text: $(basename "$f") (table cells joined with spaces)"
  sed -n "/^${first}\$/,/^${last}\$/p" "$f" | grep -v '^|$' | tr '\n' ' ' | fold -s -w 440
  echo
  echo
}

q S1 'https://nodejs.org/docs/latest-v22.x/api/single-executable-applications.html' "$TXT/sea_v22.txt" 24 'Stability: 1\.1|This feature allows the distribution|only supports running a|single embedded script using the CommonJS|It can only be used to load built-in|only be found in the file system will throw|must be the same as the one to which|generating cross-platform SEAs|must be set to false|import\(\) does not work|--experimental-sea-config sea-config|sentinel-fuse NODE_SEA_FUSE|signtool remove|certificate needs to be present'
q S1b 'https://nodejs.org/docs/latest-v22.x/api/single-executable-applications.html' "$TXT/sea_v22.txt" 8 'can only be used to load built-in modules|except require\.main|standalone JavaScript file to inject|system that does not have Node.js installed|not file based|same as the one to which'
q S2 'https://nodejs.org/api/single-executable-applications.html' "$TXT/sea.txt" 8 'Added built-in single executable|CommonJS or the ECMAScript Modules|cannot be loaded directly from the VFS|requires files on the real file|Added in: v26\.9\.0'
q S3 'https://nodejs.org/en/about/previous-releases' "$TXT/node_releases.txt" 6 'Historically \(up to Node\.js 26\)|Starting with Node\.js 27|Production applications should only|Latest LTS'
q S8 'https://nodejs.org/api/typescript.html' "$TXT/node_typescript.txt" 8 'Type stripping is enabled by default|Type stripping is now stable|execute TypeScript files that contain only|no type checking is performed|Added in: v22\.6\.0'
q S9 'https://nodejs.org/api/n-api.html' "$TXT/napi.txt" 4 'ABI\) stable across versions of Node\.js|C API that ensures ABI stability'
q S10 'https://nodejs.org/api/worker_threads.html' "$TXT/worker_threads.txt" 2 'Workers \(threads\) are useful for performing'
qrange S11 'https://devguide.python.org/versions/' "$TXT/devguide.txt" '3\.15' '3\.10'
q S12 'https://www.python.org/downloads/windows/' "$TXT/python_downloads_win.txt" 7 'Latest Python 3 Release|Python 3\.15\.2 - |Download Windows embeddable package'
q S13 'https://docs.python.org/3/whatsnew/3.15.html' "$TXT/whatsnew315.txt" 8 'PEP 803: Stable ABI for free-threaded builds|install free-threading support by default|tail-calling interpreter|UTF-8 as the default encoding'
q S14 'https://docs.python.org/3.14/whatsnew/3.14.html' "$TXT/whatsnew314.txt" 9 'Free-threaded Python is officially supported|no longer experimental|officially supported but still optional|roughly 5-10%|as the default or sole build of Python'
q S15 'https://docs.python.org/3/library/threading.html' "$TXT/threading.txt" 10 'Global Interpreter Lock, only one thread|only one thread can execute Python bytecode|multiprocessing or concurrent\.futures\.ProcessPoolExecutor|appropriate model if you want|free-threaded builds$|can disable the GIL|not available by default'
q S16 'https://docs.python.org/3/library/typing.html' "$TXT/typing.txt" 4 'does not enforce function and variable type annotations|They can be used by third party tools'
q S17 'https://docs.python.org/3/library/tkinter.html' "$TXT/tkinter.txt" 6 'Python 3\.15\.2 documentation$|standard Python interface to|^the Tcl/Tk GUI toolkit|minimum supported version|bundles Tcl/Tk'
q S17b 'https://docs.python.org/3.13/library/tkinter.html' "$TXT/tkinter313.txt" 4 'Python 3\.13\.[0-9]+ documentation$|tkinter — Python interface to'
echo "   occurrences of the word \"deprecated\" on that 3.13 page: $(grep -c -i 'deprecat' "$TXT/tkinter313.txt") (all on individual methods; none at module level)"
echo
q S18 'https://docs.python.org/3/using/windows.html' "$TXT/using_windows.txt" 8 'embedded distribution is a ZIP file|intended for acting as part of another|Tcl/Tk \(including all|pip and the Python documentation are not included|Using pip to manage dependencies as for a regular|Python install manager can be installed from'
q S19 'https://docs.python.org/3/license.html' "$TXT/pylicense.txt" 2 'Python Software Foundation License Version 2'
q S22 'https://packaging.python.org/en/latest/specifications/binary-distribution-format/' "$TXT/binary_dist.txt" 2 'cp33m'
q S23 'https://packaging.python.org/en/latest/specifications/platform-compatibility-tags/' "$TXT/wheel_tags.txt" 6 'tag format is \{python tag\}|cp: CPython|stable ABI is abi3|Platform tags are dependent'
q S24 'https://pyserial.readthedocs.io/en/latest/pyserial.html' "$TXT/pyserial.txt" 7 'provides backends|100% pure Python|Same class based interface|Working with or without receive timeout'
q S25 'https://github.com/serialport/node-serialport' "$RAW/serialport_readme.md" 3 'Access serial ports with JavaScript|all \[MIT licensed\]'
q S26 'https://github.com/node-usb/node-usb' "$RAW/node_usb_readme.md" 9 'WinUSB driver|Zadig|cannot use multiple drivers|prebuildify|subject to the \[LGPL\]|Does not support|Isochronous transfers'
q S27 'https://github.com/node-hid/node-hid' "$RAW/node_hid_readme.md" 8 'pre-built native library binaries|Linux ARM / Raspberry Pi|prebuilt-binaries not provided|prebuilt binary built on Debian|If a prebuild is not available'
q S28 'https://pyusb.readthedocs.io/en/latest/tutorial.html' "$TXT/pyusb_tutorial.txt" 8 'frontend-backend scheme|builtin backends for|should run on any platform|backend is an wrapper on a shared library|libusb 1\.0 \(default\)'
q S29 'https://python-can.readthedocs.io/en/stable/' "$TXT/pycan_index.txt" 4 'provides Controller Area Network support|runs any where Python runs|BeagleBone or RaspberryPi'
q S30 'https://github.com/sebi2k1/node-can' "$RAW/socketcan_readme.md" 3 'NodeJS SocketCAN extension|socket-based implementation of the CANbus'
q S31 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API' "$TXT/mdn_webserial.txt" 8 'Limited availability|Secure context|provides a way for websites to read from and write to serial|distinct from devices accessed via the WebUSB API|WebHID API'
q S32 'https://pyinstaller.org/en/stable/requirements.html' "$TXT/pyinstaller_platforms.txt" 8 'PyInstaller runs in Windows|graphical windowed apps|must compile a bootloader manually|When you install PyInstaller using pip'
q S33 'https://pyinstaller.org/en/stable/operating-mode.html' "$TXT/pyinstaller_ops.txt" 8 'single executable is a little slower|That is why a one-file app|^than a one-folder app|creates a temporary folder|named _MEIxxxxxx|uncompresses the support files|easier to diagnose problems in one-folder'
q S34 'https://pyinstaller.org/en/stable/usage.html' "$TXT/pyinstaller_usage.txt" 4 'cross-develop for Windows under GNU/Linux|free Wine environment'
q S35 'https://pyinstaller.org/en/stable/license.html' "$TXT/pyinstaller_license.txt" 3 'dual-licensing scheme|exception that allows you to use it to build commercial'
q S36 'https://nuitka.net/user-documentation/user-manual.html' "$TXT/nuitka.txt" 8 'You need a C compiler with support for C11|Visual Studio 2022|MinGW64 does not work with Python 3\.13|Python 3 \(3\.4 - 3\.15\)|supports the following operating systems|NSIS based installer'
q S37 'https://github.com/vercel/pkg' "$RAW/pkg_readme.md" 2 'has been deprecated with'
q S38 'https://www.electronjs.org/docs/latest/' "$TXT/electron_start.txt" 5 'Electron is a framework for building desktop applications|embedding Chromium and Node\.js|one JavaScript codebase|cross-platform apps that work on'
q S40 'https://v2.tauri.app/start/' "$TXT/tauri_start.txt" 4 'framework for building tiny, fast binaries|Smaller bundle size by using|virtually any frontend framework is compatible'
q S41 'https://v2.tauri.app/start/prerequisites/' "$TXT/tauri_prereq.txt" 4 'Microsoft C\+\+ Build Tools for development as well as|already installed on Windows 10|uses Microsoft Edge WebView2 to render'
q S42 'https://v2.tauri.app/develop/sidecar/' "$TXT/tauri_sidecar.txt" 6 'You may need to embed external binaries|We call this binary a sidecar|Common use cases are Python CLI|externalBin property|TARGET_TRIPLE suffix must exist'
q S43 'https://github.com/zauberzeug/nicegui' "$RAW/nicegui_readme.md" 3 'Python-based UI framework|acts as webserver \(accessed by the browser\) or in native mode'
q S44 'https://flet.dev/docs/publish/' "$TXT/flet_pack.txt" 4 'flet build command to package|PyInstaller-based route|Flutter is required to build'
q S45 'https://docs.streamlit.io/get-started/fundamentals/main-concepts' "$TXT/streamlit_fund.txt" 4 'reruns your|entire Python script from top to bottom|open in a new tab in your default web browser'
q S46 'https://learn.microsoft.com/en-us/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/' "$TXT/smartscreen.txt" 2 'reputation checks for apps'
q S47 'https://learn.microsoft.com/en-us/windows/win32/seccrypto/cryptography-tools' "$TXT/authenticode.txt" 2 'supports Microsoft Authenticode technology'
