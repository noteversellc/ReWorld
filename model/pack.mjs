import {readFile,writeFile,rename} from 'node:fs/promises'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const raw=await readFile('model/campus.glb')
const packed=gzipSync(raw,{level:9})
assert(raw.equals(gunzipSync(packed)))
const file='public/campus.glb.gz'
await writeFile(file+'.tmp',packed)
await rename(file+'.tmp',file)
console.log('Lossless GLB',raw.length,'->',packed.length,'bytes')
