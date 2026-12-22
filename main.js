import offers from './offers.json'
import catalog from './catalog.json'
import {products,product,variant,positioned,placeable,validate,right,bounds,snap,collision,analyze,fits} from './model.js'
import {face,color} from './panels.js'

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
demo[0].insert={id:'wb8523',v:1}
demo[2].insert={id:'wb8572',v:3}
demo[4].insert={id:'wb8563',v:0}
demo[5].v=1
demo[6].insert={id:'wb8572',v:0}
let items=[],selected=-1,history=[],future=[],report,viewer,solid=false
const key='local-shelf-v1'
try{
  items=validate(JSON.parse(localStorage.getItem(key)||'[]'))
}catch{$('saved').textContent='Speicher nicht lesbar'}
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
  const {w,h,x}=bounds(items)
  const shape=(a,i,stroke)=>`<g data-index="${i}" transform="translate(${ox+a.x*scale} ${oy-a.y*scale}) scale(${scale} ${-scale})">
    ${face(a)}<rect width="${product(a).w}" height="${product(a).h}" fill="transparent" stroke="${stroke}" stroke-width="${3/scale}"/></g>`
  const X=ox+x*scale,Y=oy-h*scale,R=X+w*scale
  svg.innerHTML=`<defs><pattern id="grid" width="${300*scale}" height="${385*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse">
  <path d="M0 ${385*scale}V0H${300*scale}" fill="none" stroke="#cdd6ce" stroke-width="2"/></pattern>
  <pattern id="dots" width="${60*scale}" height="${77*scale}" x="${ox}" y="${oy}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#cbd2ca"/></pattern></defs>
  <rect width="100%" height="100%" fill="url(#dots)"/><rect width="100%" height="100%" fill="url(#grid)"/>
  <path d="M0 ${oy}h${svg.clientWidth}" stroke="#84968d"/>
  ${items.map((a,i)=>positioned(a)?shape(a,i,i===selected?'#108969':'none'):'').join('')}
  ${w?`<path d="M${X} ${Y-22}v-12v6H${R}v6v-12 M${X-22} ${Y}h-12h6V${oy}h6h-12" stroke="#556a60" fill="none"/>
  <g text-anchor="middle" fill="#314c42"><text x="${(X+R)/2}" y="${Y-36}">${w} mm</text><text transform="translate(${X-36} ${(oy+Y)/2}) rotate(-90)">${h} mm</text></g>`:''}
  ${ghost?shape(ghost,-1,blocked(ghost)?'#cc4737':'#14ba72'):''}`
  $('scale').textContent=Math.round(scale*100)+' %'
  $('empty').hidden=!!w||!!ghost
  $('empty').innerHTML=solid?'<b>Keine Bauteile in der Vorschau</b><br>Beispiel laden oder in 2D Bauteile hinzufügen':'<b>Dein Regal beginnt hier</b><br>Bauteil anklicken oder hierher ziehen'
}
function thumbnail(a){
  const {w,h,d}=product(a),dx=d*.35,dy=d*.21
  return `<svg viewBox="-4 -4 ${w+dx+8} ${h+dy+8}">
    <path d="M0 ${dy}L${dx} 0H${w+dx}L${w} ${dy}Z" fill="${color(a)}"/>
    <path d="M${w} ${dy}l${dx} ${-dy}v${h}l${-dx} ${dy}Z" fill="${color(a)}" style="filter:brightness(.64)"/>
    <g transform="translate(0 ${h+dy}) scale(1 -1)">${face(a)}</g></svg>`
}
function library(){
  $('library').innerHTML=Object.entries(categories).map(([id,title])=>{
    if($('category').value && $('category').value!==id)return ''
    const tiles=catalog.products.filter(p=>p.category===id && (p.name+' '+p.variants.map(v=>v.sku+' '+v.color).join(' ')).toLowerCase().includes($('query').value.toLowerCase())).map(p=>{
      const a={id:p.id,v:0}
      return `<button class="tile" data-id="${p.id}" draggable="${!!placeable(p)}">
      ${placeable(p)?thumbnail(a):'<span>＋</span>'}
      <span>${p.name}<small>${dimensions(p)}</small><b>${money(variant(a).price)} *</b></span></button>`
    })
    return tiles.length?`<h3>${title}</h3>`+tiles.join(''):''
  }).join('') || 'Keine Treffer'
}
$('category').innerHTML='<option value="">Alle Kategorien</option>'+Object.entries(categories).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')
$('query').oninput=$('category').onchange=library

function options(a,id){
  return `<select id="${id}" aria-label="Variante">${product(a).variants.map((v,i)=>`<option value="${i}" ${a.v===i?'selected':''}>${v.color||v.sku} · ${money(v.price)}</option>`).join('')}</select>`
}
function render(){
  report=analyze(items)
  const a=items[selected],p=a&&product(a)
  $('size').textContent='B × H × T   '+dimensions(report)
  $('undo').disabled=!history.length
  $('redo').disabled=!future.length
  $('remove').disabled=$('duplicate').disabled=!a
  $('properties').innerHTML='<h2>Auswahl</h2>'+(a?`
    <div class="line"><strong>${p.name}</strong><small>${variant(a).sku}</small></div>
    <small>${dimensions(p)}</small>
    ${options(a,'variant')}
    ${p.category==='box'?`<label>Einsatz<select id="insert"><option value="">Ohne Einsatz</option>
    ${catalog.products.filter(q=>q.fits?.includes(a.id)).map(q=>`<option value="${q.id}" ${a.insert?.id===q.id?'selected':''}>${q.name}</option>`).join('')}</select></label>
    ${a.insert?options(a.insert,'finish'):''}`:''}`:'<small>Bauteil im Plan auswählen</small>')
  if(a){
    $('variant').onchange=e=>replace({...a,v:+e.target.value})
    if($('insert'))$('insert').onchange=e=>replace({...a,insert:e.target.value?{id:e.target.value,v:0}:undefined})
    if($('finish'))$('finish').onchange=e=>replace({...a,insert:{...a.insert,v:+e.target.value}})
  }
  $('rows').innerHTML=report.rows.map(({item,count,automatic},i)=>{
    const p=product(item),v=variant(item)
    return `<div class="row"><a href="${v.url||p.url||catalog.shop}" target="_blank" rel="noopener">${p.name} ↗</a>
    <br><small>${v.color||'–'} · ${v.sku} · ${v.checked||'PDF 2024'}${automatic?' · automatisch':''}</small>
    <div class="line"><span>${count} × ${money(v.price)}</span><b>${money(count*v.price)}</b>
    ${items.includes(item)?`<button data-row="${i}" title="Auswählen">⌖</button>`:''}</div></div>`
  }).join('')||'<small>Noch keine Artikel</small>'
  $('total').innerHTML='<div>Gesamtpreis *<small>PDF 2024 / Shopstand je Artikel</small></div><span>'+money(report.total)+'</span>'
  $('prices').textContent='* Preise je Artikel datiert. Im Shop prüfen.'
  const {long,short,spacer}=report.need
  $('notes').innerHTML=`<h2>Verbindungen</h2>Lang ${long} · Kurz ${short} · Abstandhalter ${spacer}
    ${report.warnings.map(w=>'<p>'+w+'</p>').join('')}<br><small>Planungshilfe · keine Statikprüfung</small>`
  draw()
  if(solid)viewer?.update(items)
}
library()
render()
fit()

function persist(){
  try{localStorage.setItem(key,JSON.stringify(items));$('saved').textContent='Lokal gespeichert'}
  catch{$('saved').textContent='Speichern fehlgeschlagen'}
  render()
}
function commit(next,index=-1,resize=false){
  validate(next)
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
$('clear').onclick=()=>{if(items.length&&confirm('Alle Bauteile entfernen?'))commit([], -1,true)}
$('sample').onclick=()=>{if(!items.length||confirm('Aktuellen Plan durch Beispiel ersetzen?'))commit(demo,6,true)}
$('remove').onclick=()=>{if(selected>=0)commit(items.toSpliced(selected,1))}
function append(a){
  const b=bounds(items)
  if(placeable(product(a)))a={...a,x:b.x+b.w,y:a.y??0}
  commit([...items,a],items.length,true)
}
$('duplicate').onclick=()=>append({...items[selected]})
$('library').onclick=e=>{
  const id=e.target.closest('button')?.dataset.id
  if(!id)return
  const a={id,v:0},host=items[selected]
  if(product(a).category==='insert' && host && positioned(host)){
    if(fits(host,a))return replace({...host,insert:a})
    alert('Passung nicht bestätigt. Für einen losen Artikel zuerst ins leere Raster klicken.')
    return
  }
  append(a)
}
$('rows').onclick=e=>{
  if(e.target.dataset.row===undefined)return
  selected=items.indexOf(report.rows[e.target.dataset.row].item)
  render()
  $('right').scrollTop=0
}
let drag=null,source=null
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
  drag={index:i,x:e.clientX,y:e.clientY,ox,oy,dx:p.x-a?.x,dy:p.y-a?.y}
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
$('library').ondragstart=e=>{
  source={id:e.target.closest('button').dataset.id,v:0}
  e.dataTransfer.setData('text/plain',source.id)
  e.dataTransfer.effectAllowed='copy'
}
$('library').ondragend=()=>{source=null;draw()}
function dropPosition(e){
  const {w,h}=product(source)
  return candidate(e,source,-1,w/2,h/2)
}
svg.ondragover=e=>{if(source){e.preventDefault();draw(dropPosition(e))}}
svg.ondrop=e=>{
  e.preventDefault()
  if(!source)return
  const a=dropPosition(e)
  if(!blocked(a))commit([...items,a],items.length)
  source=null
  draw()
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
  if(/INPUT|SELECT/.test(e.target.tagName))return
  if(e.key==='Delete'&&!solid)$('remove').click()
  if(e.ctrlKey||e.metaKey){
    const id={z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate'}[e.key.toLowerCase()]
    if(id){e.preventDefault();$(id).click()}
  }
}
function mode(on){
  solid=on
  canvas.hidden=$('views').hidden=!on
  svg.hidden=on
  svg.style.display=on?'none':'block'
  for(const id of ['edit','scale','plus','minus'])$(id).hidden=on
  $('flat').classList.toggle('active',!on)
  $('solid').classList.toggle('active',on)
  $('hint').textContent=on?'Ziehen zum Drehen · Rechts zum Verschieben':'Raster 300 × 385 mm · Alt für freie Position'
  render()
  if(!on)fit()
}
$('solid').onclick=async()=>{
  try{
    if(!viewer)viewer=(await import('./preview.js')).preview(canvas)
    mode(true)
  }catch(error){console.error(error);mode(false);alert('3D benötigt Three.js und WebGL 2.')}
}
$('flat').onclick=()=>mode(false)
$('views').onclick=e=>{
  const action=e.target.dataset.mode
  if(action==='projection')e.target.textContent=e.target.textContent==='Orthogonal'?'Perspektive':'Orthogonal'
  if(action)viewer.view(action)
}
function download(name,data,type){
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(new Blob([data],{type}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
$('save').onclick=()=>download('shelf.json',JSON.stringify(items,null,2),'application/json')
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  try{commit(validate(JSON.parse(await e.target.files[0].text())),-1,true)}
  catch{alert('Projektdatei ungültig.')}
  e.target.value=''
}
function list(){
  return report.rows.map(({item,count})=>{
    const v=variant(item),p=product(item)
    return [p.name,v.color||'–',v.sku,count,money(v.price),money(v.price*count),v.checked||'PDF 2024',v.url||p.url||catalog.shop]
  })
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
