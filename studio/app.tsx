import {ModeButton,ScenePanel,SceneHeading,SceneView,useSceneMode,type SceneMode} from './SceneView'
import type {Navigation} from './orbitView'
import {useSceneTaps} from './useSceneTaps'
import {Contributors} from './Contributors'
import {Nickname} from './Nickname'
import {PublicActions} from './PublicActions'
import {site} from './trial'
import {useLanguage} from './Language'
import {locale,setLocale,tr} from './locale'
import {type Explore,type Hooks,initialGrid} from './explore'
import {Frontier} from './Frontier'
import {Restoration,type Report} from './Restoration'
import type {Walker} from './walk'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Ideas} from './Ideas'
import {labels,shortcuts,type Spot,type Kind} from '../src/locations'
import {Dictate,Voice} from './Voice'
import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {init} from '../src/scene'
import {changeSet,review,type Choices,fields,ids,valid,type Catalog,type Parts,type Patch,type Place,type Proposal,type Revision} from '../src/parts'
import {download,glb,inspect,type Pose} from './viewer'
import {Review,exercise} from './Review'
import {Photo,Sample} from './Photo'
import './studio.css'
import {useCampusTour} from '../src/CampusTour'

const community=document.documentElement.dataset.community==='true'
const snapshot=document.getElementById('revision')
const offline=!!snapshot
const local:Revision|undefined=snapshot?JSON.parse(snapshot.textContent!):undefined
async function request(path:string,body?:BodyInit){
 const res=await fetch('/api/'+(community&&path==='state'?'campus/state':path),body?{method:'POST',body}:undefined)
 if(!res.ok){
  const msg=await res.text()
  throw Object.assign(Error(res.status===429?tr('请稍后再试'):res.status===403?tr('请检查邀请码或权限'):msg),{status:res.status})
 }
 return res.json()
}
const issue=(e:unknown)=>e instanceof Error?e.message:tr("操作未完成")
const href=(id:string)=>'?place='+encodeURIComponent(id)
const campus=community?'minhang':new URLSearchParams(location.search).get('place')||'minhang'
function Preview({data,match=false,walk,change,hooks,nav,ready}:{nav?:{current?:Navigation},ready?:(ok:boolean)=>void,hooks?:Hooks,data:ArrayBuffer,match?:boolean,walk?:{current?:Walker},change?:(on:boolean)=>void}){
 const pose=useRef<Pose>()
 const canvas=useRef<HTMLCanvasElement>(null)
 const [error,show]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  show('');ready?.(false)
  let dispose:(()=>void)|undefined
  inspect(canvas.current!,data,match?pose:undefined,walk,change,hooks,nav,controller.signal).then(fn=>{
   if(controller.signal.aborted)fn()
   else{dispose=fn;ready?.(true)}
  }).catch(e=>{if(!controller.signal.aborted)show(issue(e))})
  return ()=>{controller.abort();dispose?.()}
 },[data])
 const {handlers,cancel}=useSceneTaps(()=>{},(x,y)=>nav?.current?.zoomAt(x,y))
 useEffect(()=>cancel,[cancel,data])
 return <>{error&&<p className="loading" role="alert">{error}</p>}<canvas {...(nav?handlers:{})} ref={canvas} aria-label={tr("独立项目预览")}/></>
}
function NewPlace({close,places}:{close:()=>void,places:Place[]}){
 const [source,locate]=useState('xuhui'),[finding,search]=useState(false),[locationError,warn]=useState('')
 const [accuracy,precision]=useState(0)
 function useLocation(){
  if(!navigator.geolocation){warn(tr("此浏览器不支持定位，请选择已有地点或手动填写。"));return}
  search(true);warn('')
  navigator.geolocation.getCurrentPosition(({coords})=>{
   setLat(coords.latitude.toFixed(5));setLon(coords.longitude.toFixed(5))
   precision(Math.ceil(coords.accuracy));locate('device');search(false)
  },()=>{search(false);warn(tr("未能定位，原有地点已保留。请允许浏览器定位，或直接选择已有地点。"))},
  {timeout:10000,maximumAge:30000,enableHighAccuracy:true})
 }
 const known=[{id:'xuhui',name:tr("徐汇校区（示例）"),lat:31.202,lon:121.432},...places.filter(p=>p.id!=='xuhui')]
 const [name,title]=useState(''),[lat,setLat]=useState('31.202'),[lon,setLon]=useState('121.432')
 const [model,setModel]=useState<ArrayBuffer>(),[error,show]=useState(''),[busy,wait]=useState(false)
 const invalid=!lat.trim()||!(Math.abs(+lat)<=90)?tr("纬度应在 −90 到 90 之间"):!lon.trim()||!(Math.abs(+lon)<=180)?tr("经度应在 −180 到 180 之间"):''
 const autoName=known.find(p=>p.id===source)?.name.replace(tr("（示例）"),'')||(tr("地点")+" "+Number(lat).toFixed(5)+', '+Number(lon).toFixed(5))
 async function sample(){
  wait(true)
  try{
   const res=await fetch('/sample.glb')
   if(!res.ok)throw Error(tr("示例加载失败"))
   setModel(await res.arrayBuffer());show('')
   if(!name.trim()&&source==='xuhui')title(tr("徐汇校区 · 校门示意"))
  }catch(e){show(issue(e))}finally{wait(false)}
 }
 async function publish(){
  if(invalid||busy||finding)return
  wait(true)
  try{
   const {id}=await request((model?'create?':'draft?')+new URLSearchParams({name:name.trim()||autoName,lat,lon}),model??new ArrayBuffer(0))
   location.assign(href(id))
  }catch(e){show(issue(e));wait(false)}
 }
 return <div className="shade"><div className="dialog" role="dialog" aria-label={tr("创建独立沙盘")}>
 <div className="row"><h2>{tr("创建独立沙盘")}</h2><button onClick={close}>{tr("关闭")}</button></div>
 <a className="wideBtn" href="/earth">{tr("搜索地点，在地球上创建街区 →")}</a>
 <div>{tr("沙盘名称（可选）")}<Dictate placeholder={autoName} label={tr("沙盘名称")} value={name} rule={{kind:'text',limit:40}} set={title} disabled={busy}/></div>
 <label>{tr("沙盘地点")}<select className="locations" aria-label={tr("沙盘地点")} value={source} disabled={finding||busy} onChange={e=>{
  const key=e.target.value,p=known.find(place=>place.id===key)
  if(p){setLat(String(p.lat));setLon(String(p.lon))}
  locate(key);warn('')
 }}>
 {known.map(p=><option key={p.id} value={p.id}>{p.id==='minhang'||p.id==='xuhui'?tr(p.name):p.name}</option>)}
 {source==='device'&&<option value="device">{tr("当前设备位置")}</option>}
 <option value="manual">{tr("手动填写经纬度")}</option>
 </select></label>
 {source==='manual'&&<div className="coords"><div>{tr("纬度")}<Dictate label={tr("纬度")} value={lat} rule={{kind:'latitude'}} set={setLat} disabled={busy}/></div>
 <div>{tr("经度")}<Dictate label={tr("经度")} value={lon} rule={{kind:'longitude'}} set={setLon} disabled={busy}/></div></div>}
 <div className="row"><button onClick={useLocation} disabled={finding||busy}>{finding?tr("定位中…"):tr("使用当前位置")}</button>
 <small>{lat}°, {lon}°</small></div>
 {locationError&&<p role="alert">{locationError}</p>}
 <p>{source==='device'?tr("设备报告精度约")+" "+accuracy+" "+tr("米，请核对位置。"):tr("仅在沙盘所在地时使用当前位置。")} {tr("发布后，坐标对沙盘访客可见，仅作地点标记。")}</p>
 <div className="row"><button disabled={busy} onClick={sample}>{tr("使用徐汇示例")}</button>
 <label className="file">{tr("导入 GLB")}<input type="file" accept=".glb" disabled={busy} onChange={async e=>{
 const file=e.target.files?.[0];if(!file)return
 e.target.value='';setModel(undefined)
 if(file.size>12582912){show(tr("文件超过 12 MB"));return}
 wait(true)
 try{
  const data=await file.arrayBuffer()
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,new DataView(data).getUint32(12,true))))
  if(doc.images?.length||doc.buffers?.some((b:{uri:string})=>b.uri)||doc.extensionsUsed?.length||doc.animations?.length)throw Error()
  setModel(data);show('')
 }catch{setModel(undefined);show(tr("请选择自包含、无贴图的静态 GLB"))}finally{wait(false)}
 }}/></label></div>
 {model?<><div className="thumb"><Preview data={model}/></div><button disabled={busy} onClick={()=>{setModel(undefined);show('')}}>{tr("移除模型")}</button></>:<p>{tr("选好地点即可创建本机草稿，之后可补充 12 MB 以内的无贴图静态 GLB。建好草稿后，描述布局即可生成待核实的三维模型。")}</p>}
 {error&&<p role="alert">{error}</p>}
 {invalid&&<p role="alert">{invalid}</p>}
 <button className="primary" disabled={busy||finding||!!invalid} onClick={publish}>{busy?tr("处理中…"):finding?tr("定位中…"):model?tr("发布到本机"):tr("创建本机草稿")}</button>
 </div></div>
}
function Draft({place,owner,ask,browsing}:{browsing:boolean,place:Place,owner:boolean,ask:()=>void}){
 const [busy,wait]=useState(false),[error,warn]=useState('')
 async function attach(file:File){
  if(file.size>12582912){warn(tr("文件超过 12 MB"));return}
  wait(true);warn('')
  try{
   await request('attach?id='+encodeURIComponent(place.id),file)
   location.reload()
  }catch(e){warn(issue(e));wait(false)}
 }
 return <main className="remote draft"><section className="dialog">
 <small>{tr("本机草稿")}</small><h2>{place.name}</h2>
 <strong>{tr("纬度")} {place.lat}{tr("°　经度")} {place.lon}°</strong>
 <p>{browsing?tr(owner?"还没有三维模型。点击「参与共建」描述场景或上传模型。":"等待创建者添加模型。"):tr("地点已保存。描述建筑、道路和周边布局，后台会生成可旋转、可下载的三维初稿。仅凭坐标无法还原现场。")}</p>
 {!browsing&&<>
 {owner&&<button className="primary" onClick={ask}>{tr("向后台模型提要求")}</button>}
 {owner?<><label className="file">{busy?tr("正在添加…"):tr("添加模型（GLB）")}<input type="file" accept=".glb" disabled={busy} onChange={e=>{
  const file=e.target.files?.[0];e.target.value='';if(file)attach(file)
 }}/></label><p>{tr("请选择有权分享的无贴图静态 GLB，最大 12 MB。")}</p></>:<p>{tr("等待创建者添加模型。")}</p>}
 {error&&<p role="alert">{error}</p>}
 </>}
 </section></main>
}
function Independent({place:latest,owner,candidate,ask,mode}:{mode:SceneMode,ask:()=>void,place:Place,owner:boolean,candidate?:Report}){
 const [place,display]=useState(latest)
 const [latestRound,unseen]=useState('')
 const [notice,announce]=useState(''),[next,pending]=useState<Report>()
 const auto=useRef(true),last=useRef('')

 const [data,setData]=useState<ArrayBuffer>(),[error,show]=useState(''),[prior,compare]=useState(false)
 const nav=useRef<Navigation>()
 const [ready,init]=useState(false)
 const walk=useRef<Walker>(),[walking,setWalking]=useState(false)
 const [preview,setPreview]=useState<string>()
 const grid=useRef<Explore>(),[area,report]=useState(initialGrid)
 const blocked=walking||prior||!auto.current||!!area.loading
 useEffect(()=>{
  if(latest.asset===place.asset&&latest.revision===place.revision)return
  if(blocked)return
  display(latest);setPreview(undefined);announce(tr("已切换到新版沙盘"))
 },[latest,blocked,place])
 useEffect(()=>{
  if(!candidate||mode.browsing)return
  if(candidate.versions?.[0]&&candidate.versions[0]!==latestRound){
   if(latestRound)announce(tr("新试验版")+" "+candidate.versions[0]+" "+tr("已就绪，可在复原进度中查看"))
   unseen(candidate.versions[0])
  }
  if(candidate.hash===last.current)return
  last.current=candidate.hash
  if(sessionStorage.getItem('rw.seen.'+place.id)===candidate.hash)return
  if(blocked||place.asset!==candidate.original){pending(candidate);return}
  sessionStorage.setItem('rw.seen.'+place.id,candidate.hash)
  setPreview(candidate.hash);announce(tr("已载入复原候选")+" "+candidate.version+" "+tr("· 待核实"))
 },[candidate,blocked,place,mode.browsing])
 useEffect(()=>{if(notice){const t=setTimeout(()=>announce(''),5500);return ()=>clearTimeout(t)}},[notice])
 const url='/models/'+(mode.browsing?place.asset:preview??(prior?place.previous:place.asset))+'.glb'
 useEffect(()=>{
  let active=true
  show('')
  fetch(url).then(r=>{if(!r.ok)throw Error(tr("模型加载失败"));return r.arrayBuffer()}).then(buf=>{if(active)setData(buf)}).catch(e=>{if(active)show(issue(e))})
  return ()=>{active=false}
 },[url])
 async function undo(){
  if(!confirm(place.previous?tr("恢复上一版？当前模型会保留在历史记录中。"):tr("返回空白草稿？已生成的模型仍可从历次建议下载。")))return
  try{await request('rollback',JSON.stringify({project:place.id,revision:place.revision,asset:place.asset}));location.reload()}catch(e){show(issue(e))}
 }
 return <>
 <SceneView className="remote" panel="modelPanel" mode={mode}
  ready={ready} overview={()=>nav.current?.overview()} walking={walking} movement={place.geo?()=>walk.current:undefined}>
  {(!mode.browsing||!next)&&(notice||next||latest.asset!==place.asset)&&<div className="versionNotice" aria-live="polite">{next?tr("有新的复原候选")+" "+next.version:latest.asset!==place.asset?tr("新版已就绪"):notice}
  {(next||latest.asset!==place.asset)&&<button onClick={()=>{
   walk.current?.stop();compare(false);auto.current=true;display(latest);setPreview(next?.hash)
   if(next)sessionStorage.setItem('rw.seen.'+place.id,next.hash)
   pending(undefined);announce(tr("已载入新版本"))
  }}>{tr("立即查看")}</button>}</div>}
  {data&&<Preview data={data} match nav={nav} ready={init} hooks={place.geo?{place,api:grid,update:report,start:[area.x,area.z]}:undefined} walk={place.geo?walk:undefined} change={setWalking}/>}
 {place.geo&&<Frontier area={area} walking={walking} visit={(x,z)=>grid.current?.visit(x,z)}/>}
 {place.geo&&<a className="osmCredit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenFreeMap © OpenMapTiles · © OpenStreetMap · ODbL</a>}
 {error&&<p className="loading" role="alert">{error}</p>}
 </SceneView>
 <ScenePanel mode={mode} id="modelPanel">
 <SceneHeading context={<>{tr("纬度")} {+place.lat.toFixed(6)}° · {tr("经度")} {+place.lon.toFixed(6)}°</>}
  title={place.id==='xuhui'?tr(place.name):place.name}
  version={preview?tr("复原对照 · 待核实"):prior?tr("上一版"):place.revision!=null?'v'+place.revision:null}/>
 <nav><button onClick={ask}>{tr("随手纠错")}</button>
 {place.id===site&&<a href="/xuedao">{tr('共建入口')}</a>}</nav>
 <p>{tr("拖动旋转，双击靠近，滚轮或双指缩放。")}</p>
 <h3>{tr("版本")}</h3>
 <p>{preview?tr("复原对照 · 待核实"):prior?tr("上一版"):place.generated?tr("AI 建模 · 待核实"):place.geo?place.geo.count+" "+tr("个建筑轮廓 · 估算外观"):tr("独立 GLB")}</p>
 {walking&&<p>{tr("拖动看向四周 · WASD 移动 · Shift 加速")}</p>}
 <div className="modelActions">
 {!walking&&place.restoring&&<Restoration report={candidate} compare={v=>{auto.current=!v;setPreview(v);if(v===next?.hash)pending(undefined)}} preview={preview}/>}
 {!walking&&!preview&&place.previous&&<button onClick={()=>compare(!prior)}>{prior?tr("查看新版"):tr("对比上一版")}</button>}
 <a href={url} download={place.name+'.glb'}>{place.generated||prior||preview?tr("下载 GLB ↓"):tr("下载原始 GLB ↓")}</a>
 {!walking&&!preview&&owner&&!!place.revision&&<button onClick={undo}>{place.previous?tr("恢复上一版"):tr("退回草稿")}</button>}
 </div></ScenePanel>
 </>
}
function Workbench({catalog,update,askAt,mode}:{mode:SceneMode,askAt:(point:Spot["point"])=>void,catalog:Catalog,update:(data:Catalog)=>void}){
 const {browsing,join,panelHidden}=mode
 const head=catalog.versions[catalog.versions.length-1]
 const owner=!offline&&catalog.me===catalog.places[0].owner
 const scene=useRef<Awaited<ReturnType<typeof init>>>()
 const canvas=useRef<HTMLCanvasElement>(null)
 const [nickname,setNickname]=useState('')
 const [ready,setReady]=useState(false),[message,notify]=useState(''),[note,setNote]=useState('')
 const practice=!offline&&location.hash==='#practice'
 const [demo,tryDemo]=useState(practice),[done,finishDemo]=useState(false)
 const [choices,setChoices]=useState<Choices>({})
 const [adapt,adjust]=useState<Partial<Parts>>({})
 const [photoView,previewPhoto]=useState(head.parts)
 useEffect(()=>{
  const id=Number(new URLSearchParams(location.search).get('review'))
  const p=catalog.proposals.find(v=>v.id===id&&!v.withdrawn&&(v.state==='open'||community&&v.author===catalog.me))
  if(ready&&p){open('审核');inspectProposal(p)}
 },[ready])
 const campusPlace=catalog.places[0]
 const [hidden,hide]=useState(false)
 const toggleLayer=useRef<(visible:boolean)=>void>()
 useEffect(()=>{
  if(!ready||!campusPlace.asset)return
  new GLTFLoader().loadAsync('/models/'+campusPlace.asset+'.glb').then(({scene:layer})=>{
   toggleLayer.current=scene.current?.overlay(layer)
   if(campusPlace.anchor&&!location.search.includes('review='))scene.current?.locate({point:campusPlace.anchor,kind:'site'})
  }).catch(()=>notify(tr("增建模型加载失败，请刷新重试")))
 },[ready,campusPlace.asset])
 async function undoLayer(){
  if(!confirm(tr("恢复上一个增建版本？原校园模型不受影响。")))return
  try{await request('rollback',JSON.stringify({project:'minhang',revision:campusPlace.revision,asset:campusPlace.asset}));location.reload()}catch(e){notify(issue(e))}
 }
 const [undo,setUndo]=useState<number>()
 const requested=new URLSearchParams(location.search).get('spot') as Kind|null
 const shared=community&&requested&&Object.hasOwn(shortcuts,requested)?requested:undefined
 const gateStart=offline||practice||location.hash==='#photo'
 const tour=useCampusTour(scene,browsing,shared?shortcuts[shared]!:gateStart?11:5)
 const [spot,setSpot]=useState<Spot|undefined>(gateStart?{kind:'gate',point:[-12,5,258]}:undefined)
 const [part,setPart]=useState<'arch'|'plaque'>('arch')
 const marker=useRef<HTMLDivElement>(null),unsaved=useRef(false)
 const [panel,open]=useState(practice?'审核':offline?'编辑':'照片'),[base,setBase]=useState(head),[draft,setDraft]=useState(head.parts)
 const [proposal,pick]=useState<Proposal>(),[past,select]=useState<Revision>(),[original,compare]=useState(false)
 const [busy,wait]=useState(false)
 const {handlers,cancel:cancelTap}=useSceneTaps((x,y)=>{
  if(offline||panelHidden||panel!=='照片'||busy||unsaved.current)return
  const hit=scene.current?.pinpoint(x,y)
  if(hit)target({kind:hit.kind,point:hit.point},hit.part)
  else notify(tr("请点校园内的建筑、树木或地面。"))
 },(x,y)=>scene.current?.zoomAt(x,y))
 useEffect(()=>cancelTap,[cancelTap,panelHidden,panel,busy,spot])
 const pending=catalog.proposals.filter(p=>p.state==='open')
 const archives=catalog.proposals.filter(p=>!p.withdrawn&&p.spot&&p.state==='kept'&&(owner||p.author===catalog.me)).reverse()
 function inspectProposal(p:Proposal){
  resetReview();document.querySelector('aside')?.scrollTo(0,0);pick(p);notify('')
  setSpot(p.spot??{kind:'gate',point:[-12,5,258]})
  if(p.spot)scene.current?.locate(p.spot);else scene.current?.go(11)
 }
 const active=demo?exercise.proposal:proposal
 const current=demo?exercise.head:head.parts
 const reference=active&&(demo?exercise.base:catalog.versions[active.base-1].parts)
 const photoOnly=proposal?.photo&&!Object.keys(proposal.changes).length?proposal.photo:undefined
 const result=active&&reference?review(reference,current,photoOnly?adapt:active.changes,choices):null
 const selected=result?.parts??past?.parts??(panel==='照片'?photoView:draft)
 const visible=original?panel==='编辑'?base.parts:current:selected
 const changes=changeSet(base.parts,draft)
 const dirty=Object.keys(changes).length>0
 const preview=panel==='编辑'||panel==='照片'||active||past
 function resetReview(){
  tryDemo(false);finishDemo(false);setChoices({});adjust({});pick(undefined);compare(false)
 }
 function choose(values:Choices){setChoices(values);compare(false)}
 function edit(id:'arch'|'plaque',props:Partial<Parts['arch']>){
  compare(false);setDraft({...draft,[id]:{...draft[id],...props}})
 }
 function revise(id:'arch'|'plaque',props:Partial<Parts['arch']>){
  adjust({[id]:{...(adapt[id]??reference![id]),...props}});choose({})
 }
 useEffect(()=>{
  tour.start(canvas.current!,head.parts)
   .then(()=>{
    const api=scene.current!
    if(shared)setSpot({kind:shared,point:api.preset(shortcuts[shared]!)})
    setReady(true)
   }).catch(e=>notify(issue(e)))
 },[])
 useEffect(()=>{if(ready)scene.current?.replaceGate(!browsing&&preview?visible:head.parts)},[ready,browsing,original,panel,draft,proposal,past,head,choices,adapt,demo,photoView])
 const showing=browsing?undefined:active?active.spot:panel==='照片'?spot:undefined
 useEffect(()=>{if(ready)scene.current?.mark(marker.current,showing)},[ready,showing])
 function leave(){
  if(unsaved.current&&!confirm(tr("离开会清除未提交的照片和说明，继续吗？")))return false
  unsaved.current=false
  return true
 }
 function target(next?:Spot,initial:'arch'|'plaque'='arch'){
  if(busy||!leave())return false
  setSpot(next);setPart(initial);previewPhoto(head.parts);tab('照片')
  return true
 }
 function visit(kind?:Kind){
  const api=scene.current
  if(!api)return
  const index=kind?shortcuts[kind]!:5
  cancelTap()
  if(offline||panelHidden){api.go(index);return}
  if(target(kind?{kind,point:kind==='lake'?[0,.08,0]:api.preset(index)}:undefined))api.go(index)
 }
 function tab(name:string){document.querySelector('aside')?.scrollTo(0,0);resetReview();select(undefined);open(name);notify('');setUndo(undefined)}
 async function refresh(name:string){
  if(!leave())return
  try{
   const data:Catalog=await request('state')
   const latest=data.versions.at(-1)!
   update(data);tab(name)
   if(!dirty){setBase(latest);setDraft(latest.parts)}
   previewPhoto(latest.parts)
   if(name==='编辑'||name==='版本'){scene.current?.go(11);setSpot({kind:'gate',point:[-12,5,258]})}
  }catch(e){notify(issue(e))}
 }
 async function action(path:string,body:object,result:string){
  wait(true)
  try{
   const next:Catalog=await request(path,JSON.stringify(body))
   update(next)
   if(!dirty||(path==='propose'&&panel==='编辑')){
    setBase(next.versions.at(-1)!);setDraft(next.versions.at(-1)!.parts);setNote('')
   }
   unsaved.current=false
   if(path==='propose')setNickname('')
   tab(path==='withdraw'||path==='propose'||proposal?.spot?'审核':'版本');notify(result)
   if(path==='merge'&&next.versions.length>catalog.versions.length)setUndo(head.id)
  }catch(e){
   if(e instanceof Error&&'status' in e&&e.status===409&&proposal){
    try{
     const fresh:Catalog=await request('state')
     update(fresh);resetReview();pick(fresh.proposals.find(p=>p.id===proposal.id&&p.state==='open'))
     notify(tr("沙盘刚有更新，请核对现在的画面，再决定是否发布。"))
    }catch{notify(tr("刷新失败，请检查连接并重试。"))}
   }else notify(issue(e))
  }finally{wait(false)}
 }
 const patch={project:'minhang',base:base.id,changes,note}
 async function readPatch(file:File){
  try{
   if(file.size>8192)throw Error()
   const p:Patch&{note?:string}=JSON.parse(await file.text())
   if(!valid(p)||p.base<1||p.base>head.id||typeof p.note!=='string')throw Error()
   const version=catalog.versions[p.base-1]
   setBase(version);setDraft({...version.parts,...p.changes});setNote(p.note);compare(false)
   notify(tr("已载入离线修订，核对后提交"))
  }catch{notify(tr("修订无效或不属于当前版本库"))}
 }
 const author=(id:string)=>id===catalog.me?tr("我"):tr("创作者")+" "+id.slice(0,5)
 return <>
 <SceneView panel="campusPanel" customTour mode={mode} className={browsing?"tourStage":""} ready={ready} overview={()=>visit()}
 shortcuts={(['gate','lake','library'] as const).map(k=>
 <button key={k} disabled={!ready} onClick={()=>visit(k)}>{k==='library'?tr("主馆"):tr(labels[k])}</button>)}>
 <canvas ref={canvas} aria-label={tr("闵行校区")}
 {...handlers} onPointerDown={e=>{if(browsing)tour.dismiss();handlers.onPointerDown(e)}}/>
 {browsing&&<div className="campusTour">
 {tour.controls}
 <button className="joinCampus" disabled={!ready} onClick={()=>{cancelTap();tour.pause();join()}}>{tr('参与共建')}</button>
 </div>}
 <div ref={marker} className="spotPin" hidden/>
 {!browsing&&!ready&&<div className="loading">{message||tr("正在载入校园…")}</div>}
 {!browsing&&active&&<div className="viewTag">{demo?tr("练习 ·"):''}{original?tr("已发布的样子"):result?.changed?tr("修改预览 · 尚未发布"):tr("当前效果")}</div>}
 </SceneView>
 <ScenePanel mode={mode} id="campusPanel">
 <SceneHeading context={<>MINHANG　/　{offline?tr("离线编辑"):owner?tr("维护者"):tr("贡献者")}</>} version={'v'+head.id}
  title={active?tr(labels[active.spot?.kind??'gate']):panel==='审核'?tr("共建建议"):panel==='版本'?tr("思源门版本"):spot?tr(labels[spot.kind]):tr("闵行校区")}/>
 {!offline&&<nav>{['照片',...(spot?.kind==='gate'?['编辑']:[]),'审核','版本'].map(s=><button key={s} disabled={busy} aria-label={s==='审核'?tr(community&&!owner?'我的提案':'审核'):undefined} aria-pressed={s===panel} onClick={()=>{if(s!==panel||s==='审核')refresh(s)}}>{s==='照片'?tr("随手纠错"):s==='编辑'?tr("专业编辑"):tr(community&&!owner&&s==='审核'?'我的提案':s)}{s==='审核'&&pending.length?' · '+pending.length:''}</button>)}</nav>}
 {message&&<p role="status">{message}{undo!==undefined&&<button className="undo" disabled={busy} onClick={()=>action('restore',{id:undo,head:head.id},tr("已撤销，原来的效果已恢复"))}>{tr("撤销这次发布")}</button>}</p>}
 {campusPlace.asset&&<div><small>{tr("AI 增建 · 待核实 · 离线包不含此层")}</small>
 <button onClick={()=>{toggleLayer.current?.(hidden);hide(!hidden)}}>{hidden?tr("显示增建"):tr("隐藏增建")}</button>
 {owner&&<button onClick={undoLayer}>{tr("撤销增建")}</button>}</div>}
 {panel==='照片'&&(!spot?<div className="welcome">
 <h3>{tr("点一下想纠错的地方")}</h3>
 <p>{tr("拖动旋转，双击靠近。选中后拍张照片，或说说哪里和现场不一样。")}</p>
 <small>{tr("也可以直接选地点")}</small>
 {(Object.keys(shortcuts) as Kind[]).map(k=><button className="item" key={k} disabled={!ready} onClick={()=>visit(k)}>{tr(labels[k])} <span>›</span></button>)}
 <p>{tr("离线 HTML 含整座校园，可调整思源门主拱和铭牌。用浏览器打开即可。")}</p>
 </div>:<>
 {community&&Object.hasOwn(shortcuts,spot.kind)&&<button className="textBtn" onClick={async()=>{
  const url=location.origin+'/sjtu?spot='+spot.kind
  try{await navigator.clipboard.writeText(url);notify(tr('共建链接已复制'))}catch{notify(url)}
 }}>{tr('复制共建链接')}</button>}
 <button className="textBtn" onClick={()=>visit()}>{tr("‹ 返回全景重新选点")}</button>
 {owner&&!community&&<button className="primary" onClick={()=>askAt(spot.point)}>{tr("在选点增建或修改模型")}</button>}
 <Photo community={community} key={JSON.stringify(spot)+part} gate={spot.kind==='gate'} initialPart={part} dirty={v=>{unsaved.current=v}} busy={busy} preview={previewPhoto} head={head.parts} onSend={data=>action('propose',{project:'minhang',base:head.id,...('photo' in data&&data.photo?{}:{spot}),...data},'image' in data&&data.image?tr("照片已送达，等待维护者查看。"):tr("说明已送达，等待维护者查看。"))}/>
 </>)}
 {panel==='编辑'&&<>
 {!offline&&<button className="photoStart" onClick={()=>refresh('照片')}>{tr("拍照纠错")}<span>{tr("不懂建模也可以 ›")}</span></button>}
 {ids.map(id=><div className="part" key={id}>
 <div className="row"><strong>{tr(fields[id].label)}</strong><output>{draft[id].width.toFixed(2)} m</output></div>
 <div className="dictate">
 <input aria-label={tr(fields[id].label)} type="range" min={fields[id].min} max={fields[id].max} step=".01" value={draft[id].width}
 onChange={e=>edit(id,{width:+e.target.value})}/>
 <Voice label={tr(fields[id].label)} rule={{kind:'width',...fields[id]}} value={String(draft[id].width)} set={v=>edit(id,{width:+v})}/></div>
 <div className="row"><span>{tr(fields[id].name+"颜色")}</span><div className="dictate">
 <input aria-label={tr(fields[id].name+"颜色")} type="color" value={draft[id].color} onChange={e=>edit(id,{color:e.target.value})}/>
 <Voice label={tr(fields[id].name+"颜色")} rule={{kind:'color'}} value={draft[id].color} set={color=>edit(id,{color})}/></div></div></div>)}
 <Dictate label={tr("修订说明")} placeholder={tr("简述改动，便于维护者审核")} value={note} set={setNote} append rule={{kind:'text',limit:80}} disabled={busy}/>
 <div className="row"><button disabled={!dirty} onClick={()=>compare(!original)}>{original?tr("查看修改"):tr("对照原版")}</button>
 <button onClick={()=>{setBase(head);setDraft(head.parts);setNote('');compare(false);notify('')}}>{tr("重置为最新版")}</button></div>
 {offline?<button className="primary" disabled={!dirty} onClick={()=>download(JSON.stringify(patch),'siyuan-v'+base.id+'.json')}>{tr("保存修改文件")}</button>:
 <><Nickname value={nickname} set={setNickname} disabled={busy}/><button className="primary" disabled={busy||!dirty||!ready} onClick={()=>action('propose',{...patch,nickname},tr("已提交，等待维护者审核"))}>{tr("提交修改建议")}</button>
 <label className="file">{tr("导入离线修改")}<input type="file" accept=".json" onChange={e=>{const file=e.target.files?.[0];if(file)readPatch(file);e.target.value=''}}/></label></>}
 <button className="wideBtn" disabled={!ready} onClick={()=>glb(scene.current!.gate()).catch(e=>notify(issue(e)))}>{tr("导出当前思源门 GLB ↓")}</button>
 <p>{offline?tr("请先保存修改文件，再在本机工作台导入。关闭页面不会自动保存。"):tr("下载的是已发布的整座校园，离线可改主拱和铭牌。")}</p>
 {offline&&<p>{tr("汽车作者 RBLXSupercars · 转载 brandonleong28 ·")}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> {tr("· 已调整尺寸、朝向及材质。")}<a href="https://sketchfab.com/3d-models/2024-tesla-model-3-fd22be415215453693d67e33aa7812d0">{tr("来源")}</a></p>}
 </>}
 {panel==='审核'&&!active&&<>
 <p>{owner?tr("选择一条建议查看现场和改动。确认后大家才会看到。"):tr("你可以预览建议，由维护者决定是否发布。")}</p>
 <div className="row"><button onClick={()=>refresh('审核')}>{tr("刷新建议")}</button>
 <button onClick={()=>{resetReview();tryDemo(true);notify('');scene.current?.go(11)}}>{tr("练习处理分歧")}</button></div>
 {!pending.length&&<p>{tr("没有待审的建议")}</p>}
 {pending.map(p=><button key={p.id} className="item" onClick={()=>inspectProposal(p)}>
 <strong>#{p.id}　{p.note}</strong><small><bdi>{p.nickname||(community?tr('匿名'):author(p.author))}</bdi> · {p.spot?tr(labels[p.spot.kind])+(p.attachment?tr("· 照片"):tr("· 说明")):p.photo?tr(fields[p.photo].name)+tr("· 照片"):ids.filter(i=>p.changes[i]).map(i=>tr(fields[i].name)).join('、')}</small></button>)}
 {archives.length>0&&<details><summary>{tr("已归档线索 ·")} {archives.length}</summary>
 {archives.map(p=><button key={p.id} className="item" onClick={()=>inspectProposal(p)}>{tr(labels[p.spot!.kind])} · {p.note}</button>)}</details>}
 {catalog.proposals.filter(p=>!p.withdrawn&&!p.spot&&p.author===catalog.me&&p.state!=='open').reverse().map(p=><p key={p.id}>{community&&!p.withdrawn?<button onClick={()=>inspectProposal(p)}>{p.note}</button>:p.note} · {p.state==='merged'?tr("已发布"):p.state==='kept'?tr("已保留现状"):tr("已退回，可修改后再提交")}</p>)}
 </>}
 {proposal?.nickname&&<p><bdi>{proposal.nickname}</bdi></p>}
 {community&&proposal?.expired&&<p>{tr('照片已过期')}</p>}
 {community&&proposal&&proposal.author===catalog.me&&!proposal.withdrawn&&<button disabled={busy} onClick={()=>{if(confirm(tr('删除证据，已采用的几何保留？')))action('withdraw',{id:proposal.id},tr('已撤回'))}}>{tr('撤回资料')}</button>}
 {proposal?.spot&&<>
 <button className="textBtn" onClick={()=>tab('审核')}>{tr("‹ 全部建议")}</button>
 <h3>{proposal.note}</h3>
 {proposal.attachment&&!proposal.expired&&(owner||proposal.author===catalog.me)&&<Sample src={'/api/photo/'+proposal.id}/>}
 <p>{tr("这是现场线索，归档不会改变模型。")}</p>
 <button onClick={()=>scene.current?.locate(proposal.spot!)}>{tr("回到标记点")}</button>
 {owner&&proposal.state==='open'&&<button className="primary" disabled={busy} onClick={()=>action('merge',{id:proposal.id,head:head.id,archive:true},tr("已归档，模型保持不变"))}>{tr("已查看，归档线索")}</button>}
 </>}
 {active&&!active.spot&&result&&<>
 {proposal?.photo&&!proposal.expired&&(owner||proposal.author===catalog.me)&&<>
 <Sample key={proposal.id} src={'/api/photo/'+proposal.id} onPick={owner&&photoOnly?color=>revise(photoOnly,{color}):undefined}/>
 {owner&&photoOnly&&<><label>{tr(fields[photoOnly].label)}　{(adapt[photoOnly]??reference![photoOnly]).width.toFixed(2)} {tr("米")}<input type="range" min={fields[photoOnly].min} max={fields[photoOnly].max} step=".01" value={(adapt[photoOnly]??reference![photoOnly]).width} onChange={e=>revise(photoOnly,{width:+e.target.value})}/></label>
 <div className="row">{tr("说宽度")}<Voice label={tr(fields[photoOnly].label)} value={String((adapt[photoOnly]??reference![photoOnly]).width)} rule={{kind:'width',...fields[photoOnly]}} set={v=>revise(photoOnly,{width:+v})}/>
 {tr("说颜色")}<Voice label={tr(fields[photoOnly].name+"颜色")} value={(adapt[photoOnly]??reference![photoOnly]).color} rule={{kind:'color'}} set={color=>revise(photoOnly,{color})}/></div></>}
 </>}
 <Review result={result} proposal={active} original={original} owner={owner} disabled={busy||!ready||!!(photoOnly&&!result.items.some(i=>i.proposed!==i.from))}
 choices={choices} choose={choose} compare={compare} demo={demo} done={done} back={()=>tab('审核')}
 finish={()=>demo?finishDemo(true):action('merge',{id:active.id,head:head.id,choices,adapt},result.changed?tr("已合并并发布"):tr("已保持现状，建议已归档"))}
 reject={()=>{if(confirm(tr("退回这条建议？沙盘将保持不变。")))action('reject',{id:active.id,head:head.id},tr("已退回"))}}/>
 </>}
 {panel==='版本'&&<>
 <Contributors versions={catalog.versions} selected={past?.id}
  describe={(v,prev)=>ids.filter(id=>v.parts[id].width!==prev.parts[id].width||v.parts[id].color!==prev.parts[id].color).map(id=>tr(fields[id].name)).join(' · ')}
  preview={v=>{select(v);notify('');scene.current?.go(11)}}/>
 <p>{tr("选择版本预览。恢复会创建一个新版本，所有历史均保留。")}</p>
 {catalog.versions.slice().reverse().map(v=><button className="item" aria-pressed={past?.id===v.id} key={v.id} onClick={()=>{select(v);notify('')}}><strong>v{v.id}　{v.note}</strong><small><bdi>{v.nickname||(community&&v.author!=='owner'?tr('匿名'):author(v.author))}</bdi> {tr("· 主拱")} {v.parts.arch.width} {tr("m · 铭牌")} {v.parts.plaque.width} m</small></button>)}
 {past&&<><a href={'/api/download?v='+past.id}>{tr("下载 v")} {past.id} {tr("离线版")}</a>
 {owner&&past.id!==head.id&&<button className="primary" disabled={busy} onClick={()=>action('restore',{id:past.id,head:head.id},tr("已恢复为新版本"))}>{tr("恢复 v")} {past.id}</button>}</>}
 </>}

 </ScenePanel>
 </>
}
function Studio(){
 const language=useLanguage()
 const isCampus=campus==='minhang'
 const mode=useSceneMode(offline||isCampus&&(Object.hasOwn(shortcuts,new URLSearchParams(location.search).get('spot')??'')||['#practice','#photo'].includes(location.hash)))
 const {browsing}=mode
 const [catalog,update]=useState<Catalog|undefined>(local?{me:'',places:[{name:tr("闵行校区"),owner:'',lat:31.026,lon:121.435,id:'minhang'}],versions:[local],proposals:[]}:undefined)
 const [anchor,setAnchor]=useState<Spot['point']>()
 const ideas=useRef<HTMLButtonElement>(null)
 const [candidate,setCandidate]=useState<Report>()
 const selected=catalog?.places.find(p=>p.id===campus)
 useEffect(()=>{
  if(offline||community||!selected)return
  const feed=new EventSource('/api/versions?place='+encodeURIComponent(campus))
  let alive=true,sequence=0
  feed.addEventListener('local',event=>{
   const [asset,revision,head]=JSON.parse(event.data)
   if(asset!==(selected.asset??null)||revision!==(selected.revision??0)||head&&head!==catalog?.versions.at(-1)?.id){
    request('state').then(c=>{if(alive)update(c)}).catch(()=>{})
   }
  })
  feed.addEventListener('candidate',event=>{
   const {version,round,phase}=JSON.parse(event.data)
   if(candidate?.version===version&&candidate?.rounds===round-3&&candidate?.phase===phase)return
   const seq=++sequence
   request('restoration','{}').then(r=>{if(alive&&seq===sequence)setCandidate(r)}).catch(()=>{})
  })
  return ()=>{alive=false;feed.close()}
 },[selected?.id,selected?.asset,selected?.revision,catalog?.versions.length])

 const [adding,create]=useState(false),[error,show]=useState('')
 useEffect(()=>{if(!offline)request('state').then(update).catch(e=>show(issue(e)))},[])
 if(!catalog)return <p>{error||tr("正在打开工作台…")}</p>
 const place=catalog.places.find(p=>p.id===(offline?'minhang':campus))
 if(!place)return <a href="/">{tr("返回闵行校区")}</a>
 return <>
 <header hidden={browsing&&isCampus} className={browsing?'browseBar':community?'publicBar':undefined}><b>Re<span>World</span></b>
 {!offline&&!browsing&&<ModeButton mode={mode}/>}{language}
 {community?<PublicActions name={tr('闵行校区')} guest={catalog.guest}>
 <a className="offlineDownload" aria-label={tr("下载离线版 HTML ↓")} href={'/api/download?v='+catalog.versions.at(-1)!.id}><span>{tr('下载离线版 HTML ↓')}</span><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true"><path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/></svg></a>
 </PublicActions>:offline?<strong>{tr("闵行校区 · 离线版")}</strong>:<>
 <select aria-label={tr("切换沙盘")} value={place.id} onChange={e=>location.assign(href(e.target.value))}>{catalog.places.map(p=><option value={p.id} key={p.id}>{p.id==='minhang'||p.id==='xuhui'?tr(p.name):p.name}</option>)}</select>
 <a className="earthLink" href="/earth">{tr("地球选点")}</a>
 <button onClick={()=>create(true)}>{tr("＋ 新建沙盘")}</button>
 {browsing&&<ModeButton mode={mode}/>}
 <Ideas identity={catalog.me} canBuild={place.owner===catalog.me||place.owner==='sample'&&catalog.me===catalog.places[0].owner} refresh={()=>request('state').then(update)} anchor={anchor} clear={()=>setAnchor(undefined)} place={place} request={request} opener={ideas} allowed={catalog.me===place.owner||catalog.me===catalog.places[0].owner}/>
 {place.id==='minhang'&&<a href={'/api/download?v='+catalog.versions.at(-1)!.id}>{tr("下载离线版 HTML ↓")}</a>}</>}
 </header>
 {place.asset&&place.id!=='minhang'?<Independent mode={mode} ask={()=>ideas.current?.click()} candidate={candidate} place={place} owner={catalog.me===place.owner||place.owner==='sample'&&catalog.me===catalog.places[0].owner}/>:place.id!=='minhang'?<Draft browsing={browsing} place={place} ask={()=>ideas.current?.click()} owner={catalog.me===place.owner}/>:<Workbench mode={mode} askAt={point=>{setAnchor(point);ideas.current?.click()}} catalog={catalog} update={update}/>}
 {adding&&<NewPlace places={catalog.places} close={()=>create(false)}/>}
 </>
}
setLocale(locale)
createRoot(document.getElementById('studio')!).render(<Studio/>)
