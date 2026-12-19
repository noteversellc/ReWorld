import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdir,readFile} from 'node:fs/promises'
import {extname,resolve,sep} from 'node:path'
import {chromium} from 'playwright'

const island=process.argv.includes('--island')
const loop=process.argv.includes('--loop')
const jh=process.argv.includes('--jh')
const south=process.argv.includes('--south')
const focus=south?'south':jh?'jh':loop?'loop':island?'island':''
const root=resolve(focus?'output/water155/'+focus+'/sandbox/dist':'dist')
const out=resolve('output/water155',focus,process.argv.includes('--before')?'before':'')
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
const views=south?{
 fork:[943,110,268,943,0,229],channel:[947,4,263,947,1,226.5],
 road:[919,4,226.5,950,1,226.5],upstream:[945,6,185,947,1,227]
}:jh?{
 overhead:[781.5,55,-591,781.5,0,-600],side:[804,5,-596,781.5,1,-600],
 entry:[781.5,3,-585,781.5,1,-602],garden:[716,215,-442,735,0,-490]
}:loop?{
 approach:[-59,18,-25,-61,1,-49],crossing:[-61,6,-64,-61,1,-49],
 westbank:[-89,4,6,-85,1,-13],loop:[0,213,63,0,0,15]
}:island?{
 overview:[45,48,40,53,0,22],pier:[76,4,25,53,3,22],south:[48,4,47,53,3,22],north:[48,4,-3,53,3,22]
}:{
 plan:[720,1780,-200,720,0,-222],
 river:[959,840,-270,935,0,-280],
 ponds:[488,370,-288,505,0,-345],
 junction:[860,185,189,935,0,108],
 west:[-5,392,5,-4,0,-57],
 east:[1287,414,-95,1287,0,-165],
 bridge:[934,5,-151,928,1,-204],
 inlet:[-8,12,-129,16,1,-168],
 garden:[716,215,-442,735,0,-490]
}
const portrait=south?{fork:[945,125,266,945,0,230]}:jh?{entry:[781.5,4,-581,781.5,1,-602]}:loop?{approach:[-59,24,-22,-61,1,-49]}:island?{overview:[45,55,40,53,0,22]}:{river:[944,1020,-248,932,0,-279],west:[-20,530,5,-4,0,-57]}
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
