import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/v89',{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({locale:'zh-CN',viewport:{width:1050,height:750}})
 p.setDefaultTimeout(30000)
 let resolve
 const wait=new Promise(r=>resolve=r)
 await p.route('**/api/geocode?*',async route=>{await wait;await route.fulfill({json:[]})})
 await p.goto('http://127.0.0.1:5188/earth')
 const q=p.getByLabel('搜索地点',{exact:true})
 await q.fill('中国四川成都学道街39号')
 const before=await p.locator('.atlasPanel').boundingBox()
 await p.getByRole('button',{name:'搜索',exact:true}).click()
 await p.getByText('搜索中',{exact:true}).waitFor()
 const after=await p.locator('.atlasPanel').boundingBox()
 assert.equal(before.height,after.height)
 assert.equal(await p.locator('.atlasPanel [role=status]').count(),0)
 await p.locator('.atlasPanel').screenshot({path:'output/v89/search.png'})
 resolve()
 await p.getByText(/未找到地点/).waitFor()
 assert(await p.getByRole('button',{name:'搜索',exact:true}).isEnabled())
 console.log('PASS loading button, stable height, no textbox, recovery')
}finally{await b.close()}
