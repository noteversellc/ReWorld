import {tr,locale} from './locale'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {parseVoice,type Rule} from './parseVoice'

interface Engine{
 lang:string
 interimResults:boolean
 continuous:boolean
 start():void
 stop():void
 abort():void
 onstart:()=>void
 onend:()=>void
 onerror:(event:{error:string})=>void
 onresult:(event:{results:ArrayLike<{0:{transcript:string},isFinal:boolean}>})=>void
}
type EngineType=new()=>Engine
function recognizer(){
 const host=window as Window&{SpeechRecognition?:EngineType,webkitSpeechRecognition?:EngineType}
 return host.SpeechRecognition||host.webkitSpeechRecognition
}
const failures:Record<string,string>={
 'not-allowed':"未获得麦克风权限。请在浏览器的网站设置中允许麦克风，或直接打字。",
 'service-not-allowed':"浏览器没有开放语音识别服务，请用键盘听写。",
 'no-speech':"没有听清，请靠近麦克风再试。",
 'audio-capture':"未找到可用麦克风，请检查设备。",
 network:"语音服务连接失败。请检查网络，或改用键盘听写。",
 'language-not-supported':"当前设备不支持普通话识别，请使用键盘听写。"
}
type Props={label:string,value:string,rule:Rule,set:(value:string)=>void,disabled?:boolean,append?:boolean}
export function Voice({label,value,rule,set,disabled,append=false}:Props){
 const dialog=useRef<HTMLDialogElement>(null),engine=useRef<Engine|null>(null)
 const timer=useRef<number>()
 const [state,status]=useState<'idle'|'starting'|'listening'|'ending'>('idle')
 const [active,open]=useState(false),[text,write]=useState(''),[error,show]=useState('')
 const [add,toggle]=useState(append)
 const [undo,remember]=useState<{before:string,after:string}>()
 const running=state!=='idle',supported=!!recognizer()
 useEffect(()=>{if(undo&&undo.after!==value)remember(undefined)},[value,undo])
 function abort(){
  clearTimeout(timer.current)
  const current=engine.current
  engine.current=null
  current?.abort()
 }
 function close(){
  abort();dialog.current?.close();status('idle');open(false)
 }
 useEffect(()=>{
  if(!active)return
  dialog.current!.showModal()
  const hide=()=>{if(document.hidden){abort();status('idle');show(tr("已停止收音。可以继续编辑或重新说。"))}}
  document.addEventListener('visibilitychange',hide)
  return ()=>{document.removeEventListener('visibilitychange',hide);abort()}
 },[active])
 function start(){
  const Speech=recognizer()
  if(engine.current||!Speech)return
  show('');status('starting')
  try{
   const session=new Speech()
   engine.current=session
   session.lang=locale;session.interimResults=true;session.continuous=false
   let heard=false
   function finish(reason?:string){
    if(engine.current!==session)return
    clearTimeout(timer.current);engine.current=null;status('idle')
    if(reason)show(reason)
    else if(!heard)show(tr(failures['no-speech']))
   }
   session.onstart=()=>{if(engine.current===session)status('listening')}
   session.onresult=e=>{
    if(engine.current!==session)return
    const transcript=Array.from(e.results,r=>r[0].transcript).join('').trim()
    if(transcript){heard=true;write(transcript)}
   }
   session.onerror=e=>finish(tr(failures[e.error]||"")||tr("识别中断，请重试或直接输入。"))
   session.onend=()=>finish()
   timer.current=window.setTimeout(()=>{finish(tr("已停止收音，请核对内容。"));session.abort()},45000)
   session.start()
  }catch{abort();status('idle');show(tr("无法启动麦克风，请检查浏览器权限。"))}
 }
 function stop(){
  const session=engine.current
  if(!session)return
  status('ending')
  clearTimeout(timer.current)
  timer.current=window.setTimeout(()=>{abort();status('idle')},3500)
  try{session.stop()}catch{abort();status('idle')}
 }
 const space=locale.startsWith('zh')?'':' '
 const example=rule.kind==='latitude'?tr("北纬三十一点二零二"):rule.kind==='longitude'?tr("东经一百二十一点四三二"):rule.kind==='width'?rule.min<1?tr("一米二五"):tr("三米五"):rule.kind==='color'?tr("米白色、砖红色、深棕色"):append?tr("门口铭牌的颜色偏深"):tr("徐汇校区")
 let parsed='',invalid=''
 if(text.trim()){
  try{parsed=parseVoice((add?value:'')+text.trim(),rule)}
  catch(e){invalid=locale==='zh-CN'?(e as Error).message:tr('请核对输入格式和范围')}
 }
 return <>
 <button type="button" title={tr("语音输入")+space+label} aria-label={tr("语音输入")+space+label} className="mic" disabled={disabled}
 onClick={()=>{write('');show('');toggle(append);open(true)}}>
 <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
 <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg></button>
 {undo&&undo.after===value&&<button className="voiceUndo" type="button" aria-label={tr("撤销语音输入")+space+label} onClick={()=>{set(undo.before);remember(undefined)}}>{tr("撤销")}</button>}
 {active&&createPortal(<dialog ref={dialog} className="voiceBox" aria-label={tr("语音输入")+space+label}
 onCancel={e=>{e.preventDefault();close()}}>
 <div className="row"><h3>{tr("语音输入 ·")} {label}</h3><button onClick={close}>{tr("取消")}</button></div>
 <p>{tr("试着说「")} {example}{['en-US','es-ES','ko-KR'].includes(locale)?'”':'」'}</p>
 {supported?<><p>{tr("普通话识别由浏览器提供，可能联网处理语音。工作台不保存录音。")}</p>
 <button className={'primary '+(running?'listening':'')} disabled={state==='ending'} onClick={running?stop:start}>
 {state==='starting'?tr("正在连接 · 点击停止"):state==='listening'?tr("正在听 · 说完点这里"):state==='ending'?tr("正在识别…"):text?tr("重新说"):tr("开始说话")}</button></>:<p role="alert">{tr("当前浏览器不支持直接识别。可以在下方使用系统键盘的听写功能，或直接打字。")}</p>}
 {error&&<p role="alert">{error}</p>}
 <textarea aria-label={tr("识别内容")} rows={3} placeholder={tr("识别后可在这里修改")} readOnly={running} value={text} onChange={e=>{write(e.target.value);show('')}}/>
 {append&&value&&<label className="append"><input type="checkbox" checked={add} onChange={e=>toggle(e.target.checked)}/>{tr("接在原说明后面")}</label>}
 {!running&&invalid&&<p role="alert">{invalid}</p>}
 {!running&&parsed&&<p aria-live="polite" className="voiceResult">{tr("将填入")} {rule.kind==='color'&&<span style={{background:parsed}}/>}{parsed}{rule.kind==='width'?tr("米"):''}</p>}
 <button className="primary" disabled={running||!parsed||disabled} onClick={()=>{remember({before:value,after:parsed});set(parsed);close()}}>{tr("填入")}{space}{label}</button>
 </dialog>,document.body)}
 </>
}
export function Dictate({label,value,set,rule,placeholder,append,disabled}:Props&{placeholder?:string}){
 return <div className="dictate">
 <input type={rule.kind==='text'?'text':'number'} aria-label={label} value={value} placeholder={placeholder} disabled={disabled}
 maxLength={rule.kind==='text'?rule.limit:undefined} onChange={e=>set(e.target.value)}/>
 <Voice {...{label,value,set,rule,append,disabled}}/>
 </div>
}
