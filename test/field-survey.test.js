import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {products,createFieldRoom,prepareFieldSurvey,architecturalTemplates,validateArchitecture,surveyMeasurements,surveyWarnings,architecturalGeometry,resolvedArchitecturalFeature,analyzeFurnitureGroups,defaultPlacement} from '../src/domain/model.js'
import {createMeasurementPdf} from '../src/room/measurement-pdf.js'
for(const p of JSON.parse(readFileSync('src/data/catalog.json')).products)products.set(p.id,p)

function surveyFixture(){
  let document=createFieldRoom(null,'Giebelzimmer','gable-room')
  const wallId=document.rooms[0].wallIds[0]
  const features=['knee','roof','roof-window','niche','radiator','water','drain'].map((kind,index)=>({id:'fixture-'+kind,kind,roomId:'gable-room',measurements:{...architecturalTemplates[kind].defaults},placement:{x:200+index*300,y:100,z:0,rotation:0},attachment:{hostId:kind==='roof-window'?'fixture-roof':wallId,surface:kind==='roof-window'?'roof-left':'wall'}}))
  document=prepareFieldSurvey({...document,features:[...document.features,...features]},'Giebelzimmer','gable-room')
  return validateArchitecture(document)
}
test('field survey has stable unique measurement IDs and shared endpoints for a gable-room fixture',()=>{
  const document=surveyFixture(),records=surveyMeasurements(document,'gable-room',true)
  assert.equal(new Set(records.map(r=>r.id)).size,records.length)
  assert.ok(records.every(r=>r.start.length===3&&r.end.length===3&&[...r.start,...r.end].every(Number.isFinite)))
  for(const feature of document.features){
    const dimensions=architecturalGeometry(feature,document).dimensions
    for(const dimension of dimensions)assert.equal(records.filter(r=>r.featureId===feature.id&&r.key===dimension.key).length,1)
  }
  const prepared=prepareFieldSurvey(document,'Giebelzimmer','gable-room')
  assert.deepEqual(surveyMeasurements(prepared,'gable-room',true).map(r=>[r.id,r.letter]),records.map(r=>[r.id,r.letter]))
  const pdf=createMeasurementPdf(document,{projectName:'Test',date:'2026-12-31'})
  assert.ok(pdf.pages>1)
  assert.ok(pdf.sizes.every(([w,h])=>(Math.abs(w-595.28)<1&&Math.abs(h-841.89)<1)||(Math.abs(h-595.28)<1&&Math.abs(w-841.89)<1)))
})
test('actual measurements update derived geometry without modifying furniture; inconsistent diagonals warn',()=>{
  const document=surveyFixture(),wall=document.features.find(f=>f.id===document.rooms[0].wallIds[0])
  const groups=[{id:'shelf',name:'Shelf',items:[{id:'wh5008',v:0,x:0,y:0}],placement:defaultPlacement()}]
  const saved=JSON.stringify(groups),bom=analyzeFurnitureGroups(groups)
  const next={...document,features:document.features.map(f=>f.id===wall.id?{...f,measurements:{...f.measurements,W:4800},measurementState:{...f.measurementState,W:{status:'measured',estimate:5000}}}:f),rooms:document.rooms.map(r=>({...r,checks:{diagonalA:6200,diagonalB:6400}}))}
  validateArchitecture(next)
  assert.equal(resolvedArchitecturalFeature(next.features.find(f=>f.kind==='floor'),next).measurements.W,4800)
  assert.notDeepEqual(architecturalGeometry(wall,document).vertices,architecturalGeometry(next.features.find(f=>f.id===wall.id),next).vertices)
  assert.ok(surveyWarnings(next).some(w=>w.message.includes('Raumdiagonalen unterscheiden')))
  assert.equal(JSON.stringify(groups),saved)
  assert.deepEqual(analyzeFurnitureGroups(groups),bom)
})
test('room and wall identifiers reject malformed or duplicate imported drawing references',()=>{
  const document=surveyFixture()
  assert.throws(()=>validateArchitecture({...document,rooms:[{...document.rooms[0],id:'<invalid>'}]}))
  assert.throws(()=>validateArchitecture({...document,rooms:[document.rooms[0],document.rooms[0]]}))
  assert.throws(()=>validateArchitecture({...document,features:document.features.map((f,i)=>i===0?{...f,wallId:'bad"attribute'}:f)}))
})
