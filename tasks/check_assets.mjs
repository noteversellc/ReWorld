import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,copyFile,mkdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'

const root=await mkdtemp(join(tmpdir(),'reworld-assets-'))
const env={...process.env,REWORLD_ASSET_DIR:process.cwd(),REWORLD_LOCAL_ASSETS:'0'}
const run=(mode)=>execFileSync(process.execPath,['model/assets.mjs',mode],{cwd:root,env,stdio:'pipe'})
try{
 await mkdir(join(root,'model'))
 for(const name of ['assets.mjs','assets.json'])await copyFile('model/'+name,join(root,'model',name))
 const manifest=JSON.parse(await readFile('model/assets.json'))
 const name='studio/xuedao.glb'
 const target=join(root,name)
 run('fetch')
 run('check')
 assert.deepEqual(await readFile(target),await readFile(name))
 env.REWORLD_ASSET_DIR=join(root,'absent')
 run('fetch')
 await writeFile(target,'local edit')
 assert.throws(()=>run('fetch'),/Asset mismatch/)
 assert.equal(await readFile(target,'utf8'),'local edit')
 await rm(target)
 env.REWORLD_ASSET_DIR=process.cwd()
 manifest[name].sha256='0'.repeat(64)
 await writeFile(join(root,'model/assets.json'),JSON.stringify(manifest))
 assert.throws(()=>run('fetch'),/Asset mismatch/)
 await assert.rejects(readFile(target),{code:'ENOENT'})
 console.log('PASS offline restore, cache reuse, local edits and invalid mirror data')
}finally{await rm(root,{recursive:true,force:true})}
