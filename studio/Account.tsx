import {useRef,useState,useEffect} from 'react'
import {createPortal} from 'react-dom'
import {tr,locale} from './locale'

const labels={open:'待审核',merged:'已发布',accepted:'试验版已采用',kept:'已归档',returned:'已退回',rejected:'已退回'}
type Entry={site:'sjtu'|'xuedao',id:number,state:keyof typeof labels,time:number}
export function Account({guest}:{guest:boolean}){
 const dialog=useRef<HTMLDialogElement>(null)
 const [error,show]=useState(''),[busy,wait]=useState(false)
 const [login,switchToLogin]=useState(false),[entries,list]=useState<Entry[]>()
 useEffect(()=>{
  if(location.hash==='#login'){
   history.replaceState(null,'',location.pathname+location.search)
   if(guest){switchToLogin(true);dialog.current?.showModal()}
  }
 },[guest])
 async function mine(){
  switchToLogin(false);show('');list(undefined)
  dialog.current?.showModal()
  try{
   const r=await fetch('/api/mine')
   if(!r.ok)throw Error()
   list(await r.json())
  }catch{show(tr('操作未完成'))}
 }
 async function submit(code?:string){
  if(busy)return
  wait(true);show('')
  try{
   const r=await fetch(guest?'/login':'/logout',{method:'POST',body:JSON.stringify({code})})
   if(!r.ok){show(tr(r.status===429?'请稍后再试':r.status===403?'请检查访问码':'操作未完成'));return}
   if(guest&&new URLSearchParams(location.search).get('next')==='sjtu')location.replace('/sjtu')
   else location.reload()
  }catch{show(tr('操作未完成'))}finally{wait(false)}
 }
 return <><button onClick={mine}>{tr('我的共建')}</button>
 {createPortal(<dialog className="dialog rwLogin" aria-labelledby="rwLoginTitle" ref={dialog} onClose={()=>{show('');switchToLogin(false)}}>
 <div className="row"><h2 id="rwLoginTitle">{tr(login?'已有账号登录':'我的共建')}</h2>
 <button aria-label={tr('关闭')} onClick={()=>dialog.current?.close()}>×</button></div>
 {login?<form onSubmit={e=>{e.preventDefault();submit(String(new FormData(e.currentTarget).get('code')).trim())}}>
 <p>{tr('已有邀请码可直接使用。登录后切换到该账号的记录。')}</p>
 <input type="password" name="code" placeholder={tr('访问码')} aria-label={tr('访问码')} autoComplete="off" required/>
 <button disabled={busy} className="primary">{tr('登录')}</button>
 <button type="button" className="wideBtn" disabled={busy} onClick={mine}>{tr('返回')}</button>
 </form>:<>
 {guest&&<p>{tr('无需登录即可共建。访客记录关联此浏览器，清除数据或凭证过期后将无法找回。')}</p>}
 {!entries?!error&&<p role="status">{tr('正在打开工作台…')}</p>:entries.length?
 <div className="myEntries">{entries.map(e=><a key={e.site+e.id} href={'/'+e.site+'?review='+e.id}>
 <strong>{tr(e.site==='sjtu'?'闵行校区':'学道街')} · #{e.id}</strong>
 <span>{tr(labels[e.state])} ↗</span><small>{new Date(e.time).toLocaleDateString(locale)}</small></a>)}</div>:
 <><p>{tr('还没有提案。选择一个沙盘，拍照或描述你发现的问题。')}</p>
 <div className="myEntries"><a href="/sjtu">{tr('上海交通大学')} · {tr('闵行校区')} ↗</a><a href="/xuedao">{tr('成都')} · {tr('学道街')} ↗</a></div></>}
 {guest?<button className="textBtn" onClick={()=>{show('');switchToLogin(true)}}>{tr('已有账号登录')}</button>:<button className="textBtn" disabled={busy} onClick={()=>submit()}>{tr('退出')}</button>}
 </>}
 {error&&<p role="alert">{error}</p>}
 </dialog>,document.body)}</>
}
