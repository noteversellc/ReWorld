import type {ReactNode} from 'react'
import type {Walker} from './walk'
import {tr} from './locale'

type Props={
 browsing?:boolean
 panel:string
 collapsed:boolean
 collapse:(value:boolean)=>void
 ready:boolean
 overview:()=>void
 selected?:boolean
 walking?:boolean
 movement?:()=>Walker|undefined
 className?:string
 shortcuts?:ReactNode
 children:ReactNode
}

export function SceneView({browsing,panel,collapsed,collapse,ready,overview,selected,walking,movement,className='',shortcuts,children}:Props){
 return <div className={'stage '+className+(collapsed?' wide':'')}>
  {children}
  {!browsing&&<div className="presets" role="group">
   <div className="sceneCommands">
    {walking?<>{[['a','左移'],['w','前进'],['s','后退'],['d','右移']].map(([key,label])=>
     <button key={key} className="moveKey" onPointerDown={e=>{
      e.currentTarget.setPointerCapture(e.pointerId)
      movement?.()?.move(key,true)
     }} onLostPointerCapture={()=>movement?.()?.move(key,false)}>{tr(label)}</button>)}
     <button onClick={()=>movement?.()?.stop()}>{tr('退出漫游')}</button></>:<>
     {shortcuts}
     <button disabled={!ready} aria-pressed={selected} onClick={overview}>{tr('全景')}</button>
     {movement&&<button className="enterWalk" disabled={!ready} onClick={()=>movement()?.start()}>{tr('进入漫游')}</button>}
    </>}
   </div>
   <button className="panelToggle" aria-controls={panel} aria-expanded={!collapsed} onClick={()=>collapse(!collapsed)}>{tr(collapsed?'展开面板':'收起面板')}</button>
  </div>}
 </div>
}

export function SceneHeading({context,title,version}:{context:ReactNode,title:ReactNode,version:ReactNode}){
 return <div className="row sceneHeading">
  <div><small>{context}</small><h2>{title}</h2></div>
  {version!=null&&<em>{version}</em>}
 </div>
}
