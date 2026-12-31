import {shoppingPrint} from './ui/shopping-print.js'
import {previewFailure} from './rendering/preview-errors.js'
import {transitionNavigation} from './ui/navigation.js'
import {createDecorationEditor} from './ui/decoration-editor.js'
import {decorationTemplates,validateDecorations} from './domain/decorations.js'
import {createFieldSurvey} from './room/field-survey.js'
import {createRoomPlanner} from './room/room-planner.js'
import {encodeRoomFile,decodeRoomFile,cacheRoomAssets,restoreRoomAssets,referencedRoomAssets,validateRoom} from './persistence/room-files.js'
import {createMeasurementEditor} from './room/measurement-editor.js'
import {storagePlan,maxStorage} from './domain/storage.js'
import {renderProjectTree} from './ui/project-tree.js'
import studioEnvironment from './assets/environments/studio_small_03_1k.hdr?url'
import {readPlan,planFilename,readReviews,writePlan,visiblePlan,readArchitecture,writeFurniture} from './persistence/projects.js'
import offers from './data/offers.json'
import catalog from './data/catalog.json'
import {products,product,variant,positioned,placeable,validate,right,bounds,snap,collision,analyze,fits,canAddDoor,isDoor,withInsert,hasDimensions,canConfigure,visualHeight,visualTop,architecturalTemplates,validateArchitecture,defaultPlacement,validateFurnitureGroups,validatePlacement,furnitureGroupBounds,analyzeFurnitureGroups,prepareFieldSurvey,createFieldRoom,surveyMeasurements,surveyFurnitureConflicts,resolvedArchitecturalFeature,decorationLocalPlacement} from './domain/model.js'
import {face,illustration,connectionMarkers,thumbnail} from './rendering/panels.js'

const $=id=>document.getElementById(id)
catalog.products.forEach(p=>products.set(p.id,p))
for(const p of catalog.products)for(const v of p.variants){
  const offer=offers[p.id+':'+v.sku]
  if(offer)Object.assign(v,offer)
}
const money=cents=>(cents/100).toLocaleString('de-DE',{style:'currency',currency:'EUR'})
const dimensions=p=>[p.w,p.h,p.d].map(n=>n??'?').join(' × ')+' mm'
const categories={box:'Boxen',board:'Regalböden',insert:'Einsätze',base:'Sockel',cover:'Deckplatten',hardware:'Verbinder',extra:'Zubehör'}
const demo=[0,1,2,3,4,5,6].map(i=>({id:'wh5008',v:2,x:i%4*300,y:i<4?0:385}))
demo[0].door={id:'wb8572',v:3}
demo[1].door={id:'wb8572',v:0}
demo[2].insert={id:'wb8570',v:2}
demo[3].insert={id:'wb8567',v:0}
demo[4].insert={id:'wb8579',v:0}
demo[5].insert={id:'wb8567',v:0}
demo[6].insert={id:'wb8579',v:0}
demo[6].door={id:'wb8572',v:3}
let items=[],selected=-1,history=[],future=[],report,shoppingReport,viewer,solid=false,rear=false
let architecture=null,measurementMode=false,roomMode=false
let surveyMode=false,activeSurveyRoomId=null,activeWorkflow='furniture'
let groups=[],activeGroupId='main',roomName='Raum',backgroundAssetId=null
const roomAssets=new Map(),assetURLs=new Map()
let connectorsVisible=true,backCamera=false,environmentLoad=null,roomPhotoURL=null,photoRequest=0
const key='werkbox-plan-v1'
let projectFilename='projekt.json'
let reviewedWarnings=[],reviewedConfiguration=''
let removedLooseCount=0
try{
  const saved=JSON.parse(localStorage.getItem(key)||'null')
  if(saved){
    items=readPlan(saved.items)
    architecture=readArchitecture(saved)
    if(saved.workspace){
      // Always start with shelf construction; optional workspace data remains loaded.
      validateFurnitureGroups(saved.workspace.groups)
      groups=saved.workspace.groups
      activeGroupId=groups.some(g=>g.id===saved.workspace.activeGroupId)?saved.workspace.activeGroupId:groups[0]?.id||'main'
      items=groups.find(g=>g.id===activeGroupId)?.items||[]
      roomName=saved.workspace.name||'Raum';backgroundAssetId=saved.workspace.backgroundAssetId||null
    }
    if(saved.reviewedConfiguration===configurationSignature()){
      reviewedWarnings=readReviews({format:"werkbox-project",version:1,reviews:saved.reviews})
      reviewedConfiguration=saved.reviewedConfiguration
    }
    if(typeof saved.filename==='string')projectFilename=planFilename(null,saved.filename)
  }else{
    // Recover the active plan from the former project panel once.
    const previous=JSON.parse(localStorage.getItem('werkbox-room-projects-v1')||'null')
    const active=previous?.projects?.find(p=>p.id===previous.active)
    items=readPlan(active||JSON.parse(localStorage.getItem('local-shelf-v1')||'[]'))
    localStorage.setItem(key,JSON.stringify({items,architecture,workspace:workspaceRecord(),filename:projectFilename,reviews:reviewedWarnings,reviewedConfiguration}))
  }
}catch{$('saved').textContent='Speicher nicht lesbar'}
const visibleItems=visiblePlan(items)
removedLooseCount=items.length-visibleItems.length
if(removedLooseCount){
  items=visibleItems
  reviewedWarnings=[]
  reviewedConfiguration=''
  try{localStorage.setItem(key,JSON.stringify({items,architecture,workspace:workspaceRecord(),filename:projectFilename}));$('saved').textContent=removedLooseCount+' lose Artikel entfernt'}catch{}
}
if(!groups.length)groups=[{id:activeGroupId,name:projectFilename.replace(/\.json$/i,'')||'Möbelgruppe',items,placement:defaultPlacement()}]
else groups=groups.map(g=>g.id===activeGroupId?{...g,items}:g)
const svg=$('drawing'),canvas=document.querySelector('#stage>canvas')
let scale=.6,ox=0,oy=0
const decorationEditor=createDecorationEditor($('decoration-library'),$('decoration-fields'),{onAction:editDecoration})
const roomPlanner=createRoomPlanner($('room-planner'),$('room-group-fields'),{onAction:editRoom})
const fieldSurvey=createFieldSurvey($('field-survey-fields'),{onAction:editSurvey,onSelect:(id,key,extras)=>measurementEditor.select(id,key,extras),onPdf:result=>downloadBlob(planFilename({name:roomName+' – Aufmaß'}).replace(/\.json$/i,'')+'.pdf',new Blob([result.bytes],{type:'application/pdf'}))})
const measurementEditor=createMeasurementEditor($('measurement-grid'),$('measurement-fields'),{onAction:editArchitecture})
function configurationSignature(){return JSON.stringify({groups,architecture,backgroundAssetId})}
function warningReviewKey(w){return groups.length>1?activeGroupId+'::'+w:w}
function workspaceRecord(){return {groups,activeGroupId,name:roomName,backgroundAssetId,stage:activeWorkflow}}
function roomRecord(){return {name:roomName,architecture,backgroundAssetId}}
function refreshRoomPlanner(){decorationEditor.update({groups,activeGroupId,visible:activeWorkflow==='decoration'});roomPlanner.update({name:roomName,architecture,groups:activeWorkflow==='room'?[]:groups,activeGroupId,assetURLs,stage:activeWorkflow,conflicts:surveyFurnitureConflicts(architecture,groups)})}
function setRoomMode(on){
  if(on){if(surveyMode)setSurveyMode(false);mode(false);if(document.querySelector('main.focus'))$('panels').click()}
  roomMode=on;document.body.classList.toggle('room-planning',on)
  $('room-planner').hidden=!on;$('room-group-fields').hidden=!on
  $('room-mode').classList.toggle('active',on);$('room-mode').setAttribute('aria-pressed',String(on))
  $('flat').classList.toggle('active',!on&&!solid&&!measurementMode)
  $('panels').disabled=on||measurementMode
  refreshRoomPlanner();roomPlanner.show(on);updateMeasurementStatus();updateWorkspaceChrome()
}
$('room-mode').onclick=()=>navigate({type:'PLACE_GROUPS'})
async function addRoomAsset(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>24*1024*1024)throw Error('Bitte PNG, JPEG oder WebP bis 24 MB wählen.')
  const image=await createImageBitmap(file)
  const tooLarge=image.width*image.height>16000000
  image.close()
  if(tooLarge)throw Error('Bitte ein Bild mit höchstens 16 Megapixeln wählen.')
  const id='image-'+crypto.randomUUID(),asset={name:file.name.slice(0,255),blob:file}
  roomAssets.set(id,asset);assetURLs.set(id,URL.createObjectURL(file))
  cacheRoomAssets(new Map([[id,asset]])).catch(()=>{$('saved').textContent='Bild nur in dieser Sitzung · bitte Raumdatei speichern'})
  return id
}
async function editRoom(action){
  const active=groups.find(g=>g.id===activeGroupId)
  if(action.type==='configure'){setRoomMode(false);fit();return}
  if(action.type==='select'){activeGroupId=action.id;items=groups.find(g=>g.id===activeGroupId).items;selected=-1;persist();return}
  if(action.type==='roomName'){validateRoom({...roomRecord(),name:action.name});commit(items,selected,false,architecture,groups,activeGroupId,{name:action.name,backgroundAssetId});return}
  if(action.type==='featurePlace'||action.type==='wallPhoto'||action.type==='clearWallPhoto'){
    const photo=action.type==='wallPhoto'?await addRoomAsset(action.file):undefined
    const next={...architecture,version:1,features:architecture.features.map(f=>f.id!==action.id?f:action.type==='featurePlace'?{...f,placement:validatePlacement(action.placement),placementRules:undefined}:{...f,photoAssetId:photo})}
    commit(items,selected,false,next);return
  }
  let next=groups,id=activeGroupId
  if(action.type==='copy'&&active){id='group-'+crypto.randomUUID();next=[...groups,{...active,id,name:(active.name+' Kopie').slice(0,120),items:active.items.map(a=>({...a})),placement:{...active.placement,x:active.placement.x+100,z:active.placement.z+100}}]}
  if(action.type==='remove'){next=groups.filter(g=>g.id!==id);id=next[0]?.id||'main';if(!next.length)next=[{id,name:'Möbelgruppe',items:[],placement:defaultPlacement()}]}
  if(action.type==='rename')next=groups.map(g=>g.id===id?{...g,name:action.name}:g)
  if(action.type==='place')next=groups.map(g=>g.id===action.id?{...g,placement:validatePlacement(action.placement)}:g)
  commit(next.find(g=>g.id===id).items,-1,false,architecture,next,id)
}
function syncRoomBackground(){
  const next=backgroundAssetId?assetURLs.get(backgroundAssetId):null
  if(next===roomPhotoURL||backgroundAssetId&&!next)return
  if(roomPhotoURL&&![...assetURLs.values()].includes(roomPhotoURL))URL.revokeObjectURL(roomPhotoURL)
  roomPhotoURL=next||null
  if(next)$('room-photo-layer').src=next
  else $('room-photo-layer').removeAttribute('src')
  $('room-photo-layer').hidden=!next;$('room-photo-clear').hidden=!next;$('stage').classList.toggle('with-photo',!!next)
  viewer?.setBackground(next||null)
}
async function adoptRoomAssets(assets){
  for(const [id,asset] of assets){if(assetURLs.has(id))URL.revokeObjectURL(assetURLs.get(id));roomAssets.set(id,asset);assetURLs.set(id,URL.createObjectURL(asset.blob))}
  await cacheRoomAssets(assets).catch(()=>{})
  refreshRoomPlanner()
  if(backgroundAssetId&&assetURLs.has(backgroundAssetId)){
    roomPhotoURL=assetURLs.get(backgroundAssetId)
    $('room-photo-layer').src=roomPhotoURL;$('room-photo-layer').hidden=false;$('room-photo-clear').hidden=false;$('stage').classList.add('with-photo')
    if(viewer)await viewer.setBackground(roomPhotoURL)
  }
}
restoreRoomAssets(referencedRoomAssets(roomRecord())).then(adoptRoomAssets).catch(()=>{$('saved').textContent='Raumbilder bitte aus der gespeicherten Raumdatei laden'})

function editArchitecture(action){
  const features=architecture?.features||[]
  let next
  if(action.type==='add'){
    const template=architecturalTemplates[action.kind]
    if(!template)throw Error('Unbekannte Vorlage.')
    const feature={id:'feature-'+crypto.randomUUID(),kind:action.kind,measurements:{...template.defaults}}
    next={...architecture,version:1,features:[...features,feature]}
  }else if(action.type==='remove')next={...architecture,version:1,features:features.filter(f=>f.id!==action.id)}
  else next={...architecture,version:1,features:features.map(f=>f.id===action.id?{...f,measurements:{...f.measurements,[action.key]:action.value}}:f)}
  validateArchitecture(next)
  commit(items,selected,false,next)
}
function setMeasurementMode(on){
  if(on){
    mode(false)
    if(document.querySelector('main.focus'))$('panels').click()
  }
  measurementMode=on
  document.body.classList.toggle('measuring',on)
  $('measurement-grid').hidden=!on
  $('measurement-fields').hidden=!on
  $('measurement-mode').classList.toggle('active',on)
  $('measurement-mode').setAttribute('aria-pressed',String(on))
  $('panels').disabled=on
  measurementEditor.show(on)
  $('flat').classList.toggle('active',!on&&!solid)
  updateMeasurementStatus();updateWorkspaceChrome()
}
function updateMeasurementStatus(){
  if(roomMode){$('size').textContent='Raumplan · '+groups.length+' Möbelgruppen';$('hint').textContent='Gruppen im Grundriss ziehen · Position und Drehung rechts'}
  else if(measurementMode){$('size').textContent='Aufmaß · lokale Bauteilmaße';$('hint').textContent='Maßlinie ↔ Feld · mm / ° · Beispielmaße vor Ort prüfen'}
  else{$('size').textContent='B × H × T   '+dimensions(bounds(items));updateViewLabels()}
}
$('measurement-mode').onclick=()=>navigate({type:'OPEN_TECHNICAL'})

function fit(){
  if(!svg.clientWidth)return
  const {w,x,h}=bounds(items)
  scale=Math.min(.85,(svg.clientWidth-140)/(w||900),(svg.clientHeight-160)/(h||770))
  ox=(svg.clientWidth-w*scale)/2-x*scale
  oy=(svg.clientHeight+h*scale)/2+10
  draw()
}
function draw(ghost){
  const {w,h,x}=bounds(items),mirror=2*x+w
  const shape=(a,i,stroke)=>`<g data-index="${i}" transform="translate(${ox+(rear?mirror-a.x:a.x)*scale} ${oy-a.y*scale}) scale(${rear?-scale:scale} ${-scale})">
    ${face(a,{back:rear})}<rect width="${product(a).w}" height="${visualHeight(a)}" fill="transparent" stroke="${stroke}" stroke-width="${3/scale}"/></g>`
  // Keep the native drag target alive while drawing the placement ghost.
  // Replacing SVG.innerHTML during dragover makes browsers cancel the drop.
  if(ghost){
    const layer=svg.querySelector('#placement-preview')
    if(layer){layer.innerHTML=shape(ghost,-1,blocked(ghost)?'#cc4737':'#14ba72');$('empty').hidden=true;return}
  }
  const X=ox+x*scale,Y=oy-h*scale,R=X+w*scale
  svg.innerHTML=`<defs><pattern id="grid" width="${300*scale}" height="${385*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse">
  <path d="M0 ${385*scale}V0H${300*scale}" fill="none" stroke="#cdd6ce" stroke-width="2"/></pattern>
  <pattern id="dots" width="${60*scale}" height="${77*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#cbd2ca"/></pattern></defs>
  <rect width="100%" height="100%" fill="url(#dots)"/><rect width="100%" height="100%" fill="url(#grid)"/>
  <path d="M0 ${oy}h${svg.clientWidth}" stroke="#84968d"/>
  ${items.map((a,i)=>positioned(a)?shape(a,i,i===selected?'#108969':'none'):'').join('')}
  ${w?`<path d="M${X} ${Y-22}v-12v6H${R}v6v-12 M${X-22} ${Y}h-12h6V${oy}h6h-12" stroke="#556a60" fill="none"/>
  <g text-anchor="middle" fill="#314c42"><text x="${(X+R)/2}" y="${Y-36}">${w} mm</text><text transform="translate(${X-36} ${(oy+Y)/2}) rotate(-90)">${h} mm</text></g>`:''}
  <g id="placement-preview" pointer-events="none">${ghost?shape(ghost,-1,blocked(ghost)?'#cc4737':'#14ba72'):''}</g>
  ${rear&&connectorsVisible?connectionMarkers(report.connections).map(marker=>`<g class="connector-marker" data-kind="${marker.kind}" transform="translate(${ox+(mirror-marker.x)*scale} ${oy-marker.y*scale}) scale(${-scale} ${-scale})"><title>Schematische Verbinderposition · kein Bohrplan</title><rect width="${marker.w}" height="${marker.h}" fill="${marker.fill}" stroke="#344b43" stroke-width="1"/></g>`).join(''):''}`
  $('scale').textContent=Math.round(scale*100)+' %'
  $('empty').hidden=!!w||!!ghost
  $('empty').innerHTML=solid?'<b>Keine Bauteile in der Vorschau</b><br>Beispiel laden oder in 2D Bauteile hinzufügen':'<b>Dein Regal beginnt hier</b><br>Bauteil anklicken oder hierher ziehen'

}

function available(p){return canConfigure(p) && hasDimensions(p) && !p.reviewRequired && !!illustration(p)}
function library(){
  $('library').innerHTML=Object.entries(categories).map(([id,title])=>{
    if($('category').value && $('category').value!==id)return ''
    const tiles=catalog.products.filter(p=>p.category===id && available(p) && (p.name+' '+p.id+' '+p.variants.map(v=>v.sku+' '+v.color).join(' ')).toLowerCase().replace(/[\s-]/g,'').includes($('query').value.toLowerCase().replace(/[\s-]/g,''))).map(p=>{
      const a={id:p.id,v:0}
      const diagram=illustration(p)
      return `<button class="tile" data-id="${p.id}" draggable="${!!(placeable(p)||p.category==='insert')}">
      ${thumbnail(diagram)}
      <span>${p.name}<small>${dimensions(p)}${p.unitsPerPack?` · je Teil, ${p.unitsPerPack}er-Set`:""}</small>${p.illustrationNote?`<small>${p.illustrationNote}</small>`:''}${p.schematic==='envelope'&&!p.storageBox?'<small>Maßskizze · nur Stückliste</small>':p.storageBox?'<small>Auf eine Box ziehen</small>':''}<b>${money(variant(a).price)} *</b></span></button>`
    })
    return tiles.length?`<h3>${title}</h3>`+tiles.join(''):''
  }).join('') || 'Keine Treffer'
}
$('category').innerHTML='<option value="">Alle Kategorien</option>'+Object.entries(categories).filter(([id])=>catalog.products.some(p=>p.category===id&&available(p))).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')
$('query').oninput=$('category').onchange=library
$('catalog-status').textContent=catalog.products.filter(available).length+' von '+catalog.products.length+' Bauteilen mit vollständigen Außenmaßen und schematischer Abbildung.'

function options(a,id){
  return `<select id="${id}" aria-label="Variante">${product(a).variants.map((v,i)=>`<option value="${i}" ${a.v===i?'selected':''}>${v.color||v.sku} · ${money(v.price)}</option>`).join('')}</select>`
}
function insertDetails(insert){
  const p=product(insert)
  const info=[p.w&&p.h&&p.d?'Einsatz außen B × H × T: '+dimensions(p):'',p.compartment?'Fachmaß B × H × T: '+dimensions(p.compartment):''].filter(Boolean).join('<br>')
  const doors=p.doorIds?.length?'Mit passender Tür kombinierbar.':p.doorIds?'Nicht mit Türen kombinierbar.':''
  return `<p class="insert-details"><small>${[info,doors,'Darstellung schematisch.'].filter(Boolean).join('<br>')}</small></p>`
}
function render(){
  measurementEditor.update(architecture)
  if(surveyMode)fieldSurvey.update({architecture,projectName:roomName,groups:activeWorkflow==='room'?[]:groups})
  refreshRoomPlanner()
  syncRoomBackground()
  report=analyze(items)
  shoppingReport=groups.length>1?analyzeFurnitureGroups(groups):report
  if(reviewedConfiguration!==configurationSignature())reviewedWarnings=[]
  const validReviewKeys=reviewedWarnings.length?new Set(groups.flatMap(g=>analyze(g.items).warnings.map(w=>groups.length>1?g.id+'::'+w:w))):new Set()
  reviewedWarnings=reviewedWarnings.filter(w=>validReviewKeys.has(w))
  const activeReviewed=report.warnings.filter(w=>reviewedWarnings.includes(warningReviewKey(w))).length
  const a=items[selected],p=a&&product(a)
  $('size').textContent='B × H × T   '+dimensions(report)
  $('undo').disabled=!history.length
  $('redo').disabled=!future.length
  $('remove').disabled=$('duplicate').disabled=!a
  $('properties').innerHTML='<h2>Auswahl</h2>'+(a?`
    <div class="line"><strong>${p.name}</strong><small>${variant(a).sku}</small></div>
    <small>${dimensions(p)}</small>
    ${options(a,'variant')}
    ${p.category==='board'?`<label>Sitzpolster (Maßanfertigung, Höhe in mm)<input id="cushion-height" type="number" min="0" max="150" step="10" value="${a.cushion?.h||0}"></label><small>${a.cushion?'Sitzhöhe mit Polster: '+visualTop(a)+' mm · Polsterpreis nicht enthalten.':'0 = ohne Polster · Polster ist kein WERKHAUS-Katalogartikel.'}</small>`:''}
    ${p.category==='box'?`<label>Einsatz<select id="insert"><option value="">Ohne Einsatz</option>
    ${a.insert && !available(product(a.insert))?`<option value="${a.insert.id}" selected disabled>${product(a.insert).name} · Bestand, Angaben unvollständig</option>`:''}
    ${catalog.products.filter(q=>q.fits?.includes(a.id)&&!q.isDoor&&available(q)).map(q=>`<option value="${q.id}" ${a.insert?.id===q.id?'selected':''}>${q.name}</option>`).join('')}</select></label>
    <small>Einsätze und Aufbewahrung aus der Bauteilliste auf die Box ziehen.</small>
    ${a.storage?.length?`<p><small>${a.storage.reduce((n,g)=>n+g.count,0)} Aufbewahrungsboxen · Belegung nach Herstelleranordnungen. Anzahl links im Baum ändern.</small></p>${a.storage.map((entry,i)=>`<label>${product(entry).name}${options(entry,'storage-variant-'+i)}</label>`).join('')}`:''}
    ${a.insert?options(a.insert,'finish'):''}
    ${a.insert?insertDetails(a.insert):''}
    ${a.door || a.insert&&product(a.insert).doorIds?.some(id=>available(products.get(id)))?`<label>Tür<select id="door"><option value="">Ohne Tür</option>${a.door&&!available(product(a.door))?`<option value="${a.door.id}" selected>${product(a.door).name} · Bestand, Angaben unvollständig</option>`:''}${catalog.products.filter(q=>q.isDoor&&available(q)&&canAddDoor(a,{id:q.id,v:0})).map(q=>`<option value="${q.id}" ${a.door?.id===q.id?'selected':''}>${q.name}</option>`).join('')}</select></label>${a.door?options(a.door,'door-finish'):''}<small>Einsatz und Tür werden einzeln mitgezählt.</small>`:''}`:''}`:'<small>Bauteil im Plan auswählen</small>')
  if(a){
    $('variant').onchange=e=>replace({...a,v:+e.target.value})
    if($('cushion-height'))$('cushion-height').onchange=e=>{const h=Number(e.target.value);if(!Number.isInteger(h)||h!==0&&(h<10||h>150)){alert('Polsterhöhe: 0 oder 10 bis 150 mm.');render();return}replace({...a,cushion:h?{h}:undefined})}
    if($('insert'))$('insert').onchange=e=>{try{replace(withInsert(a,e.target.value?{id:e.target.value,v:0}:undefined))}catch(error){alert(error.message);render()}}
    if($('finish'))$('finish').onchange=e=>replace({...a,insert:{...a.insert,v:+e.target.value}})
    if($('door'))$('door').onchange=e=>replace({...a,door:e.target.value?{id:e.target.value,v:0}:undefined})
    if($('door-finish'))$('door-finish').onchange=e=>replace({...a,door:{...a.door,v:+e.target.value}})
    a.storage?.forEach((entry,i)=>$('storage-variant-'+i).onchange=e=>replace({...a,storage:a.storage.with(i,{...entry,v:+e.target.value})}))
  }
  $('rows').innerHTML=shoppingReport.rows.map(({item,count,automatic},i)=>{
    const p=product(item),v=variant(item)
    return `<div class="row"><a href="${v.url||p.url||catalog.shop}" target="_blank" rel="noopener">${p.name} ↗</a>
    <br><small>${v.color||'–'} · ${v.sku} · ${v.checked?'Shop geprüft '+v.checked:`<a href="${catalog.source}" target="_blank" rel="noopener">Hersteller-PDF</a>`}${automatic?' · automatisch':''}</small>
    <div class="line"><span>${count} × ${money(v.price)}</span><b>${money(count*v.price)}</b>
    ${items.includes(item)?`<button data-row="${i}" title="Auswählen">⌖</button>`:''}</div></div>`
  }).join('')||'<small>Noch keine Artikel</small>'
  for(const part of shoppingReport.customParts)$('rows').insertAdjacentHTML('beforeend',`<div class="row"><b>Sitzpolster nach Maß</b><br><small>${dimensions(part)} · Sitzhöhe ${part.seatHeight} mm · kein Katalogartikel</small><br>Preis offen, separat beschaffen</div>`)
  $('total').innerHTML='<div>Gesamtpreis *<small>Hersteller-PDF / Shopstand je Artikel</small></div><span>'+money(shoppingReport.total)+'</span>'+(shoppingReport.customParts.length?'<small>Zuzüglich Sitzpolster · Preis offen</small>':'')
  if(groups.length>1)$('total').querySelector('small')?.append(' · '+groups.length+' Möbelgruppen')
  $('prices').innerHTML=`* PDF-Preisquelle: <a href="${catalog.source}" target="_blank" rel="noopener">${catalog.source}</a> · Seite 4. Shoppreise mit Prüfdatum je Artikel. Vor Bestellung prüfen.`
  renderShoppingPrint()
  const {long,short,spacer}=report.need
  $('notes').innerHTML=`<h2>Verbindungen${groups.length>1?' · aktive Gruppe':''}</h2>Lang ${long} · Kurz ${short} · Abstandhalter ${spacer}
    ${report.warnings.length?`<p><small>${report.warnings.length-activeReviewed} offen · ${activeReviewed} geprüft. Hinweise einzeln vor Ort bzw. anhand der Anleitung prüfen. Änderungen am Projekt setzen die Bestätigungen zurück.</small></p>`:''}
    ${report.warningDetails.map(({message:w,items:indices},i)=>`<div class="connection-review ${reviewedWarnings.includes(warningReviewKey(w))?'reviewed':''}"><label><input type="checkbox" data-review="${i}" ${reviewedWarnings.includes(warningReviewKey(w))?'checked':''}><span>${w}<small>${reviewedWarnings.includes(warningReviewKey(w))?'Geprüft und akzeptiert':'Noch prüfen · zum Akzeptieren markieren'}</small></span></label><div class="warning-parts">${indices.map(index=>{const item=items[index],p=product(item),number=items.slice(0,index+1).filter(a=>positioned(a)&&product(a).category==='box').length;return `<div><button type="button" data-warning-item="${index}">${positioned(item)?p.category==='box'?'Box '+number+' · ':'Bauteil '+(index+1)+' · ':'Loser Artikel · '}${p.name} · ${variant(item).sku}</button><a href="${variant(item).url||p.url||catalog.shop}" target="_blank" rel="noopener" aria-label="Artikelseite öffnen">↗</a></div>`}).join('')}</div></div>`).join('')}<br><small>Bestätigung dokumentiert deine Prüfung. Unbekannte Verbinderzahlen bleiben ungeklärt. Planungshilfe · keine Statikprüfung</small>`
  $('notes').onclick=e=>{
    const index=e.target.closest('[data-warning-item]')?.dataset.warningItem
    if(index!==undefined)jumpToItem(Number(index))
  }
  $('notes').onchange=e=>{
    const index=e.target.dataset.review
    if(index===undefined)return
    const warning=warningReviewKey(report.warnings[Number(index)])
    if(!report.warnings[Number(index)])return
    reviewedWarnings=e.target.checked?[...new Set([...reviewedWarnings,warning])]:reviewedWarnings.filter(w=>w!==warning)
    reviewedConfiguration=configurationSignature()
    persist()
  }
  renderTree()
  draw()
  if(solid)viewer?.update(items)
  if(measurementMode||roomMode)updateMeasurementStatus()
}
library()
render()
fit()

function persist(){
  try{localStorage.setItem(key,JSON.stringify({items,architecture,workspace:workspaceRecord(),filename:projectFilename,reviews:reviewedWarnings,reviewedConfiguration}));$('saved').textContent='Im Browser gespeichert'}
  catch{$('saved').textContent='Speichern fehlgeschlagen'}
  render()
}
function commit(next,index=-1,resize=false,nextArchitecture=architecture,nextGroups=null,nextActiveId=activeGroupId,nextRoom={name:roomName,backgroundAssetId}){
  let updatedGroups=nextGroups||groups.map(g=>g.id===nextActiveId?{...g,items:next}:g)
  updatedGroups=updatedGroups.map(group=>{
    const previous=groups.find(g=>g.id===group.id),used=new Set()
    const nextItems=group.items.map(item=>{if(!item.instanceId)return item;if(used.has(item.instanceId))return {...item,instanceId:'item-'+crypto.randomUUID()};used.add(item.instanceId);return item})
    const decorations=(group.decorations||[]).map(d=>{
      if(!d.attachment||nextItems.some(a=>a.instanceId===d.attachment.itemId)||!previous)return d
      return {...d,attachment:undefined,placement:decorationLocalPlacement(previous,d)}
    })
    return {...group,items:nextItems,...(decorations.length?{decorations}:{})}
  })
  next=updatedGroups.find(g=>g.id===nextActiveId)?.items||next
  validateFurnitureGroups(updatedGroups)
  validateRoom({...nextRoom,architecture:nextArchitecture})
  validateArchitecture(nextArchitecture)
  validate(next)
  if(next.some(a=>!positioned(a)))throw Error("Bauteile müssen im Plan platziert oder einer Box zugeordnet sein.")
  history.push({items,architecture,groups,activeGroupId,roomName,backgroundAssetId})
  if(history.length>80)history.shift()
  future=[]
  items=next
  architecture=nextArchitecture
  groups=updatedGroups;activeGroupId=nextActiveId;roomName=nextRoom.name;backgroundAssetId=nextRoom.backgroundAssetId
  selected=index
  persist()
  if(resize&&!solid)fit()
}
function replace(a){commit(items.with(selected,a),selected)}
function travel(from,to){
  if(!from.length)return
  to.push({items,architecture,groups,activeGroupId,roomName,backgroundAssetId})
  const snapshot=from.pop()
  items=snapshot.items
  architecture=snapshot.architecture
  groups=snapshot.groups;activeGroupId=snapshot.activeGroupId;roomName=snapshot.roomName;backgroundAssetId=snapshot.backgroundAssetId
  selected=-1
  persist()
  if(!solid)fit()
}
$('undo').onclick=()=>travel(history,future)
$('redo').onclick=()=>travel(future,history)
$('natural-finish').onclick=()=>{
  const next=items.map(a=>{
    const p=product(a)
    if(!['box','board','base','cover'].includes(p.category))return a
    const v=p.variants.findIndex(v=>v.color==='Fichte Natur')
    return v>=0&&v!==a.v?{...a,v}:a
  })
  if(next.some((a,i)=>a!==items[i]))commit(next,selected)
  $('saved').textContent='Korpusse und Regalbretter: Fichte Natur · Frontfarben beibehalten'
}
$('clear').onclick=()=>{if((items.length||architecture?.features.length)&&confirm('Alle Bauteile und Aufmaßdaten entfernen?'))commit([], -1,true,null,[{id:'main',name:'Möbelgruppe',items:[],placement:defaultPlacement()}],'main',{name:'Raum',backgroundAssetId:null})}
$('sample').onclick=()=>{if(!items.length||confirm('Aktuellen Plan durch Beispiel ersetzen?')){setWorkflow('furniture',false);commit(demo,6,true)}}
$('remove').onclick=()=>{if(selected>=0)commit(items.toSpliced(selected,1))}
function append(a){
  if(!placeable(product(a))){alert('Einsätze und Türen bitte einer Box zuordnen: Box auswählen oder das Teil auf eine Box ziehen.');return}
  const b=bounds(items)
  if(placeable(product(a)))a={...a,x:b.x+b.w,y:a.y??0}
  commit([...items,a],items.length,true)
}
$('duplicate').onclick=()=>append({...items[selected]})
$('library').onclick=e=>{
  const id=e.target.closest('button')?.dataset.id
  if(!id)return
  if(measurementMode)setMeasurementMode(false)
  if(roomMode)setRoomMode(false)
  const a={id,v:0},host=items[selected]
  if(product(a).category==='insert' && host && positioned(host))return acceptDrop(selected,a,null)
  if(rear){rear=false;mode(false)}
  append(a)
}

$('rows').onclick=e=>{
  if(e.target.dataset.row===undefined)return
  selected=items.indexOf(shoppingReport.rows[e.target.dataset.row].item)
  render()
  $('right').scrollTop=0
}
let drag=null,source=null,sourceParent=null
function point(e){
  const r=svg.getBoundingClientRect()
  return {x:(e.clientX-r.left-ox)/scale,y:(oy+r.top-e.clientY)/scale}
}
function blocked(a){
  return items.some((b,i)=>positioned(b)&&i!==drag?.index&&collision(a,b))
}
function candidate(e,a,index,dx,dy){
  const pos=point(e)
  return snap({...a,x:pos.x-dx,y:pos.y-dy},items.filter((_,i)=>i!==index),e.altKey)
}
svg.onpointerdown=e=>{
  if(e.button!==0)return
  const i=Number(e.target.closest('[data-index]')?.dataset.index??-1)
  selected=i
  const a=items[i],p=point(e)
  drag={index:rear?-1:i,x:e.clientX,y:e.clientY,ox,oy,dx:p.x-a?.x,dy:p.y-a?.y}
  svg.setPointerCapture(e.pointerId)
  render()
}
svg.onpointermove=e=>{
  if(!drag)return
  const {index,x,y,dx,dy}=drag
  if(index<0){ox=drag.ox+e.clientX-x;oy=drag.oy+e.clientY-y;draw()}
  else if(Math.hypot(e.clientX-x,e.clientY-y)>3){
    drag.next=candidate(e,items[index],index,dx,dy)
    draw(drag.next)
  }
}
svg.onpointerup=()=>{
  if(drag?.next&&!blocked(drag.next))replace(drag.next)
  drag=null
  draw()
}
svg.onpointercancel=()=>{drag=null;draw()}
function finishDrag(){
  source=null;sourceParent=null
  $('drop-status').hidden=true
  canvas.classList.remove('drop-valid','drop-invalid')
  for(const node of $('project-tree').querySelectorAll('.drop-valid,.drop-invalid'))node.classList.remove('drop-valid','drop-invalid')
  draw()
}
function startDrag(e,entry,origin=null){
  source=entry;sourceParent=origin
  e.dataTransfer.setData('application/x-werkbox-item',entry.id)
  e.dataTransfer.setData('text/plain',entry.id)
  e.dataTransfer.effectAllowed=origin?'move':'copy'
}
$('library').ondragstart=e=>{
  const id=e.target.closest('button')?.dataset.id
  if(id)startDrag(e,{id,v:0})
}
$('library').ondragend=finishDrag
function dropPosition(e){
  const {w,h}=product(source)
  return candidate(e,source,-1,w/2,h/2)
}
function removeContent(host,kind,group){
  if(kind==='cushion')return {...host,cushion:undefined}
  if(kind==='storage')return {...host,storage:host.storage.filter((_,i)=>i!==group)}
  if(kind==='insert')return {...host,insert:undefined}
  return {...host,door:undefined}
}
function dropProposal(index,entry,origin=null){
  const host=items[index],p=host&&product(host)
  const reject=error=>({error})
  if(!host||p.category!=='box')return reject('Auf eine WERKBOX ziehen.')
  if(origin?.index===index)return {next:items}
  let target
  if(product(entry).storageBox){
    const storage=host.storage?.map(g=>({...g}))||[]
    const existing=storage.findIndex(g=>g.id===entry.id&&g.v===entry.v)
    if(existing<0)storage.push({id:entry.id,v:entry.v,count:entry.count||1})
    else storage[existing]={...storage[existing],count:storage[existing].count+(entry.count||1)}
    target={...host,storage}
    const plan=storagePlan(target)
    if(!plan.fits)return reject(plan.warnings[0])
  }else if(canAddDoor(host,entry))target={...host,door:{id:entry.id,v:entry.v}}
  else if(fits(host,entry)){
    if(host.storage?.length)return reject('Aufbewahrungsboxen zuerst im Baum entfernen oder verschieben.')
    if(host.insert&&!isDoor(host.insert))return reject('Diese Box hat bereits einen Einsatz. Den vorhandenen Einsatz zuerst entfernen oder verschieben.')
    try{target=withInsert(host,{id:entry.id,v:entry.v})}catch(error){return reject(error.message)}
  }else return reject('Passung für diese Box nicht belegt.')
  if(origin?.kind==='insert'&&items[origin.index].door)
    return reject('Die Tür zuerst separat verschieben oder entfernen.')
  const next=items.map((item,i)=>i===index?target:origin?.index===i?removeContent(item,origin.kind,origin.group):item)
  return {next}
}
function acceptDrop(index,entry=source,origin=sourceParent){
  if(!entry)return
  const proposal=dropProposal(index,entry,origin)
  if(proposal.error){alert(proposal.error);return false}
  if(proposal.next!==items)commit(proposal.next,index)
  return true
}
function previewDrop(e,index,element){
  if(!source)return
  e.preventDefault()
  const {error}=dropProposal(index,source,sourceParent)
  $('drop-status').hidden=false
  $('drop-status').textContent=error||'Passt in '+product(items[index]).name+' · loslassen zum Einsetzen'
  if(element){element.classList.toggle('drop-valid',!error);element.classList.toggle('drop-invalid',!!error)}
}
function dropTarget(e){return Number(e.target.closest('[data-index]')?.dataset.index??-1)}
svg.ondragenter=e=>{if(source)e.preventDefault()}
svg.ondragover=e=>{
  if(!source)return
  e.preventDefault()
  e.dataTransfer.dropEffect=sourceParent?'move':'copy'
  if(placeable(product(source))&&!rear)draw(dropPosition(e))
  else if(!rear)previewDrop(e,dropTarget(e))
}
svg.ondrop=e=>{
  e.preventDefault()
  if(!source)return
  if(rear){alert('Zum Einsetzen zur Vorderansicht wechseln.');finishDrag();return}
  if(placeable(product(source))){
    const a=dropPosition(e)
    if(!blocked(a))commit([...items,a],items.length)
  }else acceptDrop(dropTarget(e))
  finishDrag()
}
canvas.ondragover=e=>previewDrop(e,viewer?.hitTest(e.clientX,e.clientY)??-1,canvas)
canvas.ondrop=e=>{
  e.preventDefault()
  acceptDrop(viewer?.hitTest(e.clientX,e.clientY)??-1)
  finishDrag()
}
function jumpToItem(index){
  const item=items[index]
  if(!item)return
  selected=index
  if(positioned(item))mode(false)
  render()
  if(positioned(item)){
    const p=product(item),{x,w}=bounds(items)
    scale=Math.max(.005,Math.min(.85,svg.clientWidth/(p.w+160),svg.clientHeight/(visualHeight(item)+160)))
    const center=rear?2*x+w-item.x-p.w/2:item.x+p.w/2
    ox=svg.clientWidth/2-center*scale
    oy=svg.clientHeight/2+(item.y+visualHeight(item)/2)*scale
    draw()
    $('stage').scrollIntoView({block:'nearest'})
  }
  $('right').scrollTop=0
  $('project-tree').querySelector(`[data-tree-index="${index}"]>button`)?.scrollIntoView({block:'nearest'})
}
function renderTree(){
  renderProjectTree($('project-tree'),{
    items,selected,
    onSelect:index=>{selected=index;render();$('right').scrollTop=0},
    onRemove:(index,kind,group)=>commit(items.with(index,removeContent(items[index],kind,group)),index),
    onAdjust:(index,group,delta)=>{
      const host=items[index],entry=host.storage[group]
      const storage=entry.count+delta<1?host.storage.filter((_,i)=>i!==group):host.storage.with(group,{...entry,count:entry.count+delta})
      const next={...host,storage},plan=storagePlan(next)
      if(!plan.fits){alert(plan.warnings[0]);return}
      commit(items.with(index,next),index)
    },
    onDragStart:(e,index,kind,group)=>{
      e.stopPropagation()
      const entry=kind==='storage'?items[index].storage[group]:items[index][kind]
      startDrag(e,{...entry},{index,kind,group})
    },
    onDragEnd:finishDrag,
    onDragOver:(e,index)=>{e.stopPropagation();previewDrop(e,index,e.currentTarget)},
    onDrop:(e,index)=>{e.preventDefault();acceptDrop(index);finishDrag()}
  })
}

function zoom(factor,x=svg.clientWidth/2,y=svg.clientHeight/2){
  const s=Math.max(.005,Math.min(4,scale*factor))
  ox=x+(ox-x)*s/scale
  oy=y+(oy-y)*s/scale
  scale=s
  draw()
}
svg.onwheel=e=>{
  e.preventDefault()
  const r=svg.getBoundingClientRect()
  zoom(e.deltaY<0?1.12:1/1.12,e.clientX-r.left,e.clientY-r.top)
}
$('plus').onclick=()=>zoom(1.25)
$('minus').onclick=()=>zoom(.8)
$('fit').onclick=()=>solid?viewer.view():fit()
$('panels').onclick=()=>{
  const collapsed=document.querySelector('main').classList.toggle('focus')
  $('panels').textContent=collapsed?'Seitenleisten einblenden':'Seitenleisten ausblenden'
  $('panels').setAttribute('aria-expanded',String(!collapsed))
}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
new ResizeObserver(()=>{if(!solid)fit()}).observe(svg)
document.onkeydown=e=>{
  if(e.key==='Escape' && document.querySelector('main.focus'))$('panels').click()
  if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
  if(e.key==='Delete'&&!solid&&!rear)$('remove').click()
  if(e.ctrlKey||e.metaKey){
    const id={z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate'}[e.key.toLowerCase()]
    if(id){e.preventDefault();$(id).click()}
  }
}
function updateViewLabels(){
  $('connection-legend').hidden=!(connectorsVisible&&(solid?backCamera:rear))
  $('hardware-toggle').classList.toggle('active',connectorsVisible)
  $('hardware-toggle').setAttribute('aria-pressed',String(connectorsVisible))
  $('hint').textContent=solid?'Drehen: ziehen · Verschieben: rechts · Tür: anklicken':rear?'Rückansicht · Verbinder schematisch · zum Platzieren zur Vorderansicht wechseln':'Raster 300 × 385 mm · Einsätze auf eine Box ziehen · Alt: freie Position'
  if(roomPhotoURL)$('hint').textContent+=' · Foto nicht maßkalibriert'
}
function mode(on){
  if(surveyMode)setSurveyMode(false)
  if(roomMode)setRoomMode(false)
  if(measurementMode)setMeasurementMode(false)
  solid=on
  $('stage').classList.toggle('solid-view',on)
  canvas.hidden=$('views').hidden=$('render-controls').hidden=!on
  svg.hidden=on
  svg.style.display=on?'none':'block'
  $('edit').hidden=on||rear
  for(const id of ['scale','plus','minus','rear-plan'])$(id).hidden=on
  $('hardware-toggle').hidden=!(on||rear)
  $('flat').classList.toggle('active',!on)
  $('solid').classList.toggle('active',on)
  $('rear-plan').classList.toggle('active',rear)
  $('rear-plan').textContent=rear?'Vorderansicht':'Rückansicht'
  updateViewLabels()
  render()
  if(!on)fit()
}
$('rear-plan').onclick=()=>{rear=!rear;mode(false)}
$('hardware-toggle').onclick=()=>{
  connectorsVisible=!connectorsVisible
  viewer?.showConnections(connectorsVisible)
  updateViewLabels();draw()
}
$('solid').onclick=async()=>{
  $('solid').disabled=true
  try{
    if(!viewer)viewer=(await import('./rendering/preview.js')).preview(canvas)
    mode(true)
    viewer.quality($('render-quality').value)
    viewer.showConnections(connectorsVisible)
    if(roomPhotoURL)await viewer.setBackground(roomPhotoURL)
    if(!environmentLoad){
      $('render-status').textContent='Studiolicht wird lokal geladen …'
      environmentLoad=viewer.setEnvironment(studioEnvironment).then(ready=>{
        $('render-status').textContent=ready?'Lokales Studiolicht bereit':'Generiertes Studiolicht aktiv'
      })
    }
  }catch(error){
    console.error(error);viewer?.dispose();viewer=null;environmentLoad=null;mode(false)
    alert(previewFailure(error).message)
  }finally{$('solid').disabled=false}
}
$('flat').onclick=()=>mode(false)
$('views').onclick=e=>{
  const action=e.target.dataset.mode
  if(action==='projection')e.target.textContent=e.target.textContent==='Orthogonal'?'Perspektive':'Orthogonal'
  if(action){
    if(action!=='projection')backCamera=action==='back'
    viewer.view(action);updateViewLabels()
  }
}
$('render-quality').onchange=e=>viewer?.quality(e.target.value)
$('render-export').onclick=async()=>{
  if(!viewer)return
  const button=$('render-export'),quality=$('render-quality').value
  button.disabled=true
  try{
    await environmentLoad
    viewer.quality('studio')
    let width=+$('render-width').value,height=Math.max(1,Math.round(width*canvas.clientHeight/canvas.clientWidth))
    const factor=Math.min(1,4096/height,Math.sqrt(16000000/(width*height)))
    width=Math.floor(width*factor);height=Math.floor(height*factor)
    const type=$('render-format').value
    let blob
    try{blob=await viewer.exportImage({width,height,type})}
    catch(error){
      if(width<=1024)throw error
      width=Math.floor(width/2);height=Math.floor(height/2)
      blob=await viewer.exportImage({width,height,type})
    }
    const extension=blob.type==='image/webp'?'webp':'png'
    downloadBlob(projectFilename.replace(/\.json$/i,'')+' – '+width+'px.'+extension,blob)
    $('render-status').textContent=width+' × '+height+' Pixel exportiert'
  }catch(error){alert('Bildexport fehlgeschlagen: '+error.message)}
  finally{viewer?.quality(quality);button.disabled=false}
}
let doorPointer=null
canvas.addEventListener('pointerdown',e=>{doorPointer={x:e.clientX,y:e.clientY}})
canvas.addEventListener('pointerup',e=>{
  if(doorPointer&&Math.hypot(e.clientX-doorPointer.x,e.clientY-doorPointer.y)<5&&e.button===0)
    viewer?.toggleDoorAt(e.clientX,e.clientY)
  doorPointer=null
})
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();viewer?.dispose();viewer=null;environmentLoad=null;mode(false)
  $('saved').textContent='3D-Verbindung unterbrochen · 2D weiter verfügbar'
})
window.addEventListener('pagehide',e=>{if(!e.persisted){viewer?.dispose();measurementEditor.dispose();roomPlanner.dispose();for(const url of assetURLs.values())URL.revokeObjectURL(url);if(roomPhotoURL)URL.revokeObjectURL(roomPhotoURL)}})
function downloadBlob(name,blob){
  const link=document.createElement('a')
  link.download=name;link.href=URL.createObjectURL(blob);link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

function download(name,data,type){
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(new Blob([data],{type}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
$('save').onclick=()=>{if(groups.length>1||referencedRoomAssets(roomRecord()).length||roomName!=='Raum'||groups.some(g=>Object.values(g.placement).some(v=>v!==0)||g.name!==projectFilename.replace(/\.json$/i,'')||(g.decorations||[]).length))return saveSpaceFile();download(projectFilename,JSON.stringify(writePlan(items,reviewedWarnings,architecture),null,2),'application/json')}
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  try{
    const file=e.target.files[0]
    if(!file)return
    if(/\.(werkraum|werkprojekt|zip)$/i.test(file.name)){await openSpaceFile(file,true);return}
    const data=JSON.parse(await file.text())
    const loaded=readPlan(data)
    const loadedArchitecture=readArchitecture(data)
    const next=visiblePlan(loaded)
    const removed=loaded.length-next.length
    projectFilename=planFilename(data,file.name)
    const group={id:'main',name:planFilename(data,file.name).replace(/\.json$/i,''),items:next,placement:defaultPlacement()}
    commit(next,-1,true,loadedArchitecture,[group],group.id)
    reviewedWarnings=removed?[]:readReviews(data)
    reviewedConfiguration=configurationSignature()
    persist()
    setWorkflow('furniture',false)
    $('saved').textContent='Geladen: '+file.name+' · '+items.length+' Bauteile'+(removed?' · '+removed+' lose Artikel entfernt':'')
  }catch{alert('Projektdatei ungültig.')}
  finally{e.target.value=''}
}

function list(){
  return shoppingReport.rows.map(({item,count})=>{
    const v=variant(item),p=product(item)
    return [p.name,v.color||'–',v.sku,count,money(v.price),money(v.price*count),v.checked||catalog.source,v.url||p.url||catalog.shop]
  }).concat(shoppingReport.customParts.map(part=>['Sitzpolster nach Maß · '+dimensions(part),'Beige','Sonderteil',1,'Preis offen','Preis offen','nicht im Katalogpreis enthalten','']))
}
$('csv').onclick=()=>{
  const data=[['Produkt','Farbe','Artikelnummer','Menge','Stückpreis','Gesamt','Preisstand','Shop'],...list(),['Summe','','','','',money(shoppingReport.total)]]
  download('shopping-list.csv','\ufeff'+data.map(row=>row.map(field=>'"'+String(field).replaceAll('"','""')+'"').join(';')).join('\r\n'),'text/csv')
}
$('copy').onclick=async()=>{
  const data=list().map(row=>row.join('\t')).join('\n')
  try{await navigator.clipboard.writeText(data);$('copy').textContent='Kopiert';setTimeout(()=>$('copy').textContent='Kopieren',1800)}
  catch{prompt('Einkaufsliste kopieren',data)}
}
function renderShoppingPrint(){
  $('shopping-print').innerHTML=shoppingPrint({name:projectFilename.replace(/\.(json|werkprojekt|werkraum)$/i,''),rows:list(),total:money(shoppingReport.total),source:catalog.source})
}
window.addEventListener('beforeprint',renderShoppingPrint)
$('print').onclick=()=>{renderShoppingPrint();window.print()}


$('room-photo-button').onclick=()=>$('room-photo-file').click()
$('room-photo-file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const request=++photoRequest,url=URL.createObjectURL(file),image=new Image()
  try{
    image.src=url;await image.decode()
    if(request!==photoRequest){URL.revokeObjectURL(url);return}
    if(viewer && !await viewer.setBackground(url))throw Error('Das Bild konnte nicht in 3D geladen werden.')
    const previous=roomPhotoURL;roomPhotoURL=url
    $('room-photo-layer').src=url;$('room-photo-layer').hidden=false
    $('room-photo-clear').hidden=false;$('stage').classList.add('with-photo')
    if(previous)URL.revokeObjectURL(previous)
    backgroundAssetId=await addRoomAsset(file);persist()
    updateViewLabels();draw()
  }catch(error){
    URL.revokeObjectURL(url)
    alert('Raumfoto nicht lesbar. Bitte JPEG, PNG oder WebP wählen. HEIC wird je nach Browser nicht unterstützt.')
  }finally{e.target.value=''}
}
$('room-photo-clear').onclick=async()=>{
  photoRequest++
  if(viewer)await viewer.setBackground(null)
  if(roomPhotoURL&&![...assetURLs.values()].includes(roomPhotoURL))URL.revokeObjectURL(roomPhotoURL)
  backgroundAssetId=null;persist()
  roomPhotoURL=null;$('room-photo-layer').removeAttribute('src');$('room-photo-layer').hidden=true
  $('room-photo-clear').hidden=true;$('stage').classList.remove('with-photo')
  updateViewLabels();draw()
}

async function saveSpaceFile(){
  try{const blob=await encodeRoomFile({kind:'scene',room:roomRecord(),groups,activeGroupId,reviews:reviewedWarnings},roomAssets);downloadBlob(projectFilename.replace(/\.(json|werkprojekt|werkraum)$/i,'')+'.werkprojekt',blob);$('saved').textContent='Gesamtprojekt mit Raum, Bildern und Möbelgruppen gespeichert'}catch(error){alert(error.message)}
}
async function openSpaceFile(file,includeFurniture){
  const data=await decodeRoomFile(file)
  const nextGroups=includeFurniture&&data.kind==='scene'&&data.groups.length?data.groups:groups
  const wanted=includeFurniture&&data.kind==='scene'?data.activeGroupId:activeGroupId
  const id=nextGroups.some(g=>g.id===wanted)?wanted:nextGroups[0].id
  projectFilename=planFilename(null,file.name.replace(/\.(werkraum|werkprojekt|zip)$/i,''))
  await adoptRoomAssets(data.assets)
  commit(nextGroups.find(g=>g.id===id).items,-1,true,data.room.architecture,nextGroups,id,{name:data.room.name,backgroundAssetId:data.room.backgroundAssetId||null})
  if(includeFurniture&&data.kind==='scene'){reviewedWarnings=data.reviews;reviewedConfiguration=configurationSignature();persist()}
  projectFilename=planFilename(null,file.name.replace(/\.(werkraum|werkprojekt|zip)$/i,''))
  setWorkflow(includeFurniture&&data.kind==='scene'?'furniture':'room',false)
  setRoomMode(true)
  $('file-tools').open=false
  $('saved').textContent=includeFurniture&&data.kind==='scene'?'Gesamtprojekt geladen':'Raum geladen · Möbelgruppen erhalten'
}
$('room-open').onclick=()=>$('room-file').click()
$('room-file').onchange=async e=>{try{const file=e.target.files[0];if(file)await openSpaceFile(file,false)}catch(error){alert(error.message)}finally{e.target.value=''}}
$('room-save').onclick=async()=>{try{downloadBlob(planFilename({name:roomName}).replace(/\.json$/i,'')+'.werkraum',await encodeRoomFile({kind:'room',room:roomRecord()},roomAssets));$('saved').textContent='Raum mit Bildern gespeichert · Möbel nicht enthalten'}catch(error){alert(error.message)}}
$('space-save').onclick=saveSpaceFile
$('furniture-save').onclick=()=>{
  const group=groups.find(g=>g.id===activeGroupId)
  download(planFilename({name:group.name}),JSON.stringify(writeFurniture(group.items,group.name,group.decorations||[]),null,2),'application/json')
}
$('furniture-open').onclick=()=>$('furniture-file').click()
$('furniture-file').onchange=async e=>{
  try{
    const files=[...e.target.files]
    if(!files.length)return
    const additions=[]
    let next=groups.length===1&&!groups[0].items.length?[]:groups
    for(const file of files){
      if(file.size>2*1024*1024)throw Error('Möbeldateien dürfen maximal 2 MB groß sein.')
      const data=JSON.parse(await file.text()),normalized=writeFurniture(readPlan(data),typeof data.name==='string'?data.name:file.name.replace(/\.json$/i,''),data.decorations||[])
      const x=next.length?Math.round((Math.max(...next.map(g=>furnitureGroupBounds(g).right))+100)/100)*100:0
      const group={id:'group-'+crypto.randomUUID(),name:normalized.name.slice(0,120),items:normalized.items,decorations:normalized.decorations||[],roomId:activeSurveyRoomId||architecture?.rooms?.[0]?.id,placement:{...defaultPlacement(),x}}
      additions.push(group);next=[...next,group]
    }
    const active=additions[0]
    commit(active.items,-1,true,architecture,next,active.id)
    setWorkflow('furniture',false)
    setRoomMode(true)
    $('file-tools').open=false
    $('saved').textContent=additions.length+' Möbelgruppe(n) hinzugefügt · Raum erhalten'
  }catch(error){alert(error.message)}finally{e.target.value=''}
}

function setSurveyMode(on){
  if(on)setMeasurementMode(true)
  surveyMode=on;document.body.classList.toggle('surveying',on);$('field-survey-fields').hidden=!on
  measurementEditor.setExternalSelection(on?(id,key)=>fieldSurvey.focus(id,key):null)
  if(on)fieldSurvey.update({architecture,projectName:roomName,groups:activeWorkflow==='room'?[]:groups})
}
function startFieldSurvey(){
  if(!architecture?.rooms?.length){
    const id='room-'+crypto.randomUUID(),next=architecture?.features.length?prepareFieldSurvey(architecture,roomName,id):createFieldRoom(architecture,roomName,id)
    activeSurveyRoomId=next.rooms[0].id
    const nextGroups=groups.map(g=>g.roomId?g:{...g,roomId:activeSurveyRoomId})
    commit(items,selected,false,next,nextGroups)
  }
  activeSurveyRoomId=activeSurveyRoomId||architecture.rooms[0].id
  setSurveyMode(true);fieldSurvey.selectRoom(activeSurveyRoomId)
}
function editSurvey(action){
  if(action.type==='selectRoom'){activeSurveyRoomId=action.roomId;return}
  if(action.type==='addRoom'){
    const next=createFieldRoom(architecture,action.name,'room-'+crypto.randomUUID())
    activeSurveyRoomId=next.rooms.at(-1).id
    commit(items,selected,false,next);fieldSurvey.selectRoom(activeSurveyRoomId);return
  }
  if(action.type==='addFeature'){
    if(!architecture?.rooms?.length)startFieldSurvey()
    const room=architecture.rooms.find(r=>r.id===activeSurveyRoomId)||architecture.rooms[0],host=architecture.features.find(f=>f.id===action.hostId)||architecture.features.find(f=>f.id===room.wallIds[0])
    const template=architecturalTemplates[action.kind]
    if(!template)throw Error('Unbekannte Vorlage.')
    const feature={id:'feature-'+crypto.randomUUID(),kind:action.kind,roomId:room.id,measurements:{...template.defaults},placement:{...defaultPlacement(),x:['water','drain','socket','connection','roof','slope','knee','sloped-wall','dormer'].includes(action.kind)?0:400,y:['water','drain','socket','connection','roof','slope','knee','sloped-wall','dormer'].includes(action.kind)?0:400},...(host?{attachment:{hostId:host.id,surface:action.kind==='roof-window'&&host.kind==='roof'?'roof-left':action.kind==='beam'&&host.kind==='slope'?'ceiling':'wall'}}:{})}
    if(host&&feature.measurements.T!==undefined)feature.measurementState={T:{status:'derived',from:{featureId:host.id,key:'T'},estimate:feature.measurements.T}}
    const next=prepareFieldSurvey({...architecture,features:[...architecture.features,feature]},roomName,room.id)
    next.survey={...next.survey,revision:next.survey.revision+1}
    commit(items,selected,false,next);setSurveyMode(true);fieldSurvey.selectRoom(room.id);return
  }
  let next={...architecture}
  if(action.type==='name'||action.type==='notes'){
    if(action.type==='name'&&(!action.name.trim()||action.name.length>120))throw Error('Bitte einen Raumnamen mit höchstens 120 Zeichen angeben.')
    next.rooms=next.rooms.map(r=>r.id===action.roomId?{...r,[action.type==='name'?'name':'notes']:action.type==='name'?action.name:action.notes.slice(0,2000)}:r)
  }else if(action.type==='attach'){
    next.features=next.features.map(f=>f.id===action.featureId?{...f,attachment:action.hostId?{hostId:action.hostId,surface:action.surface}:undefined}:f)
    next=prepareFieldSurvey(next,roomName,action.roomId)
  }else{
    const record=surveyMeasurements(architecture,action.roomId,true).find(r=>r.id===action.id)
    if(!record)throw Error('Maß nicht gefunden.')
    if(action.value!==null&&action.type!=='reset'&&(!Number.isInteger(action.value)||Math.abs(action.value)>50000))throw Error('Bitte ganze Millimeter eingeben (maximal 50.000 mm).')
    if(record.optional){next.rooms=next.rooms.map(r=>r.id===action.roomId?{...r,checks:{...r.checks,[record.key]:action.value}}:r)}
    else next.features=next.features.map(f=>{
      if(f.id!==record.featureId)return f
      const previous=f.measurementState?.[record.key]||{},reset=action.type==='reset'||action.value===null,value=reset?previous.estimate??record.estimate??record.value:action.value,status=action.actual&&!reset?'measured':'estimated'
      const state={...previous,status,estimate:status==='estimated'?value:previous.estimate??record.value,...(status==='measured'?{measuredAt:new Date().toISOString()}:{} )}
      if(record.placementKey)return {...f,placement:{...(f.placement||defaultPlacement()),[record.placementKey]:value},measurementState:{...f.measurementState,[record.key]:state}}
      return {...f,measurements:{...f.measurements,[record.key]:value},measurementState:{...f.measurementState,[record.key]:state}}
    })
  }
  next.survey={...next.survey,revision:(next.survey?.revision||1)+1}
  commit(items,selected,false,next)
}
function editDecoration(action){
  if(action.type==='group'){editRoom({type:'select',id:action.id});return}
  const group=groups.find(g=>g.id===activeGroupId)
  if(!group)throw Error('Bitte eine Möbelgruppe laden.')
  let nextItems=group.items,next=(group.decorations||[]).slice(),selectedDecoration
  if(action.type==='add'){
    const template=decorationTemplates[action.decorationType]
    const decoration={id:'deco-'+crypto.randomUUID(),type:action.decorationType,name:template.label,parameters:{...template.defaults},placement:{x:50,y:0,z:50,rotation:0}}
    if(action.anchor!=='free'){
      const [index,surface]=action.anchor.split(':'),host=group.items[Number(index)]
      if(!host)throw Error('Bezugsbauteil fehlt.')
      const itemId=host.instanceId||'item-'+crypto.randomUUID()
      nextItems=group.items.with(Number(index),{...host,instanceId:itemId})
      decoration.attachment={itemId,surface}
      if(surface==='inside'){
        const p=product(host)
        decoration.parameters.W=Math.min(decoration.parameters.W,p.w-60)
        decoration.parameters.H=Math.min(decoration.parameters.H,host.insert?120:p.h-70)
        decoration.parameters.D=Math.min(decoration.parameters.D,p.d-50)
        decoration.placement={x:25,y:25,z:p.d-decoration.parameters.D-12,rotation:0}
      }else decoration.placement={x:Math.max(0,Math.round((product(host).w-decoration.parameters.W)/2)),y:0,z:Math.max(0,product(host).d-decoration.parameters.D-10),rotation:0}
    }
    next.push(decoration);selectedDecoration=decoration.id
  }
  if(action.type==='update')next=next.map(d=>d.id===action.id?{...d,...action.patch}:d)
  if(action.type==='remove')next=next.filter(d=>d.id!==action.id)
  if(action.type==='copy'){const original=next.find(d=>d.id===action.id);if(original){const copy={...original,id:'deco-'+crypto.randomUUID(),placement:{...original.placement,x:original.placement.x+40}};next.push(copy);selectedDecoration=copy.id}}
  if(action.type==='detach')next=next.map(d=>d.id===action.id?{...d,placement:decorationLocalPlacement(group,d),attachment:undefined}:d)
  validateDecorations(next)
  const nextGroups=groups.map(g=>g.id===group.id?{...g,items:nextItems,decorations:next}:g)
  commit(nextItems,selected,false,architecture,nextGroups)
  return selectedDecoration
}
function setWorkflow(stage,activate=true){
  if(!['room','furniture','decoration'].includes(stage))return
  mode(false)
  activeWorkflow=stage
  document.body.dataset.workflow=stage
  $('room-library').hidden=stage!=='room';$('decoration-library').hidden=stage!=='decoration';$('decoration-fields').hidden=stage!=='decoration'
  for(const key of ['room','furniture','decoration']){$('workflow-'+key).classList.toggle('active',key===stage);if(key===stage)$('workflow-'+key).setAttribute('aria-current','step');else $('workflow-'+key).removeAttribute('aria-current')}
  if(activate){if(stage==='room')startFieldSurvey();else if(stage==='furniture')setRoomMode(true);else setRoomMode(true)}
  refreshRoomPlanner();updateWorkspaceChrome()
}
for(const [stage,type] of [['room','OPEN_ROOM'],['furniture','PLACE_GROUPS'],['decoration','OPEN_DECORATION']])$('workflow-'+stage).onclick=()=>navigate({type})
$('room-library').innerHTML='<section><h2>Raumplanung</h2><p>Erst die Umgebung erfassen. Möbel werden hier ausgeblendet.</p><button id="room-survey-start">Räume & Aufmaß</button><button id="room-overview-start">Raumüberblick</button><h3>Bauteile hinzufügen</h3></section><div class="room-feature-library">'+Object.entries(architecturalTemplates).filter(([kind])=>!['room','floor'].includes(kind)).map(([kind,t])=>`<button data-room-feature="${kind}">${t.label}</button>`).join('')+'</div>'
$('room-survey-start').onclick=startFieldSurvey;$('room-overview-start').onclick=()=>setRoomMode(true)
$('room-library').onclick=e=>{const kind=e.target.closest('[data-room-feature]')?.dataset.roomFeature;if(kind)editSurvey({type:'addFeature',kind})}
setWorkflow(activeWorkflow,false)
if(activeWorkflow==='room')setSurveyMode(true)

function currentNavigation(){return {section:activeWorkflow==='furniture'?'builder':activeWorkflow,view:surveyMode?'survey':measurementMode?'measure':roomMode?'space':'builder',builderView:solid?'3d':rear?'rear':'2d'}}
function updateWorkspaceChrome(){
  const expanded=activeWorkflow!=='furniture'||roomMode||measurementMode||surveyMode
  $('workflow-steps').hidden=!expanded
  document.body.classList.toggle('optional-workspace',expanded)
}
function navigate(event){
  const state=transitionNavigation(currentNavigation(),event)
  setWorkflow(state.section==='builder'?'furniture':state.section,false)
  if(state.view==='space')setRoomMode(true)
  else if(state.view==='survey')startFieldSurvey()
  else if(state.view==='measure')setMeasurementMode(true)
  else if(state.builderView==='3d')$('solid').click()
  else if(state.builderView==='rear'){rear=true;mode(false)}
  $('workspace-tools').open=false
  updateWorkspaceChrome()
}
$('open-room-addon').onclick=()=>navigate({type:'OPEN_ROOM'})
$('open-survey-addon').onclick=()=>navigate({type:'OPEN_SURVEY'})
$('open-decoration-addon').onclick=()=>navigate({type:'OPEN_DECORATION'})
$('return-builder').onclick=()=>navigate({type:'RETURN_BUILDER'})
updateWorkspaceChrome()
