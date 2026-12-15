import messages from './messages.json'

export const languages = {
  'zh-CN':'简体中文', 'en-US':'English', 'zh-TW':'繁體中文',
  'ja-JP':'日本語', 'ko-KR':'한국어', 'es-ES':'Español'
}
export type Locale = keyof typeof languages
const options = Object.keys(languages) as Locale[]
const storageKey = 'reworld.language'
function match(value?:string|null){
  const tag = value?.toLowerCase()
  if (!tag) return
  if (/^zh-(tw|hk|mo|hant)/.test(tag)) return 'zh-TW'
  return options.find(k=>k.slice(0,2)===tag.split('-')[0])
}
function preferred():Locale {
  if(typeof window==='undefined')return 'zh-CN'
  try{
    const saved=match(localStorage.getItem(storageKey))
    if(saved)return saved
  }catch{}
  return navigator.languages.map(match).find(Boolean) || 'zh-CN'
}
export let locale=preferred()
export function tr(key:string):string{
  return (messages as Record<string,Partial<Record<Locale,string>>>)[key]?.[locale] ?? key
}
export function setLocale(next:Locale){
  locale=next
  document.documentElement.lang=next
  document.title='ReWorld · '+tr(document.getElementById('earth')?'地球选点':'沙盘共建')
  try{localStorage.setItem(storageKey,next)}catch{}
}
