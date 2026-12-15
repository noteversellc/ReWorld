export function nickname(value,check){
 if(value===undefined)return undefined
 check(typeof value==='string'&&value.length<=24&&!/[\p{Cc}\p{Bidi_Control}\p{Cs}\p{Zl}\p{Zp}]/u.test(value),'invalid')
 const name=value.trim().normalize('NFC')
 return /[\p{L}\p{N}\p{S}]/u.test(name)?name:undefined
}
