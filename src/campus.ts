import {galleryMaterial,atriumDetails} from './atrium'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {masonry} from './surface'
import assets from '../model/assets.json'

function campusAsset(name:'lakeside.glb.gz'|'districts.glb.gz'|'trees.json'){
 return '/'+name+'?v='+assets[`public/${name}`].sha256
}

async function bytes(path:string){
 const response=await fetch(path)
 if(!response.ok)throw Error(path+' '+response.status)
 return response.arrayBuffer()
}
async function model(file:ArrayBuffer,id:string){
 const data=new Uint8Array(file)
 const raw=data[0]===31&&data[1]===139
  ? await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  :file
 performance.mark(id+'-unpacked')
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw,'/')
 performance.mark(id+'-parsed')
 return scene
}
function prepare(world:T.Group){
 const materials=new Map<string,T.MeshStandardMaterial>()
 for(const name of ['ParkedCars','SiyuanEntrance'])world.getObjectByName(name)?.removeFromParent()
 world.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  if(o.name==='AtriumGlass'){
   o.material=new T.MeshPhysicalMaterial({color:0xb6e2e9,roughness:.11,opacity:.26,transparent:true,depthWrite:false})
   return
  }
  if(o.name==='LibraryAtrium'){
   o.material=galleryMaterial()
   o.receiveShadow=o.castShadow=true
   return
  }
  const kind=o.name==='ReadingRoom'?'oak':o.name==='Pavilion'?'timber':'facade'
  if(!materials.has(kind)){
   const mat=(o.material as T.MeshStandardMaterial).clone()
   mat.side=T.FrontSide
   masonry(mat,kind)
   materials.set(kind,mat)
  }
  o.material=materials.get(kind)!
  o.receiveShadow=o.castShadow=true
 })
 return world
}
function decode(el:HTMLElement){
 const raw=atob(el.textContent!.trim())
 const decoded=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)decoded[i]=raw.charCodeAt(i)
 return decoded.buffer
}
export async function campus(){
 const embedded=document.getElementById('campus-model')
 const coreBytes=embedded?null:bytes(campusAsset('lakeside.glb.gz'))
 const treeData=document.getElementById('campus-trees')?.textContent
 const sites:Promise<number[][]>=treeData?Promise.resolve(JSON.parse(treeData)):fetch(campusAsset('trees.json')).then(r=>r.json())
 const file=embedded?decode(embedded):await coreBytes!
 performance.mark('core-downloaded')
 const [world,trees]=await Promise.all([model(file,'core'),sites])
 prepare(world)
 const complete=async()=>{
  const extra=document.getElementById('district-model')
  const data=extra?decode(extra):await bytes(campusAsset('districts.glb.gz'))
  const rest=prepare(await model(data,'districts'))
  atriumDetails(rest)
  world.add(rest)
 }
 return {world,trees,complete}
}
