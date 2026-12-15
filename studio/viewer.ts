import {orbitView,type Navigation} from './orbitView'
import {tr} from './locale'
import {exploration,type Hooks} from './explore'
import {walker,type Walker} from './walk'
import {finish} from './finish'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'

export function download(data:BlobPart,name:string){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))
 link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export async function glb(gate:T.Group){
 const buffer=await new GLTFExporter().parseAsync(gate,{binary:true,onlyVisible:false})
 if(!(buffer instanceof ArrayBuffer))throw Error(tr("导出失败"))
 download(buffer,'SiyuanBridge.glb')
}
export type Pose={eye:number[],target:number[]}
export async function inspect(canvas:HTMLCanvasElement,data:ArrayBuffer,pose?:{current?:Pose},walk?:{current?:Walker},change?:(on:boolean)=>void,hooks?:Hooks,nav?:{current?:Navigation},signal?:AbortSignal){
 const gltf=await new GLTFLoader().parseAsync(data,'')
 if(signal?.aborted)return ()=>{}
 const object=gltf.scene
 if(gltf.asset.generator==='ReWorld'||walk)finish(object)
 const scene=new T.Scene()
 scene.background=new T.Color(0xd4e3e5)
 scene.add(object,new T.HemisphereLight(0xfff4e0,0xd2e0f4,1.75))
 const box=new T.Box3().setFromObject(object)
 const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3()).length()
 if(!(size>0&&size<1e6))throw Error(tr("模型缺少可见几何"))
 const sun=new T.DirectionalLight(0xffefd9,2.35)
 sun.position.copy(center).add(new T.Vector3(.72,1,.55).multiplyScalar(size))
 sun.target.position.copy(center)
 sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-size/2,right:size/2,bottom:-size/2,top:size/2,near:.01,far:3*size})
 sun.shadow.normalBias=size*.0004
 sun.shadow.camera.updateProjectionMatrix()
 object.traverse(o=>{if(o instanceof T.Mesh)o.receiveShadow=o.castShadow=true})
 scene.add(sun,sun.target)
 const render=new T.WebGLRenderer({canvas,antialias:true})
 render.setPixelRatio(Math.min(devicePixelRatio,2))
 render.shadowMap.enabled=true;render.shadowMap.type=T.PCFSoftShadowMap
 const camera=new T.PerspectiveCamera(38,1,size/5000,size*20)
 const controls=new OrbitControls(camera,canvas)
 controls.target.copy(center)
 camera.position.copy(center).add(new T.Vector3(.24,.39,.84).multiplyScalar(size))
 if(pose?.current){
  controls.target.fromArray(pose.current.target)
  camera.position.fromArray(pose.current.eye)
 }
 controls.maxPolarAngle=Math.PI*.495;controls.minDistance=size*.002;controls.maxDistance=size*3
 const draw=()=>render.render(scene,camera)
 const view=orbitView(canvas,camera,controls,object,box,draw,!pose?.current,()=>grid?.focus())
 if(nav)nav.current=view
 const resize=()=>{
  const {clientWidth:w,clientHeight:h}=canvas
  if(!w||!h)return
  render.setSize(w,h,false)
  camera.aspect=w/h;camera.updateProjectionMatrix();view.resize()
 }
 controls.update();controls.addEventListener('change',draw)
 const grid=hooks?exploration(hooks,object,camera,controls,draw,sun,view.manual):undefined
 if(hooks)hooks.api.current=grid
 const movement=walk&&change?walker(canvas,camera,controls,object,draw,on=>{view.manual();change(on)},grid):undefined
 if(walk)walk.current=movement
 const observer=new ResizeObserver(resize)
 observer.observe(canvas);resize()
 return ()=>{
  view.dispose()
  if(nav?.current===view)nav.current=undefined
  if(walk)walk.current=undefined
  if(hooks)hooks.api.current=undefined
  movement?.dispose();grid?.dispose()
  if(pose)pose.current={eye:camera.position.toArray(),target:controls.target.toArray()}
  observer.disconnect();controls.dispose()
  object.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose(); for(const m of [o.material].flat())m.dispose()}})
  render.dispose()
 }
}
