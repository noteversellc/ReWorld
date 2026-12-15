import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
const cache=new Map()
const tilesOrigin=process.env.REWORLD_TILES_ORIGIN||'https://tiles.openfreemap.org'
const searchOrigin=process.env.REWORLD_SEARCH_ORIGIN||'https://photon.komoot.io'
let pending=0
const waiting=[]
async function schedule(url){
 if(process.env.TRIAL_ORIGIN){
  if(pending>=10)throw Error('busy')
  pending++
  try{
   const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'ReWorld/1.0 (+https://reworld.place/)'}})
   if(!res.ok)throw Error('Map unavailable')
   const chunks=[]
   let total=0
   for await(const chunk of res.body){
    total+=chunk.length
    if(total>6000000)throw Error('Map too large')
    chunks.push(chunk)
   }
   return Buffer.concat(chunks)
  }finally{pending--}
 }
 if(pending>=8)await new Promise(resolve=>waiting.push(resolve))
 pending++
 try{return await run('curl',['-q','--fail','--silent','--compressed','--max-time','22','--max-filesize','6000000','-A','ReWorld/1.0 (+https://reworld-archive.pages.dev/)',url],{encoding:'buffer',maxBuffer:6000000,timeout:24000}).then(r=>r.stdout)}
 finally{pending--;waiting.shift()?.()}
}
async function read(url){
 const old=cache.get(url)
 if(old&&old.until>Date.now())return old.promise
 const promise=schedule(url)
 if(cache.size>=40)cache.delete(cache.keys().next().value)
 cache.set(url,{promise,until:Date.now()+3600000})
 try{return await promise}catch(e){cache.delete(url);throw e}
}
let last=0
export async function searchLocation(q){
 if(!q||q.length>120)throw Error()
 const matches=landmarkMatches(q)
 try{return [...matches,...await photon(q)]}
 catch(error){if(matches.length)return matches;throw error}
}

// The verified address is indexed against the district, not a surveyed entrance.
export const xuedaoCenter={lat:30.6552425,lon:104.0709788}
const landmarks=[
 {name:'科技苑',detail:'四川省 · 成都市 · 锦江区 · 学道街39号（定位至学道街沙盘中心）',...xuedaoCenter,
  aliases:['科技苑','科技苑锦江','学道街39号','学道街39号科技苑','科技苑学道街39号']}
]
function landmarkMatches(q){
 const key=q.normalize('NFKC').replace(/[\s()·,]/g,'').replace(/^(?:中国)?(?:四川省?)?(?:成都市?)?(?:锦江区?)?(?:春熙路街道)?/,'')
 return landmarks.filter(p=>p.aliases.includes(key)).map(({aliases,...p})=>p)
}
async function photon(q){
 const url=searchOrigin+'/api/?'+new URLSearchParams({q,limit:'7'})
 if(!cache.has(url)){
  if(Date.now()-last<1000)throw Error()
  last=Date.now()
 }
 const {features}=JSON.parse(await read(url))
 return features.map(({geometry:{coordinates:[lon,lat]},properties:p})=>({lon,lat,name:p.name||p.street||q,detail:[...new Set([p.district,p.city,p.state,p.country].filter(Boolean))].join(' · ')}))
}
export async function mapTile(x,y,z=14){
 if(!Number.isInteger(z)||z<0||z>14||![x,y].every(n=>Number.isInteger(n)&&n>=0&&n<2**z))throw Error()
 const {tiles}=JSON.parse(await read(tilesOrigin+'/planet'))
 const url=tiles[0].replace('{z}',z).replace('{x}',x).replace('{y}',y)
 if(!/^\/planet\/[\w.-]+\/\d+\/\d+\/\d+\.pbf$/.test(new URL(url).pathname))throw Error()
 return read(tilesOrigin+new URL(url).pathname)
}
