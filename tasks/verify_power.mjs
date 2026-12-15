import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1100,height:690}})
 p.setDefaultTimeout(120000)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-900));errors.push(m.text())}})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=async name=>{
  await p.waitForTimeout(2600)
  await p.screenshot({path:'output/playwright/'+name+'.jpg',quality:93})
  console.log(name)
  assert.deepEqual(errors,[])
 }
 await p.goto(process.env.BASE_URL||'http://127.0.0.1:5186/')
 await p.locator('canvas').waitFor()
 await p.locator('main,.loading-detail').first().waitFor({state:'hidden'})
 console.log(await p.evaluate(()=>performance.getEntriesByType('mark').map(x=>[x.name,Math.round(x.startTime)])))
 await click('片区导览');await click('思源门');await shot('siyuan')
 await click('虚拟电厂');await click('充电站演示');await shot('vpp-energy')
 assert.ok(await p.locator('#network svg').evaluate(el=>el.clientHeight>400&&el.querySelectorAll('path[d]').length===12))
 await click('信息流');await shot('vpp-info')
 await click('资金流');await p.locator('input').press('End')
 assert.match(await p.locator('.dashboard').innerText(),/15\.00/)
 await shot('vpp-money');await click('充电桩');await shot('ev')
 await click('车位');await shot('bays')
 await click('光伏');await shot('pv')
 await p.setViewportSize({width:390,height:844});await click('能量流');await click('总览');await shot('vpp-mobile')
 await click('关闭电厂');await shot('siyuan-mobile')
}finally{await browser.close()}
