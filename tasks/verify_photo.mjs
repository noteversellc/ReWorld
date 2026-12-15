import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1240,height:786}})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-1200));errors.push(m.text())}})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=async name=>{
  await p.waitForTimeout(1920)
  await p.screenshot({path:'output/photo-review/'+name+'.jpg',quality:95})
  if(['library','grid','lake','pavilion'].includes(name)){
   await p.screenshot({path:'output/photo-review/'+name+'-clean.jpg',quality:97,style:'header,aside,section,footer,body:after{visibility:hidden!important}'})
  }
  console.log(name)
  assert.deepEqual(errors,[])
 }
 await p.goto('http://127.0.0.1:5186')
 await p.locator('canvas').waitFor()
 await p.locator('main').waitFor({state:'hidden',timeout:120000})
 await shot('lake')
 for(const [id,label] of Object.entries({library:'包玉刚图书馆',grid:'智能电网大楼',pavilion:'燕云亭',portal:'包图正门',east:'致远湖',main:'主图书馆',gate:'南大门',track:'光明体育场'})){
  await click('片区导览')
  await click(label)
  await shot(id)
 }
 await click('进入阅览室')
 await shot('room')
 await click('退出阅览室')
 await p.setViewportSize({width:390,height:844})
 await click('思源湖')
 await shot('mobile')
 await click('校园全景')
 await shot('map')
}finally{await browser.close()}
