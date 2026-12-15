import * as T from 'three'

export function verge(group:T.Group){
 let state=310528
 function random(){state=state*16807%2147483647;return state/2147483647}
 const coords:number[]=[],colors:number[]=[],faces:number[]=[]
 const tint=new T.Color()
 for(let k=0;k<23500;k++){
  const x=881.415+random()*1.27,z=118.36+random()*26.45
  const density=.55+.17*Math.cos(x*21+z*3)+.14*Math.sin(z*16-x*9)
  const scale=.023+.067*random()*density
  const shade=(.76+random()*.36)*(1-.5*Math.exp(-(x-881.43)*11))
  tint.setHSL(.195+random()*.072,.26+random()*.29,.164+random()*.085)
  for(let j=0;j<3;j++){
   const a=2.4*j+random(),dx=Math.cos(a),dz=Math.sin(a),w=.004+random()*.005
   const h=scale*(.43+random()*.81)
   const start=coords.length/3
   for(const t of [0,.56,1]){
    const lean=h*(.18*t+.5*t*t)
    for(const side of [-1,1]){
     coords.push(x+dx*lean+side*w*(1-t)*dz,.487+t*h,z+dz*lean-side*w*(1-t)*dx)
     const b=shade*(.64+t*.85)
     colors.push(tint.r*b,tint.g*b,tint.b*b)
    }
   }
   faces.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(faces)
 const normals=new Float32Array(coords.length)
 for(let n=1;n<normals.length;n+=3)normals[n]=1
 geo.setAttribute('normal',new T.BufferAttribute(normals,3))
 const blades=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x111806}))
 blades.receiveShadow=true
 const lod=new T.LOD()
 lod.position.set(882,0,131)
 blades.position.copy(lod.position).negate()
 lod.addLevel(blades,0);lod.addLevel(new T.Group(),32)
 group.add(lod)
}
