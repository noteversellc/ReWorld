import assert from 'node:assert/strict'
import {review,initial} from '../src/parts.ts'
const current={...initial,arch:{width:1.46,color:'#aabbcc'}}
const incoming={arch:{width:1.25,color:'#ffaa88'},plaque:{...initial.plaque,width:3.12}}
const undecided=review(initial,current,incoming)
assert.equal(undecided.missing,2)
assert.equal(undecided.parts.plaque.width,3.12)
assert.deepEqual(undecided.parts.arch,current.arch)
const answer=review(initial,current,incoming,{'arch.width':'current','arch.color':'proposed'})
assert.equal(answer.missing,0)
assert.deepEqual(answer.parts.arch,{width:1.46,color:'#ffaa88'})
const colors=review(initial,{...initial,arch:{...initial.arch,width:1.46}},{arch:{...initial.arch,color:'#bbccaa'}})
assert.equal(colors.missing,0)
assert.deepEqual(colors.parts.arch,{width:1.46,color:'#bbccaa'})
assert.equal(review(initial,current,current).missing,0)
assert.deepEqual(initial.arch,{width:1.04,color:'#f6f4e9'})
console.log('PASS mixed decisions, same-part independent edits and identical results')
