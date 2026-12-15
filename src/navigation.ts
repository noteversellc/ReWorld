import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
const passage=[
 v(0,2.4,-110),v(0,2.4,-104),v(0,4.24,-97.6),v(0,4.24,-90),
 v(0,2.39,-84),v(0,2.39,-82),v(-10,2.39,-82),v(-10,2.39,-77),
 v(-10,2.39,-72),v(-10,2.39,-64),v(-10,2.39,-58)
]
export const atriumView=33
export function inAtrium(p:T.Vector3){
 return p.y<5.08&&p.z<=-255.95&&p.z>=-277.85&&Math.abs(p.x-766.5)<4.16
}
export function inLibrary(p:T.Vector3){
 if(inAtrium(p))return true
 if(p.y>4.87)return false
 return (Math.abs(p.x+12.5)<9&&p.z>=-76.4&&p.z<=-64.4)
  ||(Math.abs(p.x+10)<2.2&&p.z< -76.4&&p.z>=-84)
  ||(p.x>=-12.2&&p.x<=2.2&&p.z>=-84&&p.z<=-80)
  ||(Math.abs(p.x)<2.2&&p.z< -80&&p.z>=-95.2)
}
export function floorHeight(p:T.Vector3){
 if(Math.abs(p.x-766.5)<11&&p.z< -238&&p.z> -285)return .78
 if(Math.abs(p.x)<14&&p.z<=-94&&p.z>=-103.7)
  return .55+2.12*T.MathUtils.clamp((p.z+103.5)/5.65,0,1)
 if(Math.abs(p.x)<2.3&&p.z<=-84&&p.z> -94)
  return .74+1.93*T.MathUtils.clamp((-p.z-84)/6,0,1)
 if(inLibrary(p))return .74
 if(Math.abs(p.x+12.5)<9&&p.z>=-64.4&&p.z<=-53)return .55+.19*T.MathUtils.smoothstep(-p.z,53,56)
 return .55
}

export function navigate(camera:T.PerspectiveCamera,canvas:HTMLCanvasElement,controls:OrbitControls,world:T.Group,views:number[][],onInside:(inside:boolean,atrium:boolean)=>void,onManual=()=>{}){
 let flight:((t:number)=>void)|undefined
 let suspended=false,indoor=false,dragging=false
 let speed=0
 const keys=new Set<string>()
 const forward=v(0,0,0),right=v(0,0,0),delta=v(0,0,0)
 const cast=new T.Raycaster(),cursor=new T.Vector2()
 controls.zoomToCursor=true
 const cancel=()=>{flight=undefined;speed=0}
 const manual=()=>{cancel();onManual()}
 controls.addEventListener('start',manual)
 window.addEventListener('blur',()=>keys.clear())
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('keydown',e=>{
  if((typeof HTMLElement!=='undefined'&&e.target instanceof HTMLElement&&e.target.closest('input,select,textarea'))||suspended||e.ctrlKey||e.metaKey||e.altKey||!/^Key[WASDQE]$/.test(e.code))return
  manual();keys.add(e.code)
 })
 const look=new T.Euler(0,0,0,'YXZ')
 function orient(){
  camera.getWorldDirection(forward)
  controls.target.copy(camera.position).addScaledVector(forward,2)
 }
 canvas.addEventListener('pointerdown',e=>{
  if(suspended)return
  manual()
  if(!indoor)return
  dragging=true;canvas.setPointerCapture(e.pointerId)
  look.setFromQuaternion(camera.quaternion,'YXZ')
 },true)
 canvas.addEventListener('pointermove',e=>{
  if(!dragging||!indoor)return
  look.y-=e.movementX*.004
  look.x=T.MathUtils.clamp(look.x-e.movementY*.004,-1.5,1.5)
  camera.quaternion.setFromEuler(look);orient()
 })
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>dragging=false)
 canvas.addEventListener('wheel',e=>{
  if(!indoor&&!flight)return
  cancel()
  if(indoor){e.preventDefault();speed=T.MathUtils.clamp(-e.deltaY*.032,-4,4)}
 },{capture:true,passive:false})

 function aerial(start:T.Vector3,end:T.Vector3,t:number){
  const d=start.distanceTo(end)
  const p=start.clone().lerp(end,d>52?T.MathUtils.smoothstep(t,.17,.83):t)
  const altitude=Math.min(470,Math.max(0,d*.29))
  p.y+=Math.sin(t*Math.PI)*altitude
  if(d>52){
   const lift=T.MathUtils.smoothstep(t,0,.19)*T.MathUtils.smoothstep(1-t,0,.19)
   p.y+=Math.max(0,40-p.y)*lift
  }
  return p
 }
 function glide(end:T.Vector3,focus:T.Vector3,enter:boolean,instant=false,focusOnly=false){
  const start=camera.position.clone(),startFocus=controls.target.clone()
  const origin=performance.now()
  controls.enableDamping=false
  if(!indoor)controls.update()
  controls.enableDamping=true
  dragging=false
  const main=inAtrium(end)
  const fromMain=inAtrium(start)
  const within=inLibrary(start)&&enter&&main===fromMain
  const departing=inLibrary(start)&&!within
  const outside=v(766.5,2.43,-247)
  const arrival=main?outside:passage[10]
  // Fly over the roof, then follow the open aisle rather than cutting through the facade.
  const route:T.Vector3[]=[]
  if(departing&&fromMain){
   route.push(v(766.5,2.43,Math.min(start.z,-259)),v(766.5,2.43,-255),outside)
  }else if(departing){
   if(start.z< -84)route.push(v(0,start.y,start.z),...passage.slice(3,6).filter(p=>p.z>start.z))
   if(start.z<=-78)route.push(passage[6])
   route.push(v(-10,2.39,Math.max(-81,start.z)),passage[10])
  }
  const leavePath=departing?new T.CatmullRomCurve3([start,...route]):null
  const source=leavePath?route[route.length-1]:start
  const dest=enter&&!within?arrival:end
  const leaveTime=leavePath?Math.min(1600,leavePath.getLength()*58):0
  const travelTime=source.equals(dest)?0:Math.min(1760,650+source.distanceTo(dest)*1.4)
  const enterTime=enter&&!within?1060:0
  const total=leaveTime+travelTime+enterTime
  const facing=arrival.clone().add(v(0,0,-12))
  flight=t=>{
   const elapsed=instant?total:Math.max(0,t-origin)
   if(elapsed>=total){
    camera.position.copy(end);controls.target.copy(focus)
    flight=undefined
   }else if(leavePath&&elapsed<leaveTime){
    const s=T.MathUtils.smoothstep(elapsed,0,leaveTime)
    camera.position.copy(leavePath.getPointAt(s))
    controls.target.lerpVectors(startFocus,arrival.clone().add(v(0,0,10)),s)
   }else if(elapsed<leaveTime+travelTime){
    const s=T.MathUtils.smoothstep(elapsed,leaveTime,leaveTime+travelTime)
    if(within||focusOnly)camera.position.lerpVectors(source,dest,s)
    else camera.position.copy(aerial(source,dest,s))
    controls.target.lerpVectors(departing?arrival.clone().add(v(0,0,10)):startFocus,enter&&!within?facing:focus,s)
   }else{
    const s=T.MathUtils.smoothstep(elapsed,leaveTime+travelTime,total)
    camera.position.lerpVectors(arrival,end,s)
    const angle=main?0:Math.PI*s
    controls.target.copy(camera.position).add(v(-Math.sin(angle)*6,main?(focus.y-end.y)*s:-.8*s,-Math.cos(angle)*6))
   }
   camera.lookAt(controls.target)
  }
  flight(origin)
 }
 function go(i:number,instant=false){
  keys.clear();cancel()
  const p=new T.Vector3().fromArray(views[i]),q=new T.Vector3().fromArray(views[i],3)
  if(i===atriumView)return glide(p,q,true,instant)
  if(i===6&&camera.aspect<1){p.set(786,46,-125);q.set(739,16,-255)}
  else if(i===8)p.sub(q).multiplyScalar(Math.max(1,.815/camera.aspect)).add(q)
  else if(i===11)p.sub(q).multiplyScalar(Math.max(1,1.42/camera.aspect)).add(q)
  else if(i>=28){
   if(innerWidth<=740){q.z-=.28;p.z-=.28}
   p.sub(q).multiplyScalar(Math.max(1,.62/camera.aspect)).add(q)
  }
  else if(i===21||i>=24){
   if(innerWidth<=740){q.z-=.815;p.z-=.815}
   p.sub(q).multiplyScalar(Math.max(1,1.13/camera.aspect)).add(q)
  }
  else if(i===23)p.sub(q).multiplyScalar(Math.max(1,(innerWidth<=740?.92:1.38)/camera.aspect)).add(q)
  else if(i===19&&camera.aspect<1){p.set(836,223,364);q.set(836,0,186)}
  else if(i===5)p.sub(q).multiplyScalar(Math.max(1,1.53/camera.aspect)).add(q)
  else if(i!==4&&camera.aspect<1)p.sub(q).multiplyScalar(i===1?1.58:i===0?1.69:1.42).add(q)
  glide(p,q,i===4,instant)
 }
 let lastTouchZoom=-Infinity
 function zoomAt(x:number,y:number,touch=false){
  if(indoor||suspended)return
  if(touch)lastTouchZoom=performance.now()
  const rect=canvas.getBoundingClientRect()
  cursor.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height)
  cast.setFromCamera(cursor,camera)
  const hit=cast.intersectObject(world,true)[0]
  const ground=cast.ray.intersectPlane(new T.Plane(v(0,1,0),-.08),new T.Vector3())
  const point=hit?.point??ground
  if(!point)return
  point.y=Math.max(point.y,.08)
  const offset=camera.position.clone().sub(controls.target).normalize()
  const distance=Math.max(.45,camera.position.distanceTo(point)*.36)
  const end=point.clone().addScaledVector(offset,distance)
  end.y=Math.max(end.y,floorHeight(end)+1.53)
  glide(end,point,false,false,true)
 }
 canvas.addEventListener('dblclick',e=>{
  if(performance.now()-lastTouchZoom>500)zoomAt(e.clientX,e.clientY)
 })
 function zoom(factor:number){
  manual()
  if(indoor)speed=factor<1?3:-3
  else camera.position.lerp(controls.target,1-factor)
 }
 function update(t:number,dt:number){
  const wasFlying=!!flight
  flight?.(t)
  if(!wasFlying){
   const key=(s:string)=>Number(keys.has(s))
   const prev=camera.position.clone()
   camera.getWorldDirection(forward)
   forward.y=0;forward.normalize()
   right.crossVectors(forward,camera.up)
   const step=dt*(indoor?3.3:T.MathUtils.clamp(Math.min(controls.getDistance()*.47,camera.position.y*1.8),3.8,780))
   delta.copy(forward).multiplyScalar((key('KeyW')-key('KeyS'))*step+speed*dt)
   delta.addScaledVector(right,(key('KeyD')-key('KeyA'))*step)
   delta.y=(key('KeyE')-key('KeyQ'))*step
   speed*=Math.exp(-6*dt)
   camera.position.add(delta)
   const pos=camera.position
   if(inAtrium(prev)||inAtrium(pos)){
    const crosses=(prev.z<=-255.95)!==(pos.z<=-255.95)
    if(crosses&&Math.abs(pos.x-766.5)>1.43)pos.copy(prev)
    if(inAtrium(prev)){
     if(pos.z< -277.85||Math.abs(pos.x-766.5)>=4.16)pos.copy(prev)
     pos.y=Math.min(pos.y,4.25)
    }
   }else if(indoor||inLibrary(pos)){
    if(indoor&&!inLibrary(pos)){
     const doorway=(pos.z> -64.4&&Math.abs(pos.x+10)<1.12)||(pos.z< -95.2&&Math.abs(pos.x)<1.48)
     if(!doorway)pos.copy(prev)
    }
    if((prev.z< -76.4)!==(pos.z< -76.4)&&Math.abs(pos.x+10)>1.12)pos.copy(prev)
    pos.y=Math.min(4.59,pos.y)
   }
   const floor=floorHeight(pos)
   const climb=(floor-floorHeight(prev))*(1-T.MathUtils.smoothstep(prev.y,4.8,8))
   pos.y=Math.max(floor+1.53,pos.y+climb)
   controls.target.add(delta.subVectors(pos,prev))
   if(!indoor){
    controls.target.y=Math.max(.08,controls.target.y)
    controls.maxPolarAngle=Math.acos(T.MathUtils.clamp((1.8-controls.target.y)/Math.max(1.9,controls.getDistance()),-.9999,.9999))
    controls.update()
    pos.y=Math.max(1.85,pos.y)
   }
  }
  const next=inLibrary(camera.position)
  if(next!==indoor){
   indoor=next;dragging=false
   controls.enabled=!indoor
   if(!flight)orient()
   onInside(indoor,inAtrium(camera.position))
  }
 }
 function suspend(active:boolean){
  cancel();keys.clear();dragging=false;suspended=active
  if(active){
   controls.enableDamping=false;controls.update();controls.enableDamping=true
   onManual()
  }
  controls.enabled=!active&&!indoor
 }
 function focus(point:T.Vector3){
  glide(point.clone().add(v(12,54,38)),point,false)
 }
 return {go,focus,update,zoom,zoomAt,suspend,busy:()=>!!flight,indoor:()=>indoor}
}
