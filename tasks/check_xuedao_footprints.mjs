import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { XUEDAO_FOOTPRINTS as rows, XUEDAO_SOURCE_SHA256, getFootprintById, findNearestFootprint, locateWalkFrame } from '../studio/xuedaoFootprints.ts'

const blob = readFileSync(new URL('../studio/xuedao.glb', import.meta.url))
assert.equal(createHash('sha256').update(blob).digest('hex'), XUEDAO_SOURCE_SHA256)
assert.equal(blob.toString('ascii', 0, 4), 'glTF')
assert.equal(blob.readUInt32LE(4), 2)
const end = 20 + blob.readUInt32LE(12)
const doc = JSON.parse(blob.toString('utf8', 20, end))
const used = new Set()
for (const row of rows) {
  const [left, near, right, far] = row.bounds
  const [x,z] = row.center
  assert(Math.abs(.549*x-.836*z-row.streetOffsetM) < .001 && Math.abs(row.streetOffsetM) <= 45)
  assert.equal(row.side, row.streetOffsetM < 0 ? 'south' : 'north')
  for (const [name, ranges] of Object.entries(row.slices)) {
    const node = doc.nodes.find(n => n.name === name)
    const [mesh] = doc.meshes[node.mesh].primitives
    assert.equal(mesh.indices, undefined)
    const a = doc.accessors[mesh.attributes.POSITION]
    const view = doc.bufferViews[a.bufferView]
    const offset = end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
    for (const [start, count] of ranges) {
      assert(start >= 0 && count > 0 && start % 3 === 0 && count % 3 === 0 && start + count <= a.count)
      for (let i = start; i < start + count; i++) {
        assert(!used.has(name+i))
        used.add(name+i)
        const pos = offset + i * (view.byteStride ?? 12)
        const vx = blob.readFloatLE(pos), vz = blob.readFloatLE(pos+8)
        assert(vx >= left-.05 && vx <= right+.05 && vz >= near-.05 && vz <= far+.05, row.id)
        if (name === 'roof') assert(Math.abs(blob.readFloatLE(pos+4) - row.heightM - .08) < .081)
      }
    }
  }
}
for (const [side,count] of [['south',13], ['north',9]]) {
  const bank = rows.filter(r => r.side === side)
  assert.equal(bank.length, count)
  bank.forEach((r,i) => {
    assert.equal(r.id, 'XD-'+side[0].toUpperCase()+String(i+1).padStart(2,'0'))
    if (i) assert(bank[i-1].center[0] > r.center[0])
  })
}
const anchor = getFootprintById('XD-A01')
assert(anchor && anchor === getFootprintById('XD-S08'))
assert.deepEqual(anchor.slices.roof, [[540,36]])
assert.equal(findNearestFootprint(-26.2315,-7.901,'south',9), anchor)
assert.equal(findNearestFootprint(-26.2315,-7.901,'north',1), undefined)
const walk = t => locateWalkFrame(t,521.5)
assert.equal(walk(142).facing,'south')
assert(walk(142).primaryFootprints.includes(anchor))
assert.equal(walk(261).facing,'west_intersection')
assert.equal(walk(380).facing,'north')
assert(walk(380).primaryFootprints.every(r => r.id.startsWith('XD-N')))
assert.equal(locateWalkFrame(5,10,'west_east_roundtrip').facing,'east_intersection')
assert.equal(locateWalkFrame(10,10,'west_to_east').approxX,125)
assert.equal(locateWalkFrame(10,10,'east_to_west').approxX,-125)
console.log(rows.length, 'footprints,', used.size, 'vertices, XD-A01 =',anchor.id)
