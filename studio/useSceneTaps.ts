import {useCallback,useEffect,useRef,type PointerEvent,type MouseEvent} from 'react'

type PointAction=(x:number,y:number)=>void

export function useSceneTaps(pick:PointAction,zoom:PointAction){
 const start=useRef<{x:number,y:number,second:boolean}>()
 const pending=useRef<{x:number,y:number,type:string,timer:number}>()
 const lastTouch=useRef(-Infinity)
 const cancel=useCallback(()=>{
  window.clearTimeout(pending.current?.timer)
  pending.current=undefined
  start.current=undefined
 },[])
 useEffect(()=>cancel,[cancel])
 return {cancel,handlers:{
  onPointerDown(e:PointerEvent){
   const previous=pending.current
   cancel()
   const {clientX:x,clientY:y,pointerType:type}=e
   const second=!!previous&&previous.type===type&&Math.hypot(previous.x-x,previous.y-y)<(type==='touch'?28:8)
   if(e.isPrimary&&e.button===0)start.current={x,y,second}
  },
  onWheel:cancel,onPointerCancel:cancel,
  onPointerMove(e:PointerEvent){
   const a=start.current
   if(a&&Math.hypot(e.clientX-a.x,e.clientY-a.y)>6)start.current=undefined
  },
  onPointerUp(e:PointerEvent){
   const tap=start.current
   start.current=undefined
   if(!tap||!e.isPrimary||e.button!==0)return
   const {clientX:x,clientY:y,pointerType:type}=e
   if(tap.second){
    if(type==='touch'){
     lastTouch.current=performance.now()
     zoom(x,y)
    }
    return
   }
   const timer=window.setTimeout(()=>{pending.current=undefined;pick(x,y)},350)
   pending.current={x,y,type,timer}
  },
  onDoubleClickCapture(e:MouseEvent){
   // The standalone campus viewer also listens for native double clicks.
   e.stopPropagation()
   cancel()
   if(performance.now()-lastTouch.current>500)zoom(e.clientX,e.clientY)
  }
 }}
}
