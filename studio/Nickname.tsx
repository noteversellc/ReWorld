import {Dictate} from './Voice'
import {tr} from './locale'

export function Nickname({value,set,disabled}:{value:string,set:(v:string)=>void,disabled:boolean}){
 const label=tr('昵称（选填）')
 return <div className="creditField">
 <Dictate label={label} placeholder={label} value={value} set={set} rule={{kind:'text',limit:24}} disabled={disabled}/>
 <small>{tr('留空匿名。昵称供审核，发布后在版本记录和贡献者名录中公开。')}</small>
 </div>
}
