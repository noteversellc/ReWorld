import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/v82',{recursive:true})
const server=serve(mkdtempSync('output/v82/create-'),true)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port
try{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 for(const width of [1280,375]){
 const touch=width===375
 const p=await browser.newPage({locale:'zh-CN',hasTouch:touch,isMobile:touch,viewport:{width,height:800}})
 p.setDefaultTimeout(15000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{
  const proto=WebGL2RenderingContext.prototype,lookup=proto.getUniformLocation,write=proto.uniformMatrix4fv
  const views=new WeakSet()
  proto.getUniformLocation=function(program,name){
   const loc=lookup.call(this,program,name)
   if(loc&&name==='viewMatrix')views.add(loc)
   return loc
  }
  proto.uniformMatrix4fv=function(loc,transpose,m){
   if(views.has(loc)&&this.canvas.matches('.stage canvas'))window.eye=Array.from(m.slice(12,15))
   return write.call(this,loc,transpose,m)
  }
 })
 async function checkView(label){
  const button=name=>p.getByRole('button',{name,exact:true})
  await button('全景').click()
  const canvas=p.locator('.stage canvas')
  const panel=p.locator('#modelPanel')
  assert(await panel.isHidden())
  await button('参与共建').click()
  assert(await panel.isVisible())
  await button('返回浏览').click()
  assert(await panel.isHidden())
  await button('参与共建').click()
  await button('收起面板').click()
  assert(await panel.isHidden())
  await p.waitForTimeout(300)
  const before=await p.evaluate(()=>window.eye)
  assert(before)
  const {x,y,width:w,height:h}=await canvas.boundingBox()
  if(touch){
   for(let i=0;i<2;i++)await p.touchscreen.tap(x+w/2,y+h/2)
  }else await canvas.dblclick()
  await p.waitForTimeout(800)
  const after=await p.evaluate(()=>window.eye)
  assert.notDeepEqual(after,before,label+' double tap')
  assert(await panel.isHidden())
  await button('全景').click()
  assert.deepEqual(await p.evaluate(()=>window.eye),before)
  await button('展开面板').click()
  assert(await panel.isVisible())
  if(touch){
   await p.setViewportSize({width:667,height:375})
   await button('收起面板').click()
   await button('展开面板').click()
   await p.setViewportSize({width,height:800})
  }
  await p.screenshot({path:'output/v82/'+label+'-'+width+'.png'})
  assert.deepEqual(errors,[])
 }
 await p.goto(url+'/?place=xuhui')
 await checkView('existing')
 await p.getByText('＋ 新建沙盘').click()
 const dialog=p.getByRole('dialog')
 const submit=dialog.locator('.primary')
 await p.getByLabel('沙盘地点').selectOption('manual')
 await p.getByLabel('纬度',{exact:true}).fill('91')
 assert(await submit.isDisabled())
 await p.getByLabel('纬度',{exact:true}).fill('0')
 await p.getByLabel('经度',{exact:true}).fill('-122.5')
 assert(await submit.isEnabled(),'valid coordinates without GLB must allow creation')
 await submit.click()
 await p.getByText('本机草稿',{exact:true}).waitFor()
 const address=p.url()
 await p.reload()
 await p.getByText('本机草稿',{exact:true}).waitFor()
 await p.screenshot({path:'output/v82/draft-'+width+'.png'})
 const id=new URL(address).searchParams.get('place')
 const state=async()=>await (await p.request.get(url+'/api/state')).json()
 const draft=(await state()).places.find(q=>q.id===id)
 assert.equal(draft.lat,0);assert.equal(draft.lon,-122.5);assert(!draft.asset&&draft.name)
 const other=await browser.newContext({locale:'zh-CN'})
 await other.request.get(url+'/api/state')
 const upload={headers:{origin:url},data:readFileSync('studio/xuhui.glb')}
 assert.equal((await other.request.post(url+'/api/attach?id='+id,upload)).status(),403)
 await other.close()
 await p.getByRole('button',{name:'参与共建'}).click()
 await p.locator('input[type=file]').setInputFiles('studio/xuhui.glb')
 await checkView('attached')
 await p.getByText('下载原始 GLB ↓').waitFor()
 assert.equal(p.url(),address)
 assert.equal((await p.request.post(url+'/api/attach?id='+id,upload)).status(),409)
 await p.getByText('＋ 新建沙盘').click()
 await p.getByText('使用徐汇示例').click()
 await p.getByText('发布到本机').click()
 await p.waitForURL(u=>u.href!==address)
 await checkView('created')
 await p.getByText('下载原始 GLB ↓').waitFor()
 await p.close()
 console.log('PASS',width)
 }
 }finally{await browser.close()}
}finally{server.close()}
