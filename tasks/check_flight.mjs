import ts from 'typescript'
import * as T from 'three'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync('src/flight.ts','utf8').replace("from 'three'","from '"+import.meta.resolve('three')+"'")
const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}})
const {drone}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'))
for(const fps of [15,30,60,120]){
 globalThis.window=new EventTarget()
 const camera=new T.PerspectiveCamera(),pos=camera.position
 pos.set(-18,16.8,69)
 const controls={target:new T.Vector3()}
 let hud
 const pilot=drone(camera,new EventTarget(),controls,()=>{},data=>hud=data)
 pilot.start()
 for(let i=0;i<2*fps;i++)pilot.update(1/fps)
 pilot.tour()
 let east=false,west=false,dist=0
 for(let i=0;i<150*fps;i++){
  const prev=pos.clone()
  pilot.update(1/fps)
  const step=pos.distanceTo(prev)
  assert(Math.abs(step*fps-32)<.32||i<fps*4, String(step*fps))
  assert(pos.y>=48&&pos.y<170)
  if(pos.x>1400)east=true
  if(east&&pos.x<0)west=true
  dist+=step
 }
 console.log(fps,dist,east,west)
 assert(west&&dist>4650)
 pilot.hold('KeyQ',true)
 for(let i=0;i<15*fps;i++)pilot.update(1/fps)
 assert.equal(pos.y,48)
 assert(!hud.auto)
 pilot.brake();pilot.stop()
 assert(!pilot.active()&&hud===null)
}
