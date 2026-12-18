import {remote} from '../studio/remote.mjs'
import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/v83',{recursive:true})
const live=process.env.REWORLD_LIVE==='1'
const existing=process.env.REWORLD_TEST_REPLY
const fixture=async(key,payload)=>payload?{status:'queued'}:existing?remote(existing):{status:'answered',reason:'仅用于界面回归'}
const s=serve(mkdtempSync('output/v83/test-'),true,live?undefined:fixture)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const url='http://127.0.0.1:'+s.address().port
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844}})
 const click=name=>p.getByRole('button',{name,exact:true}).click()
 await p.goto(url+'/?place=xuhui')
 await click('＋ 新建沙盘')
 await p.getByLabel('沙盘名称',{exact:true}).fill('徐汇校区（测试）')
 await click('创建本机草稿')
 await click('参与共建')
 await click('向后台模型提要求')
 await p.getByLabel('优化建议',{exact:true}).fill('希望复原校门，应该优先核实哪些细节？简短回答。')
 await p.getByLabel('发送方式').selectOption('ask')
 await click('仅咨询模型')
 const status=p.locator('.answer')
 await status.waitFor()
 console.log(await status.innerText())
 await p.waitForFunction(()=>document.querySelector('.answer p')?.textContent||/暂停|失败|未确认/.test(document.querySelector('.answer')?.innerText),null,{timeout:100000})
 console.log(await status.innerText())
 await status.scrollIntoViewIfNeeded()
 await p.screenshot({path:'output/v83/'+(live?'live':existing?'reply':'test')+'.png'})
 assert(await status.locator('p').innerText())
 await p.reload()
 await click('参与共建')
 await click('向模型提要求')
 await status.waitFor()
 assert(await status.locator('p').innerText())
 const visitor=await browser.newContext({locale:'zh-CN'})
 await visitor.request.get(url+'/api/state')
 const project=new URL(p.url()).searchParams.get('place')
 const response=await visitor.request.post(url+'/api/model',{headers:{origin:url},data:{id:1,project,send:true}})
 assert.equal(response.status(),403)
 console.log('PASS draft, reply, reload, permission')
}finally{await browser.close();s.close()}
