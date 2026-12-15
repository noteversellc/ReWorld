import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:800},offline:true})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-700));errors.push(m.text())}})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 const shot=async name=>{await p.waitForTimeout(2300);await p.screenshot({path:'output/'+name+'.jpg',quality:95});console.log(name);assert.deepEqual(errors,[])}
 p.setDefaultTimeout(90000)
 await p.goto(pathToFileURL('output/v31/闵行校区沙盘.html').href+'#charging')
 await p.locator('main').waitFor({state:'hidden'})
 await p.waitForFunction(()=>performance.getEntriesByName('highland-ready').length>0,null,{timeout:30000})
 await shot('v31-charge')
 await click('收起面板')
 for(const [i,name] of ['特斯拉 Model 3','小鹏 P7','蔚来 ET5','理想 L9'].entries()){
  await click(name);await shot('v31-'+i)
 }
 await click('← 返回多楼联动')
 await click('快充接入');await click('互动')
 const terminals=p.locator('.terminals button')
 for(let i=0;i<=3;i++){
  await click(i+' 辆')
  assert.equal(await p.locator('.terminals [data-active=true]').count(),i)
 }
 await terminals.first().click()
 await shot('v31-online')
 await terminals.last().click()
 await shot('v31-idle')
 await click('收起面板')
 await p.setViewportSize({width:390,height:844})
 await terminals.first().click();await shot('v31-mobile')
 await click('联动全景');await click('充电站演示')
 await click('← 返回多楼联动');await click('关闭电厂')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
