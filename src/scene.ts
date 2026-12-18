import {initial,type Parts} from './parts'
import {drone,type Instruments} from './flight'
import {polishedFloor} from './atrium'
import {grounds} from './grounds'
import {siyuan} from './siyuan'
import {energyScene} from './energyScene'
import {fleet} from './fleet'
import {navigate,atriumView} from './navigation'
import {photography} from './photography'
import {skyDome,horizon,lightDirection} from './daylight'
import {addWater} from './water'
import {grove} from './grove'
import {campus} from './campus'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {identify,type Spot} from './locations'
import {landscape} from './land'
const views=[
 [-18,16.8,69,-1,9,-40],
 [5,4.1,21,-.5,8,-65],
 [27,8,43,53,5,22],
 [-82,96,159,-175,2,76],
 [-10,2.39,-72,-10,1.59,-66],
 [720,1800,300,720,0,-223],
 [821,30.5,-123,765,14,-262],
 [1169,250,44,1287,0,-208],
 [1290,3.34,336,1287,9.37,298.5],
 [593,138,132,676,5,-11],
 [259,77,136,180,6,50],
 [-9.5,3.15,305,-12,5.05,258],
 [-78,157,-521,8,0,-383],
 [1396,174,-203,1553,6,-411],
 [-9,4.9,-137,0,11.45,-96],
 [312,111,-359,157,4,-511],
 [1108,85,12,1039,4,-97],
 [300,128,293,291,2,117],
 [910,5.0,80,856,10.1,127],
 [817,111,244,814,8,130],
 [796,39,164,783,12,130],
 [886.26,2.49,118.37,879.63,1.57,122.37],
 [902,13.4,129,878,3.3,136.8],
 [855,485,420,855,0,35],
 ...[0,1,2,3].map(i=>[i===0?884.62:885.78,i===0?2.06:2.36,(i===0?116.79:118.09)+5.3*i,879.38,1.5,121.61+5.3*i]),
 ...Array.from({length:5},(_,i)=>[883.04,2.18,122.07+i*5.3,881.06,1.829,123.48+i*5.3]),
 [766.5,2.39,-257.5,766.5,3.67,-263.5]
]
export async function init(canvas:HTMLCanvasElement,initialView=0,onInside:(v:boolean,atrium:boolean)=>void=()=>{},onManual=()=>{},progress:(s:string)=>void=()=>{},report:(data:Instruments|null)=>void=()=>{},parts:Parts=initial){
 const renderer=new T.WebGLRenderer({canvas,powerPreference:"high-performance"})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.toneMapping=T.ACESFilmicToneMapping
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.15,14000)
 const draw=photography(renderer,scene,camera)
 const controls=new OrbitControls(camera,canvas)
 controls.enableDamping=true;controls.screenSpacePanning=false
 controls.maxDistance=10000;controls.minDistance=.3
 let current=0,stationDetail=false
 let resizePending=true,lastWidth=0,lastHeight=0,lastRatio=0
 const resize=()=>{
  resizePending=false
  const {clientWidth:width,clientHeight:height}=canvas
  if(!width||!height)return false
  const ratio=Math.min(devicePixelRatio,1.65,Math.sqrt(3590000/(width*height)))
  if(width===lastWidth&&height===lastHeight&&ratio===lastRatio)return false
  const aspectChanged=width*lastHeight!==height*lastWidth
  lastWidth=width;lastHeight=height;lastRatio=ratio
  renderer.setDrawingBufferSize(width,height,ratio)
  camera.aspect=width/height;camera.updateProjectionMatrix()
  return aspectChanged
 }
 const scheduleResize=()=>{resizePending=true}
 resize()
 new ResizeObserver(scheduleResize).observe(canvas)
 window.addEventListener('resize',scheduleResize)
 const {world,trees,complete}=await campus()
 progress('正在绘制湖岸与植被…')
 const updateGrove=grove(scene,trees)
 let gate=siyuan(world,parts)
 function replaceGate(next:Parts){
  gate.removeFromParent()
  gate.traverse(o=>{
   if(o instanceof T.Mesh){
    o.geometry.dispose()
    o.material.map?.dispose()
    o.material.dispose()
   }
  })
  gate=siyuan(world,next)
  renderer.shadowMap.needsUpdate=true
 }
 scene.add(world)
 const base=new T.Mesh(new T.PlaneGeometry(40000,40000),new T.MeshBasicMaterial({color:0x202d2c,fog:false,toneMapped:false}))
 base.rotation.x=-Math.PI/2;base.position.y=-1.5;scene.add(base)
 landscape(scene)
 const floor=polishedFloor(scene)
 const updateWater=addWater(scene,world,camera)
 const birds=new T.Group()
 const wing=new T.BufferGeometry()
 wing.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.45,.29,.1,.9,.32,.32,.4,.16,.3],3))
 wing.setIndex([0,1,3,1,2,3])
 const feather=new T.MeshBasicMaterial({color:0x4b4241,side:T.DoubleSide})
 for(let i=0;i<9;i++){
  const bird=new T.Group()
  for(const side of [-1,1]){
   const w=new T.Mesh(wing,feather);w.scale.x=side;bird.add(w)
  }
  bird.position.set(i*2.1,Math.sin(i*4)*1.5,-Math.abs(i-4)*2.5)
  birds.add(bird)
 }
 scene.add(birds)
 const sky=skyDome()
 scene.add(sky)
 const sun=new T.DirectionalLight(0xffefda,3.74), fill=new T.HemisphereLight(0xd6e7ff,0xb4a28c,1.56)
 sun.position.copy(lightDirection).multiplyScalar(200);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-170,right:170,top:170,bottom:-170,near:1,far:520})
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.047;sun.shadow.bias=-.00014
 scene.add(sun,fill,sun.target)
 const lamp=new T.PointLight(0xffce80,48,15)
 lamp.position.set(-12.5,3.83,-70.4);scene.add(lamp)
 const hallLight=new T.PointLight(0xffedd1,54,19)
 hallLight.position.set(-4,4.45,-82);scene.add(hallLight)
 const fog=new T.Fog(horizon,80,365)
 scene.fog=fog
 const nav=navigate(camera,canvas,controls,world,views,onInside,()=>{
  if(current!==-1){current=-1;onManual()}
 })
 const pilot=drone(camera,canvas,controls,nav.suspend,report)
 function go(i:number,instant=false){
  pilot.stop()
  stationDetail=i>=20&&i!==23&&i!==atriumView
  current=i;renderer.shadowMap.needsUpdate=true
  nav.go(i,instant)
 }
 let marker:HTMLElement|null=null,anchor:T.Vector3|undefined
 const projected=new T.Vector3()
 function mark(el:HTMLElement|null,spot?:Spot){
  marker=el;anchor=spot&&new T.Vector3(...spot.point)
  if(el)el.hidden=true
 }
 function locate(spot:Spot){
  pilot.stop();current=-1;stationDetail=false
  nav.focus(new T.Vector3(...spot.point))
 }
 function pinpoint(x:number,y:number){
  const r=canvas.getBoundingClientRect(),cast=new T.Raycaster()
  cast.layers.enable(1)
  cast.setFromCamera(new T.Vector2((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height),camera)
  const meshes:T.Mesh[]=[]
  scene.traverseVisible(o=>{
   if(o instanceof T.Mesh&&o!==sky&&o!==base&&o.parent!==birds)meshes.push(o)
  })
  const hit=cast.intersectObjects(meshes,false)[0]
  if(!hit||Math.abs(hit.point.x)>4000||Math.abs(hit.point.z)>4000)return
  let kind=identify(hit.object.name)
  for(let obj:T.Object3D|null=hit.object;obj;obj=obj.parent)if(obj.userData.kind)kind=obj.userData.kind
  return {kind,point:hit.point.toArray() as Spot['point'],part:hit.object.name==='siyuan.plaque'?'plaque' as const:'arch' as const}
 }
 let energy:ReturnType<typeof energyScene>|undefined
 function power(active:boolean){
  if(active)energy??=energyScene(scene)
  if(energy)energy.group.visible=active
  renderer.shadowMap.needsUpdate=true
 }
 let reflect:ReturnType<typeof fleet>|undefined
 let detailed=false,failed=false
 const details=complete().then(()=>{
  renderer.shadowMap.needsUpdate=true
  grounds(world)
  reflect=fleet(scene)
  detailed=true
  progress('')
 }).catch(e=>{failed=true;console.error(e);progress('片区加载失败，点击重试')})
 if(![0,1,11,14,18].includes(initialView))await details
 go(initialView,true)
 performance.mark('scene-ready')
 let reveal!:()=>void
 const visible=new Promise<void>(done=>{reveal=done})
 let first=true
 let cover=0,airLens=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let last=performance.now()
 renderer.setAnimationLoop(t=>{
  // WebGL clears the buffer on resize. Apply the change only in a frame we repaint.
  if(resizePending&&resize()&&(current===5||current===6)&&!pilot.active()&&!nav.busy())go(current,true)
  const dt=Math.min(.075,(t-last)/1000);last=t
  if(pilot.active())pilot.update(Math.max(0,dt))
  else nav.update(t,dt)
  const flight=nav.busy()
  const focus=nav.indoor()?camera.position:controls.target
  const closeUp=stationDetail&&camera.position.y<12&&!flight
  const radius=closeUp?23:Math.min(1350,Math.max(94,camera.position.y*1.22))
  const shadowStep=Math.max(65,sun.shadow.camera.right*.2)
  sun.shadow.normalBias=closeUp?.009:.047
  if(sun.target.position.distanceTo(focus)>(closeUp?7:42)||Math.abs(radius-sun.shadow.camera.right)>shadowStep||(!flight&&renderer.shadowMap.needsUpdate)){
   sun.target.position.copy(focus)
   sun.position.copy(lightDirection).multiplyScalar(radius*2).add(focus)
   Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:radius*4})
   sun.shadow.camera.updateProjectionMatrix()
   renderer.shadowMap.needsUpdate=true
  }
  // Keep centimetre-scale road layers distinct at campus altitude.
  camera.near=Math.max(.035,camera.position.y*.003,(camera.position.y-100)*.12)
  floor(camera)
  const p=camera.position
  const distance=Math.hypot(Math.max(0,Math.abs(p.x-766.5)-4),Math.max(0,p.z+256,-278-p.z),Math.max(0,p.y-4))
  airLens=T.MathUtils.damp(airLens,pilot.active()?16:0,6,dt)
  camera.fov=46+airLens+(camera.aspect<1?35:20)*(1-T.MathUtils.smoothstep(distance,0,9))
  if(current===23){
   const mobile=innerWidth<=740
   camera.setViewOffset(innerWidth,innerHeight,mobile?0:-145,mobile?innerHeight*.19:0,innerWidth,innerHeight)
  }else if(stationDetail&&innerWidth<=740){
   const panel=document.querySelector<HTMLElement>('.dashboard')
   const offset=Math.max(0,((panel?.offsetHeight??0)-72)*.5)
   camera.setViewOffset(innerWidth,innerHeight,0,offset,innerWidth,innerHeight)
  }else if(camera.view?.enabled)camera.clearViewOffset()
  else camera.updateProjectionMatrix()
  base.material.color.setHex(0x202d2c).lerp(fog.color,1-T.MathUtils.smoothstep(camera.position.y,50,440))
  if(updateGrove(camera.position))renderer.shadowMap.needsUpdate=true
  sky.position.copy(camera.position)
  fog.near=Math.max(105,camera.position.y*1.48);fog.far=fog.near+Math.max(660,camera.position.y*1.88)
  updateWater(t*.001)
  const phase=t*.000065
  birds.scale.setScalar(.47)
  birds.position.set(53*Math.cos(phase),22+4*Math.sin(phase*2),29*Math.sin(phase))
  birds.rotation.y=-phase+Math.PI
  birds.children.forEach((b,i)=>b.children.forEach(w=>w.rotation.z=w.scale.x*.44*Math.sin(i*2+t*.006)))
  const shade=Number(document.getElementById('network')?.dataset.cloud||0)
  cover=shade===0||reduced.matches?shade:T.MathUtils.damp(cover,shade,4,dt)
  sun.intensity=3.74*(1-.55*cover)
  fill.intensity=1.56+.26*cover
  sky.material.uniforms.cover.value=cover
  reflect?.(renderer,camera)
  draw(cover,closeUp&&current>=21&&current!==22?controls.getDistance():0)
  energy?.render(camera)
  if(marker&&anchor){
   projected.copy(anchor).project(camera)
   marker.hidden=Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))>1
   marker.style.left=(projected.x+1)*50+'%'
   marker.style.top=(1-projected.y)*50+'%'
  }
  if(first){
   first=false;reveal()
   performance.mark('first-frame')
   if(!failed)progress(detailed?'':'其余片区加载中…')
  }
  if(current===5){
   const occupied:{x:number,y:number}[]=[]
   for(const el of document.querySelectorAll<HTMLElement>('[data-pin]')){
    const index=Number(el.dataset.pin)
    const pos=new T.Vector3().fromArray(views[index],3).project(camera)
    const x=(pos.x+1)*innerWidth/2,y=(1-pos.y)*innerHeight/2
    const hide=!!flight||pos.z>1||x<46||x>innerWidth-57||(x>innerWidth-126&&Math.abs(y-innerHeight/2)<98)||y<106||y>innerHeight-98||occupied.some(o=>Math.abs(o.x-x)<110&&Math.abs(o.y-y)<50)
    el.style.visibility=hide?'hidden':'visible'
    if(!hide){
     el.style.left=x+'px';el.style.top=y+'px';occupied.push({x,y})
    }
   }
  }
 })
 await visible
 function overlay(group:T.Group){
  group.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
  scene.add(group)
  renderer.shadowMap.needsUpdate=true
  return (visible:boolean)=>{group.visible=visible;renderer.shadowMap.needsUpdate=true}
 }
 return {releaseView(){current=-1;stationDetail=false},overlay,preset:(index:number)=>new T.Vector3().fromArray(views[index],3).toArray() as Spot["point"],pinpoint,mark,locate,gate:()=>gate,replaceGate,pilot,go,power,zoom:nav.zoom,zoomAt:nav.zoomAt,ready:()=>detailed}
}
