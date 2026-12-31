// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {architecturalGeometry,architecturalTemplates} from '../src/domain/model.js'
import {architectureColliders,safeStart,sweepCamera} from '../src/rendering/camera-collision.js'

function geometry(kind){
  return architecturalGeometry({id:'test',kind,measurements:{...architecturalTemplates[kind].defaults}})
}
const solids=kind=>architectureColliders(geometry(kind),new Matrix4())
const v=(x,y,z)=>new Vector3(x,y,z)

test('continuous sweep stops huge jumps from either side and preserves tangential panning',()=>{
  const walls=solids('wall')
  const hit=sweepCamera(v(100,300,150),v(200,500,-100000),walls)
  assert.ok(hit.z>=40&&hit.z<41)
  assert.equal(hit.x,200)
  assert.equal(hit.y,500)
  assert.ok(sweepCamera(v(200,500,-500),v(200,500,500),walls).z<=-190)
  assert.deepEqual(sweepCamera(hit,v(200,500,500),walls),v(200,500,500))
})

test('interior start remains inside at floor/wall corners, even over repeated gestures',()=>{
  const walls=solids('room')
  let eye=safeStart(v(1000,1500,1000),walls)
  assert.deepEqual(eye,v(1000,1500,1000))
  for(let i=0;i<20;i++)eye=sweepCamera(eye,v(-500,-600,-700),walls)
  for(const n of eye.toArray())assert.ok(n>=40&&n<41)
  const recovered=safeStart(v(1000,5,-2),walls)
  assert.ok(recovered.y>=40&&recovered.z>=40)
  assert.deepEqual(safeStart(recovered,walls),recovered)
})

test('transformed structural surfaces stop motion in world coordinates',()=>{
  const frame=new Matrix4().makeRotationY(Math.PI/2).setPosition(500,100,2500)
  const walls=architectureColliders(geometry('wall'),frame)
  const hit=sweepCamera(v(2000,1100,0),v(-500,1100,0),walls)
  assert.ok(hit.x>=540&&hit.x<541)
  assert.deepEqual(sweepCamera(v(2000,1100,3000),v(-500,1100,3000),walls),v(-500,1100,3000))
})

test('gable roof keeps the interior void, blocks the ridge and respects the finite footprint',()=>{
  const roof=solids('roof')
  const start=v(3250,2750,500)
  assert.deepEqual(safeStart(start,roof),start)
  const hit=sweepCamera(start,v(3250,6000,500),roof)
  assert.ok(hit.y>2900&&hit.y<3041)
  assert.ok(Math.abs(hit.x-3250)<1)
  assert.equal(sweepCamera(v(7000,500,500),v(7000,5000,500),roof).y,5000)
})

test('glass and nonstructural markers allow passage while window frames block it',()=>{
  const window=solids('window')
  assert.equal(sweepCamera(v(900,700,400),v(900,700,-500),window).z,-500)
  assert.ok(sweepCamera(v(25,700,400),v(25,700,-500),window).z>=40)
  assert.equal(solids('clearance').length,0)
  assert.equal(solids('socket').length,0)
  assert.equal(architectureColliders(geometry('wall'),new Matrix4(),[{opacity:.25}]).length,0)
})

test('tapered dormer cheeks retain their triangular collision faces',()=>{
  const dormer=geometry('dormer')
  for(const volume of dormer.volumes.filter(v=>v.plane==='yz')){
    const walls=architectureColliders({volumes:[volume]},new Matrix4())
    const [x,y,z]=volume.origin
    const hit=sweepCamera(v(x-500,y+500,z+100),v(x+1000,y+500,z+100),walls)
    assert.ok(hit.x<x)
  }
})
