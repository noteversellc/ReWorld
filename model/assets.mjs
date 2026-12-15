import {createHash} from 'node:crypto'
import {readFile, mkdir, writeFile, link, unlink, copyFile} from 'node:fs/promises'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'

const root=fileURLToPath(new URL('../',import.meta.url))
const manifest=JSON.parse(await readFile(new URL('assets.json',import.meta.url)))
const mode=process.argv[2]||'fetch'
if(!['fetch','check','stage'].includes(mode))throw Error('Expected fetch, check or stage')
const base=process.env.REWORLD_ASSET_BASE||'https://reworld.place/assets'
const mirror=process.env.REWORLD_ASSET_DIR
const stage=resolve(root,'output/reworld/assets',shaManifest())
function shaManifest(){return createHash('sha256').update(JSON.stringify(manifest)).digest('hex')}
const sha=data=>createHash('sha256').update(data).digest('hex')
function validate(name,data,entry){
 if(data.length!==entry.size||sha(data)!==entry.sha256)throw Error('Asset mismatch: '+name+' (local edits preserved)')
}
async function download(name,entry){
 if(mirror)return readFile(resolve(mirror,name))
 if(new URL(base).protocol!=='https:')throw Error('Asset mirror must use HTTPS')
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const r=await fetch(base+'/'+entry.sha256,{signal:AbortSignal.timeout(45000),redirect:'error'})
   if(!r.ok||!r.body)throw Error('HTTP '+r.status)
   const chunks=[]
   let size=0
   for await(const chunk of r.body){
    size+=chunk.length
    if(size>entry.size)throw Error('Oversized response')
    chunks.push(chunk)
   }
   return Buffer.concat(chunks)
  }catch(e){
   if(attempt===3)throw Error(name+': '+(e.cause?.message||e.message)+'; see README for offline restore')
   await delay(attempt*800)
  }
 }
}
async function ensure([name,entry]){
 if(!/^(public|studio)\/[\w.-]+$/.test(name)||!/^([0-9a-f]{64})$/.test(entry.sha256))throw Error('Invalid manifest')
 const file=resolve(root,name)
 let data
 try{data=await readFile(file)}catch(e){
  if(e.code!=='ENOENT'||mode!=='fetch')throw e
  data=await download(name,entry)
  validate(name,data,entry)
  await mkdir(dirname(file),{recursive:true})
  const temp=resolve(dirname(file),'.'+entry.sha256+'.'+process.pid)
  await writeFile(temp,data,{flag:'wx'})
  try{await link(temp,file)}catch(err){
   if(err.code!=='EEXIST')throw err
   validate(name,await readFile(file),entry)
  }finally{await unlink(temp)}
  console.log('Restored',name)
 }
 if(mode==='fetch'&&process.env.REWORLD_LOCAL_ASSETS==='1')return
 validate(name,data,entry)
 if(mode==='stage')await copyFile(file,resolve(stage,'asset-'+entry.sha256))
}
if(mode==='stage')await mkdir(stage,{recursive:true})
const queue=Object.entries(manifest)
await Promise.all(Array.from({length:3},async()=>{while(queue.length)await ensure(queue.shift())}))
if(mode==='stage')console.log(stage)
else console.log('ReWorld assets:',mode,Object.keys(manifest).length)
