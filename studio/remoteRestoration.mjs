import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {existsSync,writeFileSync,readFileSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'

const hosts=fileURLToPath(new URL('../ops/reworld/known_hosts',import.meta.url))
const ssh=promisify(execFile)
export const pilot='54945e6e1e9b16439121'
const original='bc4f03e0fc930bd926380413bcf3af8f999b7898160b3a9999565ba79e7d8f9a'
const digest=b=>createHash('sha256').update(b).digest('hex')
async function readRemote(cmd){
 const {stdout}=await ssh('ssh',['-o','BatchMode=yes','-o','ConnectTimeout=12','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile="'+hosts+'"','root@172.245.250.66','cd /opt/reworld/restore && '+cmd],{encoding:'buffer',maxBuffer:12582912,timeout:90000})
 return stdout
}
export function restoration(dir,validate){
 const requests=new Map()
 async function retrieve(version){
  const index=resolve(dir,version?'xuedao-review-'+version+'.json':'xuedao-review.json')
  try{
   const meta=JSON.parse((await readRemote('python3 -B snapshot.py '+version)).toString())
   if(version&&meta.version!==version||meta.project!==pilot||meta.original!==original||!/^v[0-9]{3,9}$/.test(meta.version)||!/^[a-f0-9]{64}$/.test(meta.hash))throw Error('版本不正确')
   const file=resolve(dir,meta.hash+'.glb')
   const glb=existsSync(file)?readFileSync(file):await readRemote('cat '+meta.version+'/model.glb')
   if(digest(glb)!==meta.hash)throw Error('版本校验失败')
   validate(glb)
   const end=20+glb.readUInt32LE(12)
   const doc=JSON.parse(glb.subarray(20,end).toString())
   if(doc.buffers.some(b=>b.uri)||!doc.nodes.some(n=>n.name==='road'))throw Error('街区模型无效')
   if(!existsSync(file))writeFileSync(file,glb)
   writeFileSync(index+'.tmp',JSON.stringify(meta))
   renameSync(index+'.tmp',index)
   return meta
  }catch{
   if(existsSync(index))return {...JSON.parse(readFileSync(index,'utf8')),offline:true}
   throw Object.assign(Error('暂时无法取回后台版本。原沙盘未改动，请稍后重试。'),{status:503})
  }
 }
 return async(version='')=>{
  if(typeof version!=='string'||version&&!/^v[0-9]{3,9}$/.test(version))throw Object.assign(Error('无效版本'),{status:400})
  if(!requests.has(version))requests.set(version,retrieve(version).finally(()=>requests.delete(version)))
  return requests.get(version)
 }
}

export function watchRestoration(notify){
 let closed=false,child,timer,last
 function connect(){
  if(closed)return
  const args=['-o','BatchMode=yes','-o','ConnectTimeout=12','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=2','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile="'+hosts+'"','root@172.245.250.66','cd /opt/reworld/restore && python3 -u -B watch.py']
  child=execFile('ssh',args)
  let buf=''
  child.stdout.on('data',chunk=>{
   buf+=chunk
   while(buf.includes('\n')){
    const end=buf.indexOf('\n'),line=buf.slice(0,end);buf=buf.slice(end+1)
    if(line===last||closed)continue
    try{
     const [version,round,phase]=JSON.parse(line)
     if(/^v\d+$/.test(version)&&Number.isInteger(round)&&typeof phase==='string'){
      last=line;notify({version,round,phase})
     }
    }catch{}
   }
  })
  child.on('close',()=>{if(!closed)timer=setTimeout(connect,15000)})
 }
 connect()
 return ()=>{closed=true;clearTimeout(timer);child?.kill()}
}
