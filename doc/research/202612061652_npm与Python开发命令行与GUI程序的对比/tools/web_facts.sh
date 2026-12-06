#!/usr/bin/env bash
# web_facts.sh : re-fetch the small structured data this research relies on and print the lines that were used.
# Every item is a public, unauthenticated endpoint. Output goes to stdout.
# Usage: bash web_facts.sh
set -u
UA='Mozilla/5.0 (research script) (npm-vs-python research)'
api() { curl -sL -m 40 -H 'User-Agent: research-script' -H 'Accept: application/vnd.github+json' "$1"; }

echo "# web facts, fetched $(date '+%Y-%m-%d %H:%M %z')"
echo
echo "## Node.js release schedule (nodejs/Release, schedule.json on main; fetched through cdn.jsdelivr.net)"
echo "source: https://github.com/nodejs/Release/blob/main/schedule.json"
api 'https://cdn.jsdelivr.net/gh/nodejs/Release@main/schedule.json' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);for(const k of ["v20","v22","v23","v24","v26"]) console.log(k, JSON.stringify(j[k]));});'
echo
echo "## Node.js published builds per release line (nodejs.org/dist/index.json)"
echo "source: https://nodejs.org/dist/index.json"
api 'https://nodejs.org/dist/index.json' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const idx=JSON.parse(s); const seen=new Set();
for(const v of idx){const m=v.version.split(".")[0]; if(seen.has(m)) continue; seen.add(m); if(!/^v(22|23|24|25|26|27)$/.test(m)) continue;
 console.log(`${m} | latest ${v.version} | date ${v.date} | lts ${v.lts===false?"no":v.lts} | npm ${v.npm} | arm builds: ${v.files.filter(f=>/arm/.test(f)).join(", ")}`);}
const first=idx.filter(v=>v.version==="v24.0.0")[0]; console.log(`first v24 release ${first.version} (${first.date}) has linux-armv7l: ${first.files.includes("linux-armv7l")}`);});'
echo
echo "## nodejs/node BUILDING.md platform list (GitHub contents API)"
for v in v22 v24 v26; do
  echo "--- $v ---"
  echo "source: https://github.com/nodejs/node/blob/$v.x/BUILDING.md"
  api "https://api.github.com/repos/nodejs/node/contents/BUILDING.md?ref=$v.x" | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s); const t=Buffer.from(j.content,"base64").toString("utf8").split("\n");
console.log("blob sha "+j.sha); t.forEach((l,i)=>{ if(/GNU\/Linux\s*\| *armv7|\*\*Experimental\*\*|For production applications|linux-armv7l|does not create releases for these platforms/.test(l)) console.log((i+1)+": "+l); });});'
done
echo
echo "## nodejs/unofficial-builds README (GitHub contents API, main)"
echo "source: https://github.com/nodejs/unofficial-builds/blob/main/README.md"
api 'https://api.github.com/repos/nodejs/unofficial-builds/contents/README.md?ref=main' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s); const t=Buffer.from(j.content,"base64").toString("utf8").split("\n");
t.forEach((l,i)=>{ if(/This project is experimental|linux-armv6l|linux-armv7/.test(l)) console.log((i+1)+": "+l.slice(0,330)); });});'
echo
echo "## Electron v45.6.1 release assets (GitHub releases API)"
echo "source: https://github.com/electron/electron/releases/tag/v45.6.1"
api 'https://api.github.com/repos/electron/electron/releases/tags/v45.6.1' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s); console.log("published "+j.published_at);
for(const a of j.assets||[]) if(/^electron-v45\.6\.1-(win32-x64|win32-arm64|linux-x64|linux-arm64)\.zip$/.test(a.name)) console.log(`${a.name}  ${a.size} bytes`);
console.log("linux-armv7l asset present: "+(j.assets||[]).some(a=>/armv7l/.test(a.name)));});'
echo
echo "## python-build-standalone latest release (GitHub releases API)"
echo "source: https://github.com/astral-sh/python-build-standalone/releases/latest"
api 'https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s); console.log("tag "+j.tag_name+" published "+j.published_at);
const a=(j.assets||[]).map(x=>x.name).filter(n=>/armv7-unknown-linux-gnueabihf-install_only\.tar\.gz$/.test(n));
console.log("armv7 (gnueabihf) install_only builds for Python: "+[...new Set(a.map(n=>n.match(/cpython-(\d+\.\d+)\./)[1]))].join(", "));
const ft=(j.assets||[]).map(x=>x.name).filter(n=>/-freethreaded-install_only\.tar\.gz$/.test(n));
console.log("freethreaded install_only builds: "+ft.length+" assets; Python minor versions: "+[...new Set(ft.map(n=>n.match(/^cpython-(\d+\.\d+)\./)[1]))].join(", ")+"; includes armv7 gnueabihf: "+ft.some(n=>/armv7-unknown-linux-gnueabihf-freethreaded/.test(n))+"; includes x86_64 Windows: "+ft.some(n=>/x86_64-pc-windows-msvc-freethreaded/.test(n)));
for(const x of j.assets||[]) if(/cpython-3\.15\.\d+\+20261201-(armv7-unknown-linux-gnueabihf|x86_64-pc-windows-msvc)-install_only\.tar\.gz$/.test(x.name)) console.log(`${x.name}  ${x.size} bytes`);});'
echo
echo "## Repository status (GitHub REST API, unauthenticated)"
echo "sources: https://api.github.com/repos/<owner>/<repo>   and   .../license"
for full in vercel/pkg nodejs/node python/cpython Nuitka/Nuitka; do
  api "https://api.github.com/repos/$full" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s); console.log(`'"$full"' | archived=${r.archived} | pushed_at ${r.pushed_at} | license(spdx) ${r.license&&r.license.spdx_id}`);});'
done
echo
echo "## nodejs/node LICENSE, first lines (GitHub contents API)"
echo "source: https://github.com/nodejs/node/blob/main/LICENSE"
api 'https://api.github.com/repos/nodejs/node/license' | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s); console.log(Buffer.from(j.content,"base64").toString("utf8").split("\n").slice(0,6).join("\n"));});'
