import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
const shots={gate:'南大门',lake:'思源湖',library:'包玉刚图书馆',main:'主图书馆',east:'致远湖',grid:'智能电网大楼',track:'光明体育场',room:'进入阅览室',pavilion:'燕云亭',siyuan:'思源门',west:'西南学生公寓',north:'西北科研区',court:'东区教学楼群',labs:'东部实验区',northlife:'北部生活区',ee:'电院楼群',sw:'西南体育场',portal:'包图正门'}
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1140,height:700}})
 const errors=[]
 page.setDefaultTimeout(90000)
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-820))})
 await page.goto(process.env.BASE_URL||'http://127.0.0.1:5186/')
 await page.locator('canvas').waitFor()
 await page.waitForFunction(()=>performance.getEntriesByName('first-frame').length&&!document.querySelector('main,.loading-detail'))
 const button=name=>page.getByRole('button',{name,exact:true})
 const shot=async id=>{
  await page.waitForTimeout(2250)
  await page.screenshot({path:'output/playwright/v22/'+id+'.jpg',quality:95,style:'header,aside,section,footer,body:after,.pin{visibility:hidden!important}'})
  console.log(id,errors)
  assert.deepEqual(errors,[])
 }
 const args=process.argv.slice(2)
 for(const id of args.length?args:Object.keys(shots)){
  await button('片区导览').click()
  await page.locator('.zones').getByText(shots[id],{exact:true}).click()
  if(id==='room')await button('退出阅览室').waitFor()
  await shot(id)
  if(id==='gate'){
   await page.mouse.move(540,360)
   await page.mouse.down()
   await page.mouse.move(632,342,{steps:5})
   await page.mouse.up()
   await shot('gate-side')
  }
  if(id==='room'){await button('退出阅览室').click();await button('进入阅览室').waitFor()}
 }
} finally {await browser.close()}
