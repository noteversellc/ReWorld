import type {Instruments} from './flight'
import {atriumView} from './navigation'
import {useEffect,useRef,useState} from 'react'
import {init} from './scene'
import {music} from './music'
import './style.css'
import {PowerPanel} from './DispatchPanel'
const paths=[
'M3 16l6-9 5 7 3-4 5 6M3 20h18M17 5h.1',
'M2 9l10-6 10 6H2M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
'M2 10q7-1 10-7 3 6 10 7H2M6 11v8m12-8v8M3 20h18M12 2v2',
'M9 5h6a7 7 0 0 1 0 14H9A7 7 0 0 1 9 5M9 8h6a4 4 0 0 1 0 8H9a4 4 0 0 1 0-8',
'M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5Q16 4 12 7v14',
'M12 5v14M5 12h14','M5 12h14','M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
'M3 12a9 9 0 1 0 3-6L3 9m0-6v6h6','M5 10v4m4-8v12m5-15v18m5-13v8',
'M12 17h.01M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
'M20 12H4m7-7-7 7 7 7','M14 2L4 14h7l-1 8 10-13h-7z','M12 2L3 21l9-5 9 5zM12 2v14']
function icon(i:number){return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[i]}/></svg>}
const zones=[
 ['西区湖畔',[0,1,14,2,4]],
 ['西区生活与运动',[11,3,17,10,12,15]],
 ['东区教学与科研',[18,9,6,atriumView,16,13]],
 ['东区湖畔与校门',[7,8]]
] as const
const labels=['思源湖','包玉刚图书馆','燕云亭','光明体育场','进入阅览室','校园全景','主图书馆','致远湖','南大门','东区教学楼群','西南学生公寓','思源门','西北科研区','东部实验区','包图正门','北部生活区','电院楼群','西南体育场','智能电网大楼']
labels[atriumView]='主馆中庭'
const links=({"#main-library":6,"#atrium":atriumView,"#south-gate":8,"#track":3,"#east-lake":7,"#residences":10,"#charging":21,"#bays":22,"#siyuan":11,"#vpp":23,"#smart-grid":18,"#library":1,"#pavilion":2,"#reading":4} as Record<string,number>)
links['#flight']=0

type Scene=Awaited<ReturnType<typeof init>>
export function useCampusTour(api:{current?:Scene},enabled:boolean,initialView=0){


 const [view,set]=useState(()=>enabled?(links[location.hash]??initialView):initialView)
 const [sound,toggle]=useState(false),[help,show]=useState(false),[state,load]=useState('正在构建校园…')
 const [vpp,power]=useState(view>=19&&view!==atriumView),prior=useRef(0)
 function switchPower(active:boolean,target:number){power(active);api.current?.power(active);go(target)}
 const [hud,report]=useState<Instruments|null>(null)
 const pilot=api.current?.pilot
 function launch(){dismiss();free(true);pilot?.start()}
 const [stage,progress]=useState('')
 const [menu,list]=useState(false)
 const [manual,free]=useState(false)
 const [room,enter]=useState(view===4||view===atriumView?view:0)
 const inside=room!==0
 const mainHall=room===atriumView
 function go(i:number){free(false);api.current?.go(i);set(i);show(false);list(false)}
 function start(canvas:HTMLCanvasElement,parts?:Parameters<typeof init>[6]){
  return init(canvas,view,(indoor,main)=>enter(indoor?(main?atriumView:4):0),()=>free(true),progress,report,parts)
   .then(a=>{
    api.current=a
    a.power(vpp)
    load('')
    if(enabled&&location.hash==='#flight')a.pilot.start()
   }).catch(e=>{console.error(e);progress('');load('载入失败，请检查 WebGL 支持并点击重试');throw e})
 }
 function dismiss(){list(false);show(false)}
 function pause(){
  dismiss()
  pilot?.stop()
  if(vpp){power(false);api.current?.power(false);api.current?.releaseView()}
  if(sound){toggle(false);void music(false)}
  free(true)
 }
 useEffect(()=>{
  if(!enabled)return
  function escape(e:KeyboardEvent){
   if(e.key!=='Escape'||e.defaultPrevented||hud||!api.current)return
   if(help||menu){dismiss();return}
   switchPower(false,5)
  }
  function followLink(){
   const target=links[location.hash]??initialView
   if(location.hash==='#flight'){
    power(false)
    api.current?.power(false)
    api.current?.releaseView()
    launch()
   }else switchPower(target>=19&&target!==atriumView,target)
  }
  window.addEventListener('keydown',escape)
  window.addEventListener('hashchange',followLink)
  return ()=>{
   window.removeEventListener('keydown',escape)
   window.removeEventListener('hashchange',followLink)
  }
 },[enabled,hud,help,menu])
 const controls=<>
 <header><div className="stamp">交<br/>大</div><div><h1>上海交通大学</h1><small>闵行校区 · 三维沙盘</small></div></header>
 <aside>{document.documentElement.dataset.community==='true'&&<a className="tourEarth" href="/earth" title="地球选点" aria-label="地球选点"><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" fill="none" strokeWidth="1.6"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg></a>}<button className={sound?'playing':''} onClick={async()=>{await music(!sound);toggle(!sound)}} aria-pressed={sound}>{icon(9)}{sound?'关闭音乐':'开启音乐'}</button>
 <button title="操作说明" onClick={()=>{list(false);show(!help)}}>{icon(10)}</button>
 <button title="切换全屏" onClick={()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()}>{icon(7)}</button></aside>
 {help&&hud&&<article><strong>无人机飞行</strong><p>拖动画面或按方向键转向、俯仰。W / S 前进后退，A / D 左右平移，E 上升、Q 下降。按住 Shift 加速。</p><p>航线经过思源湖、智能电网大楼、致远湖和主图书馆。拖动或移动可接管，空格悬停，Esc 原地退出。高度为沙盘参考值。</p></article>}
 {help&&!hud&&<article><strong>漫游指南</strong><p>拖动旋转，滚轮向指针处缩放，双击靠近，右键拖动平移。触屏可双指缩放和平移。</p><p>W A S D 移动，Q / E 降低或升高。主图书馆可从南侧广场进入中庭。包图底层可从北门穿过通道到湖边，室内拖动环顾，滚轮前后移动。Esc 返回全景。打开「片区导览」可直达各处。</p>参照闵行校区平面图，楼宇与室内为艺术化设计，位置仅供游览。充电区参照上海应用技术大学奉贤校区公开资料模拟，点位与设备配置为演示设定。<p>车辆模型 <a href="https://sketchfab.com/3d-models/2024-tesla-model-3-fd22be415215453693d67e33aa7812d0" target="_blank" rel="noreferrer">2024 Tesla Model 3</a> · RBLXSupercars，转载者 brandonleong28，<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>。已调整尺寸、朝向和材质。</p></article>}
 {!hud&&<section>{['放大','缩小','重置视角'].map((s,i)=><button key={s} title={s} onClick={()=>i===2?go(inside?room:view):api.current?.zoom(i===0?.78:1.28)}>{icon(5+i)}</button>)}</section>}
 {view===5&&!manual&&!menu&&!help&&[18,0,6,7,12,13,10,9,15,17,3].map(i=><button key={i} className="pin" data-pin={i} onClick={()=>go(i)}>{labels[i]}</button>)}
 {!inside&&menu&&<div className="zones">{zones.map(([title,items])=><div key={title}><h2>{title}</h2>{items.map(i=><button key={i} className={view===i?'selected':''} onClick={()=>go(i)}>{labels[i]}</button>)}</div>)}</div>}
 {hud&&pilot?<div className="air">
 <div className="readouts">
 <span><b>{hud.alt}</b> m<small>高度</small></span>
 <span className="compass"><svg width="21" height="21" viewBox="0 0 24 24" style={{transform:'rotate('+hud.heading+'deg)'}}><path d={paths[13]} fill="currentColor"/></svg>{['北','东北','东','东南','南','西南','西','西北'][Math.round(hud.heading/45)%8]} {String(hud.heading).padStart(3,'0')}°</span>
 <span><b>{hud.speed}</b> m/s<small>速度</small></span>
 </div>
 <div className="reticle" aria-hidden="true">＋</div>
 <div className="flight-status">{hud.status||(hud.auto?'环校巡航':'自由飞行')}</div>
 {['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ'].map((code,i)=>
  <button className={'hold pad'+i} key={code} aria-label={['前进','左移','后退','右移','上升','下降'][i]}
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pilot.hold(code,true)}}
   onLostPointerCapture={()=>pilot.hold(code,false)}>{['↑','←','↓','→','升','降'][i]}</button>)}
 <footer><nav>
 <button aria-pressed={hud.auto} onClick={e=>{e.currentTarget.blur();pilot.tour()}}>{hud.auto?'悬停':'自动巡航'}</button>
 <button aria-pressed={hud.fast} onClick={e=>{e.currentTarget.blur();pilot.toggleSpeed()}}>{hud.fast?'高速':'常速'}</button>
 <button onClick={()=>{show(false);pilot.stop()}}>{icon(11)}退出飞行</button>
 </nav><div className="flight-help">WASD 移动　 Q / E 升降　 拖动转向　 空格悬停　 Esc 退出</div></footer>
 </div>:vpp?<PowerPanel station={view>=19&&view!==23&&view<28} close={()=>switchPower(false,prior.current)} go={go}/>:<footer><nav>{inside?<button onClick={()=>go(mainHall?6:1)}>{icon(11)}{mainHall?'退出中庭':'退出阅览室'}</button>:<>
 <button onClick={()=>go(5)} className={!manual&&view===5?'selected':''}>{icon(0)}校园全景</button>
 <button aria-expanded={menu} onClick={()=>{show(false);list(!menu)}}>{icon(1)}片区导览</button>
 <button className={!manual&&view===0?'selected':''} onClick={()=>go(0)}>{icon(2)}思源湖</button>
 <button className="launch" onClick={launch}>{icon(13)}飞行模式</button>
 <button onClick={()=>{prior.current=view;switchPower(true,23)}}>{icon(12)}虚拟电厂</button>
 <button onClick={()=>go(view===6?atriumView:4)}>{icon(4)}{view===6?'进入中庭':'进入阅览室'}</button></>}</nav>
 <div>{inside?(mainHall?'主馆中庭':'包玉刚图书馆')+'　·　拖动环顾　 WASD 移动':(manual||view===4?'自由浏览':labels[view])+'　 ·　 双击靠近　 ·　 滚轮缩放'}</div></footer>}
 {stage&&!state&&<button className="loading-detail" onClick={()=>stage.includes('失败')&&location.reload()}>{stage}</button>}
 {state&&<main onClick={()=>state.includes('失败')&&location.reload()}>{stage||state}</main>}
 </>
 return {controls,start,dismiss,pause}
}
