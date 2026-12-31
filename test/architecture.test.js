import test from 'node:test'
import assert from 'node:assert/strict'
import {architecturalTemplates,architecturalFields,architecturalGeometry,validateArchitecture} from '../src/domain/model.js'
import {architecturalPanels} from '../src/rendering/panels.js'
import {technicalDrawing} from '../src/room/measurement-editor.js'
import {panelGeometry} from '../src/rendering/render-geometry.js'
import {readArchitecture,readPlan,writePlan} from '../src/persistence/projects.js'
const feature=kind=>({id:'test-'+kind,kind,measurements:{...architecturalTemplates[kind].defaults}})

test('all architectural templates use one field per dimension and finite shared geometry',()=>{
  for(const kind of Object.keys(architecturalTemplates)){
    const f=feature(kind),before=JSON.stringify(f),geometry=architecturalGeometry(f),fields=architecturalFields(f)
    assert.equal(JSON.stringify(f),before)
    assert.deepEqual(new Set(geometry.dimensions.map(d=>d.key)),new Set(fields.map(f=>f.key)))
    assert.equal(geometry.dimensions.length,fields.length)
    assert.ok(geometry.vertices.every(v=>v.every(Number.isFinite)))
    assert.ok(['w','h','d'].every(k=>geometry.extent[k]>0))
    const panels=architecturalPanels(geometry)
    assert.equal(panels.length,geometry.volumes.length)
    for(const panel of panels){
      assert.ok([panel.w,panel.h,panel.d].every(n=>Number.isFinite(n)&&n>0))
      const mesh=panelGeometry(panel)
      mesh.computeBoundingBox()
      const size=mesh.boundingBox.max.clone().sub(mesh.boundingBox.min)
      for(const [i,key] of ['w','h','d'].entries())assert.ok(Math.abs(size.getComponent(i)-panel[key])<.01,`${kind} ${key} matches rendered geometry`)
      mesh.dispose()
    }
    for(const view of ['front','side','top','iso']){
      const svg=technicalDrawing(geometry,view,'W')
      assert.ok(!/NaN|Infinity|undefined/.test(svg))
      assert.ok(svg.includes('data-dimension='))
      for(const match of svg.matchAll(/data-dimension="([A-Z])"/g))assert.ok(fields.some(f=>f.key===match[1]))
    }
  }
})
test('gable ridge offset, height, reveal and wall thickness are independent measurements',()=>{
  const f=feature('gable')
  f.measurements.O=600
  const geo=architecturalGeometry(f),glass=geo.volumes.find(v=>v.kind==='glass')
  assert.ok(geo.vertices.some(p=>p[0]===600&&p[1]===2200))
  assert.equal(Math.max(...glass.vertices.map(p=>p[2])),-80)
  assert.equal(Math.min(...geo.vertices.map(p=>p[2])),-200)
  assert.equal(geo.dimensions.find(d=>d.key==='G').b[1]-geo.dimensions.find(d=>d.key==='G').a[1],700)
  assert.ok(technicalDrawing(geo,'front','O').includes('dimension selected'))
})
test('bay footprint angle changes its vertices without duplicate width/depth fields',()=>{
  const f=feature('bay'),before=architecturalGeometry(f)
  f.measurements.A=60
  f.measurements.B=40
  const after=architecturalGeometry(f)
  assert.notDeepEqual(before.vertices,after.vertices)
  for(const key of ['A','B']){
    const {a,b}=after.dimensions.find(d=>d.key===key)
    const angle=Math.atan2(Math.abs(b[2]-a[2]),Math.abs(b[0]-a[0]))*180/Math.PI
    assert.ok(Math.abs(angle-f.measurements[key])<1e-8)
    assert.ok(technicalDrawing(after,'top',key).includes(`data-dimension="${key}"`))
  }
})
test('invalid architectural measurements reject impossible geometry and malformed imports',()=>{
  for(const [kind,changes] of [['room',{W:10}],['window',{R:200}],['gable',{G:2200}],['gable',{O:0}],['bay',{D:3000}],['wall',{W:1500.5}],['roof',{G:0}]]){
    const f=feature(kind);Object.assign(f.measurements,changes)
    assert.throws(()=>architecturalGeometry(f),kind)
  }
  assert.throws(()=>validateArchitecture({version:1,features:[feature('room'),feature('room')]}))
  assert.throws(()=>validateArchitecture({version:2,features:[]}))
  assert.throws(()=>validateArchitecture({version:1,features:[{...feature('wall'),placement:null}]}))
  assert.throws(()=>validateArchitecture({version:1,features:[{...feature('gable'),photoAssetId:'photo-one'}]}))
  assert.throws(()=>validateArchitecture({version:1,features:[{...feature('room'),id:'<script>'}]}))
})
test('measured geometry persists alongside furniture, while legacy arrays remain supported',()=>{
  const architecture={version:1,features:[feature('gable'),feature('bay')]}
  const file=JSON.parse(JSON.stringify(writePlan([],[],architecture)))
  assert.deepEqual(readPlan(file),[])
  assert.deepEqual(readArchitecture(file),architecture)
  assert.equal(readArchitecture([]),null)
  assert.deepEqual(writePlan([]),[])
})
