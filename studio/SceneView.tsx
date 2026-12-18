import {useState,type ReactNode} from 'react'
import type {Walker} from './walk'
import {tr} from './locale'

export function useSceneMode(editor=false){
 const [state,set]=useState<'initial'|'browse'|'edit'|'collapsed'>(()=>{
  const review=new URLSearchParams(location.search).get('review')
  return editor||location.hash==='#login'||(review&&/^[1-9]\d*$/.test(review))?'edit':'initial'
 })
 return {
  browsing:state==='initial'||state==='browse',
  visited:state!=='initial',
  panelHidden:state!=='edit',
  join:()=>set('edit'),
  browse:()=>set('browse'),
  toggle:()=>set(state==='collapsed'?'edit':'collapsed')
 }
}
export type SceneMode=ReturnType<typeof useSceneMode>

export function ModeButton({mode}:{mode:SceneMode}){
 return <button type="button" className="backToTour" onClick={mode.browsing?mode.join:mode.browse}>
  {tr(mode.browsing?'参与共建':'返回浏览')}
 </button>
}

type Props={
 mode:SceneMode
 panel:string
 customTour?:boolean
 ready:boolean
 overview:()=>void
 selected?:boolean
 walking?:boolean
 movement?:()=>Walker|undefined
 className?:string
 shortcuts?:ReactNode
 children:ReactNode
}

export function SceneView({mode,panel,customTour,ready,overview,selected,walking,movement,className='',shortcuts,children}:Props){
 return <div className={'stage '+className+(mode.panelHidden?' wide':'')}>
  {children}
  {!(customTour&&mode.browsing)&&<div className="presets" role="group">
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
   {!mode.browsing&&<button className="panelToggle" aria-controls={panel} aria-expanded={!mode.panelHidden} onClick={mode.toggle}>{tr(mode.panelHidden?'展开面板':'收起面板')}</button>}
  </div>}
 </div>
}

export function ScenePanel({mode,id,className,children}:{mode:SceneMode,id:string,className?:string,children:ReactNode}){
 // Defer edit-only requests, then keep forms and active uploads mounted on mode switches.
 return <aside className={className} id={id} hidden={mode.panelHidden}>{mode.visited&&children}</aside>
}

export function SceneHeading({context,title,version}:{context:ReactNode,title:ReactNode,version:ReactNode}){
 return <div className="row sceneHeading">
  <div><small>{context}</small><h2>{title}</h2></div>
  {version!=null&&<em>{version}</em>}
 </div>
}
