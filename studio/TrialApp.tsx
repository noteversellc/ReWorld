import {ModeButton,ScenePanel,SceneHeading,SceneView,useSceneMode} from './SceneView'
import {useSceneTaps} from './useSceneTaps'
import {Contributors} from './Contributors'
import {Nickname} from './Nickname'
import {PublicActions} from './PublicActions'
import {VideoUpload} from './VideoUpload'
import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Camera,ChevronLeft,Download,RotateCcw,MapPin} from 'lucide-react'
import {useLanguage} from './Language'
import {tr,locale,setLocale} from './locale'
import {Dictate} from './Voice'
import {stage,overview,type StageMode} from './trialScene'
import {source,site,obstacle,initial,targets,validShape,type Part,type Shape,type Trial,type RecordItem} from './trial'
import {download} from './viewer'
import assets from '../model/assets.json'
import './studio.css'
import './trial.css'

const standalone=JSON.parse(document.getElementById('personal')!.textContent!)
const query=new URLSearchParams(location.search)
const queryAstraAsset=query.get('astraAsset')
const manifestAstraAsset=(assets as Record<string,{sha256?:string}>)['public/xuedao-astra.glb.gz']?.sha256||''
const astraAsset=queryAstraAsset&&/^[a-f0-9]{64}$/.test(queryAstraAsset)?queryAstraAsset:manifestAstraAsset
const queryPhotoAsset=query.get('photoAsset')
const manifestPhotoAsset=(assets as Record<string,{sha256?:string}>)['public/xuedao-photo.glb.gz']?.sha256||''
const photoAsset=queryPhotoAsset&&/^[a-f0-9]{64}$/.test(queryPhotoAsset)?queryPhotoAsset:manifestPhotoAsset
type ViewMode=StageMode
const blank:Trial={versions:[{id:0,time:0,shape:initial}],items:[],owner:false}
const messages:Record<string,string>={login:'请重新登录',invalid:'请检查资料及图片大小',target:'底图或对象已变化，暂停合并',year:'年代不同或未知，仅留作线索',proof:'请补充照片与拍摄方向',conflict:'同一部位已有修改，请对照新版重新提交',refresh:'版本已更新，请刷新',self:'不能审核自己的修改',denied:'请检查邀请码或权限',limit:'请稍后再试',duplicate:'已收到相同资料',note:'仅作线索，不改变模型'}
const shots=['正面','侧面','屋顶','背面','全景']
const astraShots:Record<number,string>={0:'东口街景',1:'中段街景',3:'西口回望'}
const directions=['方向未知','向东北','向东南','向西南','向西北']
const labels={door:['原始窗带','单门','双门','三门'],roof:['原屋顶','砖红','石板灰']}
const parts:Part[]=['door','roof']
const failure=(e:unknown)=>tr(messages[(e as Error).message]||'操作未完成')
async function api(path:string,data?:unknown){
 const r=await fetch(path,data?{method:'POST',body:JSON.stringify(data)}:{})
 if(!r.ok)throw Error(await r.text())
 return r.json()
}
function App(){
 const language=useLanguage()
 const [profile,setProfile]=useState<{remote?:boolean,guest?:boolean,me:string}>(),[error,show]=useState('')
 useEffect(()=>{
  if(standalone){setProfile({me:'offline'});return}
  api('/api/state').then(setProfile).catch(e=>show(failure(e)))
 },[])
 return <main className="xd">
 {profile?<Editor identity={profile.me} guest={profile.guest} remote={profile.remote} language={language}/>:<p>{error||tr('正在打开工作台…')}</p>}</main>
}
function Editor({identity,guest,remote,language}:{identity:string,guest?:boolean,remote?:boolean,language:ReturnType<typeof useLanguage>}){
 const canvas=useRef<HTMLCanvasElement>(null),scene=useRef<Awaited<ReturnType<typeof stage>>>()
 const data=useRef<ArrayBuffer>(),astraBytes=useRef<ArrayBuffer>(),photoBytes=useRef<ArrayBuffer>(),loadedSnapshot=useRef(false),key='xd.v1.'+source+'.'+identity
 const [trial,set]=useState<Trial>(blank),[ready,init]=useState(false),[busy,wait]=useState(false)
 const [draft,change]=useState<Shape>(initial),[base,bind]=useState(0),[part,select]=useState<Part>('door')
 const mode=useSceneMode(!!standalone)
 const {browsing,panelHidden}=mode
 const [walking,walk]=useState(false)
 const [viewMode,setViewMode]=useState<ViewMode>(()=>{
  if(standalone||query.has('review'))return 'base'
  const requested=query.get('mode')
  if(requested==='photo'&&photoAsset)return 'photo'
  if(requested==='astra'&&astraAsset)return 'astra'
  return 'base'
 })
 const customMode=viewMode!=='base'
 const [shot,look]=useState(overview),[before,compare]=useState(false),[tab,open]=useState(0)
 const [nickname,setNickname]=useState('')
 const [image,photo]=useState(''),[note,write]=useState(''),[year,date]=useState(''),[view,direction]=useState(0),[rights,allow]=useState(false)
 const [loadError,setLoadError]=useState('')
 const [notice,tell]=useState(''),[reason,explain]=useState(''),[review,choose]=useState<number>(),[version,inspect]=useState<number>()
 const head=trial.versions.at(-1)!,item=trial.items.find(i=>i.id===review)
 const origin=trial.versions[base]||head
 const active=tab===1&&item?{...head.shape,[item.part]:item.value}:tab===2?trial.versions[version??head.id]?.shape??head.shape:draft
 const shown=browsing?head.shape:before?(tab===0?origin:head).shape:active
 const {handlers,cancel}=useSceneTaps((x,y)=>{
  if(panelHidden||walking||busy||customMode||tab!==0||note.trim()||image)return
  const next=scene.current?.partAt(x,y)
  if(next)switchPart(next)
 },(x,y)=>scene.current?.zoomAt(x,y))
 useEffect(()=>cancel,[cancel,panelHidden,walking,busy,customMode,tab,shot,note,image])
 function switchPart(p:Part){camera(p==='roof'?2:0);select(p);open(0);compare(false);tell('')}
 function camera(i:number){scene.current?.movement.stop();look(i);scene.current?.go(i)}
 function selectViewMode(next:ViewMode){
  setLoadError('');scene.current?.movement.stop();init(false);look(next==='base'?overview:0)
  if(next!=='base'){open(0);tell('')}
  setViewMode(next)
 }
 useEffect(()=>{
  if(standalone)return
  const next=new URL(location.href)
  if(viewMode==='base')next.searchParams.delete('mode')
  else next.searchParams.set('mode',viewMode)
  const url=next.pathname+next.search+next.hash
  if(url!==location.pathname+location.search+location.hash)history.replaceState(null,'',url)
 },[viewMode])
 useEffect(()=>{
  let gone=false
  scene.current?.movement.stop()
  scene.current?.dispose()
  scene.current=undefined
  init(false);walk(false);compare(false)
  async function loadBaseBytes(){
   if(data.current)return data.current
   const bytes=standalone?Uint8Array.from(atob(standalone.model),c=>c.charCodeAt(0)).buffer:await fetch('/models/'+source+'.glb').then(r=>{if(!r.ok)throw Error('target');return r.arrayBuffer()})
   data.current=bytes
   return bytes
  }
  async function loadAssetBytes(hash:string,cache:{current:ArrayBuffer|undefined}){
   if(cache.current)return cache.current
   if(!hash)throw Error('target')
   const r=await fetch('/assets/'+hash)
   if(!r.ok)throw Error('target')
   const raw=await r.arrayBuffer()
   const header=new Uint8Array(raw,0,Math.min(4,raw.byteLength))
   const isGlb=header.length===4&&header[0]===0x67&&header[1]===0x6c&&header[2]===0x54&&header[3]===0x46
   const glb=isGlb?raw:await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
   cache.current=glb
   return glb
  }
  async function start(){
   let snapshot:Trial|undefined
   let initialShape:Shape|undefined
   let initialId:number|undefined
   if(!loadedSnapshot.current){
    const loaded:Trial=standalone?blank:await api('/api/trial',{action:'read'})
    snapshot=loaded
    const latest=loaded.versions.at(-1)!
    initialShape=latest.shape;initialId=latest.id
    if(standalone){
     if(standalone.source!==source||!validShape(standalone.shape))throw Error('target')
     initialShape=standalone.shape
    }else{
     try{
      const saved=JSON.parse(localStorage.getItem(key)||'null')
      if(saved&&validShape(saved.shape)&&loaded.versions[saved.base]){
       initialShape=saved.shape;initialId=saved.base
      }
     }catch{}
    }
   }
   const activeBytes=viewMode==='photo'
    ?await loadAssetBytes(photoAsset,photoBytes)
    :viewMode==='astra'
     ?await loadAssetBytes(astraAsset,astraBytes)
     :await loadBaseBytes()
   if(gone)return
   const controller=await stage(canvas.current!,activeBytes,walk,{variant:viewMode})
   if(gone){controller.dispose();return}
   if(snapshot&&initialShape!==undefined&&initialId!==undefined){
    loadedSnapshot.current=true
    set(snapshot);bind(initialId);change(initialShape)
   }
   if(viewMode!=='base'){
    look(0);controller.go(0)
   }else{
    const requested=Number(new URLSearchParams(location.search).get('review'))
    const entry=snapshot?.items.find(i=>i.id===requested&&i.own&&i.state!=='withdrawn')
    if(entry){open(1);choose(entry.id);const targetShot=entry.part==='roof'?2:0;look(targetShot);controller.go(targetShot)}
    else look(overview)
   }
   scene.current=controller;init(true)
  }
  start().catch(e=>{
   if(gone)return
   setLoadError(failure(e));tell(failure(e))
   if(viewMode!=='base')setViewMode('base')
  })
  return ()=>{gone=true;scene.current?.dispose();scene.current=undefined}
 },[viewMode])
 useEffect(()=>{if(ready)scene.current?.update(shown)},[ready,viewMode,shown.door,shown.roof])
 async function run(fn:()=>Promise<void>){
  wait(true);tell('')
  try{await fn()}catch(e){tell(failure(e))}finally{wait(false)}
 }
 async function sync(action='read',payload:object={}){
  const result:Trial=await api('/api/trial',{action,head:head.id,...payload})
  set(result);choose(undefined);inspect(undefined);compare(false);explain('')
 }
 async function send(){
  await sync('submit',{nickname,source,object:targets[part],base,part,value:draft[part],image,note,year:Number(year),view,rights})
  setNickname('');photo('');write('');allow(false);date('');direction(0);open(1);tell(tr('已提交，等待维护者审核'))
 }
 async function load(file:File){
  if(file.size>25*1024*1024||!['image/jpeg','image/png'].includes(file.type))throw Error('invalid')
  const img=await createImageBitmap(file)
  const scale=Math.min(1,1200/Math.max(img.width,img.height))
  const c=document.createElement('canvas')
  c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale))
  c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);img.close()
  const url=c.toDataURL('image/jpeg',.8)
  if(url.length>1800000)throw Error('invalid')
  photo(url)
 }
 async function offline(){
  const raw:ArrayBuffer=data.current??(standalone?Uint8Array.from(atob(standalone.model),c=>c.charCodeAt(0)).buffer:await fetch('/models/'+source+'.glb').then(r=>r.arrayBuffer()))
  data.current=raw
  let model=''
  for(const n of new Uint8Array(raw))model+=String.fromCharCode(n)
  const content=JSON.stringify({model:btoa(model),source,shape:{door:draft.door,roof:draft.roof}})
  const page=standalone?'<!doctype html>'+document.documentElement.outerHTML:await fetch(location.pathname).then(r=>r.text())
  const clean=new DOMParser().parseFromString(page,'text/html')
  clean.getElementById('trial')!.replaceChildren()
  clean.getElementById('personal')!.textContent=content
  clean.querySelectorAll('dialog').forEach(e=>e.remove())
  download('<!doctype html>'+clean.documentElement.outerHTML,'Xuedao-A01.html')
 }
 const problem=item?obstacle(item,trial.versions):''
 const status=(i:RecordItem)=>tr(({open:'待审核',accepted:'试验版已采用',withdrawn:'已撤回',returned:'已退回'})[i.state])
 const downloads=<div className="xdOptions"><button type="button" onClick={()=>run(async()=>{if(customMode){await scene.current!.exportModel();return}scene.current!.update(draft);try{await scene.current!.exportModel()}finally{scene.current!.update(shown)}})}><Download size={14}/> GLB</button>
 {!remote&&!standalone&&<button type="button" onClick={()=>run(offline)}>{tr('下载离线版 HTML ↓')}</button>}</div>
 return <>
 <header className={browsing?'browseBar':remote?'publicBar':'xdBar'}>
 {!standalone&&!remote&&<a href={'/?place='+site}><ChevronLeft size={15}/>{tr('返回沙盘')}</a>}
 <b>Re<span>World</span></b>{language}
 {browsing?<><a className="earthLink" href="/earth">{tr('地球选点')}</a><ModeButton mode={mode}/></>:<>
 {!standalone&&<ModeButton mode={mode}/>}
 {remote?<PublicActions name={tr('学道街')} guest={guest}>
  <button className="offlineDownload" disabled={!ready||busy} onClick={()=>run(offline)}>{tr('下载离线版 HTML ↓')}</button>
 </PublicActions>:<strong>{tr('学道街共建试点')}</strong>}</>}
 </header>
 <SceneView className="xdView" panel="xdPanel" mode={mode} ready={ready}
  overview={()=>camera(overview)} selected={shot===overview} walking={walking} movement={()=>scene.current?.movement}
  shortcuts={[0,1,3].map(i=><button key={i} type="button" disabled={!ready} aria-pressed={i===shot} onClick={()=>camera(i)}>{tr(customMode?astraShots[i]:shots[i])}</button>)}>
 <canvas {...handlers} ref={canvas} aria-label={tr('学道街共建试点')}/>
 {browsing&&(!ready||loadError)&&<div className="browseStatus" role="status">{loadError||tr('正在打开工作台…')}</div>}
 <div className="xdBadge">{viewMode==='photo'?<><MapPin size={14} aria-hidden="true"/> {tr('学道街')}　·　{tr('真实街廓 + 录像量测重建版（待实景验收）')}</>:viewMode==='astra'?<><MapPin size={14} aria-hidden="true"/> {tr('学道街')}　·　{tr('6.3 Astra 录像复原验证版（待实景验收）')}</>:<><MapPin size={14} aria-hidden="true"/> {shot===overview?tr('学道街'):'XD-A01'}　·　{tr('估算模型，待实景核对')}</>}</div>
 <div className="xdCompare">
  {!standalone&&Boolean(photoAsset)&&<button type="button" aria-pressed={viewMode==='photo'} disabled={!ready||busy} onClick={()=>selectViewMode(viewMode==='photo'?'base':'photo')}>{tr('实景空间重建')}</button>}
  {!standalone&&Boolean(astraAsset)&&<button type="button" aria-pressed={viewMode==='astra'} disabled={!ready||busy} onClick={()=>selectViewMode(viewMode==='astra'?'base':'astra')}>{tr('6.3 Astra 录像复原')}</button>}
  {!browsing&&viewMode==='base'&&<button type="button" aria-pressed={before} onClick={()=>compare(!before)}>{before?tr('查看修改'):tr('对照原版')}</button>}
 </div>
 <a className="xdCredit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenFreeMap © OpenMapTiles · © OpenStreetMap · ODbL</a>
 </SceneView>
 <ScenePanel className="xdPanel" mode={mode} id="xdPanel">
 <SceneHeading context={<>CHENGDU　/　{standalone?tr('离线编辑'):trial.owner?tr('维护者'):guest?tr('访客'):tr('贡献者')}</>}
  title={tr('学道街')+(!customMode&&shot!==overview?' · A01':'')} version={'v'+head.id}/>
 {!standalone&&<nav>{['随手纠错',trial.owner?'审核':'我的提案','版本'].map((k,i)=><button key={i} aria-pressed={i===tab} onClick={()=>{open(i);tell('');compare(false);if(i)run(()=>sync())}}>{tr(k)}</button>)}</nav>}
 {notice&&<p className="xdNote" role="status">{notice}</p>}
 {!ready&&!notice&&<p>{tr('正在打开工作台…')}</p>}
 <fieldset disabled={busy||!ready}>
 {tab===0&&customMode?<>
  <div className="xdAstraCard">
   <p>{tr(viewMode==='photo'?'基于分年代空间平面图（PeriodPlan）与 8 分钟实拍录像几何校准：还原约 11.6 米真实车行道与双侧停车位、青石桥十字路口、考古街与车行巷道、科技厅/教育厅退界院落及核实店招牌匾。点击底部“进入漫游”步行体验，或右上角对比 6.3 Astra 纯几何版与初始底图。':'基于 8 分钟实拍录像（47 帧）与底图轮廓由 GPT-6.3 Astra 重建。点击底部“进入漫游”可沿街步行，并对照下方清晰关键帧。')}</p>
   <button type="button" onClick={()=>selectViewMode('base')}>{tr('切回初始底图纠错')}</button>
  </div>
  {downloads}
 </>:tab===0&&shot===overview?<><p>{tr('拖动旋转，双击靠近，滚轮或双指缩放。当前可纠错的建筑为 A01。')}</p>
 <div className="xdOptions">{parts.map(p=><button key={p} onClick={()=>switchPart(p)}>{tr(p==='door'?'临街入口':'屋顶')}</button>)}</div>
 {downloads}
 </>:tab===0?<><p>{tr('点选临街立面或屋顶。可以只发线索，也可以先试改。')}</p>
 {base!==head.id&&<p className="xdNote">{tr('草稿基于旧版，请核对最新版本')}</p>}
 <div className="xdOptions">{parts.map(p=><button key={p} aria-pressed={p===part} onClick={()=>switchPart(p)}>{tr(p==='door'?'临街入口':'屋顶')}</button>)}</div>
 <div className="xdOptions">{labels[part].map((v,i)=><button key={v} aria-pressed={draft[part]===i} onClick={()=>{change({...draft,[part]:i});compare(false)}}>{tr(v)}</button>)}</div>
 <div className="row"><button onClick={()=>{if(standalone){run(offline);return}try{localStorage.setItem(key,JSON.stringify({base,shape:draft}));tell(tr('本机已保存'))}catch{tell(tr('操作未完成'))}}}>{tr('保存我的版本')}</button>
 <button onClick={()=>{if(confirm(tr('重置为最新版'))){change(head.shape);bind(head.id);compare(false);localStorage.removeItem(key);tell('')}}}><RotateCcw size={14}/> {tr('重置为最新版')}</button></div>
 {downloads}
 {!standalone&&<><hr/><h3>{tr('提交线索')} · {targets[part]}</h3>
 <Dictate label={tr('补充说明')} value={note} set={write} rule={{kind:'text',limit:300}} append placeholder={tr('哪里和现场不一样？')}/>
 <div className="row">{['拍照','从相册选'].map((label,i)=><label className="file" key={label}><Camera size={15}/> {tr(label)}<input type="file" accept="image/jpeg,image/png" capture={i?undefined:'environment'} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)run(()=>load(f))}}/></label>)}</div>
 {image&&<><img src={image} alt={tr('参考照片')}/><button onClick={()=>photo('')}>{tr('移除照片')}</button></>}
 <div className="row"><input aria-label={tr('拍摄年份')} placeholder={tr('拍摄年份')} inputMode="numeric" maxLength={4} value={year} onChange={e=>date(e.target.value.replace(/\D/g,''))}/>
 <select aria-label={tr('朝向')} value={view} onChange={e=>direction(+e.target.value)}>{directions.map((d,i)=><option key={i} value={i}>{tr(d)}</option>)}</select></div>
 <p>{tr('照片和说明仅你与维护者可见，照片保留14天。请避开人脸、车牌及敏感信息。')}</p>
 {guest&&<p>{tr('匿名投稿仅能在当前浏览器查看和撤回，清除站点数据会失去访问权。')}</p>}
 <Nickname value={nickname} set={setNickname} disabled={busy}/>
 <label className="xdConsent"><input type="checkbox" checked={rights} onChange={e=>allow(e.target.checked)}/>{tr('我有权分享，同意用于本次核验')}</label>
 <button className="primary" onClick={()=>run(send)} disabled={!rights||!(image||note.trim())||!!year&&!(+year>=1800&&+year<=2026)}>{tr(draft[part]===origin.shape[part]?'提交线索':'提交修改建议')} · {tr(labels[part][draft[part]])}</button>
 </>}
 </>:tab===1?<><button onClick={()=>run(()=>sync())}>{tr('刷新')}</button>
 {!trial.items.length&&<p>{tr('没有待审的建议')}</p>}
 {trial.items.slice().reverse().map(i=><button className="item" key={i.id} aria-pressed={item===i} onClick={()=>{choose(i.id);compare(false);explain('');tell('');camera(i.part==='roof'?2:0)}}>#{i.id} · {i.object} · {tr(labels[i.part][i.value])}<small><bdi>{i.nickname||tr('匿名')}</bdi> · {status(i)} · {i.year||'—'} · {tr(directions[i.view])}</small></button>)}
 {item&&<div className="xdDetails">
 <h3>#{item.id}　v{item.base} → {tr(labels[item.part][item.value])}</h3>
 <p>{item.note}</p>{item.image&&<img src={'/api/trial-photo?id='+item.id} alt={tr('现场参考照片')}/>}
 {item.reason&&<p>{item.reason}</p>}
 {item.state==='open'&&problem&&<p className="xdNote">{tr(messages[problem])}</p>}
 {trial.owner&&!item.own&&item.state==='open'&&<>
 <Dictate label={tr('审核依据')} placeholder={tr('审核依据')} value={reason} set={explain} rule={{kind:'text',limit:200}}/>
 <div className="row">{['return','accept'].map(action=><button key={action} disabled={reason.trim().length<2||action==='accept'&&!!problem} onClick={()=>run(()=>sync(action,{id:item.id,reason}))}>{tr(action==='accept'?'采用到试验版':'退回建议')}</button>)}</div></>}
 {item.own&&item.state!=='withdrawn'&&<button onClick={()=>{if(confirm(tr('删除证据，已采用的几何保留？')))run(()=>sync('withdraw',{id:item.id}))}}>{tr('撤回资料')}</button>}
 </div>}
 <hr/>
 <VideoUpload site="xuedao" guest={guest} owner={trial.owner} archiveOnly/>
 </>:<>
 <Contributors versions={trial.versions} selected={version??head.id}
  describe={(v,prev)=>tr(v.shape.door!==prev.shape.door?'临街入口':'屋顶')}
  preview={(v,prev)=>{inspect(v.id);compare(false);camera(v.shape.door!==prev.shape.door?0:2)}}/>
 <p>{tr('选择版本预览。恢复会创建一个新版本，所有历史均保留。')}</p>
 {trial.versions.slice().reverse().map(v=><button className="item" key={v.id} aria-pressed={v.id===(version??head.id)} onClick={()=>{inspect(v.id);compare(false)}}>v{v.id} · {tr(labels.door[v.shape.door])} · {tr(labels.roof[v.shape.roof])}
 <small>{v.from&&<><bdi>{v.nickname||tr('匿名')}</bdi> · </>}{v.time?new Date(v.time).toLocaleString(locale):'OSM'} {v.from?'#'+v.from:v.restore!==undefined?'↩ v'+v.restore:''}</small></button>)}
 {trial.owner&&version!==undefined&&version!==head.id&&<button className="primary" onClick={()=>{if(confirm(tr('恢复上一版？当前模型会保留在历史记录中。')))run(()=>sync('restore',{id:version}))}}>{tr('恢复 v')}{version}</button>}
 </>}
 {!standalone&&tab===0&&<VideoUpload site="xuedao" target={!customMode&&shot===overview?'street':targets[part]}
   guest={guest} owner={trial.owner} disabled={busy} year={Number(year)||0} view={view}/>}
 </fieldset></ScenePanel></>
}
setLocale(locale)
document.title='ReWorld · '+tr('学道街共建试点')
createRoot(document.getElementById('trial')!).render(<App/>)
