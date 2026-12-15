import {tr,locale} from './locale'
import {useEffect,useRef,useState} from 'react'
import {ScanEye,X,RefreshCw,Download} from 'lucide-react'
export type Report={versions:string[],best:string,version:string,hash:string,original:string,offline?:boolean,matched:number,changes:string,assumptions:string,issues:string,next:string,phase:string,rounds:number,updated:number,sources:{title:string,url:string,date:string}[]}
const labels:Record<string,string>={research:"正在检索资料",design:"正在编写建模代码",repair:"正在修复建模代码",render:"正在渲染",audit:"正在比对实景",deferred:"额度或服务检查暂停",iterating:"继续迭代中",awaiting_sources:"等待新证据",review_required:"待人工核验",retry:"等待重试"}
export function Restoration({compare,preview,report}:{report?:Report,compare:(v?:string)=>void,preview?:string}){
 const modal=useRef<HTMLDialogElement>(null)
 const [data,set]=useState<Report>(),[busy,wait]=useState(false),[error,warn]=useState('')
 useEffect(()=>{if(report)set(report)},[report])
 async function sync(version?:string){
  wait(true);warn('')
  try{
   const response=await fetch('/api/restoration',{method:'POST',body:JSON.stringify({version})})
   if(!response.ok)throw Error(await response.text())
   set(await response.json())
  }catch(e){warn((e as Error).message)}
  finally{wait(false)}
 }
 return <>
 <button className="researchOpen" onClick={()=>{modal.current?.showModal();sync()}}><ScanEye size={17}/>{tr("复原进度")}</button>
 {preview&&data&&<>
 <button onClick={()=>compare(preview===data.hash?data.original:data.hash)}>{preview===data.hash?tr("对照初始版"):tr("查看迭代版")}</button>
 <button onClick={()=>compare()}>{tr("退出对照")}</button>
 </>}
 <dialog className="voiceBox researchPanel" ref={modal}>
 <div className="row"><h3>{tr("学道街 · 后台复原")}</h3><button aria-label={tr("关闭进度")} onClick={()=>modal.current?.close()}><X size={16}/></button></div>
 {busy&&<p>{tr("正在核对远程记录和模型文件…")}</p>}{error&&<p role="alert">{error}</p>}
 {data&&<>
 <p>{data.offline?tr("上次同步记录"):tr(labels[data.phase]||data.phase)} · {new Date(data.updated*1000).toLocaleString(locale)}</p>
 <strong>{tr("实景匹配")} {data.matched} {tr("/ 4 个机位 · 尚未通过照片级验收")}</strong>
 <p>{tr("累计完成")} {data.rounds} {tr("轮，自动选用")} {data.best||data.version}{tr("。原沙盘保留。")}</p>
 <label>{tr("查看版本")}<select aria-label={tr("复原版本")} value={data.version} disabled={busy} onChange={e=>sync(e.target.value)}>
 {(data.versions||[data.version]).map((v,i)=><option value={v} key={v}>{v}{v===data.best?tr("· 当前候选"):i===0?tr("· 最新试验版"):tr("· 试验版")}</option>)}
 </select></label>
 <p>{data.changes}</p>
 <button className="primary" disabled={busy} onClick={()=>{compare(data.hash);modal.current?.close()}}>{data.version===data.best?tr("查看候选并对比初始版"):tr("查看试验版并对比初始版")}</button>
 <details open><summary>{tr("待核实与差异")}</summary><p>{data.assumptions}</p><p>{data.issues}</p></details>
 <details><summary>{tr("下一轮计划")}</summary><p>{data.next}</p></details>
 <details><summary>{tr("图片来源 ·")} {data.sources.length}</summary>{data.sources.map((r,i)=><a key={i} target="_blank" rel="noreferrer" href={r.url}>{r.title} ↗</a>)}</details>
 <a href={'/models/'+data.hash+'.glb'} download={tr("学道街-")+data.version+'.glb'}><Download size={15}/> {tr("下载候选 GLB")}</a>
 </>}
 <button disabled={busy} onClick={()=>sync()}><RefreshCw size={14}/> {tr("刷新")}</button>
 </dialog>
 </>
}
