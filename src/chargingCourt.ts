import {verge} from './verge'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function surface(){
 const canvas=document.createElement('canvas')
 canvas.width=768;canvas.height=1024
 const ctx=canvas.getContext('2d')!
 let seed=3989
 function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 ctx.fillStyle='#f6f4dece'
 for(const x of [113,637])ctx.fillRect(x,8,17,1008)
 for(const y of [8,998])ctx.fillRect(113,y,541,17)
 ctx.fillStyle='#216459b5'
 ctx.fillRect(139,30,490,81)
 ctx.fillStyle='#f1f6e2';ctx.textAlign='center';ctx.font='bold 44px sans-serif'
 ctx.fillText('新 能 源 车 位',384,86)
 for(const x of [246,521]){
  const g=ctx.createLinearGradient(x-60,0,x+60,0)
  g.addColorStop(0,'#191c1e00');g.addColorStop(.5,'#14191444');g.addColorStop(1,'#191c1e00')
  ctx.fillStyle=g;ctx.fillRect(x-60,0,120,1024)
 }
 const pixels=ctx.getImageData(0,0,768,1024)
 for(let k=0;k<pixels.data.length;k+=4){
  const v=(noise()+noise()-1)*41+(noise()<.025?-42:0)
  for(let i=0;i<3;i++)pixels.data[k+i]+=v
 }
 ctx.putImageData(pixels,0,0)
 const markings=new T.CanvasTexture(canvas)
 markings.colorSpace=T.SRGBColorSpace;markings.anisotropy=8
 const loader=new T.TextureLoader()
 function tiles(name:string){
  const inline=document.getElementById(name)?.textContent?.trim()
  const texture=loader.load(inline?'data:image/jpeg;base64,'+inline:'/'+name+'.jpg')
  texture.anisotropy=8
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.repeat.set(2.26,3)
  return texture
 }
 const map=tiles('pavers')
 map.colorSpace=T.SRGBColorSpace
 const mat=new T.MeshStandardMaterial({map,normalMap:tiles('pavers-normal'),normalScale:new T.Vector2(.68,.68),roughness:.76})
 mat.onBeforeCompile=shader=>{
  shader.uniforms.markings={value:markings}
  shader.fragmentShader='uniform sampler2D markings;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
   #include <map_fragment>
   vec4 ink=texture2D(markings,vMapUv/vec2(2.26,3.));
   diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*(.61+diffuseColor.r),ink.a);
  `)
 }
 return mat
}
export function chargingCourt(group:T.Group){
 verge(group)
 const deck=new T.InstancedMesh(new T.BoxGeometry(3.99,.092,5.3),surface(),5)
 const parts:T.BufferGeometry[]=[]
 function block(x:number,y:number,z:number,w:number,h:number,d:number,color:number,r=0){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d).toNonIndexed()
  const c=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts.push(g.translate(x,y,z))
 }
 for(const side of [-1,1]){
  block(.82*side,.052,1.99,.6,.104,.16,0x222628,.025)
  for(const dx of [-.18,.18])block(.82*side+dx,.06,1.99,.091,.094,.162,0xe2ad35,.009)
 }
 block(1.88,-.044,0,.19,.108,5.29,0x414647)
 for(let k=0;k<6;k++)block(1.93,-.169,(k-2.5)*5.3/6,.164,.321,5.3/6-.006,0x93938c,.006)
 block(0,-.195,0,3.97,.25,5.299,0x797973)
 for(let j=0;j<96;j++)block(1.88,.011,-2.62+j*.055,.179,.013,.024,0x777973)
 block(1.53,.021,2.2,.77,.042,.935,0xadafa9,.017)
 for(const z of [1.62,2.54]){
  const x=1.81
  block(x,.013,z,.179,.025,.179,0x303335,.004)
  for(const u of [-1,1])for(const v of [-1,1])
   block(x+.066*u,.03,z+.066*v,.018,.016,.018,0x949797,.003)
  function ring(y:number,r:number,h:number,c:number){
   const g=new T.CylinderGeometry(r,r,h,28).toNonIndexed()
   const rgb=new Float32Array(g.attributes.position.count*3)
   const tint=new T.Color(c)
   for(let k=0;k<rgb.length;k+=3)tint.toArray(rgb,k)
   g.setAttribute('color',new T.BufferAttribute(rgb,3))
   parts.push(g.translate(x,y,z))
  }
  ring(.37,.052,.694,0x212426)
  for(const h of [.326,.485,.644])ring(h,.053,.084,0xf2b735)
  ring(.722,.055,.021,0x3c3c38)
 }
 const trim=new T.InstancedMesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.72}),5)
 for(let i=0;i<5;i++){
  const z=121+5.3*i
  deck.setMatrixAt(i,new T.Matrix4().makeTranslation(879.4,.692,z))
  trim.setMatrixAt(i,new T.Matrix4().makeTranslation(879.4,.738,z))
 }
 deck.receiveShadow=trim.receiveShadow=trim.castShadow=true
 group.add(deck,trim)
}
