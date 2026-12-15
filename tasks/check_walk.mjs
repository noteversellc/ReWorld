import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const root='output/v86/'
const dir=readdirSync(root).filter(f=>f.startsWith('test-')).map(f=>root+f).find(f=>JSON.parse(readFileSync(f+'/db.json')).places.some(p=>p.geo?.count))
const place=JSON.parse(readFileSync(dir+'/db.json')).places.find(p=>p.geo)
const s=serve(dir)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1240,height:780}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:'+s.address().port+'/?place='+place.id)
 await page.locator('.remote canvas').waitFor()
 await page.waitForTimeout(1100)
 const shot=name=>page.screenshot({path:root+name+'.jpg',quality:92})
 await page.getByText('进入漫游',{exact:true}).click()
 await page.getByText('退出漫游',{exact:true}).waitFor()
 await shot('walk')
 await page.keyboard.down('w');await page.waitForTimeout(1200);await page.keyboard.up('w')
 await shot('walk-forward')
 await page.keyboard.press('Escape')
 await page.getByText('进入漫游',{exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS local GLB, walk, move, escape')
}finally{await browser.close();s.close()}
