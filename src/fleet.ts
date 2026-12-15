import {spokes} from './spokes'
import {highland} from './highland'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

type Point=[number,number,number]
type Bay=[number,number,number,number,number]
const paint=[0xbbc1c7,0x315b5e,0x647f96,0x3a3c41,0x912133,0x183e42]
function fascia(z:number){
 return 2.33-.32*(.22*z*z+.78*z**5)
}
const mix=T.MathUtils.lerp
const smooth=T.MathUtils.smoothstep
const profiles=[
 [[-1.99,1.01],[-1.57,1.15],[-.81,1.394],[-.18,1.437],[.34,1.39],[1.21,.91]],
 [[-2.16,1.02],[-1.74,1.125],[-.9,1.39],[-.3,1.45],[.32,1.405],[1.28,.91]],
 [[-2.06,1.01],[-1.57,1.19],[-.91,1.423],[-.18,1.502],[.31,1.46],[1.23,.91]],
 [[-2.25,1.13],[-2.09,1.645],[-1.85,1.739],[-.25,1.77],[.48,1.715],[1.3,1.035]]
]
function skins(i:number){
 const suv=i===3
 const positions:number[]=[],groups:number[][]=[[],[],[]]
 function surface(rows:Point[][],material:(j:number,k:number)=>number){
  const start=positions.length/3
  rows.forEach((row,j)=>row.forEach((p,k)=>{
   positions.push(...p)
   if(j&&k){
    const a=start+j*row.length+k,b=a-row.length
    const g=groups[material(j,k)]
   if(row[k][2]>0)g.push(b-1,b,a,a,a-1,b-1)
   else g.push(b-1,a,b,a,b-1,a-1)
   }
  }))
 }
 for(const side of [-1,1]){
  const rows:Point[][]=[]
  for(let j=0;j<=240;j++){
   const x=4.66*(j/240-.5),front=smooth(x,1.07,2.33),rear=smooth(-x,1.87,2.33)
   const d=Math.min(Math.abs(x-1.43),Math.abs(x+1.46))
   const arch=.393,base=d<arch?.354+Math.sqrt(arch**2-d*d):.175
   const shoulder=.945+.047*Math.exp(-d*d*4)-.033*x-[.195,.207,.182,.093][i]*front-.082*rear+(suv?.125:0)
   const crown=shoulder+.032-.024*front+.022*(1-front)*Math.exp(-((x-1.2)**2)*4)
   const w=.938-.078*smooth(Math.abs(x),1.94,2.34)+.028*Math.exp(-d*d*5)-.042*front-.037*rear
   const edge=smooth(Math.abs(x),1.44,2.33)
   const row:Point[]=[]
   function point(z:number,h:number){const taper=x>0?fascia(z)-2.33:.22*z**5
    const fillet=x>0?.043*smooth(x,2.19,2.33)*(1-z**4):0
    row.push([x+edge*taper,h-fillet,side*w*z])}
   point(0,crown);point(.47,crown-.006);point(.62,crown-.015)
   point(.68,crown-.022);point(.7,crown-.019);point(.79,shoulder+.012)
   point(.87,shoulder+.005);point(.93,shoulder-.008);point(.967,shoulder-.031)
   for(const [f,z] of [[.13,.989],[.18,1],[.22,.998],[.37,.991],[.61,.99],[.79,.978],[.89,.98],[.96,.965],[1,.953]])
    point(z-(i===1?.022:.012)*Math.exp(-((f-.7)**2)*34)*(1-smooth(Math.abs(x),.5,1.2)),mix(shoulder,base,f))
   point(.91,base);point(.76,base+.045)
   rows.push(row)
  }
  surface(rows,()=>0)
  for(const row of [rows[0],rows[240]]){
   const end:Point[]=[]
   for(let j=0;j<=8;j++){
    if(j===8){end.push(row[0]);break}
    for(let m=0;m<4;m++){
     const from=row[8-j],to=row[7-j]
     end.push([mix(from[0],to[0],m/4),mix(from[1],to[1],m/4),mix(from[2],to[2],m/4)])
    }
   }
   const front=row[0][0]>0
   const grid:Point[][]=[]
   const levels=[0,.13,.18,.22,.37,.61,.79,.89,.96,1]
   for(let k=0;k<=27;k++){
    const f=mix(levels[Math.floor(k/3)],levels[Math.min(9,Math.floor(k/3)+1)],k%3/3)
    const [x,y,z]=row[8]
    const outer=row[8+Math.min(9,Math.floor(k/3))]
    const a=k%3/3
    const next=row[Math.min(17,9+Math.floor(k/3))]
    grid.push(end.map(([px,py,pz])=>{
     const u=pz/z
     const shaping=front?.034*Math.sin(Math.PI*f)-.018*Math.exp(-((f-.64)**2)*80)-.072*f**5:-.022*Math.sin(f*3.14)+.082*f**5
     return [px+(mix(outer[0],next[0],a)-x)*u+shaping*(1-u**4),mix(outer[1],next[1],a)+(py-y)*(1-f),mix(outer[2],next[2],a)*u]
    }))
   }
   surface(grid,()=>0)
  }
  const curve=new T.CatmullRomCurve3(profiles[i].map(([x,y])=>new T.Vector3(x,y,0)),false,'catmullrom',.32)
  const cab:Point[][]=[]
  for(let j=0;j<=100;j++){
   const {x,y}=curve.getPoint(j/100)
   const belt=.934-.033*x+(suv?.124:0)
   const rise=Math.max(.008,y-belt)
   const w=.867-rise*(suv?.173:.267)
   cab.push([[0,y],[.45,y-.009],[w-.067,y-.032],[w-.028,y-.047],[w,y-.072],[w+.012,y-.088],
    [mix(.886,w,.5),belt+rise*.49],[.879,belt+.038],[.884,belt+.015],[.886,belt],[.878,belt-.056]].map(([z,h])=>[x,h,z*side]))
  }
  surface(cab,(j,k)=>{
   const x=cab[j][0][0]
   if(k<=2)return suv&&j>14&&j<21?0:1
   if(k<=4)return 0
   if(k===5||k>=8||x>-.29&&x<-.19||suv&&x< -1.3&&x> -1.41)return 2
   return j<9||j>94?0:1
  })
 }
 return groups.map(index=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setIndex(index);g.computeVertexNormals()
  return g
 })
}

function finish(color:number,roughness:number,metalness:number){
 return new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:1,clearcoatRoughness:.085,side:T.DoubleSide})
}
export function fleet(scene:T.Scene){
 const bays:Bay[]=[]
 for(let i=0;i<5;i++)bays.push([879.4,.735,121+i*5.3,Math.PI/2,i])
 for(let i=0;i<3;i++)bays.push([18+i*6.33,.71,-58.6,0,i+1])
 for(let i=0;i<7;i++)bays.push([695+i*7,.49,-211,Math.PI,i%6])
 const body=finish(0xffffff,.22,.49),glass=finish(0x081018,.095,.32)
 glass.transparent=true;glass.opacity=.84;glass.depthWrite=false;glass.side=T.FrontSide
 const upholstery=new T.MeshStandardMaterial({color:0x4e4945,roughness:.84})
 const cushion=new RoundedBoxGeometry(1,1,1,3,.27)
 const rubber=new T.MeshStandardMaterial({color:0x161719,roughness:.82})
 const alloy=finish(0xabb2b8,.21,.83),black=finish(0x101316,.35,.19)
 const tail=new T.MeshStandardMaterial({color:0x9c0911,emissive:0x690301})
 const white=new T.MeshStandardMaterial({color:0xe8f4ff,emissive:0x8196a2})
 const unit=new T.BoxGeometry(),disc=new T.CylinderGeometry(1,1,1,36),rod=new T.CylinderGeometry(1,1,1,10),ball=new T.SphereGeometry(1,16,10)
 const rim=new T.TorusGeometry(.233,.008,8,52)
 const axis=new T.Vector3(0,1,0)
 const frame=new T.Object3D(),local=new T.Object3D()
 let proxy=false
 const batches=new Map<string,{geo:T.BufferGeometry,mat:T.Material,items:{matrix:T.Matrix4,color:number,proxy:boolean}[]}>()
 function add(geo:T.BufferGeometry,mat:T.Material,p:Point,scale:Point,rot:Point=[0,0,0],color=0xffffff){
  const key=geo.uuid+mat.uuid
  if(!batches.has(key))batches.set(key,{geo,mat,items:[]})
  local.position.set(...p);local.scale.set(...scale);local.rotation.set(...rot);local.updateMatrix()
  batches.get(key)!.items.push({matrix:frame.matrix.clone().multiply(local.matrix),color,proxy:proxy&&mat!==shadow})
 }
 function seam(a:Point,b:Point,r:number,mat:T.Material){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),d=end.clone().sub(start)
  const rot=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(axis,d.clone().normalize()))
  add(rod,mat,start.lerp(end,.5).toArray(),[r,d.length(),r],[rot.x,rot.y,rot.z])
 }
 const shadow=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x100e09})
 shadow.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 st;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nst=uv*2.-1.;')
  s.fragmentShader='varying vec2 st;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   diffuseColor.a=.77*(1.-smoothstep(.25,1.,pow(st.x*st.x,2.)+pow(st.y*st.y,2.)));
   #include <opaque_fragment>
  `)
 }
 const contact=new T.PlaneGeometry(.69,.393).rotateX(-Math.PI/2)
 const floor=new T.PlaneGeometry(5.28,2.51).rotateX(-Math.PI/2)
 const tread=[-.065,-.023,.023,.065].flatMap(z=>[[.36,z-.006],[.352,z-.004],[.352,z+.004],[.36,z+.006]])
 const tire=new T.LatheGeometry([[.224,-.111],[.29,-.124],[.335,-.113],[.357,-.086],...tread,[.357,.086],[.335,.113],[.29,.124],[.224,.111]].map(([x,y])=>new T.Vector2(x,y)),56)
 const alloys=profiles.map((_,i)=>spokes(i))
 const machined=finish(0xffffff,.27,.82);machined.vertexColors=true
 const shells=profiles.map((_,i)=>skins(i))
 const wheelRing=new T.TorusGeometry(.314,.002,4,48)
 const well=new T.CylinderGeometry(.38,.38,.19,48)
 const plate=new T.PlaneGeometry(.48,.143).rotateY(Math.PI/2)
 const models=['Model 3','XPENG P7','NIO ET5','Li L9']
 const plates=models.map(name=>{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=152
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#13171a';ctx.fillRect(0,0,512,152)
  ctx.fillStyle='#e6eaeb';ctx.font='500 69px Arial';ctx.textAlign='center';ctx.fillText(name,256,100)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return new T.MeshStandardMaterial({map})
 })
 for(const [x,y,z,t,i] of bays){
  proxy=x===879.4&&i%4===0
  const id=i%4,suv=id===3,c=paint[i]
  const length=[1.012,1.043,1.025,1.118][id]
  frame.position.set(x,y,z);frame.rotation.y=t;frame.scale.set(length,suv?1.025:1,suv?1.04:1);frame.updateMatrix()
  add(floor,shadow,[0,.007,0],[1,1,1])
  const [skin,panes,pillars]=shells[id]
  add(skin,body,[0,0,0],[1,1,1],[0,0,0],c)
  add(panes,glass,[0,0,0],[1,1,1])
  add(pillars,black,[0,0,0],[1,1,1])
  add(unit,rubber,[0,.185,0],[3.94,.08,1.415])
  if(id>=2)add(ball,black,[suv?.44:.31,suv?1.725:1.48,0],[.129,.053,.119])
  for(const s of [-1,1]){
   for(const u of [-1.46,1.43]){
    const wheel=(geo:T.BufferGeometry,mat:T.Material,z:number,r=1,d=1,rot=false)=>add(geo,mat,[u,.36,s*z],[r/length,rot?d:r,rot?r:d],[rot?Math.PI/2:0,0,0])
    add(contact,shadow,[u,.011,s*.8],[1,1,1])
    wheel(well,rubber,.694,1,1,true)
    wheel(tire,rubber,.8,1,1,true)
    wheel(wheelRing,rubber,.921)
    wheel(rim,alloy,.92)
    wheel(disc,black,.89,.236,.05,true)
    wheel(disc,black,.913,.169,.008,true)
    wheel(disc,black,.918,.1,.009,true)
    wheel(disc,alloy,.934,.044,.017,true)
    wheel(disc,black,.944,.029,.005,true)
    for(let j=0;j<5;j++){
     const a=j*Math.PI*.4
     add(disc,alloy,[u+.054*Math.cos(a)/length,.36+.054*Math.sin(a),s*.944],[.007,.008,.007],[Math.PI/2,0,0])
    }
    add(cushion,body,[u+.125,.36,s*.919],[.053,.154,.023],[0,0,0],0x994f31)
    add(alloys[id],machined,[u,.36,s*.917],[1/length,1,1],[s<0?Math.PI:0,0,0])
   }
   const lift=suv?.124:0
   seam([-1.71,1.002+lift,.884*s],[1.09,.91+lift,.884*s],.008,suv?alloy:black)
   seam([-1.06,.205,.912*s],[1.025,.205,.912*s],.021,black)
   for(const u of [-1.01,-.05]){
    add(ball,black,[u,.827+lift,s*.943],[.105,.016,.01])
    add(ball,body,[u,.827+lift,s*.947],[.098,.012,.009],[0,0,0],c)
   }
   for(const u of [-.234,.932,-1.223]){
    const points:Point[]=[]
    for(let k=0;k<=14;k++){
     const f=k/14,px=u+(u< -1?.221*smooth(f,0,.78):.024*Math.sin(f*Math.PI))
     const d=Math.min(Math.abs(px-1.43),Math.abs(px+1.46))
     const w=.938+.028*Math.exp(-d*d*5)
     const sy=.945+.047*Math.exp(-d*d*4)-.033*px+lift
     const base=d<.393?.354+Math.sqrt(.393**2-d*d):.175
     const h=mix(sy-.041,.227,f)
     if(h<base)break
     const r=(sy-h)/(sy-base)
     const knots=[[0,.957],[.13,.989],[.18,1],[.22,.998],[.37,.991],[.61,.99],[.79,.978],[.89,.98],[.96,.965],[1,.953]]
     const k1=knots.findIndex(v=>v[0]>=r)
     if(k1<1)continue
     const a=knots[k1-1],b=knots[k1]
     points.push([px,h,s*(w*(mix(a[1],b[1],(r-a[0])/(b[0]-a[0]))-(id===1?.022:.012)*Math.exp(-((r-.7)**2)*34)*(1-smooth(Math.abs(px),.5,1.2)))+.002)])
    }
    for(let k=1;k<points.length;k++)seam(points[k-1],points[k],.004,rubber)
   }
   seam([.812,.939+lift,.867*s],[.757,1.006+lift,1.015*s],.028,black)
   add(ball,black,[.755,1.027+lift,1.034*s],[.106,.061,.131])
   add(ball,body,[.768,1.05+lift,1.034*s],[.098,.047,.13],[0,0,0],c)
   add(ball,alloy,[.68,1.034+lift,1.048*s],[.015,.045,.101])
   for(const u of [-1.03,.06]){
    add(cushion,upholstery,[u,1.017+lift,.414*s],[.194,.421,.479],[0,0,.18])
    add(cushion,upholstery,[u-.043,1.23+lift,.414*s],[.165,.195,.266],[0,0,.12])
   }
   const h=suv?.789:id===1?.584:.61
   const lamp:Point[]=[]
   for(let k=0;k<=22;k++){
    const f=k/22,v=(id===1||suv?0:.47)+f*(id===1||suv?.794:.324)
    const nose=fascia(v/.818)+.012
    lamp.push([nose-.033*f**7,h+(id===1?.032:suv?.025:.064)*f**3,s*v])
   }
   for(let k=1;k<lamp.length;k++){
    const lens=([a,b,d]:Point):Point=>[a+.023,b+.007,d+s*.016]
    seam(lamp[k-1],lamp[k],suv?.035:.029,black)
    seam(lens(lamp[k-1]),lens(lamp[k]),suv?.014:.008,white)
   }
   if(id===0||id===2){
    add(ball,black,[2.229,.578,s*.659],[.057,.033,.173],[0,-s*.65,0])
    add(ball,alloy,[2.264,.582,s*.664],[.044,.015,.115],[0,-s*.65,0])
   }
   if(id!==0){
    const ly=suv?.54:id===2?.469:.439
    for(let j=0;j<10;j++){
     const p=(k:number):Point=>{
      const z=.592+.019*k
      return [fascia(z/.818)+.019,ly+.016*k/10,z*s]
     }
     seam(p(j),p(j+1),suv?.055:.041,black)
    }
    for(let j=0;j<3;j++){
     const z=.632+.049*j
     const angle=-s*(.59+j*.12)
     const base=fascia(z/.818)+.019
     add(ball,alloy,[base+.031,ly+.009,s*(z+.033)],[.023,.025,.026],[0,angle,0])
     add(ball,glass,[base+.039,ly+.009,s*(z+.045)],[.023,.021,.021],[0,angle,0])
    }
    const skirt:Point[]=[[1.86,.215,.826*s],[2.004,.193,.816*s],[2.167,.181,.702*s],[2.258,.174,.428*s],[2.271,.175,0]]
    for(let j=1;j<skirt.length;j++)seam(skirt[j-1],skirt[j],.016,black)
   }
   for(let k=0;k<12;k++){
    const v=k/12*.82
    const p=(v:number):Point=>[-2.35+.17*(v/.905)**4,.807+lift+v*v*.04,s*v]
    seam(p(v),p(v+.07),.021,tail)
   }
  }
  const lift=suv?.124:0
  add(cushion,black,[-.34,.913+lift,0],[2.75,.117,1.626])
  add(cushion,black,[.795,.948+lift,0],[.42,.091,1.527])
  add(rim,black,[.563,1.054+lift,-.407],[.82,.82,.82],[0,Math.PI/2,.21])
  add(cushion,black,[.637,1.094+lift,.044],[.048,.194,.317],[0,0,-.2])
  for(const side of [1,-1]){
   add(unit,black,[side*2.35,.443,0],[.037,.157,.496])
   add(plate,plates[id],[side*2.371,.443,0],[1,1,1],[0,side===1?0:Math.PI,0])
  }
  add(cushion,black,[2.261,.278,0],[.164,.126,1.078])
  for(let k=0;k<4;k++)seam([2.344,.245+.022*k,-.48],[2.344,.245+.022*k,.48],.004,rubber)
 }
 const cars=new T.Group()
 cars.userData.kind='vehicle';scene.add(cars)
 const substitutes:{mesh:T.InstancedMesh,base:number,total:number}[]=[]
 for(const {geo,mat,items} of batches.values()){
  const mesh=new T.InstancedMesh(geo,mat,items.length)
  items.sort((a,b)=>Number(a.proxy)-Number(b.proxy))
  const base=items.findIndex(item=>item.proxy)
  if(base>=0)substitutes.push({mesh,base,total:items.length})
  items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color))})
  mesh.castShadow=mesh.receiveShadow=mat!==shadow;cars.add(mesh)
 }
 const carsCenter=new T.Vector3(879,1,131)
 let detailed:T.Group|undefined
 let near=false
 let captured=false
 return (renderer:T.WebGLRenderer,camera:T.Camera)=>{
  const show=!!detailed&&camera.position.distanceToSquared(carsCenter)<48**2
  if(show!==near){
   near=show
   detailed!.visible=near
   for(const {mesh,base,total} of substitutes)mesh.count=near?base:total
   renderer.shadowMap.needsUpdate=true
  }
  if(captured||camera.position.distanceToSquared(carsCenter)>80**2)return
  const target=new T.WebGLCubeRenderTarget(512,{type:renderer.extensions.has("EXT_color_buffer_float")?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const probe=new T.CubeCamera(.2,1200,target)
  probe.position.set(880,2.14,122)
  cars.visible=false
  probe.update(renderer,scene)
  cars.visible=true
  for(const m of [body,glass,black,alloy,machined]){
   m.envMap=target.texture
   m.envMapIntensity=m===glass?1.28:.78
   m.needsUpdate=true
  }
  captured=true
  renderer.shadowMap.needsUpdate=true
  highland(target.texture).then(model=>{
   detailed=model
   model.visible=false
   cars.add(model)
   performance.mark('highland-ready')
  }).catch(e=>console.warn('高精车辆载入失败，保留基础模型',e))
 }
}
