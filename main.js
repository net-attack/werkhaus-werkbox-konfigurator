import {storagePlan,maxStorage} from './storage.js'
import {renderProjectTree} from './project-tree.js'
import studioEnvironment from './assets/environments/studio_small_03_1k.hdr?url'
import {readPlan,planFilename,readReviews,writePlan,visiblePlan} from './projects.js'
import offers from './offers.json'
import catalog from './catalog.json'
import {products,product,variant,positioned,placeable,validate,right,bounds,snap,collision,analyze,fits,canAddDoor,isDoor,withInsert,hasDimensions,canConfigure,visualHeight,visualTop} from './model.js'
import {face,illustration,connectionMarkers,thumbnail} from './panels.js'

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
let items=[],selected=-1,history=[],future=[],report,viewer,solid=false,rear=false
let connectorsVisible=true,backCamera=false,environmentLoad=null,roomPhotoURL=null,photoRequest=0
const key='werkbox-plan-v1'
let projectFilename='projekt.json'
let reviewedWarnings=[],reviewedConfiguration=''
let removedLooseCount=0
try{
  const saved=JSON.parse(localStorage.getItem(key)||'null')
  if(saved){
    items=readPlan(saved.items)
    if(saved.reviewedConfiguration===JSON.stringify(items)){
      reviewedWarnings=readReviews({format:"werkbox-project",version:1,reviews:saved.reviews})
      reviewedConfiguration=saved.reviewedConfiguration
    }
    if(typeof saved.filename==='string')projectFilename=planFilename(null,saved.filename)
  }else{
    // Recover the active plan from the former project panel once.
    const previous=JSON.parse(localStorage.getItem('werkbox-room-projects-v1')||'null')
    const active=previous?.projects?.find(p=>p.id===previous.active)
    items=readPlan(active||JSON.parse(localStorage.getItem('local-shelf-v1')||'[]'))
    localStorage.setItem(key,JSON.stringify({items,filename:projectFilename,reviews:reviewedWarnings,reviewedConfiguration}))
  }
}catch{$('saved').textContent='Speicher nicht lesbar'}
const visibleItems=visiblePlan(items)
removedLooseCount=items.length-visibleItems.length
if(removedLooseCount){
  items=visibleItems
  reviewedWarnings=[]
  reviewedConfiguration=''
  try{localStorage.setItem(key,JSON.stringify({items,filename:projectFilename}));$('saved').textContent=removedLooseCount+' lose Artikel entfernt'}catch{}
}
const svg=$('drawing'),canvas=document.querySelector('canvas')
let scale=.6,ox=0,oy=0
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
  const X=ox+x*scale,Y=oy-h*scale,R=X+w*scale
  svg.innerHTML=`<defs><pattern id="grid" width="${300*scale}" height="${385*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse">
  <path d="M0 ${385*scale}V0H${300*scale}" fill="none" stroke="#cdd6ce" stroke-width="2"/></pattern>
  <pattern id="dots" width="${60*scale}" height="${77*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#cbd2ca"/></pattern></defs>
  <rect width="100%" height="100%" fill="url(#dots)"/><rect width="100%" height="100%" fill="url(#grid)"/>
  <path d="M0 ${oy}h${svg.clientWidth}" stroke="#84968d"/>
  ${items.map((a,i)=>positioned(a)?shape(a,i,i===selected?'#108969':'none'):'').join('')}
  ${w?`<path d="M${X} ${Y-22}v-12v6H${R}v6v-12 M${X-22} ${Y}h-12h6V${oy}h6h-12" stroke="#556a60" fill="none"/>
  <g text-anchor="middle" fill="#314c42"><text x="${(X+R)/2}" y="${Y-36}">${w} mm</text><text transform="translate(${X-36} ${(oy+Y)/2}) rotate(-90)">${h} mm</text></g>`:''}
  ${ghost?shape(ghost,-1,blocked(ghost)?'#cc4737':'#14ba72'):''}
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
  report=analyze(items)
  if(reviewedConfiguration!==JSON.stringify(items))reviewedWarnings=[]
  reviewedWarnings=reviewedWarnings.filter(w=>report.warnings.includes(w))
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
  $('rows').innerHTML=report.rows.map(({item,count,automatic},i)=>{
    const p=product(item),v=variant(item)
    return `<div class="row"><a href="${v.url||p.url||catalog.shop}" target="_blank" rel="noopener">${p.name} ↗</a>
    <br><small>${v.color||'–'} · ${v.sku} · ${v.checked||'PDF 2024'}${automatic?' · automatisch':''}</small>
    <div class="line"><span>${count} × ${money(v.price)}</span><b>${money(count*v.price)}</b>
    ${items.includes(item)?`<button data-row="${i}" title="Auswählen">⌖</button>`:''}</div></div>`
  }).join('')||'<small>Noch keine Artikel</small>'
  for(const part of report.customParts)$('rows').insertAdjacentHTML('beforeend',`<div class="row"><b>Sitzpolster nach Maß</b><br><small>${dimensions(part)} · Sitzhöhe ${part.seatHeight} mm · kein Katalogartikel</small><br>Preis offen, separat beschaffen</div>`)
  $('total').innerHTML='<div>Gesamtpreis *<small>PDF 2024 / Shopstand je Artikel</small></div><span>'+money(report.total)+'</span>'+(report.customParts.length?'<small>Zuzüglich Sitzpolster · Preis offen</small>':'')
  $('prices').textContent='* Preise je Artikel datiert. Im Shop prüfen.'
  const {long,short,spacer}=report.need
  $('notes').innerHTML=`<h2>Verbindungen</h2>Lang ${long} · Kurz ${short} · Abstandhalter ${spacer}
    ${report.warnings.length?`<p><small>${report.warnings.length-reviewedWarnings.length} offen · ${reviewedWarnings.length} geprüft. Hinweise einzeln vor Ort bzw. anhand der Anleitung prüfen. Änderungen am Projekt setzen die Bestätigungen zurück.</small></p>`:''}
    ${report.warningDetails.map(({message:w,items:indices},i)=>`<div class="connection-review ${reviewedWarnings.includes(w)?'reviewed':''}"><label><input type="checkbox" data-review="${i}" ${reviewedWarnings.includes(w)?'checked':''}><span>${w}<small>${reviewedWarnings.includes(w)?'Geprüft und akzeptiert':'Noch prüfen · zum Akzeptieren markieren'}</small></span></label><div class="warning-parts">${indices.map(index=>{const item=items[index],p=product(item),number=items.slice(0,index+1).filter(a=>positioned(a)&&product(a).category==='box').length;return `<div><button type="button" data-warning-item="${index}">${positioned(item)?p.category==='box'?'Box '+number+' · ':'Bauteil '+(index+1)+' · ':'Loser Artikel · '}${p.name} · ${variant(item).sku}</button><a href="${variant(item).url||p.url||catalog.shop}" target="_blank" rel="noopener" aria-label="Artikelseite öffnen">↗</a></div>`}).join('')}</div></div>`).join('')}<br><small>Bestätigung dokumentiert deine Prüfung. Unbekannte Verbinderzahlen bleiben ungeklärt. Planungshilfe · keine Statikprüfung</small>`
  $('notes').onclick=e=>{
    const index=e.target.closest('[data-warning-item]')?.dataset.warningItem
    if(index!==undefined)jumpToItem(Number(index))
  }
  $('notes').onchange=e=>{
    const index=e.target.dataset.review
    if(index===undefined)return
    const warning=report.warnings[Number(index)]
    if(!warning)return
    reviewedWarnings=e.target.checked?[...new Set([...reviewedWarnings,warning])]:reviewedWarnings.filter(w=>w!==warning)
    reviewedConfiguration=JSON.stringify(items)
    persist()
  }
  renderTree()
  draw()
  if(solid)viewer?.update(items)
}
library()
render()
fit()

function persist(){
  try{localStorage.setItem(key,JSON.stringify({items,filename:projectFilename,reviews:reviewedWarnings,reviewedConfiguration}));$('saved').textContent='Im Browser gespeichert'}
  catch{$('saved').textContent='Speichern fehlgeschlagen'}
  render()
}
function commit(next,index=-1,resize=false){
  validate(next)
  if(next.some(a=>!positioned(a)))throw Error("Bauteile müssen im Plan platziert oder einer Box zugeordnet sein.")
  history.push(items)
  if(history.length>80)history.shift()
  future=[]
  items=next
  selected=index
  persist()
  if(resize&&!solid)fit()
}
function replace(a){commit(items.with(selected,a),selected)}
function travel(from,to){
  if(!from.length)return
  to.push(items)
  items=from.pop()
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
$('clear').onclick=()=>{if(items.length&&confirm('Alle Bauteile entfernen?'))commit([], -1,true)}
$('sample').onclick=()=>{if(!items.length||confirm('Aktuellen Plan durch Beispiel ersetzen?'))commit(demo,6,true)}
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
  const a={id,v:0},host=items[selected]
  if(product(a).category==='insert' && host && positioned(host))return acceptDrop(selected,a,null)
  if(rear){rear=false;mode(false)}
  append(a)
}

$('rows').onclick=e=>{
  if(e.target.dataset.row===undefined)return
  selected=items.indexOf(report.rows[e.target.dataset.row].item)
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
svg.ondragover=e=>{
  if(!source)return
  e.preventDefault()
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
    if(!viewer)viewer=(await import('./preview.js')).preview(canvas)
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
    alert('3D benötigt WebGL 2. Die 2D-Planung funktioniert weiterhin.')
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
window.addEventListener('pagehide',e=>{if(!e.persisted){viewer?.dispose();if(roomPhotoURL)URL.revokeObjectURL(roomPhotoURL)}})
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
$('save').onclick=()=>download(projectFilename,JSON.stringify(writePlan(items,reviewedWarnings),null,2),'application/json')
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  try{
    const file=e.target.files[0]
    if(!file)return
    const data=JSON.parse(await file.text())
    const loaded=readPlan(data)
    const next=visiblePlan(loaded)
    const removed=loaded.length-next.length
    projectFilename=planFilename(data,file.name)
    commit(next,-1,true)
    reviewedWarnings=removed?[]:readReviews(data)
    reviewedConfiguration=JSON.stringify(items)
    persist()
    $('saved').textContent='Geladen: '+file.name+' · '+items.length+' Bauteile'+(removed?' · '+removed+' lose Artikel entfernt':'')
  }catch{alert('Projektdatei ungültig.')}
  finally{e.target.value=''}
}

function list(){
  return report.rows.map(({item,count})=>{
    const v=variant(item),p=product(item)
    return [p.name,v.color||'–',v.sku,count,money(v.price),money(v.price*count),v.checked||'PDF 2024',v.url||p.url||catalog.shop]
  }).concat(report.customParts.map(part=>['Sitzpolster nach Maß · '+dimensions(part),'Beige','Sonderteil',1,'Preis offen','Preis offen','nicht im Katalogpreis enthalten','']))
}
$('csv').onclick=()=>{
  const data=[['Produkt','Farbe','Artikelnummer','Menge','Stückpreis','Gesamt','Preisstand','Shop'],...list(),['Summe','','','','',money(report.total)]]
  download('shopping-list.csv','\ufeff'+data.map(row=>row.map(field=>'"'+String(field).replaceAll('"','""')+'"').join(';')).join('\r\n'),'text/csv')
}
$('copy').onclick=async()=>{
  const data=list().map(row=>row.join('\t')).join('\n')
  try{await navigator.clipboard.writeText(data);$('copy').textContent='Kopiert';setTimeout(()=>$('copy').textContent='Kopieren',1800)}
  catch{prompt('Einkaufsliste kopieren',data)}
}
$('print').onclick=()=>window.print()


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
    updateViewLabels();draw()
  }catch(error){
    URL.revokeObjectURL(url)
    alert('Raumfoto nicht lesbar. Bitte JPEG, PNG oder WebP wählen. HEIC wird je nach Browser nicht unterstützt.')
  }finally{e.target.value=''}
}
$('room-photo-clear').onclick=async()=>{
  photoRequest++
  if(viewer)await viewer.setBackground(null)
  if(roomPhotoURL)URL.revokeObjectURL(roomPhotoURL)
  roomPhotoURL=null;$('room-photo-layer').removeAttribute('src');$('room-photo-layer').hidden=true
  $('room-photo-clear').hidden=true;$('stage').classList.remove('with-photo')
  updateViewLabels();draw()
}
