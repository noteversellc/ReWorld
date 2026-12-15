import {build} from 'vite'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Use the production React entry and bundle its assets without changing the hosted build.
const [pavers,normals,vehicle,model,rest,trees,buildOutput]=await Promise.all([
 readFile('public/pavers.jpg'),readFile('public/pavers-normal.jpg'),
 readFile('public/highland.glb.gz'),readFile('public/lakeside.glb.gz'),readFile('public/districts.glb.gz'),readFile('public/trees.json','utf8'),
 build({publicDir:false,build:{write:false,modulePreload:false,cssCodeSplit:false,
   rollupOptions:{output:{inlineDynamicImports:true}}}})
])
const {output}=buildOutput
assert.equal(output.length,3,'Offline package requires a single JS and CSS bundle plus index.html')
const script=output.find(f=>f.type==='chunk'&&f.isEntry).code
const css=output.find(f=>f.fileName.endsWith('.css')).source
const index=output.find(f=>f.fileName==='index.html').source
const html=index.replace(/<link rel="preload"[^>]*>/g,'').replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/,'')
 .replace(/<link [^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
 .replace('</html>',()=>`
<script id="pavers" type="application/octet-stream">${pavers.toString('base64')}</script>
<script id="pavers-normal" type="application/octet-stream">${normals.toString('base64')}</script>
<script id="highland-model" type="application/octet-stream">${vehicle.toString('base64')}</script>
<script id="campus-model" type="application/octet-stream">${model.toString('base64')}</script>
<script id="district-model" type="application/octet-stream">${rest.toString('base64')}</script>
<script id="campus-trees" type="application/json">${JSON.stringify(JSON.parse(trees))}</script>
<script type="module">${script.replace(/<\/script/gi,'<\\/script')}</script></html>`)
assert(!/<(script|link)\b[^>]*(src|href)="(?!data:)/i.test(html))
assert(html.includes('<style>')&&html.includes('id="campus-model"'))
const folder=process.env.OFFLINE_DIR||'output/offline'
await mkdir(folder,{recursive:true})
await writeFile(folder+'/闵行校区沙盘.html',html)
console.log('Offline React bundle:',Buffer.byteLength(html),'bytes')
