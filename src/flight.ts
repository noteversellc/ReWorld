import {CatmullRomCurve3,MathUtils as M,Vector3,PerspectiveCamera,Euler} from 'three'
import type {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const circuit=new CatmullRomCurve3([
 [-80,85,160],[60,71,52],[322,106,32],[685,105,190],[893,77,219],
 [1260,137,92],[1460,155,-272],[1008,126,-403],[705,100,-390],
 [336,138,-254],[-142,110,-145]
].map(p=>new Vector3(...p)),true)
circuit.arcLengthDivisions=circuit.points.length*400
const length=circuit.getLength()
const min=new Vector3(-470,48,-930),max=new Vector3(1960,650,610)
const path=circuit.getSpacedPoints(150)
const bearing=(v:Vector3)=>Math.atan2(v.x,-v.z)
const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
export type Instruments={alt:number,speed:number,heading:number,auto:boolean,fast:boolean,status:string}

export function drone(camera:PerspectiveCamera,canvas:HTMLCanvasElement,controls:OrbitControls,
 suspend:(active:boolean)=>void,report:(reading:Instruments|null)=>void){
 const pos=camera.position,velocity=new Vector3(),direction=new Vector3(),goal=new Vector3(),before=new Vector3()
 const rotation=new Euler(0,0,0,'YXZ')
 const keys=new Set<string>()
 let active=false,auto=false,fast=false,yaw=0,pitch=0,route=0,climb=0,launch=0
 let joining=false,adjustPitch=false
 const departure=new Vector3(),takeoff=new Vector3()
 let initialPitch=0
 let pointer=-1,x=0,y=0,elapsed=0
 function brake(){
  keys.clear();velocity.setScalar(0);pointer=-1;auto=false
 }
 function start(){
  if(active)return
  brake();suspend(true);active=true;fast=false
  camera.getWorldDirection(direction)
  yaw=bearing(direction);pitch=Math.asin(M.clamp(direction.y,-1,1))
  launch=M.clamp(pos.y,76,440)
  departure.copy(pos);takeoff.copy(pos).clamp(min,max).setY(launch);initialPitch=pitch
  adjustPitch=true;climb=1
  elapsed=1
  update(0)
 }
 function stop(){
  if(!active)return
  brake();active=false
  camera.getWorldDirection(direction)
  controls.target.copy(pos).addScaledVector(direction,Math.min(160,pos.y*.95))
  controls.maxPolarAngle=Math.PI
  suspend(false);report(null)
 }
 function tour(){
  if(auto){brake();return}
  brake()
  let best=Infinity
  path.forEach((p,i)=>{
   const d=p.distanceToSquared(pos)
   if(d<best){best=d;route=i/(path.length-1)}
  })
  joining=true;auto=true
 }
 function hold(code:string,down:boolean){
  if(!active)return
  if(down){auto=false;keys.add(code)}
  else keys.delete(code)
 }
 window.addEventListener('keydown',e=>{
  if(!active||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.code==='Escape'){stop();return}
  if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault();brake();return
  }
  if(/^(Key[WASDQE]|Arrow(Left|Right|Up|Down)|Shift(Left|Right))$/.test(e.code)){
   e.preventDefault();hold(e.code,true)
  }
 })
 window.addEventListener('keyup',e=>hold(e.code,false))
 window.addEventListener('blur',()=>{if(active)brake()})
 canvas.addEventListener('pointerdown',e=>{
  if(!active||pointer!==-1)return
  auto=false;adjustPitch=false;pointer=e.pointerId;x=e.clientX;y=e.clientY
  canvas.setPointerCapture(pointer)
 })
 canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return
  yaw+=(e.clientX-x)*.005
  pitch=M.clamp(pitch-(e.clientY-y)*.005,-1.48,.68)
  x=e.clientX;y=e.clientY
 })
 for(const type of ['lostpointercapture','pointercancel','pointerup'] as const)
  canvas.addEventListener(type,e=>{if(e.pointerId===pointer)pointer=-1})
 function update(dt:number){
  const adjusting=climb>0
  before.copy(pos)
  const key=(k:string)=>Number(keys.has(k))
  const boost=fast||keys.has('ShiftLeft')||keys.has('ShiftRight')
  const speed=boost?90:32
  let status=''
  if(climb>0){
   climb=Math.max(0,climb-dt/1.45)
   const fraction=M.smoothstep(1-climb,0,1)
   pos.lerpVectors(departure,takeoff,fraction)
   if(adjustPitch)pitch=M.lerp(initialPitch,-.41,fraction)
   status='调整高度'
  }else if(auto){
   let travel=speed*dt
   if(joining){
    circuit.getPointAt(route,goal)
    const d=pos.distanceTo(goal)
    if(d>travel)pos.lerp(goal,travel/d)
    else {joining=false;travel-=d}
   }
   if(!joining){
    route=(route+travel/length)%1
    circuit.getPointAt(route,pos)
   }
   circuit.getPointAt((route+.045)%1,direction).sub(pos)
   yaw+=angle(yaw,bearing(direction))*(1-Math.exp(-2.8*dt))
   pitch=M.damp(pitch,-.46,3,dt)
  }else{
   yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*1.55
   pitch=M.clamp(pitch+(key('ArrowUp')-key('ArrowDown'))*dt,-1.48,.68)
   const f=key('KeyW')-key('KeyS'),r=key('KeyD')-key('KeyA')
   goal.set(f*Math.sin(yaw)+r*Math.cos(yaw),0,-f*Math.cos(yaw)+r*Math.sin(yaw)).normalize().multiplyScalar(speed)
   goal.y=(key('KeyE')-key('KeyQ'))*speed*.55
   velocity.lerp(goal,1-Math.exp(-6*dt))
   pos.addScaledVector(velocity,dt)
  }
  if(!climb){
   if(pos.y<min.y)status='最低高度'
   else if(pos.y>max.y)status='最高高度'
   else if(pos.x<min.x||pos.x>max.x||pos.z<min.z||pos.z>max.z)status='到达边界'
   pos.clamp(min,max)
  }
  camera.quaternion.setFromEuler(rotation.set(pitch,-yaw,0))
  camera.getWorldDirection(direction)
  controls.target.copy(pos).addScaledVector(direction,Math.min(125,pos.y))
  elapsed+=dt
  if(elapsed>=.1){
   elapsed=0
   report({alt:Math.round(pos.y),speed:dt&&!adjusting?Math.round(pos.distanceTo(before)/dt):0,
    heading:M.euclideanModulo(Math.round(M.radToDeg(yaw)),360),auto,fast:boost,status})
  }
 }
 return {start,stop,active:()=>active,update,tour,hold,brake,toggleSpeed(){fast=!fast}}
}
