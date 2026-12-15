import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdir,readFile} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {chromium} from 'playwright'

const root=resolve('dist')
const out=resolve('output/vst138',process.argv.includes('--before')?'before':'')
await mkdir(out,{recursive:true})
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.jpg':'image/jpeg','.json':'application/json'}
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname
    if(path==='/favicon.ico')return res.writeHead(204).end()
    const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)))
    if(!file.startsWith(root+sep))return res.writeHead(403).end()
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(data)
  }catch{res.writeHead(404).end()}
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))

// Camera XYZ and target XYZ in the exported Y-up coordinate system.
const views={
  'pao-overview':[-66,64,72,0,4,-31],
  'pao-street':[3,2.5,12,-6,10,-68],
  'pao-closeup':[-13,2.5,-54,-11,3,-65],
  'pao-back':[-11,3,-134,0,10,-95],
  'pao-entry':[5,3,-108,0,4,-94],
  'pao-east':[64,17,-108,33,13,-82],
  'pao-bridge':[-49,3,-43,-61,1,-49],
  'pavilion-overview':[24,23,41,60,3,22],
  'pavilion-street':[86,3,22,53,5,22],
  'pavilion-closeup':[66,2.7,27,57,4.2,22],
  'pavilion-pier':[63,2.2,30,67,1,22],
  'pavilion-back':[35,3,11,53,5,22],
  'gate-overview':[1253,48,386,1287,4,299],
  'gate-front':[1287,2.6,338,1287,9,299],
  'gate-closeup':[1281,2.4,311,1278,3,299],
  'gate-back':[1294,3,265,1287,8,299],
  'gate-inscription':[1286,2.55,309,1287,2.25,297],
  'gate-stele':[1284,2.6,286,1287,2,298],
  'gate-guard':[1244,3,303,1234,4,314],
  'gate-arc':[1268,2.5,298,1244,5,307],
  'grid-overview':[799,62,204,820,8,131],
  'grid-front':[910,4,80,856,10,127],
  'grid-closeup':[888,2.7,124,872,6,134],
  'grid-back':[811,7,157,827,8,145],
  'grid-roof':[817,32,143,837,22,129],
  'grid-west':[760,5,144,770,5,131],
  'grid-plaza':[879,2.3,113,873,1.6,123],
  'pao-passage':[0,4.25,-93,0,2.1,-83],
  'pao-room':[-10,2.4,-73,-10,2,-65]
}
const portrait={
  'lake':[-57,89,86,-4,4,-27],
  'pao-street':[3,2.5,21,-6,11,-68],
  'pao-closeup':[-12,2.5,-50,-10,3,-65],
  'pao-back':[0,3,-143,0,10,-95],
  'pavilion-overview':[12,25,49,53,4,22],
  'pavilion-street':[90,3,22,53,5,22],
  'pavilion-closeup':[67,3,24,58,4,22],
  'pavilion-back':[18,3,10,53,5,22],
  'gate-overview':[1273,47,409,1287,6,299],
  'gate':[1287,3,362,1287,9,299],
  'gate-closeup':[1279,2.4,312,1279,4,299],
  'gate-back':[1287,3,242,1287,9,299],
  'grid-overview':[785,75,246,820,9,131],
  'grid':[919,4,87,871,11,133],
  'grid-closeup':[891,3,134,871,8,134],
  'grid-back':[850,5,161,844,8,145]
}
const errors=[]
async function audit(browser,mobile){
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{
    if(msg.type()==='error'||(msg.type()==='warning'&&/shader|GL_INVALID|context lost/i.test(msg.text())))errors.push(msg.text())
  })
  // Expose the existing OrbitControls instance only in the test response.
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch()
    const body=(await response.text()).replace(/(\w+)\.zoomToCursor=!0/,'(window.auditControls=$1).zoomToCursor=!0')
    await route.fulfill({response,body})
  })
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.locator('canvas').waitFor()
  await page.waitForFunction(()=>performance.getEntriesByName('districts-parsed').length&&!document.querySelector('main,.loading-detail'),null,{timeout:90000})
  await page.addStyleTag({content:'#root > :not(canvas){visibility:hidden}'})
  const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  async function capture(name){
    const file=(mobile?'mobile-':'')+name+'.png'
    const png=await page.screenshot({path:out+'/'+file})
    assert.equal(png.readUInt32BE(16),viewport.width,file)
    assert.equal(png.readUInt32BE(20),viewport.height,file)
    assert(png.length>15000,file)
    const range=await page.evaluate(async data=>{
      const img=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
      const ctx=new OffscreenCanvas(64,64).getContext('2d')
      ctx.drawImage(img,0,0,64,64)
      const pixels=ctx.getImageData(0,0,64,64).data
      const values=[]
      for(let i=0;i<pixels.length;i+=4)values.push((pixels[i]+pixels[i+1]+pixels[i+2])/3)
      return Math.max(...values)-Math.min(...values)
    },png.toString('base64'))
    assert(range>35,file+' range '+range)
    assert.deepEqual(errors,[])
    console.log(file,png.length,Math.round(range))
  }
  for(const [name,pose] of Object.entries(mobile?portrait:views)){
    await page.evaluate(p=>{
      const c=window.auditControls
      c.enableDamping=false
      c.update()
      c.object.position.fromArray(p)
      c.target.fromArray(p,3)
      c.maxPolarAngle=Math.PI
      c.update()
      c.enableDamping=true
    },pose)
    await frame()
    const actual=await page.evaluate(()=>window.auditControls.object.position.toArray())
    assert(actual.every((v,i)=>Math.abs(v-pose[i])<.02),name+' camera '+actual)
    await capture(name)
    if(name==='pavilion-overview'){
      for(let i=1;i<=24;i++){
        await page.evaluate(i=>{
          const c=window.auditControls
          const angle=Math.PI*i/12
          // Stay lake-side of the southern trees and rise above the northern willows.
          const height=4+14*Math.max(0,-Math.sin(angle))**3
          c.target.set(53,5.6,22)
          c.object.position.set(53+18*Math.cos(angle),height,22+18*Math.sin(angle))
          c.update()
        },i)
        await frame()
        if(i%6===0)await capture('pavilion-orbit-'+(i*15))
      }
    }
    if(!['pao-street','pavilion-back','gate-front','gate','grid-front','grid'].includes(name))continue
    const prefix=name.split('-')[0]
    const x=viewport.width/2,y=viewport.height/2
    const position=()=>page.evaluate(()=>window.auditControls.object.position.toArray())
    const start=await position()
    await page.mouse.move(x,y)
    await page.mouse.down({button:'right'})
    await page.mouse.move(x+viewport.width*.045,y,{steps:4})
    await page.mouse.up({button:'right'})
    await frame()
    assert.notDeepEqual(await position(),start)
    await capture(prefix+'-shift')
    await page.mouse.move(x,y)
    const distance=()=>page.evaluate(()=>window.auditControls.getDistance())
    let last=await distance()
    for(let i=0;i<5;i++){
      await page.mouse.wheel(0,-110)
      await frame()
      const next=await distance()
      assert(next<last,name+' zoom '+i)
      last=next
    }
    await capture(prefix+'-zoom')
  }
  await page.close()
}
let browser
try{
  browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  for(const mobile of [false,true])await audit(browser,mobile)
  assert.deepEqual(errors,[])
  console.log('Desktop and mobile OK, zero page/console errors or shader warnings')
}finally{
  if(errors.length)console.error(errors)
  await browser?.close()
  server.close()
}
