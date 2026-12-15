import {locale,tr} from './locale'
import {useState} from 'react'
import {Compass,Plus,MapPin,LoaderCircle,Home,ChevronDown} from 'lucide-react'
import {cell,adjacent,type Grid} from './explore'
export function Frontier({area,walking,visit}:{area:Grid,walking:boolean,visit:(x:number,z:number)=>void}){
 const [open,show]=useState(false)
 const {x,z,known,edge,loading,note}=area
 const unlocked=new Set(known)
 const gap=locale.startsWith('zh')?'':' '
 const title=(a:number,b:number)=>[(b-z)<0?tr("北"):b>z?tr("南"):'',a<x?tr("西"):a>x?tr("东"):''].join('')
 return <section className="frontier" aria-label={tr("探索地图")}>
 <button className="exploreOpen" aria-expanded={open} onClick={()=>show(!open)}><Compass/>{tr("探索街区")}<span>{known.length}</span><ChevronDown/></button>
 {open&&<div className="frontierCard">
 <div className="gridStats"><strong>{(known.length*.09).toFixed(2)} km²</strong><small>{tr("北 ↑")}</small></div>
 <div className="districtGrid">{Array.from({length:25},(_,i)=>{
  const a=x+i%5-2,b=z+Math.floor(i/5)-2,key=cell(a,b)
  const current=a===x&&b===z,done=unlocked.has(key)
  const next=!done&&adjacent.some(([dx,dz])=>unlocked.has(cell(a+dx,b+dz)))
  const label=current?tr("当前街区"):(done?tr("查看"):tr("探索"))+gap+title(a,b)+gap+tr("侧街区")+' '+key
  return <button key={key} disabled={!!loading||current||!done&&!next||walking&&(done||Math.abs(a-x)+Math.abs(b-z)!==1)} aria-label={label} title={label}
   className={current?'here':done?'seen':next?'next':''} onClick={()=>visit(a,b)}>
   {key===loading?<LoaderCircle className="spin"/>:current?<MapPin/>:a===0&&b===0?<Home/>:next?<Plus/>:null}
  </button>
 })}</div>
 <p>{walking?tr("选相邻的 + 展开，直接走过去。"):tr("点 + 向外探索，点绿色格子回访。")}</p>
 <small>{tr("每格 300 米 · 本浏览器保存")}<br/>{tr("外围为地图估算，不计入实景验收")}</small>
 {!walking&&(x!==0||z!==0)&&<button className="goHome" disabled={!!loading} onClick={()=>visit(0,0)}>{tr("回到起点")}</button>}
 </div>}
 {edge&&!loading&&<button className="unlockEdge" onClick={()=>visit(...edge)}>{tr("探索")}{gap}{title(...edge)}{gap}{tr("侧街区 →")}</button>}
 {(loading||note)&&<div className="exploreNote" aria-live="polite">{loading?tr("正在生成相邻街区…"):note}</div>}
 </section>
}
