import {nickname} from './validateNickname.mjs'
import {
 chmodSync,
 createReadStream,
 existsSync,
 mkdirSync,
 readdirSync,
 readFileSync,
 renameSync,
 rmSync,
 statSync,
 truncateSync,
 writeFileSync
} from 'node:fs'
import {open} from 'node:fs/promises'
import {resolve} from 'node:path'
import {createHash,randomBytes} from 'node:crypto'

export const DEFAULT_CHUNK_BYTES=2*1024*1024
export const MAX_CHUNK_BYTES=8*1024*1024
export const MAX_VIDEO_BYTES=1_610_612_736
const MAX_FRAMES=6
const MAX_FRAME_BYTES=300*1024
const PART_TTL_MS=24*3600*1000
const RETENTION_MS=14*24*3600*1000
const RATE_WINDOW_MS=24*3600*1000
const MAX_VIDEOS_GUEST=2
const MAX_VIDEOS_MEMBER=6
const SITES=new Set(['xuedao','sjtu'])
const MIME_BY_EXT={'.mp4':'video/mp4','.m4v':'video/mp4','.mov':'video/quicktime','.webm':'video/webm'}
const ALLOWED_MIME=new Set(['video/mp4','video/quicktime','video/webm'])
const ID_RE=/^[a-f0-9]{32}$/
const SHA_RE=/^[a-f0-9]{64}$/i

function cleanText(value,max,allowNewline=false){
 if(value===undefined||value===null)return ''
 if(typeof value!=='string')return null
 const normalized=allowNewline?value.replace(/\r\n?/g,'\n'):value
 const stripped=allowNewline
  ?normalized.replace(/(?!\n)[\p{Cc}\p{Bidi_Control}\p{Cs}\p{Zl}\p{Zp}]/gu,'')
  :normalized.replace(/[\p{Cc}\p{Bidi_Control}\p{Cs}\p{Zl}\p{Zp}]/gu,'')
 return stripped.trim().slice(0,max)
}

function cleanFileName(value){
 if(typeof value!=='string')return ''
 const base=value.replace(/\\/g,'/').split('/').pop()||''
 const cleaned=base.replace(/[\p{Cc}\p{Bidi_Control}\p{Cs}\p{Zl}\p{Zp}/\\:*?"<>|]/gu,'').trim()
 return cleaned.slice(0,120)
}

function resolveMimeType(mimeType,fileName){
 const raw=typeof mimeType==='string'?mimeType.trim().toLowerCase().split(';')[0]:''
 if(ALLOWED_MIME.has(raw))return raw
 if(!raw||raw==='application/octet-stream'){
  const lower=fileName.toLowerCase()
  for(const [ext,type] of Object.entries(MIME_BY_EXT)){
   if(lower.endsWith(ext))return type
  }
 }
 return ''
}

const ISO_BOXES=new Set(['ftyp','moov','mdat','wide','free','skip','pnot'])

function detectMagic(buf){
 if(buf.length<8)return ''
 if(buf[0]===0x1a&&buf[1]===0x45&&buf[2]===0xdf&&buf[3]===0xa3)return 'webm'
 const size=buf.readUInt32BE(0)
 const box=buf.toString('ascii',4,8)
 if(ISO_BOXES.has(box)&&(size===0||size===1||size>=8))return 'mp4'
 return ''
}

function hashFileStream(filePath){
 return new Promise((resolveHash,rejectHash)=>{
  const hash=createHash('sha256')
  const stream=createReadStream(filePath)
  stream.on('data',chunk=>hash.update(chunk))
  stream.on('error',rejectHash)
  stream.on('end',()=>resolveHash(hash.digest('hex')))
 })
}

export function videoStore(dir,check,options={}){
 const videosDir=resolve(dir,'videos')
 const indexFile=resolve(videosDir,'index.json')
 const activeChunks=new Set()

 function capBytes(){
  if(Number.isFinite(options.maxTotalBytes)&&options.maxTotalBytes>0)return options.maxTotalBytes
  const gib=Number(process.env.REWORLD_VIDEO_MAX_GIB||20)
  return (Number.isFinite(gib)&&gib>0?gib:20)*1024**3
 }

 function ensureDir(){
  if(!existsSync(videosDir))mkdirSync(videosDir,{recursive:true,mode:0o700})
  try{chmodSync(videosDir,0o700)}catch{}
 }

 const partPath=id=>resolve(videosDir,id+'.part')
 const binPath=id=>resolve(videosDir,id+'.bin')
 const framePath=(id,index)=>resolve(videosDir,id+'-frame-'+index+'.jpg')

 function readIndex(){
  if(!existsSync(indexFile))return {items:[]}
  try{
   const parsed=JSON.parse(readFileSync(indexFile,'utf8'))
   return Array.isArray(parsed?.items)?parsed:{items:[]}
  }catch{
   return {items:[]}
  }
 }

 function saveIndex(db){
  ensureDir()
  const tmp=indexFile+'.tmp'
  writeFileSync(tmp,JSON.stringify(db),{mode:0o600})
  try{chmodSync(tmp,0o600)}catch{}
  renameSync(tmp,indexFile)
 }

 function removeMediaFiles(id){
  rmSync(partPath(id),{force:true})
  rmSync(binPath(id),{force:true})
  for(let i=0;i<MAX_FRAMES;i++)rmSync(framePath(id,i),{force:true})
 }

 function clean(now=Date.now()){
  if(!existsSync(videosDir))return {purgedParts:0,purgedExpired:0}
  const db=readIndex()
  let changed=false,purgedParts=0,purgedExpired=0
  const kept=[]
  const knownIds=new Set()
  for(const item of db.items){
   knownIds.add(item.id)
   if(item.state==='uploading'){
    const age=now-(item.updated||item.created||0)
    if(age>PART_TTL_MS&&!activeChunks.has(item.id)){
     removeMediaFiles(item.id)
     changed=true;purgedParts++
     continue
    }
   }else if(item.state==='open'&&now-(item.time||item.created||0)>=RETENTION_MS){
    if(existsSync(binPath(item.id))||item.frames?.length){
     removeMediaFiles(item.id)
     item.frames=[]
     item.frameBytes=0
     item.expired=true
     changed=true;purgedExpired++
    }
   }
   kept.push(item)
  }
  if(changed){
   db.items=kept
   saveIndex(db)
  }
  try{
   for(const name of readdirSync(videosDir)){
    const m=/^([a-f0-9]{32})\.part$/.exec(name)
    if(!m)continue
    if(!knownIds.has(m[1])&&!activeChunks.has(m[1])){
     const full=resolve(videosDir,name)
     const st=statSync(full)
     if(now-st.mtimeMs>PART_TTL_MS){
      rmSync(full,{force:true})
      purgedParts++
     }
    }
   }
  }catch{}
  return {purgedParts,purgedExpired}
 }

 function activeStorageBytes(db,now,excludeId,mode='reserved'){
  let total=0
  for(const item of db.items){
   if(item.id===excludeId||item.state==='withdrawn')continue
   if(item.state==='open'){
    if(now-(item.time||item.created||0)<RETENTION_MS){
     total+=(item.totalBytes||0)+(item.frameBytes||0)
    }
   }else if(item.state==='uploading'){
    if(now-(item.updated||item.created||0)<=PART_TTL_MS){
     total+=mode==='reserved'?Math.max(item.totalBytes||0,item.uploadedBytes||0):(item.uploadedBytes||0)
    }
   }
  }
  return total
 }

 function init(ctx,data){
  check(data&&typeof data==='object','invalid')
  const now=Date.now()
  clean(now)
  const site=data.site
  check(SITES.has(site),'invalid')
  check(data.rights===true,'invalid')
  const totalBytes=data.totalBytes
  check(Number.isSafeInteger(totalBytes)&&totalBytes>=1&&totalBytes<=MAX_VIDEO_BYTES,'invalid')
  const fileName=cleanFileName(data.fileName)
  check(fileName.length>=1,'invalid')
  const mimeType=resolveMimeType(data.mimeType,fileName)
  check(mimeType.length>0,'invalid')
  const lastModified=data.lastModified===undefined?0:Number(data.lastModified)
  check(Number.isFinite(lastModified)&&lastModified>=0,'invalid')
  let durationSec=0
  if(data.durationSec!==undefined&&data.durationSec!==null&&data.durationSec!==''){
   durationSec=Number(data.durationSec)
   check(Number.isFinite(durationSec)&&durationSec>=0&&durationSec<=86400,'invalid')
   durationSec=Math.round(durationSec*10)/10
  }
  const target=cleanText(data.target,80)
  check(target!==null,'invalid')
  const device=cleanText(data.device,40)
  check(device!==null,'invalid')
  const note=cleanText(data.note,300,true)
  check(note!==null,'invalid')
  const cleanNick=nickname(data.nickname,check)
  let year=0
  if(data.year!==undefined&&data.year!==null&&data.year!==''){
   year=Number(data.year)
   check(Number.isInteger(year)&&(year===0||year>=1800&&year<=2026),'invalid')
  }
  let view=0
  if(data.view!==undefined&&data.view!==null&&data.view!==''){
   view=Number(data.view)
   check(Number.isInteger(view)&&[0,1,2,3,4].includes(view),'invalid')
  }

  const db=readIndex()
  const existing=db.items.find(i=>
   i.author===ctx.me&&
   i.state==='uploading'&&
   now-(i.updated||i.created||0)<PART_TTL_MS&&
   i.site===site&&
   i.fileName===fileName&&
   i.totalBytes===totalBytes&&
   i.lastModified===lastModified
  )
  if(existing){
   let syncedBytes=existing.uploadedBytes||0
   const p=partPath(existing.id)
   if(existsSync(p)){
    const diskSize=statSync(p).size
    if(diskSize<syncedBytes)syncedBytes=diskSize
    else if(diskSize>syncedBytes)truncateSync(p,syncedBytes)
   }else{
    syncedBytes=0
   }
   existing.uploadedBytes=syncedBytes
   if(target)existing.target=target
   if(device)existing.device=device
   if(note)existing.note=note
   if(cleanNick!==undefined)existing.nickname=cleanNick
   if(durationSec>0)existing.durationSec=durationSec
   if(year)existing.year=year
   if(view)existing.view=view
   existing.updated=now
   saveIndex(db)
   return {uploadId:existing.id,uploadedBytes:existing.uploadedBytes,chunkBytes:DEFAULT_CHUNK_BYTES,resumed:true}
  }

  const recentByAuthor=db.items.filter(i=>i.author===ctx.me&&now-(i.created||0)<RATE_WINDOW_MS&&i.state!=='withdrawn').length
  const maxPerAuthor=(ctx.authenticated||ctx.owner)?MAX_VIDEOS_MEMBER:MAX_VIDEOS_GUEST
  check(recentByAuthor<maxPerAuthor,'limit',429)

  const usedReserved=activeStorageBytes(db,now,null,'reserved')
  check(usedReserved+totalBytes<=capBytes(),'storage',507)

  const uploadId=randomBytes(16).toString('hex')
  db.items.push({
   id:uploadId,
   site,
   target,
   fileName,
   mimeType,
   totalBytes,
   uploadedBytes:0,
   lastModified,
   durationSec,
   device,
   note,
   nickname:cleanNick,
   year,
   view,
   author:ctx.me,
   state:'uploading',
   created:now,
   updated:now,
   time:now,
   frames:[],
   frameBytes:0
  })
  saveIndex(db)
  return {uploadId,uploadedBytes:0,chunkBytes:DEFAULT_CHUNK_BYTES,resumed:false}
 }

 async function chunk(ctx,query,headers,reqStream){
  const uploadId=query.get('id')||''
  check(ID_RE.test(uploadId),'invalid',400)
  const offsetRaw=query.get('offset')
  check(offsetRaw!==null&&/^\d+$/.test(offsetRaw),'invalid',400)
  const offset=Number(offsetRaw)
  check(Number.isSafeInteger(offset)&&offset>=0,'invalid',400)
  const expectedSha=(headers['x-chunk-sha256']||'').toString().trim().toLowerCase()
  check(SHA_RE.test(expectedSha),'invalid',400)

  const db=readIndex()
  const session=db.items.find(i=>i.id===uploadId)
  check(session,'missing',404)
  check(session.author===ctx.me,'denied',403)
  check(session.state==='uploading','invalid',409)

  if(activeChunks.has(uploadId)||offset!==session.uploadedBytes){
   return {conflict:true,uploadedBytes:session.uploadedBytes}
  }
  const p=partPath(uploadId)
  if(offset>0){
   if(!existsSync(p)){
    session.uploadedBytes=0
    saveIndex(db)
    return {conflict:true,uploadedBytes:0}
   }
   const diskSize=statSync(p).size
   if(diskSize<offset){
    session.uploadedBytes=diskSize
    saveIndex(db)
    return {conflict:true,uploadedBytes:diskSize}
   }
  }

  const now=Date.now()
  const otherUploaded=activeStorageBytes(db,now,uploadId,'uploaded')
  const limitBytes=capBytes()
  const totalBytes=session.totalBytes
  ensureDir()
  activeChunks.add(uploadId)
  let fh=null
  let written=0
  let magicChecked=offset>0
  let detectedKind=''
  const headBuf=Buffer.alloc(8)
  let headLen=0
  const hash=createHash('sha256')
  try{
   if(offset>0&&statSync(p).size>offset)truncateSync(p,offset)
   fh=await open(p,offset===0?'w':'a',0o600)
   try{chmodSync(p,0o600)}catch{}
   for await(const block of reqStream){
    const buf=Buffer.isBuffer(block)?block:Buffer.from(block)
    if(!buf.length)continue
    written+=buf.length
    check(written<=MAX_CHUNK_BYTES&&offset+written<=totalBytes,'too_large',413)
    check(otherUploaded+offset+written<=limitBytes,'storage',507)
    if(!magicChecked){
     const need=Math.min(8-headLen,buf.length)
     buf.copy(headBuf,headLen,0,need)
     headLen+=need
     if(headLen>=8){
      detectedKind=detectMagic(headBuf)
      check(detectedKind.length>0,'invalid_video',400)
      magicChecked=true
     }
    }
    hash.update(buf)
    let off=0
    while(off<buf.length){
     const res=await fh.write(buf,off,buf.length-off,null)
     off+=res.bytesWritten
    }
   }
   check(written>0,'invalid',400)
   if(!magicChecked){
    detectedKind=detectMagic(headBuf.subarray(0,headLen))
    check(detectedKind.length>0,'invalid_video',400)
   }
   const actualSha=hash.digest('hex')
   check(actualSha===expectedSha,'checksum',400)
   await fh.close()
   fh=null

   const freshDb=readIndex()
   const fresh=freshDb.items.find(i=>i.id===uploadId)
   check(fresh&&fresh.state==='uploading'&&fresh.uploadedBytes===offset,'invalid',409)
   fresh.uploadedBytes=offset+written
   fresh.updated=Date.now()
   if(offset===0){
    if(detectedKind==='webm')fresh.mimeType='video/webm'
    else if(detectedKind==='mp4'&&fresh.mimeType!=='video/quicktime')fresh.mimeType='video/mp4'
   }
   saveIndex(freshDb)
   return {uploadedBytes:fresh.uploadedBytes}
  }catch(err){
   if(fh){
    try{await fh.close()}catch{}
    fh=null
   }
   if(offset===0)rmSync(p,{force:true})
   else if(existsSync(p)){
    try{truncateSync(p,offset)}catch{}
   }
   throw err
  }finally{
   activeChunks.delete(uploadId)
  }
 }

 async function complete(ctx,data){
  check(data&&typeof data==='object','invalid')
  const uploadId=typeof data.uploadId==='string'?data.uploadId:''
  check(ID_RE.test(uploadId),'invalid')
  const clientSha=data.sha256===undefined||data.sha256===null||data.sha256===''?'':String(data.sha256).trim().toLowerCase()
  if(clientSha)check(SHA_RE.test(clientSha),'invalid')

  const db=readIndex()
  const session=db.items.find(i=>i.id===uploadId)
  check(session,'missing',404)
  check(session.author===ctx.me,'denied',403)
  check(session.state==='uploading','invalid',409)
  check(!activeChunks.has(uploadId),'busy',409)
  check(session.uploadedBytes===session.totalBytes,'incomplete',409)

  const p=partPath(uploadId)
  check(existsSync(p)&&statSync(p).size===session.totalBytes,'incomplete',409)

  const parsedFrames=[]
  if(data.frames!==undefined){
   check(Array.isArray(data.frames)&&data.frames.length<=MAX_FRAMES,'invalid')
   for(const f of data.frames){
    check(f&&typeof f==='object','invalid')
    const timeSec=Number(f.timeSec)
    check(Number.isFinite(timeSec)&&timeSec>=0&&timeSec<=86400,'invalid')
    check(typeof f.dataUrl==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(f.dataUrl),'invalid')
    const buf=Buffer.from(f.dataUrl.slice('data:image/jpeg;base64,'.length),'base64')
    check(buf.length>=128&&buf.length<=MAX_FRAME_BYTES&&buf.readUInt16BE(0)===0xffd8&&buf.readUInt16BE(buf.length-2)===0xffd9,'invalid')
    parsedFrames.push({timeSec:Math.round(timeSec*10)/10,buf})
   }
  }

  const computedSha=await (async()=>{
   activeChunks.add(uploadId)
   try{return await hashFileStream(p)}
   finally{activeChunks.delete(uploadId)}
  })()
  if(clientSha)check(computedSha===clientSha,'checksum',400)

  let frameBytes=0
  try{
   for(let i=0;i<parsedFrames.length;i++){
    const fp=framePath(uploadId,i)
    writeFileSync(fp,parsedFrames[i].buf,{mode:0o600})
    try{chmodSync(fp,0o600)}catch{}
    frameBytes+=parsedFrames[i].buf.length
   }
   const dest=binPath(uploadId)
   renameSync(p,dest)
   try{chmodSync(dest,0o600)}catch{}
  }catch(err){
   for(let i=0;i<parsedFrames.length;i++)rmSync(framePath(uploadId,i),{force:true})
   throw err
  }

  const freshDb=readIndex()
  const fresh=freshDb.items.find(i=>i.id===uploadId)
  check(fresh&&fresh.state==='uploading','invalid',409)
  const now=Date.now()
  fresh.state='open'
  fresh.sha256=computedSha
  fresh.frames=parsedFrames.map((f,index)=>({index,timeSec:f.timeSec}))
  fresh.frameBytes=frameBytes
  fresh.time=now
  fresh.updated=now
  saveIndex(freshDb)
  return {id:uploadId,sha256:computedSha,totalBytes:fresh.totalBytes,frameCount:fresh.frames.length}
 }

 function withdraw(ctx,data){
  check(data&&typeof data==='object','invalid')
  const uploadId=typeof data.uploadId==='string'?data.uploadId:''
  check(ID_RE.test(uploadId),'invalid')
  const db=readIndex()
  const item=db.items.find(i=>i.id===uploadId)
  check(item,'missing',404)
  check(item.author===ctx.me||ctx.owner,'denied',403)
  removeMediaFiles(uploadId)
  item.note=''
  delete item.nickname
  item.frames=[]
  item.frameBytes=0
  item.state='withdrawn'
  item.updated=Date.now()
  saveIndex(db)
  return {ok:true,id:uploadId}
 }

 function list(ctx,site){
  check(SITES.has(site),'invalid')
  const now=Date.now()
  clean(now)
  const db=readIndex()
  return db.items
   .filter(i=>i.site===site&&i.state!=='withdrawn'&&(ctx.owner||i.author===ctx.me))
   .sort((a,b)=>(b.time||b.created||0)-(a.time||a.created||0))
   .map(i=>({
    id:i.id,
    site:i.site,
    target:i.target||'',
    fileName:i.fileName,
    totalBytes:i.totalBytes,
    uploadedBytes:i.uploadedBytes||0,
    durationSec:i.durationSec||0,
    device:i.device||'',
    note:i.note||'',
    nickname:i.nickname,
    year:i.year||0,
    view:i.view||0,
    sha256:i.sha256||'',
    state:i.state,
    time:i.time||i.created||0,
    expired:i.state==='open'&&(!!i.expired||now-(i.time||i.created||0)>=RETENTION_MS),
    frames:Array.isArray(i.frames)?i.frames.map(({index,timeSec})=>({index,timeSec})):[],
    own:i.author===ctx.me
   }))
 }

 function frame(ctx,query){
  const uploadId=query.get('id')||''
  const indexRaw=query.get('index')
  check(ID_RE.test(uploadId)&&indexRaw!==null&&/^[0-5]$/.test(indexRaw),'invalid')
  const index=Number(indexRaw)
  const db=readIndex()
  const item=db.items.find(i=>i.id===uploadId)
  check(item,'missing',404)
  check(ctx.owner||item.author===ctx.me,'denied',403)
  const now=Date.now()
  check(item.state==='open'&&now-(item.time||item.created||0)<RETENTION_MS,'missing',404)
  const fp=framePath(uploadId,index)
  check(existsSync(fp),'missing',404)
  return readFileSync(fp)
 }

 function serveFile(ctx,query,req,res){
  const uploadId=query.get('id')||''
  check(ID_RE.test(uploadId),'invalid')
  const db=readIndex()
  const item=db.items.find(i=>i.id===uploadId)
  check(item,'missing',404)
  check(ctx.owner||item.author===ctx.me,'denied',403)
  const now=Date.now()
  check(item.state==='open'&&now-(item.time||item.created||0)<RETENTION_MS,'missing',404)
  const file=binPath(uploadId)
  check(existsSync(file),'missing',404)
  const size=statSync(file).size
  const contentType=ALLOWED_MIME.has(item.mimeType)?item.mimeType:'video/mp4'
  const baseHeaders={
   'Content-Type':contentType,
   'Accept-Ranges':'bytes',
   'Cache-Control':'private, no-store',
   'X-Content-Type-Options':'nosniff'
  }
  const range=req.headers.range
  if(range){
   const m=/^bytes=(\d*)-(\d*)$/.exec(String(range).trim())
   if(!m||(!m[1]&&!m[2])){
    res.writeHead(416,{...baseHeaders,'Content-Range':'bytes */'+size})
    return res.end()
   }
   let start,end
   if(!m[1]){
    const suffix=Number(m[2])
    if(!Number.isSafeInteger(suffix)||suffix<=0){
     res.writeHead(416,{...baseHeaders,'Content-Range':'bytes */'+size})
     return res.end()
    }
    start=Math.max(0,size-suffix)
    end=size-1
   }else{
    start=Number(m[1])
    end=m[2]?Math.min(Number(m[2]),size-1):size-1
   }
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){
    res.writeHead(416,{...baseHeaders,'Content-Range':'bytes */'+size})
    return res.end()
   }
   res.writeHead(206,{
    ...baseHeaders,
    'Content-Range':'bytes '+start+'-'+end+'/'+size,
    'Content-Length':String(end-start+1)
   })
   const stream=createReadStream(file,{start,end})
   res.on('close',()=>stream.destroy())
   stream.on('error',()=>res.destroy())
   stream.pipe(res)
   return
  }
  res.writeHead(200,{...baseHeaders,'Content-Length':String(size)})
  const stream=createReadStream(file)
  res.on('close',()=>stream.destroy())
  stream.on('error',()=>res.destroy())
  stream.pipe(res)
 }

 return {init,chunk,complete,withdraw,list,frame,serveFile,clean}
}
