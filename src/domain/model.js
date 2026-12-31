import {validateDecorations,decorationTemplates,decorationPanels} from './decorations.js'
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

// Architectural template measurements use integer millimeters and integer degrees.
// Defaults are illustrative planning values, never measurements inferred from photos.
export const architecturalTemplates={
  room:{label:'Raum',defaults:{W:6500,H:2500,D:4000,T:150}},
  wall:{label:'Wand',defaults:{W:6500,H:2500,T:150}},
  roof:{label:'Satteldach',defaults:{W:6500,H:2000,D:4000,G:1200,O:3250,T:150}},
  window:{label:'Rechteckfenster',defaults:{W:1800,H:1400,T:200,R:80}},
  gable:{label:'Giebelfenster',defaults:{W:1800,H:2200,G:700,O:900,T:200,R:80}},
  bay:{label:'Erkerfenster',defaults:{W:2400,H:1800,D:600,T:150,A:45,B:45}}
}
const architecturalLabels={W:'Breite',H:'Höhe',D:'Tiefe',T:'Wandstärke',G:'Giebelhöhe',O:'Firstversatz ab links',R:'Laibungstiefe',X:'Abstand ab Wandanfang',Y:'Höhe ab Fertigfußboden',P:'Durchmesser',S:'Fensterbrett-Ausladung',K:'Fensterbrettstärke',E:'Seitlicher Fensterbrettüberstand',A:'Linker Grundrisswinkel',B:'Rechter Grundrisswinkel'}
export function architecturalFields(feature,document=null){
  feature=resolvedArchitecturalFeature(feature,document)
  return [...Object.keys(architecturalTemplates[feature.kind].defaults),...(feature.sill?['S','K','E']:[])].map(key=>({key,
    label:feature.kind==='roof'&&key==='H'?'Traufhöhe':feature.kind==='roof'&&key==='T'?'Dachstärke':architecturalLabels[key],
    letter:feature.measurementLetters?.[key]||key,derived:feature.measurementState?.[key]?.status==='derived',unit:['A','B'].includes(key)?'°':'mm',min:['A','B'].includes(key)?10:['R','X','Y'].includes(key)?0:10,
    max:['A','B'].includes(key)?80:50000,value:feature.measurements[key]}))
}
export function validateArchitecture(document){
  if(document===null||document===undefined)return null
  if(!document||document.version!==1||!Array.isArray(document.features)||document.features.length>100)throw Error('Ungültige Aufmaßdaten.')
  const roomIds=new Set(),roomLabels=new Set()
  if(document.rooms!==undefined){
    if(!Array.isArray(document.rooms)||document.rooms.length>20)throw Error('Ungültige Raumliste.')
    for(const room of document.rooms){
      if(!room||typeof room.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(room.id)||roomIds.has(room.id)||typeof room.label!=='string'||!/^[a-zA-Z0-9_-]{1,30}$/.test(room.label)||roomLabels.has(room.label)||typeof room.name!=='string'||!room.name.trim()||room.name.length>120||!Array.isArray(room.wallIds)||room.wallIds.some(id=>typeof id!=='string'||!document.features.some(f=>f.id===id))||room.notes!==undefined&&(typeof room.notes!=='string'||room.notes.length>2000))throw Error('Ungültige Raumliste.')
      roomIds.add(room.id);roomLabels.add(room.label)
    }
  }
  const ids=new Set()
  for(const f of document.features){
    if(!f||!Object.hasOwn(architecturalTemplates,f.kind)||typeof f.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(f.id)||ids.has(f.id))throw Error('Ungültige Aufmaßvorlage.')
    ids.add(f.id)
    if(f.attachment&&(typeof f.attachment.hostId!=='string'||f.attachment.hostId===f.id||!document.features.some(host=>host.id===f.attachment.hostId)))throw Error('Ungültige Bauteilzuordnung.')
    if(f.surfacePhotoId!==undefined&&(typeof f.surfacePhotoId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(f.surfacePhotoId)))throw Error('Ungültiger Oberflächenbildverweis.')
    if(f.wallId!==undefined&&(typeof f.wallId!=='string'||!/^[a-zA-Z0-9_.-]{1,60}$/.test(f.wallId)))throw Error('Ungültige Wandkennung.')
    if(f.measurementPrefix!==undefined&&(typeof f.measurementPrefix!=='string'||!/^[a-zA-Z0-9_.-]{1,60}$/.test(f.measurementPrefix)))throw Error('Ungültige Maßkennung.')
    if(f.measurementLetters&&Object.values(f.measurementLetters).some(letter=>typeof letter!=='string'||!/^[A-Z][A-Z0-9]{0,8}$/.test(letter)))throw Error('Ungültiger Maßbuchstabe.')
    if(f.placement!==undefined)validatePlacement(f.placement)
    if(f.photoAssetId!==undefined&&(!['wall','room'].includes(f.kind)||typeof f.photoAssetId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(f.photoAssetId)))throw Error('Ungültiger Bildverweis.')
    if(!f.measurements||architecturalFields(f).some(({key,min,max})=>!Number.isInteger(f.measurements[key])||f.measurements[key]<min||f.measurements[key]>max))throw Error('Maße müssen ganze Millimeter bzw. Grad im angegebenen Bereich sein.')
    const {W,H,D,T,G,O,R,A,B}=f.measurements
    if(T>=Math.min(W,H)/3||f.kind==='room'&&T>=D/3)throw Error('Die Bauteilstärke muss kleiner als ein Drittel der Abmessungen sein.')
    if(O!==undefined&&(O<=T||O>=W-T))throw Error('Der First muss innerhalb der Breite liegen (mit Abstand zur Wandstärke).')
    if(G!==undefined&&(G<50||f.kind==='gable'&&G>=H-100))throw Error('Die Giebelhöhe muss zur Gesamthöhe passen.')
    if(R!==undefined&&(R<0||R>T-4))throw Error('Die Laibungstiefe muss zwischen 0 und Wandstärke minus 4 mm liegen.')
    if(f.kind==='bay'&&D/Math.tan(A*Math.PI/180)+D/Math.tan(B*Math.PI/180)>=W-2*T)throw Error('Erkertiefe und Winkel lassen keine ausreichende Frontbreite zu.')
  }
  for(const feature of document.features){
    resolvedArchitecturalFeature(feature,document)
    const seen=new Set();let current=feature
    while(current?.attachment){if(seen.has(current.id))throw Error('Zyklische Bauteilzuordnung.');seen.add(current.id);current=document.features.find(f=>f.id===current.attachment.hostId)}
  }
  return document
}

// One local XYZ geometry supplies all projections and the Three.js panel adapter.
// X is width, Y is height, +Z points into the room from its rear wall.
export function architecturalGeometry(feature,document=null){
  validateArchitecture(document||{version:1,features:[feature]})
  feature=resolvedArchitecturalFeature(feature,document)
  const m=feature.measurements,{W,H,D,T,G,O,R,A,B,X,Y,P}=m,volumes=[],dimensions=[]
  const rectangle=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
  function prism(outline,plane,origin,depth,kind='wall'){
    volumes.push({outline,plane,origin,depth,kind})
  }
  function block(x,y,z,w,h,d,kind='wall'){prism(rectangle(w,h),'xy',[x,y,z],d,kind)}
  function dimension(key,a,b,views=['front','side','top','iso'],extra={}){dimensions.push({key,a,b,views,...extra})}
  if(feature.kind==='sloped-wall'){
    const outline=feature.reverse?[[0,0],[W,0],[W,H+G],[0,H]]:[[0,0],[W,0],[W,H],[0,H+G]]
    prism(outline,'xy',[0,0,-T],T,'wall')
    const x=feature.reverse?W:0
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[W-x,0,0],[W-x,H,0],['front','side','iso'])
    dimension('G',[x,H,0],[x,H+G,0],['front','iso'])
    dimension('T',[0,0,-T],[0,0,0],['side','top','iso'])
  }else if(['protrusion','offset','niche','beam','column','radiator','clearance'].includes(feature.kind)){
    if(feature.kind==='niche'){
      const rim=Math.min(15,W/8,H/8)
      block(0,0,-D,rim,H,D);block(W-rim,0,-D,rim,H,D);block(rim,0,-D,W-2*rim,rim,D);block(rim,H-rim,-D,W-2*rim,rim,D);block(rim,rim,-D,W-2*rim,H-2*rim,Math.min(rim,D))
    }else block(0,0,0,W,H,D,feature.kind==='beam'?'frame':feature.kind==='clearance'?'clearance':'wall')
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[W,0,0],[W,0,feature.kind==='niche'?-D:D],['side','top','iso'])
  }else if(feature.kind==='floor'){
    prism(rectangle(W,D),'xz',[0,-T,0],T,'floor')
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('D',[0,0,0],[0,0,D],['side','top','iso'])
    dimension('T',[0,-T,0],[0,0,0],['front','side','iso'])
  }else if(['water','drain','socket','connection'].includes(feature.kind)){
    block(X-15,Y-15,D-15,30,30,30,'connection')
    dimension('X',[0,Y,D],[X,Y,D],['front','top','iso'])
    dimension('Y',[X,0,D],[X,Y,D],['front','side','iso'])
    dimension('D',[X,Y,0],[X,Y,D],['side','top','iso'])
  }else if(feature.kind==='pipe'){
    prism(Array.from({length:24},(_,i)=>[P/2+P/2*Math.cos(i*Math.PI/12),P/2+P/2*Math.sin(i*Math.PI/12)]),'xz',[0,0,0],H,'connection')
    dimension('P',[0,0,P/2],[P,0,P/2],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
  }else if(feature.kind==='slope'){
    const length=Math.hypot(D,G),ny=D/length*T,nz=-G/length*T
    const children=(document?.features||[]).filter(f=>f.attachment?.hostId===feature.id&&f.kind==='dormer')
    const strips=[0,W,...children.flatMap(f=>[f.placement?.x||0,(f.placement?.x||0)+f.measurements.W])].filter(x=>x>=0&&x<=W).sort((a,b)=>a-b)
    for(let i=0;i<strips.length-1;i++){
      const x=strips[i],width=strips[i+1]-x
      if(width<.01)continue
      const dormer=children.find(f=>x>=f.placement.x&&x+width<=f.placement.x+f.measurements.W)
      const start=dormer?Math.min(D,dormer.measurements.D):0,y0=H+G*start/D,y1=H+G
      if(start<D)prism([[y0,start],[y1,D],[y1-ny,D-nz],[y0-ny,start-nz]],'yz',[x,0,0],width,'roof')
    }
    dimension('W',[0,H,0],[W,H,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[0,H,0],[0,H,D],['side','top','iso'])
    dimension('G',[0,H,D],[0,H+G,D],['side','iso'])
    dimension('T',[0,H,0],[0,H-ny,-nz],['side','iso'])
  }else if(feature.kind==='dormer'){
    const ridge=O??W/2,outer=[[0,0],[W,0],[W,H-G],[ridge,H],[0,H-G]]
    const opening=(document?.features||[]).find(f=>f.attachment?.hostId===feature.id&&f.kind==='gable')
    const inner=opening?[[0,0],[opening.measurements.W,0],[opening.measurements.W,opening.measurements.H-opening.measurements.G],[opening.measurements.O,opening.measurements.H],[0,opening.measurements.H-opening.measurements.G]].map(([u,v])=>[u+(opening.placement?.x||0),v+(opening.placement?.y||0)]):outer.map(([u,v])=>[W/2+(u-W/2)*.85,H/2+(v-H/2)*.85])
    for(let i=0;i<5;i++){const j=(i+1)%5;prism([outer[i],outer[j],inner[j],inner[i]],'xy',[0,0,-T],T,'wall')}
    for(const [a,b] of [[[0,H-G],[ridge,H]],[[ridge,H],[W,H-G]]]){
      const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),n=[dy/length*T,-dx/length*T]
      prism([a,b,[b[0]+n[0],b[1]+n[1]],[a[0]+n[0],a[1]+n[1]]],'xy',[0,0,0],D,'roof')
    }
    const host=document?.features.find(f=>f.id===feature.attachment?.hostId),end=host?.kind==='slope'?Math.min(H-G,host.measurements.H+host.measurements.G*D/host.measurements.D-(feature.placement?.y||0)):H-G
    for(const x of [0,W-T])prism([[0,0],[H-G,0],[H-G,D],[Math.max(0,end),D]],'yz',[x,0,0],T,'wall')
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[W,0,0],[W,0,D],['side','top','iso'])
    dimension('G',[ridge,H-G,0],[ridge,H,0],['front','iso'])
    dimension('T',[W,0,-T],[W,0,0],['side','top','iso'])
  }else if(feature.kind==='room'){
    block(0,-T,0,W,T,D,'floor')
    block(-T,0,-T,W+2*T,H,T)
    block(-T,0,0,T,H,D)
    block(W,0,0,T,H,D)
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[W,0,0],[W,0,D],['side','top','iso'])
    dimension('T',[-T,H,0],[0,H,0],['front','top','iso'])
  }else if(['wall','knee','gabled-wall'].includes(feature.kind)){
    const openings=(document?.features||[]).filter(f=>f.attachment?.hostId===feature.id&&['window','gable','door','opening','niche'].includes(f.kind)).map(f=>resolvedArchitecturalFeature(f,document))
    const wallOutline=feature.kind==='gabled-wall'?[[0,0],[W,0],[W,H-G],[O,H],[0,H-G]]:rectangle(W,H)
    if(!openings.length)prism(wallOutline,'xy',[0,0,-T],T,'wall')
    else{
      const xs=[...new Set([0,W,...(feature.kind==='gabled-wall'?[O]:[]),...openings.flatMap(f=>[Math.max(0,Math.min(W,f.placement.x)),Math.max(0,Math.min(W,f.placement.x+f.measurements.W))])])].sort((a,b)=>a-b)
      const ys=[...new Set([0,H,...openings.flatMap(f=>[Math.max(0,Math.min(H,f.placement.y)),Math.max(0,Math.min(H,f.placement.y+f.measurements.H))])])].sort((a,b)=>a-b)
      for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
        const x=xs[i],y=ys[j],w=xs[i+1]-x,h=ys[j+1]-y,polygon=clipArchitecturalPolygon(wallOutline,x,y,x+w,y+h)
        if(polygon.length<3)continue
        const cx=polygon.reduce((sum,p)=>sum+p[0],0)/polygon.length,cy=polygon.reduce((sum,p)=>sum+p[1],0)/polygon.length
        const overlapping=openings.filter(f=>cx>=f.placement.x&&cx<=f.placement.x+f.measurements.W&&cy>=f.placement.y&&cy<=f.placement.y+f.measurements.H)
        const depth=overlapping.length?Math.min(T,Math.max(...overlapping.map(f=>f.kind==='niche'?f.measurements.D:T))):0
        if(w>0&&h>0&&T-depth>0)prism(polygon,'xy',[0,0,-T],T-depth,'wall')
      }
    }
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[feature.kind==='gabled-wall'?O:0,0,0],[feature.kind==='gabled-wall'?O:0,H,0],['front','side','iso'])
    if(feature.kind==='gabled-wall'){dimension('G',[O,H-G,0],[O,H,0],['front','iso']);dimension('O',[0,0,0],[O,0,0],['front','top','iso'])}
    dimension('T',[W,0,-T],[W,0,0],['side','top','iso'])
  }else if(feature.kind==='roof'){
    const outer=[[0,H],[O,H+G],[W,H]]
    const left=[O,G],right=[W-O,-G]
    const length1=Math.hypot(...left),length2=Math.hypot(...right)
    const n1=[G/length1*T,-O/length1*T],n2=[-G/length2*T,-(W-O)/length2*T]
    const p=[outer[0][0]+n1[0],H+n1[1]],q=[O+n2[0],H+G+n2[1]]
    const cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
    const t=cross([q[0]-p[0],q[1]-p[1]],right)/cross(left,right)
    const innerRidge=[p[0]+t*left[0],p[1]+t*left[1]]
    prism([...outer,[W+n2[0],H+n2[1]],innerRidge,p],'xy',[0,0,0],D,'roof')
    dimension('W',[0,H,0],[W,H,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[W,H,0],[W,H,D],['side','top','iso'])
    dimension('G',[O,H,0],[O,H+G,0],['front','side','iso'])
    dimension('O',[0,0,0],[O,0,0],['front','top','iso'])
    dimension('T',[0,H,0],[n1[0],H+n1[1],0],['front','iso'])
  }else if(['window','gable','roof-window','door','opening'].includes(feature.kind)){
    const outline=feature.kind==='gable'?[[0,0],[W,0],[W,H-G],[O,H],[0,H-G]]:rectangle(W,H)
    // Frame band is a schematic style, not an additional measured input.
    const band=Math.min(50,Math.min(W,H)*.08),cross=(a,b)=>a[0]*b[1]-a[1]*b[0]
    const edges=outline.map((p,i)=>{const q=outline[(i+1)%outline.length],v=[q[0]-p[0],q[1]-p[1]],l=Math.hypot(...v);return {p:[p[0]-v[1]/l*band,p[1]+v[0]/l*band],v}})
    const inner=edges.map((edge,i)=>{const previous=edges[(i+edges.length-1)%edges.length],delta=[edge.p[0]-previous.p[0],edge.p[1]-previous.p[1]],t=cross(delta,edge.v)/cross(previous.v,edge.v);return [previous.p[0]+previous.v[0]*t,previous.p[1]+previous.v[1]*t]})
    for(let i=0;i<outline.length;i++){
      const j=(i+1)%outline.length
      prism([outline[i],outline[j],inner[j],inner[i]],'xy',[0,0,-T],T,'frame')
    }
    if(feature.kind!=='opening')prism(inner,'xy',[0,0,-R-4],4,feature.kind==='door'&&!feature.glazed?'frame':'glass')
    if(feature.mullions){
      const rail=45,divider=feature.kind==='gable'?O:W/2
      block(divider-rail/2,band,-T/2,rail,H-band*3,T/2,'frame')
      if(feature.kind==='gable')block(band,H-G-rail/2,-T/2,W-2*band,rail,T/2,'frame')
    }
    if(feature.sill){
      block(-m.E,-m.K,0,W+2*m.E,m.K,m.S,'stone')
      dimension('S',[W,0,0],[W,0,m.S],['side','top','iso'])
      dimension('K',[-m.E,-m.K,m.S],[-m.E,0,m.S],['front','side','iso'])
      dimension('E',[-m.E,0,m.S],[0,0,m.S],['front','top','iso'])
    }
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[feature.kind==='gable'?O:0,0,0],[feature.kind==='gable'?O:0,H,0],['front','side','iso'])
    dimension('T',[W,0,-T],[W,0,0],['side','top','iso'])
    dimension('R',[W,H/2,-R],[W,H/2,0],['side','top','iso'])
    if(feature.kind==='gable'){
      dimension('G',[O,H-G,0],[O,H,0],['front','iso'])
      dimension('O',[0,0,0],[O,0,0],['front','top','iso'])
    }
  }else if(feature.kind==='bay'){
    const left=D/Math.tan(A*Math.PI/180),right=W-D/Math.tan(B*Math.PI/180)
    const footprint=[[0,0],[left,D],[right,D],[W,0]],rail=Math.min(40,H*.08)
    for(let i=0;i<3;i++){
      const a=footprint[i],b=footprint[i+1],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
      const n=[dz/length*T,-dx/length*T]
      const strip=[a,b,[b[0]+n[0],b[1]+n[1]],[a[0]+n[0],a[1]+n[1]]]
      prism(strip,'xz',[0,0,0],rail,'frame')
      prism(strip,'xz',[0,H-rail,0],rail,'frame')
      const glassN=n.map(v=>v*4/T)
      prism([a,b,[b[0]+glassN[0],b[1]+glassN[1]],[a[0]+glassN[0],a[1]+glassN[1]]],'xz',[0,rail,0],H-2*rail,'glass')
      for(const [p,sign] of [[a,1],[b,-1]]){
        const u=[dx/length*rail*sign,dz/length*rail*sign]
        prism([p,[p[0]+u[0],p[1]+u[1]],[p[0]+u[0]+n[0],p[1]+u[1]+n[1]],[p[0]+n[0],p[1]+n[1]]],'xz',[0,rail,0],H-2*rail,'frame')
      }
    }
    dimension('W',[0,0,0],[W,0,0],['front','top','iso'])
    dimension('H',[0,0,0],[0,H,0],['front','side','iso'])
    dimension('D',[left,0,0],[left,0,D],['side','top','iso'])
    dimension('T',[left,H,D],[left,H,D-T],['side','top','iso'])
    dimension('A',[0,0,0],[left,0,D],['top','iso'],{angle:true,reference:[1,0,0]})
    dimension('B',[W,0,0],[right,0,D],['top','iso'],{angle:true,reference:[-1,0,0]})
  }
  for(const volume of volumes){
    const [x,y,z]=volume.origin
    volume.vertices=[0,volume.depth].flatMap(depth=>volume.outline.map(([u,v])=>volume.plane==='xy'?[x+u,y+v,z+depth]:volume.plane==='xz'?[x+u,y+depth,z+v]:[x+depth,y+u,z+v]))
  }
  const vertices=volumes.flatMap(v=>v.vertices),fitPoints=[...vertices,...dimensions.flatMap(d=>[d.a,d.b])],min=[0,1,2].map(i=>Math.min(...fitPoints.map(v=>v[i]))),max=[0,1,2].map(i=>Math.max(...fitPoints.map(v=>v[i]))),
    extent={x:min[0],y:min[1],z:min[2],w:max[0]-min[0],h:max[1]-min[1],d:max[2]-min[2]}
  return {featureId:feature.id,kind:feature.kind,letters:feature.measurementLetters||{},measurements:m,volumes,dimensions,vertices,extent}
}

export const defaultPlacement=()=>({x:0,y:0,z:0,rotation:0})
export function validatePlacement(p){
  if(!p||!['x','y','z','rotation'].every(k=>Number.isInteger(p[k]))||['x','y','z'].some(k=>Math.abs(p[k])>1e7)||Math.abs(p.rotation)>360)throw Error('Positionen benötigen ganze Millimeter und Winkel in Grad.')
  return p
}
export function placedPoint(point,placement=defaultPlacement()){
  const angle=placement.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),[x,y,z]=point
  return [placement.x+c*x+s*z,placement.y+y,placement.z-s*x+c*z]
}
export function furnitureGroupBounds(group){
  const b=bounds(group.items),p=group.placement||defaultPlacement()
  const corners=[[b.x,0,0],[b.x+b.w,0,0],[b.x+b.w,0,b.d],[b.x,0,b.d]].map(point=>placedPoint(point,p))
  return {corners,x:Math.min(...corners.map(p=>p[0])),z:Math.min(...corners.map(p=>p[2])),
    right:Math.max(...corners.map(p=>p[0])),back:Math.max(...corners.map(p=>p[2])),h:b.h+p.y}
}
export function validateFurnitureGroups(groups){
  if(!Array.isArray(groups)||groups.length>100)throw Error('Maximal 100 Möbelgruppen.')
  const ids=new Set()
  for(const g of groups){
    if(!g||typeof g.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(g.id)||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>120)throw Error('Ungültige Möbelgruppe.')
    ids.add(g.id);validate(g.items);validatePlacement(g.placement);validateDecorations(g.decorations||[])
    if(g.items.some(a=>!positioned(a)))throw Error('Lose Artikel sind in Möbelgruppen nicht zulässig.')
  }
  return groups
}
export function snapGroupPlacement(group,placement,groups,architecture,tolerance=80){
  const next={...placement},box=furnitureGroupBounds({...group,placement:next})
  const targetsX=[0],targetsZ=[0]
  for(const g of groups)if(g.id!==group.id){const b=furnitureGroupBounds(g);targetsX.push(b.x,b.right);targetsZ.push(b.z,b.back)}
  for(const f of architecture?.features||[]){
    if(f.kind==='room'){
      const p=f.placement||defaultPlacement(),m=f.measurements
      for(const point of [[0,0,0],[m.W,0,0],[0,0,m.D],[m.W,0,m.D]]){const world=placedPoint(point,p);targetsX.push(world[0]);targetsZ.push(world[2])}
    }else if(f.kind==='wall'){
      for(const point of [[0,0,0],[f.measurements.W,0,0]]){const world=placedPoint(point,f.placement);targetsX.push(world[0]);targetsZ.push(world[2])}
    }
  }
  const adjustment=(edges,targets)=>{
    const candidates=edges.flatMap(edge=>targets.map(target=>target-edge)).filter(delta=>Math.abs(delta)<=tolerance)
    return candidates.sort((a,b)=>Math.abs(a)-Math.abs(b))[0]||0
  }
  next.x=Math.round(next.x+adjustment([box.x,box.right],targetsX))
  next.z=Math.round(next.z+adjustment([box.z,box.back],targetsZ))
  return next
}
export function workspaceBounds(architecture,groups){
  const points=[]
  for(const f of architecture?.features||[]){
    const geometry=architecturalGeometry(f,architecture)
    points.push(...geometry.vertices.map(p=>architecturalWorldPoint(p,f,architecture)))
  }
  for(const group of groups){
    for(const decoration of group.decorations||[]){const frame=decorationFrame(group,decoration),{W,H,D}=decoration.parameters;for(const x of [0,W])for(const y of [0,H])for(const z of [0,D])points.push(framePoint([x,y,z],frame))}
    const b=bounds(group.items)
    for(const x of [b.x,b.x+b.w])for(const y of [0,b.h])for(const z of [0,b.d])points.push(placedPoint([x,y,z],group.placement))
  }
  if(!points.length)points.push([0,0,0],[1000,1000,1000])
  const min=[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))),max=[0,1,2].map(i=>Math.max(...points.map(p=>p[i])))
  return {x:min[0],y:min[1],z:min[2],w:Math.max(1,max[0]-min[0]),h:Math.max(1,max[1]-min[1]),d:Math.max(1,max[2]-min[2])}
}

export function floorProjectionHull(points){
  const sorted=[...new Map(points.map(p=>[p[0]+','+p[2],[p[0],0,p[2]]])).values()].sort((a,b)=>a[0]-b[0]||a[2]-b[2])
  if(sorted.length<3)return sorted
  const cross=(o,a,b)=>(a[0]-o[0])*(b[2]-o[2])-(a[2]-o[2])*(b[0]-o[0])
  const half=list=>{const result=[];for(const p of list){while(result.length>1&&cross(result.at(-2),result.at(-1),p)<=0)result.pop();result.push(p)}return result}
  return [...half(sorted).slice(0,-1),...half(sorted.slice().reverse()).slice(0,-1)]
}

// Each group is an independently assembled unit; do not infer cross-group fittings.
export function analyzeFurnitureGroups(groups){
  const rows=new Map(),customParts=[]
  let total=0
  for(const group of groups){
    const result=analyze(group.items)
    total+=result.total
    for(const row of result.rows){
      const key=row.item.id+'-'+row.item.v,entry=rows.get(key)||{...row,count:0,automatic:0}
      entry.count+=row.count;entry.automatic+=row.automatic;rows.set(key,entry)
    }
    customParts.push(...result.customParts.map(part=>({...part,groupId:group.id,groupName:group.name})))
  }
  return {rows:[...rows.values()],customParts,total}
}

Object.assign(architecturalTemplates,{
  'gabled-wall':{label:'Giebelwand',defaults:{W:5000,H:2500,G:1500,O:2500,T:150}},
  'sloped-wall':{label:'Wand unter Dachschräge',defaults:{W:3600,H:1000,G:2100,T:150}},
  floor:{label:'Bodenfläche',defaults:{W:6500,D:3600,T:50}},
  knee:{label:'Kniestock',defaults:{W:6500,H:1000,T:150}},
  slope:{label:'Dachschräge',defaults:{W:6500,H:1000,D:3600,G:2100,T:150}},
  dormer:{label:'Giebelgaube',defaults:{W:1800,H:2150,G:800,D:2200,T:150}},
  protrusion:{label:'Vorsprung',defaults:{W:800,H:2500,D:200}},
  offset:{label:'Wandversprung',defaults:{W:800,H:2500,D:200}},
  niche:{label:'Nische',defaults:{W:900,H:1800,D:200}},
  'roof-window':{label:'Dachfenster',defaults:{W:800,H:1200,T:150,R:50}},
  door:{label:'Tür',defaults:{W:900,H:2100,T:150,R:40}},
  opening:{label:'Öffnung',defaults:{W:900,H:2100,T:150,R:0}},
  beam:{label:'Sichtbalken',defaults:{W:150,H:200,D:4000}},
  column:{label:'Säule',defaults:{W:250,H:2500,D:250}},
  pipe:{label:'Rohr',defaults:{P:100,H:2500}},
  radiator:{label:'Heizkörper',defaults:{W:1200,H:600,D:150}},
  water:{label:'Wasseranschluss',defaults:{X:1000,Y:500,D:20}},
  drain:{label:'Abwasseranschluss',defaults:{X:1000,Y:400,D:50}},
  socket:{label:'Steckdose',defaults:{X:1000,Y:300,D:20}},
  connection:{label:'Anschlusspunkt',defaults:{X:1000,Y:500,D:20}},
  clearance:{label:'Freihaltezone',defaults:{W:900,H:2100,D:1000}}
})

export function architecturalFrame(feature,document,seen=new Set()){
  if(seen.has(feature.id))throw Error('Zyklische Bauteilzuordnung.')
  const next=new Set([...seen,feature.id]),rawHost=document?.features.find(f=>f.id===feature.attachment?.hostId),host=rawHost?resolvedArchitecturalFeature(rawHost,document):null
  const identity={origin:[0,0,0],axes:[[1,0,0],[0,1,0],[0,0,1]]}
  let base=host?architecturalFrame(host,document,next):identity
  if(host&&feature.attachment?.surface==='ceiling'&&host.kind==='slope'){
    const {D,G,H}=host.measurements,length=Math.hypot(D,G),c=D/length,s=G/length
    base={origin:framePoint([0,H,0],base),axes:[[1,0,0],[0,c,-s],[0,s,c]].map(axis=>frameVector(axis,base))}
  }
  if(host&&['roof-left','roof-right'].includes(feature.attachment?.surface)&&host.kind==='roof'){
    const {W,H,G,O,D}=host.measurements,right=feature.attachment.surface==='roof-right',run=right?W-O:O,length=Math.hypot(run,G),c=run/length,s=G/length
    base={origin:framePoint(right?[W,H,D]:[0,H,0],base),axes:(right?[[-c,s,0],[0,0,-1],[-s,-c,0]]:[[c,s,0],[0,0,1],[s,-c,0]]).map(axis=>frameVector(axis,base))}
  }
  feature=resolvedArchitecturalFeature(feature,document)
  const p=feature.placement||defaultPlacement(),angle=p.rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
  const casing=feature.kind==='roof-window'&&host?host.measurements.T+(feature.measurements.R||0)+2:0
  return {origin:framePoint([p.x,p.y,p.z+casing],base),axes:[[c,0,-s],[0,1,0],[s,0,c]].map(axis=>frameVector(axis,base))}
}
export function frameVector(p,frame){return [0,1,2].map(i=>p.reduce((sum,v,j)=>sum+v*frame.axes[j][i],0))}
export function framePoint(p,frame){return frameVector(p,frame).map((v,i)=>v+frame.origin[i])}
export const architecturalWorldPoint=(point,feature,document)=>framePoint(point,architecturalFrame(feature,document))

function resolvedSurveyValue(feature,key,document,seen=new Set()){
  const state=feature.measurementState?.[key],token=feature.id+'.'+key
  if(state?.status==='derived'&&state.difference){if(seen.has(token))throw Error('Zyklisch abgeleitetes Maß.');return state.difference.reduce((sum,ref,index)=>{const host=document.features.find(f=>f.id===ref.featureId);if(!host)throw Error('Messbezug fehlt.');return sum+(index?-1:1)*resolvedSurveyValue(host,ref.key,document,new Set([...seen,token]))},0)}
  if(!state||state.status!=='derived'||!state.from)return feature.measurements[key]
  if(seen.has(token))throw Error('Zyklisch abgeleitetes Maß.')
  const host=document.features.find(f=>f.id===state.from.featureId)
  if(!host)throw Error('Bezugsbauteil für abgeleitetes Maß fehlt.')
  return resolvedSurveyValue(host,state.from.key,document,new Set([...seen,token]))
}
export function resolvedArchitecturalFeature(feature,document){
  if(!document)return feature
  const measurements=Object.fromEntries(Object.keys(feature.measurements).map(key=>[key,resolvedSurveyValue(feature,key,document)])),placement={...(feature.placement||defaultPlacement())}
  for(const [key,rule] of Object.entries(feature.placementRules||{})){
    const host=document.features.find(f=>f.id===rule.featureId)
    if(!host)throw Error('Positionsbezug fehlt.')
    placement[key]=(rule.base||0)+resolvedSurveyValue(host,rule.key,document)
  }
  return {...feature,measurements,placement}
}
export function measurementLetter(index){let result='';for(let n=index+1;n>0;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;return result}
export function prepareFieldSurvey(document,name='Raum',roomId='survey-room'){
  const source=document||{version:1,features:[]},rooms=source.rooms?.length?source.rooms:[{id:roomId,label:'R1',name,wallIds:source.features.filter(f=>['wall','knee','sloped-wall'].includes(f.kind)).map(f=>f.id),checks:{},notes:''}]
  let nextLetter=source.survey?.nextLetter||0
  const features=source.features.map((feature,index)=>{
    const room=rooms.find(r=>r.id===feature.roomId)||rooms[0],letters={...feature.measurementLetters},state={...feature.measurementState}
    const keys=architecturalFields(feature).map(f=>f.key)
    if(feature.attachment&&!['water','drain','socket','connection','floor','wall','knee','roof','slope'].includes(feature.kind))keys.push('LOC_X','LOC_Y')
    for(const key of keys){if(!letters[key])letters[key]=measurementLetter(nextLetter++);if(!state[key])state[key]={status:'estimated',estimate:key==='LOC_X'?feature.placement?.x||0:key==='LOC_Y'?feature.placement?.y||0:feature.measurements[key]}}
    return {...feature,roomId:room.id,measurementPrefix:feature.measurementPrefix||room.label+'-F'+(index+1),measurementLetters:letters,measurementState:state}
  })
  return {...source,rooms,features,survey:{...source.survey,revision:source.survey?.revision||1,nextLetter}}
}
export function createFieldRoom(document,name,id){
  const source=document||{version:1,features:[]},number=(source.rooms?.length||0)+1,label='R'+number,origin=source.features.length?Math.round(workspaceBounds(source,[]).x+workspaceBounds(source,[]).w+1000):0,W=5000,D=4000,H=2500,T=150
  const wallIds=[1,2,3,4].map(n=>id+'-wall-'+n),floorId=id+'-floor'
  const placements=[{x:origin,y:0,z:0,rotation:0},{x:origin,y:0,z:D,rotation:90},{x:origin+W,y:0,z:D,rotation:180},{x:origin+W,y:0,z:0,rotation:-90}]
  const walls=wallIds.map((wallId,i)=>({id:wallId,kind:'wall',roomId:id,wallId:label+'-W'+(i+1),measurementPrefix:label+'-W'+(i+1),measurements:{W:i%2?D:W,H,T},placement:placements[i],cutaway:i===2,measurementState:{
    ...(i>0?{H:{status:'derived',from:{featureId:wallIds[0],key:'H'}},T:{status:'derived',from:{featureId:wallIds[0],key:'T'}}}:{}),
    ...(i>1?{W:{status:'derived',from:{featureId:wallIds[i===2?0:1],key:'W'}}}:{})
  },placementRules:{...(i>=2?{x:{featureId:wallIds[0],key:'W',base:origin}}:{}),...([1,2].includes(i)?{z:{featureId:wallIds[1],key:'W'}}:{})}}))
  const floor={id:floorId,kind:'floor',roomId:id,measurementPrefix:label+'-B',measurements:{W,D,T:50},placement:{...defaultPlacement(),x:origin},measurementState:{W:{status:'derived',from:{featureId:wallIds[0],key:'W'}},D:{status:'derived',from:{featureId:wallIds[1],key:'W'}},T:{status:'derived'}}}
  const room={id,label,name,wallIds,floorId,checks:{},notes:''}
  return prepareFieldSurvey({...source,rooms:[...(source.rooms||[]),room],features:[...source.features,...walls,floor]},name,id)
}
export function surveyMeasurements(document,roomId,includeChecks=true){
  const room=document?.rooms?.find(r=>r.id===roomId)
  if(!room)return []
  const result=[]
  for(const feature of document.features.filter(f=>f.roomId===roomId)){
    const effective=resolvedArchitecturalFeature(feature,document),geometry=architecturalGeometry(feature,document),frame=architecturalFrame(feature,document)
    for(const field of architecturalFields(effective)){
      const dim=geometry.dimensions.find(d=>d.key===field.key),state=feature.measurementState?.[field.key]||{status:'estimated'}
      if(!dim)continue
      result.push({id:(feature.measurementPrefix||feature.id)+'.'+field.key,letter:feature.measurementLetters?.[field.key]||field.key,featureId:feature.id,key:field.key,description:architecturalTemplates[feature.kind].label+' · '+field.label,unit:field.unit,value:field.value,status:state.status||'estimated',estimate:state.estimate??feature.measurements[field.key],start:framePoint(dim.a,frame),end:framePoint(dim.b,frame),localStart:dim.a,localEnd:dim.b,views:dim.views,roomId})
    }
    if(feature.attachment&&!['water','drain','socket','connection','floor','wall','knee','roof','slope'].includes(feature.kind))for(const [key,axis,label] of [['LOC_X',0,'Abstand ab Bezugsbauteil'],['LOC_Y',1,'Höhe / Abstand ab Bezugskante']]){
      const value=effective.placement?.[['x','y'][axis]]||0,localStart=[0,0,0];localStart[axis]=-value
      const state=feature.measurementState?.[key]||{status:'estimated'}
      result.push({id:(feature.measurementPrefix||feature.id)+'.'+key,letter:feature.measurementLetters?.[key]||key,featureId:feature.id,key,description:architecturalTemplates[feature.kind].label+' · '+label,unit:'mm',value,status:state.status,estimate:state.estimate??value,start:framePoint(localStart,frame),end:frame.origin,localStart,localEnd:[0,0,0],views:axis===0?['front','top','iso']:['front','side','iso'],roomId,placementKey:axis===0?'x':'y'})
    }
  }
  if(includeChecks){
    const walls=room.wallIds.map(id=>document.features.find(f=>f.id===id)).filter(Boolean),floor=document.features.find(f=>f.id===room.floorId)||document.features.find(f=>f.roomId===roomId&&f.kind==='floor')
    const W=walls[0]?resolvedArchitecturalFeature(walls[0],document).measurements.W:floor?.measurements.W,D=walls[1]?resolvedArchitecturalFeature(walls[1],document).measurements.W:floor?.measurements.D
    if(floor&&W&&D)for(const [key,letter,a,b] of [['diagonalA','Q1',[0,0,0],[W,0,D]],['diagonalB','Q2',[W,0,0],[0,0,D]]])result.push({id:room.label+'.'+letter,letter,featureId:floor.id,key,description:'Kontrolle · Raumdiagonale '+(key==='diagonalA'?'1–3':'2–4'),unit:'mm',value:Math.round(Math.hypot(W,D)),actual:room.checks?.[key]??null,status:'verification',optional:true,start:architecturalWorldPoint(a,floor,document),end:architecturalWorldPoint(b,floor,document),localStart:a,localEnd:b,views:['top','iso'],roomId})
    for(const [index,wall] of walls.entries()){
      const m=resolvedArchitecturalFeature(wall,document).measurements
      for(const [key,description,a,b] of [['heightFar','Höhe am anderen Wandende',[m.W,0,0],[m.W,m.H,0]],['wallDiagonal','Wanddiagonale',[0,0,0],[m.W,m.H,0]]]){
        const checkKey=wall.id+'-'+key,value=Math.round(Math.hypot(...b.map((v,i)=>v-a[i])))
        result.push({id:(wall.wallId||wall.measurementPrefix)+'.'+key,letter:'Q'+(index+1)+(key==='heightFar'?'H':'D'),featureId:wall.id,key:checkKey,description:'Kontrolle · '+description,unit:'mm',value,actual:room.checks?.[checkKey]??null,status:'verification',optional:true,start:architecturalWorldPoint(a,wall,document),end:architecturalWorldPoint(b,wall,document),localStart:a,localEnd:b,views:['front','iso'],roomId})
      }
    }
  }
  return result
}
export function surveyWarnings(document){
  const warnings=[]
  for(const room of document?.rooms||[]){
    for(const measure of surveyMeasurements(document,room.id,true))if(measure.optional&&measure.actual!==null&&Math.abs(measure.actual-measure.value)>10)warnings.push({roomId:room.id,measurementId:measure.id,message:measure.description+': '+measure.actual+' mm gemessen, '+measure.value+' mm rechnerisch. Abweichung prüfen; Geometrie unverändert.'})
    for(const f of document.features.filter(f=>f.roomId===room.id&&f.kind==='niche'&&f.attachment)){const host=document.features.find(h=>h.id===f.attachment.hostId);if(host&&f.measurements.D>resolvedArchitecturalFeature(host,document).measurements.T)warnings.push({roomId:room.id,message:'Nische '+f.measurementPrefix+' ist tiefer als die zugeordnete Wandstärke. Wandaufbau prüfen.'})}
    const a=room.checks?.diagonalA,b=room.checks?.diagonalB
    if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)>10)warnings.push({roomId:room.id,message:'Die Raumdiagonalen unterscheiden sich. Rechtwinkligkeit und Eckpunkte prüfen.'})
  }
  return warnings
}
export function surveyFurnitureConflicts(document,groups){
  const conflicts=[]
  for(const group of groups){
    const bounds=furnitureGroupBounds(group),corners=bounds.corners.flatMap(p=>[[p[0],group.placement.y,p[2]],[p[0],bounds.h,p[2]]])
    for(const feature of document?.features||[]){
      const f=resolvedArchitecturalFeature(feature,document),m=f.measurements,frame=architecturalFrame(f,document),local=corners.map(p=>{const delta=p.map((v,i)=>v-frame.origin[i]);return frame.axes.map(axis=>axis.reduce((sum,v,i)=>sum+v*delta[i],0))})
      let conflict=false
      if(f.kind==='slope')conflict=local.some(p=>p[0]>=0&&p[0]<=m.W&&p[2]>=0&&p[2]<=m.D&&p[1]>m.H+m.G*p[2]/m.D-m.T*Math.hypot(m.D,m.G)/m.D)
      if(['radiator','clearance','column','pipe','protrusion'].includes(f.kind)){
        const width=m.W||m.P,depth=m.D||m.P
        const min=[0,1,2].map(i=>Math.min(...local.map(p=>p[i]))),max=[0,1,2].map(i=>Math.max(...local.map(p=>p[i])))
        conflict=min[0]<width&&max[0]>0&&min[1]<m.H&&max[1]>0&&min[2]<depth&&max[2]>0
      }
      if(group.attachment?.hostId===f.id&&['wall','knee','sloped-wall'].includes(f.kind)){
        if(local.some(p=>p[0]<-1||p[0]>m.W+1))conflict=true
      }
      if(conflict)conflicts.push({groupId:group.id,featureId:f.id,message:group.name+' · Konflikt mit '+architecturalTemplates[f.kind].label+' prüfen (Hüllraumprüfung).'} )
    }
  }
  return conflicts
}

function clipArchitecturalPolygon(points,x0,y0,x1,y1){
  let polygon=points.map(p=>p.slice())
  for(const [axis,bound,sign] of [[0,x0,1],[0,x1,-1],[1,y0,1],[1,y1,-1]]){
    const next=[]
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],insideA=(a[axis]-bound)*sign>=-1e-8,insideB=(b[axis]-bound)*sign>=-1e-8
      if(insideA)next.push(a)
      if(insideA!==insideB){const t=(bound-a[axis])/(b[axis]-a[axis]);next.push(a.map((v,j)=>v+t*(b[j]-v)))}
    }
    polygon=next
  }
  return polygon.filter((p,i)=>!i||Math.hypot(p[0]-polygon[i-1][0],p[1]-polygon[i-1][1])>1e-7)
}

export function decorationLocalPlacement(group,decoration){
  const placement={...decoration.placement},host=group.items.find(a=>a.instanceId===decoration.attachment?.itemId)
  if(host){placement.x+=host.x;placement.y+=host.y+(decoration.attachment.surface==='top'?visualHeight(host):0)}
  return placement
}
export function decorationFrame(group,decoration){
  const local=decorationLocalPlacement(group,decoration),origin=placedPoint([local.x,local.y,local.z],group.placement),angle=(group.placement.rotation+local.rotation)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
  return {origin,axes:[[c,0,-s],[0,1,0],[s,0,c]]}
}
