export const products = new Map()
export const product = item => products.get(item.id)
export const variant = item => product(item).variants[item.v]
export const placeable = p => p.w && p.h && p.d && ['box','board','base'].includes(p.category)
export const positioned = item => item.x !== undefined
export const right = item => item.x + product(item).w
export const top = item => item.y + product(item).h
export const fits = (host, child) => product(child).fits?.includes(host.id)
export function validate(data) {
  function valid(item) {
    return item && Number.isInteger(item.v) && !!products.get(item.id)?.variants[item.v]
  }
  if (!Array.isArray(data) || data.length > 5000 || !data.every(a =>
    valid(a) && (!!placeable(product(a)) === positioned(a)) &&
    (positioned(a) ? [a.x,a.y].every(n=>Number.isInteger(n) && Math.abs(n)<1e7) && a.y>=0 : a.y===undefined) &&
    (a.insert===undefined || (valid(a.insert) && product(a.insert).category==='insert'))))
    throw Error('Ungültige Projektdaten')
  return data
}
export function bounds(items) {
  const boxes = items.filter(positioned)
  const x = boxes.length ? Math.min(...boxes.map(a=>a.x)) : 0
  return {x,w:Math.max(x,...boxes.map(right))-x,h:Math.max(0,...boxes.map(top)),d:Math.max(0,...boxes.map(a=>product(a).d))}
}
const overlapX = (a,b) => Math.min(right(a),right(b))-Math.max(a.x,b.x)
const overlapY = (a,b) => Math.min(top(a),top(b))-Math.max(a.y,b.y)
export const collision = (a,b) => overlapX(a,b)>0 && overlapY(a,b)>0
export function snap(a,others,free=false) {
  const {w,h}=product(a)
  let x=Math.round(a.x), y=Math.max(0,Math.round(a.y))
  if (free) return {...a,x,y}
  function nearest(n,step,edges) {
    const best=edges.reduce((b,e)=>Math.abs(e-n)<Math.abs(b-n)?e:b,Infinity)
    return Math.abs(best-n)<=58 ? best : Math.round(n/step)*step
  }
  const peers=others.filter(positioned)
  const xs=peers.filter(b=>overlapY(a,b)>=-75).flatMap(b=>[right(b),b.x-w,b.x,right(b)-w])
  const ys=peers.filter(b=>overlapX(a,b)>=-75).flatMap(b=>[top(b),b.y-h,b.y,top(b)-h])
  return {...a,x:nearest(x,300,xs),y:Math.max(0,nearest(y,385,[...ys,0]))}
}
export function analyze(items) {
  const boxes=items.filter(positioned), warnings=new Set(), rows=new Map()
  const need={long:0,short:0,spacer:0}
  function add(item,count=1,automatic=false) {
    if (!count) return
    const key=item.id+'-'+item.v
    const row=rows.get(key) || {item,count:0,automatic:0}
    row.count+=count
    if(automatic) row.automatic+=count
    rows.set(key,row)
  }
  for(const a of items){
    add(a)
    if(a.insert){
      add(a.insert)
      if(!fits(a,a.insert)) warnings.add('Unpassender Einsatz bei '+product(a).name)
    }
    if(!positioned(a)) warnings.add('Lose Artikel nur in der Liste – Passung und Maße prüfen.')
    if(a.y>0 && !boxes.some(b=>top(b)===a.y && overlapX(a,b)>0))
      warnings.add(product(a).name+' ohne Auflage')
    if(product(a).category==='box' && boxes.some(b=>product(b).category==='box' && top(b)<=a.y && overlapX(a,b)>0))
      warnings.add('Ab zwei gestapelten Fächern an der Wand gegen Kippen sichern!')
  }
  for(let i=0;i<boxes.length;i++) for(const b of boxes.slice(i+1)){
    const a=boxes[i], p=product(a), q=product(b)
    if(collision(a,b)){warnings.add('Überlappende Bauteile');continue}
    const side=overlapY(a,b)>0 && (right(a)===b.x || right(b)===a.x)
    const stack=overlapX(a,b)>0 && (top(a)===b.y || top(b)===a.y)
    if(!side && !stack) continue
    const board=p.category==='board'?p:q.category==='board'?q:null
    if(board && stack){
      const box=board===p?q:p
      if(box.top && box.d===360 && box.id!=='half' && overlapX(a,b)===box.w){
        need.spacer+=box.top
        continue
      }
    }
    const field=side?'side':'top'
    const full=side ? a.y===b.y && p.h===q.h : a.x===b.x && p.w===q.w
    if(full && p.d===q.d && p[field] && p[field]===q[field] &&
       (!side || p.sideType===q.sideType) && (p.id===q.id || ![a.id,b.id].some(id=>['wh5123','wh5139','wh5158','wh5121'].includes(id)))){
      need[side && !p.sideType?'long':'short']+=p[field]
    } else warnings.add('Verbindung ungeprüft – '+p.name+' / '+q.name)
  }
  // Buy mixed pairs and pairs of spacers. Singles left over are intentional.
  add({id:'wh5010',v:0},Math.max(need.long,need.short),true)
  add({id:'wh5112',v:0},Math.ceil(need.spacer/2),true)
  let total=0
  for(const row of rows.values()) total+=variant(row.item).price*row.count
  return {rows:[...rows.values()],total,warnings:[...warnings],need,...bounds(items)}
}
