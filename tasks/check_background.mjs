import {serve} from '../studio/server.mjs'
import {readFileSync,mkdtempSync} from 'node:fs'
import {remote} from '../studio/remote.mjs'
import assert from 'node:assert/strict'
const dir='output/v85/'
const key=readFileSync(dir+'0.key','utf8')
const folder=mkdtempSync(dir+'background-')
const dispatch=async(_,payload,download)=>{
 if(payload){
  assert.equal(payload.kind,'build')
  assert.equal(payload.imported,false)
  return {status:'queued'}
 }
 return remote(key,null,download)
}
let server,url,cookie
async function start(){
 server=serve(folder,true,dispatch)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 url='http://127.0.0.1:'+server.address().port
 const r=await fetch(url+'/api/state')
 cookie??=r.headers.get('set-cookie').split(';')[0]
}
const post=async(path,data)=>{
 const resp=await fetch(url+'/api/'+path,{method:'POST',body:JSON.stringify(data),headers:{cookie,origin:url}})
 assert(resp.ok)
 return resp.json()
}
await start()
try{
 const {id:project}=await post('draft?name=Demo&lat=0&lon=0',{})
 const [{id}]=await post('ideas',{project,text:'虚构教学园'})
 await post('model',{id,project,send:true,build:true})
 await new Promise(r=>server.close(r))
 await start()
 for(let i=0;i<40;i++){
  await new Promise(r=>setTimeout(r,2500))
  const [entry]=await post('ideas',{project})
  if(entry.reply.status==='built'){
   assert.equal(entry.reply.asset,JSON.parse(readFileSync(dir+'0.json')).digest)
   assert(readFileSync(folder+'/'+entry.reply.asset+'.glb').equals(readFileSync(dir+'0.glb')))
   console.log('PASS restart, unattended SSH status and GLB transfer, checksum, local persistence')
   break
  }
  assert.equal(entry.reply.status,'queued')
  assert(i<39)
 }
}finally{server.close()}
