import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,readdirSync,mkdirSync} from 'node:fs'
const files=['index.html','privacy/index.html','terms/index.html']
assert.deepEqual(readdirSync('output/brand',{recursive:true,withFileTypes:true}).filter(f=>!f.isDirectory()).map(f=>(f.parentPath+'/'+f.name).slice('output/brand/'.length)).sort(),files)
const svc=createServer((req,res)=>{
 const f=req.url.slice(1)+'index.html'
 if(!files.includes(f)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(readFileSync('output/brand/'+f))
})
await new Promise(r=>svc.listen(0,'127.0.0.1',r))
const browser=await chromium.launch({channel:'chrome'})
try{
 mkdirSync('output/v81',{recursive:true})
 for(const width of [375,1280]){
  const p=await browser.newPage({viewport:{width,height:850}})
  await p.goto('http://127.0.0.1:'+svc.address().port+'/')
  await p.screenshot({path:'output/v81/home-'+width+'.png'})
  for(const name of ['隐私政策','使用条款','ReWorld']){
   await p.getByRole('link',{name,exact:true}).first().click({timeout:4000})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(name==='隐私政策')assert((await p.locator('main').innerText()).includes('drive.file'))
   if(name==='ReWorld')assert.equal(new URL(p.url()).pathname,'/')
  }
 }
 console.log('PASS home, privacy, terms, mobile, desktop, file allowlist')
}finally{await browser.close();svc.close()}
