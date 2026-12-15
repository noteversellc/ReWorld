#!/bin/sh
# Executed in a disposable Node container with only a public asset cache and output mount.
set -eu
npm ci --ignore-scripts --no-audit --no-fund
node --input-type=module <<'JS'
import {copyFile, mkdir, readFile} from 'node:fs/promises'
import {dirname} from 'node:path'
const manifest=JSON.parse(await readFile('model/assets.json','utf8'))
for(const [file,{sha256}] of Object.entries(manifest)){
 if(!/^(public|studio)\/[\w.-]+$/.test(file)||!/^([a-f0-9]{64})$/.test(sha256))throw Error('Invalid asset manifest')
 await mkdir(dirname(file),{recursive:true})
 try{await copyFile('/cache/asset-'+sha256,file)}catch(e){if(e.code!=='ENOENT')throw e}
}
JS
npm run studio:build
npm run assets:check
assets=$(node model/assets.mjs stage)
cp "$assets"/asset-* studio/trial.ts ops/trial/verify.mjs ops/trial/report.mjs \
  public/lakeside.glb.gz public/districts.glb.gz public/highland.glb.gz \
  public/pavers.jpg public/pavers-normal.jpg public/trees.json studio/earth.jpg studio/xuedao.glb \
  output/reworld/build/earth.html output/reworld/build/index.html output/reworld/build/offline.html \
  output/reworld/build/trial.html output/reworld/build/trialServer.mjs /out/
