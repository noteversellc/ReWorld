import {serve} from '../studio/server.mjs'
import {mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=mkdtempSync('output/v61/api-')
let server,url
async function start(){
 server=serve(dir)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 url='http://127.0.0.1:'+server.address().port
}
async function client(){
 const response=await fetch(url+'/api/state')
 const cookie=response.headers.get('set-cookie').split(';')[0]
 return async(path,body,status=200)=>{
  const res=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{origin:url,cookie},body:body?JSON.stringify(body):undefined})
  assert.equal(res.status,status,path+' '+res.status)
  if(res.ok)return res.json()
 }
}
await start()
try{
 const owner=await client(),a=await client(),b=await client()
 const patch=width=>({project:'minhang',base:1,changes:{arch:{width,color:'#abcdef'}}})
 await a('propose',patch(999),400)
 await a('propose',{...patch(1.32),project:'xuhui'},400)
 await a('propose',patch(1.32))
 await b('propose',patch(1.18))
 await b('merge',{id:2,head:1},403)
 await owner('merge',{id:1,head:1})
 await owner('merge',{id:2,head:1},409)
 await owner('merge',{id:2,head:2},409)
 await a('restore',{id:1,head:2},403)
 await owner('reject',{id:2,head:2})
 await owner('merge',{id:2,head:2},409)
 await new Promise(r=>server.close(r))
 await start()
 const saved=await owner('state')
 assert.equal(saved.versions.at(-1).parts.arch.width,1.32)
 assert.equal(saved.proposals[1].state,'rejected')
 await owner('restore',{id:1,head:2})
 assert.deepEqual((await owner('state')).versions.at(-1).parts,saved.versions[0].parts)
 console.log('PASS permission checks, stale review, conflict, rejection, persistence, restore')
}finally{server.close()}
