import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
mkdirSync('output/v88',{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({locale:'zh-CN',viewport:{width:1480,height:855}})
 p.on('pageerror',e=>console.error(e.message.slice(0,180)))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,190))})
 await p.goto('http://127.0.0.1:5188/earth')
 for(const [q,name,idx] of [['中国 四川 成都 学道街','xuedao',0],['中国 四川 成都 学道街','chunxi',1],['31.24249,121.48655','water',-1]]){
  await p.getByLabel('搜索地点',{exact:true}).fill(q)
  await p.getByRole('button',{name:'搜索',exact:true}).click()
  if(idx>=0)await p.locator('.found button').nth(idx).click()
  await p.getByText('创建并进入三维沙盘',{exact:true}).waitFor()
  await p.waitForTimeout(2600)
  await p.mouse.move(905,375);await p.mouse.wheel(0,240)
  await p.waitForTimeout(12000)
  await p.screenshot({path:'output/v88/'+name+'.jpg',quality:94})
  console.log(name,await p.locator('.atlasCard small').innerText())
 }
}finally{await b.close()}
