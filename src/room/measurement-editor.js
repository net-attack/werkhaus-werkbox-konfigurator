import {previewFailure} from '../rendering/preview-errors.js'
import {architecturalTemplates,architecturalFields,architecturalGeometry} from '../domain/model.js'
import {architecturalPanels} from '../rendering/panels.js'

const measurementViews={front:'Vorne',side:'Seite',top:'Grundriss',iso:'Isometrie'}

// Draw only projections of the shared world vertices, never a second shape model.
export function technicalDrawing(geometry,view,selected='',cameraProjection=null){
  const raw=point=>view==='front'?[point[0],-point[1]]:view==='side'?[point[2],-point[1]]:view==='top'?[point[0],point[2]]:[point[0]+point[2]*.5,-point[1]+point[2]*.25]
  const relevant=geometry.dimensions.filter(d=>d.views.includes(view))
  const fit=[...geometry.vertices,...relevant.flatMap(d=>[d.a,d.b])].map(raw)
  const min=[0,1].map(i=>Math.min(...fit.map(p=>p[i]))),max=[0,1].map(i=>Math.max(...fit.map(p=>p[i])))
  const scale=Math.min(300/Math.max(1,max[0]-min[0]),160/Math.max(1,max[1]-min[1]))
  const project=cameraProjection?point=>cameraProjection([point])[0]:point=>{
    const p=raw(point)
    return [240+(p[0]-(min[0]+max[0])/2)*scale,150+(p[1]-(min[1]+max[1])/2)*scale]
  }
  const points=vertices=>vertices.map(project).map(p=>p.join(',')).join(' ')
  let solids=''
  if(!cameraProjection){
    const depth=p=>view==='front'?p[2]:view==='side'?p[0]:view==='top'?p[1]:p[0]*.5+p[1]*.25+p[2]
    const faces=geometry.volumes.flatMap(volume=>{
      const n=volume.outline.length,near=volume.vertices.slice(0,n),far=volume.vertices.slice(n)
      return [near,far,...near.map((p,i)=>[p,near[(i+1)%n],far[(i+1)%n],far[i]])].map(vertices=>({vertices,kind:volume.kind,order:vertices.reduce((s,p)=>s+depth(p),0)/vertices.length}))
    }).sort((a,b)=>a.order-b.order)
    solids=faces.map(({vertices,kind})=>`<polygon points="${points(vertices)}" fill="${kind==='glass'?'#d7eaf0':kind==='frame'?'#e4d4b8':'#e9e7e1'}" fill-opacity="${kind==='glass'?.24:.85}" stroke="${kind==='glass'?'#5c8b9b':'#6d756e'}" stroke-width="1"/>`).join('')
  }
  const annotations=relevant.map((dim,index)=>{
    const a=project(dim.a),b=project(dim.b),value=dim.value??geometry.measurements[dim.key],unit=dim.unit||(['A','B'].includes(dim.key)?'°':' mm'),letter=dim.letter||geometry.letters?.[dim.key]||dim.key
    if(![...a,...b].every(Number.isFinite))return ''
    const title=`${letter} = ${value}${unit}`,attributes=`class="dimension ${selected===dim.key?'selected':''}" data-dimension="${dim.key}" tabindex="0" role="button" aria-label="${title} bearbeiten"`
    let drawing
    if(dim.angle){
      const dx=dim.b[0]-dim.a[0],dz=dim.b[2]-dim.a[2],start=Math.atan2(dim.reference[2],dim.reference[0]),end=Math.atan2(dz,dx)
      const delta=Math.atan2(Math.sin(end-start),Math.cos(end-start)),radius=geometry.measurements.W*.12
      const arc=Array.from({length:17},(_,i)=>[dim.a[0]+radius*Math.cos(start+delta*i/16),dim.a[1],dim.a[2]+radius*Math.sin(start+delta*i/16)])
      const middle=project(arc[8]),first=project(arc[0]),last=project(arc.at(-1))
      drawing=`<path d="M${a}L${first} M${a}L${last}"/><polyline points="${points(arc)}"/><text x="${middle[0]}" y="${middle[1]-8}">${title}</text>`
    }else{
      const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
      if(length<.1)return `<g ${attributes}><circle cx="${a[0]}" cy="${a[1]}" r="2"/><text x="${a[0]+22}" y="${a[1]-10}">${title}</text></g>`
      let normal=[-dy/length,dx/length]
      if(['H','O','R'].includes(dim.key))normal=normal.map(v=>-v)
      const distance=19+(index%3)*15,offset=p=>p.map((v,i)=>v+normal[i]*distance),p=offset(a),q=offset(b)
      const tick=p=>`M${p[0]-normal[0]*4} ${p[1]-normal[1]*4}L${p[0]+normal[0]*4} ${p[1]+normal[1]*4}`
      drawing=`<circle cx="${a[0]}" cy="${a[1]}" r="2"/><circle cx="${b[0]}" cy="${b[1]}" r="2"/><path d="M${a}L${p}L${q}L${b} ${tick(p)} ${tick(q)}"/><path class="dimension-hit" d="M${p}L${q}"/><text x="${(p[0]+q[0])/2}" y="${(p[1]+q[1])/2-6}">${title}</text>`
    }
    return `<g ${attributes}><title>${title}</title>${drawing}</g>`
  }).join('')
  return solids+annotations
}

export function createMeasurementEditor(grid,table,{onAction}){
  let document=undefined,selectedFeature=null,selectedDimension='',geometry=null,renderer=null,loading=null,visible=false,disposed=false,externalSelection=null,extraDimensions=[]
  grid.innerHTML=Object.entries(measurementViews).map(([view,label])=>`<figure class="measurement-view"><figcaption>${label}</figcaption><div>${view==='iso'?'<canvas id="measurement-iso"></canvas>':''}<svg data-measure-view="${view}" viewBox="0 0 480 300" aria-label="${label} · technische Zeichnung"></svg></div></figure>`).join('')+'<p id="measurement-empty">Vorlage hinzufügen, um Maße und Ansichten zu bearbeiten.</p><small id="measurement-render-status" role="status"></small>'
  table.innerHTML=`<h2>Aufmaß</h2><label>Bauteil<select id="measurement-feature"></select></label><div class="measurement-actions"><select id="measurement-template" aria-label="Neue Vorlage">${Object.entries(architecturalTemplates).map(([key,t])=>`<option value="${key}">${t.label}</option>`).join('')}</select><button id="measurement-add">Hinzufügen</button></div><button id="measurement-remove">Bauteil entfernen</button><p><small>Lokale Bauteilmaße · Vorlagen starten mit Beispielmaßen. Bitte vor Ort messen. Maßlinie anklicken oder Feld auswählen.</small></p><table><thead><tr><th>ID / Maß</th><th>Wert</th></tr></thead><tbody id="measurement-values"></tbody></table><p id="measurement-error" role="alert"></p>`
  const element=id=>table.querySelector('#'+id),svg=view=>grid.querySelector(`[data-measure-view="${view}"]`)
  function highlight(key){
    selectedDimension=key
    for(const node of grid.querySelectorAll('[data-dimension]'))node.classList.toggle('selected',node.dataset.dimension===key)
    for(const row of element('measurement-values').children)row.classList.toggle('selected',row.dataset.measurement===key)
  }
  function drawIso(){
    if(!geometry||!visible)return
    const project=renderer?points=>renderer.projectPoints(points).map(p=>[(p.x+1)*240,(1-p.y)*150]):null
    svg('iso').innerHTML=technicalDrawing(geometry,'iso',selectedDimension,project)
  }
  function drawViews(){
    if(!geometry)return
    for(const view of ['front','side','top'])svg(view).innerHTML=technicalDrawing(geometry,view,selectedDimension)
    drawIso()
  }
  async function ensureRenderer(){
    if(renderer||loading||!visible||!geometry||disposed)return
    loading=import('../rendering/preview.js').then(({preview})=>{
      if(disposed)return
      renderer=preview(grid.querySelector('canvas'),{onDraw:drawIso})
      renderer.view('projection')
      if(geometry)renderer.setGeometry(geometry,architecturalPanels(geometry))
      grid.querySelector('#measurement-render-status').textContent='3D bereit · ziehen zum Drehen'
      drawIso()
    }).catch(error=>{
      console.error(error)
      grid.querySelector('canvas').hidden=true
      grid.querySelector('#measurement-render-status').textContent=previewFailure(error).message+' Isometrische SVG-Ersatzansicht aktiv.'
      drawIso()
    })
    await loading
  }
  function render(){
    const feature=document?.features.find(f=>f.id===selectedFeature)||document?.features[0]
    selectedFeature=feature?.id||null
    element('measurement-feature').innerHTML=(document?.features||[]).map((f,i)=>`<option value="${f.id}" ${f.id===selectedFeature?'selected':''}>${i+1} · ${architecturalTemplates[f.kind].label}</option>`).join('')
    element('measurement-remove').disabled=!feature
    element('measurement-add').disabled=(document?.features.length||0)>=100
    grid.classList.toggle('measurement-is-empty',!feature)
    if(!feature){geometry=null;for(const node of grid.querySelectorAll('svg'))node.innerHTML='';element('measurement-values').dataset.feature='';element('measurement-values').replaceChildren();renderer?.setGeometry({extent:{x:0,y:0,z:0,w:1,h:1,d:1}},[]);return}
    geometry=architecturalGeometry(feature,document)
    if(extraDimensions.length)geometry={...geometry,dimensions:[...geometry.dimensions.filter(d=>!extraDimensions.some(e=>e.key===d.key)),...extraDimensions]}
    const fields=architecturalFields(feature,document),existing=element('measurement-values').dataset.feature===feature.id&&element('measurement-values').dataset.kind===feature.kind
    if(!existing){
      element('measurement-error').textContent=''
      element('measurement-values').innerHTML=fields.map(f=>`<tr data-measurement="${f.key}"><th><label for="measurement-${feature.id}-${f.key}">${f.letter||f.key} · ${f.label}</label></th><td><input id="measurement-${feature.id}-${f.key}" data-measurement="${f.key}" type="number" step="1" min="${f.min}" max="${f.max}" value="${f.value}" ${f.derived?'readonly':''} aria-label="${f.letter||f.key} · ${f.label}"><span>${f.unit}</span></td></tr>`).join('')
      element('measurement-values').dataset.feature=feature.id
      element('measurement-values').dataset.kind=feature.kind
    }else for(const f of fields){const input=element('measurement-values').querySelector(`input[data-measurement="${f.key}"]`);if(input){input.value=f.value;input.readOnly=!!f.derived}}
    drawViews()
    if(visible){if(renderer)renderer.setGeometry(geometry,architecturalPanels(geometry));else ensureRenderer()}
    highlight(selectedDimension)
  }
  for(const node of grid.querySelectorAll('svg')){
    const focus=e=>{
      const key=e.target.closest('[data-dimension]')?.dataset.dimension
      if(!key)return
      e.preventDefault()
      if(externalSelection)externalSelection(selectedFeature,key)
      else element('measurement-values').querySelector(`input[data-measurement="${key}"]`)?.focus()
      highlight(key)
    }
    node.onclick=focus
    node.onkeydown=e=>{if(['Enter',' '].includes(e.key))focus(e)}
  }
  element('measurement-values').addEventListener('focusin',e=>{if(e.target.dataset.measurement)highlight(e.target.dataset.measurement)})
  element('measurement-values').onchange=e=>{
    if(!e.target.dataset.measurement)return
    const raw=e.target.value,value=raw.trim()?Number(raw):NaN
    try{
      onAction({type:'measure',id:selectedFeature,key:e.target.dataset.measurement,value})
      element('measurement-error').textContent=''
      e.target.removeAttribute('aria-invalid')
    }catch(error){element('measurement-error').textContent=error.message;e.target.setAttribute('aria-invalid','true')}
  }
  element('measurement-add').onclick=()=>{try{onAction({type:'add',kind:element('measurement-template').value})}catch(error){element('measurement-error').textContent=error.message}}
  element('measurement-remove').onclick=()=>onAction({type:'remove',id:selectedFeature})
  grid.querySelector('canvas').addEventListener('webglcontextlost',e=>{e.preventDefault();renderer?.dispose();renderer=null;loading=Promise.resolve();grid.querySelector('canvas').hidden=true;grid.querySelector('#measurement-render-status').textContent='WebGL unterbrochen · isometrische SVG-Ersatzansicht';drawIso()})
  element('measurement-feature').onchange=e=>{selectedFeature=e.target.value;selectedDimension='';render()}
  return {
    select(featureId,key,extras=[]){selectedFeature=featureId;selectedDimension=key;extraDimensions=extras;render();highlight(key)},
    setExternalSelection(handler){externalSelection=handler;if(!handler)extraDimensions=[]},
    update(next){if(next===document)return;const added=next?.features.find(f=>!document?.features.some(old=>old.id===f.id));if(added)selectedFeature=added.id;document=next;render()},
    show(on){visible=on;if(on){render();ensureRenderer()}},
    dispose(){disposed=true;renderer?.dispose()}
  }
}
