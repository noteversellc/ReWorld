import {publicCampus,places} from './publicCampus.mjs'
import {searchLocation,mapTile} from './geodata.mjs'
import {createReadStream} from 'node:fs'
import {createServer} from 'node:http'
import {readFileSync,existsSync,appendFileSync} from 'node:fs'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {trialStore} from './trialStore.mjs'
import {videoStore} from './videoStore.mjs'
import {source,site} from './trial.ts'

const sha=b=>createHash('sha256').update(b).digest('hex')
const dir=process.env.TRIAL_DIR||'/data'
const origin=process.env.TRIAL_ORIGIN
const dev=origin?.startsWith('http://127.0.0.1:')
if(!dev&&!/^https:\/\/[a-z\d.-]+$/.test(origin||''))throw Error('Origin required')
const codes=JSON.parse(readFileSync(dir+'/access.json','utf8'))
const page=readFileSync('trial.html'),zip=gzipSync(page)
const model=readFileSync('xuedao.glb')
if(sha(model)!==source)throw Error('Wrong district')
const sessions=new Map(),attempts=new Map()
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status})}
const trial=trialStore(dir,check)
const video=videoStore(dir,check)
const place={id:site,asset:source,owner:codes[0]}
const campus=publicCampus(dir,codes[0],check)
const guestCookie=dev?'visitor':'__Host-rw-visitor'
const flags='; HttpOnly; SameSite=Strict; Path=/'+(dev?'':'; Secure')
const publicFiles=new Set(['lakeside.glb.gz','districts.glb.gz','highland.glb.gz','pavers.jpg','pavers-normal.jpg','trees.json','earth.jpg'])
const documents=new Map()
for(const [route,file] of [['/sjtu','index.html'],['/earth','earth.html']]){
 const html=Buffer.from(readFileSync(file,'utf8').replace('<html ','<html data-community="true" '))
 documents.set(route,{page:html,zip:gzipSync(html)})
}
documents.set('/',documents.get('/earth'))
function throttle(addr,action,max,period=60000){
 const key=sha(addr+action)
 const recent=(attempts.get(key)||[]).filter(t=>t>Date.now()-period)
 check(recent.length<max,'limit',429)
 attempts.set(key,[...recent,Date.now()])
}
const cookie=dev?'test':'__Host-rw'
const log=(actor,action)=>appendFileSync(dir+'/events.jsonl',JSON.stringify({actor:codes.indexOf(actor),action,time:Date.now()})+'\n',{mode:0o600})
function resolveAsset(hash){
 const direct='asset-'+hash
 if(existsSync(direct))return direct
 const names=['xuedao-astra.glb.gz','xuedao-photo.glb.gz']
 const dirs=dev?['.','../public','../../public','../../../public']:['.']
 for(const base of dirs){
  for(const name of names){
   const candidate=base+'/'+name
   if(existsSync(candidate)&&sha(readFileSync(candidate))===hash)return candidate
  }
 }
 return null
}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src 'self' blob: data:; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; worker-src blob:")
 const send=(type,bytes)=>{res.setHeader('Content-Type',type);res.end(bytes)}
 const json=x=>send('application/json',JSON.stringify(x))
 try{
  const url=new URL(req.url,origin),path=url.pathname
  check(req.headers.host===new URL(origin).host,'denied',403)
  const token=req.headers.cookie?.split('; ').find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)
  const session=sessions.get(token)
  const member=session?.until>Date.now()?session.actor:null
  const addr=req.headers['cf-connecting-ip']||req.socket.remoteAddress
  const visitor=req.headers.cookie?.split('; ').find(c=>c.startsWith(guestCookie+'='))?.slice(guestCookie.length+1)
  const recognized=/^[a-f0-9]{64}$/.test(visitor||'')
  const seed=recognized?visitor:randomBytes(32).toString('hex')
  const me=member||'guest-'+sha(seed)
  const videoCtx={me,owner:me===codes[0],authenticated:!!member}
  if(req.method==='GET'&&!member&&!recognized&&['/api/state','/api/campus/state'].includes(path)){
   res.setHeader('Set-Cookie',guestCookie+'='+seed+flags+'; Max-Age=2592000')
  }
  if(req.method==='GET'){
   if(['/sjtu/','/earth/','/xuedao/'].includes(path)){
    res.writeHead(308,{Location:path.slice(0,-1)+url.search});return res.end()
   }
   if(path==='/xuedao'){
    if(req.headers['accept-encoding']?.includes('gzip')){
     res.setHeader('Content-Encoding','gzip');return send('text/html; charset=utf-8',zip)
    }
    return send('text/html; charset=utf-8',page)
   }
   if(documents.has(path)){
    const doc=documents.get(path)
    if(req.headers['accept-encoding']?.includes('gzip')){
     res.setHeader('Content-Encoding','gzip');return send('text/html; charset=utf-8',doc.zip)
    }
    return send('text/html; charset=utf-8',doc.page)
   }
   if(/^\/assets\/[a-f0-9]{64}$/.test(path)){
    const file=resolveAsset(path.slice(8))
    check(file,'missing',404)
    res.setHeader('Cache-Control','public,max-age=31536000,immutable')
    res.setHeader('Content-Type','application/octet-stream')
    return createReadStream(file).on('error',()=>res.destroy()).pipe(res)
   }
   if(publicFiles.has(path.slice(1))){
    res.setHeader('Cache-Control','public,max-age=3600')
    res.setHeader('Content-Type',path.endsWith('.jpg')?'image/jpeg':path.endsWith('.json')?'application/json':'application/octet-stream')
    return createReadStream(path.slice(1)).on('error',()=>res.destroy()).pipe(res)
   }
   if(path==='/api/geocode'||path==='/api/tile'){
    check(req.headers['x-reworld-map']==='1','denied',403)
    const q=url.searchParams
    if(path==='/api/geocode'){
     throttle(addr,path,20)
     const term=q.get('q')?.trim()
     check(term&&term.length<=120,'invalid')
     const local=places.filter(p=>term===p.name||p.id===term.toLowerCase()||p.id==='minhang'&&/上海交大|上海交通大学|sjtu/i.test(term))
     if(local.length)return json(local)
     return json(await searchLocation(term))
    }
    throttle(addr,path,300)
    return send('application/octet-stream',await mapTile(Number(q.get('x')),Number(q.get('y')),Number(q.get('z'))))
   }
   if(path==='/api/mine'){
    throttle(addr,path,40)
    if(!member&&!recognized)return json([])
    const current=campus.state(me)
    const campusItems=current.proposals.filter(p=>p.author===current.me&&!p.withdrawn)
    const streetItems=trial(me,place,{action:'read'}).items.filter(p=>p.own&&p.state!=='withdrawn')
    const entries=(site,items)=>items.map(({id,state,time})=>({site,id,state,time}))
    return json([...entries('sjtu',campusItems),...entries('xuedao',streetItems)].sort((a,b)=>b.time-a.time))
   }
   if(path==='/api/state')return json({remote:true,guest:!member,me:member?codes.indexOf(member):me,places})
   if(path==='/api/campus/state')return json({...campus.state(me),guest:!member})
   if(/^\/api\/photo\/\d+$/.test(path))return send('image/jpeg',campus.photo(me,Number(path.split('/').pop())))
   if(path==='/api/download'){
    throttle(addr,path,10)
    const revision=campus.revision(Number(url.searchParams.get('v')))
    res.setHeader('Content-Disposition','attachment; filename="Minhang-v'+revision.id+'.html"')
    return send('text/html; charset=utf-8',readFileSync('offline.html','utf8').replace('<!--REVISION-->',()=>'<script type="application/json" id="revision">'+JSON.stringify(revision)+'</script>'))
   }
   if(path==='/models/'+source+'.glb')return send('model/gltf-binary',model)
   if(path==='/api/trial-photo'){
    const data=trial(me,place,{action:'photo',id:Number(url.searchParams.get('id'))})
    return send('image/jpeg',Buffer.from(data.split(',')[1],'base64'))
   }
   if(path==='/api/video/list'){
    check(['xuedao','sjtu'].includes(url.searchParams.get('site')),'invalid')
    if(!member&&!recognized)return json([])
    return json(video.list(videoCtx,url.searchParams.get('site')))
   }
   if(path==='/api/video/frame'){
    check(member||recognized,'denied',403)
    return send('image/jpeg',video.frame(videoCtx,url.searchParams))
   }
   if(path==='/api/video/dense-frame'){
    check(member||recognized,'denied',403)
    return send('image/jpeg',video.denseFrame(videoCtx,url.searchParams))
   }
   if(path==='/api/video/file'){
    check(member||recognized,'denied',403)
    return video.serveFile(videoCtx,url.searchParams,req,res)
   }
   check(false,'invalid',404)
  }
  check(req.method==='POST'&&req.headers.origin===origin,'denied',403)
  const isCampus=['/api/propose','/api/merge','/api/reject','/api/restore','/api/withdraw'].includes(path)
  const isVideo=['/api/video/init','/api/video/chunk','/api/video/complete','/api/video/withdraw','/api/video/moderate'].includes(path)
  check(isCampus||isVideo||['/login','/logout','/api/trial'].includes(path),'invalid',404)
  if(path==='/api/video/chunk'){
   throttle(addr,'video-chunk',1200)
   check(member||recognized,'login',401)
   const result=await video.chunk(videoCtx,url.searchParams,req.headers,req)
   if(result.conflict){res.statusCode=409;return json({uploadedBytes:result.uploadedBytes})}
   return json(result)
  }
  throttle(addr,'post',100)
  if(path==='/api/propose')throttle(addr,'submission',20)
  if(path==='/api/video/init')throttle(addr,'video-init',30)
  if(path==='/login')throttle(addr,'login',10)
  const maxBody=path==='/api/video/complete'?2*1024*1024:path==='/api/video/init'?32768:(path==='/api/video/withdraw'||path==='/api/video/moderate')?8192:(path==='/api/trial'||path==='/api/propose'?1900000:1024)
  let length=0
  const chunks=[]
  for await(const block of req){
   length+=block.length
   check(length<=maxBody,'invalid',413)
   chunks.push(block)
  }
  const data=JSON.parse(Buffer.concat(chunks).toString())
  if(path==='/api/video/init'){
   if(!member&&!recognized)res.setHeader('Set-Cookie',guestCookie+'='+seed+flags+'; Max-Age=2592000')
   return json(video.init(videoCtx,data))
  }
  if(path==='/api/video/complete'){
   check(member||recognized,'login',401)
   return json(await video.complete(videoCtx,data))
  }
  if(path==='/api/video/withdraw'){
   check(member||recognized,'denied',403)
   return json(video.withdraw(videoCtx,data))
  }
  if(path==='/api/video/moderate'){
   check(member||recognized,'denied',403)
   return json(video.moderate(videoCtx,data))
  }
  if(path==='/login'){
   const hash=sha(String(data.code).trim())
   const actor=codes.find(c=>timingSafeEqual(Buffer.from(c),Buffer.from(hash)))
   check(actor,'denied',403)
   const key=randomBytes(32).toString('hex')
   sessions.set(key,{actor,until:Date.now()+86400000})
   res.setHeader('Set-Cookie',cookie+'='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(dev?'':'; Secure'))
   log(actor,'login');return json({})
  }
  if(path==='/logout'){
   sessions.delete(token)
   res.setHeader('Set-Cookie',cookie+'='+flags+'; Max-Age=0')
   return json({})
  }
  if(data.action!=='read'||isCampus)check(member||recognized,'login',401)
  if(isCampus)return json({...campus.change(me,path,data),guest:!member})
  if(data.action==='submit')throttle(addr,'submission',20)
  check(path==='/api/trial'&&data.action!=='photo','invalid',404)
  const result=trial(me,place,data)
  if(data.action!=='read'&&member)log(me,data.action)
  return json(result)
 }catch(e){
  const status=e.status||(e instanceof SyntaxError?400:500)
  if(status>=500)console.error(req.method,req.url?.slice(0,80),e.code||e.message)
  res.statusCode=status
  send('text/plain',e.status?e.message:status===400?'invalid':'server_error')
 }
})
setInterval(()=>{
 for(const [k,s] of sessions)if(s.until<Date.now())sessions.delete(k)
 for(const [k,a] of attempts)if(a.at(-1)<Date.now()-60000)attempts.delete(k)
 campus.clean()
 video.clean()
 if(existsSync(dir+'/xuedao-trial.json'))trial(codes[0],place,{action:'read'})
},3600000).unref()
server.listen(Number(process.env.PORT||5189),dev?'127.0.0.1':'0.0.0.0')
