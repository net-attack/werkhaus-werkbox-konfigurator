import {validateStorage} from './storage.js'

export const products = new Map()
export const product = item => products.get(item.id)
export const variant = item => product(item).variants[item.v]
export const placeable = p => p.w && p.h && p.d && (['box','board','base'].includes(p.category)||p.floorPlinth)
export const canConfigure = p => !!(placeable(p) || p.category==='insert' && (p.storageBox || p.fits?.length))
export const hasDimensions = p => [p.w,p.h,p.d].every(n=>Number.isInteger(n) && n>0)
export const positioned = item => item.x !== undefined
export const right = item => item.x + product(item).w
export const top = item => item.y + product(item).h
export const visualHeight = item => product(item).h+(item.cushion?.h||0)
export const visualTop = item => item.y+visualHeight(item)
export const fits = (host, child) => product(child).fits?.includes(host.id)
export const isDoor = item => !!product(item)?.isDoor
export function canAddDoor(host, door) {
  return !!(isDoor(door) && fits(host,door) &&
    (!host.insert || (!isDoor(host.insert) && fits(host,host.insert) &&
      product(host.insert)?.doorIds?.includes(door.id))))
}
// Preserve legacy plans that stored a door in the insert slot when adding an insert.
export function withInsert(host, insert) {
  const door=host.door || (host.insert && isDoor(host.insert) ? host.insert : undefined)
  const next={...host,insert,door,storage:undefined}
  if(insert && (!fits(host,insert) || isDoor(insert)))throw Error('Passung für diese Box nicht belegt.')
  if(door && !canAddDoor(next,door))throw Error('Dieser Einsatz ist nicht mit der vorhandenen Tür kombinierbar.')
  return next
}
export function validate(data) {
  function valid(item) {
    return item && Number.isInteger(item.v) && !!products.get(item.id)?.variants[item.v]
  }
  if (!Array.isArray(data) || data.length > 5000 || !data.every(a =>
    valid(a) && (!!placeable(product(a)) === positioned(a) || product(a).floorPlinth && !positioned(a)) &&
    (positioned(a) ? [a.x,a.y].every(n=>Number.isInteger(n) && Math.abs(n)<1e7) && a.y>=0 : a.y===undefined) &&
    (a.cushion===undefined || (product(a).category==='board' && a.cushion && Number.isInteger(a.cushion.h) && a.cushion.h>=10 && a.cushion.h<=150)) &&
    (a.insert===undefined || (valid(a.insert) && product(a.insert).category==='insert')) &&
    (a.door===undefined || (valid(a.door) && canAddDoor(a,a.door)))))
    throw Error('Ungültige Projektdaten')
  for(const item of data)validateStorage(item)
  return data
}
export function bounds(items) {
  const boxes = items.filter(positioned)
  const x = boxes.length ? Math.min(...boxes.map(a=>a.x)) : 0
  return {x,w:Math.max(x,...boxes.map(right))-x,h:Math.max(0,...boxes.map(visualTop)),d:Math.max(0,...boxes.map(a=>product(a).d))}
}
const overlapX = (a,b) => Math.min(right(a),right(b))-Math.max(a.x,b.x)
const overlapY = (a,b) => Math.min(top(a),top(b))-Math.max(a.y,b.y)
export const collision = (a,b) => overlapX(a,b)>0 && Math.min(visualTop(a),visualTop(b))-Math.max(a.y,b.y)>0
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
const regularConnectorBoxes=new Set(['wh5008','wh5133','wh5135','wh5127','wh5174','wh5129','wh5131','wh5009','wh5172'])
const specialConnectorBoxes=new Set(['wh5123','wh5139','wh5158','wh5121'])

function supportsConnectorSegments(p,side) {
  if(!regularConnectorBoxes.has(p.id)) return false
  // local/verbinder.png, Planungsbeispiel: two separate side contacts on
  // 1.2 and two separate top contacts on 2.1. Only for split faces:
  // the catalog has null side on 1.2 and one top on 2.1.
  return side ? p.side*385===p.h || (p.id==='wh5133' && p.h===770)
              : p.top*300===p.w || (p.id==='wh5127' && p.w===600)
}

// Rear diagram in local/verbinder.png establishes orientation only.
// Centers and rear offset are schematic world mm, never drilling coordinates.
export function connectionPlan(items) {
  const connections=[], warnings=new Map()
  const warn=(message,indices)=>warnings.set(message,[...new Set([...(warnings.get(message)||[]),...indices])])
  const indices=items.map((_,i)=>i).filter(i=>positioned(items[i]))
  for(let m=0;m<indices.length;m++) for(let n=m+1;n<indices.length;n++){
    const i=indices[m], j=indices[n], a=items[i], b=items[j]
    const p=product(a), q=product(b)
    if(collision(a,b)){warn('Überlappende Bauteile',[i,j]);continue}
    const side=overlapY(a,b)>0 && (right(a)===b.x || right(b)===a.x)
    const stack=overlapX(a,b)>0 && (top(a)===b.y || top(b)===a.y)
    if(!side && !stack) continue
    // Manufacturer specifies that floor plinths need no additional connectors.
    if(stack && (p.floorPlinth && q.category==='box' || q.floorPlinth && p.category==='box'))continue

    const start=side?Math.max(a.y,b.y):Math.max(a.x,b.x)
    const span=side?overlapY(a,b):overlapX(a,b)
    const seam=side?Math.max(a.x,b.x):Math.max(a.y,b.y)
    const dimension=side?'h':'w', field=side?'side':'top', unit=side?385:300
    let count=0, kind=side && !p.sideType?'long':'short'
    if(stack && (p.category==='board' || q.category==='board')){
      const box=p.category==='board'?q:p
      if(box.category==='box' && box.top && box.d===360 && box.id!=='half' && span===box.w){
        kind='spacer'
        count=box.top
      }
    } else if(p.d===q.d && (!side || p.sideType===q.sideType)){
      if(span===p[dimension] && span===q[dimension]){
        if(p[field] && p[field]===q[field] &&
           (p.id===q.id || (!specialConnectorBoxes.has(p.id) && !specialConnectorBoxes.has(q.id))))
          count=p[field]
      } else if(p[dimension]!==q[dimension] && span%unit===0 &&
                (side?a.y-b.y:a.x-b.x)%unit===0 &&
                supportsConnectorSegments(p,side) && supportsConnectorSegments(q,side)){
        count=span/unit
      }
    }
    if(!count) warn('Verbindung ungeprüft – '+p.name+' / '+q.name,[i,j])
    for(let k=0;k<count;k++){
      const center=Math.round(start+(k+0.5)*span/count)
      connections.push({kind,x:side?seam:center,y:side?center:seam,z:-5,
        orientation:side?'vertical':'horizontal',items:[i,j],approximate:true})
    }
  }
  return {connections,warnings:[...warnings.keys()],warningDetails:[...warnings].map(([message,items])=>({message,items}))}
}

export function analyze(items) {
  const boxes=items.filter(positioned), warnings=new Map(), rows=new Map()
  const warn=(message,indices)=>warnings.set(message,[...new Set([...(warnings.get(message)||[]),...indices])])
  const need={long:0,short:0,spacer:0},customParts=[]
  function add(item,count=1,automatic=false) {
    if (!count) return
    const key=item.id+'-'+item.v
    const row=rows.get(key) || {item,count:0,automatic:0}
    row.count+=count
    if(automatic) row.automatic+=count
    rows.set(key,row)
  }
  for(const [index,a] of items.entries()){
    add(a)
    if(a.cushion)customParts.push({kind:'cushion',index,w:product(a).w,h:a.cushion.h,d:product(a).d,seatHeight:visualTop(a)})
    if(a.insert){
      add(a.insert)
      if(!fits(a,a.insert)) warn('Unpassender Einsatz bei '+product(a).name,[index])
    }
    if(a.door)add(a.door)
    for(const entry of a.storage||[])add(entry,entry.count)
    if(!positioned(a)) warn('Lose Artikel nur in der Liste – Passung und Maße prüfen.',[index])
    if(a.y>0 && !boxes.some(b=>top(b)===a.y && overlapX(a,b)>0))
      warn(product(a).name+' ohne Auflage',[index])
    if(product(a).category==='box' && boxes.some(b=>product(b).category==='box' && top(b)<=a.y && overlapX(a,b)>0))
      warn('Ab zwei gestapelten Fächern an der Wand gegen Kippen sichern!',[index,...items.flatMap((b,i)=>product(b).category==='box'&&positioned(b)&&top(b)<=a.y&&overlapX(a,b)>0?[i]:[])])
  }
  const plan=connectionPlan(items)
  for(const detail of plan.warningDetails)warn(detail.message,detail.items)
  for(const connection of plan.connections) need[connection.kind]++
  // Buy mixed pairs and pairs of spacers. Singles left over are intentional.
  add({id:'wh5010',v:0},Math.max(need.long,need.short),true)
  add({id:'wh5112',v:0},Math.ceil(need.spacer/2),true)
  let total=0
  for(const row of rows.values()) total+=variant(row.item).price*row.count
  return {rows:[...rows.values()],total,warnings:[...warnings.keys()],warningDetails:[...warnings].map(([message,items])=>({message,items})),need,customParts,connections:plan.connections,...bounds(items)}
}
