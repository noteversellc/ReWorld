import {existsSync,readFileSync} from 'node:fs'
const read=(name,fallback)=>existsSync(name)?readFileSync(name,'utf8').trim():fallback
const events=read('/data/events.jsonl','').split('\n').filter(Boolean).map(s=>JSON.parse(s)).filter(e=>e.actor>=1&&e.actor<=10)
const {items,versions}=JSON.parse(read('/data/xuedao-trial.json','{"items":[],"versions":[]}'))
const codes=JSON.parse(read('/data/access.json','[]'))
const users=new Set(events.filter(e=>e.action==='login').map(e=>e.actor))
const submissions=items.filter(i=>users.has(codes.indexOf(i.author)))
const accepted=submissions.filter(i=>i.state==='accepted')
const minutes=[],day=86400000
let eligible=0,repeat=0
for(const id of users){
 const first=events.find(e=>e.actor===id&&e.action==='login')
 const mine=submissions.filter(i=>i.author===codes[id])
 if(mine.length)minutes.push(Math.round((mine[0].time-first.time)/600)/100)
 const adopted=mine.filter(i=>i.state==='accepted')
 if(adopted.length&&Date.now()-adopted[0].time>=7*day){
  eligible++
  if(adopted.some(i=>i.time>=adopted[0].time+day&&i.time<=adopted[0].time+7*day))repeat++
 }
}
console.log(JSON.stringify({invitedSlots:10,loggedIn:users.size,firstSubmit:minutes.length,minutesFromLogin:minutes.sort((a,b)=>a-b),submitted:submissions.length,adopted:accepted.length,returned:submissions.filter(i=>i.state==='returned').length,weekObserved:eligible,weekRepeat:repeat,versions:versions.length,unitCost:null},null,2))
