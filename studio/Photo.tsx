import {Nickname} from './Nickname'
import {VideoUpload} from './VideoUpload'
import {tr} from './locale'
import {Dictate} from './Voice'
import {useState} from 'react'
import {fields,ids,type Part,type Parts} from '../src/parts'

export function Sample({src,onPick}:{src:string,onPick?:(value:string)=>void}){
 const [failed,fail]=useState(false)
 return failed?<p role="alert">{tr("暂时看不到照片，请重新打开建议。")}</p>:<>
 <img className={'evidence'+(onPick?' picker':'')} src={src} alt={tr("现场参考照片")} onError={()=>fail(true)}
 onClick={e=>{
  if(!onPick)return
  const image=e.currentTarget,r=image.getBoundingClientRect()
  const c=document.createElement('canvas');c.width=c.height=1
  const ctx=c.getContext('2d')!
  const x=Math.round((e.clientX-r.left)/r.width*image.naturalWidth)
  const y=Math.round((e.clientY-r.top)/r.height*image.naturalHeight)
  ctx.drawImage(image,Math.max(0,Math.min(x-2,image.naturalWidth-5)),Math.max(0,Math.min(y-2,image.naturalHeight-5)),5,5,0,0,1,1)
  const rgb=ctx.getImageData(0,0,1,1).data.slice(0,3)
  onPick('#'+Array.from(rgb,n=>n.toString(16).padStart(2,'0')).join(''))
 }}/>
 {onPick&&<p>{tr("点照片取色，沙盘会同步预览。光照会影响颜色，尽量避开阴影。")}</p>}
 </>
}
export function Photo({community,busy,onSend,preview,head,gate,initialPart,dirty}:{community?:boolean,gate:boolean,initialPart:Part,dirty:(v:boolean)=>void,busy:boolean,onSend:(data:object)=>void,preview:(p:Parts)=>void,head:Parts}){
 const [nickname,setNickname]=useState('')
 const [rights,allow]=useState(false)
 const [image,setImage]=useState(''),[note,write]=useState(''),[color,paint]=useState('')
 const [part,target]=useState<Part>(initialPart),[error,show]=useState(''),[working,wait]=useState(false)
 async function read(file:File){
  wait(true);show('')
  try{
   if(file.size>25*1024*1024)throw Error()
   const img=await createImageBitmap(file)
   const canvas=document.createElement('canvas')
   const scale=Math.min(1,1280/Math.max(img.width,img.height))
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
   canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);img.close()
   allow(false);dirty(true);setImage(canvas.toDataURL('image/jpeg',.82));paint('');preview(head)
  }catch{show(tr("无法读取，请选用 25 MB 内的 JPG 或 PNG 照片。"))}
  finally{wait(false)}
 }
 const changes=color?{[part]:{...head[part],color}}:{}
 return <div className="photo">
 <h3>{tr("哪里和现场不一样？")}</h3>
 {gate&&<div className="options">{ids.map(id=><button key={id} disabled={busy} aria-pressed={part===id} onClick={()=>{target(id);paint('');preview(head)}}>{tr(fields[id].name)}</button>)}</div>}
 <div className="options">{[tr("拍照"),tr("从相册选")].map((name,i)=><label key={name} className="file">{name}
 <input aria-label={name} disabled={busy||working} type="file" accept="image/*" capture={i===0?'environment':undefined} onChange={e=>{const f=e.target.files?.[0];if(f)read(f);e.target.value=''}}/></label>)}</div>
 {working&&<p>{tr("正在处理照片…")}</p>}{error&&<p role="alert">{error}</p>}
 {image&&<><Sample src={image} onPick={gate?value=>{paint(value);preview({...head,[part]:{...head[part],color:value}})}:undefined}/><button className="textBtn" onClick={()=>{setImage('');dirty(!!note);paint('');preview(head)}}>{tr("移除照片")}</button></>}
 {color&&<div className="row"><span className="swatch"><i style={{backgroundColor:color}}/>{tr("已取色")}</span><button onClick={()=>{paint('');preview(head)}}>{tr("取消取色")}</button></div>}
 <Dictate label={tr("补充说明")} value={note} set={v=>{write(v);dirty(!!(image||v))}} rule={{kind:'text',limit:80}} append placeholder={gate?tr("可选 · 比如铭牌底色偏深"):tr("说说哪里需要改")} disabled={busy}/>
 {community?<><p>{tr('照片和说明仅你与维护者可见，照片保留14天。请避开人脸、车牌及敏感信息。')}</p>
 <p>{tr('匿名投稿仅能在当前浏览器查看和撤回，清除站点数据会失去访问权。')}</p>
 {image&&<label className="append"><input type="checkbox" checked={rights} onChange={e=>allow(e.target.checked)}/>{tr('我有权分享，同意用于本次核验')}</label>}</>:<p>{tr("照片或说明任选其一。说明对参与者可见，照片仅你和维护者可看。请避开人脸、车牌，只发有权分享的照片。")}</p>}
 <Nickname value={nickname} set={setNickname} disabled={busy}/>
 <button className="primary" disabled={(!image&&!note.trim())||busy||working||!!(community&&image&&!rights)} onClick={()=>onSend({nickname,rights,photo:gate&&image?part:undefined,image:image.split(',')[1],changes,note:note.trim()||(gate?tr(fields[part].name)+tr("现场照片"):'')})}>{!image?tr("提交说明"):color?tr("提交照片和改色建议"):tr("提交照片")}</button>
 <VideoUpload site="sjtu" target={gate?part:'spot'} guest={community} disabled={busy}/>
 </div>
}
