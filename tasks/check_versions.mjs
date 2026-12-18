import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdtempSync,mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/v93',{recursive:true})
const s=serve(mkdtempSync('output/v93/test-'),true)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+s.address().port
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({locale:'zh-CN'})
 p.setDefaultTimeout(12000)
 await p.goto(url+'/?place=xuhui')
 await p.locator('.remote canvas').waitFor()
 const post=async(path,data)=>{
  const r=await p.request.post(url+'/api/'+path,{headers:{origin:url},data})
  assert.equal(r.status(),200);return r.json()
 }
 const {id}=await post('draft?name=demo&lat=31&lon=121',{})
 await p.goto(url+'/?place='+id)
 await p.getByText('本机草稿',{exact:true}).waitFor()
 await post('attach?id='+id,readFileSync('studio/xuhui.glb'))
 await p.locator('.remote canvas').waitFor()
 await p.getByRole('button',{name:'参与共建'}).click()
 await p.getByText('下载原始 GLB ↓').waitFor()
 console.log('PASS pushed draft to model without navigation')
}finally{await b.close();s.close()}
