import {Account} from './Account'
import {useLanguage} from './Language'
import {locale,setLocale,tr} from './locale'
import {addLabels} from './mapLabels'
import {Planet,type Flight} from './Planet'
import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import maplibregl from 'maplibre-gl'
import type {Place} from '../src/parts'
import {Voice} from './Voice'
import {district,half,metres} from './district'
import 'maplibre-gl/dist/maplibre-gl.css'
import './studio.css'
import './earth.css'

type Point={name:string,lat:number,lon:number,detail?:string}
const community=document.documentElement.dataset.community==='true'
const link=(id:string)=>community?(id==='minhang'?'/sjtu':'/xuedao'):'/?place='+encodeURIComponent(id)
const distance=(a:Point,b:Point)=>metres*Math.hypot(a.lat-b.lat,((a.lon-b.lon+540)%360-180)*Math.cos(a.lat*Math.PI/180))
function Earth(){
 const language=useLanguage()
 const [guest,setGuest]=useState<boolean>()
 const root=useRef<HTMLDivElement>(null),map=useRef<maplibregl.Map>(),marker=useRef<maplibregl.Marker>()
 const [places,list]=useState<Place[]>([]),[point,pick]=useState<Point>(),[query,type]=useState(''),[results,setResults]=useState<Point[]>([])
 const [message,warn]=useState(''),[busy,wait]=useState(''),[zoom,setZoom]=useState(1),[mapError,mapWarn]=useState(false)
 const [space,setSpace]=useState(true)
 const flight=useRef<Flight>()
 const selectedName=useRef<Point>()
 const locked=useRef(false)
 function select(p:Point,fly=true){
  if(locked.current||!map.current||searching)return
  if(Math.abs(p.lat)>85||Math.abs(p.lon)>180){warn(tr("当前街区数据支持南北纬 85° 之间的地点。"));return}
  if(fly)selectedName.current=p
  warn('');setResults([]);pick(p)
  if(space&&fly&&flight.current){
   locked.current=true
   flight.current(p.lat,p.lon,()=>{locked.current=false;setSpace(false)})
  }else setSpace(false)
  const m=map.current
  if(!m)return
  const center:[number,number]=[p.lon,p.lat]
  marker.current?.remove()
  marker.current=new maplibregl.Marker({color:'#b94529',scale:.85}).setLngLat(center).addTo(m)
  const label=document.createElement('span')
  label.textContent=p.name
  label.className='mapSelection'
  marker.current.getElement().appendChild(label)
  const dz=half/metres,dx=dz/Math.cos(p.lat*Math.PI/180)
  const shape:GeoJSON.Feature<GeoJSON.Polygon>={type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>[p.lon+a*dx,p.lat+b*dz])]}}
  const outline=()=>{
   const existing=m.getSource<maplibregl.GeoJSONSource>('area')
   if(existing)existing.setData(shape)
   else{
    m.addSource('area',{type:'geojson',data:shape})
    m.addLayer({id:'range',type:'fill',source:'area',paint:{'fill-color':'#07866a','fill-opacity':.12}})
    m.addLayer({id:'edge',type:'line',source:'area',paint:{'line-color':'#05795c','line-width':2,'line-dasharray':[3,2]}})
   }
  }
  if(m.getStyle()?.layers?.length)outline();else m.once('style.load',outline)
  if(fly)m.jumpTo({center,zoom:15.2})
  m.flyTo({center,zoom:fly||m.getZoom()<14?(innerWidth<700?15.2:16):m.getZoom(),duration:fly?950:450,essential:true,offset:innerWidth<700?[0,-28]:[155,0]})
 }
 useEffect(()=>{
  fetch('/api/state').then(r=>r.json()).then(data=>{list(data.places);setGuest(data.guest)}).catch(()=>warn(tr("工作台连接失败，请刷新。")))
  try{
   const m=new maplibregl.Map({container:root.current!,style:{version:8,sources:{},layers:[{id:'land',type:'background',paint:{'background-color':'#efece4'}}]},transformRequest:url=>({url,headers:{'X-ReWorld-Map':'1'}}),center:[112,29],zoom:1,maxZoom:19,renderWorldCopies:false,attributionControl:false})
   map.current=m
   m.addControl(new maplibregl.NavigationControl({showCompass:true}),'top-right')
   m.on('zoomend',()=>setZoom(m.getZoom()))
   m.on('error',()=>mapWarn(true))
   m.on('sourcedata',e=>{if(e.sourceId==='osm'&&e.isSourceLoaded)mapWarn(false)})
   m.on('click',e=>{

    const pos=e.lngLat.wrap()
    const feature=m.queryRenderedFeatures(e.point).find(f=>f.properties?.name)
    select({lat:pos.lat,lon:pos.lng,name:feature?.properties.name||(selectedName.current&&distance(selectedName.current,{lat:pos.lat,lon:pos.lng,name:''})<400?selectedName.current.name:'')||(tr("地点")+" "+pos.lat.toFixed(4)+', '+pos.lng.toFixed(4))},false)
   })
   return ()=>m.remove()
  }catch{mapWarn(true)}
 },[])
 useEffect(()=>{
  if(!map.current||space)return
  const m=map.current
  if(!m.getSource('osm')){
   m.addSource('osm',{type:'vector',tiles:[location.origin+'/api/tile?x={x}&y={y}&z={z}'],minzoom:0,maxzoom:14})
   const before=m.getLayer('range')?'range':undefined
   for(const [id,color] of [['landcover','#b5ceae'],['park','#b2d29c'],['water','#89bfdb'],['building','#c9b9a5']]){
    m.addLayer({id,type:'fill',source:'osm','source-layer':id,paint:{'fill-color':color,'fill-outline-color':id==='building'?'#ab9d88':color}},before)
   }
   m.addLayer({id:'roads',type:'line',source:'osm','source-layer':'transportation',paint:{'line-width':['interpolate',['linear'],['zoom'],9,1,16,5,19,26],'line-color':'#fffdfa'}},before)
   m.addLayer({id:'river',type:'line',source:'osm','source-layer':'waterway',paint:{'line-width':2,'line-color':'#89bfdb'}},before)
  }
  addLabels(m)
  const pins=places.map(p=>{
   const el=document.createElement('a')
   el.className='worldPin';el.href=link(p.id);el.textContent=community||p.id==='minhang'||p.id==='xuhui'?tr(p.name):p.name;el.addEventListener('click',e=>e.stopPropagation())
   return new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat([p.lon,p.lat]).addTo(map.current!)
  })
  return ()=>pins.forEach(p=>p.remove())
 },[places,space,locale])
 async function search(){
  const q=query.trim()
  if(!q||busy||locked.current)return
  const coords=q.match(/^(-?\d+(?:\.\d+)?)[，,\s]+(-?\d+(?:\.\d+)?)$/)
  if(coords){select({name:q,lat:+coords[1],lon:+coords[2]});return}
  wait('search');warn('');setResults([])
  try{
   const res=await fetch('/api/geocode?q='+encodeURIComponent(q),{headers:{'X-ReWorld-Map':'1'}})
   if(!res.ok)throw Error(tr("地名查询暂时不可用，可直接在地球上点选。"))
   const rows:Point[]=await res.json()
   setResults(rows)
   if(!rows.length)warn(tr("未找到地点，请补充城市或直接输入纬度、经度。"))
  }catch(e){warn((e as Error).message)}finally{wait('')}
 }
 async function create(draft=false){
  if(!point||busy)return
  locked.current=true;warn('');wait(draft?tr("正在保存…"):tr("正在读取轮廓并生成三维街区…"))
  try{
   const result=draft?undefined:await district(point.lat,point.lon)
   const q=new URLSearchParams({name:(point.name.trim()||tr("新沙盘")).slice(0,40),lat:point.lat.toFixed(6),lon:point.lon.toFixed(6)})
   if(result){q.set('source','osm');q.set('count',String(result.count))}
   const r=await fetch('/api/'+(draft?'draft':'create')+'?'+q,{method:'POST',body:result?.data??new ArrayBuffer(0)})
   if(!r.ok)throw Error(await r.text())
   location.assign(link((await r.json()).id))
  }catch(e){locked.current=false;warn((e as Error).message);wait('')}
 }
 const searching=busy==='search'
 const nearby=point?places.filter(p=>distance(point,p)<350):[]
 return <main className={space?"atlas space":"atlas"}>
 <div className="map" ref={root}/>
 {space&&<Planet link={link} flight={flight} places={places} select={(lat,lon)=>select({lat,lon,name:tr("地点")+" "+lat.toFixed(4)+', '+lon.toFixed(4)})}/>}
 <section className="atlasPanel">
 <div className="row"><b>Re<span>World</span></b>{language}{space?community?(guest!==undefined&&<Account guest={guest}/>):<a href={link('minhang')}>{tr("交大沙盘 ↗")}</a>:<button onClick={()=>{setSpace(true);setResults([]);pick(undefined);marker.current?.remove();warn('')}}>{tr("返回地球仪")}</button>}</div>
 <form onSubmit={e=>{e.preventDefault();search()}}>
 <input aria-label={tr("搜索地点")} placeholder={tr("地名、地址或纬度, 经度")} value={query} maxLength={120} onChange={e=>{type(e.target.value);warn('')}} readOnly={searching}/>
 <Voice label={tr("搜索地点")} value={query} set={type} rule={{kind:'text',limit:120}} disabled={!!busy}/>
 <button className="searchGo" aria-label={tr("搜索")} aria-busy={searching} disabled={!!busy||!query.trim()}>{searching?<><i aria-hidden="true"/>{tr("搜索中")}</>:tr("搜索")}</button></form>
 <span className="searchLive" aria-live="polite">{searching?tr("正在查找地点"):results.length?tr("找到")+" "+results.length+" "+tr("个地点"):''}</span>
 {busy&&!searching&&<p className="atlasProgress" role="status">{busy}</p>}{message&&<p role="alert">{message}</p>}
 {!space&&mapError&&<p>{tr("底图加载较慢，可先搜索地点或输入坐标。")}</p>}
 {results.length>0?<div className="found">{results.map((p,i)=><button key={i} onClick={()=>select(p)}>{p.name}<small>{p.detail}　{p.lat.toFixed(4)}, {p.lon.toFixed(4)}</small></button>)}</div>:!point&&<><p>{space?tr("搜索地点，或旋转地球后点选。"):tr("点击地图选择新位置。")}</p>
 {community?<div className="rwProjects">
 <a href="/sjtu">{tr('上海交通大学')} · {tr('闵行校区')} <span>↗</span></a>
 <a href="/xuedao">{tr('成都')} · {tr('学道街')} <span>↗</span></a>
 </div>:<div className="near">{places.slice(0,4).map(p=><button key={p.id} onClick={()=>select(p)}>{community||p.id==='minhang'||p.id==='xuhui'?tr(p.name):p.name}</button>)}</div>}</>}
 </section>
 {!space&&point&&!results.length&&<section className="atlasCard">
 <div className="row"><strong>{point.name}</strong><button disabled={!!busy} onClick={()=>{pick(undefined);marker.current?.remove();const m=map.current;if(m?.getLayer('edge')){m.removeLayer('edge');m.removeLayer('range');m.removeSource('area')}}}>{tr("重新选点")}</button></div>
 {point.detail&&<p className="locationDetail">{point.detail}</p>}
 <small>{point.lat.toFixed(6)}, {point.lon.toFixed(6)}　{tr("·　300 × 300 米")}</small>
 {nearby.length>0&&<div className="near">{tr("附近已有")} {nearby.slice(0,3).map(p=><a key={p.id} href={link(p.id)}>{community||p.id==='minhang'||p.id==='xuhui'?tr(p.name):p.name} ↗</a>)}</div>}
 {!community&&<><p>{tr("点地图可微调中心。建筑高度、外观和地势为估算，实际覆盖取决于开放数据。")}</p>
 <div className="row"><button disabled={!!busy} onClick={()=>create(true)}>{tr("仅存地点")}</button><button className="primary" disabled={!!busy} onClick={()=>create()}>{tr("创建并进入三维沙盘")}</button></div></>}
 </section>}
 {space?<div className="spaceCredit">{tr("拖动旋转　·　滚轮或双指缩放　·　点选地点　　NASA Earth Observatory")}</div>:<div className="atlasCredit">{zoom<7?tr("拖动地球 · 滚轮或双指缩放"):tr("点击地图选点")}　<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> © OpenMapTiles · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></div>}
 </main>
}
setLocale(locale)
createRoot(document.getElementById('earth')!).render(<Earth/>)
