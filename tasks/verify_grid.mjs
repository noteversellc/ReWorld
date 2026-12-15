import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
 const page=await browser.newPage({viewport:{width:1260,height:800}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const shot=async name=>{
  await page.waitForTimeout(2200)
  await page.screenshot({path:'output/playwright/grid-'+name+'.jpg',quality:92})
  console.log(name)
 }
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto('http://127.0.0.1:5186/#smart-grid')
 await page.locator('canvas').waitFor()
 await page.locator('main').waitFor({state:'hidden',timeout:90000})
 assert.match(await page.locator('footer div').innerText(),/智能电网大楼/)
 await shot('direct')
 await click('校园全景')
 await page.locator('[data-pin="18"]').waitFor({state:'visible'})
 await shot('map')
 await click('智能电网大楼')
 await shot('front')
 await page.mouse.move(600,420);await page.mouse.down()
 await page.mouse.move(510,442,{steps:4});await page.mouse.up()
 await shot('orbit')
 await click('片区导览')
 await click('智能电网大楼')
 await page.waitForTimeout(1900)
 assert.match(await page.locator('footer div').innerText(),/智能电网大楼/)
 await page.setViewportSize({width:390,height:844})
 await click('重置视角')
 await shot('mobile')
 await click('片区导览')
 await shot('menu')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
