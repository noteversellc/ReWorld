import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({offline:true,viewport:{width:960,height:620}})
 const requests=[],errors=[]
 page.on('request',r=>requests.push(r.url().slice(0,160)))
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,240));errors.push(m.text().slice(0,240))}})
 const file=pathToFileURL(resolve('output/offline/闵行校区沙盘.html')).href
 const button=name=>page.getByRole('button',{name,exact:true})
 page.setDefaultTimeout(90000)
 await page.goto(file)
 await page.locator('canvas').waitFor()
 await page.locator('main').waitFor({state:'hidden'})
 await page.waitForFunction(()=>performance.getEntriesByName('districts-parsed').length>0)
 await page.waitForTimeout(1800)
 await page.screenshot({path:'output/playwright/offline.jpg'})
 console.log('Loaded local file offline')
 for(const name of ['开启音乐','关闭音乐','进入阅览室','退出阅览室','片区导览','智能电网大楼'])await button(name).click()
 await page.waitForTimeout(2500)
 await page.screenshot({path:'output/playwright/offline-grid.jpg'})
 assert.match(await page.locator('footer div').innerText(),/智能电网大楼/)
 await page.setViewportSize({width:390,height:844})
 await button('片区导览').click()
 await button('南大门').click()
 await page.waitForTimeout(2300)
 await page.screenshot({path:'output/playwright/v22/gate-mobile.jpg'})
 assert.match(await page.locator('footer div').innerText(),/南大门/)
 await button('虚拟电厂').click()
 await button('充电站演示').click()
 await button('充电桩').click()
 await page.waitForTimeout(2300)
 await page.screenshot({path:'output/playwright/v22/charger-mobile.jpg'})
 await button('关闭电厂').click()
 assert.deepEqual(errors,[])
 assert.deepEqual(requests.filter(url=>!url.startsWith('blob:null/')),[file.slice(0,160)])
 console.log('Music, navigation, interior OK. Only local file and in-memory blobs requested.')
}finally{await browser.close()}
