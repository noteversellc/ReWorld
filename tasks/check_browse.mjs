import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
mkdirSync('output/v134',{recursive:true})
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
   const matrices=new WeakSet(),matrix=gl.uniformMatrix4fv
   const uniform=gl.uniform3f,lookup=gl.getUniformLocation,positions=new WeakSet()
   gl.getUniformLocation=function(program,key){
    const loc=lookup.call(this,program,key)
    if(loc&&key==='cameraPosition')positions.add(loc)
    if(loc&&key==='viewMatrix')matrices.add(loc)
    return loc
   }
   gl.uniformMatrix4fv=function(loc,transpose,m){
    if(matrices.has(loc)&&location.pathname==='/xuedao'){
     const y=-(m[4]*m[12]+m[5]*m[13]+m[6]*m[14])
     if(y>0)window.cameraHeight=y
    }
    return matrix.call(this,loc,transpose,m)
   }
   gl.uniform3f=function(loc,x,y,z){
    if(positions.has(loc)&&y>100)window.cameraHeight=y
    return uniform.call(this,loc,x,y,z)
   }
  })
  const btn=name=>p.getByRole('button',{name,exact:true})
  await p.goto(new URL('/xuedao',url).href,{waitUntil:'domcontentloaded'})
  await p.waitForSelector('fieldset:not([disabled])')
  const street=p.locator('.xdView canvas')
  async function approach(){
   await p.waitForTimeout(180)
   const {x,y,width,height}=await street.boundingBox()
   const a=x+width*.48,b=y+height*.51
   const initial=await p.evaluate(()=>window.cameraHeight)
   assert(initial>300,'Initial height '+initial)
   if(touch){
    await p.touchscreen.tap(a,b)
    await p.touchscreen.tap(a,b)
   }else await p.mouse.dblclick(a,b,{delay:30})
   await p.waitForTimeout(850)
   const ratio=await p.evaluate(()=>window.cameraHeight)/initial
   assert(ratio>.25&&ratio<.58,'Expected a single approach, ratio '+ratio)
   assert.equal(await p.locator('.xdPanel h2').innerText(),'学道街')
   console.log('PASS district focus',touch,ratio)
  }
  await btn('随手纠错').waitFor()
  await p.screenshot({path:'output/v134/street-'+touch+'.png'})
  await approach()
  await btn('全景').click()
  await btn('收起面板').click()
  await approach()
  assert(await p.locator('#xdPanel').isHidden())
  await btn('展开面板').click()
  await btn('全景').click()
  await btn('版本').click()
  await p.locator('.contributors').waitFor()
  await approach()
  assert(await p.locator('.contributors').isVisible())
  await btn('随手纠错').click()
  await btn('临街入口').click()
  await p.getByLabel('补充说明',{exact:true}).fill('仅测试，未提交')
  await street.dblclick()
  await p.waitForTimeout(600)
  assert.equal(await p.getByLabel('补充说明',{exact:true}).inputValue(),'仅测试，未提交')
  await p.goto(url,{waitUntil:'domcontentloaded'})
  if(new URL(url).pathname==='/sjtu')await btn('参与共建').click()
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
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
  const altitude=await p.evaluate(()=>window.cameraHeight)
  await point(true)
  console.log('campus zoom',touch,altitude,await p.evaluate(()=>window.cameraHeight))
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
