import {architecturalTemplates,surveyMeasurements,surveyWarnings,surveyFurnitureConflicts} from '../domain/model.js'
import {createMeasurementPdf} from './measurement-pdf.js'
const surveyEscape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const surveySourceNames={estimated:'geschätzt',measured:'gemessen',derived:'abgeleitet',verification:'Kontrollmaß'}
export function createFieldSurvey(container,{onAction,onSelect,onPdf}){
  let state=null,roomId=null,selectedId=null,includeChecks=true,lastKeys=''
  container.innerHTML='<h2>Aufmaß vor Ort</h2><label>Raum<select id="survey-room"></select></label><div class="actions"><input id="survey-room-name" aria-label="Neuer Raumname" placeholder="Weiterer Raum"><button id="survey-add-room">Raum hinzufügen</button></div><label>Raumname<input id="survey-name" maxlength="120"></label><label>Kontrollmaße anzeigen<input id="survey-checks" type="checkbox" checked></label><button id="survey-pdf">Aufmaßblatt erstellen</button><small>Lokales DIN-A4-PDF · komplexe Räume mit zusätzlichen Detailseiten.</small><p id="survey-location"></p><table><thead><tr><th>Maß / ID</th><th>Plan</th><th>Ist</th></tr></thead><tbody id="survey-values"></tbody></table><label>Raumnotizen<textarea id="survey-notes" rows="3"></textarea></label><h3>Bauteilzuordnung</h3><select id="survey-feature" aria-label="Bauteil"></select><label>Bezug / Anbringung<select id="survey-host"></select></label><label>Fläche<select id="survey-surface"><option value="wall">Wand</option><option value="ceiling">Dachschräge</option><option value="roof-left">Linke Dachfläche</option><option value="roof-right">Rechte Dachfläche</option><option value="upright">Aufrecht am Bezug</option><option value="floor">Boden / frei</option></select></label><p id="survey-error" role="alert"></p><div id="survey-warnings"></div>'
  const element=id=>container.querySelector('#'+id),rows=()=>surveyMeasurements(state.architecture,roomId,includeChecks)
  const attempt=action=>{try{onAction(action);element('survey-error').textContent=''}catch(error){element('survey-error').textContent=error.message}}
  function selectRecord(record){
    if(!record)return
    selectedId=record.id
    const extras=rows().filter(r=>r.featureId===record.featureId&&(r.optional||r.placementKey)).map(r=>({key:r.key,letter:r.letter,a:r.localStart,b:r.localEnd,views:r.views,value:r.value,unit:' mm'}))
    onSelect(record.featureId,record.key,extras)
    element('survey-location').textContent=record.letter+': Laser / Bandmaß am Start '+record.start.map(Math.round).join(' / ')+' mm ansetzen; zum Ende '+record.end.map(Math.round).join(' / ')+' mm messen. Punkte sind in der Zeichnung markiert.'
    for(const row of element('survey-values').children)row.classList.toggle('selected',row.dataset.measurementId===record.id)
    element('survey-feature').value=record.featureId
    renderHosts(record.featureId)
  }
  function renderHosts(featureId){
    const feature=state.architecture?.features.find(f=>f.id===featureId)
    element('survey-host').innerHTML='<option value="">Frei im Raum</option>'+(state.architecture?.features||[]).filter(f=>f.roomId===roomId&&f.id!==featureId&&['wall','knee','roof','slope','dormer','sloped-wall'].includes(f.kind)).map(f=>`<option value="${f.id}" ${feature?.attachment?.hostId===f.id?'selected':''}>${surveyEscape(f.wallId||f.measurementPrefix||architecturalTemplates[f.kind].label)}</option>`).join('')
    element('survey-surface').value=feature?.attachment?.surface||'wall'
  }
  function render(){
    const rooms=state.architecture?.rooms||[]
    if(!rooms.some(r=>r.id===roomId))roomId=rooms[0]?.id||null
    const room=rooms.find(r=>r.id===roomId),records=room?rows():[],key=roomId+'|'+records.map(r=>r.id).join('|')
    element('survey-room').innerHTML=rooms.map(r=>`<option value="${r.id}" ${r.id===roomId?'selected':''}>${surveyEscape(r.label+' · '+r.name)}</option>`).join('')
    element('survey-name').value=room?.name||'';element('survey-notes').value=room?.notes||''
    element('survey-pdf').disabled=!records.length
    if(key!==lastKeys){
      element('survey-values').innerHTML=records.map(r=>`<tr data-measurement-id="${r.id}"><th><label>${r.letter} · ${surveyEscape(r.description)}</label><small>${r.id}</small><span class="survey-status"></span><button type="button" data-reset="${r.id}" title="Wieder als Schätzung verwenden">ca.</button></th><td><input data-plan="${r.id}" type="number" step="1" aria-label="${r.letter} Planwert"></td><td><input data-actual="${r.id}" type="number" step="1" aria-label="${r.letter} Messwert"></td></tr>`).join('')
      lastKeys=key
    }
    for(const r of records){
      const row=[...element('survey-values').children].find(row=>row.dataset.measurementId===r.id),plan=row.querySelector('[data-plan]'),actual=row.querySelector('[data-actual]')
      plan.value=r.value;plan.readOnly=r.status==='derived'||r.optional
      actual.value=r.optional?r.actual??'':r.status==='measured'?r.value:''
      const feature=state.architecture.features.find(f=>f.id===r.featureId)
      actual.disabled=r.status==='derived'&&feature.kind==='floor'
      row.querySelector('.survey-status').textContent=surveySourceNames[r.status]+' · '+r.unit
      row.querySelector('.survey-status').dataset.source=r.status
      row.querySelector('[data-reset]').hidden=r.optional||r.status!=='measured'
    }
    element('survey-feature').innerHTML=(state.architecture?.features||[]).filter(f=>f.roomId===roomId).map(f=>`<option value="${f.id}">${surveyEscape((f.wallId||f.measurementPrefix||'')+' · '+architecturalTemplates[f.kind].label)}</option>`).join('')
    const selected=records.find(r=>r.id===selectedId)||records[0]
    if(selected)selectRecord(selected)
    const warnings=[...surveyWarnings(state.architecture).filter(w=>w.roomId===roomId),...surveyFurnitureConflicts(state.architecture,state.groups)]
    element('survey-warnings').replaceChildren(...warnings.map(w=>{const p=container.ownerDocument.createElement('p');p.className='survey-warning';p.textContent=w.message;return p}))
  }
  element('survey-values').addEventListener('focusin',event=>{
    const id=event.target.dataset.plan||event.target.dataset.actual
    if(id)selectRecord(rows().find(r=>r.id===id))
  })
  element('survey-values').onchange=event=>{
    const id=event.target.dataset.plan||event.target.dataset.actual
    if(!id)return
    attempt({type:'measure',roomId,id,actual:!!event.target.dataset.actual,value:event.target.value.trim()===''?null:Number(event.target.value)})
  }
  element('survey-values').onclick=event=>{if(event.target.dataset.reset)attempt({type:'reset',roomId,id:event.target.dataset.reset})}
  element('survey-room').onchange=e=>{roomId=e.target.value;selectedId=null;render();onAction({type:'selectRoom',roomId})}
  element('survey-add-room').onclick=()=>attempt({type:'addRoom',name:element('survey-room-name').value.trim()||'Raum '+((state.architecture?.rooms?.length||0)+1)})
  element('survey-name').onchange=e=>attempt({type:'name',roomId,name:e.target.value})
  element('survey-notes').onchange=e=>attempt({type:'notes',roomId,notes:e.target.value})
  element('survey-checks').onchange=e=>{includeChecks=e.target.checked;render()}
  element('survey-feature').onchange=e=>{const record=rows().find(r=>r.featureId===e.target.value);selectRecord(record)}
  const attach=()=>attempt({type:'attach',roomId,featureId:element('survey-feature').value,hostId:element('survey-host').value,surface:element('survey-surface').value})
  element('survey-host').onchange=attach;element('survey-surface').onchange=attach
  element('survey-pdf').onclick=()=>{try{const result=createMeasurementPdf(state.architecture,{projectName:state.projectName,includeChecks});onPdf(result)}catch(error){element('survey-error').textContent=error.message}}
  return {update(next){state=next;render()},selectRoom(id){roomId=id;selectedId=null;if(state)render()},focus(featureId,key){const record=rows().find(r=>r.featureId===featureId&&r.key===key);if(record){selectRecord(record);element('survey-values').querySelector(`[data-actual="${record.id}"]`)?.focus()}}}
}
