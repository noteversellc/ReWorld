import {campusAction} from './campusActions.mjs'
import {trialStore} from './trialStore.mjs'
import {videoStore} from './videoStore.mjs'
import {pilot,restoration,watchRestoration} from './remoteRestoration.mjs'
import {searchLocation,mapTile} from './geodata.mjs'
import {builder} from './assembly.mjs'
import {remote} from './remote.mjs'
import {createServer} from 'node:http'
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {validSpot} from '../src/locations.ts'
import {initial,valid} from '../src/parts.ts'

const hash=b=>createHash('sha256').update(b).digest('hex')
const reject=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})}
const check=(ok,msg,status)=>{if(!ok)reject(msg,status)}
function validateModel(buf){
 check(buf.length>=28&&buf.toString('ascii',0,4)==='glTF'&&buf.readUInt32LE(4)===2&&buf.readUInt32LE(8)===buf.length&&buf.toString('ascii',16,20)==='JSON','请选择 GLB 2.0')
 const end=20+buf.readUInt32LE(12)
 check(end<=buf.length-8&&end<=2000020&&buf.readUInt32LE(end)+end+8===buf.length,'模型结构无效')
 const d=JSON.parse(buf.toString('utf8',20,end))
 check(d.asset?.version==='2.0'&&d.buffers?.length===1&&!('uri' in d.buffers[0])&&d.meshes?.length&&d.nodes?.length<=5000&&!d.extensionsUsed?.length&&!d.images?.length&&!d.animations?.length,'验证版仅支持无贴图、无扩展的静态自包含 GLB')
 check(d.accessors?.reduce((sum,a)=>sum+(Number.isSafeInteger(a.count)&&a.count>0&&!a.sparse?a.count:Infinity),0)<5000000,'模型过于复杂')
}
export function serve(dir='output/reworld/data',withSample=false,dispatch=remote){
 mkdirSync(dir,{recursive:true})
 const trial=trialStore(dir,check)
 const video=videoStore(dir,check)
 const state=resolve(dir,'db.json')
 let db=existsSync(state)?JSON.parse(readFileSync(state,'utf8')):null
 function catalog(me){
  const {places,proposals,versions}=db
  return {places:places.map(({recipe,history,...p})=>({...p,restoring:p.id===pilot&&p.owner===me,generated:!!recipe,previous:history?.at(-1)?.asset,revision:history?.length??0})),proposals,versions,me}
 }
 const listeners=new Set()
 const owners=new Set()
 let disconnect,latest
 const save=next=>{
  writeFileSync(state+'.tmp',JSON.stringify(next))
  renameSync(state+'.tmp',state)
  db=next
  for(const notify of listeners)notify()
 }
 const templates=resolve('output/reworld/build')
 const candidate=restoration(dir,validateModel)
 const {input,assemble}=builder(dir,validateModel,dispatch)
 const pending=new Map()
 const terminal=['stopped','built','review','answered','needs_evidence','failed','conflict']
 function version(place){
  return place.id==='minhang'?'v'+db.versions.at(-1).id:place.asset?'GLB '+place.asset.slice(0,10):'本机草稿'
 }
 function remember(place){
  const history=place.history??=[]
  history.push({asset:place.asset,recipe:place.recipe,anchor:place.anchor})
 }
 async function processJob(key,submit){
  const job=db.ideas.find(i=>i.key===key)
  let reply,model
  try{
   const payload=submit?{...job.payload}:undefined
   if(payload&&job.image)payload.photo=readFileSync(resolve(dir,'idea-'+job.id+'.jpg')).toString('base64')
   reply=await dispatch(key,payload)
   if(reply.status==='missing')reply={status:'unconfirmed'}
   if(reply.status==='built'){
    try{model=await assemble(key,reply,job.original)}
    catch(e){
     if(e.code||e.message==='checksum')throw e
     reply={status:'failed',reason:'生成文件未通过大小或格式校验，请简化场景后重试。'}
    }
   }
  }catch{reply={status:'unconfirmed'}}
  const next=structuredClone(db)
  const entry=next.ideas.find(i=>i.key===key)
  if(!entry||terminal.includes(entry.reply.status))return entry?.reply
  const place=next.places.find(p=>p.id===entry.project)
  if(reply.status==='built'||reply.status==='review'){
   if(entry.source!==version(place)||entry.revision!==(place.history?.length??0)){
    reply={status:'conflict',reason:'生成期间沙盘已更新，原版未被覆盖。请基于最新版本重试。',asset:model?.asset}
   }else if(reply.status==='review'){
    const patch=reply.patch
    for(const part of Object.values(patch.changes))part.color=part.color.toLowerCase()
    if(place.id!=='minhang'||!valid(patch)||patch.base!==next.versions.at(-1).id)reply={status:'failed'}
    else{
     const id=next.proposals.length+1
     next.proposals.push({...patch,id,author:entry.author,state:'open'})
     reply={status:'review',reason:reply.reason,proposal:id}
    }
   }else if((place.id==='minhang'&&!entry.anchor)||model.asset===place.asset){
    reply={status:'failed',reason:'没有产生有效的几何或材质变化。'}
   }else{
    remember(place)
    const previous=place.asset
    Object.assign(place,model,{anchor:entry.anchor})
    reply={status:'built',asset:model.asset,previous,reason:reply.reason}
   }
  }
  entry.reply=reply
  if(terminal.includes(reply.status))delete entry.payload
  save(next)
  return reply
 }
 function advance(key,submit=false){
  if(!pending.has(key))pending.set(key,processJob(key,submit).finally(()=>pending.delete(key)))
  return pending.get(key)
 }
 let ticks=0
 const timer=setInterval(()=>{
  ticks++
  if(ticks%300===0)video.clean()
  for(const i of db?.ideas??[]){
   if(!i.payload||!i.key||terminal.includes(i.reply.status))continue
   if(['deferred','unconfirmed'].includes(i.reply.status)&&ticks%10)continue
   advance(i.key).catch(()=>{})
  }
 },12000)
 timer.unref()
 const server=createServer(async(req,res)=>{
  try{
   const origin='http://'+req.headers.host
   check(['127.0.0.1','localhost'].includes(new URL(origin).hostname),'仅限本机',403)
   const path=new URL(req.url,origin).pathname
   const send=(type,data)=>{
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    res.end(data)
   }
   const json=obj=>send('application/json',JSON.stringify(obj))
   if(req.method==='GET'){
    if(path==='/api/versions'){
     const id=new URL(req.url,origin).searchParams.get('place')
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     const place=db?.places.find(p=>p.id===id)
     check(place&&token,'请刷新工作台',403)
     res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
     const push=(type,value)=>res.write('event: '+type+'\ndata: '+JSON.stringify(value)+'\n\n')
     let previous
     const notify=()=>{
      const p=db.places.find(o=>o.id===id)
      const state=[p.asset,p.history?.length??0,id==='minhang'?db.versions.at(-1)?.id:0]
      const stamp=JSON.stringify(state)
      if(stamp!==previous){previous=stamp;push('local',state)}
     }
     listeners.add(notify);notify()
     const keep=setInterval(()=>res.write(': keepalive\n\n'),20000)
     const onRemote=value=>push('candidate',value)
     if(id===pilot&&place.owner===hash(token)){
      owners.add(onRemote)
      if(latest)onRemote(latest)
      if(!disconnect)disconnect=watchRestoration(value=>{
       latest=value
       for(const fn of owners)fn(value)
      })
     }
     res.on('close',()=>{
      listeners.delete(notify);owners.delete(onRemote);clearInterval(keep)
      if(!owners.size&&disconnect){disconnect();disconnect=null;latest=null}
     })
     return
    }
    if(path==='/xuedao')return send('text/html; charset=utf-8',readFileSync(templates+'/trial.html'))
    if(path==='/earth.jpg')return send('image/jpeg',readFileSync('studio/earth.jpg'))
    if(path==='/earth')return send('text/html; charset=utf-8',readFileSync(templates+'/earth.html'))
    if(path==='/api/geocode'||path==='/api/tile'){
     const q=new URL(req.url,origin).searchParams
     check(req.headers['x-reworld-map']==='1','请从地球选点页面访问',403)
     try{
      if(path.endsWith('geocode'))return json(await searchLocation(q.get('q')?.trim()))
      return send('application/octet-stream',await mapTile(Number(q.get('x')),Number(q.get('y')),Number(q.get('z')??14)))
     }catch{reject('地图数据暂时不可用，请稍后重试',502)}
    }
    if(path==='/')return send('text/html; charset=utf-8',readFileSync(templates+'/index.html'))
    if(path==='/sample.glb')return send('model/gltf-binary',readFileSync('studio/xuhui.glb'))
    if(/^\/(lakeside\.glb\.gz|districts\.glb\.gz|trees\.json|highland\.glb\.gz|pavers(-normal)?\.jpg)$/.test(path))
     return send(path.endsWith('.jpg')?'image/jpeg':'application/octet-stream',readFileSync('public'+path))
    if(/^\/assets\/[a-f0-9]{64}$/.test(path)){
     const target=path.slice(8)
     const manifest=existsSync('model/assets.json')?JSON.parse(readFileSync('model/assets.json','utf8')):{}
     const entry=Object.entries(manifest).find(([,meta])=>meta?.sha256===target)
     const file=entry&&/^(public|studio)\/[a-zA-Z0-9._-]+$/.test(entry[0])?resolve(entry[0]):null
     check(file&&existsSync(file),'找不到资源',404)
     return send('application/octet-stream',readFileSync(file))
    }
    if(/^\/models\/[a-f0-9]{64}\.glb$/.test(path))return send('model/gltf-binary',readFileSync(resolve(dir,path.slice(8))))
    if(/^\/api\/photo\/\d+$/.test(path)){
     const p=db?.proposals.find(p=>p.id===Number(path.split('/').pop()))
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     check((p?.photo||p?.attachment)&&token&&[db.places[0].owner,p.author].includes(hash(token)),'无权查看这张照片',403)
     return send('image/jpeg',readFileSync(resolve(dir,'photo-'+p.id+'.jpg')))
    }
    if(/^\/api\/reference\/\d+$/.test(path)){
     const idea=db?.ideas?.find(i=>i.id===Number(path.split('/').pop()))
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     const owner=db?.places.find(p=>p.id===idea?.project)?.owner
     check(token&&idea?.image&&[owner,idea.author].includes(hash(token)),'无权查看参考照片',403)
     return send('image/jpeg',readFileSync(resolve(dir,'idea-'+idea.id+'.jpg')))
    }
    if(path==='/api/trial-photo'){
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     check(token,'denied',403)
     const image=trial(hash(token),db?.places.find(p=>p.id===pilot),{action:'photo',id:Number(new URL(req.url,origin).searchParams.get('id'))})
     return send('image/jpeg',Buffer.from(image.split(',')[1],'base64'))
    }
    if(path==='/api/video/list'){
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     if(!token)return json([])
     const me=hash(token)
     return json(video.list({me,owner:Boolean(db&&db.places[0].owner===me),authenticated:true},new URL(req.url,origin).searchParams.get('site')))
    }
    if(path==='/api/video/frame'){
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     check(token,'denied',403)
     const me=hash(token)
     return send('image/jpeg',video.frame({me,owner:Boolean(db&&db.places[0].owner===me),authenticated:true},new URL(req.url,origin).searchParams))
    }
    if(path==='/api/video/dense-frame'){
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     check(token,'denied',403)
     const me=hash(token)
     return send('image/jpeg',video.denseFrame({me,owner:Boolean(db&&db.places[0].owner===me),authenticated:true},new URL(req.url,origin).searchParams))
    }
    if(path==='/api/video/file'){
     const token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     check(token,'denied',403)
     const me=hash(token)
     return video.serveFile({me,owner:Boolean(db&&db.places[0].owner===me),authenticated:true},new URL(req.url,origin).searchParams,req,res)
    }
    if(path==='/api/state'){
     let token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
     if(!token){
      token=randomBytes(24).toString('hex')
      res.setHeader('Set-Cookie','rw='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000')
     }
     const me=hash(token)
     if(!db){
      const places=[{id:'minhang',name:'闵行校区',lat:31.026,lon:121.435,owner:me}]
      if(withSample){
       const buf=readFileSync('studio/xuhui.glb')
       validateModel(buf)
       const asset=hash(buf)
       writeFileSync(resolve(dir,asset+'.glb'),buf)
       places.push({id:'xuhui',name:'徐汇校区 · 校门示意',lat:31.202,lon:121.432,owner:'sample',asset})
      }
      save({places,versions:[{id:1,parent:0,author:me,parts:initial,note:'初始沙盘'}],proposals:[]})
     }
     return json(catalog(me))
    }
    if(path==='/api/download'){
     const id=Number(new URL(req.url,origin).searchParams.get('v'))
     const revision=db?.versions.find(v=>v.id===id)
     check(revision,'找不到该版本',404)
     res.setHeader('Content-Disposition','attachment; filename="Minhang-v'+id+'.html"')
     return send('text/html; charset=utf-8',readFileSync(templates+'/offline.html','utf8').replace('<!--REVISION-->',()=>'<script type="application/json" id="revision">'+JSON.stringify({id,parts:revision.parts})+'</script>'))
    }
    reject('找不到资源',404)
   }
   const isVideo=['/api/video/init','/api/video/chunk','/api/video/complete','/api/video/withdraw','/api/video/moderate'].includes(path)
   check(req.method==='POST'&&req.headers.origin===origin&&(db||isVideo),'请重新打开工作台',403)
   let token=req.headers.cookie?.match(/(?:^|; )rw=([a-f0-9]{48})(?:;|$)/)?.[1]
   if(path==='/api/video/init'&&!token){
    token=randomBytes(24).toString('hex')
    res.setHeader('Set-Cookie','rw='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000')
   }
   check(token,'缺少本地身份',403)
   const me=hash(token)
   const videoCtx={me,owner:Boolean(db&&db.places[0].owner===me),authenticated:true}
   if(path==='/api/video/chunk'){
    const result=await video.chunk(videoCtx,new URL(req.url,origin).searchParams,req.headers,req)
    if(result.conflict){
     res.writeHead(409,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
     return res.end(JSON.stringify({uploadedBytes:result.uploadedBytes}))
    }
    return json(result)
   }
   const buffers=[]
   let size=0
   const limit=path==='/api/video/init'?32768:path==='/api/video/complete'?2*1024*1024:(path==='/api/video/withdraw'||path==='/api/video/moderate')?8192:(path==='/api/create'||path==='/api/attach')?12*1024*1024:(path==='/api/trial'||path==='/api/propose'||path==='/api/ideas')?2*1024*1024:8192
   for await(const data of req){
    size+=data.length
    check(size<=limit,'文件过大',413)
    buffers.push(data)
   }
   const buf=Buffer.concat(buffers)
   if(path==='/api/video/init')return json(video.init(videoCtx,JSON.parse(buf.toString())))
   if(path==='/api/video/complete')return json(await video.complete(videoCtx,JSON.parse(buf.toString())))
   if(path==='/api/video/withdraw')return json(video.withdraw(videoCtx,JSON.parse(buf.toString())))
   if(path==='/api/video/moderate')return json(video.moderate(videoCtx,JSON.parse(buf.toString())))
   if(path==='/api/trial')return json(trial(me,db.places.find(p=>p.id===pilot),JSON.parse(buf.toString())))
   const next=structuredClone(db)
   if(path==='/api/create'||path==='/api/attach'||path==='/api/draft'){
    const q=new URL(req.url,origin).searchParams
    let place
    if(path==='/api/attach'){
     place=next.places.find(p=>p.id===q.get('id'))
     check(place&&place.owner===me,'仅创建者可添加模型',403)
     check(place.id!=='minhang'&&!place.asset,'沙盘已有模型，请刷新页面',409)
    }else{
     const name=q.get('name')?.trim(),lat=Number(q.get('lat')),lon=Number(q.get('lon'))
     check(name&&name.length<=40&&q.get('lat')?.trim()&&q.get('lon')?.trim()&&Math.abs(lat)<=90&&Math.abs(lon)<=180,'请核对项目名和经纬度')
     place={id:randomBytes(10).toString('hex'),name,lat,lon,owner:me}
     if(path==='/api/create'&&q.get('source')==='osm'){
      const count=Number(q.get('count'))
      check(Number.isSafeInteger(count)&&count>=0&&count<=500,'建筑数量无效')
      place.geo={count,created:new Date().toISOString().slice(0,10)}
     }
     next.places.push(place)
    }
    if(path!=='/api/draft'){
     validateModel(buf)
     place.asset=hash(buf)
     writeFileSync(resolve(dir,place.asset+'.glb'),buf)
    }
    save(next);return json({id:place.id})
   }
   const data=JSON.parse(buf.toString())
   const {versions,proposals}=next
   const head=versions.at(-1)
   if(path==='/api/restoration'){
    check(db.places.some(p=>p.id===pilot&&p.owner===me),'仅学道街创建者能同步后台复原版本',403)
    return json(await candidate(data.version))
   }
   if(path==='/api/model'){
    const place=db.places.find(p=>p.id===data.project)
    check(place&&(place.owner===me||db.places[0].owner===me),'仅创建者或本机维护者可发送，请先保存建议',403)
    const entry=db.ideas?.find(i=>i.project===place.id&&i.id===data.id&&i.author===me)
    check(entry,'只能发送自己的要求',403)
    if(data.stop===true){
     check(entry.key&&entry.reply&&!terminal.includes(entry.reply.status),'任务已结束，请刷新对话',409)
     const key=entry.key
     entry.reply={status:'stopped'}
     delete entry.payload
     save(db)
     try{await dispatch(key,null,'stop')}
     catch{return json({status:'stopped',reason:'本机已停止接收结果，未确认远端是否已停止。'})}
     return json({status:'stopped'})
    }
    const submit=data.send===true&&(!entry.key||['stopped','failed','conflict'].includes(entry.reply?.status))
    if(submit){
     check(!data.build||place.owner===me||place.owner==='sample','只有创建者可改动这个模型',403)
     check(!db.ideas.some(i=>i.project===place.id&&i.payload&&!terminal.includes(i.reply?.status)&&i.reply?.status!=='unconfirmed'),'已有任务在处理，请等完成后再发送',409)
     if(data.anchor!==undefined){
      check(place.id==='minhang'&&validSpot({kind:'site',point:data.anchor})&&entry.text.length<=850,'请重新选点，说明限 850 字')
      entry.anchor=data.anchor.map(n=>Number(n.toFixed(3)))
     }
     entry.source=version(place)
     entry.revision=place.history?.length??0
     entry.original=place.recipe?place.recipe.base:place.asset
     entry.build=!!data.build
     entry.payload=entry.build?input(place,{...entry,version:entry.source},head):{kind:'request',note:entry.text,place:place.name,lat:place.lat,lon:place.lon,version:entry.version}
     if(entry.thread){
      const context=db.ideas.filter(i=>i.project===entry.project&&i.author===me&&i.thread===entry.thread&&i.id<entry.id&&['answered','built','needs_evidence','review'].includes(i.reply?.status))
       .slice(-6).map(i=>({user:i.text,assistant:(i.reply.reason||'').slice(0,1000)}))
      if(context.length)entry.payload.context=context
     }
     entry.key='studio-'+randomBytes(16).toString('hex')
     entry.reply={status:'sending'}
     save(db)
    }
    check(entry.key,'请先发送要求')
    if(terminal.includes(entry.reply.status))return json(entry.reply)
    return json(await advance(entry.key,submit||!!(data.send&&entry.payload&&entry.reply.status==='unconfirmed')))
   }
   if(path==='/api/rollback'){
    const place=next.places.find(p=>p.id===data.project)
    check(place&&(place.owner===me||place.owner==='sample'&&me===next.places[0].owner),'只有创建者可回退',403)
    check(place.asset===data.asset&&place.history?.length===data.revision&&place.history.length,'版本已变化，请重新打开',409)
    const previous=place.history.at(-1)
    remember(place)
    place.asset=previous.asset
    place.recipe=previous.recipe
    place.anchor=previous.anchor
    save(next)
    return json({ok:true})
   }
   if(path==='/api/ideas'){
    const place=next.places.find(p=>p.id===data.project)
    check(place,'沙盘不存在',404)
    const entries=next.ideas??=[]
    if(data.text!==undefined){
     check(typeof data.text==='string'&&data.text.trim()&&data.text.length<=1000,'请填写 1 至 1000 字的建议')
     const currentVersion=version(place)
     const id=entries.length+1
     if(data.thread!==undefined)check(typeof data.thread==='string'&&/^[a-z0-9-]{1,64}$/.test(data.thread),'对话标识无效')
     if(data.image){
      check(typeof data.image==='string','照片格式无效')
      const photo=Buffer.from(data.image,'base64')
      check(photo.length>128&&photo.length<=1500000&&photo.readUInt16BE(0)===0xffd8&&photo.readUInt16BE(photo.length-2)===0xffd9,'请选择 1.5 MB 内的 JPEG')
      writeFileSync(resolve(dir,'idea-'+id+'.jpg'),photo,{mode:0o600})
     }
     entries.push({id,project:place.id,author:me,text:data.text.trim(),version:currentVersion,thread:data.thread,image:!!data.image,created:Date.now()})
     save(next)
    }
    return json(entries.filter(i=>i.project===place.id&&(i.author===me||place.owner===me)).map(({id,text,version,reply,author,build,thread,image,created})=>({id,text,version,reply,build,thread,image,created,own:author===me})))
   }
   campusAction(next,me,path,data,dir,check)
   save(next);json(catalog(me))
  }catch(err){
   res.writeHead(err.status||400,{'Content-Type':'text/plain; charset=utf-8'})
   res.end(err.status?err.message:'无法读取数据，请检查文件或重试')
  }
 })
 server.on('close',()=>clearInterval(timer))
 return server
}
if(process.argv[1]===resolve('studio/server.mjs')){
 const port=Number(process.env.PORT||5188)
 serve('output/reworld/data',true).listen(port,'127.0.0.1',()=>console.log('ReWorld  http://127.0.0.1:'+port+'/'))
}
