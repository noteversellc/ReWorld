import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='output/v71/'
mkdirSync(out,{recursive:true})
const dir=mkdtempSync(out+'test-')
const s=serve(dir,true)
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const url='http://127.0.0.1:'+s.address().port+'/'
 const identity=async()=>{
  const r=await fetch(url+'api/state')
  const cookie=r.headers.get('set-cookie').split(';')[0]
  return async(project,text)=>{const res=await fetch(url+'api/ideas',{method:'POST',headers:{cookie,origin:url.slice(0,-1)},body:JSON.stringify({project,text})});assert.equal(res.status,200);return res.json()}
 }
 const owner=await identity(),other=await identity()
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 const btn=name=>p.getByRole('button',{name,exact:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(url)
 await btn('参与共建').tap()
 await btn('提优化建议').tap()
 const field=p.getByLabel('优化建议',{exact:true})
 for(const line of ['湖面高光过亮','补建缺失的步道']){
  await field.fill(line)
  await btn('保存建议').tap()
  await p.getByText(line,{exact:true}).waitFor()
 }
 await p.screenshot({path:out+'ideas.jpg'})
 assert.equal((await owner('minhang')).length,2)
 assert.equal((await other('minhang')).length,0)
 assert.equal((await owner('xuhui')).length,0)
 assert(!(await (await fetch(url+'api/state')).text()).includes('湖面高光过亮'))
 await p.reload()
 await btn('参与共建').tap()
 await btn('提优化建议').tap()
 await btn('更多操作').tap()
 const [d]=await Promise.all([p.waitForEvent('download'),btn('导出对话 TXT').tap()])
 const txt=readFileSync(await d.path(),'utf8')
 assert.match(txt,/闵行校区[\s\S]*v1[\s\S]*湖面高光过亮[\s\S]*补建缺失的步道/)
 await btn('关闭').tap()
 await p.screenshot({path:out+'entry.jpg'})
 await p.goto(url+'?place=xuhui')
 await btn('参与共建').tap()
 await btn('提优化建议').tap()
 await field.fill('补拍校门侧面')
 await btn('保存建议').tap()
 await p.getByText('补拍校门侧面',{exact:true}).waitFor()
 assert.equal(await p.getByText('湖面高光过亮',{exact:true}).count(),0)
 assert.deepEqual(errors,[])
 console.log('PASS mobile, persistence, export, owner, visitor, project isolation')
}finally{await browser.close();s.close()}
