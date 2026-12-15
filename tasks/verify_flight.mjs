import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const server=await preview({build:{outDir:'output/v53/web'},preview:{host:'127.0.0.1',port:5193}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:780}})
 const errors=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
 p.setDefaultTimeout(45000)
 const b=name=>p.getByRole('button',{name,exact:true})
 const click=name=>b(name).click()
 const shot=async name=>{await p.screenshot({path:'output/v53/'+name+'.jpg',quality:92});console.log(name,await p.locator('.readouts').allTextContents())}
 const offline=process.env.OFFLINE==='1'
 if(offline)await p.context().setOffline(true)
 const url=offline?pathToFileURL('output/v53/闵行校区沙盘.html').href:process.env.FLIGHT_URL||server.resolvedUrls.local[0]
 await p.goto(url+'#flight')
 await p.getByText('自由飞行',{exact:true}).waitFor()
 await shot('flight')
 await p.keyboard.down('w')
 await p.waitForFunction(()=>Number(document.querySelector('.readouts span:last-child b').innerText)>12)
 await p.keyboard.up('w')
 await click('自动巡航')
 await b('悬停').waitFor()
 await click('常速')
 await p.waitForFunction(()=>Number(document.querySelector('.readouts span:last-child b').innerText)>60)
 await shot('tour')
 await p.mouse.move(580,320);await p.mouse.down();await p.mouse.move(710,290,{steps:5});await p.mouse.up()
 await b('自动巡航').waitFor()
 await p.keyboard.press('Escape');await b('飞行模式').waitFor()
 await p.setViewportSize({width:390,height:844})
 await shot('mobile-nav')
 await click('飞行模式');await b('上升').waitFor()
 await p.getByText('自由飞行',{exact:true}).waitFor()
 const y=()=>p.locator('.readouts b').first().innerText().then(Number)
 const height=await y()
 const box=await b('上升').boundingBox()
 await p.mouse.move(box.x+20,box.y+20);await p.mouse.down()
 await p.waitForFunction(h=>Number(document.querySelector('.readouts b').innerText)>h+2,height)
 await p.mouse.up()
 await shot('mobile')
 await click('退出飞行')
 await click('进入阅览室');await b('退出阅览室').waitFor()
 assert.equal(await b('飞行模式').count(),0)
 await p.keyboard.press('Escape');await click('虚拟电厂');await b('关闭电厂').waitFor()
 await click('关闭电厂');await b('飞行模式').waitFor()
 assert.deepEqual(errors,[])
 console.log('flight checks passed')
}finally{await browser.close();server.httpServer.close()}
