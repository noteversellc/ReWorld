import {chromium} from 'playwright'
import {
 appendFileSync,
 copyFileSync,
 existsSync,
 mkdirSync,
 mkdtempSync,
 readFileSync,
 statSync,
 truncateSync,
 writeFileSync
} from 'node:fs'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {serve} from '../studio/server.mjs'
import {videoStore,DEFAULT_CHUNK_BYTES} from '../studio/videoStore.mjs'

const sha=buf=>createHash('sha256').update(buf).digest('hex')

function makeSyntheticMp4(totalBytes){
 const buf=Buffer.alloc(totalBytes)
 // Valid ISO Base Media / MP4 ftyp box header (24 bytes)
 buf.writeUInt32BE(24,0)
 buf.write('ftyp',4,'ascii')
 buf.write('isom',8,'ascii')
 buf.writeUInt32BE(0x200,12)
 buf.write('isommp42',16,'ascii')
 // Deterministic pseudo-random payload so SHA-256 & Range checks are strict
 buf.writeUInt32BE(totalBytes-24,24)
 buf.write('mdat',28,'ascii')
 const pattern=randomBytes(4096)
 for(let pos=32;pos<totalBytes;pos+=pattern.length){
  pattern.copy(buf,pos,0,Math.min(pattern.length,totalBytes-pos))
 }
 return buf
}

function makeSyntheticWebm(totalBytes){
 const buf=Buffer.alloc(totalBytes)
 buf[0]=0x1a;buf[1]=0x45;buf[2]=0xdf;buf[3]=0xa3
 randomBytes(Math.min(1024,totalBytes-4)).copy(buf,4)
 return buf
}

function makeSyntheticQuickTimeMov(totalBytes){
 const buf=Buffer.alloc(totalBytes)
 buf.writeUInt32BE(8,0)
 buf.write('wide',4,'ascii')
 buf.writeUInt32BE(totalBytes-8,8)
 buf.write('mdat',12,'ascii')
 const pattern=randomBytes(4096)
 for(let pos=16;pos<totalBytes;pos+=pattern.length){
  pattern.copy(buf,pos,0,Math.min(pattern.length,totalBytes-pos))
 }
 return buf
}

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

const root=resolve('output/v143')
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(root+'/trial-')
for(const name of ['earth.jpg','xuedao.glb'])copyFileSync('studio/'+name,dir+'/'+name)
for(const name of ['trial.html','index.html','offline.html','earth.html','trialServer.mjs']){
 copyFileSync('output/reworld/build/'+name,dir+'/'+name)
}
for(const name of ['lakeside.glb.gz','districts.glb.gz','highland.glb.gz','pavers.jpg','pavers-normal.jpg','trees.json']){
 copyFileSync('public/'+name,dir+'/'+name)
}
const codes=['owner','member1','member2']
writeFileSync(dir+'/access.json',JSON.stringify(codes.map(c=>sha(c))))

const port=Number(process.env.VIDEO_TEST_PORT||15289)
const url='http://127.0.0.1:'+port
const trialProc=spawn(process.execPath,['trialServer.mjs'],{
 cwd:dir,
 env:{...process.env,TRIAL_DIR:dir,TRIAL_ORIGIN:url,PORT:String(port)},
 stdio:'inherit'
})
trialProc.once('exit',code=>{
 if(code)throw Error('Video test server failed on port '+port)
})

// Also spin up local workbench server.mjs in an isolated temp dir
const localDir=mkdtempSync(root+'/local-')
const localServer=serve(localDir,false)
await new Promise(r=>localServer.listen(0,'127.0.0.1',r))
const localUrl='http://127.0.0.1:'+localServer.address().port

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})

// Generate a real compact JPEG keyframe via Chromium canvas (< 300 KiB)
const sampleJpgUrl=await (async()=>{
 const p=await browser.newPage()
 const url=await p.evaluate(()=>{
  const c=document.createElement('canvas');c.width=320;c.height=180
  const ctx=c.getContext('2d')
  ctx.fillStyle='#1b6b56';ctx.fillRect(0,0,320,180)
  ctx.fillStyle='#f4e6c2';ctx.fillRect(40,40,240,100)
  return c.toDataURL('image/jpeg',0.8)
 })
 await p.close()
 return url
})()
const sampleJpgBuf=Buffer.from(sampleJpgUrl.slice('data:image/jpeg;base64,'.length),'base64')
assert(sampleJpgBuf.length>=128&&sampleJpgBuf.length<=300*1024&&sampleJpgBuf.readUInt16BE(0)===0xffd8&&sampleJpgBuf.readUInt16BE(sampleJpgBuf.length-2)===0xffd9)

try{
 await waitForServer(url)

 // --- 1. Unit checks on videoStore storage cap & retention cleanup ---
 {
  assert.equal(DEFAULT_CHUNK_BYTES,2*1024*1024)
  const unitDir=mkdtempSync(root+'/unit-')
  const check=(ok,msg,status=400)=>{if(!ok)throw Object.assign(new Error(msg),{status})}
  const smallStore=videoStore(unitDir,check,{maxTotalBytes:2000})
  const ctx={me:'guest-a',owner:false,authenticated:false}
  const init1=smallStore.init(ctx,{site:'xuedao',fileName:'a.mp4',mimeType:'video/mp4',totalBytes:1500,rights:true})
  assert.equal(init1.resumed,false)
  assert.equal(init1.chunkBytes,2*1024*1024)
  assert.throws(()=>smallStore.init(ctx,{site:'xuedao',fileName:'b.mp4',mimeType:'video/mp4',totalBytes:1000,rights:true}),err=>err.status===507)
  // Test cleanup of stale .part (>24h) and archived >14d
  const idxPath=resolve(unitDir,'videos','index.json')
  const idx=JSON.parse(readFileSync(idxPath,'utf8'))
  idx.items[0].updated=Date.now()-25*3600*1000
  writeFileSync(resolve(unitDir,'videos',init1.uploadId+'.part'),makeSyntheticMp4(64))
  writeFileSync(idxPath,JSON.stringify(idx))
  const res1=smallStore.clean(Date.now())
  assert.equal(res1.purgedParts,1)
  assert.equal(existsSync(resolve(unitDir,'videos',init1.uploadId+'.part')),false)

  // Archived >14d purge
  const init2=smallStore.init(ctx,{site:'xuedao',fileName:'old.mp4',mimeType:'video/mp4',totalBytes:1024,rights:true})
  const mp4=makeSyntheticMp4(1024)
  await smallStore.chunk(ctx,new URLSearchParams({id:init2.uploadId,offset:'0'}),{'x-chunk-sha256':sha(mp4)},[mp4])
  await smallStore.complete(ctx,{uploadId:init2.uploadId,sha256:sha(mp4),frames:[{timeSec:1.2,dataUrl:sampleJpgUrl}]})
  assert.equal(existsSync(resolve(unitDir,'videos',init2.uploadId+'.bin')),true)
  assert.equal(existsSync(resolve(unitDir,'videos',init2.uploadId+'-frame-0.jpg')),true)
  const idx2=JSON.parse(readFileSync(idxPath,'utf8'))
  idx2.items[0].time=Date.now()-15*24*3600*1000
  writeFileSync(idxPath,JSON.stringify(idx2))
  const res2=smallStore.clean(Date.now())
  assert.equal(res2.purgedExpired,1)
  assert.equal(existsSync(resolve(unitDir,'videos',init2.uploadId+'.bin')),false)
  assert.equal(existsSync(resolve(unitDir,'videos',init2.uploadId+'-frame-0.jpg')),false)

  // Pinned video exempt from 14-day retention purge; owner complete auto-pins & auto-approves on xuedao
  const pinDir=mkdtempSync(root+'/pin-')
  const pinStore=videoStore(pinDir,check,{maxTotalBytes:4*1024*1024})
  const ownerUnitCtx={me:'owner-u',owner:true,authenticated:true}
  const pinMp4=makeSyntheticMp4(2048)
  const pinInit=pinStore.init(ownerUnitCtx,{site:'xuedao',fileName:'pinned.mp4',mimeType:'video/mp4',totalBytes:pinMp4.length,note:'从东口到西口调头返回东口',rights:true})
  await pinStore.chunk(ownerUnitCtx,new URLSearchParams({id:pinInit.uploadId,offset:'0'}),{'x-chunk-sha256':sha(pinMp4)},[pinMp4])
  const pinDone=await pinStore.complete(ownerUnitCtx,{uploadId:pinInit.uploadId,sha256:sha(pinMp4),frames:[{timeSec:1.0,dataUrl:sampleJpgUrl}]})
  assert.equal(pinDone.pinned,true)
  assert.equal(pinDone.approvedForRestore,true)
  const pinQueue=resolve(pinDir,'videos','queue',pinInit.uploadId+'.json')
  assert.equal(existsSync(pinQueue),true)
  assert.equal(statSync(pinQueue).mode&0o777,0o600)
  const pinJob=JSON.parse(readFileSync(pinQueue,'utf8'))
  assert.equal(pinJob.uploadId,pinInit.uploadId)
  assert.equal(pinJob.pinned,true)
  assert.equal(pinJob.approvedForRestore,true)
  // Simulate >14d age on pinned video -> must NOT be purged or marked expired
  const pinIdxPath=resolve(pinDir,'videos','index.json')
  const pinIdx=JSON.parse(readFileSync(pinIdxPath,'utf8'))
  pinIdx.items[0].time=Date.now()-20*24*3600*1000
  writeFileSync(pinIdxPath,JSON.stringify(pinIdx))
  const pinClean=pinStore.clean(Date.now())
  assert.equal(pinClean.purgedExpired,0)
  assert.equal(existsSync(resolve(pinDir,'videos',pinInit.uploadId+'.bin')),true)
  const pinList=pinStore.list(ownerUnitCtx,'xuedao')
  assert.equal(pinList.length,1)
  assert.equal(pinList[0].pinned,true)
  assert.equal(pinList[0].approvedForRestore,true)
  assert.equal(pinList[0].expired,false)
  assert.equal(pinList[0].processingState,'queued')
  assert.deepEqual(pinStore.frame(ownerUnitCtx,new URLSearchParams({id:pinInit.uploadId,index:'0'})),sampleJpgBuf)
  // Withdraw pinned video must still delete .bin, queue/<id>.json, and <id>-dense/
  const pinDenseDir=resolve(pinDir,'videos',pinInit.uploadId+'-dense')
  mkdirSync(pinDenseDir,{recursive:true})
  writeFileSync(resolve(pinDenseDir,'dense-0.jpg'),sampleJpgBuf)
  pinStore.withdraw(ownerUnitCtx,{uploadId:pinInit.uploadId})
  assert.equal(existsSync(resolve(pinDir,'videos',pinInit.uploadId+'.bin')),false)
  assert.equal(existsSync(pinQueue),false)
  assert.equal(existsSync(pinDenseDir),false)

  // Sequential append, partial-tail truncation on resume, short-.part conflict, and QuickTime wide+mdat magic
  const seqDir=mkdtempSync(root+'/seq-')
  const seqStore=videoStore(seqDir,check,{maxTotalBytes:4*1024*1024})
  const movBuf=makeSyntheticQuickTimeMov(160*1024)
  const movSha=sha(movBuf)
  const movC0=movBuf.subarray(0,64*1024)
  const movC1=movBuf.subarray(64*1024,128*1024)
  const movC2=movBuf.subarray(128*1024)
  const seqInit=seqStore.init(ctx,{site:'xuedao',fileName:'IMG_WIDE.MOV',mimeType:'video/quicktime',totalBytes:movBuf.length,rights:true})
  const partFile=resolve(seqDir,'videos',seqInit.uploadId+'.part')
  await seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:'0'}),{'x-chunk-sha256':sha(movC0)},[movC0])
  assert.equal(statSync(partFile).size,movC0.length)

  // Short .part (< offset) must report conflict with actual disk size and sync index
  truncateSync(partFile,movC0.length-1024)
  const shortRes=await seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:String(movC0.length)}),{'x-chunk-sha256':sha(movC1)},[movC1])
  assert.deepEqual(shortRes,{conflict:true,uploadedBytes:movC0.length-1024})
  const repairSlice=movC0.subarray(movC0.length-1024)
  await seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:String(movC0.length-1024)}),{'x-chunk-sha256':sha(repairSlice)},[repairSlice])
  assert.equal(statSync(partFile).size,movC0.length)

  // Trailing stale bytes left on .part from an aborted chunk must be truncated before sequential append
  appendFileSync(partFile,Buffer.alloc(4096,0xee))
  assert.equal(statSync(partFile).size,movC0.length+4096)
  const c1Res=await seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:String(movC0.length)}),{'x-chunk-sha256':sha(movC1)},[movC1])
  assert.deepEqual(c1Res,{uploadedBytes:movC0.length+movC1.length})
  assert.equal(statSync(partFile).size,movC0.length+movC1.length)

  // Failed chunk at offset > 0 must restore .part cleanly to offset
  await assert.rejects(
   ()=>seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:String(movC0.length+movC1.length)}),{'x-chunk-sha256':'0'.repeat(64)},[movC2]),
   err=>err.status===400&&err.message==='checksum'
  )
  assert.equal(statSync(partFile).size,movC0.length+movC1.length)

  const c2Res=await seqStore.chunk(ctx,new URLSearchParams({id:seqInit.uploadId,offset:String(movC0.length+movC1.length)}),{'x-chunk-sha256':sha(movC2)},[movC2])
  assert.deepEqual(c2Res,{uploadedBytes:movBuf.length})
  const seqDone=await seqStore.complete(ctx,{uploadId:seqInit.uploadId,sha256:movSha})
  assert.equal(seqDone.sha256,movSha)
  assert.deepEqual(readFileSync(resolve(seqDir,'videos',seqInit.uploadId+'.bin')),movBuf)
  console.log('PASS unit: DEFAULT_CHUNK_BYTES=2MiB, storage cap, purge, wide+mdat QuickTime, sequential append & stale-tail truncation')
 }

 // --- 2. HTTP protocol tests against trialServer.mjs ---
 const guestCtx=await browser.newContext()
 const guestApi=guestCtx.request
 const otherCtx=await browser.newContext()
 const otherApi=otherCtx.request
 const ownerCtx=await browser.newContext({locale:'zh-CN'})
 const ownerApi=ownerCtx.request

 // Owner login
 {
  const loginRes=await ownerApi.post(url+'/login',{data:{code:'owner'},headers:{origin:url}})
  assert.equal(loginRes.status(),200)
 }
 // Other visitor gets their own visitor cookie
 {
  const r=await otherApi.get(url+'/api/state')
  assert.equal(r.status(),200)
  const csp=r.headers()['content-security-policy']||''
  assert(csp.includes("media-src 'self' blob:"),'CSP missing media-src: '+csp)
 }

 // Reject missing rights (400), invalid site (400), bad nickname (400)
 {
  const bad1=await guestApi.post(url+'/api/video/init',{
   data:{site:'xuedao',fileName:'walk.mp4',mimeType:'video/mp4',totalBytes:1024,rights:false},
   headers:{origin:url}
  })
  assert.equal(bad1.status(),400)
  const bad2=await guestApi.post(url+'/api/video/init',{
   data:{site:'other',fileName:'walk.mp4',mimeType:'video/mp4',totalBytes:1024,rights:true},
   headers:{origin:url}
  })
  assert.equal(bad2.status(),400)
  const bad3=await guestApi.post(url+'/api/video/init',{
   data:{site:'xuedao',fileName:'walk.mp4',mimeType:'video/mp4',totalBytes:1024,nickname:'bad\u202ename',rights:true},
   headers:{origin:url}
  })
  assert.equal(bad3.status(),400)
 }

 // First-time guest init WITHOUT prior /api/state issues visitor cookie & succeeds!
 const videoBuf=makeSyntheticMp4(DEFAULT_CHUNK_BYTES+1024*512) // 4.5 MiB across 2 chunks
 const videoSha=sha(videoBuf)
 const chunk0=videoBuf.subarray(0,DEFAULT_CHUNK_BYTES)
 const chunk1=videoBuf.subarray(DEFAULT_CHUNK_BYTES)
 const fileMeta={
  site:'xuedao',
  target:'XD-A01',
  fileName:'IMG_2026.MOV',
  mimeType:'video/quicktime',
  totalBytes:videoBuf.length,
  lastModified:1734200000000,
  durationSec:125.4,
  device:'iPhone',
  note:'从学道街北口向南实拍',
  nickname:'步行者',
  year:2026,
  view:2,
  rights:true
 }
 const initRes=await guestApi.post(url+'/api/video/init',{data:fileMeta,headers:{origin:url}})
 assert.equal(initRes.status(),200,await initRes.text())
 const initJson=await initRes.json()
 assert.equal(initJson.uploadedBytes,0)
 assert.equal(initJson.chunkBytes,DEFAULT_CHUNK_BYTES)
 assert.equal(initJson.resumed,false)
 const uploadId=initJson.uploadId

 // Reject invalid magic bytes on chunk 0 (400)
 {
  const junk=Buffer.from('NOT_A_VIDEO_HEADER_PAYLOAD_1234567890')
  const r=await guestApi.post(url+'/api/video/chunk?id='+uploadId+'&offset=0',{
   data:junk,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(junk)}
  })
  assert.equal(r.status(),400)
 }

 // Reject bad checksum on chunk 0 (400)
 {
  const r=await guestApi.post(url+'/api/video/chunk?id='+uploadId+'&offset=0',{
   data:chunk0,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':'0'.repeat(64)}
  })
  assert.equal(r.status(),400)
 }

 // Reject oversized chunk > 8 MiB (413)
 {
  const bigInit=await otherApi.post(url+'/api/video/init',{
   data:{site:'xuedao',fileName:'big.mp4',mimeType:'video/mp4',totalBytes:20*1024*1024,rights:true},
   headers:{origin:url}
  })
  assert.equal(bigInit.status(),200)
  const {uploadId:bigId}=await bigInit.json()
  const huge=makeSyntheticMp4(8*1024*1024+16)
  const r=await otherApi.post(url+'/api/video/chunk?id='+bigId+'&offset=0',{
   data:huge,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(huge)}
  })
  assert.equal(r.status(),413)
  await otherApi.post(url+'/api/video/withdraw',{data:{uploadId:bigId},headers:{origin:url}})
 }

 // Upload chunk 0 (4 MiB)
 {
  const r=await guestApi.post(url+'/api/video/chunk?id='+uploadId+'&offset=0',{
   data:chunk0,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(chunk0)}
  })
  assert.equal(r.status(),200,await r.text())
  assert.deepEqual(await r.json(),{uploadedBytes:chunk0.length})
 }

 // Simulate interruption/reload -> init resumes same uploadId at chunk0.length!
 {
  const r=await guestApi.post(url+'/api/video/init',{data:fileMeta,headers:{origin:url}})
  assert.equal(r.status(),200)
  const resumed=await r.json()
  assert.equal(resumed.uploadId,uploadId)
  assert.equal(resumed.uploadedBytes,chunk0.length)
  assert.equal(resumed.resumed,true)
 }

 // Test 409 offset mismatch recovery
 {
  const r=await guestApi.post(url+'/api/video/chunk?id='+uploadId+'&offset=0',{
   data:chunk0,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(chunk0)}
  })
  assert.equal(r.status(),409)
  assert.deepEqual(await r.json(),{uploadedBytes:chunk0.length})
 }

 // Unauthorized visitor cannot upload chunks to guest's session (403)
 {
  const r=await otherApi.post(url+'/api/video/chunk?id='+uploadId+'&offset='+chunk0.length,{
   data:chunk1,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(chunk1)}
  })
  assert.equal(r.status(),403)
 }

 // Upload remaining chunk 1
 {
  const r=await guestApi.post(url+'/api/video/chunk?id='+uploadId+'&offset='+chunk0.length,{
   data:chunk1,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(chunk1)}
  })
  assert.equal(r.status(),200,await r.text())
  assert.deepEqual(await r.json(),{uploadedBytes:videoBuf.length})
 }

 // Complete with 2 keyframes + full-file SHA-256 verification
 {
  const badComplete=await guestApi.post(url+'/api/video/complete',{
   data:{uploadId,sha256:'f'.repeat(64)},
   headers:{origin:url}
  })
  assert.equal(badComplete.status(),400)

  const compRes=await guestApi.post(url+'/api/video/complete',{
   data:{
    uploadId,
    sha256:videoSha,
    frames:[{timeSec:12.5,dataUrl:sampleJpgUrl},{timeSec:64.0,dataUrl:sampleJpgUrl}]
   },
   headers:{origin:url}
  })
  assert.equal(compRes.status(),200,await compRes.text())
  const comp=await compRes.json()
  assert.equal(comp.id,uploadId)
  assert.equal(comp.sha256,videoSha)
  assert.equal(comp.totalBytes,videoBuf.length)
  assert.equal(comp.frameCount,2)
 }

  // Verify permissions & files on disk (including queue job)
  {
   const vDir=resolve(dir,'videos')
   assert.equal(statSync(vDir).mode&0o777,0o700)
   assert.equal(existsSync(resolve(vDir,uploadId+'.part')),false)
   assert.equal(existsSync(resolve(vDir,uploadId+'.bin')),true)
   assert.equal(statSync(resolve(vDir,uploadId+'.bin')).mode&0o777,0o600)
   assert.equal(existsSync(resolve(vDir,uploadId+'-frame-0.jpg')),true)
   assert.equal(existsSync(resolve(vDir,uploadId+'-frame-1.jpg')),true)
   assert.equal(existsSync(resolve(vDir,'queue',uploadId+'.json')),true)
   assert.equal(statSync(resolve(vDir,'queue',uploadId+'.json')).mode&0o777,0o600)
  }

  // Write simulated Stage 1 dense output (<uploadId>-dense/manifest.json + dense-0..2.jpg)
  {
   const denseDir=resolve(dir,'videos',uploadId+'-dense')
   mkdirSync(denseDir,{recursive:true,mode:0o700})
   const denseFrames=[
    {index:0,file:'dense-0.jpg',timeSec:12.0,sharpness:420.5,luma:132,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'east_to_west_south',facing:'south',eastToWest:0.2,approxX:75.0},
    {index:1,file:'dense-1.jpg',timeSec:62.0,sharpness:380.2,luma:128,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'west_turnaround',facing:'west_intersection',eastToWest:1.0,approxX:-125.0},
    {index:2,file:'dense-2.jpg',timeSec:110.0,sharpness:450.8,luma:135,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'west_to_east_north',facing:'north',eastToWest:0.3,approxX:50.0}
   ]
   for(const f of denseFrames)writeFileSync(resolve(denseDir,f.file),sampleJpgBuf,{mode:0o600})
   writeFileSync(resolve(denseDir,'manifest.json'),JSON.stringify({
    version:1,
    uploadId,
    videoSha256:videoSha,
    routeMode:'east_west_roundtrip',
    width:320,
    height:180,
    durationSec:125.4,
    sampleFps:1.0,
    totalSampled:125,
    frameCount:3,
    segments:{east_to_west_south:1,west_turnaround:1,west_to_east_north:1},
    frames:denseFrames
   }),{mode:0o600})
  }

  // Verify HTTP Range (206 Partial Content), full download (200), frame & dense-frame (200 JPEG)
  {
   const rangeRes=await guestApi.get(url+'/api/video/file?id='+uploadId,{headers:{range:'bytes=0-1023'}})
   assert.equal(rangeRes.status(),206)
   assert.equal(rangeRes.headers()['accept-ranges'],'bytes')
   assert.equal(rangeRes.headers()['content-range'],'bytes 0-1023/'+videoBuf.length)
   assert.equal(rangeRes.headers()['content-length'],'1024')
   assert.deepEqual(await rangeRes.body(),videoBuf.subarray(0,1024))

   const fullRes=await guestApi.get(url+'/api/video/file?id='+uploadId)
   assert.equal(fullRes.status(),200)
   assert.equal(sha(await fullRes.body()),videoSha)

   const frameRes=await guestApi.get(url+'/api/video/frame?id='+uploadId+'&index=0')
   assert.equal(frameRes.status(),200)
   assert.equal(frameRes.headers()['content-type'],'image/jpeg')
   assert.deepEqual(await frameRes.body(),sampleJpgBuf)

   const denseRes=await guestApi.get(url+'/api/video/dense-frame?id='+uploadId+'&index=0')
   assert.equal(denseRes.status(),200)
   assert.equal(denseRes.headers()['content-type'],'image/jpeg')
   assert.deepEqual(await denseRes.body(),sampleJpgBuf)
  }

  // Privacy isolation: other visitor sees nothing and gets 403 everywhere (including dense-frame & moderate)
  {
   const otherList=await (await otherApi.get(url+'/api/video/list?site=xuedao')).json()
   assert.deepEqual(otherList,[])
   assert.equal((await otherApi.get(url+'/api/video/frame?id='+uploadId+'&index=0')).status(),403)
   assert.equal((await otherApi.get(url+'/api/video/dense-frame?id='+uploadId+'&index=0')).status(),403)
   assert.equal((await otherApi.get(url+'/api/video/file?id='+uploadId)).status(),403)
   assert.equal((await otherApi.post(url+'/api/video/withdraw',{data:{uploadId},headers:{origin:url}})).status(),403)
   assert.equal((await otherApi.post(url+'/api/video/moderate',{data:{uploadId,pinned:true},headers:{origin:url}})).status(),403)
   assert.equal((await guestApi.post(url+'/api/video/moderate',{data:{uploadId,pinned:true},headers:{origin:url}})).status(),403)
  }

  // Maintainer (owner) sees contributor video, dense frames, can inspect dense-frame & moderate
  {
   const ownerList=await (await ownerApi.get(url+'/api/video/list?site=xuedao')).json()
   assert.equal(ownerList.length,1)
   assert.equal(ownerList[0].id,uploadId)
   assert.equal(ownerList[0].own,false)
   assert.equal('author' in ownerList[0],false)
   assert.equal(ownerList[0].nickname,'步行者')
   assert.equal(ownerList[0].frames.length,2)
   assert.equal(ownerList[0].processingState,'ready')
   assert.equal(ownerList[0].denseFrames.length,3)
   assert.equal(ownerList[0].denseSummary.routeMode,'east_west_roundtrip')
   assert.equal((await ownerApi.get(url+'/api/video/frame?id='+uploadId+'&index=1')).status(),200)
   assert.equal((await ownerApi.get(url+'/api/video/dense-frame?id='+uploadId+'&index=2')).status(),200)
   assert.equal((await ownerApi.get(url+'/api/video/file?id='+uploadId,{headers:{range:'bytes=0-15'}})).status(),206)

   // Moderate: approveForRestore forces pinned=true and refreshes queue/<uploadId>.json
   const modRes=await ownerApi.post(url+'/api/video/moderate',{data:{uploadId,approvedForRestore:true},headers:{origin:url}})
   assert.equal(modRes.status(),200,await modRes.text())
   const modJson=await modRes.json()
   assert.equal(modJson.pinned,true)
   assert.equal(modJson.approvedForRestore,true)
   const qJob=JSON.parse(readFileSync(resolve(dir,'videos','queue',uploadId+'.json'),'utf8'))
   assert.equal(qJob.approvedForRestore,true)
   assert.equal(qJob.pinned,true)
  }

 // Rate limit test for anonymous guest (max 2/24h -> 2nd ok, 3rd returns 429)
 {
  const webm=makeSyntheticWebm(1024)
  const r2=await guestApi.post(url+'/api/video/init',{
   data:{site:'sjtu',fileName:'lake.webm',mimeType:'video/webm',totalBytes:webm.length,rights:true},
   headers:{origin:url}
  })
  assert.equal(r2.status(),200)
  const {uploadId:id2}=await r2.json()
  const c2=await guestApi.post(url+'/api/video/chunk?id='+id2+'&offset=0',{
   data:webm,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(webm)}
  })
  assert.equal(c2.status(),200)
  const d2=await guestApi.post(url+'/api/video/complete',{data:{uploadId:id2},headers:{origin:url}})
  assert.equal(d2.status(),200)

  const r3=await guestApi.post(url+'/api/video/init',{
   data:{site:'sjtu',fileName:'third.webm',mimeType:'video/webm',totalBytes:1024,rights:true},
   headers:{origin:url}
  })
  assert.equal(r3.status(),429)

  // Withdraw 2nd video
  const w2=await guestApi.post(url+'/api/video/withdraw',{data:{uploadId:id2},headers:{origin:url}})
  assert.equal(w2.status(),200)
 }

 // Contributor withdraws 1st video -> deletes files, scrubs note/nickname, returns 404 afterward
 {
  const w=await guestApi.post(url+'/api/video/withdraw',{data:{uploadId},headers:{origin:url}})
  assert.equal(w.status(),200)
  assert.deepEqual(await w.json(),{ok:true,id:uploadId})
  const vDir=resolve(dir,'videos')
  assert.equal(existsSync(resolve(vDir,uploadId+'.bin')),false)
  assert.equal(existsSync(resolve(vDir,uploadId+'-frame-0.jpg')),false)
  assert.equal(existsSync(resolve(vDir,uploadId+'-frame-1.jpg')),false)
  assert.equal(existsSync(resolve(vDir,'queue',uploadId+'.json')),false)
  assert.equal(existsSync(resolve(vDir,uploadId+'-dense')),false)
  const indexRaw=readFileSync(resolve(vDir,'index.json'),'utf8')
  assert(!indexRaw.includes('步行者'))
  assert(!indexRaw.includes('从学道街北口向南实拍'))
  assert.equal((await ownerApi.get(url+'/api/video/file?id='+uploadId)).status(),404)
  assert.equal((await ownerApi.get(url+'/api/video/frame?id='+uploadId+'&index=0')).status(),404)
  assert.equal((await ownerApi.get(url+'/api/video/dense-frame?id='+uploadId+'&index=0')).status(),404)
  assert.equal((await (await ownerApi.get(url+'/api/video/list?site=xuedao')).json()).length,0)
 }
  // QuickTime .mov starting with wide (size=8) + mdat atom end-to-end with multi-chunk append & stale tail truncation
  {
   const movBuf=makeSyntheticQuickTimeMov(3*128*1024+1337)
   const movSha=sha(movBuf)
   const m0=movBuf.subarray(0,128*1024)
   const m1=movBuf.subarray(128*1024,256*1024)
   const m2=movBuf.subarray(256*1024)
   const mi=await otherApi.post(url+'/api/video/init',{
    data:{site:'xuedao',fileName:'IMG_WIDE_HTTP.MOV',mimeType:'video/quicktime',totalBytes:movBuf.length,rights:true},
    headers:{origin:url}
   })
   assert.equal(mi.status(),200,await mi.text())
   const {uploadId:movId,chunkBytes}=await mi.json()
   assert.equal(chunkBytes,2*1024*1024)
   const mc0=await otherApi.post(url+'/api/video/chunk?id='+movId+'&offset=0',{
    data:m0,
    headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(m0)}
   })
   assert.equal(mc0.status(),200,await mc0.text())
   // Inject stale trailing bytes to simulate interrupted chunk write before resume
   appendFileSync(resolve(dir,'videos',movId+'.part'),Buffer.alloc(2048,0xaa))
   const mc1=await otherApi.post(url+'/api/video/chunk?id='+movId+'&offset='+m0.length,{
    data:m1,
    headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(m1)}
   })
   assert.equal(mc1.status(),200,await mc1.text())
   const mc2=await otherApi.post(url+'/api/video/chunk?id='+movId+'&offset='+(m0.length+m1.length),{
    data:m2,
    headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':sha(m2)}
   })
   assert.equal(mc2.status(),200,await mc2.text())
   const mDone=await otherApi.post(url+'/api/video/complete',{
    data:{uploadId:movId,sha256:movSha},
    headers:{origin:url}
   })
   assert.equal(mDone.status(),200,await mDone.text())
   const mFile=await otherApi.get(url+'/api/video/file?id='+movId)
   assert.equal(mFile.status(),200)
   const downloaded=await mFile.body()
   assert.equal(sha(downloaded),movSha)
   assert.deepEqual(downloaded,movBuf)
   assert.equal((await otherApi.post(url+'/api/video/withdraw',{data:{uploadId:movId},headers:{origin:url}})).status(),200)
  }
  console.log('PASS trialServer HTTP protocol: init/resume/409/chunk/complete/Range/frames/privacy/rate-limit/withdraw/QuickTime-wide')

 // --- 3. Local workbench studio/server.mjs protocol verification ---
 {
  const localCtx=await browser.newContext()
  const localApi=localCtx.request
  const st=await localApi.get(localUrl+'/api/state')
  assert.equal(st.status(),200)
  const localVideo=makeSyntheticMp4(65536)
  const iRes=await localApi.post(localUrl+'/api/video/init',{
   data:{site:'sjtu',fileName:'PXL_2026.mp4',mimeType:'video/mp4',totalBytes:localVideo.length,device:'Pixel',note:'本地测试录像',rights:true},
   headers:{origin:localUrl}
  })
  assert.equal(iRes.status(),200,await iRes.text())
  const {uploadId:lid}=await iRes.json()
  const cRes=await localApi.post(localUrl+'/api/video/chunk?id='+lid+'&offset=0',{
   data:localVideo,
   headers:{origin:localUrl,'content-type':'application/octet-stream','x-chunk-sha256':sha(localVideo)}
  })
  assert.equal(cRes.status(),200)
  const fRes=await localApi.post(localUrl+'/api/video/complete',{
   data:{uploadId:lid,sha256:sha(localVideo),frames:[{timeSec:2.0,dataUrl:sampleJpgUrl}]},
   headers:{origin:localUrl}
  })
  assert.equal(fRes.status(),200)
  const lRange=await localApi.get(localUrl+'/api/video/file?id='+lid,{headers:{range:'bytes=0-255'}})
  assert.equal(lRange.status(),206)
  assert.deepEqual(await lRange.body(),localVideo.subarray(0,256))
  assert.equal((await localApi.get(localUrl+'/api/video/frame?id='+lid+'&index=0')).status(),200)
  const lDenseDir=resolve(localDir,'videos',lid+'-dense')
  mkdirSync(lDenseDir,{recursive:true,mode:0o700})
  writeFileSync(resolve(lDenseDir,'dense-0.jpg'),sampleJpgBuf,{mode:0o600})
  writeFileSync(resolve(lDenseDir,'manifest.json'),JSON.stringify({
   version:1,uploadId:lid,videoSha256:sha(localVideo),routeMode:'chronological',width:320,height:180,durationSec:10,sampleFps:1,totalSampled:10,frameCount:1,
   segments:{front_segment:1},
   frames:[{index:0,file:'dense-0.jpg',timeSec:2.0,sharpness:300,luma:128,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'front_segment',facing:'street',eastToWest:0.2,approxX:75}]
  }),{mode:0o600})
  assert.equal((await localApi.get(localUrl+'/api/video/dense-frame?id='+lid+'&index=0')).status(),200)
  const lMod=await localApi.post(localUrl+'/api/video/moderate',{data:{uploadId:lid,pinned:false},headers:{origin:localUrl}})
  assert.equal(lMod.status(),200)
  assert.equal((await lMod.json()).pinned,false)
  const lList=await (await localApi.get(localUrl+'/api/video/list?site=sjtu')).json()
  assert.equal(lList.length,1)
  assert.equal(lList[0].denseFrames.length,1)
  assert.equal((await localApi.post(localUrl+'/api/video/withdraw',{data:{uploadId:lid},headers:{origin:localUrl}})).status(),200)
  assert.equal((await localApi.get(localUrl+'/api/video/file?id='+lid)).status(),404)
  assert.equal((await localApi.get(localUrl+'/api/video/dense-frame?id='+lid+'&index=0')).status(),404)
  await localCtx.close()
  console.log('PASS local server.mjs video endpoints: init/chunk/complete/Range/frame/dense-frame/moderate/list/withdraw')
 }

 // --- 4. Playwright Browser UI tests (/xuedao 1280x800 + /sjtu 375x812) ---
 const synthFile=resolve(root,'IMG_9001.mp4')
 writeFileSync(synthFile,makeSyntheticMp4(DEFAULT_CHUNK_BYTES+256*1024)) // 4.25 MiB (2 chunks in browser!)
 const synthWebm=resolve(root,'PXL_9002.webm')
 writeFileSync(synthWebm,makeSyntheticWebm(512*1024))

 const uiErrors=[]
 const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:800}})
 page.setDefaultTimeout(30000)
 page.on('pageerror',e=>uiErrors.push('pageerror: '+e.message))
 page.on('console',m=>{if(m.type()==='error')uiErrors.push('console.error: '+m.text())})
 page.on('dialog',d=>d.accept())

 // /xuedao desktop 1280x800
 await page.goto(url+'/xuedao')
 await page.getByRole('button',{name:'参与共建'}).click()
 await page.waitForSelector('fieldset:not([disabled])')
 const xdVideo=page.locator('.videoBox').first()
 await xdVideo.getByRole('button',{name:/实地录像上传/}).click()
 await xdVideo.locator('input[type=file]').setInputFiles(synthFile)
 await xdVideo.getByText('IMG_9001.mp4').waitFor()
 await xdVideo.getByLabel('拍摄设备').selectOption('iPhone')
 await xdVideo.getByLabel('路线与方向说明').fill('学道街北向南步行实拍测试')
 await xdVideo.locator('input[type=checkbox]').check()
 await xdVideo.getByRole('button',{name:'开始上传录像'}).click()
 await xdVideo.getByText('录像已归档，等待维护者查看。').waitFor()
 await xdVideo.locator('.videoCard').filter({hasText:'IMG_9001.mp4'}).waitFor()
 // Open player & verify video element mounts with /api/video/file?id=
 await xdVideo.getByRole('button',{name:'播放录像'}).click()
 const playerSrc=await xdVideo.locator('video.videoPlayer').getAttribute('src')
 assert(playerSrc&&playerSrc.startsWith('/api/video/file?id='),'Unexpected player src: '+playerSrc)
 await page.screenshot({path:root+'/xuedao-video-desktop.png'})
 // Check review tab also displays video archive
 await page.getByRole('button',{name:'我的提案',exact:true}).click()
 await page.locator('.videoArchiveOnly .videoCard').filter({hasText:'IMG_9001.mp4'}).waitFor()
 await page.locator('.videoArchiveOnly .videoWithdraw').click()
 await page.locator('.videoArchiveOnly').getByText('录像已撤回').waitFor()
 console.log('PASS Playwright UI /xuedao 1280x800: multi-chunk upload, archive, player, review tab, withdraw')

 // /sjtu mobile 375x812
 await page.setViewportSize({width:375,height:812})
 await page.goto(url+'/sjtu')
 await page.getByRole('button',{name:'参与共建'}).click()
 page.setDefaultTimeout(60000)
 await page.getByRole('button',{name:'思源湖',exact:true}).click()
 const sjVideo=page.locator('.videoBox').first()
 await sjVideo.getByRole('button',{name:/实地录像上传/}).click()
 await sjVideo.locator('input[type=file]').setInputFiles(synthWebm)
 await sjVideo.getByText('PXL_9002.webm').waitFor()
 assert.equal(await sjVideo.getByLabel('拍摄设备').inputValue(),'Pixel')
 await sjVideo.getByLabel('路线与方向说明').fill('思源湖南岸环拍')
 await sjVideo.locator('input[type=checkbox]').check()
 await sjVideo.getByRole('button',{name:'开始上传录像'}).click()
 await sjVideo.getByText('录像已归档，等待维护者查看。').waitFor()
 await sjVideo.locator('.videoCard').filter({hasText:'PXL_9002.webm'}).waitFor()
 // Verify no horizontal overflow inside aside on 375px mobile
 const overflow=await page.locator('aside').evaluate(el=>el.scrollWidth-el.clientWidth)
 assert(overflow<=2,'Mobile aside horizontal overflow: '+overflow)
 await page.screenshot({path:root+'/sjtu-video-mobile.png'})
 await sjVideo.locator('.videoWithdraw').click()
 await sjVideo.getByText('录像已撤回').waitFor()
 console.log('PASS Playwright UI /sjtu 375x812 mobile: device auto-detect, upload, layout, withdraw')

 // --- 5. Playwright UI: Maintainer moderation, dense keyframes gallery, segment filter & 375px mobile layout ---
 {
  const uiMp4=makeSyntheticMp4(64*1024)
  const uiSha=sha(uiMp4)
  const uiInit=await otherApi.post(url+'/api/video/init',{
   data:{site:'xuedao',fileName:'IMG_DENSE_UI.MOV',mimeType:'video/quicktime',totalBytes:uiMp4.length,durationSec:180,device:'iPhone',note:'从东口右侧进入街道在西口调头回到东口',rights:true},
   headers:{origin:url}
  })
  assert.equal(uiInit.status(),200,await uiInit.text())
  const {uploadId:uiVid}=await uiInit.json()
  assert.equal((await otherApi.post(url+'/api/video/chunk?id='+uiVid+'&offset=0',{
   data:uiMp4,
   headers:{origin:url,'content-type':'application/octet-stream','x-chunk-sha256':uiSha}
  })).status(),200)
  assert.equal((await otherApi.post(url+'/api/video/complete',{data:{uploadId:uiVid,sha256:uiSha},headers:{origin:url}})).status(),200)
  const uiDenseDir=resolve(dir,'videos',uiVid+'-dense')
  mkdirSync(uiDenseDir,{recursive:true,mode:0o700})
  const uiDenseFrames=[
   {index:0,file:'dense-0.jpg',timeSec:15.0,sharpness:410.0,luma:130,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'east_to_west_south',facing:'south',eastToWest:0.18,approxX:80.0},
   {index:1,file:'dense-1.jpg',timeSec:90.0,sharpness:390.0,luma:126,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'west_turnaround',facing:'west_intersection',eastToWest:1.0,approxX:-125.0},
   {index:2,file:'dense-2.jpg',timeSec:155.0,sharpness:430.0,luma:134,sha256:sha(sampleJpgBuf),bytes:sampleJpgBuf.length,segment:'west_to_east_north',facing:'north',eastToWest:0.25,approxX:62.5}
  ]
  for(const f of uiDenseFrames)writeFileSync(resolve(uiDenseDir,f.file),sampleJpgBuf,{mode:0o600})
  writeFileSync(resolve(uiDenseDir,'manifest.json'),JSON.stringify({
   version:1,uploadId:uiVid,videoSha256:uiSha,routeMode:'east_west_roundtrip',width:320,height:180,durationSec:180,sampleFps:1,totalSampled:180,frameCount:3,
   segments:{east_to_west_south:1,west_turnaround:1,west_to_east_north:1},
   frames:uiDenseFrames
  }),{mode:0o600})

  const ownerPage=await ownerCtx.newPage()
  await ownerPage.setViewportSize({width:375,height:812})
  ownerPage.setDefaultTimeout(30000)
  ownerPage.on('pageerror',e=>uiErrors.push('owner pageerror: '+e.message))
  ownerPage.on('console',m=>{if(m.type()==='error')uiErrors.push('owner console.error: '+m.text())})
  ownerPage.on('dialog',d=>d.accept())

  await ownerPage.goto(url+'/xuedao')
  await ownerPage.getByRole('button',{name:'参与共建'}).click()
  await ownerPage.waitForSelector('fieldset:not([disabled])')
  await ownerPage.getByRole('button',{name:'审核',exact:true}).click()
  const card=ownerPage.locator('.videoArchiveOnly .videoCard').filter({hasText:'IMG_DENSE_UI.MOV'})
  await card.waitFor()
  await card.getByText('清晰关键帧 · 3').waitFor()

  // Maintainer pin & approve actions
  await card.getByRole('button',{name:'保全录像'}).click()
  await card.getByText('永久保全').waitFor()
  await card.getByRole('button',{name:'取消保全'}).waitFor()
  await card.getByRole('button',{name:'采纳并启动复原'}).click()
  await card.locator('.videoTag.restore').filter({hasText:'已排入复原'}).waitFor()

  // Expand dense keyframes & switch segment filters
  await card.getByRole('button',{name:'展开清晰关键帧'}).click()
  await card.locator('.videoDenseThumb').nth(2).waitFor()
  assert.equal(await card.locator('.videoDenseThumb').count(),3)

  // Verify dense thumbnails have no black-margin/rounded-corner bleed from .xdPanel img and render full-width (>= 200px)
  const denseImgStyle=await ownerPage.locator('.xdPanel .videoDenseThumb img').first().evaluate(el=>{
   const cs=getComputedStyle(el)
   return {marginTop:cs.marginTop,borderRadius:cs.borderRadius}
  })
  assert.equal(denseImgStyle.marginTop,'0px','Unexpected dense thumb marginTop: '+denseImgStyle.marginTop)
  assert.equal(denseImgStyle.borderRadius,'0px','Unexpected dense thumb borderRadius: '+denseImgStyle.borderRadius)
  const denseBox=await card.locator('.videoDenseThumb').first().boundingBox()
  assert(denseBox&&denseBox.width>=200,'Dense thumb too narrow on 375px mobile: '+JSON.stringify(denseBox))

  await card.getByRole('button',{name:'东→西 · 南侧立面'}).click()
  assert.equal(await card.locator('.videoDenseThumb').count(),1)
  await card.getByRole('button',{name:'全部区段'}).click()
  assert.equal(await card.locator('.videoDenseThumb').count(),3)

  // Verify 375px mobile aside has no horizontal overflow with dense gallery + badges + maintainer buttons
  const ownerOverflow=await ownerPage.locator('aside').evaluate(el=>el.scrollWidth-el.clientWidth)
  assert(ownerOverflow<=2,'Owner mobile aside horizontal overflow: '+ownerOverflow)

  // Open fullscreen native <dialog> lightbox from the first dense keyframe
  await card.locator('.videoDenseThumb button.videoThumbTrigger').first().click()
  const lightbox=ownerPage.locator('dialog.videoLightbox[open]')
  await lightbox.waitFor({state:'visible'})
  await lightbox.getByText('1 / 3').waitFor()
  await lightbox.getByText(/邻近建筑/).waitFor()

  // Zoom in inside lightbox and assert rendered image width increases significantly
  const stageImg=lightbox.locator('.videoLightboxStage img')
  await stageImg.waitFor({state:'visible'})
  const beforeImgBox=await stageImg.boundingBox()
  assert(beforeImgBox&&beforeImgBox.width>0,'Lightbox image missing before zoom')
  await lightbox.getByRole('button',{name:'放大'}).click()
  await ownerPage.waitForFunction(()=>{
   const img=document.querySelector('dialog.videoLightbox[open] .videoLightboxStage img')
   return img&&img.getBoundingClientRect().width>0
  })
  const afterImgBox=await stageImg.boundingBox()
  assert(
   afterImgBox&&afterImgBox.width>beforeImgBox.width*1.7,
   `Expected zoomed lightbox img width > ${(beforeImgBox.width*1.7).toFixed(1)}, got ${afterImgBox?.width}`
  )

  // Keyboard ArrowRight switches to frame 2 / 3
  await ownerPage.keyboard.press('ArrowRight')
  await lightbox.getByText('2 / 3').waitFor()

  // Jump to video playback closes lightbox and mounts video.videoPlayer
  await lightbox.getByRole('button',{name:'跳到此帧播放'}).click()
  assert.equal(await ownerPage.locator('dialog.videoLightbox[open]').count(),0)
  const jumpedSrc=await card.locator('video.videoPlayer').getAttribute('src')
  assert(jumpedSrc&&jumpedSrc.startsWith('/api/video/file?id='),'Unexpected jumped player src: '+jumpedSrc)

  // Reopen lightbox and dismiss via native Escape handling
  await card.locator('.videoDenseThumb button.videoThumbTrigger').first().click()
  await lightbox.waitFor({state:'visible'})
  await ownerPage.keyboard.press('Escape')
  await lightbox.waitFor({state:'detached'})
  assert.equal(await ownerPage.locator('dialog.videoLightbox').evaluate(el=>el.open),false)

  await card.locator('.videoWithdraw').click()
  await ownerPage.locator('.videoArchiveOnly').getByText('录像已撤回').waitFor()
  await ownerPage.close()
  console.log('PASS Playwright UI owner 375x812: moderate (pin/approve), dense gallery, lightbox zoom/nav/jump/Esc, zero overflow')
 }

 assert.deepEqual(uiErrors,[],'Unexpected browser errors: '+JSON.stringify(uiErrors))
 await guestCtx.close()
 await otherCtx.close()
 await ownerCtx.close()
 console.log('ALL VIDEO UPLOAD CHECKS PASSED')
}finally{
 trialProc.kill()
 localServer.closeAllConnections()
 localServer.close()
 await browser.close()
}
