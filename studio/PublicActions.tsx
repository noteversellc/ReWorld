import type {ReactNode} from 'react'
import {Account} from './Account'
import {tr} from './locale'

export function PublicActions({name,guest,children}:{name:string,guest?:boolean,children:ReactNode}){
 return <>
  <strong>{name}</strong>
  <a className="earthLink" href="/earth">{tr('地球选点')}</a>
  {children}
  <Account guest={!!guest}/>
 </>
}
