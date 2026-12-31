import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {architecturalTemplates,createFieldRoom,prepareFieldSurvey,surveyMeasurements} from '../src/domain/model.js'
import {createMeasurementPdf} from '../src/room/measurement-pdf.js'

function example(){
  const doc=createFieldRoom(null,'Küche (Süd)','k')
  doc.rooms[0].notes='Tür prüfen'
  doc.features[0].measurementState.W.status='measured'
  doc.features.push({kind:'gable',id:'gable',roomId:'k',sill:true,
    measurements:{...architecturalTemplates.gable.defaults,S:120,K:30,E:50},
    placement:{x:650,y:300,z:0,rotation:0},attachment:{hostId:'k-wall-1'}})
  return prepareFieldSurvey(doc)
}

test('A4 vector sheets bound every path and use at least 8 pt for text',()=>{
  const doc=example(),before=structuredClone(doc)
  const {bytes,sizes,pages}=createMeasurementPdf(doc)
  assert.deepEqual(doc,before)
  assert.equal(pages,4)
  assert.equal(sizes.length,pages)
  const source=new TextDecoder().decode(bytes)
  assert.doesNotMatch(source,/NaN|Infinity|\/Image/)
  const streams=[...source.matchAll(/\nstream\n([\s\S]*?)\nendstream/g)]
  assert.equal(streams.length,pages)
  streams.forEach(([,stream],i)=>{
    const [w,h]=sizes[i]
    assert.deepEqual([w,h].sort((a,b)=>a-b),[595.276,841.89])
    for(const [,size] of stream.matchAll(/\/F1 ([\d.]+) Tf/g))assert.ok(+size>=8)
    for(const [,x,y] of stream.matchAll(/([-\d.]+) ([-\d.]+) (?:m|l|Td)\b/g))
      assert.ok(+x>=0 && +x<=w && +y>=0 && +y<=h)
  })
  assert.equal(streams.filter(([,s])=>s.includes('Giebelfenster ')).length,2)
})

test('summary geometry follows attached features in world space',()=>{
  const doc=example()
  const summary=()=>new TextDecoder().decode(createMeasurementPdf(doc).bytes).split('endstream')[0].split('\n').filter(line=>line.startsWith('0 G'))
  const initial=summary()
  doc.features.at(-1).placement.x+=500
  const moved=summary()
  assert.ok(initial.filter((line,i)=>line!==moved[i]).length>10)
})

const poppler=['pdfinfo','pdftotext'].every(tool=>spawnSync(tool,['-v']).status===0)
test('Poppler extracts German headings and each measurement exactly once',{skip:!poppler},()=>{
  const source=example()
  for(const kind of ['roof','knee','slope','roof-window','niche','radiator','water','drain']){
    const feature={id:kind,kind,roomId:'k',measurements:{...architecturalTemplates[kind].defaults}}
    if(kind==='roof-window')feature.attachment={hostId:'slope',surface:'ceiling'}
    if(['niche','radiator','water','drain'].includes(kind))feature.attachment={hostId:'k-wall-2'}
    source.features.push(feature)
  }
  const doc=prepareFieldSurvey(source)
  doc.survey.revision=7
  for(const includeChecks of [true,false]){
    const {bytes,pages}=createMeasurementPdf(doc,{projectName:'Haus Müller',date:'01.01.2026',includeChecks})
    const run=(tool,args)=>{
      const result=spawnSync(tool,args,{input:bytes,encoding:'utf8'})
      assert.equal(result.status,0,result.stderr)
      return result.stdout
    }
    const info=run('pdfinfo',['-'])
    assert.match(info,/\(A4\)/)
    assert.equal(Number(info.match(/Pages:\s+(\d+)/)[1]),pages)
    const text=run('pdftotext',['-layout','-','-']).replace(/ +/g,' ')
    for(const label of ['Küche (Süd)','Haus Müller','01.01.2026','Revision 7','Tür prüfen','abgeleitet','M 5000 mm','ca. ','Vor Ort','Isometrie'])
      assert.ok(text.includes(label),label)
    assert.equal(text.includes('Kontrolle ·'),includeChecks)
    for(const r of surveyMeasurements(doc,'k',includeChecks)){
      const key=r.letter+' · '+r.id+' '
      assert.equal(text.split(key).length-1,1,key)
    }
  }
})
