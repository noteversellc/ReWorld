import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const out=resolve('output/v61')+'/'
const dir=mkdtempSync(out+'trial-')
const server=serve(dir)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port+'/'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
async function user(offline=false){
 const context=await browser.newContext({locale:'zh-CN',viewport:{width:1240,height:760},offline,acceptDownloads:true})
 const p=await context.newPage()
 p.setDefaultTimeout(31000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,160))})
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,180))}})
 return p
}
const b=(p,name)=>p.getByRole('button',{name,exact:true})
const ready=async p=>{if(!p.url().startsWith('file:'))await b(p,'参与共建').click();await b(p,'思源门').waitFor();await p.locator('.loading').waitFor({state:'hidden'});if(!p.url().startsWith('file:')){await b(p,'思源门').click();await b(p,'专业编辑').click();await p.locator('output').first().waitFor()}}
const state=async p=>p.evaluate(async()=>await (await fetch('/api/state')).json())
const shot=async(p,name)=>{await p.screenshot({path:out+name+'.jpg',quality:91});console.log(name)}
async function save(p,loc,name){
 const [d]=await Promise.all([p.waitForEvent('download'),loc.click()])
 await d.saveAs(out+name)
}
async function modify(p,name,value){
 const loc=p.getByLabel(name,{exact:true})
 await loc.fill(value)
 await p.waitForFunction(val=>Array.from(document.querySelectorAll('output')).some(e=>e.textContent===val+' m'),value)
 await p.waitForTimeout(500)
}
async function merge(p,id){
 await b(p,'审核').click()
 await p.locator('button.item').filter({hasText:'#'+id+'　'}).click()
 await b(p,'合并并发布').click()
 await p.getByText('已合并并发布').waitFor()
}
try{
 const maint=await user()
 await maint.goto(url);await ready(maint)
 const owner=(await state(maint)).me
 await shot(maint,'origin')
 await save(maint,b(maint,'导出当前思源门 GLB ↓'),'original.glb')
 await save(maint,maint.getByText('下载离线版 HTML ↓'),'Minhang-v1.html')
 await maint.goto('about:blank')
 const editor=await user(true)
 await editor.goto(pathToFileURL(out+'Minhang-v1.html').href)
 await ready(editor)
 await modify(editor,'拱梁宽度','1.46')
 await editor.getByLabel('修订说明',{exact:true}).fill('加宽主拱')
 await shot(editor,'offline')
 await save(editor,b(editor,'导出当前思源门 GLB ↓'),'edited.glb')
 await save(editor,b(editor,'保存修改文件'),'arch.json')
 assert.deepEqual(Object.keys(JSON.parse(readFileSync(out+'arch.json')).changes),['arch'])
 await editor.close()
 const contributor=await user()
 await contributor.goto(url)
 await ready(contributor)
 assert.notEqual((await state(contributor)).me,owner)
 await contributor.locator('input[type=file]').setInputFiles(out+'arch.json')
 await b(contributor,'提交修改建议').click()
 await contributor.getByText('已提交，等待维护者审核').waitFor()
 await b(contributor,'专业编辑').click()
 await modify(contributor,'拱梁宽度','1.25')
 await b(contributor,'提交修改建议').click()
 await contributor.getByText('已提交，等待维护者审核').waitFor()
 await b(contributor,'＋ 新建沙盘').click()
 await b(contributor,'使用徐汇示例').click()
 await contributor.locator('.thumb canvas').waitFor()
 await contributor.waitForTimeout(600)
 await shot(contributor,'create')
 const requests=[]
 contributor.on('request',req=>requests.push(new URL(req.url()).pathname))
 await b(contributor,'发布到本机').click()
 await contributor.locator('.remote canvas').waitFor()
 await contributor.waitForTimeout(850)
 await shot(contributor,'xuhui')
 assert(!requests.some(r=>/trees|districts|lakeside|highland|pavers/.test(r)))
 const db=await state(contributor)
 assert.equal(db.places.length,2);assert.equal(db.me,db.places[1].owner)
 const address=contributor.url()
 await b(contributor,'参与共建').click()
 await save(contributor,contributor.getByText('下载原始 GLB ↓'),'xuhui.glb')
 assert(readFileSync(out+'xuhui.glb').equals(readFileSync('studio/xuhui.glb')))
 await contributor.getByLabel('切换沙盘').selectOption('minhang')
 await ready(contributor);await b(contributor,'审核').click()
 await contributor.locator('button.item').first().click()
 assert.equal(await b(contributor,'合并并发布').count(),0)
 await contributor.goto('about:blank')
 const other=await user()
 await other.goto(url);await ready(other)
 const otherId=(await state(other)).me
 assert(otherId!==owner&&otherId!==db.me)
 await modify(other,'铭牌宽度','3.15')
 await other.getByLabel('修订说明',{exact:true}).fill('缩窄铭牌')
 await b(other,'提交修改建议').click()
 await other.getByText('已提交，等待维护者审核').waitFor()
 await other.close();await maint.goto(url);await ready(maint)
 await merge(maint,3)
 assert.equal((await state(maint)).versions.at(-1).parts.arch.width,1.04)
 await merge(maint,1)
 await maint.reload();await ready(maint)
 assert.deepEqual(await maint.locator('output').allTextContents(),['1.46 m','3.15 m'])
 await shot(maint,'merged')
 await save(maint,b(maint,'导出当前思源门 GLB ↓'),'merged.glb')
 await save(maint,maint.getByText('下载离线版 HTML ↓'),'Minhang-v3.html')
 await b(maint,'审核').click()
 await maint.locator('button.item').first().click()
 await b(maint,'还需选择 1 项').waitFor()
 assert(await b(maint,'还需选择 1 项').isDisabled())
 await shot(maint,'conflict')
 await b(maint,'版本').click()
 await maint.locator('button.item').filter({hasText:'v2　'}).click()
 await b(maint,'恢复 v2').click();await maint.getByText('已恢复为新版本').waitFor()
 const result=await state(maint)
 assert.deepEqual(result.versions[3].parts,result.versions[1].parts)
 assert.equal(result.versions[2].author,db.me)
 assert.equal(result.versions[1].author,otherId)
 await maint.goto(address);await maint.locator('.remote canvas').waitFor()
 const log={requests:requests.slice(0,requests.indexOf('/models/'+db.places[1].asset+'.glb')+1),versions:result.versions,places:result.places}
 writeFileSync(out+'result.json',JSON.stringify(log,null,2))
 assert.deepEqual(errors,[])
 console.log('PASS download → offline edit → different user and project → merge → conflict → rollback',dir)
}finally{await browser.close();server.close()}
