import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products,connectionPlan,analyze} from '../src/domain/model.js'

for(const p of JSON.parse(readFileSync('src/data/catalog.json')).products) products.set(p.id,p)
const at=(id,x=0,y=0)=>({id,v:0,x,y})
const single=(x,y)=>at('wh5008',x,y)

test('rear side markers retain world coordinates and original item indices',()=>{
  const items=[single(-100,10),{id:'wh5010',v:0},at('wh5133',-400,10),single(-100,395)]
  const {connections,warnings}=connectionPlan(items)
  assert.deepEqual(warnings,[])
  assert.deepEqual(connections.filter(c=>c.kind==='long'),[
    {kind:'long',x:-100,y:203,z:-5,orientation:'vertical',items:[0,2],approximate:true},
    {kind:'long',x:-100,y:588,z:-5,orientation:'vertical',items:[2,3],approximate:true}
  ])
  // The two neighbors also share one horizontal seam.
  assert.deepEqual(analyze(items).need,{long:2,short:1,spacer:0})
})

test('split top contacts and a continuous board each count once per neighbor',()=>{
  const items=[at('wh5127'),single(0,385),single(300,385),at('wh5086',0,770)]
  const {connections,warnings}=connectionPlan(items)
  assert.deepEqual(warnings,[])
  assert.deepEqual(connections.filter(c=>c.kind==='short'),[150,450].map((x,i)=>({
    kind:'short',x,y:385,z:-5,orientation:'horizontal',items:[0,i+1],approximate:true
  })))
  assert.deepEqual(connections.filter(c=>c.kind==='spacer').map(c=>[c.x,c.y,c.items]),
    [[150,770,[1,3]],[450,770,[2,3]]])
  const {need,rows,connections:reported}=analyze(items)
  assert.deepEqual(reported,connections)
  assert.deepEqual(need,{long:1,short:2,spacer:2})
  assert.deepEqual(rows.filter(r=>r.automatic).map(r=>[r.item.id,r.count]),[['wh5010',2],['wh5112',1]])
})

test('catalog counts govern full faces, including special shapes and boards',()=>{
  for(const [a,b,kind,count] of [
    [at('wh5127'),at('wh5127',0,385),'short',1],
    [at('wh5123'),at('wh5123',300),'short',1],
    [at('wh5129'),at('wh5086',0,770),'spacer',2],
    [at('wh5135'),at('wh5129',300,385),'long',2],
    [at('wh5172'),at('wh5009',300,385),'short',1]
  ]){
    const plan=connectionPlan([a,b])
    assert.deepEqual(plan.warnings,[])
    assert.deepEqual(plan.connections.map(c=>c.kind),Array(count).fill(kind))
    assert.equal(analyze([b,a]).need[kind],count)
  }
})

test('ambiguous faces do not contribute to packs',()=>{
  for(const pair of [
    [at('wh5133'),at('wh5133',300)], [at('wh5133'),single(0,770)],
    [single(),single(300,1)], [at('wh5133'),single(300,100)],
    [at('wh5127'),single(150,385)], [at('wh5127'),at('wh5009',0,385)],
    [at('wh5133'),at('half',300)], [at('wh5133'),at('wh5137',300)],
    [at('wh5123'),single(300)], [at('half'),at('wh6303',0,385)],
    [single(),at('wh6303',10,385)]
  ]){
    const plan=connectionPlan(pair)
    assert.deepEqual(plan.connections,[])
    assert.match(plan.warnings[0],/ungeprüft/)
    assert.equal(analyze(pair).rows.some(r=>r.automatic),false)
  }
  assert.deepEqual(connectionPlan([single(),single(300,385)]),{connections:[],warnings:[],warningDetails:[]})
  assert.deepEqual(connectionPlan([single(),single()]),{connections:[],warnings:['Überlappende Bauteile'],warningDetails:[{message:'Überlappende Bauteile',items:[0,1]}]})
})
