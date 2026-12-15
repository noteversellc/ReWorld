import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/v82',{recursive:true})
const server=serve(mkdtempSync('output/v82/create-'),true)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port
try{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 for(const width of [1280,375]){
 const p=await browser.newPage({locale:'zh-CN',viewport:{width,height:800}})
 p.setDefaultTimeout(6000)
 await p.goto(url+'/?place=xuhui')
 await p.getByText('＋ 新建沙盘').click()
 const dialog=p.getByRole('dialog')
 const submit=dialog.locator('.primary')
 await p.getByLabel('沙盘地点').selectOption('manual')
 await p.getByLabel('纬度',{exact:true}).fill('91')
 assert(await submit.isDisabled())
 await p.getByLabel('纬度',{exact:true}).fill('0')
 await p.getByLabel('经度',{exact:true}).fill('-122.5')
 assert(await submit.isEnabled(),'valid coordinates without GLB must allow creation')
 await submit.click()
 await p.getByText('本机草稿',{exact:true}).waitFor()
 const address=p.url()
 await p.reload()
 await p.getByText('本机草稿',{exact:true}).waitFor()
 await p.screenshot({path:'output/v82/draft-'+width+'.png'})
 const id=new URL(address).searchParams.get('place')
 const state=async()=>await (await p.request.get(url+'/api/state')).json()
 const draft=(await state()).places.find(q=>q.id===id)
 assert.equal(draft.lat,0);assert.equal(draft.lon,-122.5);assert(!draft.asset&&draft.name)
 const other=await browser.newContext({locale:'zh-CN'})
 await other.request.get(url+'/api/state')
 const upload={headers:{origin:url},data:readFileSync('studio/xuhui.glb')}
 assert.equal((await other.request.post(url+'/api/attach?id='+id,upload)).status(),403)
 await other.close()
 await p.locator('input[type=file]').setInputFiles('studio/xuhui.glb')
 await p.getByText('下载原始 GLB ↓').waitFor()
 assert.equal(p.url(),address)
 assert.equal((await p.request.post(url+'/api/attach?id='+id,upload)).status(),409)
 await p.getByText('＋ 新建沙盘').click()
 await p.getByText('使用徐汇示例').click()
 await p.getByText('发布到本机').click()
 await p.waitForURL(u=>u.href!==address)
 await p.getByText('下载原始 GLB ↓').waitFor()
 await p.close()
 console.log('PASS',width)
 }
 }finally{await browser.close()}
}finally{server.close()}
