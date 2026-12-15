import {serve} from '../studio/server.mjs'
import {chromium} from 'playwright'
import {mkdirSync,mkdtempSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='output/v64/'
mkdirSync(out,{recursive:true})
const s=serve(mkdtempSync(out+'test-'))
await new Promise(r=>s.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({locale:'zh-CN',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 const errors=[],posts=[]
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('request',r=>{if(r.method()==='POST')posts.push(r.url())})
 p.setDefaultTimeout(35000)
 await p.goto('http://127.0.0.1:'+s.address().port+'/#photo')
 await p.locator('.loading').waitFor({state:'hidden'})
 const button=name=>p.getByRole('button',{name,exact:true})
 const tap=name=>button(name).tap()
 const field=name=>p.getByLabel(name,{exact:true})
 const shot=name=>p.screenshot({path:out+name+'.jpg',quality:90})
 console.log('Native browser interface:',await p.evaluate(()=>typeof(window.SpeechRecognition??window.webkitSpeechRecognition)))
 await p.evaluate(()=>{
  window.SpeechRecognition=undefined
  window.webkitSpeechRecognition=class{
   start(){window.testRecognizer=this;this.onstart()}
   abort(){this.aborted=true}
   stop(){this.onend()}
  }
 })
 async function say(name,value){
  await tap('语音输入'+name)
  await tap('开始说话')
  await p.evaluate(t=>window.testRecognizer.onresult({results:[{0:{transcript:t},isFinal:false}]}),value)
  assert(await button('填入'+name).isDisabled())
  await p.evaluate(t=>window.testRecognizer.onresult({results:[{0:{transcript:t},isFinal:true}]}),value)
  await tap('正在听 · 说完点这里')
 }
 await field('补充说明').fill('现场看到，')
 await say('补充说明','铭牌偏深')
 await shot('dictation')
 await field('识别内容').fill('铭牌的底色偏深')
 await tap('填入补充说明')
 assert.equal(await field('补充说明').inputValue(),'现场看到，铭牌的底色偏深')
 await shot('photo')
 await tap('撤销语音输入补充说明')
 assert.equal(await field('补充说明').inputValue(),'现场看到，')
 await tap('语音输入补充说明');await tap('开始说话');await tap('取消')
 assert(await p.evaluate(()=>window.testRecognizer.aborted))
 await tap('语音输入补充说明');await tap('开始说话')
 await p.evaluate(()=>window.testRecognizer.onerror({error:'not-allowed'}))
 await p.getByText(/未获得麦克风权限/).waitFor()
 await tap('取消')
 p.once('dialog',d=>d.accept())
 await tap('专业编辑')
 await say('拱梁宽度','一米四五');await tap('填入拱梁宽度')
 assert.equal(await field('拱梁宽度').inputValue(),'1.45')
 await say('铭牌颜色','砖红色');await tap('填入铭牌颜色')
 assert.equal(await field('铭牌颜色').inputValue(),'#a94432')
 await say('修订说明','改变宽度');await tap('填入修订说明')
 await p.setViewportSize({width:1240,height:810})
 await tap('＋ 新建沙盘')
 await say('沙盘名称','新的校园');await tap('填入沙盘名称')
 assert.equal(await field('纬度').count(),0)
 await field('沙盘地点').selectOption('minhang')
 await p.getByText('31.026°, 121.435°').waitFor()
 await p.evaluate(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
  getCurrentPosition(ok,fail){fail({code:1})}
 }}))
 await tap('使用当前位置')
 await p.getByText(/原有地点已保留/).waitFor()
 await p.evaluate(()=>navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:30.9,longitude:121.3,accuracy:20}}))
 await tap('使用当前位置')
 await p.getByText(/设备报告精度约 20 米/).waitFor()
 await shot('location')
 await field('沙盘地点').selectOption('manual')
 await say('经度','东经一百二十一点五五');await tap('填入经度')
 await say('纬度','北纬九十三')
 assert(await button('填入纬度').isDisabled())
 await field('识别内容').fill('北纬三十一点二')
 await tap('填入纬度')
 assert.equal(await field('纬度').inputValue(),'31.2')
 assert.equal(await field('经度').inputValue(),'121.55')
 assert.equal(await field('沙盘名称').inputValue(),'新的校园')
 await shot('create')
 await p.evaluate(()=>window.webkitSpeechRecognition=undefined)
 await tap('语音输入纬度')
 await p.getByText(/当前浏览器不支持/).waitFor()
 await field('识别内容').fill('31.02');await tap('填入纬度')
 assert.equal(await field('纬度').inputValue(),'31.02')
 assert.deepEqual(errors,[]);assert.deepEqual(posts,[])
 console.log('PASS microphone UI using simulated recognition events, no submissions')
}finally{await browser.close();s.close()}
