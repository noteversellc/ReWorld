import {type KeyboardEvent as ReactKeyboardEvent,type PointerEvent as ReactPointerEvent,useCallback,useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Download,ExternalLink,Layers,Maximize2,Pause,Pin,Play,RefreshCw,Sparkles,Trash2,Video,X,ZoomIn,ZoomOut} from 'lucide-react'
import {Nickname} from './Nickname'
import {locale,tr} from './locale'
import {type XuedaoFootprint,locateWalkFrame} from './xuedaoFootprints'

export type VideoSite='xuedao'|'sjtu'
type ProcessingState='ready'|'processing'|'queued'|'failed'|'none'

interface ExtractedFrame{
 timeSec:number
 dataUrl:string
}

interface VideoFrameMeta{
 index:number
 timeSec:number
}

interface DenseFrameMeta{
 index:number
 timeSec:number
 sharpness:number
 segment:string
 facing:string
 eastToWest:number
 approxX:number
}

interface DenseSummary{
 routeMode:string
 width:number
 height:number
 durationSec:number
 totalSampled:number
 segments:Record<string,number>
 frameCount:number
}

interface VideoRecord{
 id:string
 site:VideoSite
 target:string
 fileName:string
 totalBytes:number
 uploadedBytes:number
 durationSec:number
 device:string
 note:string
 nickname?:string
 year:number
 view:number
 sha256:string
 state:'uploading'|'open'|'withdrawn'
 time:number
 pinned:boolean
 approvedForRestore:boolean
 expired:boolean
 frames:VideoFrameMeta[]
 processingState:ProcessingState
 denseSummary:DenseSummary|null
 denseFrames:DenseFrameMeta[]
 own:boolean
}

type UploadPhase=
 |{kind:'idle'}
 |{kind:'preparing'}
 |{kind:'uploading',uploadId:string,uploadedBytes:number,totalBytes:number,chunkBytes:number,resumed:boolean}
 |{kind:'paused',uploadId:string,uploadedBytes:number,totalBytes:number,chunkBytes:number,resumed:boolean}
 |{kind:'completing',uploadId:string,totalBytes:number}

type WalkRouteMode='east_west_roundtrip'|'west_east_roundtrip'|'east_to_west'|'west_to_east'
type LightboxZoom=1|2|3

interface LightboxDenseItem{
 kind:'dense'
 src:string
 downloadName:string
 timeSec:number
 segment:string
 facing:string
 approxX:number
 index:number
}

interface LightboxPreviewItem{
 kind:'preview'
 src:string
 downloadName:string
 timeSec:number
 index:number
 isDataUrl:boolean
}

type LightboxState=
 |{
  kind:'dense'
  videoId:string
  fileName:string
  site:VideoSite
  durationSec:number
  routeMode:string|undefined
  playable:boolean
  items:LightboxDenseItem[]
  pos:number
 }
 |{
  kind:'preview'
  videoId:string|null
  fileName:string
  playable:boolean
  items:LightboxPreviewItem[]
  pos:number
 }

interface VideoUploadProps{
 site:VideoSite
 target?:string
 guest?:boolean
 owner?:boolean
 disabled?:boolean
 year?:number
 view?:number
 archiveOnly?:boolean
}

const MAX_VIDEO_BYTES=1_610_612_736
const DEFAULT_CHUNK_BYTES=2*1024*1024
const MAX_FRAME_BYTES=295*1024
const MAX_TOTAL_FRAMES_CHARS=1_600_000
const ALLOWED_EXT=/\.(mp4|m4v|mov|webm)$/i
const ALLOWED_MIME=new Set(['video/mp4','video/quicktime','video/webm'])

function formatBytes(bytes:number):string{
 if(bytes>=1024**3)return (bytes/1024**3).toFixed(2)+' GB'
 if(bytes>=1024**2)return (bytes/1024**2).toFixed(1)+' MB'
 if(bytes>=1024)return (bytes/1024).toFixed(0)+' KB'
 return bytes+' B'
}

function formatDuration(sec:number):string{
 const s=Math.max(0,Math.round(sec))
 const m=Math.floor(s/60)
 const r=s%60
 return String(m).padStart(2,'0')+':'+String(r).padStart(2,'0')
}

function guessDevice(fileName?:string):'iPhone'|'Pixel'|'other'{
 if(fileName){
  if(/^IMG_\d+\.(mov|mp4)$/i.test(fileName)||/\.mov$/i.test(fileName))return 'iPhone'
  if(/^PXL_\d+/i.test(fileName))return 'Pixel'
 }
 const ua=typeof navigator!=='undefined'?navigator.userAgent:''
 if(/iPhone|iPad/i.test(ua))return 'iPhone'
 if(/Pixel/i.test(ua))return 'Pixel'
 return 'other'
}

const SHA256_K=new Uint32Array([
 0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
 0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
 0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
 0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
 0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
])

function sha256Fallback(bytes:Uint8Array):string{
 const bitLen=bytes.length*8
 const padLen=((bytes.length+9+63)&~63)
 const buf=new Uint8Array(padLen)
 buf.set(bytes)
 buf[bytes.length]=0x80
 const dv=new DataView(buf.buffer)
 dv.setUint32(padLen-8,Math.floor(bitLen/0x100000000),false)
 dv.setUint32(padLen-4,bitLen>>>0,false)
 let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a
 let h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19
 const w=new Uint32Array(64)
 for(let i=0;i<padLen;i+=64){
  for(let j=0;j<16;j++)w[j]=dv.getUint32(i+j*4,false)
  for(let j=16;j<64;j++){
   const s0=((w[j-15]>>>7)|(w[j-15]<<25))^((w[j-15]>>>18)|(w[j-15]<<14))^(w[j-15]>>>3)
   const s1=((w[j-2]>>>17)|(w[j-2]<<15))^((w[j-2]>>>19)|(w[j-2]<<13))^(w[j-2]>>>10)
   w[j]=(w[j-16]+s0+w[j-7]+s1)>>>0
  }
  let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7
  for(let j=0;j<64;j++){
   const S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7))
   const ch=(e&f)^(~e&g)
   const temp1=(h+S1+ch+SHA256_K[j]+w[j])>>>0
   const S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10))
   const maj=(a&b)^(a&c)^(b&c)
   const temp2=(S0+maj)>>>0
   h=g;g=f;f=e;e=(d+temp1)>>>0;d=c;c=b;b=a;a=(temp1+temp2)>>>0
  }
  h0=(h0+a)>>>0;h1=(h1+b)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0
  h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0
 }
 return [h0,h1,h2,h3,h4,h5,h6,h7].map(n=>n.toString(16).padStart(8,'0')).join('')
}

async function sha256Hex(buffer:ArrayBuffer):Promise<string>{
 if(globalThis.crypto?.subtle){
  const digest=await globalThis.crypto.subtle.digest('SHA-256',buffer)
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
 }
 return sha256Fallback(new Uint8Array(buffer))
}

function estimatedDecodedSize(dataUrl:string):number{
 const idx=dataUrl.indexOf(',')
 return idx<0?0:Math.floor((dataUrl.length-idx-1)*0.75)
}

async function extractVideoInfo(file:File):Promise<{durationSec:number,frames:ExtractedFrame[],previewUnsupported:boolean}>{
 const objectUrl=URL.createObjectURL(file)
 const video=document.createElement('video')
 video.muted=true
 video.playsInline=true
 video.preload='metadata'
 video.src=objectUrl
 try{
  await new Promise<void>((resolveLoad,rejectLoad)=>{
   const timer=window.setTimeout(()=>rejectLoad(new Error('timeout')),4500)
   const done=()=>{window.clearTimeout(timer);resolveLoad()}
   const fail=()=>{window.clearTimeout(timer);rejectLoad(new Error('decode'))}
   video.addEventListener('loadedmetadata',done,{once:true})
   video.addEventListener('error',fail,{once:true})
  })
  const durationSec=Number.isFinite(video.duration)&&video.duration>0?Math.round(video.duration*10)/10:0
  if(!durationSec||video.videoWidth<=0||video.videoHeight<=0){
   return {durationSec,frames:[],previewUnsupported:true}
  }
  const count=durationSec>=20?6:durationSec>=8?4:Math.max(1,Math.min(4,Math.ceil(durationSec)))
  const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(video.videoWidth*scale))
  canvas.height=Math.max(1,Math.round(video.videoHeight*scale))
  const ctx=canvas.getContext('2d')
  if(!ctx)return {durationSec,frames:[],previewUnsupported:true}

  const frames:ExtractedFrame[]=[]
  let totalChars=0
  for(let i=0;i<count;i++){
   const timeSec=Math.min(Math.max(0.05,durationSec*(i+0.5)/count),Math.max(0.05,durationSec-0.05))
   try{
    await new Promise<void>((resolveSeek,rejectSeek)=>{
     const timer=window.setTimeout(()=>rejectSeek(new Error('seek-timeout')),2500)
     const onSeeked=()=>{window.clearTimeout(timer);resolveSeek()}
     const onError=()=>{window.clearTimeout(timer);rejectSeek(new Error('seek-error'))}
     video.addEventListener('seeked',onSeeked,{once:true})
     video.addEventListener('error',onError,{once:true})
     video.currentTime=timeSec
    })
    ctx.drawImage(video,0,0,canvas.width,canvas.height)
    let dataUrl=canvas.toDataURL('image/jpeg',0.8)
    if(estimatedDecodedSize(dataUrl)>MAX_FRAME_BYTES){
     dataUrl=canvas.toDataURL('image/jpeg',0.62)
    }
    if(estimatedDecodedSize(dataUrl)<=MAX_FRAME_BYTES&&totalChars+dataUrl.length<=MAX_TOTAL_FRAMES_CHARS){
     frames.push({timeSec:Math.round(timeSec*10)/10,dataUrl})
     totalChars+=dataUrl.length
    }
   }catch{
    break
   }
  }
  return {durationSec,frames,previewUnsupported:frames.length===0}
 }catch{
  return {durationSec:0,frames:[],previewUnsupported:true}
 }finally{
  video.removeAttribute('src')
  video.load()
  URL.revokeObjectURL(objectUrl)
 }
}

function mapError(code:string,status?:number):string{
 if(code==='invalid_video')return tr('录像格式校验未通过，请确认文件为有效 MP4、MOV 或 WebM')
 if(code==='storage'||status===507)return tr('录像存储空间已满，请稍后再试')
 if(code==='limit'||status===429)return tr('上传次数已达今日上限，请稍后再试')
 if(code==='denied'||status===403)return tr('请检查邀请码或权限')
 if(code==='too_large'||status===413)return tr('文件超过 1.5 GB 上限')
 return tr('操作未完成')
}

function isProcessingState(value:unknown):value is ProcessingState{
 return value==='ready'||value==='processing'||value==='queued'||value==='failed'||value==='none'
}

function parseDenseFrame(value:unknown):DenseFrameMeta|null{
 if(!value||typeof value!=='object')return null
 const f=value as Record<string,unknown>
 if(typeof f.index!=='number'||!Number.isSafeInteger(f.index)||f.index<0)return null
 return {
  index:f.index,
  timeSec:typeof f.timeSec==='number'&&Number.isFinite(f.timeSec)?f.timeSec:0,
  sharpness:typeof f.sharpness==='number'&&Number.isFinite(f.sharpness)?f.sharpness:0,
  segment:typeof f.segment==='string'?f.segment:'',
  facing:typeof f.facing==='string'?f.facing:'',
  eastToWest:typeof f.eastToWest==='number'&&Number.isFinite(f.eastToWest)?f.eastToWest:0,
  approxX:typeof f.approxX==='number'&&Number.isFinite(f.approxX)?f.approxX:0
 }
}

function parseDenseSummary(value:unknown):DenseSummary|null{
 if(!value||typeof value!=='object')return null
 const s=value as Record<string,unknown>
 const segs:Record<string,number>={}
 if(s.segments&&typeof s.segments==='object'&&!Array.isArray(s.segments)){
  for(const [k,v] of Object.entries(s.segments as Record<string,unknown>)){
   if(typeof v==='number'&&Number.isFinite(v))segs[k]=v
  }
 }
 return {
  routeMode:typeof s.routeMode==='string'?s.routeMode:'chronological',
  width:typeof s.width==='number'?s.width:0,
  height:typeof s.height==='number'?s.height:0,
  durationSec:typeof s.durationSec==='number'?s.durationSec:0,
  totalSampled:typeof s.totalSampled==='number'?s.totalSampled:0,
  segments:segs,
  frameCount:typeof s.frameCount==='number'?s.frameCount:0
 }
}

function parseVideoRecord(value:unknown):VideoRecord|null{
 if(!value||typeof value!=='object')return null
 const v=value as Record<string,unknown>
 if(typeof v.id!=='string'||typeof v.fileName!=='string'||typeof v.totalBytes!=='number')return null
 if(v.site!=='xuedao'&&v.site!=='sjtu')return null
 if(v.state!=='uploading'&&v.state!=='open'&&v.state!=='withdrawn')return null
 const frames:VideoFrameMeta[]=[]
 if(Array.isArray(v.frames)){
  for(const f of v.frames){
   if(f&&typeof f==='object'){
    const o=f as Record<string,unknown>
    if(typeof o.index==='number'&&typeof o.timeSec==='number')frames.push({index:o.index,timeSec:o.timeSec})
   }
  }
 }
 const denseFrames:DenseFrameMeta[]=[]
 if(Array.isArray(v.denseFrames)){
  for(const f of v.denseFrames){
   const parsed=parseDenseFrame(f)
   if(parsed)denseFrames.push(parsed)
  }
 }
 return {
  id:v.id,
  site:v.site,
  target:typeof v.target==='string'?v.target:'',
  fileName:v.fileName,
  totalBytes:v.totalBytes,
  uploadedBytes:typeof v.uploadedBytes==='number'?v.uploadedBytes:0,
  durationSec:typeof v.durationSec==='number'?v.durationSec:0,
  device:typeof v.device==='string'?v.device:'',
  note:typeof v.note==='string'?v.note:'',
  nickname:typeof v.nickname==='string'?v.nickname:undefined,
  year:typeof v.year==='number'?v.year:0,
  view:typeof v.view==='number'?v.view:0,
  sha256:typeof v.sha256==='string'?v.sha256:'',
  state:v.state,
  time:typeof v.time==='number'?v.time:0,
  pinned:v.pinned===true,
  approvedForRestore:v.approvedForRestore===true,
  expired:v.expired===true,
  frames,
  processingState:isProcessingState(v.processingState)?v.processingState:'none',
  denseSummary:parseDenseSummary(v.denseSummary),
  denseFrames,
  own:v.own===true
 }
}

function segmentLabel(segment:string):string{
 switch(segment){
  case 'east_to_west_south':return tr('东→西 · 南侧立面')
  case 'west_turnaround':return tr('西口调头区')
  case 'west_to_east_north':return tr('西→东 · 北侧立面')
  case 'east_turnaround':return tr('东口调头区')
  case 'front_segment':return tr('前段')
  case 'middle_segment':return tr('中段')
  case 'end_segment':return tr('后段')
  default:return segment
 }
}

function facingLabel(facing:string):string{
 switch(facing){
  case 'south':return tr('南')
  case 'north':return tr('北')
  case 'west_intersection':return tr('西口')
  case 'east_intersection':return tr('东口')
  default:return tr('沿街')
 }
}

function formatApproxX(x:number):string{
 const rounded=Math.round(x)
 return 'x '+(rounded>0?'+'+rounded:String(rounded))+'m'
}

function isWalkRouteMode(value:string|undefined):value is WalkRouteMode{
 return value==='east_west_roundtrip'||value==='west_east_roundtrip'||value==='east_to_west'||value==='west_to_east'
}

function formatFootprintBadge(fp:XuedaoFootprint):string{
 return fp.legacyAlias?fp.id+' ('+fp.legacyAlias+')':fp.id
}

function safeFrameDownloadName(fileName:string,prefix:string,index:number,timeSec:number):string{
 const stem=fileName.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^_+|_+$/g,'')||'frame'
 return `${stem}-${prefix}-${index}-${Math.max(0,Math.round(timeSec))}s.jpg`
}

function nextZoomLevel(z:LightboxZoom):LightboxZoom{
 return z===1?2:z===2?3:1
}

function stepZoomLevel(z:LightboxZoom,delta:-1|1):LightboxZoom{
 if(delta>0)return z===1?2:3
 return z===3?2:1
}

export function VideoUpload({site,target='',guest,owner,disabled,year,view,archiveOnly}:VideoUploadProps){
 const isOffline=typeof document!=='undefined'&&!!document.getElementById('revision')
 const [open,setOpen]=useState(!!archiveOnly)
 const [items,setItems]=useState<VideoRecord[]>([])
 const [loadingList,setLoadingList]=useState(false)
 const [file,setFile]=useState<File|null>(null)
 const [durationSec,setDurationSec]=useState(0)
 const [frames,setFrames]=useState<ExtractedFrame[]>([])
 const [previewUnsupported,setPreviewUnsupported]=useState(false)
 const [device,setDevice]=useState<'iPhone'|'Pixel'|'other'>(()=>guessDevice())
 const [note,setNote]=useState('')
 const [nickname,setNickname]=useState('')
 const [rights,setRights]=useState(false)
 const [phase,setPhase]=useState<UploadPhase>({kind:'idle'})
 const [status,setStatus]=useState('')
 const [error,setError]=useState('')
 const [playingId,setPlayingId]=useState<string|null>(null)
 const [denseOpenId,setDenseOpenId]=useState<string|null>(null)
 const [denseSegById,setDenseSegById]=useState<Record<string,string>>({})
 const [moderatingId,setModeratingId]=useState<string|null>(null)
 const [lightbox,setLightbox]=useState<LightboxState|null>(null)
 const [zoom,setZoom]=useState<LightboxZoom>(1)
 const [dragging,setDragging]=useState(false)
 const [seekNonce,setSeekNonce]=useState(0)

 const pauseRef=useRef(false)
 const abortRef=useRef<AbortController|null>(null)
 const lightboxRef=useRef<HTMLDialogElement|null>(null)
 const stageRef=useRef<HTMLDivElement|null>(null)
 const thumbStripRef=useRef<HTMLDivElement|null>(null)
 const playerRef=useRef<HTMLVideoElement|null>(null)
 const pendingSeekRef=useRef<{videoId:string,timeSec:number}|null>(null)
 const outsidePressedRef=useRef(false)
 const dragRef=useRef<{pointerId:number,startX:number,startY:number,scrollLeft:number,scrollTop:number,moved:boolean,onImg:boolean,panEnabled:boolean}|null>(null)
 const progressId=useId()
 const lightboxTitleId=useId()

 const refreshList=useCallback(async()=>{
  if(isOffline)return
  setLoadingList(true)
  try{
   const res=await fetch('/api/video/list?site='+encodeURIComponent(site))
   if(!res.ok)return
   const raw:unknown=await res.json()
   if(Array.isArray(raw)){
    const next:VideoRecord[]=[]
    for(const entry of raw){
     const parsed=parseVideoRecord(entry)
     if(parsed)next.push(parsed)
    }
    setItems(next)
   }
  }catch{
   // ignore transient list read errors
  }finally{
   setLoadingList(false)
  }
 },[site,isOffline])

 useEffect(()=>{refreshList()},[refreshList])

 const hasPendingProcessing=items.some(i=>i.processingState==='queued'||i.processingState==='processing')
 useEffect(()=>{
  if(isOffline||!(open||archiveOnly)||!hasPendingProcessing)return
  const id=window.setInterval(()=>{void refreshList()},4000)
  return ()=>window.clearInterval(id)
 },[isOffline,open,archiveOnly,hasPendingProcessing,refreshList])

 useEffect(()=>()=>{
  pauseRef.current=true
  abortRef.current?.abort()
 },[])

 useEffect(()=>{
  const dialog=lightboxRef.current
  if(!dialog)return
  if(lightbox){
   if(!dialog.open)dialog.showModal()
  }else if(dialog.open){
   dialog.close()
  }
 },[lightbox])

 useEffect(()=>{
  const stage=stageRef.current
  if(!stage||!lightbox)return
  if(zoom===1){
   stage.scrollLeft=0
   stage.scrollTop=0
   return
  }
  const raf=window.requestAnimationFrame(()=>{
   stage.scrollLeft=Math.max(0,(stage.scrollWidth-stage.clientWidth)/2)
   stage.scrollTop=Math.max(0,(stage.scrollHeight-stage.clientHeight)/2)
  })
  return ()=>window.cancelAnimationFrame(raf)
 },[zoom,lightbox?.pos,lightbox?.kind,lightbox?.videoId])

 useEffect(()=>{
  if(!lightbox||lightbox.items.length<=1)return
  const active=thumbStripRef.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')
  try{active?.scrollIntoView({block:'nearest',inline:'center'})}catch{}
 },[lightbox?.pos,lightbox?.kind,lightbox?.videoId])

 useEffect(()=>{
  const target=pendingSeekRef.current
  const video=playerRef.current
  if(!target||!video||playingId!==target.videoId)return
  try{video.scrollIntoView({behavior:'smooth',block:'nearest'})}catch{}
  const applySeek=()=>{
   const next=pendingSeekRef.current
   if(!next||next.videoId!==target.videoId)return
   pendingSeekRef.current=null
   const maxTime=Number.isFinite(video.duration)&&video.duration>0?Math.max(0,video.duration-0.1):next.timeSec
   try{video.currentTime=Math.min(Math.max(0,next.timeSec),maxTime)}catch{}
   void video.play().catch(()=>{})
  }
  if(video.readyState>=1){
   applySeek()
   return
  }
  const onError=()=>{
   if(pendingSeekRef.current?.videoId===target.videoId)pendingSeekRef.current=null
  }
  video.addEventListener('loadedmetadata',applySeek,{once:true})
  video.addEventListener('error',onError,{once:true})
  return ()=>{
   video.removeEventListener('loadedmetadata',applySeek)
   video.removeEventListener('error',onError)
  }
 },[playingId,seekNonce])

 if(isOffline)return null

 function openDenseLightbox(item:VideoRecord,list:DenseFrameMeta[],pos:number){
  if(!list.length)return
  const safePos=Math.max(0,Math.min(list.length-1,pos))
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  setLightbox({
   kind:'dense',
   videoId:item.id,
   fileName:item.fileName,
   site:item.site,
   durationSec:item.durationSec>0?item.durationSec:item.denseSummary?.durationSec||0,
   routeMode:item.denseSummary?.routeMode,
   playable:item.state==='open'&&!item.expired,
   items:list.map(f=>({
    kind:'dense',
    src:'/api/video/dense-frame?id='+encodeURIComponent(item.id)+'&index='+f.index,
    downloadName:safeFrameDownloadName(item.fileName,'dense',f.index,f.timeSec),
    timeSec:f.timeSec,
    segment:f.segment,
    facing:f.facing,
    approxX:f.approxX,
    index:f.index
   })),
   pos:safePos
  })
 }

 function openPreviewLightbox(item:VideoRecord,pos:number){
  if(!item.frames.length)return
  const safePos=Math.max(0,Math.min(item.frames.length-1,pos))
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  setLightbox({
   kind:'preview',
   videoId:item.id,
   fileName:item.fileName,
   playable:item.state==='open'&&!item.expired,
   items:item.frames.map(f=>({
    kind:'preview',
    src:'/api/video/frame?id='+encodeURIComponent(item.id)+'&index='+f.index,
    downloadName:safeFrameDownloadName(item.fileName,'frame',f.index,f.timeSec),
    timeSec:f.timeSec,
    index:f.index,
    isDataUrl:false
   })),
   pos:safePos
  })
 }

 function openLocalPreviewLightbox(fileName:string,list:ExtractedFrame[],pos:number){
  if(!list.length)return
  const safePos=Math.max(0,Math.min(list.length-1,pos))
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  setLightbox({
   kind:'preview',
   videoId:null,
   fileName,
   playable:false,
   items:list.map((f,idx)=>({
    kind:'preview',
    src:f.dataUrl,
    downloadName:safeFrameDownloadName(fileName,'preview',idx,f.timeSec),
    timeSec:f.timeSec,
    index:idx,
    isDataUrl:true
   })),
   pos:safePos
  })
 }

 function closeLightbox(){
  const dialog=lightboxRef.current
  if(dialog?.open){
   dialog.close()
  }else{
   dragRef.current=null
   setDragging(false)
   setZoom(1)
   setLightbox(null)
  }
 }

 function handleLightboxClose(){
  if(lightboxRef.current)lightboxRef.current.returnValue=''
  outsidePressedRef.current=false
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  setLightbox(null)
 }

 function goToLightboxFrame(nextPos:number){
  if(!lightbox)return
  if(nextPos<0||nextPos>=lightbox.items.length||nextPos===lightbox.pos)return
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  if(stageRef.current){
   stageRef.current.scrollLeft=0
   stageRef.current.scrollTop=0
  }
  setLightbox(prev=>prev?{...prev,pos:nextPos}:null)
 }

 function resetLightboxZoom(){
  dragRef.current=null
  setDragging(false)
  setZoom(1)
  if(stageRef.current){
   stageRef.current.scrollLeft=0
   stageRef.current.scrollTop=0
  }
 }

 function jumpToVideoFrame(videoId:string,timeSec:number){
  pendingSeekRef.current={videoId,timeSec}
  closeLightbox()
  setPlayingId(videoId)
  setSeekNonce(n=>n+1)
 }

 function isOutsideDialog(e:ReactPointerEvent<HTMLDialogElement>,dialog:HTMLDialogElement):boolean{
  const r=dialog.getBoundingClientRect()
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom
 }

 function handleLightboxDialogPointerDown(e:ReactPointerEvent<HTMLDialogElement>){
  if(typeof HTMLDialogElement==='undefined'||'closedBy' in HTMLDialogElement.prototype)return
  outsidePressedRef.current=isOutsideDialog(e,e.currentTarget)
 }

 function handleLightboxDialogPointerUp(e:ReactPointerEvent<HTMLDialogElement>){
  if(typeof HTMLDialogElement==='undefined'||'closedBy' in HTMLDialogElement.prototype)return
  const wasOutside=outsidePressedRef.current
  outsidePressedRef.current=false
  if(wasOutside&&isOutsideDialog(e,e.currentTarget)&&e.currentTarget.open){
   e.currentTarget.close()
  }
 }

 function handleLightboxKeyDown(e:ReactKeyboardEvent<HTMLDialogElement>){
  if(!lightbox||e.metaKey||e.ctrlKey||e.altKey)return
  if(e.key==='ArrowLeft'){
   e.preventDefault()
   goToLightboxFrame(lightbox.pos-1)
  }else if(e.key==='ArrowRight'){
   e.preventDefault()
   goToLightboxFrame(lightbox.pos+1)
  }else if(e.key==='+'||e.key==='='){
   e.preventDefault()
   setZoom(z=>stepZoomLevel(z,1))
  }else if(e.key==='-'||e.key==='_'){
   e.preventDefault()
   setZoom(z=>stepZoomLevel(z,-1))
  }else if(e.key==='0'){
   e.preventDefault()
   resetLightboxZoom()
  }
 }

 function handleStagePointerDown(e:ReactPointerEvent<HTMLDivElement>){
  if(e.button!==0)return
  const onImg=e.target instanceof HTMLImageElement
  const panEnabled=zoom>1&&e.pointerType!=='touch'
  if(!onImg&&!panEnabled)return
  const stage=e.currentTarget
  dragRef.current={
   pointerId:e.pointerId,
   startX:e.clientX,
   startY:e.clientY,
   scrollLeft:stage.scrollLeft,
   scrollTop:stage.scrollTop,
   moved:false,
   onImg,
   panEnabled
  }
  if(panEnabled){
   try{stage.setPointerCapture(e.pointerId)}catch{}
   e.preventDefault()
  }
 }

 function handleStagePointerMove(e:ReactPointerEvent<HTMLDivElement>){
  const drag=dragRef.current
  if(!drag||drag.pointerId!==e.pointerId)return
  const dx=e.clientX-drag.startX
  const dy=e.clientY-drag.startY
  if(!drag.moved&&Math.hypot(dx,dy)>=6){
   drag.moved=true
  }
  if(drag.panEnabled&&drag.moved){
   e.currentTarget.scrollLeft=drag.scrollLeft-dx
   e.currentTarget.scrollTop=drag.scrollTop-dy
   setDragging(true)
  }
 }

 function handleStagePointerUp(e:ReactPointerEvent<HTMLDivElement>){
  const drag=dragRef.current
  if(!drag||drag.pointerId!==e.pointerId)return
  dragRef.current=null
  setDragging(false)
  if(e.currentTarget.hasPointerCapture(e.pointerId)){
   e.currentTarget.releasePointerCapture(e.pointerId)
  }
  if(!drag.moved&&drag.onImg&&e.button===0){
   setZoom(z=>nextZoomLevel(z))
  }
 }

 function handleStagePointerCancel(e:ReactPointerEvent<HTMLDivElement>){
  if(dragRef.current?.pointerId!==e.pointerId)return
  dragRef.current=null
  setDragging(false)
 }

 async function handleSelect(selected:File){
  setError('');setStatus('')
  const mime=(selected.type||'').toLowerCase().split(';')[0]
  if(selected.size<=0||selected.size>MAX_VIDEO_BYTES){
   setError(tr('文件超过 1.5 GB 上限'))
   return
  }
  if(mime&&!ALLOWED_MIME.has(mime)&&mime!=='application/octet-stream'){
   setError(tr('仅支持 MP4、MOV 或 WebM 录像文件'))
   return
  }
  if(!mime&&!ALLOWED_EXT.test(selected.name)){
   setError(tr('仅支持 MP4、MOV 或 WebM 录像文件'))
   return
  }
  setFile(selected)
  setDevice(guessDevice(selected.name))
  setDurationSec(0)
  setFrames([])
  setPreviewUnsupported(false)
  setPhase({kind:'preparing'})
  const info=await extractVideoInfo(selected)
  setDurationSec(info.durationSec)
  setFrames(info.frames)
  setPreviewUnsupported(info.previewUnsupported)
  setPhase({kind:'idle'})
 }

 function resetSelection(){
  pauseRef.current=true
  abortRef.current?.abort()
  abortRef.current=null
  setFile(null)
  setDurationSec(0)
  setFrames([])
  setPreviewUnsupported(false)
  setPhase({kind:'idle'})
  setError('')
 }

 async function startOrResume(){
  if(!file||!rights||disabled)return
  pauseRef.current=false
  setError('')
  setStatus('')
  let uploadId=''
  let offset=0
  let chunkBytes=DEFAULT_CHUNK_BYTES
  let resumed=false
  try{
   const initRes=await fetch('/api/video/init',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
     site,
     target,
     fileName:file.name,
     mimeType:file.type,
     totalBytes:file.size,
     lastModified:file.lastModified,
     durationSec,
     device:device==='other'?tr('其他设备'):device,
     note:note.trim(),
     nickname:nickname||undefined,
     year:year||0,
     view:view||0,
     rights:true
    })
   })
   if(!initRes.ok){
    const text=await initRes.text()
    setError(mapError(text.trim(),initRes.status))
    return
   }
   const initData=await initRes.json() as {uploadId:string,uploadedBytes:number,chunkBytes:number,resumed:boolean}
   uploadId=initData.uploadId
   offset=initData.uploadedBytes
   chunkBytes=initData.chunkBytes||DEFAULT_CHUNK_BYTES
   resumed=!!initData.resumed
   setPhase({kind:'uploading',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})

   while(offset<file.size){
    if(pauseRef.current){
     setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
     setStatus(tr('已暂停，点击继续上传即可断点续传'))
     return
    }
    const end=Math.min(file.size,offset+chunkBytes)
    const buf=await file.slice(offset,end).arrayBuffer()
    const digest=await sha256Hex(buf)

    let resynced=false
    let doneChunk=false
    for(let attempt=0;attempt<3;attempt++){
     if(pauseRef.current){
      setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
      setStatus(tr('已暂停，点击继续上传即可断点续传'))
      return
     }
     const controller=new AbortController()
     abortRef.current=controller
     try{
      const res=await fetch('/api/video/chunk?id='+encodeURIComponent(uploadId)+'&offset='+offset,{
       method:'POST',
       headers:{
        'Content-Type':'application/octet-stream',
        'x-chunk-sha256':digest
       },
       body:buf,
       signal:controller.signal
      })
      abortRef.current=null
      if(res.status===409){
       const conflict=await res.json() as {uploadedBytes:number}
       offset=typeof conflict.uploadedBytes==='number'?conflict.uploadedBytes:0
       resumed=true
       resynced=true
       setPhase({kind:'uploading',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
       break
      }
      if(res.ok){
       const ack=await res.json() as {uploadedBytes:number}
       offset=ack.uploadedBytes
       setPhase({kind:'uploading',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
       doneChunk=true
       break
      }
      if(res.status===429){
       if(attempt===2){
        setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
        setError(mapError('limit',429))
        return
       }
       await new Promise(r=>window.setTimeout(r,1500*(attempt+1)))
       continue
      }
      if(res.status>=400&&res.status<500){
       const text=await res.text()
       setPhase({kind:'idle'})
       setError(mapError(text.trim(),res.status))
       return
      }
      if(attempt===2){
       setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
       setError(tr('网络波动，请点击继续上传从断点恢复'))
       return
      }
     }catch(err){
      abortRef.current=null
      if(pauseRef.current||(err instanceof DOMException&&err.name==='AbortError')){
       setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
       setStatus(tr('已暂停，点击继续上传即可断点续传'))
       return
      }
      if(attempt===2){
       setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
       setError(tr('网络波动，请点击继续上传从断点恢复'))
       return
      }
     }
     await new Promise(r=>window.setTimeout(r,500*(attempt+1)))
    }
    if(resynced)continue
    if(!doneChunk)return
   }

   setPhase({kind:'completing',uploadId,totalBytes:file.size})
   const doneRes=await fetch('/api/video/complete',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({uploadId,frames})
   })
   if(!doneRes.ok){
    const text=await doneRes.text()
    setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
    setError(mapError(text.trim(),doneRes.status))
    return
   }
   setPhase({kind:'idle'})
   setFile(null)
   setDurationSec(0)
   setFrames([])
   setPreviewUnsupported(false)
   setNote('')
   setRights(false)
   setStatus(tr('录像已归档，等待维护者查看。'))
   await refreshList()
  }catch{
   if(uploadId){
    setPhase({kind:'paused',uploadId,uploadedBytes:offset,totalBytes:file.size,chunkBytes,resumed})
    setError(tr('网络波动，请点击继续上传从断点恢复'))
   }else{
    setPhase({kind:'idle'})
    setError(tr('操作未完成'))
   }
  }
 }

 function pauseUpload(){
  pauseRef.current=true
  abortRef.current?.abort()
 }

 async function withdraw(uploadId:string){
  if(!confirm(tr('删除录像及抽帧文件？删除后不可恢复。')))return
  setError('');setStatus('')
  try{
   const res=await fetch('/api/video/withdraw',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({uploadId})
   })
   if(!res.ok){
    const text=await res.text()
    setError(mapError(text.trim(),res.status))
    return
   }
   if(playingId===uploadId)setPlayingId(null)
   if(denseOpenId===uploadId)setDenseOpenId(null)
   setStatus(tr('录像已撤回'))
   await refreshList()
  }catch{
   setError(tr('操作未完成'))
  }
 }

 async function moderateVideo(uploadId:string,patch:{pinned?:boolean,approvedForRestore?:boolean}){
  setError('');setStatus('')
  setModeratingId(uploadId)
  try{
   const res=await fetch('/api/video/moderate',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({uploadId,...patch})
   })
   if(!res.ok){
    const text=await res.text()
    setError(mapError(text.trim(),res.status))
    return
   }
   await refreshList()
  }catch{
   setError(tr('操作未完成'))
  }finally{
   setModeratingId(null)
  }
 }

 const busyUpload=phase.kind==='uploading'||phase.kind==='completing'||phase.kind==='preparing'
 const pct=phase.kind==='uploading'||phase.kind==='paused'
  ?Math.min(100,Math.round((phase.uploadedBytes/Math.max(1,phase.totalBytes))*100))
  :phase.kind==='completing'?100:0

 const archiveSection=<div className="videoArchive">
  <div className="row videoArchiveHead">
   <strong>{tr('已上传录像')}{items.length?' · '+items.length:''}</strong>
   <button type="button" className="textBtn videoRefresh" disabled={loadingList} onClick={()=>refreshList()} aria-label={tr('刷新录像')}><RefreshCw size={13}/></button>
  </div>
  {!items.length?<p className="videoEmpty">{tr('暂无已上传录像')}</p>:
  <div className="videoList">{items.map(item=>{
   const playing=playingId===item.id
   const denseExpanded=denseOpenId===item.id
   const stateLabel=item.state==='uploading'?tr('上传中'):item.expired?tr('已过期'):tr('已归档')
   const segments:string[]=[]
   for(const f of item.denseFrames){
    if(f.segment&&!segments.includes(f.segment))segments.push(f.segment)
   }
   const activeSeg=denseSegById[item.id]||'all'
   const shownDense=activeSeg==='all'||!segments.includes(activeSeg)
    ?item.denseFrames
    :item.denseFrames.filter(f=>f.segment===activeSeg)
   return <article className="videoCard" key={item.id}>
    <div className="row videoCardTop">
     <strong className="videoName">{item.fileName}</strong>
     <span className={'videoTag'+(item.state==='open'&&!item.expired?' ok':'')}>{stateLabel}</span>
    </div>
    <div className="videoBadges">
     {item.pinned&&<span className="videoTag pin">{tr('永久保全')}</span>}
     {item.approvedForRestore&&<span className="videoTag restore">{tr('已排入复原')}</span>}
     {item.state==='open'&&!item.expired&&(item.processingState==='queued'||item.processingState==='processing')&&
      <span className="videoTag pending">{tr('后台抽帧中…')}</span>}
     {item.state==='open'&&!item.expired&&item.processingState==='ready'&&item.denseFrames.length>0&&
      <span className="videoTag dense">{tr('清晰关键帧')+' · '+item.denseFrames.length}</span>}
     {item.state==='open'&&!item.expired&&item.processingState==='failed'&&
      <span className="videoTag warn">{tr('抽帧未完成')}</span>}
    </div>
    <small className="videoMeta">
     {formatBytes(item.totalBytes)}
     {item.durationSec>0?' · '+formatDuration(item.durationSec):''}
     {item.device?' · '+item.device:''}
     {' · '}<bdi>{item.nickname||tr('匿名')}</bdi>
     {item.sha256?' · #'+item.sha256.slice(0,8):''}
     {item.time?' · '+new Date(item.time).toLocaleDateString(locale):''}
    </small>
    {item.note&&<p className="videoNote">{item.note}</p>}
    {item.frames.length>0&&!item.expired&&<div className="videoStrip" aria-label={tr('抽帧预览')}>
     {item.frames.map((f,idx)=><figure className="videoThumb" key={f.index}>
      <button type="button" className="videoThumbTrigger" aria-label={tr('查看大图')+' '+formatDuration(f.timeSec)} onClick={()=>openPreviewLightbox(item,idx)}>
       <img src={'/api/video/frame?id='+encodeURIComponent(item.id)+'&index='+f.index} alt={formatDuration(f.timeSec)} loading="lazy"/>
       <span className="videoZoomBadge" aria-hidden="true"><Maximize2 size={11}/></span>
      </button>
      <figcaption>{formatDuration(f.timeSec)}</figcaption>
     </figure>)}
    </div>}
    {denseExpanded&&item.denseFrames.length>0&&!item.expired&&<div className="videoDensePanel">
     {segments.length>1&&<div className="videoSegFilters" role="group" aria-label={tr('清晰关键帧列表')}>
      <button type="button" className="videoSegBtn" aria-pressed={activeSeg==='all'||!segments.includes(activeSeg)} onClick={()=>setDenseSegById(prev=>({...prev,[item.id]:'all'}))}>{tr('全部区段')}</button>
      {segments.map(seg=><button type="button" key={seg} className="videoSegBtn" aria-pressed={activeSeg===seg} onClick={()=>setDenseSegById(prev=>({...prev,[item.id]:seg}))}>{segmentLabel(seg)}</button>)}
     </div>}
     <div className="videoDenseGrid" aria-label={tr('清晰关键帧列表')}>
      {shownDense.map((f,idx)=><figure className="videoDenseThumb" key={f.index}>
       <button type="button" className="videoThumbTrigger" aria-label={tr('查看大图')+' '+formatDuration(f.timeSec)+' '+facingLabel(f.facing)} onClick={()=>openDenseLightbox(item,shownDense,idx)}>
        <img src={'/api/video/dense-frame?id='+encodeURIComponent(item.id)+'&index='+f.index} alt={formatDuration(f.timeSec)+' '+facingLabel(f.facing)} loading="lazy"/>
        <span className="videoZoomBadge" aria-hidden="true"><Maximize2 size={13}/></span>
       </button>
       <figcaption>
        <span>{formatDuration(f.timeSec)}</span>
        <span>{formatApproxX(f.approxX)+' · '+facingLabel(f.facing)}</span>
       </figcaption>
      </figure>)}
     </div>
    </div>}
    {playing&&item.state==='open'&&!item.expired&&<video ref={playerRef} className="videoPlayer" controls playsInline preload="metadata" src={'/api/video/file?id='+encodeURIComponent(item.id)}/>}
    <div className="row videoCardActions">
     {item.state==='open'&&!item.expired&&<>
      <button type="button" onClick={()=>setPlayingId(playing?null:item.id)}>{playing?tr('收起播放器'):tr('播放录像')}</button>
      {item.denseFrames.length>0&&<button type="button" className="videoDenseToggle" aria-expanded={denseExpanded} onClick={()=>setDenseOpenId(denseExpanded?null:item.id)}>
       <Layers size={13}/> {denseExpanded?tr('收起清晰关键帧'):tr('展开清晰关键帧')}
      </button>}
      <a className="videoDownload" href={'/api/video/file?id='+encodeURIComponent(item.id)} download={item.fileName}><Download size={13}/> {tr('下载原片')}</a>
      {owner&&<>
       <button type="button" className={'videoPinBtn'+(item.pinned?' active':'')} disabled={moderatingId===item.id} aria-pressed={item.pinned} onClick={()=>moderateVideo(item.id,{pinned:!item.pinned})}>
        <Pin size={13}/> {item.pinned?tr('取消保全'):tr('保全录像')}
       </button>
       {site==='xuedao'&&<button type="button" className={'videoRestoreBtn'+(item.approvedForRestore?' active':'')} disabled={moderatingId===item.id} aria-pressed={item.approvedForRestore} onClick={()=>moderateVideo(item.id,{approvedForRestore:!item.approvedForRestore})}>
        <Sparkles size={13}/> {item.approvedForRestore?tr('已排入复原'):tr('采纳并启动复原')}
       </button>}
      </>}
     </>}
     <button type="button" className="videoWithdraw" onClick={()=>withdraw(item.id)}><Trash2 size={13}/> {tr('撤回录像')}</button>
    </div>
   </article>
  })}</div>}
 </div>

 const activeFrame=lightbox?lightbox.items[lightbox.pos]??null:null
 const playableVideoId=lightbox&&lightbox.playable&&lightbox.videoId?lightbox.videoId:null
 const nearbyBuildings:XuedaoFootprint[]=(()=>{
  if(!lightbox||lightbox.kind!=='dense'||!activeFrame||activeFrame.kind!=='dense')return []
  if(lightbox.site!=='xuedao'||lightbox.durationSec<=0||!isWalkRouteMode(lightbox.routeMode))return []
  if(!Number.isFinite(activeFrame.timeSec))return []
  try{
   return locateWalkFrame(activeFrame.timeSec,lightbox.durationSec,lightbox.routeMode).primaryFootprints
  }catch{
   return []
  }
 })()

 const lightboxDialog=typeof document!=='undefined'?createPortal(
  <dialog
   ref={lightboxRef}
   className="videoLightbox"
   {...({closedby:'any'} as Record<string,unknown>)}
   aria-labelledby={lightboxTitleId}
   onClose={handleLightboxClose}
   onKeyDown={handleLightboxKeyDown}
   onPointerDown={handleLightboxDialogPointerDown}
   onPointerUp={handleLightboxDialogPointerUp}
  >
   {lightbox&&activeFrame&&<>
    <div className="videoLightboxHead">
     <div className="videoLightboxHeading">
      <div className="videoLightboxTitleRow">
       <h1 id={lightboxTitleId} className="videoLightboxTitle">{lightbox.fileName}</h1>
       <span className="videoLightboxCounter">{`${lightbox.pos+1} / ${lightbox.items.length}`}</span>
      </div>
      <div className="videoLightboxMeta">
       <span className="videoLightboxTag">{formatDuration(activeFrame.timeSec)}</span>
       {activeFrame.kind==='dense'&&<>
        {activeFrame.segment&&<span className="videoLightboxTag">{segmentLabel(activeFrame.segment)}</span>}
        <span className="videoLightboxTag">{formatApproxX(activeFrame.approxX)+' · '+facingLabel(activeFrame.facing)}</span>
        {nearbyBuildings.length>0&&<span className="videoLightboxTag building">{tr('邻近建筑')+'：'+nearbyBuildings.slice(0,2).map(formatFootprintBadge).join(' · ')}</span>}
       </>}
      </div>
     </div>
     <div className="videoLightboxTools">
      <button type="button" aria-label={tr('缩小')} title={tr('缩小')} disabled={zoom<=1} onClick={()=>setZoom(z=>stepZoomLevel(z,-1))}><ZoomOut size={15}/></button>
      <button type="button" className="videoLightboxZoomReset" aria-label={tr('重置缩放')} title={tr('重置缩放')} onClick={resetLightboxZoom}>{zoom}×</button>
      <button type="button" aria-label={tr('放大')} title={tr('放大')} disabled={zoom>=3} onClick={()=>setZoom(z=>stepZoomLevel(z,1))}><ZoomIn size={15}/></button>
      <button type="button" className="videoLightboxClose" autoFocus aria-label={tr('关闭')} title={tr('关闭')} onClick={closeLightbox}><X size={16}/></button>
     </div>
    </div>
    <div
     ref={stageRef}
     className={'videoLightboxStage'+(dragging?' dragging':'')}
     data-zoom={String(zoom)}
     onPointerDown={handleStagePointerDown}
     onPointerMove={handleStagePointerMove}
     onPointerUp={handleStagePointerUp}
     onPointerCancel={handleStagePointerCancel}
    >
     <img
      src={activeFrame.src}
      alt={lightbox.fileName+' '+formatDuration(activeFrame.timeSec)}
      draggable={false}
      style={zoom>1?{width:`${zoom*100}%`}:undefined}
     />
    </div>
    <footer className="videoLightboxFoot">
     {lightbox.items.length>1&&<div ref={thumbStripRef} className="videoLightboxThumbs" role="region" aria-label={tr('关键帧导航')}>
      {lightbox.items.map((entry,idx)=><button
       type="button"
       key={entry.index+'-'+idx}
       className="videoLightboxThumbBtn"
       aria-current={idx===lightbox.pos?'true':undefined}
       aria-label={`${idx+1} / ${lightbox.items.length} · ${formatDuration(entry.timeSec)}`}
       onClick={()=>goToLightboxFrame(idx)}
      >
       <img src={entry.src} alt="" loading="lazy"/>
       <span>{formatDuration(entry.timeSec)}</span>
      </button>)}
     </div>}
     <div className="videoLightboxBar">
      <div className="videoLightboxNav">
       <button type="button" disabled={lightbox.pos<=0} onClick={()=>goToLightboxFrame(lightbox.pos-1)}><ChevronLeft size={15}/> {tr('上一帧')}</button>
       <button type="button" disabled={lightbox.pos>=lightbox.items.length-1} onClick={()=>goToLightboxFrame(lightbox.pos+1)}>{tr('下一帧')} <ChevronRight size={15}/></button>
      </div>
      <div className="videoLightboxActs">
       {playableVideoId&&<button type="button" className="videoLightboxJump" onClick={()=>jumpToVideoFrame(playableVideoId,activeFrame.timeSec)}>
        <Play size={14}/> {tr('跳到此帧播放')}
       </button>}
       {!(activeFrame.kind==='preview'&&activeFrame.isDataUrl)&&<a className="videoLightboxLink" href={activeFrame.src} target="_blank" rel="noreferrer">
        <ExternalLink size={14}/> {tr('新窗口看原图')}
       </a>}
       <a className="videoLightboxLink" href={activeFrame.src} download={activeFrame.downloadName}>
        <Download size={14}/> {tr('下载此帧')}
       </a>
      </div>
     </div>
     <p className="videoLightboxHint">{tr('点击图片切换缩放，放大后可拖拽查看细节')}</p>
    </footer>
   </>}
  </dialog>,
  document.body
 ):null

 if(archiveOnly){
  return <><section className="videoBox videoArchiveOnly">
   {status&&<p role="status">{status}</p>}
   {error&&<p role="alert">{error}</p>}
   {archiveSection}
  </section>{lightboxDialog}</>
 }

 return <><section className="videoBox">
  <button type="button" className="videoToggle" aria-expanded={open} onClick={()=>{
   const next=!open
   setOpen(next)
   if(next)refreshList()
  }}>
   <span><Video size={15}/> {tr('实地录像上传')}{items.length?' · '+items.length:''}</span>
   {open?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
  </button>
  {open&&<div className="videoBody">
   <p className="videoHint">{tr('上传实地步行或环拍录像（支持断网续传）')}</p>
   <label className="file videoPicker">
    <Video size={15}/> {tr('选择录像（MP4 / MOV / WebM）')}
    <input type="file" disabled={disabled||busyUpload} accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" onChange={e=>{
     const f=e.target.files?.[0]
     e.target.value=''
     if(f)handleSelect(f)
    }}/>
   </label>
   {phase.kind==='preparing'&&<p className="videoHint">{tr('正在读取录像信息与抽帧…')}</p>}
   {file&&<div className="videoSelected">
    <div className="row">
     <strong className="videoName">{file.name}</strong>
     {!busyUpload&&<button type="button" className="textBtn" onClick={resetSelection}>{tr('取消选择')}</button>}
    </div>
    <small className="videoMeta">
     {formatBytes(file.size)}{durationSec>0?' · '+formatDuration(durationSec):''} · {tr('分片上传')}
    </small>
    {frames.length>0&&<div className="videoStrip" aria-label={tr('抽帧预览')}>
     {frames.map((f,i)=><figure className="videoThumb" key={i}>
      <button type="button" className="videoThumbTrigger" aria-label={tr('查看大图')+' '+formatDuration(f.timeSec)} onClick={()=>openLocalPreviewLightbox(file.name,frames,i)}>
       <img src={f.dataUrl} alt={formatDuration(f.timeSec)}/>
       <span className="videoZoomBadge" aria-hidden="true"><Maximize2 size={11}/></span>
      </button>
      <figcaption>{formatDuration(f.timeSec)}</figcaption>
     </figure>)}
    </div>}
    {previewUnsupported&&<p className="videoHint">{tr('当前浏览器无法解码预览帧，原录像仍可完整分片上传。')}</p>}
   </div>}
   <div className="videoFields">
    <label className="videoFieldLabel">
     <span>{tr('拍摄设备')}</span>
     <select aria-label={tr('拍摄设备')} disabled={disabled||busyUpload} value={device} onChange={e=>{
      const v=e.target.value
      if(v==='iPhone'||v==='Pixel'||v==='other')setDevice(v)
     }}>
      <option value="iPhone">iPhone</option>
      <option value="Pixel">Pixel</option>
      <option value="other">{tr('其他设备')}</option>
     </select>
    </label>
    <input aria-label={tr('路线与方向说明')} disabled={disabled||busyUpload} maxLength={300} value={note} placeholder={tr('例：从北口向南步行拍摄，重点拍临街立面')} onChange={e=>setNote(e.target.value)}/>
    <Nickname value={nickname} set={setNickname} disabled={!!disabled||busyUpload}/>
   </div>
   <p className="videoPrivacy">{tr('录像与抽帧仅你与维护者可见，保留14天；请避开人脸、车牌及敏感信息。')}</p>
   {guest&&<p className="videoPrivacy">{tr('匿名投稿仅能在当前浏览器查看和撤回，清除站点数据会失去访问权。')}</p>}
   <label className="videoConsent">
    <input type="checkbox" disabled={disabled||busyUpload} checked={rights} onChange={e=>setRights(e.target.checked)}/>
    <span>{tr('我有权分享，同意用于本次核验')}</span>
   </label>
   {(phase.kind==='uploading'||phase.kind==='paused'||phase.kind==='completing')&&<div className="videoProgressWrap">
    <label className="videoProgressLabel" htmlFor={progressId}>
     <span>{phase.kind==='completing'?tr('正在校对完整性并归档…'):formatBytes(phase.uploadedBytes)+' / '+formatBytes(phase.totalBytes)+' · '+pct+'%'}</span>
     {(phase.kind==='uploading'||phase.kind==='paused')&&phase.resumed&&<span className="videoResumed">{tr('已断点续传')}</span>}
    </label>
    {phase.kind==='completing'
     ?<progress id={progressId} className="videoProgress" aria-label={tr('录像上传进度')}/>
     :<progress id={progressId} className="videoProgress" max={100} value={pct} aria-label={tr('录像上传进度')}/>}
   </div>}
   <div className="row videoActions">
    {phase.kind==='uploading'
     ?<button type="button" onClick={pauseUpload}><Pause size={14}/> {tr('暂停上传')}</button>
     :phase.kind==='paused'
      ?<button type="button" className="primary" disabled={!file||!rights||disabled} onClick={startOrResume}><Play size={14}/> {tr('继续上传')}</button>
      :<button type="button" className="primary" disabled={!file||!rights||disabled||busyUpload} onClick={startOrResume}>{tr('开始上传录像')}</button>}
   </div>
   {status&&<p role="status">{status}</p>}
   {error&&<p role="alert">{error}</p>}
   {archiveSection}
  </div>}
 </section>{lightboxDialog}</>
}
