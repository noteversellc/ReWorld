import {Languages} from 'lucide-react'
import {useState} from 'react'
import {languages,locale,setLocale,tr,type Locale} from './locale'

export function useLanguage(){
 const [current,update]=useState(locale)
 return <label className="rwLanguage"><Languages size={17} aria-hidden="true"/>
 {current==='zh-CN'?'简':current==='zh-TW'?'繁':current.slice(0,2).toUpperCase()}
 <select aria-label={tr('语言')} title={languages[current]} value={current} onChange={e=>{
   const next=e.target.value as Locale
   setLocale(next)
   update(next)
 }}>
 {Object.entries(languages).map(([tag,name])=><option key={tag} value={tag} lang={tag}>{name}</option>)}
 </select></label>
}
