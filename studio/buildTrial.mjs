import {build} from 'vite'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const dir='output/reworld/build'
await mkdir(dir,{recursive:true})
const {output}=await build({root:resolve('studio'),publicDir:false,build:{
 write:false,cssCodeSplit:false,modulePreload:false,rollupOptions:{input:resolve('studio/trial.html'),output:{inlineDynamicImports:true}}
}})
const html=output.find(o=>o.fileName==='trial.html').source
 .replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/,'')
 .replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+output.find(o=>o.fileName.endsWith('.css')).source+'</style>')
 .replace('</body>',()=>'<script type="module">'+output.find(o=>o.type==='chunk').code.replace(/<\/script/gi,'<\\/script')+'</script></body>')
await writeFile(dir+'/trial.html',html)
const model=await readFile('studio/xuedao.glb')
const hash=createHash('sha256').update(model).digest('hex')
await writeFile(dir+'/Xuedao.html',html.replace('id="personal">null','id="personal">'+JSON.stringify({source:hash,shape:{door:0,roof:0},model:model.toString('base64')})))
const {build:bundle}=await import('esbuild')
await bundle({entryPoints:['studio/trialServer.mjs'],bundle:true,platform:'node',format:'esm',target:'node22',outfile:dir+'/trialServer.mjs'})
