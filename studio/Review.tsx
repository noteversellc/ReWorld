import {tr} from './locale'
import {review,type Choices,type Proposal} from '../src/parts'

export const exercise={
 base:{arch:{width:1.04,color:'#f6f4e9'},plaque:{width:3.73,color:'#725036'}},
 head:{arch:{width:1.46,color:'#f6f4e9'},plaque:{width:3.15,color:'#725036'}},
 proposal:{id:0,author:'example',note:tr("调整思源门主拱"),project:'minhang',base:1,state:'open',
  changes:{arch:{width:1.25,color:'#f6f4e9'}}} as Proposal
}
function colorName(value:string){
 const [r,g,b]=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16))
 const high=Math.max(r,g,b),low=Math.min(r,g,b)
 if(high-low<28)return high>235?tr("白色"):high<45?tr("黑色"):high>165?tr("浅灰色"):high<100?tr("深灰色"):tr("灰色")
 const hue=((high===r?(g-b):high===g?(b-r):(r-g))/(high-low)+(high===r?6:high===g?2:4))%6
 const tone=[tr("红"),tr("橙"),tr("黄"),tr("黄绿"),tr("绿"),tr("青绿"),tr("青"),tr("天蓝"),tr("蓝"),tr("紫"),tr("紫红"),tr("粉红")][Math.round(hue*2)%12]
 return (low>155?tr("浅"):high<130?tr("深"):'')+tone+tr("色")
}
export function Value({v}:{v:number|string}){
 return typeof v==='number'?<>{v.toFixed(2)} {tr("米")}</>:<span className="swatch" title={v}><i style={{backgroundColor:v}}/>{colorName(v)}</span>
}
type Props={
 result:ReturnType<typeof review>,proposal:Proposal,original:boolean,owner:boolean,disabled:boolean,
 choices:Choices,choose:(choices:Choices)=>void,compare:(value:boolean)=>void,
 finish:()=>void,back:()=>void,reject:()=>void,demo:boolean,done:boolean
}
export function Review({result,proposal,original,owner,disabled,choices,choose,compare,finish,back,reject,demo,done}:Props){
 const {items,decisions,missing,changed}=result
 const canChoose=owner||demo
 const needsEdit=proposal.photo&&!Object.keys(proposal.changes).length&&!items.some(i=>i.proposed!==i.from)
 const fallback=items.filter(i=>!i.needsChoice)
 const action=changed?tr("确认并发布"):tr("保留现状并结束审核")
 return <div className="review">
 <div className="row"><button className="textBtn" onClick={back}>{demo?tr("退出练习"):tr("‹ 全部建议")}</button>
 <small>{demo?tr("练习 · 不会发布"):canChoose?tr("仅预览，确认后才生效"):tr("由维护者决定")}</small></div>
 {done?<><h3>{tr("练习完成")}</h3><p>{tr("你选了")}<Value v={decisions[0].value}/>{tr("，铭牌仍是 3.15 米。实际沙盘没有改变。")}</p>
 <button className="primary" onClick={back}>{tr("回到工作台")}</button></>:<>
 <h3>{decisions.length?(canChoose?tr("哪种改法更合适？"):tr("这里有不同的改法")):proposal.note}</h3>
 {decisions.length>0&&<p>{tr("有人先改了这里，这条建议的改法不同。")} {canChoose?tr("点选下方方案，看哪种更像现场。"):tr("维护者会对照后选择，你不用重新提交。")}</p>}
 {decisions.map(d=><fieldset key={d.key}>
 <legend>{tr(d.label)} <span>{tr("原来是")}<Value v={d.from}/></span></legend>
 <div className="options">{(['current','proposed'] as const).map(which=>
 <button key={which} aria-pressed={d.choice===which} onClick={()=>{compare(false);choose({...choices,[d.key]:which})}}>
 <span>{which==='current'?tr("保留现在的"):tr("试用建议的")}{d.choice===which?' ✓':''}</span>
 <strong><Value v={d[which]}/></strong></button>)}</div>
 </fieldset>)}
 {fallback.length>0&&<div className="covered">
 {fallback.map(d=><div key={d.key}>{d.current===d.proposed?tr("双方一致"):d.choice==='current'?tr("自动保留"):tr("一并采用")} · {tr(d.label)} {d.choice==='proposed'?<><Value v={d.current}/> → </>:null}<Value v={d.value}/></div>)}
 </div>}
 {needsEdit&&<p>{owner?tr("对照照片，点取颜色或拖动宽度滑块，就能预览修改。"):tr("照片已交给维护者，等对方查看即可。")}</p>}
 {!needsEdit&&!missing&&<div className="summary">
 <strong>{changed?tr("确认后将更新"):tr("画面保持不变")}</strong>
 {items.filter(d=>d.value!==d.current).map(d=><div key={d.key}>{tr(d.label)}　<Value v={d.value}/></div>)}
 {!changed&&<div>{tr("这条建议将归档，不会覆盖已有修改。")}</div>}</div>}
 {changed&&<button className="wideBtn" aria-pressed={original} onClick={()=>compare(!original)}>{original?tr("回到预览"):tr("对比当前沙盘")}</button>}
 {canChoose&&<>
 <button disabled={disabled||missing>0||original} className="primary" onClick={finish}>
 {needsEdit?tr("请先对照照片调整"):missing?tr("还需选择")+missing+tr("项"):original?tr("先回到预览"):demo?tr("确认练习结果"):decisions.length?action:changed?tr("合并并发布"):tr("保留现状并结束审核")}</button>
 {!demo&&<div className="row"><button className="textBtn" disabled={disabled} onClick={back}>{tr("稍后再看")}</button>
 <button className="textBtn" disabled={disabled} onClick={reject}>{tr("退回建议")}</button></div>}
 </>}
 </>}
 </div>
}
