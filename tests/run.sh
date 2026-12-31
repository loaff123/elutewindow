#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs >dist/core.json
python3 -B tests/reference.py >dist/oracle.json
cat dist/oracle.json
node tests/holdout.mjs >dist/holdout.json
node cli.mjs --example >dist/example.json
node cli.mjs dist/example.json >dist/report.json
node cli.mjs --verify dist/report.json
node cli.mjs --csv dist/example.json >dist/windows.csv
node cli.mjs dist/holdout-50.json >dist/interpolation.json
node cli.mjs --verify dist/interpolation.json
if [ "${BENCH:-0}" = 1 ];then
  node tests/bench.mjs >dist/bench.json
  node -e 'const {summary,p95ms,peakMiB}=require("./dist/bench.json");console.log({summary,p95ms,peakMiB})'
fi
if [ "${BROWSER:-0}" = 1 ];then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
