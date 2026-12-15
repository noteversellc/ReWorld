import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir='output/v129'
mkdirSync(dir,{recursive:true})
const run=process.argv[2]||'after'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1.5,locale:'zh-CN'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  const metrics=window.metrics={writes:0,loss:0,events:0,resize:0,frames:[],moving:false}
  for(const key of ['width','height']){
   const desc=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key)
   Object.defineProperty(HTMLCanvasElement.prototype,key,{...desc,set(v){
    if(this.closest('.stage'))metrics.writes++
    desc.set.call(this,v)
   }})
  }
  document.addEventListener('webglcontextlost',()=>metrics.loss++,true)
  window.addEventListener('resize',()=>metrics.resize++)
  window.addEventListener('pointermove',e=>{if(e.pointerType==='touch')metrics.events++})
  const gl=WebGL2RenderingContext.prototype
  const lookup=gl.getUniformLocation,uniform=gl.uniform3f,positions=new WeakSet()
  gl.getUniformLocation=function(p,k){
   const loc=lookup.call(this,p,k)
   if(k==='cameraPosition'&&loc)positions.add(loc)
   return loc
  }
  gl.uniform3f=function(loc,x,y,z){
   if(metrics.moving&&positions.has(loc)&&y>100)metrics.position=[x,y,z]
   return uniform.call(this,loc,x,y,z)
  }
  const sample=()=>{
   if(metrics.moving&&metrics.position)metrics.frames.push(metrics.position)
   requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
 })
 await page.goto(process.env.PINCH_URL||'http://127.0.0.1:5188/?place=minhang',{waitUntil:'domcontentloaded',timeout:85000})
 await page.getByRole('button',{name:'收起面板'}).waitFor({timeout:90000})
 await page.locator('.stage .loading').waitFor({state:'hidden',timeout:90000})
 const canvas=page.locator('.stage canvas')
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const frames=n=>page.evaluate(n=>new Promise(resolve=>{function frame(){if(--n===0)resolve();else requestAnimationFrame(frame)}requestAnimationFrame(frame)}),n)
 async function pinch(stress){
  const box=await canvas.boundingBox()
  const pair=r=>[1,-1].map((sign,i)=>({x:Math.round(box.x+box.width*.52+sign*r),y:Math.round(box.y+box.height*.47+sign*r*.25),id:i+1}))
  await frames(3)
  await page.evaluate(()=>Object.assign(window.metrics,{position:null,frames:[],events:0,resize:0,writes:0,moving:true}))
  await touch('touchStart',pair(39))
  for(let i=1;i<=12;i++){
   await touch('touchMove',pair(39+i*8))
   if(stress)await page.evaluate(()=>dispatchEvent(new Event('resize')))
   await frames(1)
  }
  if(!stress){
   for(let n=0;n<4;n++){
    const points=pair(135)
    points[0].x+=.045*n;points[1].x-=.045*n
    await touch('touchMove',points)
    await frames(2)
    await canvas.screenshot({path:dir+'/'+run+'-micro'+n+'.png'})
   }
  }
  await touch('touchEnd')
  await frames(3)
  const data=await page.evaluate(()=>{window.metrics.moving=false;return window.metrics})
  writeFileSync(dir+'/'+run+'-'+stress+'.json',JSON.stringify(data))
  const heights=data.frames.map(p=>p[1])
  console.log({stress,writes:data.writes,events:data.events,resize:data.resize,loss:data.loss,heights:heights.map(Math.round).slice(0,42)})
  assert(data.events>=12&&data.loss===0)
  assert(heights.length>5&&heights.at(-1)<heights[0]*.55)
  assert(heights.every((y,i)=>!i||y<=heights[i-1]*1.01))
  if(run!=='before')assert.equal(data.writes,0)
  await page.screenshot({path:dir+'/'+run+'-'+stress+'.png'})
 }
 await pinch(false)
 await page.getByRole('button',{name:'收起面板'}).click()
 await page.getByRole('button',{name:'全景',exact:true}).click()
 await page.waitForTimeout(2200)
 await frames(3)
 await pinch(true)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
