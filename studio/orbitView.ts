import * as T from 'three'
import type {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

export type Navigation={overview:()=>void,zoomAt:(x:number,y:number)=>void}

export function orbitView(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,controls:OrbitControls,
 root:T.Object3D,bounds:T.Box3,draw:()=>void,initialFit=true,focus?:()=>[number,number]|undefined){
 let autoFit=initialFit
 const center=bounds.getCenter(new T.Vector3())
 function fitDistrict(){
  const direction=new T.Vector3(.16,1,.64).normalize()
  const right=new T.Vector3().crossVectors(camera.up,direction).normalize()
  const up=new T.Vector3().crossVectors(direction,right)
  const slope=Math.tan(T.MathUtils.degToRad(camera.fov/2))
  const h=canvas.clientHeight
  if(!h||!camera.aspect)return
  const vertical=Math.max(.45,1-2*(h<480?70:82)/h)
  let distance=0
  for(const x of [bounds.min.x,bounds.max.x])
   for(const y of [bounds.min.y,bounds.max.y])
    for(const z of [bounds.min.z,bounds.max.z]){
     const delta=new T.Vector3(x,y,z).sub(center)
     const extent=Math.max(Math.abs(delta.dot(right))/(camera.aspect*.94),Math.abs(delta.dot(up))/vertical)
     distance=Math.max(distance,delta.dot(direction)+extent/slope)
    }
  controls.maxDistance=Math.max(controls.maxDistance,distance*1.1)
  const offset=focus?.()
  controls.target.copy(center)
  if(offset){controls.target.x+=offset[0];controls.target.z+=offset[1]}
  camera.position.copy(controls.target).addScaledVector(direction,distance)
  controls.update();draw()
 }
 let animation=0
 function stopZoom(){cancelAnimationFrame(animation);animation=0}
 controls.addEventListener('start',manual)
 function hitAt(x:number,y:number){
  if(!controls.enabled)return
  const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
  ray.setFromCamera(new T.Vector2((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height),camera)
  return ray.intersectObject(root).find(h=>h.object.visible)
 }
 function zoomAt(x:number,y:number){
  const hit=hitAt(x,y)
  if(!hit)return
  autoFit=false
  stopZoom()
  const from=camera.position.clone(),target=controls.target.clone()
  const direction=from.clone().sub(target).normalize()
  const end=hit.point.clone().addScaledVector(direction,Math.max(controls.minDistance,hit.distance*.36))
  const start=performance.now()
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:480
  function step(now:number){
   if(!controls.enabled)return
   const t=T.MathUtils.smoothstep(now-start,0,duration)
   camera.position.lerpVectors(from,end,t)
   controls.target.lerpVectors(target,hit!.point,t)
   controls.update()
   if(t<1)animation=requestAnimationFrame(step)
  }
  animation=requestAnimationFrame(step)
 }

 function manual(){autoFit=false;stopZoom()}
 function overview(){stopZoom();autoFit=true;fitDistrict()}
 function resize(){if(autoFit&&controls.enabled)fitDistrict();else draw()}
 return {overview,manual,resize,zoomAt,hitAt,dispose(){
  stopZoom()
  controls.removeEventListener('start',manual)
 }}
}
