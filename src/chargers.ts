import {chargingCourt} from './chargingCourt'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export function chargers(group:T.Group){
 chargingCourt(group)
 const parts:T.BufferGeometry[]=[]
 const dark=0x18242d,teal=0x008875,silver=0x899398
 function place(geo:T.BufferGeometry,c:number,x:number,y:number,z:number){
  const g=geo.index?geo.toNonIndexed():geo
  const rgb=new Float32Array(g.attributes.position.count*3),color=new T.Color(c)
  for(let k=0;k<rgb.length;k+=3)color.toArray(rgb,k)
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts.push(g.translate(x,y,z))
 }
 function box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0){
  place(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)
 }
 function cap(c:number,x:number,y:number,z:number,r:number,h:number){
  place(new T.CylinderGeometry(r,r,h,24).rotateZ(Math.PI/2),c,x,y,z)
 }
 box(silver,0,.09,0,.59,.10,.73,.023)
 box(dark,0,.18,0,.418,.16,.54,.04)
 box(0xd7dada,0,.74,0,.34,1.08,.47,.043)
 box(dark,0,1.31,0,.476,.99,.65,.082)
 box(0xf2f2ec,-.014,1.33,0,.47,1.015,.689,.078)
 box(dark,.209,1.35,0,.102,.89,.587,.049)
 box(teal,.027,1.788,0,.449,.042,.655,.017)
 box(0x334543,.264,1.69,0,.009,.029,.403)
 box(0x030c14,.264,1.397,0,.022,.356,.47,.009)
 box(0x090f15,.265,1.055,-.114,.014,.105,.144,.006)
 cap(0x262b30,.266,1.055,.151,.054,.013)
 cap(0xf7b613,.274,1.055,.151,.049,.009)
 cap(0x381417,.286,1.055,.151,.024,.021)
 cap(0xb21412,.305,1.055,.151,.032,.023)
 cap(0xe32a21,.317,1.055,.151,.029,.003)
 for(const side of [-1,1]){
  for(const y of [.297,.732]){
   cap(0x596167,.171,y,.185*side,.008,.003)
   box(dark,.174,y,.185*side,.003,.002,.009)
  }
  for(const z of [-.275,.275]){
   place(new T.CylinderGeometry(.009,.009,.005,12).rotateX(Math.PI/2),silver,z*.57,1.021,side*.346)
   place(new T.CylinderGeometry(.009,.009,.005,12).rotateX(Math.PI/2),silver,z*.57,1.688,side*.346)
  }
 }
 for(let j=0;j<13;j++){
  box(dark,.171,.34+j*.023,0,.009,.011,.303)
  for(const s of [-1,1])box(0x34404a,-.037,1.096+j*.029,.346*s,.202,.015,.009)
 }
 for(const s of [-1,1]){
  box(teal,.175,.727,s*.18,.012,.876,.014)
  for(const side of [-1,1]){
   cap(silver,.262,1.35+side*.355,.238*s,.009,.01)
   place(new T.CylinderGeometry(.021,.021,.025,6),dark,.235*s,.151,.304*side)
  }
 }
 box(dark,0,1.011,-.354,.161,.197,.081,.033)
 const hardwareCount=parts.length
 const hoses=[false,true].map(left=>{
  const points=left?[[0,1.04,-.38],[.02,.87,-.52],[-.17,.42,-.68],[-.45,.086,-.69],[-.72,.057,.07],[-1.22,.048,.34],[-1.96,.048,.35],[-2.46,.069,.28],[-2.65,.31,.12],[-2.59,.734,-.119]]
   :[[0,1.04,-.38],[.025,.91,-.54],[.05,.22,-.73],[-.163,.076,-.81],[-.384,.159,-.68],[-.43,.535,-.41],[-.454,.719,-.319]]
  const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  place(new T.TubeGeometry(line,96,.021,16),0x171a1d,0,0,0)
  const x=left?-2.33:-.62,z=left?-.119:-.319,s=left?-1:1
  cap(0x0b1216,x,.843,z,.076,.092)
  cap(silver,x+s*.055,.843,z,.065,.084)
  cap(dark,x+s*.097,.843,z,.058,.112)
  box(dark,x+s*.159,.775,z,.161,.196,.096,.035)
  box(0xc8cec9,x+s*.149,.85,z,.187,.054,.107,.025)
  for(let j=0;j<6;j++)box(0x40454a,x+s*.228,.709+j*.017,z,.012,.007,.085)
  if(left)box(0x441216,x-.021,.945,z,.148,.011,.157,.005)
  return mergeGeometries(parts.splice(hardwareCount))
 })
 const cableMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.61})
 for(let i=0;i<5;i++){
  const hose=new T.Mesh(hoses[i===0||i===4?1:0],cableMaterial)
  hose.position.set(880.92,.736,123.2+i*5.3)
  hose.castShadow=hose.receiveShadow=true
  group.add(hose)
 }
 for(const s of [-1,1]){
  box(0x54595c,-.02,.897,.232*s,.29,.003,.005)
  box(0x969d9f,.015,.27,.233*s,.243,.074,.003)
  for(let k=0;k<5;k++)box(0x282f34,-.018,.245+k*.011,.236*s,.142,.003,.002)
 }
 const label=document.createElement('canvas')
 label.width=896;label.height=512
 const ink=label.getContext('2d')!
 ink.fillStyle='#d6dfe3';ink.textAlign='center';ink.font='600 31px sans-serif'
 ink.fillText('交大闵行   /   EV CHARGING',448,46)
 ink.fillStyle='#e8edeb';ink.font='29px sans-serif'
 ink.fillText('急停',158,427)
 ink.fillText('刷卡区',667,427)
 ink.strokeStyle='#dae4e4';ink.lineWidth=7
 for(const r of [22,44,66]){
  ink.beginPath();ink.arc(622,285,r,-.75,.75);ink.stroke()
 }
 ink.fillStyle='#cad6da';ink.fillRect(704,245,10,80)
 ink.fillStyle='#85959a';ink.font='23px sans-serif';ink.fillText('DC   •   20 kW',424,470)
 const decal=new T.CanvasTexture(label);decal.colorSpace=T.SRGBColorSpace;decal.anisotropy=8
 const legends=new T.InstancedMesh(new T.PlaneGeometry(.464,.265).rotateY(Math.PI/2),new T.MeshStandardMaterial({map:decal,transparent:true,depthWrite:false}),5)
 group.add(legends)
 const cabinet=new T.InstancedMesh(mergeGeometries(parts),new T.MeshPhysicalMaterial({vertexColors:true,roughness:.43,metalness:.32,clearcoat:.32}),5)
 const screens=Array.from({length:5},(_,i)=>{
  const z=123.2+i*5.3
  legends.setMatrixAt(i,new T.Matrix4().makeTranslation(881.194,1.805,z))
  cabinet.setMatrixAt(i,new T.Matrix4().makeTranslation(880.92,.736,z))
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=536
  const ctx=canvas.getContext('2d')!,map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const display=new T.Mesh(new T.PlaneGeometry(.436,.303).rotateY(Math.PI/2),new T.MeshBasicMaterial({map,toneMapped:false}))
  display.position.set(881.197,2.133,z)
  const strip=new T.Mesh(new T.BoxGeometry(.009,.015,.367),new T.MeshBasicMaterial({toneMapped:false}))
  strip.position.set(881.193,2.426,z)
  group.add(display,strip)
  let previous=-1
  return (kw:number)=>{
   if(previous===kw)return
   previous=kw
   const accent=kw?'#69deb4':'#90bce8'
   strip.material.color.set(accent)
   ctx.fillStyle='#101c26';ctx.fillRect(0,0,768,536)
   ctx.fillStyle='#213342';ctx.fillRect(0,0,768,94)
   ctx.fillStyle='#edf4f7';ctx.font='500 37px sans-serif';ctx.fillText('SJTU   /   直流充电终端',36,60)
   ctx.font='bold 45px sans-serif';ctx.fillText('DC  0'+(i+1),590,63)
   ctx.fillStyle=accent;ctx.font='38px sans-serif';ctx.fillText(kw?'●  充电中':'●  待机',38,173)
   ctx.fillStyle='#f7fafc';ctx.font='500 112px sans-serif';ctx.fillText(kw+' kW',31,311)
   ctx.fillStyle='#425463';ctx.fillRect(38,360,692,17)
   ctx.fillStyle=accent;ctx.fillRect(38,360,692*kw/20,17)
   ctx.fillStyle='#b9c9d4';ctx.font='35px sans-serif';ctx.fillText('额定 20 kW',38,470);ctx.fillText('负载率  '+Math.round(kw*5)+'%',488,470)
   map.needsUpdate=true
  }
 })
 cabinet.castShadow=cabinet.receiveShadow=true
 group.add(cabinet)
 return ()=>{
  const data=document.getElementById('network')?.dataset
  const count=Number(data?.connected??5)
  screens.forEach((draw,i)=>draw(i<count?Number(data?.kw??12):0))
 }
}
