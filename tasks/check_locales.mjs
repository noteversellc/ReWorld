import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir='output/v96/'
mkdirSync(dir,{recursive:true})
const messages=JSON.parse(readFileSync('studio/messages.json'))
const tags=['zh-CN','en-US','zh-TW','ja-JP','ko-KR','es-ES']
for(const [key,row] of Object.entries(messages))for(const tag of tags.slice(1))assert.ok(row[tag]||key==='色',key+tag)
const server=serve(mkdtempSync(dir+'test-'),true)
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const base='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'es-MX',viewport:{width:390,height:844}})
 p.setDefaultTimeout(20000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.addInitScript(()=>{window.SpeechRecognition=class{start(){window.testLanguage=this.lang;this.onstart()}abort(){}}})
 await p.route('**/api/tile?*',route=>route.fulfill({status:200,body:''}))
 await p.goto(base+'/earth')
 const picker=p.locator('.rwLanguage select')
 await picker.waitFor()
 assert.equal(await picker.inputValue(),'es-ES')
 const input=p.locator('.atlasPanel input')
 await input.fill('30.655242,104.070979')
 for(const tag of tags){
  await picker.selectOption(tag)
  assert.equal(await p.locator('.searchGo').innerText(),messages['搜索'][tag]||'搜索')
  assert.equal(await input.inputValue(),'30.655242,104.070979')
  await p.locator('.mic').click()
  await p.locator('.voiceBox button.primary').first().click()
  assert.equal(await p.evaluate(()=>window.testLanguage),tag)
  await p.keyboard.press('Escape')
 }
 await p.screenshot({path:dir+'globe.png'})
 await p.locator('.searchGo').click()
 await p.locator('.atlasCard').waitFor()
 await picker.selectOption('ja-JP')
 assert.match(await p.locator('.atlasCard').innerText(),/30.655242/)
 await p.locator('.atlasCard .row').last().locator('button').first().click()
 await p.waitForURL('**/?place=*')
 await picker.waitFor()
 assert.equal(await picker.inputValue(),'ja-JP')
 await p.setViewportSize({width:1280,height:800})
 await p.getByRole('button',{name:messages['参与共建']['ja-JP']}).click()
 await p.locator('.ideasOpen').click()
 const text=p.locator('.chatComposer textarea')
 await text.fill('学道街 · 京都')
 for(const tag of tags){
  await picker.selectOption(tag)
  assert.equal(await text.inputValue(),'学道街 · 京都')
  assert.equal(await text.getAttribute('aria-label'),messages['优化建议'][tag]||'优化建议')
 }
 await p.screenshot({path:dir+'chat.png'})
 await p.goto(base+'/')
 await p.getByRole('button',{name:messages['参与共建']['es-ES']}).click()
 await picker.waitFor()
 await p.setViewportSize({width:375,height:812})
 for(const tag of tags){
  await picker.selectOption(tag)
  assert.equal(await p.locator('header .earthLink').innerText(),messages['地球选点'][tag]||'地球选点')
  console.log(tag,await p.locator('header').evaluate(e=>[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]))
 }
 await p.screenshot({path:dir+'mobile.png'})
 assert.deepEqual(errors,[])
 console.log('PASS',Object.keys(messages).length)
}finally{await browser.close();server.closeAllConnections();server.close()}
