import {tr,locale} from './locale'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {useEffect,useRef} from 'react'
import type {Place} from '../src/parts'

const vertex=`
 varying vec2 st;
 varying vec3 normalV;
 varying vec3 eye;
 varying vec3 globe;
 void main(){
  st=uv;globe=position;
  vec4 p=modelViewMatrix*vec4(position,1.);
  normalV=normalMatrix*normal;
  eye=-p.xyz;
  gl_Position=projectionMatrix*p;
 }`
const common=`
 varying vec2 st;
 varying vec3 normalV;
 varying vec3 eye;
 varying vec3 globe;
 const vec3 sun=vec3(-.773,.48,.413);
`
const fragment=common+`
 uniform sampler2D earth;
 uniform sampler2D clouds;
 void main(){
  vec3 n=normalize(normalV);
  vec3 view=normalize(eye);
  float angle=max(0.,dot(view,n));
  float day=dot(n,sun);
  float rim=1.-angle;
  vec3 albedo=texture2D(earth,st).rgb;
  float sea=1.-smoothstep(.04,.15,albedo.r+albedo.g*.45);
  albedo=mix(albedo,vec3(.015,.092,.185)+albedo*vec3(.4,.67,.81),sea);
  float glow=pow(max(0.,dot(reflect(-sun,n),view)),34.);
  float cloud=texture2D(clouds,st).r;
  float shade=texture2D(clouds,st+vec2(-.001,.0015)).r;
  vec3 rgb=albedo*(1.-shade*.44)+sea*glow*vec3(.31,.34,.31);
  rgb=mix(rgb,vec3(.98,.985,1.),cloud*.9);
  rgb*=.055+smoothstep(-.19,.27,day)*(.67+.48*max(day,0.));
  float scattering=.21+.79*smoothstep(-.5,.28,day);
  rgb+=vec3(.045,.24,.57)*pow(rim,2.4)*scattering;
  rgb+=vec3(.49,.79,1.)*pow(rim,7.)*scattering;
  rgb+=vec3(.015,.045,.085)*scattering;
  gl_FragColor=vec4(rgb,1.);
 }`
function cloudTexture(){
 const w=1536,h=768
 const pixels=new Uint8Array(w*h)
 const noise=(x:number,y:number)=>{
  const a=Math.sin(x*127.1+y*311.7)*43758.545
  return a-Math.floor(a)
 }
 const grid=new Float32Array(512*512)
 for(let i=0;i<grid.length;i++)grid[i]=noise(i%512,i>>9)
 function smooth(x:number,y:number){
  const i=Math.floor(x),j=Math.floor(y)
  let a=x-i,b=y-j
  a=a*a*(3-2*a);b=b*b*(3-2*b)
  const base=(j&511)*512,next=((j+1)&511)*512,k=i&511,l=(i+1)&511
  return (grid[base+k]*(1-a)+grid[base+l]*a)*(1-b)+(grid[next+k]*(1-a)+grid[next+l]*a)*b
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/67,v=y/53
  const a=u+1.4*smooth(u,v)+smooth(u*2,v*2)*.22,b=v+1.3*smooth(u+31,v)+.14*smooth(u*2+44,v*2)
  let f=0
  for(let i=1;i<=64;i*=2)f+=(smooth(a*i,b*i*1.65)-.5)/Math.pow(i,.53)
  const border=Math.min(1,x/28,(w-x)/28,y/50,(h-y)/50)
  pixels[y*w+x]=Math.min(236,Math.max(0,(f-.12)*275))*border
 }
 const t=new T.DataTexture(pixels,w,h,T.RedFormat)
 t.generateMipmaps=true;t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}
const rad=Math.PI/180
const at=(lat:number,lon:number)=>new T.Vector3(Math.cos(lat*rad)*Math.cos(lon*rad),Math.sin(lat*rad),-Math.cos(lat*rad)*Math.sin(lon*rad))
export type Flight=(lat:number,lon:number,done:()=>void)=>void
export function Planet({places,select,flight,link}:{link:(id:string)=>string,flight:{current?:Flight},places:Place[],select:(lat:number,lon:number)=>void}){
 const ref=useRef<HTMLCanvasElement>(null)
 const pins=useRef(new Map<string,HTMLDivElement>())
 const latest=useRef(select);latest.current=select
 const projects=useRef(places);projects.current=places
 const repaint=useRef<()=>void>()
 useEffect(()=>{repaint.current?.()},[places,locale])
 useEffect(()=>{
  const canvas=ref.current!
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.005,100)
  scene.background=new T.Color(0x010308)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.09;controls.rotateSpeed=.43
  controls.minDistance=1.045;controls.maxDistance=9
  const tex=new T.TextureLoader().load('/earth.jpg',()=>draw())
  tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const clouds=cloudTexture()
  const ball=new T.Mesh(new T.SphereGeometry(1,192,128),new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{earth:{value:tex},clouds:{value:clouds}}}))
  const halo=new T.Mesh(new T.SphereGeometry(1.095,192,128),new T.ShaderMaterial({vertexShader:vertex,fragmentShader:common+`
   void main(){
    vec3 n=normalize(normalV);
    float r=length(cross(normalize(eye),n))*1.095;
    float day=.24+.76*smoothstep(-.6,.35,dot(n,sun));
    float fade=exp(-max(0.,r-1.)*68.)*(1.-smoothstep(1.04,1.094,r));
    gl_FragColor=vec4(vec3(.105,.408,1.)*day,fade*.88);
   }`,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.BackSide}))
  scene.add(ball,halo)
  const stars=new T.BufferGeometry(),xyz=[],values=[]
  for(let i=0;i<5700;i++){
   const v=new T.Vector3().randomDirection().multiplyScalar(36)
   xyz.push(...v.toArray())
   const light=.055+Math.random()**6*.87
   values.push(light*.8,light*.9,light)
  }
  stars.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  stars.setAttribute('color',new T.Float32BufferAttribute(values,3))
  const sky=new T.Points(stars,new T.PointsMaterial({vertexColors:true,size:1,sizeAttenuation:false}))
  scene.add(sky)
  let closed=false,frame=0
  function draw(){
   if(closed)return
   renderer.render(scene,camera)
   const width=canvas.clientWidth,height=canvas.clientHeight
   const center=(1+new T.Vector3().project(camera).x)*width/2
   const visible=[]
   for(const p of projects.current){
    const el=pins.current.get(p.id)
    if(!el)continue
    const pos=at(p.lat,p.lon)
    const front=pos.dot(camera.position)>1
    const v=pos.project(camera)
    el.hidden=!front||Math.abs(v.x)>1||Math.abs(v.y)>1
    if(el.hidden)continue
    const label=el.firstElementChild as HTMLAnchorElement
    visible.push({el,label,x:(1+v.x)*width/2,y:(1-v.y)*height/2})
   }
   const occupied=visible.map(({x,y})=>({x:x-6,y:y-6,w:12,h:12}))
   for(const {el,label,x,y} of visible){
    el.style.left=x+'px';el.style.top=y+'px'
    const w=label.offsetWidth,h=label.offsetHeight
    let placed=false
    for(const dy of [0,1,-1,2,-2]){
     for(const side of [x<center?-1:1,x<center?1:-1]){
      const left=side===1?x+12:x-12-w,top=y-h/2+dy*(h+4)
      if(left<3||left+w>width-3||top<0||top+h>height)continue
      if(occupied.some(r=>left<r.x+r.w+3&&left+w+3>r.x&&top<r.y+r.h+3&&top+h+3>r.y))continue
      label.style.left=left-x+'px';label.style.top=top-y+'px'
      occupied.push({x:left,y:top,w,h})
      placed=true;break
     }
     if(placed)break
    }
    label.style.visibility=placed?'visible':'hidden'
   }
  }
  repaint.current=draw
  function resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   renderer.setPixelRatio(Math.min(2,devicePixelRatio))
   renderer.setSize(w,h,false)
   camera.aspect=w/h
   camera.setViewOffset(w,h,w>900?-Math.round(w*.085):0,w<700?-Math.round(h*.055):0,w,h)
   camera.position.copy(at(25,116)).multiplyScalar(Math.sqrt(1+(1.13/(Math.tan(17*rad)*Math.min(1,w/h)))**2))
   controls.maxDistance=Math.max(9,camera.position.length()*1.5)
   camera.updateProjectionMatrix();controls.update();draw()
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas)
  const tick=()=>{if(!closed)controls.update()}
  const change=()=>{draw();cancelAnimationFrame(frame);frame=requestAnimationFrame(tick)}
  controls.addEventListener('change',change)
  resize()
  let flying=false
  flight.current=(lat,lon,done)=>{
   if(flying)return
   flying=true
   controls.enabled=false
   cancelAnimationFrame(frame)
   const from=camera.position.clone().normalize(),distance=camera.position.length()
   const to=new T.Quaternion().setFromUnitVectors(from,at(lat,lon))
   const start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1250
   const rotate=(now:number)=>{
    const t=Math.min(1,(now-start)/duration),u=Math.min(1,t*1.48)
    const q=new T.Quaternion().slerp(to,u*u*(3-2*u))
    camera.position.copy(from).applyQuaternion(q).multiplyScalar(1.03+(distance-1.03)*Math.pow(1-t*t,2))
    camera.lookAt(0,0,0)
    draw()
    if(t<1)frame=requestAnimationFrame(rotate)
    else done()
   }
   frame=requestAnimationFrame(rotate)
  }
  let start=[0,0]
  const down=(e:PointerEvent)=>{start=[e.clientX,e.clientY]}
  const up=(e:PointerEvent)=>{
   if(flying||Math.hypot(e.clientX-start[0],e.clientY-start[1])>4||e.button!==0)return
   const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera)
   const p=ray.ray.intersectSphere(new T.Sphere(new T.Vector3(),1),new T.Vector3())
   if(p)latest.current(Math.asin(p.y)/rad,Math.atan2(-p.z,p.x)/rad)
  }
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointerup',up)
  return ()=>{
   flight.current=undefined;closed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose()
   canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up)
   for(const mesh of [ball,halo,sky]){mesh.geometry.dispose();mesh.material.dispose()}
   tex.dispose();clouds.dispose();renderer.dispose()
  }
 },[])
 return <div className="planet"><canvas ref={ref} aria-label={tr("可旋转的地球仪")}/>{places.map(p=>
  <div key={p.id} className="earthSpot" hidden ref={el=>{if(el)pins.current.set(p.id,el);else pins.current.delete(p.id)}}>
   <a href={link(p.id)}>{p.id==='minhang'?tr('上海交通大学'):p.id==='xuedao'||p.id==='xuhui'?tr(p.name):p.name}</a>
  </div>)}</div>
}
