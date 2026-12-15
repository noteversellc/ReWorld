export type Rule={kind:'latitude'|'longitude'}|{kind:'width',min:number,max:number}|{kind:'color'}|{kind:'text',limit:number}
const colors:Record<string,string>={
 白:'#ffffff',米白:'#f6f4e9',象牙白:'#fffef0',灰:'#888888',深灰:'#505050',浅灰:'#d3d3d3',
 黑:'#111111',红:'#c53632',深红:'#8b1a1a',砖红:'#a94432',朱红:'#d53525',黄:'#ffcf36',
 金:'#d6ac50',蓝:'#285fbe',深蓝:'#173966',绿:'#2b8158',墨绿:'#154d40',棕:'#875230',
 棕褐:'#725036',深棕:'#542e1c',咖啡:'#6f4e37',橙:'#ee811b',紫:'#7b4896',粉:'#ef95ab'
}
for(const [color,aliases] of Object.entries({
 白:['white','blanco','흰색'], 红:['red','rojo','赤','빨강','빨간색','紅'],
 蓝:['blue','azul','青','파랑','파란색','藍'],绿:['green','verde','緑','초록','綠'],
 黑:['black','negro','黒','검정'], 砖红:['磚紅'], 深棕:['深棕']
}))for(const alias of aliases)colors[alias]=colors[color]
function digits(s:string){
 return s.replace(/[零〇一二两三四五六七八九幺]/g,d=>d==='两'?'2':d==='幺'?'1':d==='〇'?'0':String('零一二三四五六七八九'.indexOf(d)))
}
function numberText(s:string){
 const v=digits(s).replace('点','.')
 return v.replace(/^([1-9]百)?([1-9]?十)?(0?[0-9])?(?=\.|$)/,(_,hundred,ten,ones)=>{
  if(!hundred&&!ten)return ones||''
  if(hundred&&!ten&&ones?.length===1)throw Error('请逐位说出数字，例如一二五')
  return String((hundred?Number(hundred[0])*100:0)+(ten?Number(ten.slice(0,-1)||1)*10:0)+Number(ones||0))
 })
}
export function parseVoice(source:string,rule:Rule):string{
 let s=source.trim()
 if(!s)throw Error('请先说出或输入内容')
 if(rule.kind==='text'){
  if(s.length>rule.limit)throw Error('请缩短到 '+rule.limit+' 个字以内')
  return s
 }
 s=s.normalize('NFKC').replace(/\s/g,'').replace(/[。,，！!？?]$/,'')
 if(rule.kind==='color'){
  if(/^#[\da-f]{6}$/i.test(s))return s.toLowerCase()
  const key=s.toLowerCase().replace(/^(请)?(改成|换成|改为|使用)/,'').replace(/色$/,'')
  if(!Object.hasOwn(colors,key))throw Error('请说常见颜色，例如米白、砖红、深棕或墨绿')
  return colors[key]
 }
 s=s.replace(/(\d),(?=\d)/g,'$1.').replace(/點/g,'点').replace(/經/g,'经').replace(/緯/g,'纬').replace(/東/g,'东').replace(/負/g,'负')
 if(rule.kind==='width'){
  s=s.replace(/(meters?|metros?|メートル|미터)$/i,'m')
  const cm=/(厘米|公分|cm)$/i.test(s)
  s=numberText(s.replace(/(厘米|公分|cm|米|m)$/i,'').replace(/米(?=.+)/,'点'))
  if(!/^\d+(\.\d+)?$/.test(s))throw Error('请说出宽度，例如一米二五')
  const n=Number(s)/(cm?100:1)
  if(n<rule.min||n>rule.max||Math.abs(n*100-Math.round(n*100))>1e-7)
   throw Error('请输入 '+rule.min+' 至 '+rule.max+' 米，最多两位小数')
  return String(Number(n.toFixed(2)))
 }
 const lat=rule.kind==='latitude',limit=lat?90:180
 const prefix=s.match(/^(东经|西经|南纬|北纬|负|-|经度|纬度)/)?.[0]||''
 if(prefix.includes(lat?'经':'纬'))throw Error(lat?'这里需要纬度':'这里需要经度')
 const raw=numberText(s.slice(prefix.length).replace(/度$/,'').replace(/°$/,''))
 if(!/^\d+(\.\d+)?$/.test(raw)||Number(raw)>limit)throw Error('请说出 −'+limit+' 至 '+limit+' 之间的十进制度数')
 return String(Number(raw)*(['西经','南纬','负','-'].includes(prefix)?-1:1))
}
