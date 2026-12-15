import {walker} from './walk'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {finish} from './finish'
import {source,building,targets,type Shape} from './trial'
import {download} from './viewer'

const anchor=new T.Vector3(-26.2315,0,-7.901)
const angle=Math.atan2(13.87,-21.063)
const local=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),angle).add(anchor)
export const overview=4
const shots=[[0,2.05,10],[7,3,10],[0,23,24],[-4,16,-32]]
function dispose(group:T.Object3D){
 group.traverse(o=>{
  if(o instanceof T.Mesh){
   o.geometry.dispose()
   for(const m of [o.material].flat())m.dispose()
  }
 })
}
// Vertex intervals belong only to the SHA-256 pinned, non-indexed district export.
function separate(root:T.Group,name:string,start:number,count:number){
 const parent=root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
 const original=parent.geometry
 if(original.index||original.getAttribute('position').count<start+count)throw Error('target')
 const slice=new T.BufferGeometry()
 for(const [key,attr] of Object.entries(original.attributes)){
  const i=start*attr.itemSize,j=i+count*attr.itemSize
  slice.setAttribute(key,new T.BufferAttribute(attr.array.slice(i,j),attr.itemSize))
  original.setAttribute(key,new T.Float32BufferAttribute([...attr.array.slice(0,i),...attr.array.slice(j)],attr.itemSize))
 }
 original.computeBoundingSphere()
 const mesh=new T.Mesh(slice,parent.material.clone())
 mesh.name=building+'-'+name
 root.add(mesh)
 return mesh
}
function entrance(n:number){
 const group=new T.Group()
 group.name=targets.door
 group.position.copy(anchor);group.rotation.y=angle
 const painted=new T.MeshStandardMaterial({color:0xc5bba6,roughness:.87})
 const metal=new T.MeshStandardMaterial({color:0x324443,metalness:.42,roughness:.43})
 const pane=new T.MeshStandardMaterial({color:0x324e55,metalness:.26,roughness:.24})
 const trim=new T.MeshStandardMaterial({color:0x998362,metalness:.64,roughness:.38})
 function block(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m)
  mesh.position.set(x,y,z)
  group.add(mesh)
 }
 const half=12.61
 const edge=n*1.25
 block(0,4.14,-.15,half*2,1.72,.30,painted)
 block(0,3.36,.32,edge*2+.8,.15,1.32,metal)
 block(0,3.45,.95,edge*2+.82,.085,.064,trim)
 block(0,.075,.18,edge*2+.64,.15,1.18,painted)
 for(const sign of [-1,1]){
  const x=sign*(edge+half)/2,w=half-edge
  block(x,1.64,-.15,w,3.28,.30,painted)
  block(x,1.96,.025,w-.65,1.98,.06,pane)
  for(let i=0;i<=7;i++)block(x+(i/7-.5)*(w-.65),1.96,.069,.055,2.02,.065,metal)
  for(const y of [.97,2.46,2.95])block(x,y,.069,w-.57,.055,.065,metal)
  block(x,.35,.022,w,.54,.05,metal)
 }
 for(let i=0;i<n;i++){
  const x=(i-(n-1)/2)*2.5
  block(x,1.7,-.31,2.5,3.2,.08,pane)
  for(const offset of [-1.15,0,1.15])block(x+offset,1.7,-.19,offset===0?.07:.2,3.2,.27,metal)
  for(const y of [.22,2.6,3.2])block(x,y,-.18,2.4,.13,.23,metal)
  for(const sign of [-1,1]){
   block(x+sign*.16,1.32,-.012,.036,.54,.05,trim)
   for(const y of [1.07,1.57])block(x+sign*.16,y,-.09,.037,.037,.16,trim)
  }
 }
 return group
}
export async function stage(canvas:HTMLCanvasElement,bytes:ArrayBuffer,walk:(on:boolean)=>void){
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 if(sha!==source)throw Error('target')
 const root=(await new GLTFLoader().parseAsync(bytes,'')).scene
 const roof=separate(root,'roof',540,36)
 const face=separate(root,'stone',174,6)
 const glass=separate(root,'glass',312,6)
 const body=separate(root,'stone',144,30)
 const sides=separate(root,'glass',312,18)
 roof.name=targets.roof
 const baseColor=roof.material.color.clone()
 let doors:T.Group|undefined
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(45,1,.06,4000)
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 scene.background=new T.Color(0xc7dce4)
 const fog=new T.FogExp2(0xd6e2e5,.007)
 scene.fog=fog
 const sun=new T.DirectionalLight(0xffecd0,2.35)
 sun.position.copy(local(-23,38,21));sun.target.position.copy(anchor)
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:.1,far:110})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.018
 scene.add(root,sun,sun.target,new T.HemisphereLight(0xf6fbff,0xe5d3bf,1.65))
 const controls=new OrbitControls(camera,canvas)
 controls.minDistance=1;controls.maxDistance=2500;controls.maxPolarAngle=Math.PI*.492
 const bounds=new T.Box3().setFromObject(root)
 const center=bounds.getCenter(new T.Vector3())
 let autoFit=false
 let wideLight=false
 const draw=()=>{
  const distance=controls.enabled?camera.position.distanceTo(controls.target):0
  const near=distance>110?1:.06
  if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
  fog.density=.007/Math.max(1,distance/42)
  const wide=distance>90
  if(wide!==wideLight){
   wideLight=wide
   const radius=wide?225:25
   sun.shadow.bias=wide?-.00055:0
   sun.shadow.normalBias=wide?.15:.018
   const focus=wide?center:anchor
   sun.target.position.copy(focus)
   sun.position.copy(local(-23,38,21)).sub(anchor).multiplyScalar(wide?6:1).add(focus)
   Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:wide?580:110})
   sun.shadow.camera.updateProjectionMatrix()
  }
  renderer.render(scene,camera)
 }
 function fitDistrict(){
  const direction=new T.Vector3(.16,1,.64).normalize()
  const right=new T.Vector3().crossVectors(camera.up,direction).normalize()
  const up=new T.Vector3().crossVectors(direction,right)
  const slope=Math.tan(T.MathUtils.degToRad(camera.fov/2))
  const h=canvas.clientHeight
  const vertical=Math.max(.45,1-2*(h<480?70:82)/h)
  let distance=0
  for(const x of [bounds.min.x,bounds.max.x])
   for(const y of [bounds.min.y,bounds.max.y])
    for(const z of [bounds.min.z,bounds.max.z]){
     const delta=new T.Vector3(x,y,z).sub(center)
     const extent=Math.max(Math.abs(delta.dot(right))/(camera.aspect*.94),Math.abs(delta.dot(up))/vertical)
     distance=Math.max(distance,delta.dot(direction)+extent/slope)
    }
  controls.target.copy(center)
  camera.position.copy(center).addScaledVector(direction,distance)
  controls.update();draw()
 }
 let animation=0
 function stopZoom(){cancelAnimationFrame(animation);animation=0}
 controls.addEventListener('start',()=>{autoFit=false;stopZoom()})
 function go(i:number){
  stopZoom()
  autoFit=i===overview
  if(autoFit){fitDistrict();return}
  const [x,y,z]=shots[i]
  camera.position.copy(local(x,y,z))
  controls.target.copy(local(0,2.18,i===2?-7:i===3?-14:0))
  controls.update();draw()
 }
 function update(s:Shape){
  if(doors){root.remove(doors);dispose(doors);doors=undefined}
  face.visible=glass.visible=!s.door
  if(s.door){doors=entrance(s.door);root.add(doors)}
  roof.material.color.copy(baseColor)
  if(s.roof)roof.material.color.setHex(s.roof===1?0x9d503b:0x424d56)
  root.userData={source,building,shape:s,status:'unverified',anchor:anchor.toArray(),attribution:'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors · ODbL https://www.openstreetmap.org/copyright'}
  finish(root)
  root.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
  draw()
 }
 function hitAt(x:number,y:number){
  if(!controls.enabled)return
  const r=canvas.getBoundingClientRect(),ray=new T.Raycaster()
  ray.setFromCamera(new T.Vector2((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height),camera)
  return ray.intersectObject(root).find(h=>h.object.visible)
 }
 function partAt(x:number,y:number){
  const hit=hitAt(x,y)?.object
  if(hit===roof)return 'roof'
  if(hit&&(hit===face||hit===glass||hit===body||hit===sides||hit.parent===doors))return 'door'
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
 const observer=new ResizeObserver(()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(autoFit&&controls.enabled)fitDistrict();else draw()
 })
 observer.observe(canvas);controls.addEventListener('change',draw)
 camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
 camera.updateProjectionMatrix();go(overview)
 roof.userData.wall=true
 const movement=walker(canvas,camera,controls,root,draw,active=>{stopZoom();walk(active)})
 return {go,partAt,zoomAt,update,movement,async exportModel(){
  const b=await new GLTFExporter().parseAsync(root,{binary:true})
  download(b as ArrayBuffer,'Xuedao-A01.glb')
 },dispose(){
  movement.dispose();observer.disconnect();controls.dispose();dispose(root);renderer.dispose()
  stopZoom()
 }}
}
