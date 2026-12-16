import {orbitView} from './orbitView'
import {walker} from './walk'
import type {Explore} from './explore'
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
const astraShots:Record<number,{pos:[number,number,number],target:[number,number,number]}>={
 0:{pos:[104,2.15,68.1],target:[45,2.35,29.5]},
 1:{pos:[-8,2.15,-5.2],target:[-58,2.35,-38.0]},
 3:{pos:[-112,2.15,-73.4],target:[-48,2.35,-31.4]}
}
const photoShots:Record<number,{pos:[number,number,number],target:[number,number,number]}>={
 0:{pos:[111.1,2.15,71.3],target:[43.1,2.45,29.2]},
 1:{pos:[39.4,2.15,23.9],target:[-29.1,2.45,-17.6]},
 3:{pos:[-133.9,2.2,-83.9],target:[-71.4,2.45,-48.0]}
}
const overhangName=/^(canopy|foliage|crown|leaf|leaves|awning|lamp|sign|branch)/i
const solidName=/^(wall|building|trunk|pier|pillar|plinth|curb_post|bollard)/i
type EditParts={roof:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,face:T.Mesh,glass:T.Mesh,body:T.Mesh,sides:T.Mesh,baseColor:T.Color}
function dispose(group:T.Object3D){
 group.traverse(o=>{
  if(o instanceof T.Mesh){
   o.geometry.dispose()
   for(const m of [o.material].flat()){
    const mat=m as T.MeshStandardMaterial
    for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap'] as const)mat[k]?.dispose()
    m.dispose()
   }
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
export type StageMode='base'|'astra'|'photo'
export async function stage(canvas:HTMLCanvasElement,bytes:ArrayBuffer,walk:(on:boolean)=>void,options?:{astra?:boolean,variant?:StageMode}){
 const mode:StageMode=options?.variant??(options?.astra?'astra':'base')
 const customMode=mode!=='base'
 if(!customMode){
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(sha!==source)throw Error('target')
 }
 const root=(await new GLTFLoader().parseAsync(bytes,'')).scene
 let edit:EditParts|undefined
 if(!customMode){
  const roof=separate(root,'roof',540,36)
  const face=separate(root,'stone',174,6)
  const glass=separate(root,'glass',312,6)
  const body=separate(root,'stone',144,30)
  const sides=separate(root,'glass',312,18)
  roof.name=targets.roof
  edit={roof,face,glass,body,sides,baseColor:roof.material.color.clone()}
 }else{
  root.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   const names=[o.name,o.parent?.name||''].filter(Boolean)
   if(names.some(n=>overhangName.test(n)))o.userData.wall=false
   else if(names.some(n=>solidName.test(n))||['stone','facade','roof'].includes(o.name)||o.userData?.wall===true)o.userData.wall=true
   o.castShadow=o.receiveShadow=true
  })
 }
 let doors:T.Group|undefined
 let finished=false
 let currentShot=overview
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(45,1,.06,4000)
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 scene.background=new T.Color(0xc7dce4)
 const fog=new T.FogExp2(0xd6e2e5,.007)
 scene.fog=fog
 const sunOffset=local(-23,38,21).sub(anchor)
 const sun=new T.DirectionalLight(0xffecd0,mode==='photo'?2.25:2.35)
 sun.position.copy(local(-23,38,21));sun.target.position.copy(anchor)
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:.1,far:110})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.018
 scene.add(root,sun,sun.target,new T.HemisphereLight(0xf6fbff,0xe5d3bf,mode==='photo'?1.62:1.65))
 const controls=new OrbitControls(camera,canvas)
 controls.minDistance=1;controls.maxDistance=2500;controls.maxPolarAngle=Math.PI*.492
 const bounds=new T.Box3().setFromObject(root)
 const center=bounds.getCenter(new T.Vector3())

 let wideLight=false,lightInit=!customMode
 const draw=()=>{
  const distance=controls.enabled?camera.position.distanceTo(controls.target):0
  const near=distance>110?1:.06
  if(camera.near!==near){camera.near=near;camera.updateProjectionMatrix()}
  fog.density=.007/Math.max(1,distance/42)
  const wide=distance>90
  const focus=wide?center:customMode?controls.target:anchor
  if(wide!==wideLight||!lightInit){
   wideLight=wide;lightInit=true
   const radius=wide?225:customMode?140:25
   sun.shadow.bias=wide?-.00055:customMode?-.00035:0
   sun.shadow.normalBias=wide?.15:customMode?.06:.018
   sun.target.position.copy(focus)
   sun.position.copy(sunOffset).multiplyScalar(wide?6:customMode?3:1).add(focus)
   Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:wide?580:customMode?320:110})
   sun.shadow.camera.updateProjectionMatrix()
  }else if(customMode){
   sun.target.position.copy(focus)
   sun.position.copy(sunOffset).multiplyScalar(wide?6:3).add(focus)
  }
  renderer.render(scene,camera)
 }
 const view=orbitView(canvas,camera,controls,root,bounds,draw)
 function go(i:number){
  currentShot=i
  if(i===overview){view.overview();return}
  view.manual()
  if(customMode){
   const preset=(mode==='photo'?photoShots:astraShots)[i]??(mode==='photo'?photoShots:astraShots)[0]
   camera.position.set(...preset.pos)
   controls.target.set(...preset.target)
   controls.update();draw()
   return
  }
  const [x,y,z]=shots[i]
  camera.position.copy(local(x,y,z))
  controls.target.copy(local(0,2.18,i===2?-7:i===3?-14:0))
  controls.update();draw()
 }
 function update(s:Shape){
  if(!edit){
   if(!finished){finish(root);finished=true}
   root.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
   draw()
   return
  }
  if(doors){root.remove(doors);dispose(doors);doors=undefined}
  edit.face.visible=edit.glass.visible=!s.door
  if(s.door){doors=entrance(s.door);root.add(doors)}
  edit.roof.material.color.copy(edit.baseColor)
  if(s.roof)edit.roof.material.color.setHex(s.roof===1?0x9d503b:0x424d56)
  root.userData={source,building,shape:s,status:'unverified',anchor:anchor.toArray(),attribution:'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors · ODbL https://www.openstreetmap.org/copyright'}
  finish(root)
  root.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
  draw()
 }
 function partAt(x:number,y:number){
  if(!edit)return undefined
  const hit=view.hitAt(x,y)?.object
  if(hit===edit.roof)return 'roof'
  if(hit&&(hit===edit.face||hit===edit.glass||hit===edit.body||hit===edit.sides||hit.parent===doors))return 'door'
 }
 const observer=new ResizeObserver(()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();view.resize()
 })
 observer.observe(canvas);controls.addEventListener('change',draw)
 camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight)
 camera.updateProjectionMatrix();go(overview)
 if(edit)edit.roof.userData.wall=true
 const walkLimit=mode==='photo'?195:148
 const astraGrid:Explore|undefined=customMode?{
  visit:()=>{},
  canWalk:(x,z)=>Math.abs(x)<=walkLimit&&Math.abs(z)<=walkLimit,
  track:()=>{},
  focus:():[number,number]=>currentShot===overview
   ?[96,62.9]
   :[Math.max(-walkLimit,Math.min(walkLimit,controls.target.x)),Math.max(-walkLimit,Math.min(walkLimit,controls.target.z))],
  dispose:()=>{}
 }:undefined
 const movement=walker(canvas,camera,controls,root,draw,active=>{view.manual();walk(active)},astraGrid)
 return {go,partAt,zoomAt:view.zoomAt,update,movement,async exportModel(){
  const b=await new GLTFExporter().parseAsync(root,{binary:true})
  download(b as ArrayBuffer,mode==='photo'?'Xuedao-Photo.glb':mode==='astra'?'Xuedao-Astra.glb':'Xuedao-A01.glb')
 },dispose(){
  movement.dispose();observer.disconnect();controls.dispose();dispose(root);renderer.dispose()
  view.dispose()
 }}
}
