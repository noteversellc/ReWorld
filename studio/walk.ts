import type {Explore} from './explore'
import * as T from 'three'
import type {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

export type Walker={start:()=>void,stop:()=>void,move:(key:string,on:boolean)=>void,dispose:()=>void}
export function walker(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,controls:OrbitControls,object:T.Group,draw:()=>void,change:(on:boolean)=>void,grid?:Explore):Walker{
 const initialFov=camera.fov,initialNear=camera.near
 const origin=camera.position.clone(),target=controls.target.clone()
 let yaw=0,tilt=0,frame=0,time=0,drag:undefined|[number,number],active=false
 const pressed=new Set<string>()
 const move=(key:string,on:boolean)=>{if(on)pressed.add(key);else pressed.delete(key)}
 const amount=(a:string,b:string)=>Number(pressed.has(a))-Number(pressed.has(b))
 const dir=new T.Vector3(),ray=new T.Raycaster()
 const walls:T.Mesh[]=[],roads:T.Mesh[]=[]
 function scan(){
 walls.length=0;roads.length=0
 object.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  if(o.userData.wall||['stone','facade','roof'].includes(o.name))walls.push(o)
  if(['road','path'].includes(o.name))roads.push(o)
 })
 }
 scan()
 object.addEventListener('childadded',scan);object.addEventListener('childremoved',scan)
 const within=(x:number,z:number)=>{
  if(grid?!grid.canWalk(x,z):Math.abs(x)>149||Math.abs(z)>149)return false
  ray.set(new T.Vector3(x,950,z),new T.Vector3(0,-1,0))
  return !ray.intersectObjects(walls,true).length
 }
 const animate=(now:number)=>{
  const dt=Math.min(.06,(now-time)/1000);time=now
  yaw+=dt*amount('arrowleft','arrowright')*1.6
  tilt=T.MathUtils.clamp(tilt+dt*amount('arrowup','arrowdown'),-1.42,1.42)
  camera.rotation.set(tilt,yaw,0,'YXZ')
  dir.set(amount('d','a'),0,amount('s','w')).normalize().applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).multiplyScalar(dt*(pressed.has('shift')?12:4))
  const p=camera.position
  if(dir.x&&within(p.x+dir.x,p.z))p.x+=dir.x
  if(dir.z&&within(p.x,p.z+dir.z))p.z+=dir.z
  grid?.track(p.x,p.z)
  draw()
  frame=requestAnimationFrame(animate)
 }
 const start=()=>{
  if(active)return
  origin.copy(camera.position);target.copy(controls.target)
  const [cx,cz]=grid?.focus()??[0,0]
  const center=new T.Vector3(cx,1.72,cz)
  const candidates:T.Vector3[]=[]
  for(const mesh of roads){
   const pos=mesh.geometry.attributes.position
   for(let i=0;i<pos.count;i+=3){
    const a=new T.Vector3().fromBufferAttribute(pos,i)
    const b=new T.Vector3().fromBufferAttribute(pos,i+1)
    const c=new T.Vector3().fromBufferAttribute(pos,i+2)
    if(Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))<1)continue
    const point=a.add(b).add(c).divideScalar(3)
    point.applyMatrix4(mesh.matrixWorld);point.y=1.72;if(Math.abs(point.x-cx)<146&&Math.abs(point.z-cz)<146)candidates.push(point)
   }
  }
  candidates.sort((a,b)=>a.distanceToSquared(center)-b.distanceToSquared(center))
  const spawn=candidates.slice(0,120).find(p=>within(p.x,p.z))??center.clone()
  for(let i=1;i<300&&!within(spawn.x,spawn.z);i++){
   spawn.x=cx+Math.sin(i*2.4)*Math.sqrt(i)*5;spawn.z=cz+Math.cos(i*2.4)*Math.sqrt(i)*5
  }
  camera.position.copy(spawn);tilt=.09
  const sight=Array.from({length:48},(_,i)=>{
   const a=i*Math.PI/24
   ray.set(spawn,new T.Vector3(-Math.sin(a),0,-Math.cos(a)))
   const wall=ray.intersectObjects(walls,true)[0]?.distance??170
   const border=150+(spawn.x-cx)*Math.sin(a)+(spawn.z-cz)*Math.cos(a)
   return Math.min(wall,border,125)
  })
  const scores=sight.map((v,i)=>v+.6*(sight[(i+47)%48]+sight[(i+1)%48]))
  yaw=scores.indexOf(Math.max(...scores))*Math.PI/24
  controls.enabled=false;camera.near=.06;camera.fov=72;camera.updateProjectionMatrix()
  active=true;change(true);time=performance.now();frame=requestAnimationFrame(animate)
 }
 function stop(){
  if(!active)return
  active=false;cancelAnimationFrame(frame);drag=undefined;pressed.clear()
  const [cx,cz]=grid?.focus()??[target.x,target.z]
  camera.position.copy(origin).sub(target);controls.target.set(cx,target.y,cz);camera.position.add(controls.target)
  camera.near=initialNear;camera.fov=initialFov;camera.updateProjectionMatrix();controls.enabled=true;controls.update();draw();change(false)
 }
 const down=(e:KeyboardEvent)=>{
  if(!active||document.querySelector('dialog[open]')||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return
  if(e.key==='Escape')stop()
  else{const k=e.key.toLowerCase();if(k.startsWith('arrow'))e.preventDefault();move(k,true)}
 }
 const up=(e:KeyboardEvent)=>move(e.key.toLowerCase(),false)
 const clear=()=>pressed.clear()
 const grab=(e:PointerEvent)=>{if(active){drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}}
 const look=(e:PointerEvent)=>{
  if(!drag)return
  yaw-=(e.clientX-drag[0])*.005;tilt-=(e.clientY-drag[1])*.005
  drag=[e.clientX,e.clientY]
 }
 const release=()=>{drag=undefined}
 window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear)
 canvas.addEventListener('pointerdown',grab);canvas.addEventListener('pointermove',look);canvas.addEventListener('lostpointercapture',release)
 return {start,stop,move,dispose(){
  cancelAnimationFrame(frame)
  object.removeEventListener('childadded',scan);object.removeEventListener('childremoved',scan)
  window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear)
  canvas.removeEventListener('pointerdown',grab);canvas.removeEventListener('pointermove',look);canvas.removeEventListener('lostpointercapture',release)
 }}
}
