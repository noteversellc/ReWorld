export const scenarios=[
 {name:'光伏骤降',event:'云层遮挡，光伏在 5 分钟内从 80 降至 20 kW。',limit:'需量防线',duration:15},
 {name:'快充接入',event:'一台变压器检修，每辆快充车新增 20 kW。',limit:'单台上限',duration:15},
 {name:'需求响应',event:'上海电网下发一小时计划，每 15 分钟核验一次，四段偏差均须在 ±5% 内。',limit:'目标进线',duration:60}
]
export const resources=['能源保障楼','巴黎卓越工程师学院','电院楼群']
export const actions=['虚拟储能放电','空调降载','柔性减载']
export const targets=[440,420,430,450]
export function calculate(scene:number,minute:number,level:number,cars:number){
 const dr=scene===2
 function point(t:number){
  const target=dr?targets[Math.min(3,Math.floor(t/15))]:500
  const event=scene===0?Math.min(t,5)*12:scene===1?(t>=1?cars*20:0):0
  const before=dr?500:490+event
  const need=Math.max(0,before-target)
  const cut=Math.round(need*level/2)
  const storage=Math.round(cut*.5),air=Math.round(cut*.3)
  const kw=[storage,air,cut-storage-air]
  const actual=before-cut
  return {target,before,actual,kw,cut,need,error:100*(actual-target)/target,event}
 }
 const now=point(minute)
 const kwh=[0,0,0]
 let peak=0,basePeak=0,passed=0
 for(let t=0;t<minute;t++){
  const p=point(t)
  p.kw.forEach((v,i)=>kwh[i]+=v/60)
  peak=Math.max(peak,p.actual)
  basePeak=Math.max(basePeak,p.before)
  if(dr&&(t+1)%15===0&&Math.abs(p.error)<=5)passed++
 }
 const paid=kwh.map(v=>v*.35)
 const cost=paid.reduce((a,b)=>a+b,0)
 const avoided=scene===0?(Math.max(0,basePeak-500)-Math.max(0,peak-500))*30:0
 const award=dr&&passed===4?kwh.reduce((a,b)=>a+b,0)*1.5:0
 return {...now,paid,cost,passed,avoided,award,net:avoided+award-cost}
}
