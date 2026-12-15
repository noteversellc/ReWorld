import ts from 'typescript'
import * as THREE from 'three'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const source=readFileSync('src/navigation.ts','utf8').replace("from 'three'","from '"+pathToFileURL(require.resolve('three').replace('three.cjs','three.module.js'))+"'")
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
const {navigate,inLibrary}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'))
globalThis.window=new EventTarget()
const camera=new THREE.PerspectiveCamera(46,1,.1,1000)
const controls=new THREE.EventDispatcher()
Object.assign(controls,{target:new THREE.Vector3(0,2.2,-90),update(){camera.lookAt(this.target)},getDistance(){return camera.position.distanceTo(this.target)}})
const canvas=Object.assign(new EventTarget(),{setPointerCapture(){}})
const states=[]
const nav=navigate(camera,canvas,controls,new THREE.Group(),[[0,2.2,-110,0,2.2,-90],null,null,null,[-10,2.39,-72,-10,1.59,-66]],v=>states.push(v))
let t=performance.now()
const tick=()=>nav.update(t+=16.667,1/60)
const key=(code,type)=>window.dispatchEvent(Object.assign(new Event(type),{code}))
function walk(code,until){
 key(code,'keydown')
 for(let i=0;i<1200&&!until(camera.position);i++){
  const prev=camera.position.clone()
  tick()
  assert(prev.distanceTo(camera.position)<.19)
 }
 key(code,'keyup')
 assert(until(camera.position),camera.position.toArray().join(','))
}
nav.go(0,true)
tick()
walk('KeyW',p=>p.z>=-92)
assert(inLibrary(camera.position)&&camera.position.y>4)
walk('KeyW',p=>p.z>=-82)
walk('KeyD',p=>p.x<=-10)
walk('KeyW',p=>p.z>=-71)
assert(inLibrary(camera.position)&&camera.position.y<2.7)
walk('KeyW',p=>p.z>=-63)
assert.deepEqual(states,[true,false])
t=performance.now()
nav.go(4)
tick()
assert(nav.busy())
canvas.dispatchEvent(new Event('pointerdown'))
assert(!nav.busy())
console.log('North steps -> hall -> west passage -> reading room -> lakeside, no shortcut. Interruption OK.')
canvas.getBoundingClientRect=()=>({left:0,top:0,width:1280,height:720})
camera.aspect=1280/720
camera.updateProjectionMatrix()
nav.go(0,true)
tick()
camera.position.set(720,1800,300)
controls.target.set(720,0,-223)
controls.update()
camera.updateMatrixWorld()
const bearing=camera.getWorldDirection(new THREE.Vector3())
const distance=controls.getDistance()
t=performance.now()
canvas.dispatchEvent(Object.assign(new Event('dblclick'),{clientX:270,clientY:490}))
assert(nav.busy())
for(let i=0;i<120;i++){
 tick()
 assert(camera.getWorldDirection(new THREE.Vector3()).angleTo(bearing)<.000001)
}
assert(controls.getDistance()<distance*.6)
console.log('Off-centre focus retained camera bearing throughout approach.')
