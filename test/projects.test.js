import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products} from '../src/domain/model.js'
import {readPlan} from '../src/persistence/projects.js'
for(const p of JSON.parse(readFileSync('src/data/catalog.json')).products)products.set(p.id,p)
test('load module arrays and earlier room files as the same layout',()=>{
  const items=[{id:'wh5008',v:2,x:0,y:0}]
  assert.deepEqual(readPlan(JSON.parse(JSON.stringify(items))),items)
  assert.deepEqual(readPlan({format:'werkbox-room',version:1,items}),items)
  assert.deepEqual(readPlan({format:'werkbox-room',version:1,items:[]}),[])
  assert.throws(()=>readPlan({format:'werkbox-room',version:2,items}))
  assert.throws(()=>readPlan([{id:'unknown',v:0}]))
  assert.throws(()=>readPlan({items}))
})

test('project names replace opaque filenames and remain valid local filenames',async()=>{
  const {planFilename}=await import('../src/persistence/projects.js')
  assert.equal(planFilename({name:'Wohnzimmer – Fensterwand mit Sitzbank'},'hash.werkbox.json'),'Wohnzimmer – Fensterwand mit Sitzbank.json')
  assert.equal(planFilename(null,'Sitzbank.json'),'Sitzbank.json')
  assert.equal(planFilename({name:'TV / Bank: Entwurf'}),'TV - Bank- Entwurf.json')
})

test('review acknowledgements round-trip with their project while old arrays stay supported',async()=>{
  const {readReviews,writePlan}=await import('../src/persistence/projects.js')
  const items=[{id:'wh5008',v:2,x:0,y:0}],reviews=['Check wall anchoring']
  assert.equal(writePlan(items),items)
  const file=JSON.parse(JSON.stringify(writePlan(items,reviews)))
  assert.deepEqual(readPlan(file),items)
  assert.deepEqual(readReviews(file),reviews)
  assert.deepEqual(readReviews(items),[])
  assert.deepEqual(readReviews({...file,reviews:[null,1,reviews[0],reviews[0]]}),reviews)
})

test('visible projects remove only unpositioned top-level entries and retain box contents',async()=>{
  const {visiblePlan}=await import('../src/persistence/projects.js')
  const host={id:'wh5008',v:2,x:0,y:0,insert:{id:'wb8567',v:0},door:{id:'wb8572',v:0}}
  const items=[{id:'wh5010',v:0},host,{id:'wb8567',v:0}]
  assert.deepEqual(visiblePlan(items),[host])
  assert.equal(items.length,3)
  assert.equal(visiblePlan(items)[0],host)
})
