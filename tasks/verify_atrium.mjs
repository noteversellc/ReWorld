import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1160,height:730},offline:true})
 const errors=[]
 page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(-850));errors.push(m.text().slice(-850))}})
 page.setDefaultTimeout(90000)
 const file=pathToFileURL((process.env.REVIEW_ROOT||'.')+'/output/offline/闵行校区沙盘.html').href
 const button=name=>page.getByRole('button',{name,exact:true})
 async function shot(id){
  await page.waitForTimeout(2150)
  await page.screenshot({path:'output/playwright/v29/'+id+'.jpg',quality:96})
  console.log(id)
  assert.deepEqual(errors,[])
 }
 await page.goto(file+'#main-library')
 await button('进入中庭').click({trial:true})
 await shot('main')
 await button('进入中庭').click()
 await button('退出中庭').waitFor()
 await shot('atrium')
 await page.keyboard.down('s')
 await button('进入阅览室').waitFor()
 await page.keyboard.up('s')
 await button('片区导览').click()
 await button('主馆中庭').click()
 await button('退出中庭').waitFor()
 await page.waitForTimeout(1400)
 await button('退出中庭').click()
 await button('进入中庭').waitFor()
 await page.setViewportSize({width:390,height:844})
 await page.getByTitle('重置视角').click()
 await shot('mobile-main')
 await button('进入中庭').click()
 await button('退出中庭').waitFor()
 await shot('mobile-atrium')
 await page.keyboard.press('Escape')
 await button('片区导览').click()
 await button('包玉刚图书馆').click()
 await button('进入阅览室').click()
 await button('退出阅览室').waitFor()
 assert.deepEqual(errors,[])
 console.log('Both interiors ok')
}finally{await browser.close()}
