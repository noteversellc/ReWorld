import {randomBytes,createHash} from 'node:crypto'
import {writeFileSync,mkdirSync} from 'node:fs'
mkdirSync('output/v102',{recursive:true})
const codes=Array.from({length:12},()=>randomBytes(16).toString('base64url'))
writeFileSync('output/v102/invites.txt',codes.map((code,i)=>(!i?'维护者':i===11?'验收专用':'参与者 '+i)+'  '+code).join('\n'),{mode:0o600,flag:'wx'})
writeFileSync('output/v102/access.json',JSON.stringify(codes.map(code=>createHash('sha256').update(code).digest('hex'))),{mode:0o600,flag:'wx'})
