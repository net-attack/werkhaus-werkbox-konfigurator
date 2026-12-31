import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products} from '../src/domain/model.js'
import {maxStorage,storagePlan,validateStorage} from '../src/domain/storage.js'

for(const p of JSON.parse(readFileSync(new URL('../src/data/catalog.json',import.meta.url))).products)
  products.set(p.id,p)
const host={id:'wh5008',v:0,x:900,y:385}
const group=(id,count=1,v=0)=>({id,v,count})
const small=group('wb8513',3), large=group('wb8512',2)

test('single-product limits and overflow without partial placements',()=>{
  for(const [id,count] of Object.entries({wb8590:2,wb8513:6,wb8512:2,wb8589:4})){
    assert.equal(maxStorage({...host,storage:[large]},group(id)),count)
    const full={...host,storage:[group(id,count)]}
    assert.equal(validateStorage(full),true)
    assert.equal(storagePlan(full).placements.length,count)
    const extra={...host,storage:[group(id,count+1)]}
    assert.throws(()=>validateStorage(extra))
    assert.deepEqual(storagePlan(extra).placements,[])
  }
})

test('saved groups generate deterministic local columns without mutating JSON',()=>{
  const saved=JSON.stringify({...host,storage:[small,large]})
  const item=JSON.parse(saved)
  assert.equal(validateStorage(item),true)
  const plan=storagePlan(item)
  assert.deepEqual(plan,storagePlan(item))
  assert.equal(JSON.stringify(item),saved)
  assert.deepEqual(plan.space,{x:22,y:22,z:25,w:255,h:340,d:335,basis:'manufacturer'})
  assert.deepEqual(plan.warnings,[])
  assert.deepEqual(plan.placements.map(({x,y,z,group,index})=>[x,y,z,group,index]),[
    [22,22,25,0,0],[22,134,25,0,1],[22,247,25,0,2],[117,22,25,1,0],[117,187,25,1,1]
  ])
})

test('split groups share columns across variants but never across products',()=>{
  const plan=storagePlan({...host,storage:[group(small.id,2),large,group(small.id,1,1)]})
  assert.deepEqual(plan.placements.at(-1),{id:small.id,v:1,x:22,y:247,z:25,w:95,h:115,d:335,group:2,index:0,approximate:true})
  assert.throws(()=>validateStorage({...host,storage:[group('wb8590'),group(small.id)]}))
})

test('unknown clearance and unsupported hosts',()=>{
  for(const change of [{id:'wh5009'},{id:'missing'},{insert:{id:'wb8562',v:0}},{door:{id:'door',v:0}}]){
    const item={...host,...change,storage:[small]}
    assert.equal(maxStorage(item,small),0)
    assert.ok(storagePlan(item).warnings.length)
    assert.equal(storagePlan(item).space,null)
    assert.throws(()=>validateStorage(item))
    assert.equal(validateStorage({...item,storage:[]}),true)
  }
})

test('depth overflow and disabled stacking',()=>{
  const p=products.get(small.id)
  try {
    products.set(p.id,{...p,d:336})
    assert.equal(maxStorage(host,small),0)
    assert.throws(()=>validateStorage({...host,storage:[small]}))
    products.set(p.id,{...p,stackable:false})
    assert.equal(maxStorage(host,small),2)
    assert.throws(()=>validateStorage({...host,storage:[small]}))
  } finally { products.set(p.id,p) }
})

test('malformed storage data',()=>{
  assert.equal(validateStorage(host),true)
  for(const storage of [null,{},'',[null],[group('missing')],[group('wh5008')],
    ...[undefined,-1,5,0.5,'0',null].map(v=>[{...small,v}]),
    ...[undefined,-1,0,1.5,'2',201,Infinity].map(count=>[{...small,count}]),
    [group(small.id,100),group(small.id,101)]]){
    assert.throws(()=>validateStorage({...host,storage}))
  }
})

test('wide recipes share one column regardless of group order',()=>{
  const pet=group('wb8590'), low=group('wb8589')
  for(let n=0;n<=3;n++)for(let m=0;m<=5;m++){
    const groups=[{...pet,count:n},{...low,count:m}].filter(g=>g.count)
    for(const storage of [groups,[...groups].reverse()]){
      const plan=storagePlan({...host,storage})
      assert.equal(plan.fits,2*n+m<=4)
      assert.equal(plan.placements.length,plan.fits ? n+m : 0)
    }
  }
})

test('only nested columns use illustrative overlap, with nominal sizes preserved',()=>{
  for(const storage of [
    [small,large],[group(small.id,6)],[group('wb8589',4)],
    [group('wb8589'),group('wb8590'),group('wb8589',1,1)],
    [group('wb8590',2)],[group('wb8589',3)]
  ]){
    const {fits,placements,space}=storagePlan({...host,storage})
    assert.ok(fits)
    for(const column of Map.groupBy(placements,p=>p.x).values()){
      const nested=column.reduce((sum,p)=>sum+p.h,0)>space.h
      let top=space.y
      for(const p of column){
        assert.equal(p.h,products.get(p.id).h)
        assert.equal(!!p.approximate,nested)
        assert.ok(Number.isInteger(p.y) && p.y>=space.y && p.y<=top)
        if(!nested)assert.equal(p.y,top)
        top=p.y+p.h
        assert.ok(top<=space.y+space.h)
      }
      if(nested)assert.equal(top,space.y+space.h)
    }
  }
})
