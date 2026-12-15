import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const server=await preview({build:{outDir:'output/v31/web'},preview:{host:'127.0.0.1',port:5189}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1560,height:940}})
 const errors=[],files=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-500))})
 page.on('response',r=>{if(r.status()!==200)errors.push(r.url());files.push(new URL(r.url()).pathname)})
 page.setDefaultTimeout(90000)
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto(server.resolvedUrls.local[0]+'#vpp')
 await page.locator('main').waitFor({state:'hidden'})
 assert.ok(!files.includes('/highland.glb.gz'))
 await click('充电站演示');await click('特斯拉 Model 3')
 await page.waitForFunction(()=>performance.getEntriesByName('highland-ready').length===1)
 await click('收起面板')
 await page.waitForTimeout(2500)
 await page.screenshot({path:'output/v31-web.jpg',quality:96})
 await click('总览');await page.waitForTimeout(2200);await click('充电桩')
 await page.waitForTimeout(2500)
 assert.equal(files.filter(v=>v==='/highland.glb.gz').length,1)
 for(const f of ['pavers.jpg','pavers-normal.jpg'])assert.ok(files.includes('/'+f))
 assert.deepEqual(errors,[])
 console.log('Web build OK',files)
}finally{await browser.close();await server.close()}
