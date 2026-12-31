import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products,validate,snap,analyze,bounds,collision,placeable} from '../src/domain/model.js'
import {panels} from '../src/rendering/panels.js'
import {readOffers} from '../src/domain/prices.js'

const catalog=JSON.parse(readFileSync('src/data/catalog.json'))
for(const p of catalog.products)products.set(p.id,p)
const a={id:'wh5008',v:0,x:0,y:0}
test('catalog and panel envelopes',()=>{
  assert.equal(products.size,catalog.products.length)
  for(const p of products.values()){
    for(const v of p.variants)assert.ok(v.sku && Number.isInteger(v.price))
    if(!placeable(p))continue
    for(const part of panels({...a,id:p.id})){
      assert.ok(part.x+part.w<=p.w && part.y+part.h<=p.h && part.z+part.d<=p.d)
    }
  }
})
test('actual edges, free positioning, grid and collisions',()=>{
  const half={...a,id:'half'}
  const b=snap({...a,x:143,y:3},[half])
  assert.equal(b.x,150)
  assert.ok(!collision(half,b))
  assert.ok(collision(a,b))
  assert.equal(snap({...a,y:201},[{...a,id:'wh5137'}]).y,192)
  assert.equal(snap({...a,x:594},[]).x,600)
  assert.equal(snap({...a,x:594},[],true).x,594)
  assert.deepEqual(bounds([half,b]),{x:0,w:450,h:385,d:360})
})
test('two boxes and a mixed connector pack',()=>{
  const r=analyze([a,{...a,x:300}])
  assert.equal(r.need.long,1)
  assert.equal(r.rows[0].count,2)
  assert.equal(r.total,9370)
  assert.equal(analyze([a,{...a,x:300,v:1}]).rows.length,3)
})
test('stack and board contacts',()=>{
  const vertical=analyze([a,{...a,y:385}])
  assert.equal(vertical.need.short,1)
  assert.ok(vertical.warnings.some(w=>w.includes('Wand')))
  const shelf=analyze([a,{...a,y:385,id:'wh6303'},{...a,y:400}])
  assert.equal(shelf.need.spacer,2)
  assert.equal(shelf.rows.at(-1).count,1)
  assert.equal(shelf.d,361)
  assert.equal(shelf.h,785)
})
test('partial contacts, missing support, overlap and invalid variants',()=>{
  assert.ok(analyze([a,{...a,x:150,y:385}]).warnings.some(w=>w.includes('ungeprüft')))
  assert.ok(analyze([{...a,y:2}]).warnings.length)
  assert.ok(analyze([a,a]).warnings.length)
  assert.throws(()=>validate([{...a,v:99}]))
  assert.throws(()=>validate([{...a,x:0.1}]))
})
test('offer parsing ignores conflicts and wrong currency',()=>{
  const tag=(price,currency='EUR')=>`<script type="application/ld+json">{"@type":"Product","sku":"WH 5008-29","offers":{"@type":"Offer","price":"${price}","priceCurrency":"${currency}"}}</script>`
  assert.equal(readOffers(tag(39.9)).get('WH5008-29'),3990)
  assert.equal(readOffers(tag(39.9)+tag(41)).get('WH5008-29'),null)
  assert.equal(readOffers(tag(39,'USD')).size,0)
})

test('verified insert dimensions do not confuse compartments with outer sizes',async()=>{
  const {hasDimensions}=await import('../src/domain/model.js')
  const {illustration}=await import('../src/rendering/panels.js')
  assert.equal(hasDimensions(products.get('wb8562')),false)
  assert.equal(hasDimensions(products.get('wb8563')),false)
  assert.equal(hasDimensions(products.get('wb8579')),true)
  assert.deepEqual(products.get('wb8562').compartment,{w:245,h:164,d:325})
  assert.deepEqual(products.get('wb8563').compartment,{w:245,h:107,d:325})
  for(const p of products.values())if(hasDimensions(p)&&!p.reviewRequired&&illustration(p)){
    const sample=illustration(p)
    for(const part of panels(sample)){
      const host=products.get(sample.id)
      const angle=part.rotationZ||0,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
      const rx=(part.w*c+part.h*s)/2,ry=(part.w*s+part.h*c)/2
      const cx=part.x+part.w/2,cy=part.y+part.h/2
      assert.ok(cx-rx>=-1e-6&&cy-ry>=-1e-6&&part.z>=0,p.id+' minimum envelope')
      assert.ok(cx+rx<=host.w+1e-6&&cy+ry<=host.h+1e-6&&part.z+part.d<=host.d,p.id+' maximum envelope')
    }
  }
})
test('door-ready insert draws a shelf rather than a door and preserves its outer envelope',()=>{
  const shelf=panels({...a,insert:{id:'wb8579',v:0}}).filter(p=>p.role!=='joinery').slice(5)
  assert.equal(shelf.length,5) // four frame panels and one divider
  assert.equal(Math.max(...shelf.map(p=>p.x+p.w))-Math.min(...shelf.map(p=>p.x)),255)
  assert.equal(Math.max(...shelf.map(p=>p.y+p.h))-Math.min(...shelf.map(p=>p.y)),340)
  assert.ok(shelf.every(p=>p.d===310))
  const door=panels({...a,insert:{id:'wb8579',v:0},door:{id:'wb8574',v:0}}).filter(p=>p.role!=='joinery')
  assert.equal(door.length,12)
  assert.equal(door.at(-2).opacity,.45)
})
test('verified insert and separate door are validated, purchased and serialized independently',async()=>{
  const {canAddDoor}=await import('../src/domain/model.js')
  const host={...a,insert:{id:'wb8579',v:0},door:{id:'wb8572',v:3}}
  assert.ok(canAddDoor(host,host.door))
  assert.deepEqual(validate(JSON.parse(JSON.stringify([host]))),[host])
  const result=analyze([host])
  assert.equal(result.rows.find(row=>row.item.id==='wb8579').count,1)
  assert.equal(result.rows.find(row=>row.item.id==='wb8572').count,1)
  assert.equal(result.total,4490+1090+1090)
  assert.throws(()=>validate([{...host,insert:{id:'wb8562',v:0}}]))
  assert.deepEqual(validate([{...host,insert:undefined}]),[{...host,insert:undefined}])
  assert.throws(()=>validate([{...host,door:{id:'wb8573',v:0}}]))
  assert.throws(()=>validate([{...host,door:{id:'wb8572',v:99}}]))
  assert.deepEqual(validate([{...a,insert:{id:'wb8562',v:0}}]),[{...a,insert:{id:'wb8562',v:0}}])
})

test('cross inserts preserve a separately stored or legacy door in either insertion order',async()=>{
  const {withInsert,canAddDoor}=await import('../src/domain/model.js')
  const door={id:'wb8572',v:3},insert={id:'wb8567',v:0}
  const before={...a,insert:door}
  const migrated=withInsert(before,insert)
  assert.deepEqual(migrated,{...a,insert,door,storage:undefined})
  assert.deepEqual(before,{...a,insert:door})
  assert.ok(canAddDoor({...a,insert},door))
  assert.ok(canAddDoor(a,door))
  assert.deepEqual(withInsert({...a,door},insert),migrated)
  assert.deepEqual(validate(JSON.parse(JSON.stringify([migrated]))),[{...a,insert,door}])
  assert.equal(analyze([migrated]).rows.filter(row=>['wb8567','wb8572'].includes(row.item.id)).length,2)
  assert.throws(()=>withInsert({...a,door},{id:'wb8562',v:0}))
  assert.equal(withInsert(migrated,undefined).door,door)
})

test('warning details reference exact affected instances, including every loose article',()=>{
  const items=[{...a,y:385},{...a,x:300,y:0},{...a,x:300,y:385},{id:'wb8567',v:0},{id:'wh5010',v:0}]
  const result=analyze(items)
  const loose=result.warningDetails.find(d=>d.message.startsWith('Lose Artikel'))
  assert.deepEqual(loose.items,[3,4])
  assert.deepEqual(result.warningDetails.find(d=>d.message.includes('ohne Auflage')).items,[0])
  assert.ok(result.warningDetails.find(d=>d.message.includes('Kippen')).items.includes(1))
  assert.deepEqual(result.warningDetails.map(d=>d.message),result.warnings)
  assert.ok(result.warningDetails.every(d=>d.items.every(i=>Number.isInteger(i)&&i>=0&&i<items.length)))
})

test('visible seat pad contributes to height and collision while preserving catalog purchases',()=>{
  const box={...a},board={id:'wh6303',v:2,x:0,y:385},padded={...board,cushion:{h:50}}
  assert.deepEqual(validate([box,padded]),[box,padded])
  assert.equal(bounds([box,padded]).h,450)
  assert.equal(Math.max(...panels(padded).map(p=>p.y+p.h)),65)
  const plain=analyze([box,board]),result=analyze([box,padded])
  assert.equal(result.total,plain.total)
  assert.deepEqual(result.need,plain.need)
  assert.deepEqual(result.customParts,[{kind:'cushion',index:1,w:300,h:50,d:361,seatHeight:450}])
  assert.ok(collision(padded,{...board,y:440}))
  assert.throws(()=>validate([{...padded,cushion:{h:0}}]))
  assert.throws(()=>validate([{...padded,cushion:{h:50.5}}]))
  assert.throws(()=>validate([{...box,cushion:{h:50}}]))
})

test('three-bay floor plinth supports a 520 mm bench without invented plinth connectors',()=>{
  const base={id:'wh5111',v:0,x:23,y:0}
  const boxes=[0,1,2].map(i=>({...a,x:i*300,y:100}))
  const board={id:'wh5086',v:2,x:0,y:485,cushion:{h:20}}
  const items=[base,...boxes,board]
  assert.deepEqual(validate(items),items)
  assert.equal(bounds(items).h,520)
  const result=analyze(items)
  assert.ok(!result.warnings.some(w=>w.includes('ohne Auflage')))
  assert.ok(!result.warnings.some(w=>w.includes('Sockel')))
  assert.equal(result.customParts[0].seatHeight,520)
  assert.equal(result.rows.find(row=>row.item.id==='wh5111').count,1)
  assert.ok(result.connections.every(c=>!c.items.includes(0)))
  assert.deepEqual(validate([{id:'wh5111',v:0}]),[{id:'wh5111',v:0}])
})
