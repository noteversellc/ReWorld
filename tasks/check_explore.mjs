import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root='output/v92/'
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(root+'trial-')
const target=JSON.parse(readFileSync('output/v91/target.json'))
const place={...target,id:'explore',owner:'local',geo:{count:53}}
copyFileSync('output/v91/base.glb',dir+'/'+place.asset+'.glb')
writeFileSync(dir+'/db.json',JSON.stringify({places:[place],proposals:[],versions:[]}))
const server=serve(dir)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({locale:'zh-CN',viewport:{width:1360,height:840}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,200))})
 p.setDefaultTimeout(60000)
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=name=>p.screenshot({path:root+name+'.jpg',quality:90})
 await p.addInitScript(()=>{
  const proto=WebGL2RenderingContext.prototype,lookup=proto.getUniformLocation,write=proto.uniformMatrix4fv
  const views=new WeakSet()
  proto.getUniformLocation=function(program,name){
   const loc=lookup.call(this,program,name)
   if(loc&&name==='viewMatrix')views.add(loc)
   return loc
  }
  proto.uniformMatrix4fv=function(loc,transpose,m){
   if(views.has(loc))window.eyeX=-(m[0]*m[12]+m[1]*m[13]+m[2]*m[14])
   return write.call(this,loc,transpose,m)
  }
 })
 await p.goto('http://127.0.0.1:'+server.address().port+'/?place=explore')
 await p.locator('.remote canvas').waitFor()
 await p.waitForTimeout(2500);p.on('response',r=>{if(r.url().includes('tile'))console.log(r.status(),r.url())})
 await click('全景')
 const originX=await p.evaluate(()=>window.eyeX)
 await p.locator('.exploreOpen').click()
 await click('探索东侧街区 1,0')
 await p.waitForTimeout(4000);console.log(await p.locator('.frontier').innerText());await shot('progress');await p.getByText('0.18 km²').waitFor({timeout:28000}).catch(async e=>{console.log(await p.locator('.frontier').innerText());throw e})
 await click('全景')
 assert(Math.abs(await p.evaluate(()=>window.eyeX)-originX-300)<1,'Overview follows current block')
 await shot('east')
 await click('探索北侧街区 1,-1')
 await p.getByText('0.27 km²').waitFor()
 await click('回到起点')
 await p.waitForTimeout(500)
 await shot('expanded')
 await p.route('**/api/tile?*',r=>r.abort())
 await p.reload()
 await p.locator('.exploreOpen').click()
 await p.getByText('0.27 km²').waitFor()
 await click('查看东侧街区 1,0')
 await click('进入漫游')
 await p.getByText('退出漫游').waitFor()
 await shot('walking')
 await p.keyboard.press('Escape')
 await p.getByText('进入漫游',{exact:true}).waitFor()
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 assert.deepEqual(errors,[])
 console.log('PASS three blocks, two expansions, offline cache, walk and return')
}finally{await b.close();server.close()}
