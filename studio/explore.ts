import {tr} from './locale'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {finish} from './finish'
import {district} from './district'
import type {Place} from '../src/parts'

export type Grid={x:number,z:number,known:string[],loading:string,note:string,edge?:[number,number]}
export type Explore={visit:(x:number,z:number)=>void,canWalk:(x:number,z:number)=>boolean,track:(x:number,z:number)=>void,focus:()=>[number,number],dispose:()=>void}
export type Hooks={start:[number,number],place:Place,api:{current?:Explore},update:(g:Grid)=>void}
export const cell=(x:number,z:number)=>x+','+z
export const initialGrid:Grid={x:0,z:0,known:['0,0'],loading:'',note:''}
export const adjacent=[[1,0],[-1,0],[0,1],[0,-1]]
const index=(x:number)=>Math.floor((x+150)/300)
function cache(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('reworld.exploration',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('blocks')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
async function access(place:string,key?:string,data?:ArrayBuffer){
 const db=await cache()
 try{
  return await new Promise<ArrayBuffer|string[]|undefined>((resolve,reject)=>{
   const tx=db.transaction('blocks',data?'readwrite':'readonly')
   const store=tx.objectStore('blocks')
   const req=key?data?store.put(data,place+key):store.get(place+key):store.getAllKeys(IDBKeyRange.bound(place,place+'\uffff'))
   tx.oncomplete=()=>resolve(!key?req.result.map((v:string)=>v.slice(place.length)):data?undefined:req.result)
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
function release(o:T.Group){
 o.removeFromParent()
 o.traverse(n=>{if(n instanceof T.Mesh){n.geometry.dispose();for(const m of [n.material].flat())m.dispose()}})
}
export function exploration({place,update,start}:Hooks,world:T.Group,camera:T.PerspectiveCamera,controls:OrbitControls,draw:()=>void,sun:T.DirectionalLight,onPan:()=>void):Explore{
 const store='v1:'+place.id+':'
 const known=new Set(['0,0']),loaded=new Map<string,T.Group>(),inflight=new Map<string,Promise<void>>()
 let [x,z]=start
 let closed=false,loading='',note='',edge:Grid['edge']
 const emit=()=>{if(!closed)update({x,z,known:[...known],loading,note,edge})}
 const near=(u:number,v:number)=>Math.abs(u-x)<=1&&Math.abs(v-z)<=1
 async function mount(u:number,v:number,buf?:ArrayBuffer){
  const key=cell(u,v)
  if(loaded.has(key)||key==='0,0')return
  if(inflight.has(key))return inflight.get(key)
  const run=(async()=>{
   const bytes=buf||await access(store,key)
   if(!(bytes instanceof ArrayBuffer))throw Error(tr("未找到街区缓存，请重新探索。"))
   const group=(await new GLTFLoader().parseAsync(bytes,'')).scene
   if(closed||!near(u,v)&&!buf){release(group);return}
   finish(group)
   group.position.set(u*300,0,v*300)
   group.traverse(n=>{if(n instanceof T.Mesh)n.castShadow=n.receiveShadow=true})
   world.add(group);group.updateMatrixWorld(true);loaded.set(key,group);draw()
  })()
  inflight.set(key,run)
  try{await run}finally{inflight.delete(key)}
 }
 function focus(u:number,v:number,pan=true){
  x=u;z=v;edge=undefined
  for(const [key,group] of loaded){
   const [a,b]=key.split(',').map(Number)
   if(!near(a,b)){release(group);loaded.delete(key)}
  }
  for(const key of known){
   const [a,b]=key.split(',').map(Number)
   if(near(a,b))mount(a,b).catch(()=>{known.delete(key);note=tr("本地缓存不可用，可重新探索");emit()})
  }
  sun.position.set(x*300+380,480,z*300+260)
  sun.target.position.set(x*300,0,z*300)
  if(controls.enabled&&pan){
   onPan()
   const delta=camera.position.clone().sub(controls.target)
   controls.target.set(x*300,0,z*300);camera.position.copy(controls.target).add(delta)
   controls.update()
  }
  draw();emit()
 }
 access(store).then(keys=>{
  if(closed||!Array.isArray(keys))return
  for(const k of keys)known.add(k)
  focus(x,z,false)
 }).catch(()=>{note=tr("浏览器无法保存地图，请允许本地存储");emit()})
 return {
  focus:()=>[x*300,z*300],
  async visit(u,v){
   const key=cell(u,v)
   if(loading||closed||!known.has(key)&&!adjacent.some(([a,b])=>known.has(cell(u+a,v+b))))return
   loading=key;note='';emit()
   try{
    if(!known.has(key)){
     const {data}=await district(place.lat,place.lon,u,v)
     await access(store,key,data)
     if(closed)return
     await mount(u,v,data);known.add(key)
    }
    if(controls.enabled)focus(u,v)
    else{await mount(u,v);edge=undefined;note=tr("街区已展开，可以继续前进")}
   }catch(e){note=e instanceof Error?e.message:tr("暂时无法展开，请重试")}
   finally{loading='';emit()}
  },
  canWalk(a,b){
   const key=cell(index(a),index(b))
   return key==='0,0'||loaded.has(key)
  },
  track(a,b){
   const u=index(a),v=index(b)
   if(x!==u||z!==v){note='';focus(u,v)}
   const dx=a-x*300,dz=b-z*300
   const pos:[number,number]=Math.abs(dx)>Math.abs(dz)?[x+Math.sign(dx),z]:[x,z+Math.sign(dz)]
   const next=Math.max(Math.abs(dx),Math.abs(dz))>117&&!known.has(cell(...pos))?pos:undefined
   if(String(edge)!==String(next)){edge=next;note='';emit()}
  },
  dispose(){closed=true;for(const g of loaded.values())release(g);loaded.clear()}
 }
}
