import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {products,defaultPlacement,validateFurnitureGroups,placedPoint,furnitureGroupBounds,snapGroupPlacement,architecturalTemplates,workspaceBounds} from '../src/domain/model.js'
import {encodeRoomFile,decodeRoomFile} from '../src/persistence/room-files.js'
import {writeFurniture,readPlan} from '../src/persistence/projects.js'
for(const p of JSON.parse(readFileSync('src/data/catalog.json')).products)products.set(p.id,p)
const group=(id='one')=>({id,name:'Sideboard',items:[{id:'wh5008',v:2,x:0,y:0}],placement:defaultPlacement()})
const room={name:'Wohnzimmer',architecture:{version:1,features:[{id:'wall',kind:'wall',measurements:{...architecturalTemplates.wall.defaults},placement:defaultPlacement(),photoAssetId:'photo-one'}]},backgroundAssetId:'photo-one'}
const assets=new Map([['photo-one',{name:'Wand.png',blob:new Blob([new Uint8Array([1,2,3,4])],{type:'image/png'})}]])

test('room archive embeds exact binary images independently from furniture groups',async()=>{
  const file=await encodeRoomFile({kind:'room',room},assets),result=await decodeRoomFile(file)
  assert.equal(result.kind,'room')
  assert.deepEqual(result.room,room)
  assert.deepEqual(result.groups,[])
  assert.deepEqual(new Uint8Array(await result.assets.get('photo-one').blob.arrayBuffer()),new Uint8Array([1,2,3,4]))
  assert.equal(result.assets.get('photo-one').blob.type,'image/png')
})
test('combined archive preserves multiple independent placements and active group',async()=>{
  const groups=[group(),{...group('two'),placement:{x:1200,y:0,z:800,rotation:-90}}]
  const result=await decodeRoomFile(await encodeRoomFile({kind:'scene',room,groups,activeGroupId:'two',reviews:['Checked']},assets))
  assert.deepEqual(result.groups,groups)
  assert.equal(result.activeGroupId,'two')
  assert.deepEqual(result.reviews,['Checked'])
  assert.deepEqual(validateFurnitureGroups(groups),groups)
  assert.throws(()=>validateFurnitureGroups([groups[0],groups[0]]))
})
test('archive rejects missing assets, unsafe paths and unsupported versions',async()=>{
  await assert.rejects(encodeRoomFile({room}))
  const oversized=group();oversized.items[0].note='x'.repeat(2*1024*1024)
  await assert.rejects(encodeRoomFile({kind:'scene',room,groups:[oversized]},assets),/2 MB/)
  const malicious=new Blob([zipSync({'../evil':strToU8('bad'),'manifest.json':strToU8('{}')})])
  await assert.rejects(decodeRoomFile(malicious))
  const unknown=new Blob([zipSync({'manifest.json':strToU8(JSON.stringify({format:'werkhaus-room',version:9,room,assets:[]}))})])
  await assert.rejects(decodeRoomFile(unknown))
})
test('group rotation uses one rigid transform and snaps to room axes without changing items',()=>{
  const g=group(),original=JSON.stringify(g.items),placement={x:0,y:0,z:0,rotation:-90}
  const point=placedPoint([300,0,0],placement)
  assert.ok(Math.abs(point[0])<1e-8)
  assert.equal(point[2],300)
  const b=furnitureGroupBounds({...g,placement})
  assert.ok(Math.abs(b.back-300)<1e-8)
  assert.ok(Math.abs(b.x+360)<1e-8)
  const next=snapGroupPlacement(g,{x:20,y:0,z:30,rotation:0},[g],room.architecture)
  assert.deepEqual(next,defaultPlacement())
  assert.equal(JSON.stringify(g.items),original)
  assert.ok(workspaceBounds(room.architecture,[{...g,placement}]).w>=6500)
})
test('furniture files normalize their local origin and exclude room context',()=>{
  const items=[{id:'wh5008',v:2,x:1200,y:0,door:{id:'wb8572',v:3}}]
  const file=writeFurniture(items,'Bank')
  assert.equal(file.items[0].x,0)
  assert.equal(items[0].x,1200)
  assert.deepEqual(readPlan(file),file.items)
  assert.equal(file.architecture,undefined)
})

test('purchasing totals include every group without inventing connections between groups',async()=>{
  const {analyzeFurnitureGroups,analyze}=await import('../src/domain/model.js')
  const first=group(),second=group('two')
  const result=analyzeFurnitureGroups([first,second])
  assert.equal(result.total,analyze(first.items).total*2)
  assert.equal(result.rows.find(row=>row.item.id==='wh5008').count,2)
  assert.equal(result.rows.some(row=>row.automatic),false)
})
