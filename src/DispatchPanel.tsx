import {useEffect,useState} from 'react'
import {Station} from './PowerPanel'
import {actions,calculate,resources,scenarios,targets} from './dispatch'

const modes=['镜像','回放','互动']
const layers=['能量流','资金流','价值流']
const money=(v:number)=>'¥'+v.toFixed(2)
export function PowerPanel({go,close,station}:{go:(i:number)=>void,close:()=>void,station:boolean}){
 const [freeze,stop]=useState(false)
 const [scene,select]=useState(0),[mode,switchMode]=useState(1),[layer,show]=useState(0)
 const [time,seek]=useState(0),[playing,play]=useState(true),[mini,fold]=useState(false)
 const [level,setLevel]=useState(2),[cars,setCars]=useState(3)
 const script=scenarios[scene],end=script.duration
 useEffect(()=>{
  if(!playing||station||time===end)return
  const id=setTimeout(()=>seek(time+1),end===60?500:1500)
  return ()=>clearTimeout(id)
 },[playing,time,end,station])
 const paused=freeze||(mode!==0&&!playing&&time<end)
 useEffect(()=>{
  if(station)return
  const svg=document.querySelector<SVGSVGElement>('#network svg')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function sync(){
   if(paused||reduced.matches)svg?.pauseAnimations()
   else svg?.unpauseAnimations()
  }
  sync()
  reduced.addEventListener('change',sync)
  return ()=>reduced.removeEventListener('change',sync)
 },[paused,station,layer])
 if(station)return <Station go={go} close={close} back={()=>go(23)}/>
 const m=calculate(scene,time,level,cars)
 const gap=m.target-m.actual
 const status=scene===2?'偏差 '+m.error.toFixed(1)+'%':gap<0?'超限 '+(-gap)+' kW':'余量 '+gap+' kW'
 const risk=scene===2?Math.abs(m.error)>5:gap<0
 const source=4+scene
 const names=['智能电网大楼','能源保障楼*','巴黎卓越工程师学院*','电院楼群','屋顶光伏','快充站','上海电网']
 const value=[m.actual,...m.kw,80-m.event,m.event,m.target]
 const edges=(layer===1&&scene!==2?[1,2,3]:[source,1,2,3]).map(i=>layer===1&&i!==source||layer===0&&i===5?[0,i]:[i,0])
 function reset(s:number,k:number){
  select(s);switchMode(k);setLevel(k===2?0:2);setCars(k===2?0:3)
  seek(k===0?Math.floor(scenarios[s].duration/2):k===2?scenarios[s].duration:0)
  play(k===1);go(23)
 }
 function tabs(labels:string[],active:number,onSelect:(i:number)=>void){
  return <div className="flowTabs">{labels.map((label,i)=><button key={label} aria-pressed={active===i} onClick={()=>onSelect(i)}>{label}</button>)}</div>
 }
 return <div className={'power dispatch '+['energy','money','info'][layer]+(paused?' idle':'')}>
 <div id="network" data-multi="true" data-cloud={scene===0?m.event/60:0} data-connected={scene===1?m.event/20:5} data-kw={scene===1?20:12}>
 <svg width="100%" height="100%" aria-hidden="true">{edges.map(([a,b])=>{
  const i=a||b,id='route-'+a+'-'+b
  const amount=layer===1?(i===source?m.award:m.paid[i-1]):layer===2&&i===source?m.cut:value[i]
  const duration=[2.1,3.4,2.8][layer]
  return <g key={layer+id} className={amount?'live':'dormant'}>
   <path id={id} data-from={a} data-to={b} className="under"/>
   <use href={'#'+id} className="rail"/>
   {amount>0&&[0,1].map(n=><g key={n} className="packet">
    <animateMotion dur={duration+'s'} begin={-(n*.5+i*.13)*duration+'s'} repeatCount="indefinite" rotate={layer===1?'0':'auto'}><mpath href={'#'+id}/></animateMotion>
    {layer===0?<><rect x="-25" y="-4" width="29" height="8" rx="4" fill="#23ffc0" opacity=".48"/><polygon points="-20,-1.8 -4,-2 -5,-5 6,0 -5,5 -4,2 -20,1.8" fill="white"/></>:layer===1?<><circle r="10" fill="#ffd378" stroke="#73440f" strokeWidth="1.5"/><text textAnchor="middle" y="4" fill="#502f06" fontSize="13" fontWeight="bold">¥</text></>:<><circle r="9" fill="#0e708b" stroke="#aff2ff" strokeWidth="2"/><polyline points="-4,-4 1,0 -4,4 1,0 5,0" fill="none" stroke="white" strokeWidth="2"/></>}
   </g>)}
  </g>
 })}</svg>
 {[0,1,2,3,source].map(i=><button className={'site'+(i===0&&layer===2&&m.cut?' receiving':'')} id={'site-'+i} key={i} onClick={()=>go(i===0?18:i===3?16:i===4?20:i===5?28:23)}>
 {names[i]}<b>{i===0?layer===2?status:layer===1?'支出 '+money(m.cost):'进线 '+m.actual+' kW':i===source&&layer===1&&scene===2?'奖励 '+money(m.award):i===source?(scene===2?'目标 ':'')+value[i]+' kW':layer===1?money(m.paid[i-1]):(layer===2?actions[i-1]+' ':'')+value[i]+' kW'}</b></button>)}
 </div>
 <div className="dashboard">
 <div className="powerTitle"><strong>主动虚拟电厂</strong><span>模拟演示</span><button onClick={()=>fold(!mini)} aria-label={mini?'展开面板':'收起面板'}>{mini?'＋':'−'}</button><button onClick={close} aria-label="关闭电厂">×</button></div>
 {!mini&&<>
 {tabs(scenarios.map(s=>s.name),scene,i=>reset(i,mode))}
 {tabs(modes,mode,i=>reset(scene,i))}
 <p>{script.event}{scene===0&&' 当前 '+(80-m.event)+' kW。'}</p>
 {mode===2&&<>
 {scene===1&&<div className="clock">接入快充车辆{[0,1,2,3].map(n=><button key={n} aria-pressed={n===cars} onClick={()=>setCars(n)}>{n} 辆</button>)}</div>}
 {tabs(['不调节','调节一半','全额调节'],level,setLevel)}
 </>}
 <div className="reading"><div>未调节<b>{m.before}</b></div><div>进线 kW<b>{m.actual}</b></div><div>{script.limit}<b>{m.target}</b></div></div>
 <div className="clock"><strong style={{color:risk?'#ffad88':'var(--accent)'}}>{status}</strong><span>调节需求 {m.need} kW</span></div>
 {scene===2&&<div className="quarters">{targets.map((v,i)=><span className={Math.min(3,Math.floor(time/15))===i?'now':''} key={v}>{i*15}–{i*15+15} 分<br/>{v} → {calculate(scene,15*i,level,cars).actual}</span>)}</div>}
 <div className="layerRow">{tabs(layers,layer,show)}<button aria-label={freeze?'开启动效':'关闭动效'} aria-pressed={!freeze} onClick={()=>stop(!freeze)}>动效{freeze?'关':'开'}</button></div>
 <div className="lines">{resources.map((name,i)=><div key={name}><span>{name}</span><b>{layer===1?money(m.paid[i]):actions[i]+' '+m.kw[i]+' kW'}</b></div>)}</div>
 <div className="settle">
 <div className="clock">累计调节成本<b>{money(m.cost)}</b></div>
 <div className="clock">{scene===0?'避免需量损失':scene===1?'单台运行':m.passed+'/4 段达标 · 奖励'}<b>{scene===0?money(m.avoided):scene===1?(risk?'存在过载风险':'未超限'):money(m.award)}</b></div>
 {scene!==1&&<div className="clock">累计净收益<b>{money(m.net)}</b></div>}
 </div>
 {mode===0?<p>镜像快照 · 第 {time} 分钟，未接入实测。</p>:<>
 <div className="clock"><button onClick={()=>{if(time===end)seek(0);play(time===end||!playing)}}>{time===end?'重播':playing?'暂停':'播放'}</button><span>{time} / {end} 分钟</span><span>{m.need===0?'监测中':level===0?'未成交':m.cut+' kW 已成交'}</span></div>
 <input aria-label="模拟分钟" type="range" min="0" max={end} value={time} onChange={e=>{play(false);seek(+e.target.value)}}/>
 </>}
 <small>* 点位示意 · 补偿 0.35 元/度{[' · 超限峰值按 30 元/kW 估算','',' · 达标奖励 1.5 元/度'][scene]}{mode===2?' · 选择将重算全程':''}</small>
 </>}
 {scene===1&&<div className="station terminals" aria-label="查看充电桩">{[0,1,2,3,4].map(i=><button key={i} onClick={()=>go(28+i)} data-active={i<m.event/20}>0{i+1} 号<b>{i<m.event/20?'20 kW':'待机'}</b></button>)}</div>}
 <div className="station"><button onClick={()=>go(23)}>联动全景</button><button onClick={()=>go(18)}>智能电网大楼</button><button onClick={()=>go(19)}>充电站演示</button></div>
 </div></div>
}
