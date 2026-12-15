import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1080,height:690}})
const failures=[];p.on('pageerror',e=>failures.push(e.message))
p.on('console',msg=>{if(msg.type()==='error')failures.push(msg.text().slice(-600))})
await p.goto('http://127.0.0.1:5186')
await p.locator('canvas').waitFor()
await p.locator('main').waitFor({state:'hidden',timeout:60000})
if(!process.env.MOBILE_ONLY)for(const [name,label] of Object.entries({overview:'',campus:'校园全景',east:'致远湖',main:'主图书馆',gate:'南大门',pavilion:'燕云亭',portal:'包图正门',room:'进入阅览室',library:'退出阅览室',track:'光明体育场',courts:'东区教学楼群',west:'西南学生公寓',entry:'思源门',north:'西北科研区',lab:'东部实验区',residence:'北部生活区',engineering:'电院楼群',southwest:'西南体育场',smartgrid:'智能电网大楼'})){
 if(label){
   if(name==='east'){await p.locator('[data-pin="7"]').click();await p.waitForTimeout(1700)}
   else if(!['校园全景','进入阅览室','退出阅览室'].includes(label))await p.getByRole('button',{name:'片区导览'}).click()
   if(name!=='east')await p.getByRole('button',{name:label,exact:true}).click()
 }
 await p.waitForTimeout(2000)
 if(name==='campus')await p.locator('[data-pin="7"]').waitFor({state:'visible'})
 await p.screenshot({path:'output/playwright/'+name+'.jpg'})
 if(name==='room'){
   await p.mouse.move(500,350);await p.mouse.down();await p.mouse.move(610,340);await p.mouse.up()
   await p.keyboard.down('w');await p.waitForTimeout(550);await p.keyboard.up('w')
   await p.screenshot({path:'output/playwright/reading.jpg'})
 }
 console.log(name)
}
await p.getByText('开启音乐').click()
await p.getByText('关闭音乐').click()
await p.mouse.move(510,300);await p.mouse.down();await p.mouse.move(710,330);await p.mouse.up();await p.mouse.wheel(0,-300)
await p.keyboard.press('Escape')
await p.setViewportSize({width:390,height:844})
await p.locator('[data-pin="0"]').waitFor({state:'visible'})
await p.screenshot({path:'output/playwright/portrait.jpg'})
await p.getByRole('button',{name:'片区导览'}).click();await p.waitForTimeout(1800)
await p.screenshot({path:'output/playwright/mobile.jpg'})
if(failures.length)throw new Error(failures.join("\n"))
}finally{await b.close()}
