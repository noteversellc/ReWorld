import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1200,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-400))})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=async name=>{await p.waitForTimeout(2200);await p.screenshot({path:'output/'+name+'.jpg',quality:90});console.log(name,errors)}
 p.setDefaultTimeout(90000)
 await p.goto(pathToFileURL('output/offline/闵行校区沙盘.html').href+'#vpp')
 await p.locator('main').waitFor({state:'hidden'})
 await p.locator('input').press('Home')
 await shot('solar-clear')
 await p.locator('input').press('End')
 for(const [name,key] of [['能量流','energy'],['资金流','money'],['价值流','value']]){
  await click(name)
  await shot('motion-'+key)
  const pos=()=>p.locator('.packet').evaluateAll(ns=>ns.map(n=>n.getCTM().e))
  const a=await pos()
  assert.ok(a.length>=6)
  await p.waitForTimeout(450)
  assert.notDeepEqual(a,await pos())
 }
 await click('关闭动效')
 assert.ok(await p.locator('#network svg').evaluate(s=>s.animationsPaused()))
 await click('开启动效')
 await click('快充接入')
 assert.equal(await p.locator('#network').getAttribute('data-cloud'),'0')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
