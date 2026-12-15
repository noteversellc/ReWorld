import * as T from 'three'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'

// A periodic slope field. The mip chain suppresses subpixel ripples near the horizon.
function windTexture(){
 const size=256, mask=size-1
 const heights=new Float32Array(size*size)
 let seed=431
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 for(let i=0;i<72;i++){
  const a=(rand()-.5)*2.3, k=3+rand()**2*40
  const x=Math.round(Math.sin(a)*k),y=Math.round(Math.cos(a)*k)
  const phase=rand()*size
  const line=Float32Array.from({length:size},(_,j)=>Math.sin((j+phase)*2*Math.PI/size)/k)
  for(let v=0;v<size;v++)for(let u=0;u<size;u++)heights[v*size+u]+=line[(u*x+v*y)&mask]
 }
 const data=new Uint8Array(size*size*4)
 const h=(u:number,v:number)=>heights[(v&mask)*size+(u&mask)]
 for(let v=0;v<size;v++)for(let u=0;u<size;u++){
  const i=(v*size+u)*4
  data[i]=T.MathUtils.clamp(128+215*(h(u+1,v)-h(u-1,v)),0,255)
  data[i+1]=T.MathUtils.clamp(128+175*(h(u,v+1)-h(u,v-1)),0,255)
  data[i+2]=T.MathUtils.clamp(128+38*h(u,v),0,255)
  data[i+3]=255
 }
 const map=new T.DataTexture(data,size,size)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}

const vertexShader=`
uniform mat4 textureMatrix;
attribute float river;
varying vec4 mirror;
varying vec3 world;
varying float channel;
void main(){
 channel=river;
 world=(modelMatrix*vec4(position,1.)).xyz;
 mirror=textureMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
uniform sampler2D tDiffuse,wind;
uniform float time,live;
varying vec4 mirror;
varying vec3 world;
varying float channel;

float bank(vec2 p){
 if(channel>.5)return 14.;
 if(p.x<200.){
  vec2 q=p/vec2(85.,-50.);
  float t=atan(q.y,q.x);
  float r=1.+.074*sin(3.*t+1.)+.048*sin(5.*t)+.035*cos(7.*t);
  float west=(r-length(q))*55.;
  float inlet=1.-length((p-vec2(-63.,-66.))/vec2(11.,39.));
  return max(west,inlet*12.);
 }
 if(p.x>1000.){
  float u=(p.x-1287.)/133., f=max(0.,1.-u*u);
  return max(0.,101.*f-178.-p.y);
 }
 if(p.y< -350.)return (1.-length((p-vec2(444.,-405.))/vec2(44.,26.)))*26.;
 return (1.-length((p-vec2(561.,-276.))/vec2(66.,75.)))*66.;
}
vec2 rings(vec2 p,float age){
 float r=length(p);
 float gap=r-age*1.17;
 return p/max(.01,r)*sin(13.*gap)*exp(-gap*gap*1.45)*smoothstep(0.,.8,age)*(1.-smoothstep(1.,4.,age));
}
void main(){
 vec2 p=world.xz;
 vec3 eye=normalize(cameraPosition-world);
 float dist=distance(cameraPosition,world);
 float shore=max(0.,bank(p));
 float edge=min(shore,max(0.,length(p-vec2(53.,22.))-7.65));
 vec3 swell=texture2D(wind,p*.009+vec2(.002,-.004)*time).rgb-.5;
 vec3 a=texture2D(wind,p*.042+vec2(.007,-.019)*time+swell.xy*.022).rgb-.5;
 vec3 b=texture2D(wind,mat2(.83,-.55,.55,.83)*p*.093+vec2(-.018,-.031)*time).rgb-.5;
 vec2 c=texture2D(wind,p*.223+vec2(.01,-.048)*time).rg-.5;
 float gust=.84+.44*swell.z+.14*sin(dot(p,vec2(.12,.068))-.45*time);
 vec2 slope=(swell.xy*.036+a.xy*.114+b.xy*.098+c*.064)*gust;
 slope*=.54+.46*smoothstep(0.,4.,edge);
 slope+=.044*(rings(p-vec2(42.,25.),mod(time,11.))+rings(p-vec2(-11.,10.),mod(time+5.,13.)));
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 float grazing=1.-clamp(dot(eye,normal),0.,1.);
 float fresnel=.085+.84*pow(grazing,3.12);
 vec2 uv=mirror.xy/max(.0001,mirror.w);
 vec2 bend=(viewMatrix*vec4(slope.x,0.,slope.y,0.)).xy;
 bend.y+=dot(eye.xz,slope)*.72;
 float fade=smoothstep(0.,.035,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 uv+=bend*vec2(.078,.168)*fade*(.32+.68*smoothstep(0.,5.,edge));
 vec3 reflected=texture2D(tDiffuse,uv).rgb;
 vec3 sky=mix(vec3(.17,.38,.55),vec3(1.,.8,.54),pow(grazing,3.));
 vec3 blur=texture2D(tDiffuse,uv+vec2(.0006,.0029)).rgb+texture2D(tDiffuse,uv-vec2(.0006,.0029)).rgb;
 reflected=mix(sky,.44*reflected+.28*blur,live);
 float depth=1.-exp(-shore*(.28+.135*swell.z+.07*a.z));
 float sand=texture2D(wind,p*.57+slope*.09).b;
 float caustic=pow(max(0.,1.-abs(a.z+b.z)*6.),4.);
 vec3 water=mix(vec3(.088,.145,.086)*( .74+.42*sand+.28*caustic ),vec3(.014,.059,.045),depth);
 water*=.96+.38*swell.z+.19*a.z+.12*b.z;
 vec3 color=mix(water,reflected*vec3(.81,.835,.756),fresnel);
 // Short crests pick up the bright sky, with less sparkle in sheltered water.
 float crest=dot(normal.xz,vec2(.37,.93));
 float shimmer=smoothstep(.052,.13,crest)*(.35+max(0.,a.z+.4));
 float glints=pow(shimmer,3.)*smoothstep(0.,4.,edge);
 color+=vec3(1.,.88,.61)*glints*1.75;
 vec3 light=normalize(vec3(.69,.68,.39));
 vec3 H=normalize(eye+light);
 float shine=max(dot(normal,H),0.);
 float sun=pow(shine,850.)*.52+pow(shine,5200.)*8.;
 color+=vec3(1.,.75,.4)*sun;
 color+=vec3(.47,.75,.88)*max(0.,slope.y*.65+slope.x*.46);
 float pier=length(max(abs(p-vec2(75.,22.))-vec2(16.,2.),0.));
 color*=mix(.51,1.,smoothstep(.0,1.15,edge))*mix(.50,1.,smoothstep(0.,1.85,pier));
 float haze=smoothstep(max(105.,cameraPosition.y*1.48),max(105.,cameraPosition.y*1.48)+max(660.,cameraPosition.y*1.88),dist);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(.761,.776,.738,1.)).rgb,haze);
}`

// Reuse the exact lake triangles from the Blender export; keep the bridge decks in the opaque scene.
function easternBasins(world:T.Group){
 const mesh=world.getObjectByName('WaterwaysRoads') as T.Mesh
 const g=mesh.geometry, pos=g.getAttribute('position'), index=g.getIndex()!
 const keep:number[]=[], water:number[]=[], channels:number[]=[]
 for(let i=0;i<index.count;i+=3){
  const tri=[index.getX(i),index.getX(i+1),index.getX(i+2)]
  const y=pos.getY(tri[0])
  const canal=Math.abs(y-.59)<.0001||Math.abs(y-.585)<.0001
  if((canal||Math.abs(y-.56)<.0001||Math.abs(y-.6)<.0001)&&tri.every(k=>pos.getY(k)===y)){
   for(const k of tri){
    water.push(pos.getX(k),-pos.getZ(k),0)
    channels.push(canal?1:0)
   }
  }else keep.push(...tri)
 }
 g.setIndex(keep)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('river',new T.Float32BufferAttribute(channels,1))
 geometry.setAttribute('position',new T.Float32BufferAttribute(water,3))
 return geometry
}

// Small pockets of wind-blown leaves collect along the lake wall.
function driftingLeaves(scene:T.Scene){
 const shape=new T.Shape()
 shape.moveTo(0,-.5)
 shape.bezierCurveTo(.31,-.2,.29,.24,0,.5)
 shape.bezierCurveTo(-.22,.15,-.32,-.27,0,-.5)
 const mesh=new T.InstancedMesh(new T.ShapeGeometry(shape,4),new T.MeshBasicMaterial({side:T.DoubleSide}),192)
 let seed=451
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const temp=new T.Object3D()
 for(let i=0;i<mesh.count;i++){
  const a=[.54,1.94,2.75,3.82,4.21,5.56][i%6]+(rand()-.5)*.33
  const r=1+.074*Math.sin(3*a+1)+.048*Math.sin(5*a)+.035*Math.cos(7*a)-.015-.10*rand()**2
  temp.position.set(85*r*Math.cos(a),.105+rand()*.008,-50*r*Math.sin(a))
  temp.rotation.set(-Math.PI/2,0,rand()*6.28)
  temp.scale.setScalar(.115+rand()*.24)
  temp.updateMatrix()
  mesh.setMatrixAt(i,temp.matrix)
  mesh.setColorAt(i,new T.Color([0xbd7326,0xe8bc55,0x9c481a,0xab8c39][i%4]))
 }
 mesh.layers.set(1)
 scene.add(mesh)
 return mesh
}

export function addWater(scene:T.Scene,world:T.Group,camera:T.PerspectiveCamera){
 const wind=windTexture(),time={value:0}
 camera.layers.enable(1)
 function surface(geometry:T.BufferGeometry,height:number){
  const lake=new Reflector(geometry,{
   textureWidth:1280,textureHeight:800,multisample:0,
   shader:{name:'Campus water',vertexShader,fragmentShader,uniforms:{
    color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},live:{value:0}
   }}
  })
  lake.rotation.x=-Math.PI/2;lake.position.y=height
  // Reflected cameras only see layer zero, so the two planes cannot reflect each other.
  lake.layers.set(1)
  const mat=lake.material as T.ShaderMaterial
  mat.uniforms.time=time;mat.uniforms.wind={value:wind}
  const render=lake.onBeforeRender
  const lastProjection=new T.Matrix4(),lastPose=new T.Matrix4()
  let sampled=-1
  lake.onBeforeRender=function(...args){
   const p=camera.position
   const distance=height<.5?p.length():Math.min(
    Math.hypot(p.x-1287,p.y,p.z+133),Math.hypot(p.x-561,p.y,p.z+276),Math.hypot(p.x-444,p.y,p.z+405))
   mat.uniforms.live.value=1-T.MathUtils.smoothstep(distance,325,440)
   if(mat.uniforms.live.value>0&&(time.value-sampled>.15||!lastPose.equals(camera.matrixWorld)||!lastProjection.equals(camera.projectionMatrix))){
    render.apply(lake,args)
    lastProjection.copy(camera.projectionMatrix)
    lastPose.copy(camera.matrixWorld)
    sampled=time.value
   }
  }
  lake.userData.kind=height<.5?'lake':'water'
  scene.add(lake)
 }
 const west=new T.PlaneGeometry(208,192).translate(0,32,0)
 west.setAttribute('river',new T.Float32BufferAttribute([0,0,0,0],1))
 surface(west,.08)
 surface(easternBasins(world),.6)
 const leaves=driftingLeaves(scene)
 return (seconds:number)=>{
  time.value=seconds
  leaves.position.set(.16*Math.sin(seconds*.38),0,.13*Math.sin(seconds*.47))
 }
}
