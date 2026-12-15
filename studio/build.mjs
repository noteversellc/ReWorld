import {build} from 'vite'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
const destination='output/reworld/build'
await mkdir(destination,{recursive:true})
const {output}=await build({root:resolve('studio'),publicDir:false,build:{
 write:false,cssCodeSplit:false,modulePreload:false,rollupOptions:{output:{inlineDynamicImports:true}}
}})
const style=output.find(o=>o.fileName.endsWith('.css')).source
const script=output.find(o=>o.type==='chunk').code
const html=output.find(o=>o.fileName==='index.html').source
 .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/,'')
 .replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+style+'</style>')
 .replace('</body>',()=>'<script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>')
if(!html.includes('type="module"'))throw Error('Missing entry')
const payload=await Promise.all(Object.entries({
 'campus-model':'lakeside.glb.gz','district-model':'districts.glb.gz','highland-model':'highland.glb.gz',
 'pavers':'pavers.jpg','pavers-normal':'pavers-normal.jpg','campus-trees':'trees.json'
}).map(async ([id,name])=>'<script type="application/octet-stream" id="'+id+'">'+(await readFile('public/'+name)).toString(id==='campus-trees'?'utf8':'base64')+'</script>'))
await writeFile(destination+'/index.html',html)
await writeFile(destination+'/offline.html',html.replace('<div id="studio">',()=>payload.join('')+'<!--REVISION--><div id="studio">'))
const earth=await build({root:resolve('studio'),publicDir:false,build:{
 write:false,cssCodeSplit:false,modulePreload:false,rollupOptions:{input:resolve('studio/earth.html'),output:{inlineDynamicImports:true}}
}})
const assets=earth.output
const page=assets.find(o=>o.fileName==='earth.html').source
 .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/,'')
 .replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+assets.find(o=>o.fileName.endsWith('.css')).source+'</style>')
 .replace('</body>',()=>'<script type="module">'+assets.find(o=>o.type==='chunk').code.replace(/<\/script/gi,'<\\/script')+'</script></body>')
await writeFile(destination+'/earth.html',page)
await import('./buildTrial.mjs')
