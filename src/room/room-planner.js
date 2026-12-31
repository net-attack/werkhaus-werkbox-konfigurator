import {previewFailure} from '../rendering/preview-errors.js'
import {decorationPanels} from '../domain/decorations.js'
import {architecturalTemplates,architecturalGeometry,defaultPlacement,furnitureGroupBounds,workspaceBounds,placedPoint,snapGroupPlacement,floorProjectionHull,architecturalFrame,architecturalWorldPoint,resolvedArchitecturalFeature,decorationFrame} from '../domain/model.js'
import {architecturalPanels} from '../rendering/panels.js'
const spaceEscape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
export function createRoomPlanner(host,fields,{onAction}){
  let state=null,visible=false,renderer=null,loading=null,disposed=false,selectedFeature=null,drag=null,projection=null
  let featureCache=new WeakMap(),architectureReference=null
  host.innerHTML='<div class="room-view-toolbar"><button id="room-fit-view">Einpassen</button><button id="room-front-view">Vorne</button><button id="room-iso-view">Iso</button><label><input id="room-camera-safe" type="checkbox">Kollisionsschutz</label></div><figure id="room-3d-panel"><canvas id="room-space" aria-label="Dreidimensionale Raumansicht"></canvas><small id="room-space-status" role="status"></small></figure><details id="room-floor-panel"><summary>Grundriss öffnen · Möbelgruppen verschieben</summary><small>Gruppe ziehen · Alt: ohne Einrasten</small><svg id="room-floor" viewBox="0 0 640 480" aria-label="Möbelgruppen im Raum"></svg></details>'
  const floorPanel=host.querySelector('#room-floor-panel')
  const floor=host.querySelector('svg'),canvas=host.querySelector('canvas'),status=host.querySelector('#room-space-status')
  function sceneData(){
    const features=(state.architecture?.features||[]).map(feature=>{
      if(!featureCache.has(feature)){const geometry=architecturalGeometry(feature,state.architecture);featureCache.set(feature,{geometry,panels:architecturalPanels(geometry).map(p=>feature.cutaway?{...p,opacity:.18}:p)})}
      return {id:feature.id,...featureCache.get(feature),placement:feature.placement,frame:architecturalFrame(feature,state.architecture),surfacePhotoURL:state.assetURLs.get(feature.surfacePhotoId),photoCrop:feature.photoCrop,photoURL:state.assetURLs.get(feature.photoAssetId)}
    })
    if(state.stage==='decoration')for(const group of state.groups)for(const d of group.decorations||[])features.push({id:'decoration-'+group.id+'-'+d.id,geometry:d,panels:decorationPanels(d),frame:decorationFrame(group,d)})
    return {features,groups:state.groups,extent:workspaceBounds(state.architecture,state.groups)}
  }
  async function ensureRenderer(){
    if(renderer||loading||!visible||disposed)return
    loading=import('../rendering/preview.js').then(({preview})=>{
      if(disposed)return
      renderer=preview(canvas);renderSpace(true);status.textContent='3D bereit · Mausrad: Zoom · ziehen: drehen'
    }).catch(error=>{console.error(error);canvas.hidden=true;floorPanel.open=true;host.dataset.renderFallback='true';status.textContent=previewFailure(error).message+' Der Grundriss bleibt nutzbar.'})
    await loading
  }
  function renderFloor(){
    if(!state)return
    const e=workspaceBounds(state.architecture,state.groups),scale=Math.min(520/Math.max(1000,e.w),360/Math.max(1000,e.d))
    if(!drag)projection={scale,cx:e.x+e.w/2,cz:e.z+e.d/2}
    const project=p=>[320+(p[0]-projection.cx)*projection.scale,240+(p[2]-projection.cz)*projection.scale]
    const lines=(state.architecture?.features||[]).flatMap(f=>{
      if(!featureCache.has(f)){const geometry=architecturalGeometry(f,state.architecture);featureCache.set(f,{geometry,panels:architecturalPanels(geometry)})}
      return featureCache.get(f).geometry.volumes.map(v=>`<polygon points="${floorProjectionHull(v.vertices.map(p=>architecturalWorldPoint(p,f,state.architecture))).map(p=>project(p).join(',')).join(' ')}" fill="${v.kind==='floor'?'#f4f1e9':'#d6dbd3'}" stroke="#758270" stroke-width="1"/>`)
    }).join('')
    const groups=state.groups.map(group=>{
      const active=group.id===state.activeGroupId,g=drag?.id===group.id?{...group,placement:drag.next}:group,b=furnitureGroupBounds(g),points=b.corners.map(project),center=points.reduce((s,p)=>[s[0]+p[0]/4,s[1]+p[1]/4],[0,0])
      return `<g data-group="${group.id}" tabindex="0" role="button" aria-label="${spaceEscape(group.name)} auswählen"><polygon points="${points.map(p=>p.join(',')).join(' ')}" fill="${state.conflicts?.some(c=>c.groupId===group.id)?'#edb9a7':active?'#d7e9ba':'#ead9b9'}" stroke="${active?'#285b27':'#937c53'}" stroke-width="${active?3:1.5}"/><text x="${center[0]}" y="${center[1]}" text-anchor="middle">${spaceEscape(group.name)}</text></g>`
    }).join('')
    floor.innerHTML=lines+groups
  }
  function renderFields(){
    const g=state.stage==='room'?null:state.groups.find(g=>g.id===state.activeGroupId),features=state.architecture?.features||[]
    if(!features.some(f=>f.id===selectedFeature))selectedFeature=features[0]?.id||null
    const rawFeature=features.find(f=>f.id===selectedFeature),feature=rawFeature?resolvedArchitecturalFeature(rawFeature,state.architecture):null,positionInputs=(placement,prefix)=>['x','y','z','rotation'].map(key=>`<label>${key==='rotation'?'Drehung (°)':key.toUpperCase()+' (mm)'}<input type="number" step="${key==='rotation'?90:10}" data-${prefix}="${key}" value="${(placement||defaultPlacement())[key]}"></label>`).join('')
    fields.innerHTML=`<h2>Raum & Möbelgruppen</h2><label>Raumname<input id="space-name" value="${spaceEscape(state.name)}" maxlength="120"></label>${state.stage!=='room'?'<label>Möbelgruppe<select id="space-active">':''}${state.stage!=='room'?state.groups.map(g=>`<option value="${g.id}" ${g.id===state.activeGroupId?'selected':''}>${spaceEscape(g.name)}</option>`).join(''):''}${state.stage!=='room'?'</select></label>':''}${g?`<label>Gruppenname<input id="space-group-name" value="${spaceEscape(g.name)}" maxlength="120"></label><div class="placement-fields">${positionInputs(g.placement,'group-placement')}</div><div class="actions"><button id="space-copy">Gruppe kopieren</button><button id="space-remove">Entfernen</button></div><button id="space-configure">Möbel bearbeiten</button>`:''}<hr><label>Umgebungsteil<select id="space-feature">${features.map((f,i)=>`<option value="${f.id}" ${f.id===selectedFeature?'selected':''}>${i+1} · ${architecturalTemplates[f.kind].label}</option>`).join('')}</select></label>${feature?`<div class="placement-fields">${positionInputs(feature.placement,'feature-placement')}</div>${['wall','room'].includes(feature.kind)?'<button id="space-wall-photo">Wandfoto laden</button><button id="space-photo-clear">Wandfoto entfernen</button><input id="space-photo-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><small>Planar auf die Rückwand gelegt · keine Kamerakalibrierung.</small>':''}`:'<p>Umgebungsteile unter „Aufmaß“ hinzufügen.</p>'}<p id="space-error" role="alert"></p><small>X: links/rechts · Y: Höhe · Z: Raumtiefe. Drehung um Y. Einrasten an rechtwinkligen Wandachsen und Gruppenkanten; keine automatische Kollisionsprüfung.</small>`
    const element=id=>fields.querySelector('#'+id),attempt=action=>{try{const result=onAction(action);result?.catch(error=>{element('space-error').textContent=error.message})}catch(error){element('space-error').textContent=error.message}}
    element('space-name').onchange=e=>attempt({type:'roomName',name:e.target.value})
    if(element('space-active'))element('space-active').onchange=e=>attempt({type:'select',id:e.target.value})
    if(g){element('space-group-name').onchange=e=>attempt({type:'rename',name:e.target.value});element('space-copy').onclick=()=>attempt({type:'copy'});element('space-remove').onclick=()=>attempt({type:'remove'});element('space-configure').onclick=()=>attempt({type:'configure'})}
    for(const input of fields.querySelectorAll('[data-group-placement]'))input.onchange=e=>attempt({type:'place',id:g.id,placement:{...g.placement,[input.dataset.groupPlacement]:Number(e.target.value)}})
    element('space-feature').onchange=e=>{selectedFeature=e.target.value;renderFields()}
    for(const input of fields.querySelectorAll('[data-feature-placement]'))input.onchange=e=>attempt({type:'featurePlace',id:feature.id,placement:{...(feature.placement||defaultPlacement()),[input.dataset.featurePlacement]:Number(e.target.value)}})
    if(element('space-wall-photo')){
      element('space-wall-photo').onclick=()=>element('space-photo-file').click()
      element('space-photo-file').onchange=e=>{const file=e.target.files[0];if(file)attempt({type:'wallPhoto',id:feature.id,file})}
      element('space-photo-clear').onclick=()=>attempt({type:'clearWallPhoto',id:feature.id})
    }
  }
  floor.onpointerdown=e=>{
    if(e.button!==0)return
    const id=e.target.closest('[data-group]')?.dataset.group
    if(!id)return
    onAction({type:'select',id})
    if(state.stage==='decoration')return
    const group=state.groups.find(g=>g.id===id),point=new DOMPoint(e.clientX,e.clientY).matrixTransform(floor.getScreenCTM().inverse())
    drag={id,start:group.placement,next:group.placement,x:point.x,y:point.y}
    floor.setPointerCapture(e.pointerId)
  }
  floor.onpointermove=e=>{
    if(!drag)return
    const g=state.groups.find(g=>g.id===drag.id),point=new DOMPoint(e.clientX,e.clientY).matrixTransform(floor.getScreenCTM().inverse()),p={...drag.start,x:Math.round(drag.start.x+(point.x-drag.x)/projection.scale),z:Math.round(drag.start.z+(point.y-drag.y)/projection.scale)}
    drag.next=e.altKey?p:snapGroupPlacement(g,p,state.groups,state.architecture)
    renderFloor()
  }
  floor.onpointerup=()=>{if(!drag)return;const {id,next}=drag;drag=null;onAction({type:'place',id,placement:next})}
  floor.onpointercancel=()=>{drag=null;renderFloor()}
  host.querySelector('#room-fit-view').onclick=()=>renderer?.view()
  host.querySelector('#room-front-view').onclick=()=>renderer?.view('front')
  host.querySelector('#room-iso-view').onclick=()=>renderer?.view('iso')
  host.querySelector('#room-camera-safe').onchange=e=>renderer?.setCollisionEnabled(e.target.checked)
  floorPanel.ontoggle=()=>{floorPanel.querySelector('summary').textContent=floorPanel.open?'Grundriss schließen':'Grundriss öffnen · Möbelgruppen verschieben';if(floorPanel.open)renderFloor()}
  let renderedKeys=[]
  function renderSpace(force=false){
    const keys=[state.architecture?.features,state.stage,...state.groups.flatMap(g=>[g.id,g.items,g.placement,state.stage==='decoration'?g.decorations:null]),...state.assetURLs.values()]
    if(force||keys.length!==renderedKeys.length||keys.some((value,i)=>value!==renderedKeys[i])){renderedKeys=keys;renderer.setSpace(sceneData())}
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer?.dispose();renderer=null;loading=Promise.resolve();canvas.hidden=true;floorPanel.open=true;host.dataset.renderFallback='true';status.textContent='WebGL unterbrochen · der Grundriss bleibt nutzbar.'})
  floor.onkeydown=e=>{if(['Enter',' '].includes(e.key)){const id=e.target.closest('[data-group]')?.dataset.group;if(id){e.preventDefault();onAction({type:'select',id})}}}
  return {update(next){if(next.architecture!==architectureReference){featureCache=new WeakMap();architectureReference=next.architecture}state=next;if(visible){renderFloor();renderFields();if(renderer)renderSpace();else ensureRenderer()}},show(on){visible=on;if(on&&state){renderFloor();renderFields();if(renderer)renderSpace();else ensureRenderer()}},dispose(){disposed=true;renderer?.dispose()}}
}
