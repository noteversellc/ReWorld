import * as T from 'three'

export function spokes(style:number){
 const pos:number[]=[],idx:number[]=[],rgb:number[]=[]
 const count=[7,5,5,10][style]
 const graphite=new T.Color(0x454b52),metal=new T.Color(0xc3c8ca)
 for(let j=0;j<count;j++)for(const side of [-1,1]){
  const start=pos.length/3
  for(let n=0;n<=10;n++){
   const t=n/10,r=.045+t*.185
   const spread=[.115,.225,.275,.104][style]
   const a=j*Math.PI*2/count+.05+side*(.024+spread*t*t)+.12*Math.sin(Math.PI*t)
   const w=(.012+Math.sin(t*Math.PI)*.009+t*.007)*(style===3?.64:1)
   const depth=.013+.012*Math.sin(Math.PI*t)-t*.007
   const section=[[-1,-.02],[-.87,.001],[-.52,.004],[.21,.003],[.93,-.002],[1,-.019]]
   section.forEach(([u,h],k)=>{
    pos.push(r*Math.cos(a)-w*u*Math.sin(a),r*Math.sin(a)+w*u*Math.cos(a),depth+h)
    const tint=k===1||k===2?metal:graphite
    rgb.push(tint.r,tint.g,tint.b)
    if(n&&k){
     const m=start+n*section.length+k
     idx.push(m-7,m-1,m,m-7,m,m-6)
    }
   })
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
