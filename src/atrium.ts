import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Diffuse bounce and polished-floor reflections are local to the main library hall.
export function galleryMaterial(){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.58})
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 hallPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhallPos=position;')
  s.fragmentShader=`
   varying vec3 hallPos;
   vec2 well(vec2 p){
    float row=clamp(floor((p.y-2.)/5.45),0.,4.);
    return p-vec2(mod(row,2.)<.5?-1.8:1.8,4.8+row*5.45);
   }
   float grain(vec2 p){return fract(52.982*fract(dot(floor(p),vec2(.06711,.005838))));}
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 p=vec3(hallPos.x-766.5,hallPos.y,-hallPos.z-254.);
   vec3 dir=normalize(hallPos-cameraPosition);
   float lightPool=exp(-dot(well(p.xz),well(p.xz))*.069);
   float bounce=.20+.27*lightPool+.2*smoothstep(1.,9.,p.y);
   if(p.y<.8){
    vec2 tile=p.xz/1.16;
    vec2 edge=abs(fract(tile)-.5);
    float grid=smoothstep(.486,.499,max(edge.x,edge.y));
    diffuseColor.rgb*=.92+.07*grain(tile)-.16*grid;
    float nearColumn=length(vec2(abs(p.x)-6.86,mod(p.z+.375,4.03)-2.015));
    float grounded=smoothstep(.31,1.08,nearColumn);
    diffuseColor.rgb*=.57+.43*grounded;
    vec2 ray=p.xz+vec2(dir.x,-dir.z)*9.84/max(.01,-dir.y);
    float visible=step(0.,ray.y)*step(ray.y,31.)*(1.-smoothstep(5.2,6.4,abs(ray.x)));
    float bloom=exp(-.61*dot(well(ray),well(ray)));
    totalEmissiveRadiance+=visible*(.05+bloom*.67)*vec3(.79,.92,1.)*grounded;
    totalEmissiveRadiance+=vec3(.3,.24,.17)*exp(-pow(abs(abs(ray.x)-5.48)*1.9,2.))*step(ray.y,32.);
   }
   if(p.y>10.60 && p.y<10.64){
    float r=length(well(p.xz));
    float beam=smoothstep(1.67,1.74,r);
    diffuseColor.rgb*=.93-.39*exp(-abs(r-1.72)*24.);
    float center=mod(clamp(floor((p.z-2.)/5.45),0.,4.),2.)<.5?1.8:-1.8;
    float smallWell=length(vec2(p.x-center,well(p.xz).y-1.02));
    beam*=smoothstep(.97,1.04,smallWell);
    totalEmissiveRadiance+=mix(vec3(1.38,1.97,2.47),vec3(.18),beam);
   }
   if(p.y>4.8 && p.y<5.04 && diffuseColor.r>.97)totalEmissiveRadiance+=vec3(1.,.85,.55);
   totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.96,.90)*bounce;
  `)
 }
 return mat
}

export function atriumDetails(world:T.Group){
 const cycle=world.getObjectByName('MainLibraryBike')
 if(cycle instanceof T.Mesh){
  const bikes=new T.InstancedMesh(cycle.geometry.translate(-799,-.79,238),new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.32}),15)
  const pose=new T.Object3D()
  for(let i=0;i<bikes.count;i++){
   pose.position.set(799+i*1.03,.79,-238+.26*Math.sin(i*2.27))
   pose.rotation.y=1.17+.29*Math.cos(i*4.94)
   pose.updateMatrix()
   bikes.setMatrixAt(i,pose.matrix)
   bikes.setColorAt(i,new T.Color([0xffffff,0xb1c2cc,0xffba54,0x7896a8,0xe69371][i%5]))
  }
  cycle.removeFromParent()
  bikes.castShadow=bikes.receiveShadow=true
  world.add(bikes)
 }
 const group=new T.Group()
 group.position.set(766.5,0,-254)
 group.name='AtriumDetail'
 const parts:T.BufferGeometry[]=[]
 function paint(geo:T.BufferGeometry,tone:number,x:number,y:number,z:number){
  const color=new T.Color(tone)
  const rgb=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
  geo.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts.push(geo.translate(x,y,-z))
 }
 for(let i=0;i<5;i++){
  const x=i%2?1.8:-1.8,z=4.8+i*5.45
  paint(new T.TorusGeometry(1.72,.052,8,56).rotateX(Math.PI/2),0xb8b4a4,x,10.58,z)
  paint(new T.TorusGeometry(1.01,.036,8,40).rotateX(Math.PI/2),0xa8aaa7,-x,10.56,z+1.02)
 }
 for(const s of [-1,1]){
  const slope=s<0?.204:.23
  paint(new T.CylinderGeometry(.052,.052,Math.hypot(8.19,21*slope),12).rotateZ(-Math.PI/2+s*Math.atan(slope/.39)),0x82522b,-s*.065,s<0?9.052:4.415,s<0?28.05:24.29)
  for(let i=0;i<3;i++){
   const x=5.24*s,z=7.48+6.3*i
   paint(new T.CylinderGeometry(.44,.3,.72,24),0xf3ede1,x,1.14,z)
   paint(new T.CylinderGeometry(.392,.38,.06,24),0x553929,x,1.49,z)
   for(let k=0;k<35;k++){
    const a=k*2.4,r=.15+.58*(k/35)
    const leaf=new T.SphereGeometry(1,8,6).scale(.114,.48,.063).rotateZ(-r*2).rotateY(-a)
    paint(leaf,[0x40502a,0x647b45,0x293f21,0x87934a][k%4],x+r*.58*Math.cos(a),1.99-r*.43,z-r*.58*Math.sin(a))
   }
  }
  for(let j=0;j<6;j++){
   const z=5.6+3.16*j
   for(let k=0;k<4;k++){
    paint(new T.BoxGeometry(.071,.062,3.08),0x8a6647,s*10.37,1.37+k*.65,z)
    for(let i=0;i<18;i++){
     const h=.37+Math.cos(i+j*2+k)*.089
     paint(new T.BoxGeometry(.28,h,.113),[0xaa7152,0x79745c,0x804f36,0xddd4b3,0x526978,0xc2a15c,0x925549][(i*i+7*j+k+i*j)%7],s*10.41,1.41+k*.65+h*.5,z+i*.16-1.43)
    }
   }
  }
 }
 const fixtures=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.52,emissive:0x15120c}))
 fixtures.castShadow=fixtures.receiveShadow=true
 group.add(fixtures)
 world.add(group)
}

export function polishedFloor(scene:T.Scene){
 const floor=new Reflector(new T.PlaneGeometry(22.4,24),{
  textureWidth:640,textureHeight:384,multisample:0,clipBias:.002,
  shader:{name:'Atrium marble',uniforms:{textureMatrix:{value:null},tDiffuse:{value:null},color:{value:null}},
   vertexShader:`
    varying vec4 mirror;
    varying vec2 tile;
    uniform mat4 textureMatrix;
    void main(){
     tile=position.xy;
     mirror=textureMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec4 mirror;
    varying vec2 tile;
    uniform sampler2D tDiffuse;
    void main(){
     vec2 uv=mirror.xy/max(.001,mirror.w);
     vec2 grid=abs(fract(tile/1.25)-.5);
     float grout=smoothstep(.482,.5,max(grid.x,grid.y));
     vec3 ref=vec3(0.);
     for(int i=-2;i<=2;i++){
      vec2 blur=vec2(sin(float(i)*4.)*.0018,.005*float(i));
      ref+=texture2D(tDiffuse,uv+blur).rgb*.2;
     }
     vec3 stone=vec3(.26,.221,.183)*(.96+.036*sin(34.*tile.x+sin(tile.y*6.)));
     float border=1.-smoothstep(.07,.09,abs(abs(tile.x)-3.35));
     gl_FragColor=vec4((mix(stone,ref,.42))*(1.-.3*grout-.57*border),.76);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`}}
 )
 floor.position.set(766.5,.799,-268)
 floor.rotation.x=-Math.PI/2
 floor.layers.set(1)
 const material=floor.material as T.ShaderMaterial
 material.transparent=true
 material.depthWrite=false
 floor.visible=false
 scene.add(floor)
 return (camera:T.Camera)=>{
  const {x,y,z}=camera.position
  floor.visible=Math.abs(x-766.5)<13&&z< -248&&z> -287&&y<10.6
 }
}
