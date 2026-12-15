import * as T from 'three'
import {masonry} from './surface'

// Positions are in the same survey plane as districts.py, with positive Z south.
export function grounds(world:T.Group){
 const paving=new T.MeshStandardMaterial({vertexColors:true})
 masonry(paving)
 const edges=new T.BufferGeometry()
 const vertices:number[]=[],colors:number[]=[],indices:number[]=[]
 function strip(a:number[],b:number[],c:number[],d:number[],tone:number){
  const base=vertices.length/3
  const color=new T.Color(tone)
  for(const point of [a,b,c,d]){
   vertices.push(...point)
   colors.push(color.r,color.g,color.b)
  }
  indices.push(base,base+1,base+2,base+2,base+3,base)
 }
 const at=(u:number,r:number,y:number)=>[1287+r*Math.cos(u),y,-204+r*Math.sin(u)]
 for(let i=0;i<160;i++){
  const a=i*Math.PI/80,b=(i+1)*Math.PI/80
  strip(at(a,0,.955),at(b,46.95,.955),at(a,46.95,.955),at(a,0,.955),0x78964c)
  strip(at(a,46.95,.953),at(b,46.95,.953),at(b,49.45,.953),at(a,49.45,.953),0xc1b697)
  strip(at(a,49.45,.953),at(b,49.45,.953),at(b,49.45,.49),at(a,49.45,.49),0x96907e)
 }
 // Offset the bank and path along the normal to the lake's parabolic south edge.
 function bank(u:number,offset:number,h:number){
  const angle=Math.atan(202*u/133)
  return [1287+133*u+Math.sin(angle)*offset,h,-178+101*(1-u*u)+Math.cos(angle)*offset]
 }
 for(let i=0;i<160;i++){
  const a=i/80-1,b=(i+1)/80-1
  if(Math.abs(a+b)<.128)continue
  strip(bank(a,0,.76),bank(a,3.35,.76),bank(b,3.35,.76),bank(b,0,.76),0xb2a690)
  strip(bank(a,0,.76),bank(b,0,.76),bank(b,0,.45),bank(a,0,.45),0x958a76)
  strip(bank(a,0,.805),bank(a,.45,.805),bank(b,.45,.805),bank(b,0,.805),0xd2c6b1)
 }
 edges.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 edges.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 edges.setIndex(indices);edges.computeVertexNormals()
 const paths=new T.Mesh(edges,paving)
 paths.receiveShadow=true;paths.name='ZhiyuanWalk';world.add(paths)

 const kit=new Map<T.BufferGeometry,{matrix:T.Matrix4,color:number}[]>()
 const cube=new T.BoxGeometry(),pole=new T.CylinderGeometry(.68,1,1,8)
 const obj=new T.Object3D()
 function item(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,geo:T.BufferGeometry=cube){
  if(!kit.has(geo))kit.set(geo,[])
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,yaw,0);obj.updateMatrix()
  kit.get(geo)!.push({matrix:obj.matrix.clone(),color})
 }
 for(const s of [-1,1]){
  for(let i=0;i<=22;i++){
   const z=-153+i*3.9
   item(1287+s*7.43,1.27,z,.097,1.19,.097,0x676c68)
   if(i<22)for(const h of [1.79,1.42,1.05])item(1287+s*7.43,h,z+1.95,.062,.062,3.92,0x9b9e99)
  }
 }
 function light(x:number,z:number,yaw:number){
  item(x,.992,z,.208,.77,.208,0x58625f,0,pole)
  item(x,4.58,z,.095,7.94,.095,0x707e7f,0,pole)
  item(x+Math.cos(yaw)*.75,8.54,z-Math.sin(yaw)*.75,1.61,.09,.086,0x647073,yaw)
  item(x+Math.cos(yaw)*1.57,8.51,z-Math.sin(yaw)*1.57,.86,.14,.32,0x3e464a,yaw)
  item(x+Math.cos(yaw)*1.57,8.43,z-Math.sin(yaw)*1.57,.76,.038,.27,0xedead6,yaw)
 }
 for(const [x,start,end] of [[1287,-135,261],[642,-609,302],[744,-171,302],[891,-153,208],[180,-527,-185],[-297,-800,292],[480,-536,-48]]){
  for(let z=start,i=0;z<end;z+=31,i++){
   if(x===1287&&Math.abs(z+2)<14)continue
   const s=i%2?1:-1
   light(x+6.42*s,z,s>0?Math.PI:0)
  }
 }
 for(const [x,z] of [[642,-204],[642,-48],[642,87],[744,87],[891,87],[1287,87],[180,-195]]){
  for(const s of [-1,1])for(let j=-5;j<=5;j++){
   item(x+j*.91,.778,z+10*s,.47,.019,3.42,0xdcd9c7)
   item(x+10*s,.778,z+j*.91,3.42,.019,.47,0xdcd9c7)
  }
 }
 for(const [geo,items] of kit){
  const batch=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.67}),items.length)
  items.forEach(({matrix,color},i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color(color))})
  batch.castShadow=batch.receiveShadow=true
  world.add(batch)
 }
}
