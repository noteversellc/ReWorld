import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='output/v86/'
mkdirSync(dir,{recursive:true})
const s=serve(mkdtempSync(dir+'test-'),true)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:1240,height:780}})
 const errors=[]
 const url='http://127.0.0.1:'+s.address().port
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,240))})
 let failures=0
 p.on('response',r=>{if(r.status()>=400&&failures++<5)console.log(r.status(),decodeURIComponent(r.url()).slice(0,170))})
 p.on('console',m=>{if(m.type()==='error'&&failures++<5)console.log(m.text().slice(0,160))})
 p.setDefaultTimeout(40000)
 await p.goto(url+'/earth')
 const shot=n=>p.screenshot({path:dir+n+'.jpg',quality:86,timeout:15000})
 await p.waitForTimeout(7500)
 await shot('globe')
 await p.mouse.move(715,399);await p.mouse.down();await p.mouse.move(840,352,{steps:12});await p.mouse.up()
 await p.mouse.wheel(0,-180)
 await p.waitForTimeout(450)
 await shot('turned')
 await p.setViewportSize({width:390,height:844})
 await p.waitForTimeout(600)
 await shot('phone')
 await p.setViewportSize({width:1240,height:780})
 await p.getByLabel('搜索地点',{exact:true}).fill('上海交通大学')
 await p.getByRole('button',{name:'搜索',exact:true}).click()
 await p.locator('.found button').first().click()
 await p.waitForTimeout(6500)
 await shot('location')
 await p.mouse.click(755,386)
 await p.waitForTimeout(900)
 await p.getByText('创建并进入三维沙盘',{exact:true}).click()
 await p.waitForTimeout(3500)
 console.log((await p.locator('body').innerText()).slice(0,260))
 await Promise.race([p.locator('.remote canvas').waitFor(),p.locator('[role=alert]').waitFor().then(async()=>{throw Error(await p.locator('[role=alert]').innerText())})])
 await p.waitForTimeout(1200)
 await shot('district')
 const place=(await (await p.request.get(url+'/api/state')).json()).places.at(-1)
 console.log(place.geo)
 assert(place.geo.count>0)
 if(await p.getByText('进入漫游',{exact:true}).count()){
  await p.getByText('进入漫游',{exact:true}).click();await p.getByText('退出漫游',{exact:true}).waitFor()
  await p.keyboard.down('w');await p.waitForTimeout(800);await p.keyboard.up('w')
  await shot('walk')
  await p.keyboard.press('Escape')
  await p.getByText('进入漫游',{exact:true}).waitFor()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();s.close()}
