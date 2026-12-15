import {useEffect,useState} from 'react'
import {kinds,nodes,routes,simulate,type Flow} from './power'

export function Station({go,close,back}:{back:()=>void,go:(i:number)=>void,close:()=>void}){
 const [minute,tick]=useState(0),[play,run]=useState(true),[dispatch,call]=useState(true)
 const [kind,choose]=useState<Flow>('energy')
 const [mini,fold]=useState(false)
 useEffect(()=>{
  if(!play)return
  if(minute>=15){run(false);return}
  const timer=setTimeout(()=>tick(minute+1),2000)
  return ()=>clearTimeout(timer)
 },[play,minute])
 const m=simulate(minute,dispatch)
 const links=routes(kind,m,m.reduction>0)
 const active=new Set(links.flatMap(([a,b])=>[a,b]))
 const values=[m.solar,m.purchase,m.charging,m.purchase,m.load,m.reduction]
 function restart(enabled:boolean){call(enabled);tick(0);run(true)}
 return <div className={'power '+kind+(play?'':' idle')}>
 <div id="network" data-kw={m.charging/5}>
 <svg width="100%" height="100%">{links.map(([a,b])=><g key={a+'-'+b}>
  <path data-from={a} data-to={b} className="under"/>
  <path data-from={a} data-to={b} className="flow"/>
  <path data-from={a} data-to={b} className="pulse"/>
 </g>)}</svg>
 {nodes.map((name,i)=>active.has(i)&&<button key={i} id={'site-'+i} className="site" onClick={()=>go(i===0?20:i===2?21:i===5?18:19)}>{name}<b>{kind==='energy'&&i!==1?values[i]+' kW':''}</b></button>)}
 </div>
 <div className="dashboard">
 <div className="powerTitle"><strong>主动虚拟电厂</strong><span>模拟演示</span><button onClick={()=>fold(!mini)} aria-label={mini?'展开面板':'收起面板'}>{mini?'＋':'−'}</button><button onClick={close} aria-label="关闭电厂">×</button></div>
 {!mini&&<>
 <div className="flowTabs">{(Object.keys(kinds) as Flow[]).map(k=><button key={k} onClick={()=>choose(k)} aria-pressed={kind===k}>{kinds[k]}</button>)}</div>
 <div className="meter"><span>{kind==='money'?'累计响应补偿':kind==='info'?'充电削峰指令':'电网购入功率'}</span>
 <strong>{kind==='money'?'¥ '+m.reward.toFixed(2):(kind==='info'?m.reduction:m.purchase)+' kW'}</strong></div>
 <div className="lines">{links.map(([a,b,value])=><div key={a+'-'+b}><span>{nodes[a]} → {nodes[b]}</span><b>{value}</b></div>)}</div>
 <p>{kind==='money'?'购电 0.82 元/度，削峰补偿 1.50 元/度，其中 80% 分给充电站。':kind==='info'?'聚合平台接收出力与负荷，按电网请求下发充电上限。':'屋顶光伏与外购电力共同供应楼宇和 5 台充电桩。'}</p>
 <div className="clock"><button onClick={()=>{if(minute===15)tick(0);run(!play)}}>{minute===15?'重播':play?'暂停':'播放'}</button><span>12:{String(minute).padStart(2,'0')}</span><small>{minute===15?'周期结束':dispatch?'削峰响应中':'常规运行'}</small></div>
 <input aria-label="模拟分钟" type="range" min="0" max="15" value={minute} onChange={e=>{run(false);tick(Number(e.target.value))}}/>
 <div className="response">累计削峰 {m.response.toFixed(2)} kWh<button onClick={()=>restart(!dispatch)}>{dispatch?'重演常规运行':'重演削峰响应'}</button></div>
 </>}
 <button onClick={back}>← 返回多楼联动</button>
 <div className="station">{['总览','光伏','充电桩','车位'].map((s,i)=><button key={s} onClick={()=>go(19+i)}>{s}</button>)}</div>
 <div className="station cars">{['特斯拉 Model 3','小鹏 P7','蔚来 ET5','理想 L9'].map((name,i)=><button key={name} onClick={()=>go(24+i)}>{name}</button>)}</div>
 </div></div>
}
