import * as T from 'three'

function sequence(seed:number){
 return ()=> (seed=seed*16807%2147483647)/2147483647
}

function canopy(kind:'willow'|'cluster'|'crown'){
 const random=sequence(927)
 const c=document.createElement('canvas')
 c.width=c.height=kind==='crown'?512:256
 const g=c.getContext('2d')!
 const leaf=(x:number,y:number,r:number,t:number,tone:number)=>{
  g.fillStyle='hsl(57 9% '+tone+'%)'
  g.beginPath()
  g.ellipse(x,y,r,r*(kind==='willow'?.106:.46),t,0,Math.PI*2)
  g.fill()
 }
 if(kind==='willow'){
  for(let i=0;i<27;i++){
   const u=random()*2-1,h=(.29+random()*.67)*(1-.32*Math.abs(u))
   const offset=random()*20
   let x=128,y=offset
   for(let j=0;j<47;j++){
    const f=j/46
    const nx=128+u*107*(1-Math.exp(-f*5))+5*Math.sin(6*f+u*5)
    const ny=offset+h*242*f**1.72
    g.strokeStyle='#777768';g.lineWidth=.75
    g.beginPath();g.moveTo(x,y);g.lineTo(nx,ny);g.stroke()
    x=nx;y=ny
    for(const side of [-1,1])leaf(x+side*random()*4,y+3,3+random()*5,1.55+side*random()*.78,38+random()*36+16*(1-f))
   }
  }
 }else{
  const scale=c.width/256
  g.scale(scale,scale)
  const count=kind==='crown'?162:57
  const clusters=Array.from({length:count},()=>{
   const angle=random()*6.28,r=Math.sqrt(random())*98
   return {x:128+r*Math.cos(angle),y:128+r*Math.sin(angle),r:10+random()*15}
  }).sort((a,b)=>b.y-a.y)
  for(const branch of clusters){
   const shade=42+random()*23+(128-branch.y)*.145
   for(let j=0;j<150;j++){
    const a=random()*6.28,d=Math.sqrt(random())*branch.r
    const dy=d*Math.sin(a)
    leaf(branch.x+Math.cos(a)*d,branch.y+dy,(1.28+random()*3.2)/scale,a,shade+random()*24-.72*dy)
   }
  }
 }
 const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace
 return tex
}

type Tree={x:number,z:number,h:number,spread:number,color:T.Color,willow:boolean,seed:number}

export function grove(scene:T.Scene,sites:number[][]){
 const rand=sequence(1896)
 const trees:Tree[]=[]
 const colors=[0x546a35,0x6c804b,0x75884b,0x445a39,0x45652f,0x677530,0x9c8b39,0x385637,0x947931,0x506833]
 function plant(x:number,z:number,h:number,willow=false){
  const shade=willow?0x718041:colors[Math.floor(rand()*colors.length)]
  trees.push({x,z,h,willow,spread:willow?.48:.29+rand()*.16,color:new T.Color(shade).multiplyScalar(.85+rand()*.42),seed:trees.length+1988})
 }
 for(let i=0;i<246;i++){
  const t=rand()*6.283,k=1+.074*Math.sin(t*3+1)+.048*Math.sin(t*5)+.035*Math.cos(t*7)+rand()*.22
  const x=100*k*Math.cos(t),z=-62*k*Math.sin(t)+46*Math.max(0,-Math.sin(t))**4
  if(x< -39&&x> -85&&z< -22)continue
  if(x> -40&&x<30&&z< -120)continue
  if(z>46&&x> -45&&x<25)continue
  if(z<0&&Math.abs(x)<54||x>45&&Math.abs(z-22)<6||Math.abs(x)>113)continue
  plant(x,z,7+rand()*9,i%5===0)
 }
 for(let x=-53;x<56;x+=5.8+rand()*3){
  if(x>-22&&x< -4)continue
  plant(x,-53.5-rand()*.83,10.4+rand()*4.6,rand()<.8)
 }
 for(const [x,z] of sites){
  if(x> -82&&x< -39&&z< -27&&z> -116)continue
  if(Math.abs(x+12)<18&&z>230&&z<326)continue
  if(z>45&&z<117&&x> -39&&x<18)continue
  if(x>806&&x<884&&z>99&&z<125)continue
  if(x>883&&x<930&&z>65&&z<110)continue
  if(Math.abs(x)<22&&z< -98&&z> -137)continue
  plant(x,z,8+rand()*10)
 }
 for(const [x,z] of [[-84,-68],[-82,-61],[-81,-53],[-85,-42],[-80,-89],[-36,-53],[5,-53],[41,-54],[49,-51]])plant(x,z,10.6+rand()*3.65,true)
 for(const [x,z] of [[874,123],[880,147],[867,112],[811,110],[794,110],[850,111],[831,113]])plant(x,z,5.7+rand()*2.4)
 for(let i=0;i<110;i++){
   const a=rand()*6.28
   const x=53+Math.cos(a)*9.3,z=22+Math.sin(a)*9.3
   if(Math.abs(z-22)<2.45||z>23.8||x<51)continue
   if(i%9===0)plant(x,z,5.6+rand()*3.4,i%2===0)
 }
 for(let i=0;i<100;i++){
  const x=-46+rand()*97,z=-56-rand()*1.7
  if(x< -20||x> -7)plant(x,z,1.3+rand()*2.8)
 }
 for(let i=0;i<98;i++){
  const x=84+rand()*10,z=rand()*82-40
  if(Math.abs(z-22)>5&&z> -27&&Math.hypot(x/85,z/50)>1.12)plant(x,z,10+rand()*7)
 }
 for(const [x,z] of [[-20,-56],[-28,-54],[4,-55],[34,-53],[-45,-51],[49,-52],[-17,-56]])plant(x,z,10+rand()*3)
 const verge=sequence(2516)
 for(let i=0;i<82;i++){
  const u=i/41-1
  if(Math.abs(u)<.09)continue
  const a=Math.atan(202*u/133),offset=7+verge()*3.5
  plant(1287+133*u+offset*Math.sin(a),-178+101*(1-u*u)+offset*Math.cos(a),6+verge()*5,i%8===0)
 }
 for(const [x,z] of [[-175.5,76.5],[291,117]]){
  for(const side of [-1,1])for(let i=0;i<19;i++){
   plant(x+(side>0?37:60)*side+verge()*2.8,z-73+i*8,7+verge()*7)
  }
 }
 for(let j=0;j<17;j++){
  const x=679+j*10.7
  if(Math.abs(x-766.5)>7)plant(x,-217.8+verge()*1.75,6.1+verge()*4)
 }
 for(const s of [-1,1])for(const z of [-225,-234,-243])plant(766.5+8.4*s,z,4.3+verge()*2.1)
 const matrix=new T.Object3D(),vertical=new T.Vector3(0,1,0)
 const batch=(geometry:T.BufferGeometry,material:T.Material,limit:number)=>{
  const m=new T.InstancedMesh(geometry,material,limit)
  m.userData.kind='trees';m.count=0;m.castShadow=m.receiveShadow=true
  scene.add(m)
  return m
 }
 const bush=(kind:Parameters<typeof canopy>[0],max:number)=>{
  const mat=new T.MeshLambertMaterial({map:canopy(kind),side:T.DoubleSide,alphaTest:.4,alphaToCoverage:true})
  mat.onBeforeCompile=s=>{
   s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    objectNormal=normalize(vec3(uv-.5,.47));
   `)
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*vec3(1.03,1.08,.95),.41);
    #include <opaque_fragment>
   `)
  }
  return batch(new T.PlaneGeometry(),mat,max)
 }
 const hedges=bush('cluster',5800)
 const sprout=sequence(9381)
 for(const [cx,cz,w,d] of [[877.5,122,1.29,6.87],[877.5,141,1.29,6.87],[778.5,112,11.8,1.45],[809.5,112,11.8,1.45],[840.5,112,11.8,1.45],[865.5,112,11.8,1.45]]){
  for(let j=0;j<920;j++){
   const side=j%4<2?-1:1
   const x=j%4===0||j%4===2?side*w*.5:(sprout()-.5)*w
   const z=j%4===1||j%4===3?side*d*.5:(sprout()-.5)*d
   const h=(j%3!==0?1.18+sprout()*.57:1.74+sprout()*.085)
   matrix.position.set(cx+x,h,cz+z)
   matrix.rotation.set(sprout()*2,sprout()*6.28,sprout()-.5)
   matrix.scale.setScalar(.39+sprout()*.28)
   matrix.updateMatrix()
   hedges.setMatrixAt(hedges.count,matrix.matrix)
   hedges.setColorAt(hedges.count++,new T.Color().setHSL(.19+sprout()*.047,.44,(h-1)*.22+.075))
  }
 }
 const crown=bush('crown',trees.length*4)
 const detail=bush('cluster',46000)
 const willow=bush('willow',7200)
 const wood=new T.MeshLambertMaterial({color:0x534031})
 const stem=batch(new T.CylinderGeometry(.52,1,1,7),wood,trees.length)
 const branches=batch(new T.CylinderGeometry(.28,1,1,5),wood,17500)
 const foot=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x121b12})
 foot.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 st;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nst=uv-.5;')
  s.fragmentShader='varying vec2 st;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   diffuseColor.a=.53*pow(max(0.,1.-length(st)*2.),2.);
   #include <opaque_fragment>
  `)
 }
 const shade=batch(new T.PlaneGeometry(),foot,trees.length)
 shade.castShadow=shade.receiveShadow=false
 function place(m:T.InstancedMesh,color?:T.Color){
  matrix.updateMatrix()
  if(m.count>=m.instanceMatrix.count)throw new Error('Tree batch overflow')
  if(color)m.setColorAt(m.count,color)
  m.setMatrixAt(m.count++,matrix.matrix)
 }
 const delta=new T.Vector3()
 function limb(m:T.InstancedMesh,a:T.Vector3,b:T.Vector3,r:number){
  delta.subVectors(b,a)
  matrix.position.lerpVectors(a,b,.5)
  matrix.scale.set(r,delta.length(),r)
  matrix.quaternion.setFromUnitVectors(vertical,delta.normalize())
  place(m)
 }
 for(const {x,z,h} of trees){
  limb(stem,new T.Vector3(x,.46,z),new T.Vector3(x,h*.61,z),h*.021)
  matrix.position.set(x,.51,z);matrix.rotation.set(-Math.PI/2,0,0);matrix.scale.set(h*.99,h*.99,1);place(shade)
 }
 function nearTree(tree:Tree){
  const {x,z,h,color,spread,seed}=tree
  const r=sequence(seed*7369)
  const root=new T.Vector3(x,h*.25,z)
  for(let j=0;j<10;j++){
   const a=j*2.4+r()*.58
   const reach=h*spread*(.3+.45*r())*(j>7?.54:1)
   const tip=new T.Vector3(x+Math.sin(a)*reach,(.49+.032*j+r()*.124)*h,z+Math.cos(a)*reach)
   const mid=root.clone().lerp(tip,.56)
   mid.y+=h*.052
   limb(branches,root,mid,h*.012);limb(branches,mid,tip,h*.0065)
   for(let k=0;k<5;k++){
    const b=k*2.4+r()
    const size=h*(.247+r()*.177)
    matrix.position.copy(tip).add(new T.Vector3(Math.sin(b)*h*.082,(r()-.45)*h*.15,Math.cos(b)*h*.082))
    matrix.rotation.set((r()-.5)*2.5,b,r()-.5,'YXZ')
    matrix.scale.set(size,size*(.86+r()*.22),1)
    place(detail,color.clone().multiplyScalar(.62+j*.074+r()*.49))
   }
   if(tree.willow){
    for(let k=0;k<8;k++){
     const b=k*2.4+r()
     const drop=h*(.39+r()*.34)
     matrix.position.copy(tip).add(new T.Vector3(Math.sin(b)*h*.105,h*.09-drop*.5,Math.cos(b)*h*.105))
     matrix.rotation.set(r()*.24-.12,b,r()*.2-.1,'YXZ')
     matrix.scale.set(h*.21,drop,1)
     place(willow,color.clone().multiplyScalar(1.26+r()*.62))
    }
   }
  }
 }
 const shrubs=batch(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial(),9000)
 function hedge(x:number,z:number,length:number,width:number,y:number){
  for(let i=0;i<length*17;i++){
   matrix.position.set(x+(rand()-.5)*length,y+(rand()-.5)*.22,z+(rand()-.5)*width)
   matrix.scale.set(.21+rand()*.22,.16+rand()*.2,.2+rand()*.12)
   matrix.rotation.set(rand(),rand(),rand())
   place(shrubs,new T.Color(0x5e722e).multiplyScalar(.52+rand()*.66))
  }
 }
 hedge(868,106,12,1.28,1.37);hedge(811,105,54,1.42,1.53);hedge(852,105,28,1.38,1.55)
 for(const x of [778.5,809.5,840.5,865.5])hedge(x,112,11.7,1.43,1.73)
 for(const x of [-34,15])hedge(x,-54.9,22,1.36,1.52)
 for(const side of [-1,1])for(let i=0;i<7;i++)hedge(766.5+side*(26+i*9),-230.5,6.52,2.36,2.05)
 for(const side of [-1,1])for(let j=0;j<7;j++)hedge(side*13,-98-j,2.19,.89,1.6)
 const nearLimit=165,willowLimit=310
 const farHeight=trees.reduce((max,tree)=>Math.max(max,tree.h*.5+(tree.willow?willowLimit:nearLimit)),0)
 const last=new T.Vector3(10000,0,0)
 let distant=false
 return (eye:T.Vector3)=>{
  const allFar=eye.y>farHeight
  if(allFar&&distant)return false
  if(allFar===distant&&eye.distanceToSquared(last)<30**2)return false
  distant=allFar
  last.copy(eye)
  const batches=[crown,branches,detail,willow]
  for(const m of batches)m.count=0
  for(const tree of trees){
   const {x,z,h,color,spread}=tree
   const distance=(eye.x-x)**2+(eye.y-h*.5)**2+(eye.z-z)**2
   if((distance<nearLimit**2||tree.willow&&distance<willowLimit**2)&&detail.count<45000&&(!tree.willow||willow.count<7100)){
    nearTree(tree)
    continue
   }
   for(let i=0;i<4;i++){
    matrix.position.set(x,h*.68,z)
    matrix.scale.set(h*spread*2,i===3?h*spread*2:h*.69,1)
    matrix.rotation.set(i===3?-1.57:.14,i*2.1+tree.seed,0,'YXZ')
    place(crown,color)
   }
  }
  for(const m of batches){
   m.instanceMatrix.needsUpdate=true
   if(m.instanceColor)m.instanceColor.needsUpdate=true
   m.computeBoundingSphere()
  }
  return true
 }
}
