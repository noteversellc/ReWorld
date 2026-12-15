import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const sha=b=>createHash('sha256').update(b).digest('hex')
function unpack(buf){
 const end=20+buf.readUInt32LE(12)
 return [JSON.parse(buf.toString('utf8',20,end)),buf.subarray(end+8)]
}
function compose(original,layer,colors){
 const [base,body]=unpack(original)
 const materials=base.materials??=[]
 for(const [i,hex] of Object.entries(colors)){
  if(!/^\d+$/.test(i)||!materials[i]||!/^#[0-9a-f]{6}$/i.test(hex))throw Error('material')
  const m=materials[i].pbrMetallicRoughness??={}
  m.baseColorFactor=[...[1,3,5].map(k=>(parseInt(hex.slice(k,k+2),16)/255)**2.2),m.baseColorFactor?.[3]??1]
 }
 let bytes=body
 if(layer){
  const [extra,bin]=unpack(layer)
  const offset=base.bufferViews.length,acc=base.accessors.length,mesh=base.meshes.length,mat=materials.length
  const scene=base.scenes[base.scene??0]
  for(const view of extra.bufferViews)base.bufferViews.push({...view,byteOffset:view.byteOffset+body.length})
  for(const a of extra.accessors)base.accessors.push({...a,bufferView:a.bufferView+offset})
  materials.push(...extra.materials)
  for(const m of extra.meshes){
   for(const p of m.primitives){
    p.material+=mat
    for(const key of Object.keys(p.attributes))p.attributes[key]+=acc
   }
   base.meshes.push(m)
  }
  for(const node of extra.nodes)scene.nodes.push(base.nodes.push({...node,mesh:node.mesh+mesh})-1)
  bytes=Buffer.concat([body,bin])
  base.buffers[0].byteLength=bytes.length
 }
 const json=Buffer.from(JSON.stringify(base))
 const size=(json.length+3)&~3
 const header=Buffer.alloc(28+size,32)
 header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(header.length+bytes.length,8)
 header.writeUInt32LE(size,12);header.write('JSON',16);json.copy(header,20)
 header.writeUInt32LE(bytes.length,20+size);header.writeUInt32LE(0x004e4942,24+size)
 return Buffer.concat([header,bytes])
}
export function builder(dir,validate,dispatch){
 const file=asset=>resolve(dir,asset+'.glb')
 function input(place,entry,head){
  if(place.id==='minhang'&&!entry.anchor)return {parts:head.parts,base:head.id,note:entry.text}
  if(entry.anchor){
   const [x,y,z]=entry.anchor
   const prefix='在已有闵行校园的独立增建图层工作，不重建地面。选点为绝对坐标 x='+x+' z='+z+' 底面高度='+y+' 米。按此定位增建物或修改已有图层物件，不可改动原校园网格。'
   return {kind:'build',note:prefix+entry.text,place:place.name,lat:place.lat,lon:place.lon,version:entry.source,materials:[],imported:true,objects:place.recipe?.objects??[],colors:{}}
  }
  const base=place.recipe?place.recipe.base:place.asset
  const materials=base?(unpack(readFileSync(file(base)))[0].materials??[]).slice(0,128).map(m=>({name:String(m.name??'').slice(0,40),rgba:m.pbrMetallicRoughness?.baseColorFactor??[1,1,1,1]})):[]
  return {kind:'build',note:entry.text,place:place.name,lat:place.lat,lon:place.lon,version:entry.version,materials,imported:!!base,objects:place.recipe?.objects??[],colors:place.recipe?.colors??{}}
 }
 async function assemble(key,reply,base){
  const layer=reply.digest?await dispatch(key,null,true):null
  if(layer){
   if(sha(layer)!==reply.digest)throw Error('checksum')
   validate(layer)
  }
  if(!base&&!layer&&!reply.objects.length)return {asset:undefined,recipe:undefined}
  const buf=base?compose(readFileSync(file(base)),layer,reply.colors):layer
  if(!buf||buf.length>12582912)throw Error('size')
  validate(buf)
  const asset=sha(buf)
  writeFileSync(file(asset),buf)
  return {asset,recipe:{base:base??null,objects:reply.objects,colors:reply.colors}}
 }
 return {input,assemble}
}
