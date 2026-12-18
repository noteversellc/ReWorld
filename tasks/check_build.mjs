import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {readFileSync,mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
const dir='output/v85/'
const job=n=>JSON.parse(readFileSync(dir+n+'.json'))
const blob=n=>readFileSync(dir+n+'.glb')
const queue=new Map()
const dispatch=async(key,payload,download)=>{
 if(payload){
  const n=payload.objects?.length?1:0
  if(n)assert.deepEqual(payload.objects,job(0).objects)
  queue.set(key,{n,payload})
  return {status:'queued'}
 }
 const {n,payload:p}=queue.get(key)
 if(download)return blob(n)
 if(p.parts)return {status:'review',reason:'测试',patch:{project:'minhang',base:p.base,changes:{arch:{width:1.22,color:'#FFAA22'}},note:'参数回归'}}
 if(p.note==='只改色')return {status:'built',reason:'测试',colors:{0:'#ff2233'},objects:[]}
 return {...job(n),colors:p.colors}
}
const s=serve(mkdtempSync(dir+'trial-'),true,dispatch)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:1200,height:780}})
 const url='http://127.0.0.1:'+s.address().port
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const click=name=>p.getByRole('button',{name,exact:true}).click({timeout:10000})
 const api=async(path,data,status=200)=>{
  const res=await p.request.post(url+'/api/'+path,{data,headers:{origin:url}})
  assert.equal(res.status(),status,await res.text())
  if(status===200)return res.json()
 }
 const state=async()=>await (await p.request.get(url+'/api/state')).json()
 await p.goto(url+'/?place=xuhui')
 await click('＋ 新建沙盘')
 await p.getByLabel('沙盘名称',{exact:true}).fill('虚构教学园')
 await click('创建本机草稿')
 await click('参与共建')
 await click('向后台模型提要求')
 for(let i=0;i<2;i++){
  if(i)await click('向模型提要求')
  await p.getByLabel('优化建议',{exact:true}).fill(i?'教学楼改四层砖红墙':'创建三层教学楼')
  await click(i?'生成修改版':'生成三维沙盘')
  await click('查询进度')
  await p.getByRole('button',{name:'查看当前沙盘'}).first().click()
  await p.locator('.remote canvas').waitFor()
  await p.waitForTimeout(750)
  await p.screenshot({path:dir+i+'.png'})
  assert.equal((await state()).places.at(-1).asset,job(i).digest)
  console.log('GLB',i,'active')
 }
 await click('对比上一版');await p.getByText('查看新版',{exact:true}).waitFor()
 p.once('dialog',d=>d.accept())
 await click('恢复上一版')
 await p.waitForEvent('load',{timeout:5000}).catch(()=>{})
 assert.equal((await state()).places.at(-1).asset,job(0).digest)
 async function build(project,text,anchor){
  const {id}=(await api('ideas',{project,text})).at(-1)
  await api('model',{project,id,build:true,send:true,anchor})
  return api('model',{project,id})
 }
 for(const text of ['只改色','新增建筑']){
  const r=await build('xuhui',text)
  assert.equal(r.status,'built')
  const raw=await (await p.request.get(url+'/models/'+r.asset+'.glb')).body()
  const doc=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)))
  assert.equal(doc.materials[0].pbrMetallicRoughness.baseColorFactor[0],1)
  assert.equal(doc.nodes.length,text==='只改色'?1:7)
  await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
 }
 assert.equal((await build('minhang','思源门')).status,'review')
 assert.equal((await state()).proposals.at(-1).changes.arch.width,1.22)
 assert.equal((await build('minhang','测试增建',[0,0,0])).status,'built')
 await p.goto(url)
 await click('参与共建')
 await click('隐藏增建')
 await click('显示增建')
 assert.deepEqual(errors,[])
 console.log('PASS compare, rollback, import paint and merge, gate proposal and layer')
}finally{await browser.close();s.close()}
