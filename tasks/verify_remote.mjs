import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {valid} from '../src/parts.ts'
const out='output/v73/'
const patch=JSON.parse(readFileSync(out+'offline.json'))
assert(valid(patch))
assert.match(patch.note,/模拟/)
const server=serve(mkdtempSync(out+'trial-'))
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:800}})
 p.setDefaultTimeout(45000)
 await p.goto('http://127.0.0.1:'+server.address().port+'/#photo')
 await p.locator('.loading').waitFor({state:'hidden'})
 await p.getByRole('button',{name:'专业编辑'}).click()
 await p.locator('input[type=file]').setInputFiles(out+'offline.json')
 await p.getByText('已载入离线修订，核对后提交').waitFor()
 assert.equal(await p.getByLabel('拱梁宽度',{exact:true}).inputValue(),'1.02')
 await p.screenshot({path:out+'preview.jpg'})
 const db=await p.evaluate(async()=>await (await fetch('/api/state')).json())
 assert.equal(db.versions.length,1)
 assert.equal(db.proposals.length,0)
 console.log('PASS private patch preview, no submissions')
}finally{await browser.close();server.close()}
