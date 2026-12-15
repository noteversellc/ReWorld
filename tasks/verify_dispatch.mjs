import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1200,height:800}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const check=async re=>assert.match(await p.locator('.dashboard').innerText(),re)
 const shot=async name=>{await p.waitForTimeout(2600);await p.screenshot({path:'output/'+name+'.jpg'});console.log(name)}
 p.setDefaultTimeout(60000)
 await p.goto(pathToFileURL('output/offline/闵行校区沙盘.html').href+'#vpp')
 await p.locator('main').waitFor({state:'hidden'})
 await click('互动');await click('全额调节');await check(/1496\.62/)
 await shot('dispatch')
 await click('快充接入');await click('3 辆');await check(/超限 50/)
 await click('调节一半');await check(/超限 25/)
 await click('全额调节');await check(/未超限/)
 await click('需求响应');await check(/0\/4/);await click('全额调节');await check(/4\/4/);await check(/74.75/)
 await click('资金流');await shot('response')
 await p.setViewportSize({width:390,height:844});await click('联动全景');await shot('dispatch-mobile')
 const grid=await p.locator('#site-6').boundingBox()
 assert.ok(grid.x>=0&&grid.x+grid.width<=390)
 await click('镜像');await check(/快照/);await click('回放');await p.locator('input').press('End');await check(/4\/4/)
 await click('充电站演示');await click('信息流');await click('← 返回多楼联动');await click('关闭电厂')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
