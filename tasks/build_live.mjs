import {remote} from '../studio/remote.mjs'
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
assert.equal(process.env.REWORLD_LIVE,'1')
const dir='output/v85/'
mkdirSync(dir,{recursive:true})
let objects=[]
for(const [n,note] of ['创建虚构校园示意。中心一座米白色三层教学楼，宽26深12高12米，南侧铺一条步道和两侧各一棵树，东侧放一个长椅。','仅把教学楼改为四层，高16米，外墙砖红色，其他全部保持原样。'].entries()){
 const path=dir+n
 const job={kind:'build',note,place:'虚构教学园',lat:0,lon:0,version:'测试'+n,objects,colors:{},materials:[],imported:false}
 if(!existsSync(path+'.key')){
  const key='studio-'+randomBytes(16).toString('hex')
  writeFileSync(path+'.key',key)
  console.log(n,await remote(key,job))
 }
 const key=readFileSync(path+'.key','utf8')
 for(let i=0;i<24;i++){
  const r=await remote(key)
  console.log(n,r.status,r.reason??'')
  if(r.status==='built'){
   writeFileSync(path+'.json',JSON.stringify(r))
   const blob=await remote(key,null,true)
   assert.equal(createHash('sha256').update(blob).digest('hex'),r.digest)
   writeFileSync(path+'.glb',blob)
   assert.equal(r.objects.find(o=>o.kind==='building').floors,3+n)
   if(n)assert.deepEqual(r.objects.filter(o=>o.kind!=='building'),objects.filter(o=>o.kind!=='building'))
   objects=r.objects
   break
  }
  assert(['queued','running'].includes(r.status))
  await new Promise(r=>setTimeout(r,7000))
 }
 assert(existsSync(path+'.glb'))
}
