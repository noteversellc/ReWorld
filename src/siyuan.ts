import {initial,type Parts} from './parts'
import * as T from 'three'
import {masonry} from './surface'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Local +Z faces Dongchuan Road. Dimensions estimated from front and side photographs.
export function siyuan(world:T.Group,parts:Parts=initial){
 world.getObjectByName('SiyuanEntrance')?.removeFromParent()
 const group=new T.Group()
 group.name='SiyuanBridge'
 group.position.set(-12,0,258)
 const pieces:T.BufferGeometry[]=[]
 function tint(geo:T.BufferGeometry,color:number){
  const c=new T.Color(color)
  const rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  pieces.push(geo)
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  tint(new T.BoxGeometry(w,h,d).translate(x,y,z),c)
 }
 const paint=parseInt(parts.arch.color.slice(1),16),ivory=0xf6f4e9,rail=0xd2d6ce
 box(0,.79,0,34,.35,42,0xc0b7ab)
 for(const end of [-1,1]){
  const ramp=new T.BoxGeometry(34,.16,9).rotateX(end*.024)
  tint(ramp.translate(0,.775,end*25.5),0xc0b7ab)
 }
 for(let z=-20;z<=20;z+=2)box(0,.966,z,34,.005,.018,0x928d82)
 for(const s of [-1,1]){
  box(s*16.75,1,0,.45,.28,42,rail)
  box(s*16.75,2,0,.13,.12,42,rail)
  for(let i=-100;i<=100;i++)box(s*16.75,1.54,i*.21,.048,.87,.05,rail)
  box(s*15.6,1.13,15,1.72,.44,2.5,ivory)
  box(s*13.6,1,0,2.5,.08,42,0xb19c87)
 }
 // A rectangular section transported along each spatial arc preserves the flat soffit.
 function beam(coords:number[][],width:number,height:number){
  const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p)))
  const geo=new T.BoxGeometry(width,height,1,1,1,96)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
   const t=pos.getZ(i)+.5
   const tangent=path.getTangent(t)
   const across=new T.Vector3().crossVectors(tangent,new T.Vector3(0,1,0)).normalize()
   const up=new T.Vector3().crossVectors(across,tangent)
   const p=path.getPoint(t).addScaledVector(across,pos.getX(i)).addScaledVector(up,pos.getY(i))
   pos.setXYZ(i,p.x,p.y,p.z)
  }
  geo.computeVertexNormals()
  tint(geo,paint)
 }
 for(const s of [-1,1]){
  beam([[15.6*s,1,15.6],[12*s,5.65,10.2],[8*s,9.47,4.6],[5*s,10.3,.45],[3.3*s,9.95,-1.7],[1.48*s,8.45,-4.1]],parts.arch.width,.86)
 }
 beam([[0,8.14,-4],[0,7.65,-7],[0,6.1,-10.6],[0,3.85,-12.8],[0,.87,-14.2]],1.56,1.08)
 box(0,8.39,-4,3.8,.62,1.78,paint)
 for(let i=-3;i<=3;i++){
  const chord=new T.LineCurve3(new T.Vector3(i*.51,8.14,-3.3),new T.Vector3(i*.116,1.75,1.3))
  tint(new T.TubeGeometry(chord,1,.043,8),0x923936)
 }
 box(0,1.22,4,2.35,.55,10,0x857770)
 box(0,1.53,4,2.42,.1,10.08,0xe1d8c6)
 box(0,1.77,1,2.1,.46,3.3,ivory)
 for(let i=0;i<42;i++)box(i%2-.5,1.63,2.8+Math.floor(i/2)*.29,.98,.16,.29,i%5?0xad3740:0x683f36)
 box(0,1.68,8.94,3.95,1.42,.37,0x75675c)
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=256
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle=parts.plaque.color;ctx.fillRect(0,0,1024,256)
 ctx.strokeStyle=ctx.fillStyle='#ffe3a4';ctx.lineWidth=5;ctx.strokeRect(12,12,1000,232)
 ctx.font='bold 143px STKaiti,KaiTi,serif';ctx.textAlign='center';ctx.fillText('上海交通大学',512,176)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const sign=new T.Mesh(new T.PlaneGeometry(parts.plaque.width,.94),new T.MeshStandardMaterial({map}))
 sign.position.set(0,1.73,9.14)
 const bridge=new T.Mesh(mergeGeometries(pieces),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
 masonry(bridge.material)
 bridge.castShadow=bridge.receiveShadow=true
 bridge.name='siyuan.arch'
 sign.name='siyuan.plaque'
 group.add(bridge,sign);world.add(group)
 return group
}
