import {nickname} from './validateNickname.mjs'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {source,site,targets,initial,validShape,obstacle} from './trial.ts'

export function trialStore(dir,check){
 const file=resolve(dir,'xuedao-trial.json')
 const state=()=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{versions:[{id:0,shape:initial,time:0}],items:[]}
 function save(db){
  writeFileSync(file+'.tmp',JSON.stringify(db),{mode:0o600})
  renameSync(file+'.tmp',file)
 }
 return (me,place,data)=>{
  check(place?.id===site&&place.asset===source,'target',409)
  const owner=place.owner===me,db=state()
  const {items,versions}=db,head=versions.at(-1)
  const now=Date.now()
  let changed=false
  for(const item of items)if(item.image&&now-item.time>14*86400000){item.image='';changed=true}
  const action=data.action
  if(action==='photo'){
   if(changed)save(db)
   const item=items.find(i=>i.id===data.id)
   check(item?.image&&(owner||item.author===me),'denied',403)
   return item.image
  }
  if(action==='submit'){
   const {base,part,object,year,view,value,rights}=data
   const note=typeof data.note==='string'?data.note.trim():''
   const image=data.image
   check(data.source===source&&typeof part==='string'&&Object.hasOwn(targets,part)&&object===targets[part]&&Number.isInteger(base)&&versions[base],'target',409)
   check(validShape({...initial,[part]:value})&&Number.isInteger(year)&&(year===0||year>=1800&&year<=2026)&&[0,1,2,3,4].includes(view),'invalid')
   check(typeof image==='string'&&(!image||image.length<1800000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(image)),'invalid')
   check(rights===true&&(note||image)&&note.length<=300,'invalid')
   check(items.filter(i=>now-i.time<86400000).length<500,'limit',429)
   check(items.filter(i=>i.author===me&&now-i.time<86400000).length<12,'limit',429)
   check(items.filter(i=>i.image).length<60||!image,'limit',429)
   const fingerprint=createHash('sha256').update(JSON.stringify([object,year,view,image||note])).digest('hex')
   check(!items.some(i=>i.fingerprint===fingerprint&&i.state!=='withdrawn'&&i.state!=='returned'),'duplicate',409)
   items.push({nickname:nickname(data.nickname,check),id:items.length+1,time:now,author:me,source,object,part,base,year,view,value,note,image,rights,fingerprint,state:'open'})
   changed=true
  }else if(action==='withdraw'){
   const item=items.find(i=>i.id===data.id)
   check(item?.author===me,'denied',403)
   delete item.nickname
   const published=versions.find(v=>v.from===item.id)
   if(published)delete published.nickname
   item.image='';item.note='';item.state='withdrawn';changed=true
  }else if(action!=='read'){
   check(owner,'denied',403)
   check(data.head===head.id,'refresh',409)
   const version={id:versions.length,time:now,shape:{...head.shape}}
   if(action==='restore'){
    check(Number.isInteger(data.id)&&versions[data.id]&&data.id!==head.id,'invalid')
    versions.push({...version,restore:data.id,shape:{...versions[data.id].shape}})
   }else{
    const item=items.find(i=>i.id===data.id)
    check(item?.state==='open','refresh',409)
    check(['accept','return'].includes(action)&&typeof data.reason==='string'&&data.reason.trim().length>=2&&data.reason.length<=200,'invalid')
    if(action==='accept'){
     check(item.author!==me,'self',403)
     const problem=obstacle(item,versions)
     check(!problem,problem,409)
     version.shape[item.part]=item.value
     versions.push({...version,from:item.id,nickname:item.nickname})
     item.state='accepted'
    }else item.state='returned'
    item.reason=data.reason.trim();item.reviewed=now
   }
   changed=true
  }
  if(changed)save(db)
  const visible=items.filter(i=>owner||i.author===me).map(({author,fingerprint,image,...item})=>({...item,image:image?'attached':'',own:author===me}))
  return {versions,items:visible,owner}
 }
}
