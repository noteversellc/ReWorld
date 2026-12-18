import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.env.SCENE_URL||'http://127.0.0.1:5188'
const out='output/v161/'+(base.startsWith('https:')?'live':'local')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
 const errors=[]
 let lists=0
 page.on('request',r=>{if(r.url().includes('/api/video/list'))lists++})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(60000)
 const btn=name=>page.getByRole('button',{name,exact:true})
 const panel=page.locator('#xdPanel')
 for(const [suffix,label] of [['','正面'],['?mode=photo','东口街景'],['?mode=astra','东口街景']]){
  const initial=lists
  await page.goto(base+'/xuedao'+suffix,{waitUntil:'domcontentloaded'})
  await btn('参与共建').waitFor()
  assert(await panel.isHidden())
  assert.equal(await btn('收起面板').count(),0)
  await btn(label).click()
  if(suffix)assert.equal(new URL(page.url()).search,suffix)
  await btn('全景').click()
  await page.evaluate(()=>window.testCanvas=document.querySelector('.stage canvas'))
  await btn('进入漫游').click()
  await btn('退出漫游').click()
  assert.equal(lists,initial,'Browsing must not load the private video list')
  await page.screenshot({path:out+'/'+(suffix.slice(6)||'base')+'.png'})
  await btn('参与共建').click()
  await panel.waitFor()
  if(!suffix){
   await btn('临街入口').click()
   await page.getByLabel('补充说明',{exact:true}).fill('浏览切换测试，未提交')
  }
  await btn('返回浏览').click()
  assert(await panel.isHidden())
  await btn('参与共建').click()
  if(!suffix)assert.equal(await page.getByLabel('补充说明',{exact:true}).inputValue(),'浏览切换测试，未提交')
  assert(await page.evaluate(()=>window.testCanvas===document.querySelector('.stage canvas')))
  await page.reload({waitUntil:'domcontentloaded'})
  await btn('参与共建').waitFor()
  assert(await panel.isHidden())
  console.log('PASS',suffix||'base','browse, walk, edit, return, reload')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
