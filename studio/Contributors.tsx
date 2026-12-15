import {Users} from 'lucide-react'
import {tr} from './locale'

type Version={id:number,nickname?:string}
type Props<T extends Version>={
 versions:T[],selected?:number,describe:(v:T,previous:T)=>string,preview:(v:T,previous:T)=>void
}

export function Contributors<T extends Version>({versions,selected,describe,preview}:Props<T>){
 const entries=versions.flatMap((v,i)=>i&&v.nickname?[{v,previous:versions[i-1]}]:[]).reverse()
 return <details className="contributors" open>
  <summary><Users size={16} aria-hidden/>{tr('贡献者名录')}</summary>
  {entries.length?<div>{entries.map(({v,previous})=>
   <button type="button" key={v.id} aria-pressed={selected===v.id} onClick={()=>preview(v,previous)}>
    <bdi>{v.nickname}</bdi><span>{describe(v,previous)}</span><strong>v{v.id}</strong>
   </button>)}</div>:<p>{tr('还没有公开署名。提交纠错时可填写昵称。')}</p>}
 </details>
}
