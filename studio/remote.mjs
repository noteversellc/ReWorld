import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const hosts=fileURLToPath(new URL('../ops/reworld/known_hosts',import.meta.url))
export function remote(key,job,download=false){
 if(!/^studio-[a-f0-9]{32}$/.test(key))throw Error('Invalid request ID')
 const stop=download==='stop'
 if(stop)download=false
 const script=stop?'status.py '+key+' --stop':download?'':job?'submit.py '+key+' --approve-once':'status.py '+key
 return new Promise((resolve,reject)=>{
  const child=execFile('ssh',['-o','BatchMode=yes','-o','ConnectTimeout=10','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile="'+hosts+'"',
   'root@172.245.250.66','cd /opt/reworld && '+(download?'cat jobs/'+key+'/model.glb':'python3 -B '+script)],{timeout:download?90000:25000,maxBuffer:download?12582912:256000,encoding:download?'buffer':'utf8'},(err,out,stderr)=>{
   if(job&&stderr.trim().endsWith('duplicate'))return resolve({status:'queued'})
   if(err)return reject(err)
   if(download)return resolve(out)
   try{resolve(job?{status:'queued'}:JSON.parse(out))}catch(e){reject(e)}
  })
  child.stdin.on('error',reject)
  child.stdin.end(job?JSON.stringify(job):'')
 })
}
