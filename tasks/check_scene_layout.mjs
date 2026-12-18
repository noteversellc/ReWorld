import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const base=process.env.SCENE_URL||'http://127.0.0.1:5188'
const remote=!!process.env.SCENE_URL
const projects=remote?['/xuedao','/sjtu']:['/?place=xuhui','/xuedao','/?place=minhang']
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'zh-CN',hasTouch:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(75000)
 const layouts=new Map()
 for(const path of projects){
  await p.goto(base+path,{waitUntil:'domcontentloaded'})
  const button=name=>p.getByRole('button',{name,exact:true})
  await button('参与共建').waitFor()
  assert(await p.locator('.stage+aside').isHidden())
  await button('参与共建').click()
  await button('全景').click()
  if(remote){
   await p.locator('header .offlineDownload').waitFor()
   await p.locator('header .earthLink').waitFor()
  }
  for(const [width,height] of [[1280,800],[375,812],[667,375]]){
   await p.setViewportSize({width,height})
   const panel=p.locator('aside')
   const canvas=p.locator('.stage canvas')
   const rect=await canvas.boundingBox()
   const sidebar=await panel.boundingBox()
   const toggle=await button('收起面板').boundingBox()
   assert(toggle.x>=rect.x&&toggle.x+toggle.width<=rect.x+rect.width+1)
   assert(toggle.y>=rect.y&&toggle.y+toggle.height<=rect.y+rect.height)
   assert(rect.x+rect.width<=sidebar.x||rect.y+rect.height<=sidebar.y)
   const dimensions=[rect.width,sidebar.width,sidebar.height,rect.y,rect.height]
   if(!remote)dimensions.splice(3)
   if(layouts.has(width))assert.deepEqual(dimensions,layouts.get(width))
   else layouts.set(width,dimensions)
   await button('收起面板').click()
   assert(await panel.isHidden())
   const expanded=await canvas.boundingBox()
   assert(expanded.width*expanded.height>rect.width*rect.height)
   await button('展开面板').click()
   assert(await panel.isVisible())
  }
  if(path.includes('xuhui')){
   await button('随手纠错').click()
   await p.locator('.chatComposer textarea').waitFor()
  }
  console.log('PASS',path)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
