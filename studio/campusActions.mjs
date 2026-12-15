import {nickname} from './validateNickname.mjs'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {validSpot,labels} from '../src/locations.ts'
import {review,changeSet,valid,ids} from '../src/parts.ts'

export function campusAction(next,me,path,data,dir,check){
   const {versions,proposals}=next
   const head=versions.at(-1)
   if(path==='/api/propose'){
    const credit=nickname(data.nickname,check)
    const spot=data.spot
    if(spot!==undefined){
     check(validSpot(spot)&&data.project==='minhang'&&!data.photo&&data.changes&&Object.keys(data.changes).length===0,'请重新选择沙盘位置')
     check(typeof data.note==='string'&&(data.note.trim()||data.image),'请添加照片或说明')
    }
    const photo=data.image&&ids.includes(data.photo)?data.photo:undefined
    const photoOnly=photo&&data.project==='minhang'&&data.changes&&Object.keys(data.changes).length===0
    check(spot||photoOnly||valid(data),'修订格式或参数无效')
    const base=versions.find(v=>v.id===data.base)
    check(base,'基准版本不存在')
    const changes=changeSet(base.parts,{...base.parts,...data.changes})
    check(spot||photo||Object.keys(changes).length,'没有改动')
    if(photo||spot&&data.image){
     const image=Buffer.from(data.image,'base64')
     check(image.length>128&&image[0]===255&&image[1]===216&&image.at(-1)===217&&image.at(-2)===255,'照片格式不支持，请换一张')
     writeFileSync(resolve(dir,'photo-'+(proposals.length+1)+'.jpg'),image,{mode:0o600})
    }
    proposals.push({nickname:credit,id:proposals.length+1,project:'minhang',base:base.id,changes,photo,...(spot?{spot:{kind:spot.kind,point:spot.point},attachment:!!data.image}:{}),note:String(data.note?.trim()||(spot?labels[spot.kind]+'现场照片':'')||'思源门修订').slice(0,80),author:me,state:'open'})
   }else{
    check(me===next.places[0].owner,'只有维护者可以发布',403)
    check(data.head===head.id,'有人刚刚更新了沙盘，请重新核对最新画面',409)
    const publish=(parts,note,author)=>versions.push({id:head.id+1,parent:head.id,parts,note,author})
    if(path==='/api/restore'){
     const v=versions.find(r=>r.id===data.id)
     check(v&&v.id!==head.id,'请选择历史版本')
     publish(v.parts,'恢复 v'+v.id,me)
    }else{
     check(path==='/api/merge'||path==='/api/reject','未知操作',404)
     const p=proposals.find(r=>r.id===data.id)
     check(p?.state==='open','提议已处理',409)
     if(path==='/api/reject')p.state='rejected'
     else if(p.spot){
      check(data.archive===true,'现场线索只能归档')
      p.state='kept'
     }else{
      if(p.photo&&!Object.keys(p.changes).length){
       const changes=data.adapt
       check(changes&&Object.keys(changes).length===1&&changes[p.photo]&&valid({...p,changes}),'先对照照片调整外观，或稍后再看',409)
       p.changes=changes
      }
      const {parts,decisions,missing}=review(versions[p.base-1].parts,head.parts,p.changes,data.choices)
      check(!missing,'还有不同的改法没有选定，请先逐项选择',409)
      p.choices=Object.fromEntries(decisions.map(d=>[d.key,d.choice]))
      p.reviewedAt=head.id
      if(Object.keys(changeSet(head.parts,parts)).length){
       publish(parts,p.note,p.author);if(p.nickname)versions.at(-1).nickname=p.nickname;p.state='merged';p.version=head.id+1
      }else p.state='kept' 
     }
    }
   }
}
