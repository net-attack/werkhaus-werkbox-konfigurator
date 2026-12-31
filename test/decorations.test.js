// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test'
import assert from 'node:assert/strict'
import {panelGeometry} from '../src/rendering/render-geometry.js'
import {decorationTemplates,decorationPanels,validateDecorations} from '../src/domain/decorations.js'

function prop(type,overrides={}){
  return {id:'prop-'+type,type,placement:{x:0,y:0,z:0,rotation:0},
    parameters:{...decorationTemplates[type].defaults,...overrides}}
}

test('templates produce valid local panels and finite renderer geometry',()=>{
  const list=Object.keys(decorationTemplates).map(type=>prop(type))
  assert.equal(list.length,7)
  assert.equal(validateDecorations(list),list)
  for(const item of list){
    assert.ok(decorationTemplates[item.type].label)
    for(const size of [{},{W:30,H:30,D:30,...(item.type==='books'?{count:3}:{})},{W:1500,H:1500,D:1500}]){
      const d=prop(item.type,size),parts=decorationPanels(d)
      assert.ok(parts.length>1,item.type)
      for(const p of parts){
        assert.match(p.fill,/^#[0-9a-f]{6}$/i)
        assert.ok(p.material&&p.finish&&p.opacity===1&&['x','y','z'].includes(p.grain))
        for(const [axis,key] of [['x','w'],['y','h'],['z','d']]){
          assert.ok(p[axis]>=-1e-6&&p[key]>0&&p[axis]+p[key]<=d.parameters[key.toUpperCase()]+1e-6,item.type)
        }
        const g=panelGeometry(p)
        for(const attr of Object.values(g.attributes)){
          assert.ok(attr.count>0&&attr.array.every(Number.isFinite),item.type)
        }
        g.dispose()
      }
    }
  }
})

test('placement stays on the owner and drawing leaves saved data unchanged',()=>{
  for(const type of Object.keys(decorationTemplates)){
    const item=prop(type),copy=structuredClone(item)
    const parts=decorationPanels(item)
    assert.deepEqual(item,copy)
    assert.deepEqual(decorationPanels({...item,name:'Regal',placement:{x:-120,y:340,z:54,rotation:90}}),parts)
  }
})

test('seeded books vary spine height, color and width and honor the count',()=>{
  const item=prop('books',{seed:0,count:12})
  const spines=d=>decorationPanels(d).filter(p=>p.material==='fabric')
  const rows=spines(item)
  assert.equal(rows.length,12)
  for(const key of ['w','h','fill'])assert.ok(new Set(rows.map(p=>p[key])).size>1)
  assert.deepEqual(spines(item),rows)
  assert.notDeepEqual(spines(prop('books',{seed:1,count:12})),rows)
  assert.equal(spines(prop('books',{count:1,seed:4294967295})).length,1)
  assert.equal(spines(prop('books',{count:40,W:400})).length,40)
})

test('reject invalid identifiers, placements, parameters and excessive lists',()=>{
  const item=prop('books')
  for(const list of [null,{},[null],[item,item],Array.from({length:101},(_,i)=>({...item,id:String(i)}))])
    assert.throws(()=>validateDecorations(list))
  for(const change of [{type:'constructor'},{type:'unknown'},{name:'  '},{id:''},{id:'a/b'},
    {placement:null},{parameters:null},{parameters:{}},{placement:{x:0,y:0,z:0}}])
    assert.throws(()=>validateDecorations([{...item,...change}]))
  for(const change of [{x:1.2},{y:Infinity},{z:-10000001},{rotation:361},{rotation:'90'}])
    assert.throws(()=>validateDecorations([{...item,placement:{...item.placement,...change}}]))
  for(const change of [{W:0},{H:-3},{D:1501},{W:NaN},{H:1.5},{count:0},{count:41},{count:3.5},
    {seed:-1},{seed:2**32},{seed:'2'},{extra:1}])assert.throws(()=>decorationPanels(prop('books',change)))
  assert.throws(()=>validateDecorations([prop('plant',{count:1})]))
})

test('TV has one blank screen above a freestanding base',()=>{
  const parts=decorationPanels(prop('tv'))
  const screens=parts.filter(p=>p.material==='glass')
  assert.equal(screens.length,1)
  const [screen]=screens
  assert.ok(Math.abs(screen.w/screen.h-16/9)<.02)
  assert.ok(parts.some(p=>p.y===0&&p.z===0&&p.d===decorationTemplates.tv.defaults.D))
  assert.ok(parts.every(p=>p.y+p.h<=screen.y||p.z+p.d<=screen.z+screen.d))
})
