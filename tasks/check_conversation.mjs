import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
const root='output/v87/'
mkdirSync(root,{recursive:true})
const sent=[]
let stop=false
const server=serve(mkdtempSync(root+'trial-'),true,async(key,payload,flag)=>{
 if(flag==='stop'){stop=true;return {status:'stopped'}}
 if(payload){sent.push(payload);return {status:'queued'}}
 return {status:'answered',reason:'**建议先核对正立面。**\n\n1. 在校门正前方拍摄全景。\n2. 从侧面补拍檐口，再核对铭牌位置。'}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const base='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:1360,height:880}})
 p.setDefaultTimeout(6500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const button=name=>p.getByRole('button',{name,exact:true})
 const tap=name=>button(name).click()
 const field=p.getByLabel('优化建议',{exact:true})
 const mode=p.getByLabel('发送方式')
 const shot=name=>p.screenshot({path:root+name+'.png'})
 await p.goto(base+'/?place=xuhui')
 await tap('参与共建');await tap('向模型提要求')
 await field.waitFor()
 await mode.selectOption('ask')
 await field.fill('徐汇校区的校门需要哪些照片？')
 await field.press('Shift+Enter')
 await field.press('Enter')
 await tap('查询进度')
 await p.locator('.answer strong').waitFor()
 await field.fill('侧面要重点看哪些地方？')
 await p.locator('.rwChat input[type=file]').setInputFiles('output/v86/globe.jpg')
 await p.getByAltText('待发送图片').waitFor()
 await field.press('Enter')
 await button('停止当前处理').waitFor()
 await field.fill('下一步先核对尺寸')
 await shot('desktop')
 await tap('停止当前处理')
 await p.getByText('已停止',{exact:true}).waitFor()
 assert(stop&&sent[1].photo&&sent[1].context[0].user.includes('校门'))
 const foreign=await browser.newContext({locale:'zh-CN'})
 assert.equal((await foreign.request.get(base+'/api/reference/2')).status(),403)
 assert.equal((await p.request.get(base+'/api/reference/2')).status(),200)
 await tap('新对话')
 assert.equal(await field.inputValue(),'')
 await field.fill('新话题')
 await field.press('Enter')
 await tap('查询进度')
 assert(!sent[2].context&&!sent[2].photo)
 await tap('历史对话')
 await p.locator('.chatHistory button').filter({hasText:'校门'}).click()
 assert.equal(await field.inputValue(),'下一步先核对尺寸')
 await field.press('Escape')
 await p.reload();await tap('参与共建');await tap('向模型提要求')
 await p.getByText('已停止',{exact:true}).waitFor()
 assert.equal(await field.inputValue(),'下一步先核对尺寸')
 await p.setViewportSize({width:390,height:844})
 await tap('展开对话')
 await shot('phone')
 assert(await p.locator('.rwChat').evaluate(el=>el.scrollWidth<=el.clientWidth))
 await tap('还原窗口')
 await tap('更多操作')
 const [d]=await Promise.all([p.waitForEvent('download'),tap('导出对话 TXT')])
 assert(d.suggestedFilename().endsWith('.txt'))
 assert.deepEqual(errors,[])
 console.log('PASS conversation, attachment permissions, stop, threads, draft, mobile and export')
}finally{await browser.close();server.close()}
