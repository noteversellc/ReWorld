import assert from 'node:assert/strict'
import {calculate,scenarios} from '../src/dispatch.ts'
for(const [s,{duration}] of scenarios.entries())for(let t=0;t<=duration;t++)for(let cars=0;cars<=3;cars++)for(let level=0;level<=2;level++){
 const m=calculate(s,t,level,cars)
 assert.equal(m.before-m.actual,m.kw.reduce((a,b)=>a+b))
 assert.ok(m.kw.every(x=>x>=0))
 if(level===2)assert.ok(m.actual<=m.target)
 if(!level)assert.equal(m.cost,0)
}
assert.equal(calculate(0,15,2,3).net.toFixed(2),'1496.62')
assert.equal(calculate(1,15,1,3).actual,525)
assert.equal(calculate(2,60,2,3).net.toFixed(2),'74.75')
assert.equal(calculate(2,59,2,3).award,0)
console.log('dispatch checks passed')
