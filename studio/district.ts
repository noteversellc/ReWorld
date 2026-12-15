import {tr} from './locale'
import * as T from 'three'
import {VectorTile} from '@mapbox/vector-tile'
import Pbf from 'pbf'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export const half=150
export const metres=Math.PI*6378137/180
type Point=[number,number]
const mapHeaders={'X-ReWorld-Map':'1'}
function clip(points:Point[]){
 for(const ax of [0,1])for(const sign of [-1,1]){
  const next:Point[]=[]
  for(let j=0;j<points.length;j++){
   const a=points[j],b=points[(j+1)%points.length]
   const inside=a[ax]*sign<=half
   if(inside)next.push(a)
   if(inside!==(b[ax]*sign<=half)){
    const t=(sign*half-a[ax])/(b[ax]-a[ax])
    next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
   }
  }
  points=next
 }
 return points
}
export async function district(lat:number,lon:number,east=0,south=0){
 const cos=Math.cos(lat*Math.PI/180)
 const span=360*metres*cos/16384
 const tx=(lon+180)/360*16384+east*2*half/span
 const ty=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*8192+south*2*half/span
 if(ty<half/span||ty>=16384-half/span)throw Error(tr("已到街区数据覆盖边界。"))
 const tiles:Promise<{x:number,y:number,tile:VectorTile}>[]=[]
 for(let x=Math.floor(tx-half/span);x<=Math.floor(tx+half/span);x++)
 for(let y=Math.floor(ty-half/span);y<=Math.floor(ty+half/span);y++){
  if(y<0||y>=16384)continue
  tiles.push(fetch('/api/tile?x='+((x+16384)%16384)+'&y='+y,{headers:mapHeaders}).then(async r=>{
   if(!r.ok)throw Error(tr("建筑数据暂时无法下载，请稍后重试或先保存地点。"))
   return {x,y,tile:new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())))}
  }))
 }
 const group=new T.Group()
 const buckets=new Map<string,T.BufferGeometry[]>()
 const colors:Record<string,number>={ground:0xaab293,road:0x787a79,path:0xbcb4a3,water:0x458292,roof:0x737e80,facade:0xe0ceaf,glass:0x496576,stone:0xcac2b2,park:0x769765}
 let count=0,roads=0,water=0,total=0
 function add(kind:string,g:T.BufferGeometry){
  const geo=g.index?g.toNonIndexed():g
  geo.deleteAttribute('uv')
  total+=geo.attributes.position.count
  if(total>450000)throw Error(tr("选区几何过于复杂，请在附近重新选点。"))
  if(!buckets.has(kind))buckets.set(kind,[])
  buckets.get(kind)!.push(geo)
 }
 function poly(kind:string,rings:Point[][],base:number,h:number){
  const [outer,...holes]=rings.map(clip).map(r=>r.map(([x,z])=>new T.Vector2(x,-z)))
  if(!outer||outer.length<3||Math.abs(T.ShapeUtils.area(outer))<.08)return false
  const shape=new T.Shape(outer)
  shape.holes=holes.filter(h=>h.length>=3).map(h=>new T.Path(h))
  const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,base,0)
  if(!geo.attributes.position.count)return false
  add(kind,geo)
  return true
 }
 add('ground',new T.BoxGeometry(half*2,2,half*2).translate(0,-1,0))
 const seen=new Set<string>()
 for(const {x,y,tile} of await Promise.all(tiles)){
  for(const kind of ['water','landcover','transportation','building']){
   const layer=tile.layers[kind]
   if(!layer)continue
   for(let i=0;i<layer.length;i++){
    const f=layer.feature(i),p=f.properties
    const lines=f.loadGeometry().map(line=>line.map(pt=>[(x+pt.x/f.extent-tx)*span,(y+pt.y/f.extent-ty)*span] as Point))
    const pts=lines.flat()
    if(!pts.length||[0,1].some(a=>[-1,1].some(s=>pts.every(pt=>pt[a]*s>half+10))))continue
    const key=kind+'-'+(f.id??'')+'-'+pts[0].map(n=>n.toFixed(1))+'-'+pts.length
    if(seen.has(key))continue
    seen.add(key)
    if(kind==='transportation'&&f.type===2&&p.brunnel!=='tunnel'){
     const wide=['motorway','trunk','primary','secondary'].includes(String(p.class))
     const path=['path','track','service','pedestrian'].includes(String(p.class))
     if(['rail','aerialway','ferry','transit'].includes(String(p.class)))continue
     for(const line of lines)for(let j=1;j<line.length;j++){
      const [a,b]=line[j-1],[u,v]=line[j],len=Math.hypot(u-a,v-b)
      if(len<.1)continue
      const scale=(wide?6:path?1.5:3.4)/len,dx=(v-b)*scale,dz=(a-u)*scale
      if(poly(path?'path':'road',[[[a+dx,b+dz],[u+dx,v+dz],[u-dx,v-dz],[a-dx,b-dz]]],.04,path?.028:.04))roads++
     }
    }else if(f.type===3){
     const polys:Point[][][]=[]
     for(const ring of lines){
      let area=0
      for(let j=1;j<ring.length;j++)area+=ring[j-1][0]*ring[j][1]-ring[j-1][1]*ring[j][0]
      if(area>0||!polys.length)polys.push([ring]);else polys.at(-1)!.push(ring)
     }
     for(const rings of polys){
      if(kind==='water'){if(poly('water',rings,0,.035))water++;continue}
      if(kind==='landcover'){if(['grass','wood','park'].includes(String(p.class)))poly('park',rings,0,.018);continue}
      if(kind!=='building')continue
      const top=Math.max(2,Math.min(900,Number(p.render_height)||10)),base=Math.max(0,Number(p.render_min_height)||0)
      if(base>=top||!poly(count%3?'facade':'stone',rings,base,top-base))continue
      count++
      poly('roof',rings,top,.16)
      if(count>500)throw Error(tr("建筑数量过多，请重新选点。"))
      const floors=Math.min(32,Math.max(1,Math.round((top-base)/3.5)))
      const outline=rings[0]
      for(let j=1;j<outline.length&&total<290000;j++){
       const [a,b]=outline[j-1],[u,v]=outline[j],l=Math.hypot(u-a,v-b)
       if(l<3||[a,b,u,v].some(n=>Math.abs(n)>half))continue
       const angle=-Math.atan2(v-b,u-a)
       for(let floor=0;floor<floors;floor++){
        const h=(top-base)/floors
        const pane=new T.PlaneGeometry(l*.84,h*.47).rotateY(angle+Math.PI).translate((u+a)/2+.025*(v-b)/l,base+(floor+.53)*h,(b+v)/2-.025*(u-a)/l)
        add('glass',pane)
       }
      }
     }
    }
   }
  }
 }
 if(!count&&!roads&&!water)throw Error(tr("选区缺少建筑、道路和水体记录。可移动选点，或保存地点后描述布局。"))
 for(const [kind,geos] of buckets){
  const material=new T.MeshStandardMaterial({name:kind,color:colors[kind],side:T.DoubleSide,roughness:['glass','water'].includes(kind)?.26:.8})
  const mesh=new T.Mesh(mergeGeometries(geos),material)
  mesh.name=kind
  group.add(mesh)
 }
 group.userData={lat:Math.atan(Math.sinh(Math.PI*(1-ty/8192)))*180/Math.PI,lon:((tx*360/16384+360)%360)-180,source:'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright',notes:'300 m square. Heights, flat ground, materials and windows approximate.'}
 const data=await new GLTFExporter().parseAsync(group,{binary:true})
 if(!(data instanceof ArrayBuffer)||data.byteLength>12582912)throw Error(tr("文件超过 12 MB，请换一个地点。"))
 return {data,count}
}
