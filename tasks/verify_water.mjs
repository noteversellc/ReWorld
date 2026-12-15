import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1152,height:738}})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-1200));errors.push(m.text())}})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=async name=>{
  await p.waitForTimeout(2100)
  const frame=await p.screenshot({path:'output/playwright/water-'+name+'.jpg',quality:94})
  console.log(name)
  return frame
 }
 await p.goto('http://127.0.0.1:5186')
 await p.locator('canvas').waitFor()
 await p.locator('main').waitFor({state:'hidden',timeout:90000})
 const a=await shot('lake')
 assert.deepEqual(errors,[])
 for(const [id,label] of Object.entries({library:'包玉刚图书馆',pavilion:'燕云亭',east:'致远湖'})){
  await click('片区导览')
  await click(label)
  await shot(id)
 }
 await click('思源湖')
 await p.waitForTimeout(2600)
 const b=await shot('later')
 assert(!a.equals(b))
 await click('进入阅览室')
 await shot('room')
 await click('退出阅览室')
 await p.setViewportSize({width:390,height:844})
 await click('思源湖')
 await shot('mobile')
 await click('校园全景')
 await shot('map')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
