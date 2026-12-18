import {readFile,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {MeshoptEncoder as encoder,MeshoptDecoder as decoder} from 'meshoptimizer'
import assert from 'node:assert/strict'
const [input]=await Promise.all([readFile('model/campus.glb'),encoder.ready,decoder.ready])
const length=input.readUInt32LE(12)
const doc=JSON.parse(input.subarray(20,20+length))
const data=input.subarray(28+length)
const ext='EXT_meshopt_compression'
const core=new Set(['SiyuanWater','CampusRivers','Lakeside','PaoLibrary','WaterwaysRoads','Courtyards','SmartGridOffice','SmartGridLab','SmartGridPlaza','LibraryPassage'])
const align=n=>4*Math.ceil(n/4)
function chunk(type,payload,pad=0){
 const b=Buffer.alloc(8+align(payload.length),pad)
 b.writeUInt32LE(b.length-8);b.write(type,4);payload.copy(b,8)
 return b
}
async function pack(part,include){
 const target={asset:doc.asset,scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:doc.materials,accessors:[],bufferViews:[],buffers:[],extensionsUsed:[ext],extensionsRequired:[ext]}
 const segments=[]
 let compressed=0,raw=0
 function stream(index){
  const accessor=doc.accessors[index],view=doc.bufferViews[accessor.bufferView]
  const stride=view.byteLength/accessor.count
  const mode=accessor.type==='SCALAR'?'INDICES':'ATTRIBUTES'
  const source=data.subarray(view.byteOffset,view.byteOffset+view.byteLength)
  const out=encoder.encodeGltfBuffer(source,accessor.count,stride,mode)
  const check=Buffer.alloc(view.byteLength)
  decoder.decodeGltfBuffer(check,accessor.count,stride,out,mode)
  assert(check.equals(source))
  const extension={buffer:0,byteOffset:compressed,byteLength:out.length,byteStride:stride,count:accessor.count,mode}
  const bufferView=target.bufferViews.push({...view,buffer:1,byteOffset:raw,extensions:{[ext]:extension}})-1
  segments.push(out,Buffer.alloc(align(out.length)-out.length))
  compressed+=align(out.length);raw+=align(source.length)
  return target.accessors.push({...accessor,bufferView})-1
 }
 for(const node of doc.nodes){
  const m=doc.meshes[node.mesh]
  if(m.name==="ParkedCars"||!include(m.name))continue
  const primitives=m.primitives.map(p=>({...p,indices:stream(p.indices),attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,i])=>[k,stream(i)]))}))
  const mesh=target.meshes.push({...m,primitives})-1
  target.scenes[0].nodes.push(target.nodes.push({...node,mesh})-1)
 }
 target.buffers=[{byteLength:compressed},{byteLength:raw,extensions:{[ext]:{fallback:true}}}]
 const json=chunk('JSON',Buffer.from(JSON.stringify(target)),32),bin=chunk('BIN\0',Buffer.concat(segments))
 const header=Buffer.from(input.subarray(0,12))
 header.writeUInt32LE(12+json.length+bin.length,8)
 const packed=gzipSync(Buffer.concat([header,json,bin]),{level:7})
 await writeFile('public/'+part+'.glb.gz',packed)
 console.log(part,target.nodes.length,packed.length)
}
await pack('lakeside',name=>core.has(name))
await pack('districts',name=>!core.has(name))
