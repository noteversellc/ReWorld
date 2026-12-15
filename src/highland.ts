import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

async function vehicleData(){
 const embedded=document.getElementById('highland-model')
 const response=embedded
  ?new Response(Uint8Array.from(atob(embedded.textContent!.trim()),c=>c.charCodeAt(0)))
  :await fetch('/highland.glb.gz')
 if(!response.ok)throw Error('Model 3 '+response.status)
 const buffer=await response.arrayBuffer()
 if(new Uint8Array(buffer)[0]!==31)return buffer
 return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export async function highland(env:T.Texture){
 const {scene}=await new GLTFLoader().parseAsync(await vehicleData(),'/')
 scene.rotation.y=Math.PI/2
 const bounds=new T.Box3().setFromObject(scene,true)
 const scale=4.72/(bounds.max.z-bounds.min.z)
 const center=bounds.getCenter(new T.Vector3())
 scene.position.set(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale)
 scene.scale.setScalar(scale)
 const pair=new T.Group()
 for(const [z,color] of [[121,0xb7bdc5],[142.2,0x7c1119]]){
  const root=new T.Group()
  const car=scene.clone()
  const materials=new Map<T.Material,T.MeshStandardMaterial>()
  car.traverse(part=>{
   if(!(part instanceof T.Mesh))return
   const base=part.material as T.MeshStandardMaterial
   let mat=materials.get(base)
   if(!mat){
    const paint=base.name==='Geohoodsub00021Mtl'
    mat=base.clone()
    if(paint){
     const coat=new T.MeshPhysicalMaterial()
     T.MeshStandardMaterial.prototype.copy.call(coat,base)
     coat.clearcoat=1;coat.clearcoatRoughness=.088
     coat.color.setHex(color);coat.metalness=.38;coat.roughness=.24
     mat=coat
    }
    mat.envMap=env
    mat.envMapIntensity=paint?.86:1.05
    mat.roughness=Math.max(.105,mat.roughness)
    if(mat.transparent){
     mat.depthWrite=false
     mat.opacity=Math.max(.72,mat.opacity)
     mat.roughness=.13;mat.envMapIntensity=1.54
     mat.side=T.DoubleSide;mat.forceSinglePass=true
    }
    if(mat.name==='Geodoorl2sub11Mtl'||mat.name==='Geodoorl2intsub651Mtl')mat.color.setHex(0x424345)
    if(mat.name==='Tire1Mtl')mat.roughness=.84
    materials.set(base,mat)
   }
   part.material=mat
   part.receiveShadow=true;part.castShadow=!mat.transparent
  })
  root.add(car)
  root.position.set(879.4,.738,z)
  pair.add(root)
 }
 return pair
}
