import {tr,locale} from './locale'
import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {createPortal} from 'react-dom'
import Markdown from 'react-markdown'
import {ArrowDown,ArrowUp,Box,Check,ChevronDown,Copy,Download,Ellipsis,History,ImagePlus,LoaderCircle,MapPin,Maximize2,MessageCircle,Minimize2,NotebookPen,PanelRightClose,Pencil,Plus,RefreshCw,RotateCcw,Square,X} from 'lucide-react'
import type {Place} from '../src/parts'
import {Voice} from './Voice'
import {download} from './viewer'
import './conversation.css'

const labels={built:"三维模型已生成 · 待核实",review:"修订已生成 · 待审核",conflict:"沙盘已更新，未覆盖新版",sending:"正在发送",queued:"任务已排队",running:"Codex 正在处理",deferred:"额度或服务检查暂停，后台会自动复查",unconfirmed:"连接中断，可以查询进度",failed:"处理失败，请重试",stopped:"已停止",answered:"已回复",needs_evidence:"需要补充资料"}
type Reply={asset?:string,proposal?:number,status:keyof typeof labels,reason?:string}
type Entry={build?:boolean,id:number,text:string,version:string,own:boolean,reply?:Reply,thread?:string,image?:boolean,created?:number}
type Mode='build'|'ask'|'save'
type Props={refresh:()=>Promise<void>,anchor?:number[],clear:()=>void,place:Place,request:(path:string,body?:BodyInit)=>Promise<any>,opener:RefObject<HTMLButtonElement>,allowed:boolean,canBuild:boolean,identity:string}
const working=(i:Entry)=>i.own&&i.reply&&['sending','queued','running','deferred'].includes(i.reply.status)
const time=(i:Entry)=>i.created?new Date(i.created).toLocaleString(locale,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''
const group=(i:Entry)=>i.own?i.thread||'legacy':'visitors'
const errorText=(e:unknown)=>e instanceof Error?e.message:tr("连接失败，请重试")
function picture(id:number){return '/api/reference/'+id}
function Tool({name,run,children}:{name:string,run:()=>void,children:React.ReactNode}){
 return <button type="button" className="chatTool" title={name} aria-label={name} onClick={run}>{children}</button>
}
export function Ideas({place,request,opener,allowed,canBuild,anchor,clear,refresh,identity}:Props){
 const key='reworld.chat.'+identity+'.'+place.id
 const [opened,open]=useState(false),[wide,expand]=useState(false),[history,browse]=useState(false),[menu,options]=useState(false)
 const [entries,list]=useState<Entry[]>([]),[thread,switchTo]=useState(()=>sessionStorage.getItem(key)||'')
 const [text,write]=useState(''),[image,attach]=useState(''),[preview,view]=useState('')
 const [busy,wait]=useState(false),[loading,load]=useState(false),[error,warn]=useState(''),[copied,mark]=useState('')
 const [mode,choose]=useState<Mode>(canBuild?'build':allowed?'ask':'save')
 const [following,follow]=useState(true),[width,resize]=useState(()=>Number(localStorage.getItem('reworld.chat.width'))||448)
 const area=useRef<HTMLTextAreaElement>(null),log=useRef<HTMLDivElement>(null),file=useRef<HTMLInputElement>(null)
 const stick=useRef(true),requestNo=useRef(0),editing=useRef(false),pendingImage=useRef(0)
 const gate=place.id==='minhang'&&!anchor
 const active=entries.find(working)
 const messages=entries.filter(i=>group(i)===thread)
 const threads=[...new Set(entries.slice().reverse().map(group))]
 const limit=anchor&&mode==='build'?850:1000
 const hint=anchor?tr("在选点放一张 1.8 米长的木质长椅"):gate?tr("把思源门主拱宽度试调为 1.2 米"):place.asset?tr("在入口两侧各增设一张木质长椅"):tr("建三层红砖教学楼，南侧铺步道，两旁种树")
 const modeName=mode==='save'?tr("保存建议"):mode==='ask'?tr("仅咨询模型"):anchor?tr("按选点建模"):gate?tr("生成思源门修订"):place.asset?tr("生成修改版"):tr("生成三维沙盘")
 const ready=!!text.trim()&&text.length<=limit&&!busy&&!loading&&thread!=='visitors'
 function updateDraft(value:string){
  write(value)
  if(thread)sessionStorage.setItem(key+'.'+thread,value)
 }
 function select(id:string){
  const savedMode=sessionStorage.getItem(key+'.mode.'+id)
  choose(savedMode==='save'||!allowed?'save':savedMode==='ask'||!canBuild?'ask':'build')
  sessionStorage.setItem(key,id);switchTo(id);write(sessionStorage.getItem(key+'.'+id)||'')
  pendingImage.current++;attach('');warn('');browse(false);options(false);stick.current=true;follow(true)
  requestAnimationFrame(()=>area.current?.focus())
 }
 function close(){
  open(false);browse(false);options(false);clear();view('');opener.current?.focus()
 }
 function bottom(){
  stick.current=true;follow(true)
  if(log.current)log.current.scrollTop=log.current.scrollHeight
 }
 function replaceEntry(id:number,reply:Reply){
  list(old=>old.map(i=>i.id===id?{...i,reply}:i))
 }
 async function sync(initial=false){
  const n=++requestNo.current
  if(initial)load(true)
  warn('')
  try{
   const rows:Entry[]=await request('ideas',JSON.stringify({project:place.id}))
   if(n!==requestNo.current)return
   list(rows)
   if(initial){
    const recent=rows.filter(i=>i.own).at(-1)
    select(thread||(recent?group(recent):crypto.randomUUID()))
   }
   if(place.id!=='minhang'&&rows.some(i=>i.reply?.status==='built'))await refresh()
  }catch(e){warn(errorText(e))}
  finally{if(n===requestNo.current)load(false)}
 }
 async function send(id:number,submit=true,build=false){
  const n=++requestNo.current
  if(submit){wait(true);warn('')}
  try{
   const reply:Reply=await request('model',JSON.stringify({project:place.id,id,send:submit,build,anchor:submit&&build?anchor:undefined}))
   if(n!==requestNo.current)return
   replaceEntry(id,reply)
   if(reply.status==='built'&&place.id!=='minhang')await refresh()
  }catch(e){if(n===requestNo.current){warn(errorText(e));replaceEntry(id,{status:'unconfirmed'})}}
  finally{if(submit)wait(false)}
 }
 async function stop(i:Entry){
  requestNo.current++
  try{
   const reply=await request('model',JSON.stringify({project:place.id,id:i.id,stop:true}))
   replaceEntry(i.id,reply)
  }catch(e){warn(errorText(e));await sync()}
 }
 async function submit(){
  if(!ready||editing.current||active&&mode!=='save')return
  sessionStorage.setItem(key+'.mode.'+thread,mode)
  editing.current=true;wait(true);warn('');bottom()
  const sent=text.trim()
  try{
   const rows:Entry[]=await request('ideas',JSON.stringify({project:place.id,thread,text:sent,image:image.split(',')[1]}))
   const last=rows.at(-1)!
   list(rows);if(area.current?.value.trim()===sent)updateDraft('');attach('')
   if(mode!=='save'){
    replaceEntry(last.id,{status:'sending'})
    await send(last.id,true,mode==='build')
   }
  }catch(e){warn(errorText(e))}
  finally{editing.current=false;wait(false);area.current?.focus()}
 }
 async function readImage(f:File){
  const n=++pendingImage.current
  warn('')
  try{
   if(f.size>25*1024*1024||!f.type.startsWith('image/'))throw Error(tr("请选择 25 MB 以内的图片"))
   const img=await createImageBitmap(f),c=document.createElement('canvas')
   const k=Math.min(1,1280/Math.max(img.width,img.height))
   c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k))
   const ctx=c.getContext('2d')!
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close()
   const data=c.toDataURL('image/jpeg',.8)
   if(data.length>1999000)throw Error(tr("图片过大，请换一张"))
   if(n===pendingImage.current)attach(data)
  }catch(e){warn(errorText(e))}
 }
 function copy(value:string,id:string){
  navigator.clipboard.writeText(value).then(()=>{mark(id);setTimeout(()=>mark(''),1500)}).catch(()=>warn(tr("无法访问剪贴板，请选中文字复制。")))
 }
 function brief(){
  const lines=messages.map(i=>'#'+i.id+' · '+i.version+'\n'+i.text+'\n'+(i.reply?.reason||''))
  download([place.name+tr("· 沙盘对话"),...lines].join('\n\n'),place.name+tr("-对话.txt"));options(false)
 }
 useLayoutEffect(()=>{
  const el=area.current
  if(el){el.style.height='auto';el.style.height=Math.min(170,el.scrollHeight)+'px'}
 },[text,opened,history,width,wide])
 useLayoutEffect(()=>{if(stick.current)bottom()},[entries,thread,opened,history,wide])
 useEffect(()=>{
  if(!opened||!active||busy||loading)return
  const timer=setTimeout(()=>send(active.id,false),active.reply?.status==='deferred'?45000:6500)
  return ()=>clearTimeout(timer)
 },[opened,active,busy,loading])
 useEffect(()=>{
  if(!opened)return
  const onKey=(e:KeyboardEvent)=>{
   if(e.key!=='Escape'||e.isComposing||document.querySelector('dialog[open]'))return
   if(preview)view('');else if(menu)options(false);else if(history)browse(false);else if(wide)expand(false);else close()
  }
  window.addEventListener('keydown',onKey)
  return ()=>window.removeEventListener('keydown',onKey)
 },[opened,menu,history,wide,preview])
 useLayoutEffect(()=>{
  if(!opened)return
  document.body.style.setProperty('--dock-width',width+'px')
  return ()=>{document.body.style.removeProperty('--dock-width')}
 },[opened,width])
 function setWidth(value:number){
  const next=Math.max(365,Math.min(value,innerWidth*.62))
  resize(next);localStorage.setItem('reworld.chat.width',String(next))
 }
 return <>
 <button ref={opener} className="ideasOpen" aria-expanded={opened} onClick={()=>{if(opened){close();return}open(true);sync(true)}}>{allowed?tr("向模型提要求"):tr("提优化建议")}</button>
 {opened&&createPortal(<section className={'rwChat'+(wide?' expanded':'')} role="region" aria-label={tr("沙盘对话")} style={{'--chatWidth':width+'px'} as React.CSSProperties}
 onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files[0])readImage(e.dataTransfer.files[0])}}>
 <div className="chatResize" role="separator" aria-label={tr("对话宽度")} aria-orientation="vertical" tabIndex={0}
 onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setWidth(innerWidth-e.clientX)}}
 onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')setWidth(width+(e.key==='ArrowLeft'?24:-24))}}/>
 <div className="chatBar">
 <Tool name={tr("历史对话")} run={()=>{browse(!history);options(false)}}><History/></Tool>
 <strong title={place.name}>{place.id==='minhang'||place.id==='xuhui'?tr(place.name):place.name}</strong>
 <Tool name={tr("新对话")} run={()=>select(crypto.randomUUID())}><Plus/></Tool>
 <Tool name={tr("更多操作")} run={()=>options(!menu)}><Ellipsis/></Tool>
 <Tool name={wide?tr("还原窗口"):tr("展开对话")} run={()=>expand(!wide)}>{wide?<Minimize2/>:<Maximize2/>}</Tool>
 <Tool name={tr("关闭")} run={close}><PanelRightClose/></Tool>
 </div>
 {menu&&<><button className="chatBackdrop" aria-label={tr("关闭菜单")} onClick={()=>options(false)}/><div className="chatMenu"><button onClick={()=>{options(false);sync()}}><RefreshCw/>{tr("刷新")}</button><button disabled={!messages.length} onClick={brief}><Download/>{tr("导出对话 TXT")}</button>
 <p>{tr("发送会把本条文字、所附图片、地点和版本交给远端 Codex。建模还包括对象参数或材质摘要。新对话附带最近六轮已完成的文字，旧记录和仅保存的建议不自动发送。")}</p></div></>}
 {history?<div className="chatHistory"><h3>{tr("历史对话")}</h3>
 {threads.length===0&&<p>{tr("还没有历史记录")}</p>}
 {threads.map(t=>{
 const items=entries.filter(i=>group(i)===t)
 return <button key={t} aria-pressed={t===thread} onClick={()=>select(t)}><MessageCircle/><span>{t==='visitors'?tr("贡献者建议"):t==='legacy'?tr("早期建议"):items[0].text}</span><small>{items.length} {tr("条")}</small></button>
 })}<button onClick={()=>browse(false)}>{tr("返回当前对话")}</button></div>:<>
 <div className="chatLog" ref={log} role="log" aria-live="polite" onScroll={e=>{
 const el=e.currentTarget
 stick.current=el.scrollHeight-el.clientHeight-el.scrollTop<64;follow(stick.current)
 }}>
 {loading&&!entries.length?<p>{tr("正在打开对话…")}</p>:!messages.length?<div className="chatWelcome">
 <Box size={34} strokeWidth={1.5}/><h2>{mode==='save'?tr("记录你的建议"):mode==='ask'?tr("想了解什么？"):tr("想怎样改进沙盘？")}</h2>
 <p>{anchor?tr("已选中校园位置，描述要增建的物件。"):gate?tr("可以调整思源门的宽度、颜色，或先在校园里选点增建。"):place.asset?tr("描述要增建的物件或调整的材质。也可以附上现场照片。"):tr("描述地点布局、尺寸和朝向，先生成一个可漫游的初稿。")}</p>
 {[hint,tr("还需要哪些角度的现场照片？")].map((v,i)=><button key={v} onClick={()=>{if(allowed)choose(i||!canBuild?'ask':'build');updateDraft(v);area.current?.focus()}}>{v}<ArrowUp/></button>)}
 </div>:messages.map(i=><article className="chatTurn" key={i.id}>
 <div className="chatUser">
 {i.image&&<button className="chatPhoto" onClick={()=>view(picture(i.id))}><img alt={tr("参考照片")} src={picture(i.id)}/></button>}
 <div>{i.text}</div></div>
 <div className="chatMeta"><span>{time(i)} {i.reply?i.build?tr("建模"):tr("咨询"):tr("本机保存")}</span>
 {i.own&&<Tool name={tr("编辑后重发")} run={()=>{updateDraft(i.text);area.current?.focus()}}><Pencil/></Tool>}
 <Tool name={tr("复制要求")} run={()=>copy(i.text,'u'+i.id)}>{copied==='u'+i.id?<Check/>:<Copy/>}</Tool></div>
 {i.reply?<div className="answer">
 <div className="chatAgent"><Box/>Codex {i.reply.status!=='answered'&&<span>{working(i)&&<LoaderCircle className="spin"/>}{tr(labels[i.reply.status])}</span>}</div>
 {i.reply.reason&&<Markdown skipHtml allowedElements={['p','strong','em','pre','code','ul','ol','li','blockquote','h1','h2','h3','br','hr']} unwrapDisallowed>{i.reply.reason}</Markdown>}
 <div className="chatActions">
 {i.reply.status==='built'&&<button onClick={()=>place.id==='minhang'?location.reload():close()}><Box/>{tr("查看当前沙盘")}</button>}
 {i.reply.asset&&<a href={'/models/'+i.reply.asset+'.glb'} download={place.name+'-'+i.id+'.glb'}><Download/>{tr("下载此版 GLB")}</a>}
 {i.reply.proposal&&<a href={'?place=minhang&review='+i.reply.proposal}>{tr("查看三维修订")}</a>}
 {i.own&&['failed','conflict','stopped','unconfirmed'].includes(i.reply.status)&&<button disabled={busy||!!active} onClick={()=>send(i.id,true,i.build)}><RotateCcw/>{tr("重试发送")}</button>}
 {i.own&&(working(i)||i.reply.status==='unconfirmed')&&<button disabled={busy} onClick={()=>send(i.id,false)}>{tr("查询进度")}</button>}
 {i.reply.reason&&<Tool name={tr("复制回复")} run={()=>copy(i.reply!.reason!,'r'+i.id)}>{copied==='r'+i.id?<Check/>:<Copy/>}</Tool>}
 </div></div>:canBuild&&i.own&&<div className="chatActions"><button disabled={busy||!!active} onClick={()=>send(i.id,true,true)}>{tr("按此要求建模")}</button></div>}
 </article>)}
 </div>
 <div className="chatFoot">
 {!following&&<button className="chatLatest" aria-label={tr("回到最新消息")} onClick={bottom}><ArrowDown/></button>}
 {error&&<div role="alert">{error}</div>}
 {active&&group(active)!==thread&&<button className="chatOther" onClick={()=>select(group(active))}>{tr("另一段对话正在处理，点击查看")}</button>}
 {thread==='visitors'?<button onClick={()=>select(crypto.randomUUID())}>{tr("开始自己的对话")}</button>:<div className="chatComposer">
 {anchor&&<div className="chatAnchor"><MapPin/>{tr("校园选点")}<Tool name={tr("移除选点")} run={clear}><X/></Tool></div>}
 {image&&<div className="chatAttachment"><button onClick={()=>view(image)}><img src={image} alt={tr("待发送图片")}/></button><Tool name={tr("移除图片")} run={()=>attach('')}><X/></Tool></div>}
 <textarea aria-label={tr("优化建议")} ref={area} rows={1} maxLength={limit} value={text} onChange={e=>updateDraft(e.target.value)}
 placeholder={active?tr("处理中，可以先写下一条…"):mode==='save'?tr("记录建议…"):mode==='ask'?tr("询问 Codex…"):tr("描述希望创建或修改的内容…")}
 onPaste={e=>{const f=e.clipboardData.files[0];if(f){e.preventDefault();readImage(f)}}}
 onKeyDown={e=>{
  e.stopPropagation()
  if(e.nativeEvent.isComposing||e.keyCode===229)return
  if(e.key==='Escape'){if(menu)options(false);else if(wide)expand(false);else close();return}
  if(e.key==='Enter'&&!e.shiftKey&&!matchMedia('(pointer: coarse)').matches){e.preventDefault();submit()}
  if(e.key==='Tab'&&!e.shiftKey&&!text&&!messages.length&&mode==='build'){e.preventDefault();updateDraft(hint)}
 }}/>
 <div className="chatToolbar">
 <input type="file" hidden accept="image/*" ref={file} onChange={e=>{const f=e.target.files?.[0];if(f)readImage(f);e.target.value=''}}/>
 <Tool name={tr("添加参考图片")} run={()=>file.current?.click()}><ImagePlus/></Tool>
 <label className="chatMode">{mode==='build'?<Box/>:mode==='ask'?<MessageCircle/>:<NotebookPen/>}
 <select value={mode} aria-label={tr("发送方式")} onChange={e=>{choose(e.target.value as Mode);sessionStorage.setItem(key+'.mode.'+thread,e.target.value)}}>
 {canBuild&&<option value="build">{tr("建模")}</option>}{allowed&&<option value="ask">{tr("咨询")}</option>}<option value="save">{tr("仅保存")}</option>
 </select><ChevronDown/></label>
 <span className="chatSpacer"/>{text.length>limit-100&&<small>{text.length}/{limit}</small>}
 <Voice label={tr("优化建议")} value={text} set={updateDraft} append rule={{kind:'text',limit}}/>
 {active&&thread===group(active)&&mode!=='save'?<button className="chatSend" aria-label={tr("停止当前处理")} title={tr("停止当前处理")} onClick={()=>stop(active)}><Square fill="currentColor"/></button>:<button className="chatSend" title={modeName} aria-label={modeName} disabled={!ready||!!active&&mode!=='save'} onClick={submit}><ArrowUp/></button>}
 </div></div>}
 <div className="chatNote">{mode==='save'?tr("仅保存在本机，项目维护者可见"):image?tr("发送时会把这张图片交给远端 Codex"):tr("Codex · 发送当前内容及最近六轮对话")}<span>{tr("Shift + Enter 换行")}</span></div>
 </div></>}
 {preview&&<button className="chatLightbox" aria-label={tr("关闭图片")} onClick={()=>view('')}><img src={preview} alt={tr("参考图大图")}/></button>}
 </section>,document.body)}
 </>
}
