import {chromium} from 'playwright'
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {serve} from '../studio/server.mjs'

const sha=buf=>createHash('sha256').update(buf).digest('hex')

async function waitForServer(url,timeoutMs=15000){
 const start=Date.now()
 while(Date.now()-start<timeoutMs){
  try{
   const r=await fetch(url+'/api/state')
   if(r.ok)return
  }catch{}
  await new Promise(r=>setTimeout(r,150))
 }
 throw new Error('Server did not start in time: '+url)
}

// Valid 2x2 solid warm-brick RGB(186,114,78) baseline JFIF JPEG (FFD8...FFD9)
const SYNTHETIC_2X2_JPEG=Buffer.from(
 '/9j/4AAQSkZJRgABAQAASABIAAD/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9sAQwACAgICAgIDAgIDBQMDAwUGBQUFBQYIBgYGBgYICggICAgICAoKCgoKCgoKDAwMDAwMDg4ODg4PDw8PDw8PDw8P/9sAQwECAgIEBAQHBAQHEAsJCxAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQ/90ABAAB/9oADAMBAAIRAxEAPwC5RRRX4Of04f/Z',
 'base64'
)
assert.equal(SYNTHETIC_2X2_JPEG[0],0xff)
assert.equal(SYNTHETIC_2X2_JPEG[1],0xd8)
assert.equal(SYNTHETIC_2X2_JPEG[SYNTHETIC_2X2_JPEG.length-2],0xff)
assert.equal(SYNTHETIC_2X2_JPEG[SYNTHETIC_2X2_JPEG.length-1],0xd9)

function buildSyntheticStreetGlbGz({textured=false}={}){
 // Street centerline unit vectors matching east [104, 68.1] <-> west [-112, -73.4]
 const len=Math.hypot(104,68.1)
 const ux=104/len,uz=68.1/len
 const vx=-uz,vz=ux
 const pt=(s,t,y)=>[s*ux+t*vx,y,s*uz+t*vz]

 function makeMeshBuilder(){
  const pos=[],norm=[],uv=[]
  function tri(a,b,c,ua=[0,0],ub=[1,0],uc=[0,1]){
   const abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2]
   const acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2]
   let nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx
   const nl=Math.hypot(nx,ny,nz)||1
   nx/=nl;ny/=nl;nz/=nl
   const pts=[a,b,c],uvs=[ua,ub,uc]
   for(let i=0;i<3;i++){
    const p=pts[i],u=uvs[i]
    pos.push(p[0],p[1],p[2]);norm.push(nx,ny,nz);uv.push(u[0],u[1])
   }
  }
  function quad(a,b,c,d){
   tri(a,b,c,[0,0],[1,0],[1,1])
   tri(a,c,d,[0,0],[1,1],[0,1])
  }
  function box(s0,s1,t0,t1,y0,y1){
   const p000=pt(s0,t0,y0),p100=pt(s1,t0,y0),p110=pt(s1,t1,y0),p010=pt(s0,t1,y0)
   const p001=pt(s0,t0,y1),p101=pt(s1,t0,y1),p111=pt(s1,t1,y1),p011=pt(s0,t1,y1)
   quad(p001,p101,p111,p011) // top
   quad(p000,p010,p110,p100) // bottom
   quad(p000,p100,p101,p001) // t0 side
   quad(p110,p010,p011,p111) // t1 side
   quad(p010,p000,p001,p011) // s0 side
   quad(p100,p110,p111,p101) // s1 side
  }
  return {pos,norm,uv,quad,box}
 }

 const road=makeMeshBuilder()
 const path=makeMeshBuilder()
 const facade=makeMeshBuilder()
 const roof=makeMeshBuilder()
 const canopy=makeMeshBuilder()

 // Subdivided road (-130..130 along street, -4..4 across) and sidewalks (-6..-4, 4..6)
 for(let s=-130;s<130;s+=10){
  const s1=s+10
  road.quad(pt(s,-4,0),pt(s1,-4,0),pt(s1,4,0),pt(s,4,0))
  path.quad(pt(s,-6,0.12),pt(s1,-6,0.12),pt(s1,-4,0.12),pt(s,-4,0.12))
  path.quad(pt(s,4,0.12),pt(s1,4,0.12),pt(s1,6,0.12),pt(s,6,0.12))
 }

 // Flanking street buildings with rhythm/height variation so walking produces clear visual motion
 for(let s=-120;s<120;s+=14){
  const h=7+(Math.abs(s)%3)*2.2
  facade.box(s,s+10,6.5,12.5,0,h)
  roof.box(s-0.3,s+10.3,6.2,12.8,h,h+0.8)
  facade.box(s+2,s+12,-12.5,-6.5,0,h+1.2)
  roof.box(s+1.7,s+12.3,-12.8,-6.2,h+1.2,h+2.0)
 }

 // Overhanging tree canopy / awning directly above the entire road at y=4.2m
 // Explicitly tagged with extras.wall=true to prove trialScene.ts overrides canopy to wall=false!
 for(let s=-120;s<120;s+=15){
  canopy.box(s,s+12,-5,5,4.2,4.7)
 }

 const specs=[
  {name:'road',data:road,color:[0.30,0.32,0.34,1],roughness:0.9},
  {name:'path',data:path,color:[0.62,0.58,0.52,1],roughness:0.88},
  {name:'facade',data:facade,color:textured?[1,1,1,1]:[0.82,0.74,0.62,1],roughness:0.82,useTexture:textured},
  {name:'roof',data:roof,color:[0.58,0.30,0.24,1],roughness:0.85},
  {name:'canopy',data:canopy,color:[0.22,0.48,0.26,1],roughness:0.92,extras:{wall:true}}
 ]

 const chunks=[]
 const bufferViews=[]
 const accessors=[]
 const materials=[]
 const meshes=[]
 const nodes=[]
 let byteOffset=0

 for(let i=0;i<specs.length;i++){
  const sp=specs[i]
  const posArr=new Float32Array(sp.data.pos)
  const normArr=new Float32Array(sp.data.norm)
  const posBuf=Buffer.from(posArr.buffer)
  const normBuf=Buffer.from(normArr.buffer)
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let k=0;k<posArr.length;k+=3){
   for(let j=0;j<3;j++){
    if(posArr[k+j]<min[j])min[j]=posArr[k+j]
    if(posArr[k+j]>max[j])max[j]=posArr[k+j]
   }
  }
  const posView=bufferViews.length
  bufferViews.push({buffer:0,byteOffset,byteLength:posBuf.length,target:34962})
  chunks.push(posBuf);byteOffset+=posBuf.length

  const normView=bufferViews.length
  bufferViews.push({buffer:0,byteOffset,byteLength:normBuf.length,target:34962})
  chunks.push(normBuf);byteOffset+=normBuf.length

  const posAcc=accessors.length
  accessors.push({bufferView:posView,componentType:5126,count:posArr.length/3,type:'VEC3',min,max})
  const normAcc=accessors.length
  accessors.push({bufferView:normView,componentType:5126,count:normArr.length/3,type:'VEC3'})

  const attributes={POSITION:posAcc,NORMAL:normAcc}
  const pbrMetallicRoughness={baseColorFactor:sp.color,metallicFactor:0,roughnessFactor:sp.roughness}
  if(sp.useTexture){
   const uvArr=new Float32Array(sp.data.uv)
   const uvBuf=Buffer.from(uvArr.buffer)
   const uvView=bufferViews.length
   bufferViews.push({buffer:0,byteOffset,byteLength:uvBuf.length,target:34962})
   chunks.push(uvBuf);byteOffset+=uvBuf.length
   const uvAcc=accessors.length
   accessors.push({bufferView:uvView,componentType:5126,count:uvArr.length/2,type:'VEC2'})
   attributes.TEXCOORD_0=uvAcc
   pbrMetallicRoughness.baseColorTexture={index:0}
  }

  materials.push({name:sp.name+'Mat',pbrMetallicRoughness})
  meshes.push({name:sp.name,primitives:[{attributes,material:i,mode:4}]})
  const node={name:sp.name,mesh:i}
  if(sp.extras)node.extras=sp.extras
  nodes.push(node)
 }

 let images,samplers,textures
 if(textured){
  const imgPad=(4-(byteOffset%4))%4
  if(imgPad){chunks.push(Buffer.alloc(imgPad));byteOffset+=imgPad}
  const imgView=bufferViews.length
  bufferViews.push({buffer:0,byteOffset,byteLength:SYNTHETIC_2X2_JPEG.length})
  chunks.push(SYNTHETIC_2X2_JPEG);byteOffset+=SYNTHETIC_2X2_JPEG.length
  images=[{bufferView:imgView,mimeType:'image/jpeg'}]
  samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]
  textures=[{sampler:0,source:0}]
 }

 let bin=Buffer.concat(chunks)
 const binPad=(4-(bin.length%4))%4
 if(binPad)bin=Buffer.concat([bin,Buffer.alloc(binPad)])

 const doc={
  asset:{version:'2.0',generator:'check_xuedao_astra'},
  scene:0,
  scenes:[{nodes:nodes.map((_,i)=>i)}],
  nodes,
  meshes,
  materials,
  ...(images?{images,samplers,textures}:{}),
  accessors,
  bufferViews,
  buffers:[{byteLength:bin.length}]
 }
 let jsonBuf=Buffer.from(JSON.stringify(doc),'utf8')
 const jsonPad=(4-(jsonBuf.length%4))%4
 if(jsonPad)jsonBuf=Buffer.concat([jsonBuf,Buffer.alloc(jsonPad,0x20)])

 const totalLength=12+8+jsonBuf.length+8+bin.length
 const header=Buffer.alloc(12)
 header.write('glTF',0,'ascii')
 header.writeUInt32LE(2,4)
 header.writeUInt32LE(totalLength,8)
 const jsonHeader=Buffer.alloc(8)
 jsonHeader.writeUInt32LE(jsonBuf.length,0)
 jsonHeader.write('JSON',4,'ascii')
 const binHeader=Buffer.alloc(8)
 binHeader.writeUInt32LE(bin.length,0)
 binHeader.writeUInt32LE(0x004e4942,4)

 const glb=Buffer.concat([header,jsonHeader,jsonBuf,binHeader,bin])
 return gzipSync(glb)
}

function boxesOverlap(a,b){
 return a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y
}

async function sampleCanvasStats(page,pngBuf){
 const src='data:image/png;base64,'+pngBuf.toString('base64')
 return page.evaluate(async url=>{
  const bmp=await createImageBitmap(await (await fetch(url)).blob())
  const c=document.createElement('canvas')
  c.width=bmp.width;c.height=bmp.height
  const ctx=c.getContext('2d')
  ctx.drawImage(bmp,0,0)
  bmp.close()
  const {data}=ctx.getImageData(0,0,c.width,c.height)
  let nonBlack=0,nonSky=0
  for(let i=0;i<data.length;i+=16){
   const r=data[i],g=data[i+1],b=data[i+2]
   if(r>10||g>10||b>10)nonBlack++
   if(Math.abs(r-199)>18||Math.abs(g-220)>18||Math.abs(b-228)>18)nonSky++
  }
  return {nonBlack,nonSky,samples:Math.floor(data.length/16)}
 },src)
}

const manifest=JSON.parse(readFileSync('model/assets.json','utf8'))
const realAstraEntry=manifest['public/xuedao-astra.glb.gz']
const useRealAstra=Boolean(realAstraEntry?.sha256&&existsSync('public/xuedao-astra.glb.gz'))
const realPhotoEntry=manifest['public/xuedao-photo.glb.gz']
const useRealPhoto=Boolean(realPhotoEntry?.sha256&&existsSync('public/xuedao-photo.glb.gz'))

const root=resolve('output/v150')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(root+'/sandbox-')
for(const name of ['earth.jpg','xuedao.glb'])copyFileSync('studio/'+name,dir+'/'+name)
for(const name of ['trial.html','index.html','offline.html','earth.html','trialServer.mjs']){
 copyFileSync('output/reworld/build/'+name,dir+'/'+name)
}
for(const name of ['lakeside.glb.gz','districts.glb.gz','highland.glb.gz','pavers.jpg','pavers-normal.jpg','trees.json']){
 copyFileSync('public/'+name,dir+'/'+name)
}

const baseParams=[]
let astraSha
if(useRealAstra){
 astraSha=realAstraEntry.sha256
}else{
 const synthGz=buildSyntheticStreetGlbGz({textured:false})
 astraSha=sha(synthGz)
 writeFileSync(resolve(dir,'asset-'+astraSha),synthGz)
 baseParams.push('astraAsset='+astraSha)
}

let photoSha
if(useRealPhoto){
 photoSha=realPhotoEntry.sha256
}else{
 const synthPhotoGz=buildSyntheticStreetGlbGz({textured:true})
 photoSha=sha(synthPhotoGz)
 writeFileSync(resolve(dir,'asset-'+photoSha),synthPhotoGz)
 baseParams.push('photoAsset='+photoSha)
}

const port=15389
const url='http://127.0.0.1:'+port
const xuedaoUrl=(...extra)=>{
 const parts=[...extra,...baseParams].filter(Boolean)
 return parts.length?`${url}/xuedao?${parts.join('&')}`:`${url}/xuedao`
}

const codes=['owner','member']
writeFileSync(dir+'/access.json',JSON.stringify(codes.map(c=>sha(c))))
const server=spawn(process.execPath,['trialServer.mjs'],{
 cwd:dir,
 env:{...process.env,TRIAL_DIR:dir,TRIAL_ORIGIN:url,PORT:String(port)},
 stdio:'inherit'
})

// Also verify local workbench studio/server.mjs GET /assets/<sha64>
const localDir=mkdtempSync(root+'/local-')
const localServer=serve(localDir,false)
await new Promise(r=>localServer.listen(0,'127.0.0.1',r))
const localUrl='http://127.0.0.1:'+localServer.address().port

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})

try{
 await waitForServer(url)

 // 0. Verify /assets/<sha> on trialServer.mjs (both Astra & Photo) and studio/server.mjs
 {
  for(const [label,hash] of [['astra',astraSha],['photo',photoSha]]){
   const r=await fetch(url+'/assets/'+hash)
   assert.equal(r.status,200,`trialServer /assets/<${label}> failed`)
   assert.equal(r.headers.get('content-type'),'application/octet-stream')
   const body=Buffer.from(await r.arrayBuffer())
   assert.equal(sha(body),hash)
  }
  assert.equal((await fetch(url+'/assets/'+'0'.repeat(64))).status,404)

  const sampleKey=useRealPhoto?'public/xuedao-photo.glb.gz':useRealAstra?'public/xuedao-astra.glb.gz':'studio/xuedao.glb'
  const sampleSha=manifest[sampleKey].sha256
  const lr=await fetch(localUrl+'/assets/'+sampleSha)
  assert.equal(lr.status,200,'studio/server.mjs /assets/<sha> failed')
  assert.equal(lr.headers.get('content-type'),'application/octet-stream')
  assert.equal(sha(Buffer.from(await lr.arrayBuffer())),sampleSha)
  assert.equal((await fetch(localUrl+'/assets/'+'0'.repeat(64))).status,404)
 }

 const errors=[]
 const attachErrors=(p,tag)=>{
  p.on('pageerror',e=>errors.push(tag+' pageerror: '+e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(tag+' console.error: '+m.text())})
 }

 // 1. Desktop 1280x800 zh-CN: base <-> photo <-> astra <-> base transitions & exports
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:800}})
 page.setDefaultTimeout(20000)
 attachErrors(page,'desktop')
 const btn=t=>page.getByRole('button',{name:t,exact:true})
 const baseUrl=xuedaoUrl()
 await page.goto(baseUrl)
 assert(await page.locator('#xdPanel').isHidden())
 await btn('参与共建').click()
 await page.waitForSelector('fieldset:not([disabled])')

 const photoToggle=btn('实景空间重建')
 const astraToggle=btn('6.3 Astra 录像复原')
 await photoToggle.waitFor({state:'visible'})
 await astraToggle.waitFor({state:'visible'})
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'false')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'false')
 assert.match(await page.locator('.xdBadge').innerText(),/估算模型，待实景核对/)
 assert.equal(await btn('对照原版').isVisible(),true)
 const canvas=page.locator('.xdView canvas')
 const baseShot=await canvas.screenshot()

 // Switch base -> photo
 await photoToggle.click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'true')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'false')
 assert.match(await page.locator('.xdBadge').innerText(),/真实街廓 \+ 录像量测重建版（待实景验收）/)
 assert.match(page.url(),/[?&]mode=photo(&|$)/)
 assert.equal(await btn('东口街景').getAttribute('aria-pressed'),'true')
 await btn('中段街景').waitFor({state:'visible'})
 await btn('西口回望').waitFor({state:'visible'})
 assert.match(await page.locator('.xdAstraCard').innerText(),/PeriodPlan/)
 assert.equal(await btn('对照原版').count(),0)
 await page.waitForTimeout(200)
 const photoShot=await canvas.screenshot({path:root+'/photo-desktop.png'})
 assert.notDeepEqual(photoShot,baseShot,'Photo mode canvas matches base overview (unexpected)')
 const photoStats=await sampleCanvasStats(page,photoShot)
 assert(photoStats.nonBlack>photoStats.samples*0.5,'Photo mode canvas appears black: '+JSON.stringify(photoStats))
 assert(photoStats.nonSky>photoStats.samples*0.1,'Photo mode canvas has no rendered geometry: '+JSON.stringify(photoStats))

 // Export GLB in Photo mode downloads Xuedao-Photo.glb
 {
  const dlWait=page.waitForEvent('download')
  await btn('GLB').click()
  const dl=await dlWait
  assert.equal(dl.suggestedFilename(),'Xuedao-Photo.glb')
 }

 // Switch photo -> astra directly
 await astraToggle.click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'true')
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'false')
 assert.match(await page.locator('.xdBadge').innerText(),/6\.3 Astra 录像复原验证版（待实景验收）/)
 assert.match(page.url(),/[?&]mode=astra(&|$)/)
 assert.equal(await btn('东口街景').getAttribute('aria-pressed'),'true')
 await btn('中段街景').waitFor({state:'visible'})
 await btn('西口回望').waitFor({state:'visible'})
 assert.equal(await page.locator('.xdAstraCard').isVisible(),true)
 assert.equal(await btn('对照原版').count(),0)

 // Switch across street presets & overview in Astra mode
 await btn('中段街景').click()
 assert.equal(await btn('中段街景').getAttribute('aria-pressed'),'true')
 await btn('西口回望').click()
 assert.equal(await btn('西口回望').getAttribute('aria-pressed'),'true')
 await btn('全景').click()
 assert.equal(await btn('全景').getAttribute('aria-pressed'),'true')

 // Export GLB in Astra mode downloads Xuedao-Astra.glb
 {
  const dlWait=page.waitForEvent('download')
  await btn('GLB').click()
  const dl=await dlWait
  assert.equal(dl.suggestedFilename(),'Xuedao-Astra.glb')
 }

 // Switch astra -> photo directly, then photo -> base via card button
 await photoToggle.click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'true')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'false')
 assert.match(page.url(),/[?&]mode=photo(&|$)/)

 await btn('切回初始底图纠错').click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'false')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'false')
 assert(!/[?&]mode=(astra|photo)(&|$)/.test(page.url()),'mode param should be removed: '+page.url())
 assert.match(await page.locator('.xdBadge').innerText(),/估算模型，待实景核对/)
 await btn('正面').waitFor({state:'visible'})

 // 2. Direct deep-link /xuedao?mode=photo + walk mode check
 await page.goto(xuedaoUrl('mode=photo'))
 assert(await page.locator('#xdPanel').isHidden())
 await btn('参与共建').click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await photoToggle.getAttribute('aria-pressed'),'true')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'false')
 assert.match(await page.locator('.xdBadge').innerText(),/真实街廓 \+ 录像量测重建版（待实景验收）/)
 assert.equal(await btn('东口街景').getAttribute('aria-pressed'),'true')

 await btn('进入漫游').click()
 await btn('退出漫游').waitFor({state:'visible'})
 await page.waitForTimeout(200)
 const photoWalkBefore=await canvas.screenshot({path:root+'/photo-walk-before.png'})
 await page.keyboard.down('w')
 await page.waitForTimeout(700)
 await page.keyboard.up('w')
 await page.waitForTimeout(200)
 const photoWalkAfter=await canvas.screenshot({path:root+'/photo-walk-after.png'})
 assert.notDeepEqual(photoWalkBefore,photoWalkAfter,'Photo mode canvas did not change after holding W in walk mode')
 await btn('退出漫游').click()
 await btn('进入漫游').waitFor({state:'visible'})

 // 3. Direct deep-link /xuedao?mode=astra + walk mode + canopy pass-through check
 await page.goto(xuedaoUrl('mode=astra'))
 assert(await page.locator('#xdPanel').isHidden())
 await btn('参与共建').click()
 await page.waitForSelector('fieldset:not([disabled])')
 assert.equal(await astraToggle.getAttribute('aria-pressed'),'true')
 assert.match(await page.locator('.xdBadge').innerText(),/6\.3 Astra 录像复原验证版（待实景验收）/)
 assert.equal(await btn('东口街景').getAttribute('aria-pressed'),'true')
 await page.screenshot({path:root+'/astra-desktop.png'})

 await btn('进入漫游').click()
 await btn('退出漫游').waitFor({state:'visible'})
 await page.waitForTimeout(200)
 const beforeWalk=await canvas.screenshot({path:root+'/walk-before.png'})
 await page.keyboard.down('w')
 await page.waitForTimeout(700)
 await page.keyboard.up('w')
 await page.waitForTimeout(200)
 const afterWalk=await canvas.screenshot({path:root+'/walk-after.png'})
 assert.notDeepEqual(beforeWalk,afterWalk,'Canvas did not change after holding W in walk mode (possible canopy collision block)')
 await btn('退出漫游').click()
 await btn('进入漫游').waitFor({state:'visible'})

 // Also verify entering walk mode from 全景 spawns on the street and advances
 await btn('全景').click()
 await btn('进入漫游').click()
 await btn('退出漫游').waitFor({state:'visible'})
 await page.waitForTimeout(200)
 const overviewWalkBefore=await canvas.screenshot()
 await page.keyboard.down('w')
 await page.waitForTimeout(700)
 await page.keyboard.up('w')
 await page.waitForTimeout(200)
 const overviewWalkAfter=await canvas.screenshot()
 assert.notDeepEqual(overviewWalkBefore,overviewWalkAfter,'Canvas did not change after walking from overview spawn')
 await btn('退出漫游').click()
 await btn('进入漫游').waitFor({state:'visible'})
 await page.close()

 // 4. zh-TW locale & 375x812 narrow mobile viewport checks (base + Photo + Astra with dual buttons)
 const mobile=await browser.newPage({locale:'zh-TW',viewport:{width:375,height:812}})
 mobile.setDefaultTimeout(20000)
 attachErrors(mobile,'mobile-zh-TW')
 const mBtn=t=>mobile.getByRole('button',{name:t,exact:true})
 const checkMobileLayout=async label=>{
  const [badge,compare]=await Promise.all([
   mobile.locator('.xdBadge').boundingBox(),
   mobile.locator('.xdCompare').boundingBox()
  ])
  assert(badge&&compare,`Missing badge/compare boxes in ${label} mobile view`)
  assert(!boxesOverlap(badge,compare),`Mobile ${label} badge & compare overlap: ${JSON.stringify({badge,compare})}`)
  const scrollWidth=await mobile.evaluate(()=>document.documentElement.scrollWidth)
  assert(scrollWidth<=377,`Mobile ${label} document scrollWidth overflow: ${scrollWidth}`)
  const asideOverflow=await mobile.locator('aside').evaluate(el=>el.scrollWidth-el.clientWidth)
  assert(asideOverflow<=2,`Mobile ${label} aside horizontal overflow: ${asideOverflow}`)
 }

 await mobile.goto(baseUrl)
 await mBtn('參與共建').click()
 await mobile.waitForSelector('fieldset:not([disabled])')
 await mBtn('實景空間重建').waitFor({state:'visible'})
 await mBtn('6.3 Astra 錄影復原').waitFor({state:'visible'})
 await checkMobileLayout('base')

 await mBtn('實景空間重建').click()
 await mobile.waitForSelector('fieldset:not([disabled])')
 assert.match(await mobile.locator('.xdBadge').innerText(),/真實街廓 \+ 錄影量測重建版（待實景驗收）/)
 await mBtn('東口街景').waitFor({state:'visible'})
 await mBtn('中段街景').waitFor({state:'visible'})
 await mBtn('西口回望').waitFor({state:'visible'})
 await mBtn('切回初始底圖糾錯').waitFor({state:'visible'})
 await checkMobileLayout('photo')
 await mobile.screenshot({path:root+'/photo-mobile-zh-TW.png'})

 await mBtn('6.3 Astra 錄影復原').click()
 await mobile.waitForSelector('fieldset:not([disabled])')
 assert.match(await mobile.locator('.xdBadge').innerText(),/6\.3 Astra 錄影復原驗證版（待實景驗收）/)
 await mBtn('東口街景').waitFor({state:'visible'})
 await mBtn('中段街景').waitFor({state:'visible'})
 await mBtn('西口回望').waitFor({state:'visible'})
 await mBtn('切回初始底圖糾錯').waitFor({state:'visible'})
 await checkMobileLayout('astra')
 await mobile.screenshot({path:root+'/astra-mobile-zh-TW.png'})
 await mobile.close()

 assert.deepEqual(errors,[],'Unexpected runtime errors: '+errors.join('; '))
 console.log(`PASS xuedao Photo (${useRealPhoto?'real asset':'synthetic JPEG GLB'}) & Astra (${useRealAstra?'real asset':'synthetic asset'}), direct ?mode=photo/?mode=astra, 3-mode toggles, walk, zh-TW 375x812 layout`)
}finally{
 server.kill()
 localServer.closeAllConnections()
 localServer.close()
 await browser.close()
}
