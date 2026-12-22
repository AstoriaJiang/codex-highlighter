#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
node - "$tmp/test.html" <<'JS'
const fs=require('fs');
const parts=['anchors','conversations','storage','geometry','settings-entry','index'];
const bundle=parts.map(name=>fs.readFileSync('src/'+name+'.js','utf8').replace(/^import .*;$/gm,'').replace(/export (async function|function|const) /g,'$1 ')).join('\n');
fs.writeFileSync(process.argv[2],fs.readFileSync('tests/browser-fixture.html','utf8').replace('/* BUNDLE */',()=>bundle));
JS
"$CHROME" --headless --disable-gpu --disable-background-networking --no-first-run --no-default-browser-check --user-data-dir="$tmp/profile" --virtual-time-budget=7000 --dump-dom "file://$tmp/test.html" > "$tmp/result.html" 2>"$tmp/chrome.log" || { cat "$tmp/chrome.log"; exit 1; }
python3 - "$tmp/result.html" <<'PY'
import html,re,sys
s=open(sys.argv[1]).read();m=re.search(r'<pre id="result">(.*?)</pre>',s,re.S);r=html.unescape(m.group(1)) if m else 'No result';print(r);sys.exit(0 if r.endswith('ALL PASS') else 1)
PY
