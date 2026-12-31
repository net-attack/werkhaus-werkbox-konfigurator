import {decorationTemplates,decorationPanels} from '../domain/decorations.js'
import {panelFaces} from '../rendering/panels.js'
import {product} from '../domain/model.js'
const decorationEscape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function decorationThumbnail(type){
  const parameters=decorationTemplates[type].defaults,decoration={id:'preview',type,placement:{x:0,y:0,z:0,rotation:0},parameters},project=([x,y,z])=>[x+(parameters.D-z)*.35,parameters.H-y+(parameters.D-z)*.2]
  const faces=decorationPanels(decoration).flatMap(panel=>panelFaces(panel).map(points=>({points,panel,order:points.reduce((sum,p)=>sum+p[0]*.35+p[1]*.2+p[2],0)/points.length}))).sort((a,b)=>a.order-b.order)
  return `<svg viewBox="-5 -5 ${parameters.W+parameters.D*.35+10} ${parameters.H+parameters.D*.2+10}" aria-hidden="true">${faces.map(({points,panel})=>`<polygon points="${points.map(p=>project(p).join(',')).join(' ')}" fill="${panel.fill}" stroke="#645b4d" stroke-width=".7"/>`).join('')}</svg>`
}
export function createDecorationEditor(library,fields,{onAction}){
  let state=null,selected=null,anchor='free'
  library.innerHTML='<section><h2>Deko & Rendern</h2><p>Nur Darstellung. Die WERKBOX-Maße und Einkaufsliste bleiben unverändert.</p></section><div class="decoration-tiles">'+Object.entries(decorationTemplates).map(([type,t])=>`<button data-decoration-type="${type}">${decorationThumbnail(type)}<span>${t.label}</span></button>`).join('')+'</div>'
  function render(){
    const group=state.groups.find(g=>g.id===state.activeGroupId),list=group?.decorations||[]
    if(!list.some(d=>d.id===selected))selected=list[0]?.id||null
    const decoration=list.find(d=>d.id===selected)
    const options=(group?.items||[]).flatMap((a,i)=>product(a).category==='box'||product(a).category==='board'?[`<option value="${i}:top">Bauteil ${i+1} · oben</option>`,...(product(a).category==='box'?[`<option value="${i}:inside">Box ${i+1} · im Fach</option>`]:[])]:[]).join('')
    fields.innerHTML=`<h2>Dekoration</h2><label>Möbelgruppe<select id="deco-group">${state.groups.map(g=>`<option value="${g.id}" ${g.id===state.activeGroupId?'selected':''}>${decorationEscape(g.name)}</option>`).join('')}</select></label><label>Neue Deko platzieren<select id="deco-anchor"><option value="free">Frei in der Gruppe</option>${options}</select></label><small>Oben oder im Fach wählen, dann links ein Dekoteil hinzufügen. X/Y/Z sind bei angebundener Deko Abstände ab dem Bauteil.</small><label>Vorhandene Dekoration<select id="deco-selected"><option value="">Keine</option>${list.map(d=>`<option value="${d.id}" ${d.id===selected?'selected':''}>${decorationEscape(d.name||decorationTemplates[d.type].label)}</option>`).join('')}</select></label>${decoration?`<label>Name<input id="deco-name" maxlength="120" value="${decorationEscape(decoration.name||decorationTemplates[decoration.type].label)}"></label><div class="placement-fields">${Object.entries(decoration.placement).map(([key,value])=>`<label>${key==='rotation'?'Drehung (°)':key.toUpperCase()+' (mm)'}<input type="number" step="${key==='rotation'?90:10}" data-deco-position="${key}" value="${value}"></label>`).join('')}</div><h3>Darstellungsmaße</h3><div class="placement-fields">${Object.entries(decoration.parameters).map(([key,value])=>`<label>${({W:'Breite (mm)',H:'Höhe (mm)',D:'Tiefe (mm)',count:'Bücheranzahl',seed:'Variationswert'})[key]}<input type="number" step="1" data-deco-parameter="${key}" value="${value}"></label>`).join('')}</div><div class="actions"><button id="deco-copy">Kopieren</button><button id="deco-remove">Entfernen</button></div><button id="deco-free">Vom Bauteil lösen</button>`:''}<p id="deco-error" role="alert"></p><small>Deko ist schematisch. Keine Kollisionserkennung oder Tragfähigkeitsbewertung für Dekorationen.</small>`
    const element=id=>fields.querySelector('#'+id),attempt=action=>{try{onAction(action)}catch(error){element('deco-error').textContent=error.message}}
    element('deco-group').onchange=e=>{selected=null;onAction({type:'group',id:e.target.value})}
    if(!element('deco-anchor').querySelector(`option[value="${anchor}"]`))anchor='free'
    element('deco-anchor').value=anchor;element('deco-anchor').onchange=e=>{anchor=e.target.value}
    element('deco-selected').onchange=e=>{selected=e.target.value;render()}
    if(decoration){
      element('deco-name').onchange=e=>attempt({type:'update',id:decoration.id,patch:{name:e.target.value}})
      for(const input of fields.querySelectorAll('[data-deco-position]'))input.onchange=()=>attempt({type:'update',id:decoration.id,patch:{placement:{...decoration.placement,[input.dataset.decoPosition]:Number(input.value)}}})
      for(const input of fields.querySelectorAll('[data-deco-parameter]'))input.onchange=()=>attempt({type:'update',id:decoration.id,patch:{parameters:{...decoration.parameters,[input.dataset.decoParameter]:Number(input.value)}}})
      element('deco-copy').onclick=()=>attempt({type:'copy',id:decoration.id});element('deco-remove').onclick=()=>attempt({type:'remove',id:decoration.id});element('deco-free').onclick=()=>attempt({type:'detach',id:decoration.id})
    }
  }
  library.onclick=e=>{const type=e.target.closest('[data-decoration-type]')?.dataset.decorationType;if(type){try{const id=onAction({type:'add',decorationType:type,anchor});if(id)selected=id;render()}catch(error){fields.querySelector('#deco-error').textContent=error.message}}}
  return {update(next){state=next;if(next.visible)render()}}
}
