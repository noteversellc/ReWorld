import {chargers} from './chargers'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const anchors=[[793,14,130],[835,16,135],[880,2,133],[818,5,76],[849,3,165],[844,25,137]]
export function energyScene(scene:T.Scene){
 const group=new T.Group()
 group.visible=false
 const parts:T.BufferGeometry[]=[]
 const cells=document.createElement('canvas')
 cells.width=768;cells.height=1024
 const ctx=cells.getContext('2d')!
 ctx.fillStyle='#607688';ctx.fillRect(0,0,768,1024)
 for(let row=0;row<16;row++)for(let col=0;col<8;col++){
  const x=col*96,y=row*64
  ctx.fillStyle='hsl(213 46% '+(16+2*Math.sin(85*row+col))+ '%)'
  ctx.beginPath();ctx.roundRect(x+1,y+1,94,62,5);ctx.fill()
  ctx.fillStyle='#52637a'
  for(let n=1;n<16;n++)ctx.fillRect(x+n*6,y+2,.5,60)
  ctx.fillStyle='#94a6b0';ctx.fillRect(x+2,y+32,92,1.3)
 }
 const map=new T.CanvasTexture(cells);map.colorSpace=T.SRGBColorSpace
 map.anisotropy=4
 const panels=new T.InstancedMesh(new T.PlaneGeometry(1.965,2.666).rotateX(.19-Math.PI/2),new T.MeshPhysicalMaterial({map,roughness:.28,clearcoat:.65}),176)
 group.add(panels)
 function part(x:number,y:number,z:number,w:number,h:number,d:number,color:number,tilt=0){
  const geo=new T.BoxGeometry(w,h,d)
  geo.rotateX(tilt);geo.translate(x,y,z)
  const tint=new T.Color(color)
  geo.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:24},()=>tint.toArray()).flat(),3))
  parts.push(geo)
 }
 for(let row=0;row<8;row++){
  const z=119.2+row*3.16
  for(let col=0;col<22;col++){
   const x=771.3+col*2.1
   part(x,12.72,z,2.04,.12,2.75,0xc8d0cd,.19)
   part(x,12.796,z,1.96,.05,2.66,0x12396b,.19)
   panels.setMatrixAt(row*22+col,new T.Matrix4().makeTranslation(x,12.829,z))
   if(!(col%2))part(x,12.35,z-.86,.1,.98,.1,0x969b9c)
  }
 }
 const update=chargers(group)
 const fixtures=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.44}))
 fixtures.castShadow=fixtures.receiveShadow=true;group.add(fixtures)
 scene.add(group)
 const points=anchors.map(p=>new T.Vector3().fromArray(p))
 const campusPoints=[[844,25,137],[660,16,-70],[850,18,-185],[1039,18,-97],[793,14,130],[880,2,133],[972,10,185]].map(p=>new T.Vector3().fromArray(p))
 const projected=new T.Vector3()
 return {group,render(camera:T.Camera){
  if(!group.visible)return
  update()
  const overlay=document.getElementById('network')
  if(!overlay)return
  overlay.hidden=camera.position.y<45
  if(overlay.hidden)return
  const multi=overlay.dataset.multi==="true"
  const xy=(multi?campusPoints:points).map((p,i)=>{
   projected.copy(p).project(camera)
   let x=(1+projected.x)*innerWidth/2,y=(1-projected.y)*innerHeight/2
   if(multi&&(i===4||i===5)){
    x+=(i===4?-1:1)*(innerWidth<=740?65:100)
    y+=innerWidth<=740?54:82
   }
   const visible=projected.z> -1&&projected.z<1
   const el=document.getElementById('site-'+i)
   if(el){el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';el.hidden=!visible}
   return {x,y,visible}
  })
  for(const el of overlay.querySelectorAll<SVGPathElement>('path[data-from]')){
   const a=xy[Number(el.dataset.from)],b=xy[Number(el.dataset.to)]
   const bend=Math.max(16,Math.hypot(b.x-a.x,b.y-a.y)*.16)
   const angle=Math.atan2(b.y-a.y,b.x-a.x)
   const cx=(a.x+b.x)*.5+bend*Math.sin(angle),cy=(a.y+b.y)*.5-bend*Math.cos(angle)
   const d=a.visible&&b.visible?'M'+a.x+','+a.y+' Q'+cx+','+cy+' '+b.x+','+b.y:''
   if(el.getAttribute('d')!==d)el.setAttribute('d',d)
   if(multi)el.parentElement!.style.display=d?'':'none'
  }
 }}
}
