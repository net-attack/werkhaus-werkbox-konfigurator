import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products} from './model.js'
import {readPlan} from './projects.js'
for(const p of JSON.parse(readFileSync('catalog.json')).products)products.set(p.id,p)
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
  const {planFilename}=await import('./projects.js')
  assert.equal(planFilename({name:'Wohnzimmer – Fensterwand mit Sitzbank'},'hash.werkbox.json'),'Wohnzimmer – Fensterwand mit Sitzbank.json')
  assert.equal(planFilename(null,'Sitzbank.json'),'Sitzbank.json')
  assert.equal(planFilename({name:'TV / Bank: Entwurf'}),'TV - Bank- Entwurf.json')
})

test('review acknowledgements round-trip with their project while old arrays stay supported',async()=>{
  const {readReviews,writePlan}=await import('./projects.js')
  const items=[{id:'wh5008',v:2,x:0,y:0}],reviews=['Check wall anchoring']
  assert.equal(writePlan(items),items)
  const file=JSON.parse(JSON.stringify(writePlan(items,reviews)))
  assert.deepEqual(readPlan(file),items)
  assert.deepEqual(readReviews(file),reviews)
  assert.deepEqual(readReviews(items),[])
  assert.deepEqual(readReviews({...file,reviews:[null,1,reviews[0],reviews[0]]}),reviews)
})
