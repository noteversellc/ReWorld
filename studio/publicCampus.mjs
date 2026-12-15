import {existsSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {initial} from '../src/parts.ts'
import {xuedaoCenter} from './geodata.mjs'
import {campusAction} from './campusActions.mjs'

export const places=[
 {id:'minhang',name:'闵行校区',lat:31.026,lon:121.435},
 {id:'xuedao',name:'学道街',...xuedaoCenter}
]
export function publicCampus(dir,admin,check){
 const file=resolve(dir,'minhang.json')
 const path=id=>resolve(dir,'photo-'+id+'.jpg')
 const read=()=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{
  places:[{...places[0],owner:admin}],versions:[{id:1,parent:0,author:admin,note:'Minhang',parts:initial}],proposals:[]
 }
 const save=db=>{
  writeFileSync(file+'.tmp',JSON.stringify(db),{mode:0o600})
  renameSync(file+'.tmp',file)
 }
 const lifetime=14*86400000
 function purge(db){
  for(const p of db.proposals)if(p.time<Date.now()-lifetime&&(p.photo||p.attachment)&&existsSync(path(p.id)))rmSync(path(p.id))
 }
 function catalog(me,db){
  const alias=id=>id===admin?'owner':id===me?'me':'student'
  return {remote:true,me:alias(me),places:[{...places[0],owner:'owner'}],
   versions:db.versions.map(v=>({...v,author:alias(v.author),note:'Minhang · v'+v.id})),
   proposals:db.proposals.filter(p=>me===admin||p.author===me).map(p=>({
    ...p,author:alias(p.author),expired:!!(p.photo||p.attachment)&&Date.now()-p.time>=lifetime
   }))}
 }
 return {
  clean:()=>purge(read()),
  state:me=>catalog(me,read()),
  photo(me,id){
   const p=read().proposals.find(p=>p.id===id)
   check(p&&(p.photo||p.attachment)&&Date.now()-p.time<lifetime&&(me===admin||p.author===me),'denied',403)
   return readFileSync(path(id))
  },
  revision(id){
   const v=read().versions.find(v=>v.id===id)
   check(v,'invalid',404)
   return {id,parts:v.parts}
  },
  change(me,route,data){
   const db=read()
   const candidate=db.proposals.find(p=>p.id===data.id)
   if(route==='/api/propose'){
    check(data.project==='minhang'&&typeof data.note==='string'&&data.note.length<=80,'invalid')
    check(!data.image||typeof data.image==='string'&&data.rights===true&&data.image.length<1800000,'invalid')
    check(!data.spot||typeof data.spot.kind==='string','invalid')
    check(!data.photo||typeof data.photo==='string','invalid')
    check(db.proposals.filter(p=>Date.now()-p.time<86400000).length<500,'limit',429)
    check(db.proposals.filter(p=>Date.now()-p.time<86400000&&p.author===me).length<12,'limit',429)
    check(!data.image||db.proposals.filter(p=>Date.now()-p.time<lifetime&&(p.photo||p.attachment)).length<60,'limit',429)
   }else if(route==='/api/withdraw'){
    check(candidate?.author===me,'denied',403)
    candidate.note='';candidate.attachment=false;delete candidate.photo
    if(candidate.state==='open')candidate.state='rejected'
    candidate.withdrawn=true
    delete candidate.nickname
    const published=db.versions.find(v=>v.id===candidate.version)
    if(published)delete published.nickname
    save(db);rmSync(path(candidate.id),{force:true})
    return catalog(me,db)
   }else{
    check(me===admin,'denied',403)
    if(route==='/api/merge'){
     check(candidate?.author!==me,'self',403)
     check(!candidate?.photo||Date.now()-candidate.time<lifetime,'expired',409)
    }
   }
   campusAction(db,me,route,data,dir,check)
   if(route==='/api/propose')db.proposals.at(-1).time=Date.now()
   save(db)
   return catalog(me,db)
  }
 }
}
