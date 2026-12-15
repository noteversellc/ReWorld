export const site='54945e6e1e9b16439121'
export const source='bc4f03e0fc930bd926380413bcf3af8f999b7898160b3a9999565ba79e7d8f9a'
export const building='XD-A01'
export const targets={door:building+'/NE-01',roof:building+'/R01'}
export type Part=keyof typeof targets
export type Shape={door:number,roof:number}
export const initial:Shape={door:0,roof:0}
export type Version={nickname?:string,id:number,shape:Shape,time:number,from?:number,restore?:number}
export type Submission={nickname?:string,source:string,object:string,part:Part,base:number,value:number,year:number,view:number,note:string,image:string,rights:boolean}
export type RecordItem=Submission & {id:number,own:boolean,state:'open'|'returned'|'accepted'|'withdrawn',time:number,reason?:string}
export type Trial={versions:Version[],items:RecordItem[],owner:boolean}
export function validShape(s:Shape){
 return s&&Number.isInteger(s.door)&&s.door>=0&&s.door<=3&&Number.isInteger(s.roof)&&s.roof>=0&&s.roof<=2
}
export function obstacle(item:Submission,versions:Version[]){
 const v=versions[item.base]
 if(!v||item.source!==source||!Object.hasOwn(targets,item.part)||item.object!==targets[item.part])return 'target'
 if(item.value===v.shape[item.part])return 'note'
 if(item.year!==2026)return 'year'
 if(!item.image||!item.view)return 'proof'
 if(versions.slice(item.base+1).some(other=>other.shape[item.part]!==v.shape[item.part]))return 'conflict'
 return ''
}
