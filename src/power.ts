export type Flow='energy'|'info'|'money'
export const kinds={energy:'能量流',info:'信息流',money:'资金流'}
export const nodes=['屋顶光伏','校园配电','充电站','电网侧','楼宇负荷','虚拟电厂']
const profile=[82,84,85,82,78,75,72,74,78,82,86,87,88,85,83,82]
export function simulate(minute:number,dispatch:boolean){
 const solar=profile[minute]
 const load=102+Math.round(Math.sin(minute*.52)*8)
 const reduction=dispatch&&minute<15?40:0
 const charging=100-reduction
 const purchase=load+charging-solar
 const response=dispatch?40*minute/60:0
 let cost=0
 for(let i=0;i<minute;i++){
  const pv=profile[i]
  cost+=(102+Math.round(Math.sin(i*.52)*8)+100-(dispatch?40:0)-pv)*.82/60
 }
 return {solar,load,charging,purchase,reduction,response,cost,reward:response*1.5,share:response*1.2}
}
export function routes(kind:Flow,m:ReturnType<typeof simulate>,active:boolean):[number,number,string][]{
 if(kind==='energy')return [[0,1,m.solar+' kW'],[3,1,m.purchase+' kW'],[1,2,m.charging+' kW'],[1,4,m.load+' kW']]
 if(kind==='info')return [[0,5,'出力上报'],[4,5,'负荷上报'],[3,5,active?'削峰请求':'运行计划'],[5,2,active?'限至 60 kW':'恢复充电'],[2,5,'功率反馈']]
 return [[1,3,'购电 ¥'+m.cost.toFixed(2)],...(m.reward>0?[[3,5,'补偿 ¥'+m.reward.toFixed(2)],[5,2,'分成 ¥'+m.share.toFixed(2)]] as [number,number,string][]:[])]
}
