import http from 'node:http'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {source} from './trial.ts'
const code=readFileSync(0,'utf8').trim()
const origin=process.env.TRIAL_ORIGIN
let cookie=''
async function call(path,expected,data){
 return new Promise((ok,fail)=>{
 const request=http.request({method:data?'POST':'GET',hostname:'127.0.0.1',port:5189,path,headers:{host:new URL(origin).host,origin,cookie}},r=>{
  if(r.statusCode!==expected){fail(Error(path+' '+r.statusCode));return}
  if(r.headers['set-cookie'])cookie=r.headers['set-cookie'][0].split(';')[0]
  const chunks=[]
  r.on('data',c=>chunks.push(c));r.on('end',()=>{console.log(path.slice(0,15),r.statusCode);ok(Buffer.concat(chunks))})
 })
 request.on('error',fail)
 request.end(data?JSON.stringify(data):undefined)
 })
}
assert.equal(JSON.parse(await call('/api/state',200)).guest,true)
assert.equal(JSON.parse(await call('/api/campus/state',200)).guest,true)
await call('/api/merge',403,{id:1,head:1})
await call('/login',200,{code})
assert.equal(JSON.parse(await call('/api/state',200)).me,11)
assert.equal(JSON.parse(await call('/api/trial',200,{action:'read'})).owner,false)
assert.equal(createHash('sha256').update(await call('/models/'+source+'.glb',200)).digest('hex'),source)
await call('/api/model',404,{})
await call('/logout',200,{})
assert.equal(JSON.parse(await call('/api/state',200)).guest,true)
