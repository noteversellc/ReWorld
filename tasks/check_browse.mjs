import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const url=process.env.BROWSE_URL||'http://127.0.0.1:5188/?place=minhang'
try{
 for(const touch of [false,true]){
  const p=await browser.newPage({locale:'zh-CN',viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  p.setDefaultTimeout(65000)
  await p.addInitScript(()=>{
   const gl=WebGL2RenderingContext.prototype
   const uniform=gl.uniform3f,lookup=gl.getUniformLocation,positions=new WeakSet()
   gl.getUniformLocation=function(program,key){
    const loc=lookup.call(this,program,key)
    if(loc&&key==='cameraPosition')positions.add(loc)
    return loc
   }
   gl.uniform3f=function(loc,x,y,z){
    if(positions.has(loc)&&y>100)window.cameraHeight=y
    return uniform.call(this,loc,x,y,z)
   }
  })
  await p.goto(url,{waitUntil:'domcontentloaded'})
  const btn=name=>p.getByRole('button',{name,exact:true})
  const panel=p.locator('#campusPanel')
  const canvas=p.locator('.stage canvas')
  await btn('收起面板').waitFor()
  await p.locator('.loading').waitFor({state:'hidden'})
  await p.evaluate(()=>{
   window.probe={opens:0,doubles:0}
   const panel=document.querySelector('#campusPanel')
   new MutationObserver(records=>window.probe.opens+=records.length).observe(panel,{attributes:true,attributeFilter:['hidden']})
   document.querySelector('.stage canvas').addEventListener('dblclick',()=>window.probe.doubles++)
  })
  async function point(twice){
   const {x,y,width,height}=await canvas.boundingBox()
   const a=x+width/2,b=y+height/2
   if(touch){
    await p.touchscreen.tap(a,b)
    if(twice)await p.touchscreen.tap(a,b)
   }else if(twice)await p.mouse.dblclick(a,b,{delay:35})
   else await p.mouse.click(a,b)
   await p.waitForTimeout(550)
  }
  await btn('收起面板').click()
  await p.evaluate(()=>window.probe.opens=0)
  await p.waitForFunction(()=>window.cameraHeight>500)
  const altitude=await p.evaluate(()=>window.cameraHeight)
  await point(true)
  await p.waitForFunction(start=>window.cameraHeight<start*.8,altitude,{timeout:8000})
  console.log({touch,...await p.evaluate(()=>window.probe)})
  assert(await panel.isHidden())
  assert.equal(await p.evaluate(()=>window.probe.opens),0)
  await point(false)
  await btn('全景').click()
  assert(await panel.isHidden())
  await btn('展开面板').click()
  await p.waitForTimeout(2200)
  await point(true)
  assert(await p.locator('.welcome').isVisible())
  await point(false)
  const note=p.getByLabel('补充说明',{exact:true})
  await note.fill('手势测试，不发送')
  await point(true)
  assert.equal(await note.inputValue(),'手势测试，不发送')
  await btn('收起面板').click()
  await btn('思源湖').click()
  await btn('展开面板').click()
  assert.equal(await note.inputValue(),'手势测试，不发送')
  await note.fill('')
  await btn('版本').click()
  await p.locator('.contributors').waitFor()
  await point(true)
  assert(await p.locator('.contributors').isVisible())
  assert.deepEqual(errors,[])
  console.log('PASS browse, single tap, draft and version retention',touch)
  await p.close()
 }
}finally{await browser.close()}
