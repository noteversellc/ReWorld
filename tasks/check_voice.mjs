import assert from 'node:assert/strict'
import {parseVoice} from '../studio/parseVoice.ts'
const latitude={kind:'latitude'},longitude={kind:'longitude'}
const width={kind:'width',min:.7,max:1.6}
for(const [s,rule,expected] of [
 ['北纬三十一点零二六度。',latitude,'31.026'],['北纬31.202度',latitude,'31.202'],
 ['西经一百二十一点四三二',longitude,'-121.432'],['南纬三十度',latitude,'-30'],
 ['负零点五',longitude,'-0.5'],['东经一二一点四三二',longitude,'121.432'],
 ['一米二五',width,'1.25'],['1.46米。',width,'1.46'],['一百二十五厘米',width,'1.25'],
 ['米白色',{kind:'color'},'#f6f4e9'],['思源门的主拱偏白。',{kind:'text',limit:80},'思源门的主拱偏白。']
])assert.equal(parseVoice(s,rule),expected,s)
for(const [s,rule] of [['东经31',latitude],['北纬九十一',latitude],['181',longitude],['12度3分',latitude],['1米8',width],['一百五',width],['三点',latitude],['不确定',{kind:'color'}],['甲乙丙',{kind:'text',limit:2}],['1.252',width]])assert.throws(()=>parseVoice(s,rule),s)
console.log('PASS voice rules')
for(const s of ['red','赤','빨강','紅色','rojo'])assert.equal(parseVoice(s,{kind:'color'}),'#c53632')
for(const s of ['1,25 metros','1.25 meters','1.25メートル','1.25미터','一點二五米'])assert.equal(parseVoice(s,width),'1.25')
