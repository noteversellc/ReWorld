export type Parts={arch:{width:number,color:string},plaque:{width:number,color:string}}
export const initial:Parts={
 arch:{width:1.04,color:'#f6f4e9'},
 plaque:{width:3.73,color:'#725036'}
}
export const ids=['arch','plaque'] as const
export type Part=typeof ids[number]
export const fields={
 arch:{name:'主拱',label:'拱梁宽度',min:.7,max:1.6},
 plaque:{name:'铭牌',label:'铭牌宽度',min:2.7,max:3.9}
}
export type Patch={project:string,base:number,changes:Partial<Parts>}
export type Revision={nickname?:string,id:number,author:string,parent:number,parts:Parts,note:string}
export type Proposal=Patch&{nickname?:string,expired?:boolean,withdrawn?:boolean,spot?:import('./locations').Spot,attachment?:boolean,id:number,author:string,note:string,state:'open'|'merged'|'rejected'|'kept',choices?:Choices,photo?:Part}
export type Place={restoring?:boolean,geo?:{count:number,created:string},anchor?:[number,number,number],generated?:boolean,previous?:string,revision?:number,asset?:string,id:string,name:string,lat:number,lon:number,owner:string}
export type Catalog={guest?:boolean,me:string,places:Place[],versions:Revision[],proposals:Proposal[]}
export function equal(a:Parts[Part],b:Parts[Part]){
 return a.width===b.width&&a.color===b.color
}
export function changeSet(before:Parts,after:Parts){
 const changes:Partial<Parts>={}
 for(const id of ids)if(!equal(before[id],after[id]))changes[id]=after[id]
 return changes
}
export function valid(p:Patch){
 if(!p||p.project!=='minhang'||!Number.isSafeInteger(p.base)||!p.changes||typeof p.changes!=='object')return false
 const keys=Object.keys(p.changes) as Part[]
 return keys.length>0&&keys.every(id=>{
  const x=p.changes[id]
  return ids.includes(id)&&x&&Object.keys(x).length===2&&typeof x.color==='string'&&/^#[0-9a-f]{6}$/.test(x.color)
   &&Number.isFinite(x.width)&&x.width>=fields[id].min&&x.width<=fields[id].max
 })
}
export type Choice='current'|'proposed'
export type Choices=Partial<Record<`${Part}.width`|`${Part}.color`,Choice>>
export function review(base:Parts,head:Parts,changes:Partial<Parts>,choices:Choices={}){
 const parts={arch:{...head.arch},plaque:{...head.plaque}}
 const items=[]
 for(const id of ids){
  const patch=changes[id]
  for(const field of ['width','color'] as const){
   const key=`${id}.${field}` as const
   const from=base[id][field],current=head[id][field],proposed=patch?.[field]??from
   if(from===current&&from===proposed)continue
   const label=field==='width'?fields[id].label:fields[id].name+'颜色'
   const needsChoice=current!==from&&proposed!==from&&current!==proposed
   const selected=choices?.[key]
   const choice=needsChoice?(selected==='current'||selected==='proposed'?selected:undefined)
     :proposed!==from&&proposed!==current?'proposed':'current'
   if(choice==='proposed'&&patch){
    if(field==='width')parts[id].width=patch.width
    else parts[id].color=patch.color
   }
   items.push({key,label,from,current,proposed,needsChoice,choice,value:parts[id][field]})
  }
 }
 const decisions=items.filter(d=>d.needsChoice)
 return {parts,items,decisions,missing:decisions.filter(d=>!d.choice).length,
  changed:items.some(d=>d.current!==d.value)}
}
