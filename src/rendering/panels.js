import {productShape} from './product-shapes.js'
import {joineryPanels} from '../domain/joinery.js'
import {storagePlan} from '../domain/storage.js'
import {product,variant,placeable,products} from '../domain/model.js'

const palette={'Fichte Grau':'#99948c','Fichte Weiß':'#f4f1e7','Fichte Natur':'#e5bc89',pastellblau:'#9fcadd',pastellgrün:'#aed3b1',pastellgelb:'#f4da96',pastellrot:'#e49890',himbeerrot:'#c03f52',grasgrün:'#74a840',orange:'#e67936',gelb:'#fae331',goldgelb:'#edb42f',dunkelrot:'#9d3631',dunkelgrau:'#515452',weiß:'#faf7ed',Tafellack:'#323733'}
export const color=a=>palette[variant(a).color]||'#cdaa82'

// Material families follow WERKHAUS material descriptions. Optical values and
// grain direction are illustrative, not manufacturer-calibrated swatches.
export function surface(a){
  const p=product(a),name=p.name,finish=variant(a).color||''
  const material=/PET/.test(name)?'plastic':/Birke/.test(name)?'birch':
    p.category==='box'||/Fichte/.test(finish)?'spruce':'mdf'
  return {material,finish:/Weiß|weiß/.test(finish)?'white':/Grau|grau/.test(finish)?'gray':
    !finish||/Natur/.test(finish)?'natural':'color'}
}

// Inserts are illustrated in a compatible box; list-only items have no diagram.
export function illustration(p) {
  if(placeable(p))return {id:p.id,v:0}
  const host=p.category==='insert' && p.fits?.map(id=>products.get(id)).find(q=>q && placeable(q))
  return host?{id:host.id,v:host.id==='wh5008'?2:0,insert:{id:p.id,v:0}}:p.schematic==='envelope'?{id:p.id,v:0}:null
}

// Open storage bins share their measured envelope in both 2D and 3D.
// Sheet thickness, flexible dividers and front-frame width remain visual estimates.
export function storagePanels(a){
  const p=product(a),{w,h,d}=p,t=3,fill=color(a),finish=surface(a).finish,parts=[]
  const wallHeight=h-8
  function part(x,y,z,w,h,d,extra={}){parts.push({x,y,z,w,h,d,fill,opacity:1,material:'mdf',finish,grain:'y',...extra})}
  part(0,0,0,w,t,d)
  part(0,t,0,t,wallHeight-t,d)
  part(w-t,t,0,t,wallHeight-t,d)
  part(t,t,0,w-2*t,wallHeight-t,t)
  for(const x of [0,w-t])for(const z of [Math.round(d*.22),Math.round(d*.72)])part(x,wallHeight,z,t,8,18)
  if(a.id==='wb8590'){
    const border=12
    part(t,t,d-t,w-2*t,border,t)
    part(t,wallHeight-border,d-t,w-2*t,border,t)
    part(t,t+border,d-t,border,wallHeight-border*2-t,t)
    part(w-t-border,t+border,d-t,border,wallHeight-border*2-t,t)
    part(t+border,t+border,d-2,w-2*(t+border),wallHeight-2*border-t,1,{material:'plastic',fill:'#d7e3e7',opacity:.28,role:'window'})
  }else{
    part(t,t,d-t,w-2*t,wallHeight-t,t)
    if(a.id==='wb8513'||a.id==='wb8512'){
      for(const depth of [d/3,2*d/3])part(t,t,Math.round(depth),w-2*t,h*.7,t)
      part(w*.2,h*.6,d-1,w*.6,h*.2,1,{material:'plastic',fill:'#dbe3e4',opacity:.45})
    }
  }
  const loopWidth=Math.min(34,w*.35),loopX=(w-loopWidth)/2
  for(const y of [2,8])part(loopX,y,d-1,loopWidth,1.5,1,{fill:'#272722',material:'rubber'})
  for(const x of [loopX,loopX+loopWidth-1.5])part(x,2,d-1,1.5,7.5,1,{fill:'#272722',material:'rubber'})
  return parts
}

// Local lower-left origin, back at z=0. Panel thicknesses are visual estimates.
function basePanels(a) {
  if(product(a).storageBox)return storagePanels(a)
  const special=productShape(product(a),color(a))
  if(special)return special.map(p=>({...p,finish:surface(a).finish}))
  const {w,h,d,category}=product(a), c=color(a), parts=[]
  let activeSurface=surface(a)
  function part(x,y,z,w,h,d,fill=c,opacity=1) {
    const size=[w,h,d],grain='xyz'[size.indexOf(Math.max(...size))]
    parts.push({x,y,z,w,h,d,fill,opacity,...activeSurface,grain})
  }
  if(category!=='box') part(0,0,0,w,h,d)
  else {
    const t=15,W=w-45,H=h-45
    part(22,22,0,W,H,9,c)
    part(7,7,0,t,h-15,d)
    parts.at(-1).slots=[{u:d*.66-8,v:(h-15)/2-36,w:16,h:72,r:7}]
    part(w-23,7,0,t,h-15,d)
    parts.at(-1).slots=[{u:d*.66-8,v:(h-15)/2-36,w:16,h:72,r:7}]
    part(22,7,0,W,t,d)
    part(22,h-23,0,W,t,d)
    if(a.insert){
      activeSurface=surface(a.insert)
      if(/Schublad/.test(product(a.insert).name)&&/PET/.test(product(a.insert).name))activeSurface={material:'mdf',finish:'natural'}
      const insert=product(a.insert),name=insert.name, fill=color(a.insert)
      const grid=name.match(/(\d)x(\d)/)
      const n=Number(name.match(/(\d)er-/)?.[1]||2)
      const cols=grid?+grid[1]:/längs|Kreuz/.test(name)?n:1
      const rows=grid?+grid[2]:/längs/.test(name)?1:n
      const iw=insert.w||W,ih=insert.h||H,it=8
      const ix=Math.floor((w-iw)/2),iy=Math.floor((h-ih)/2)
      const depth=insert.d||insert.compartment?.d||d-10,iz=Math.max(0,Math.min(10,d-depth))
      function frame(){
        part(ix,iy,iz,it,ih,depth,'#cdaa82')
        part(ix+iw-it,iy,iz,it,ih,depth,'#cdaa82')
        part(ix+it,iy,iz,iw-2*it,it,depth,'#cdaa82')
        part(ix+it,iy+ih-it,iz,iw-2*it,it,depth,'#cdaa82')
      }
      const insertShape=productShape(insert,fill)
      if(insertShape && ['wb8520','wb8599','wb8581set'].includes(insert.id)){
        const units=insert.id==='wb8581set'?2:1
        const gap=units>1?8:0
        const base=Math.floor((h-(ih*units+gap*(units-1)))/2)
        for(let unit=0;unit<units;unit++)for(const p of insertShape)
          parts.push({...p,x:p.x+ix,y:p.y+base+unit*(ih+gap),z:p.z+iz,finish:activeSurface.finish})
      }else if(insert.layout){
        frame()
        for(let j=1;j<insert.layout.rows;j++)part(ix+it,iy+it+(ih-2*it)*j/insert.layout.rows-it/2,iz,iw-2*it,it,depth,fill)
      }else if(/Rollo/.test(name)){
        frame()
        part(ix+it,iy+ih/2-it/2,iz,iw-2*it,it,depth,'#cdaa82')
        const cover=ih*.55,bottom=iy+ih-cover,slats=12
        for(let i=0;i<slats;i++)part(ix+it,bottom+i*cover/slats,iz+depth-4,iw-2*it,cover/slats-.65,4,fill)
        part(ix+iw/2-25,bottom+7,iz+depth,50,5,4,fill)
      }else if(/Klappe/.test(name)){
        frame()
        for(const row of [1,2])part(ix+it,iy+it+(ih-2*it)*row/3-it/2,iz,iw-2*it,it,depth,'#cdaa82')
        const start=parts.length
        part(ix,iy,iz+depth-5,iw,ih,5,fill)
        parts.at(-1).slots=[{u:iw/2-8,v:20,w:16,h:16,r:8}]
        part(ix+iw/2-8,iy+20,iz+depth-5,16,16,1,'#42382e')
        parts.at(-1).shape='disc'
        for(const panel of parts.slice(start))Object.assign(panel,{role:'door',hingeAxis:'x',hingeY:iy+ih,hingeX:ix,hingeZ:iz+depth-2.5})
      }else if(/Tür|Kiste|Papierkorb/.test(name)){
        const start=parts.length
        part(ix,iy,d-10,iw,ih,10,fill,/PET/.test(name)?.45:1)
        part(ix+iw-30,iy+ih/2,d-1,15,15,1,'#42382e')
        if(/Tür/.test(name)){
          parts[start].slots=[{u:iw-30,v:ih/2,w:15,h:15,r:7.5}]
          Object.assign(parts[start+1],{shape:'disc'})
        }
        if(/Tür/.test(name))for(const panel of parts.slice(start))Object.assign(panel,{role:'door',hingeX:ix,hingeZ:d-5})
      }else if(/Schublad/.test(name)){
        frame()
        const cw=(iw-2*it)/cols,ch=(ih-2*it)/rows
        for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
          const fw=cw-4,fh=ch-4,pet=/PET/.test(name)
          part(ix+it+i*cw+2,iy+it+j*ch+2,iz+depth-4,fw,fh,4,pet?'#d9e3e5':fill,pet?.45:1)
          const radius=Math.min(13,fw*.13,fh*.2)
          const notch=Array.from({length:13},(_,k)=>[fw/2+radius*Math.cos(k*Math.PI/12),fh-radius*Math.sin(k*Math.PI/12)])
          Object.assign(parts.at(-1),{shape:'profile',profilePlane:'xy',profile:[[0,0],[fw,0],[fw,fh],...notch,[0,fh]],...(pet?{material:'plastic'}:{})})
        }
      }else if(/Kreuz/.test(name)){
        frame()
        const innerW=iw-2*it,innerH=ih-2*it
        const length=Math.hypot(innerW-it,innerH-it),angle=Math.atan2(innerH-it,innerW-it)
        for(const direction of [-1,1]){
          part(ix+iw/2-length/2,iy+ih/2-it/2,iz,length,it,depth,fill)
          parts.at(-1).rotationZ=direction*angle
        }
      }else{
        frame()
        for(let i=1;i<cols;i++)part(ix+it+(iw-2*it)*i/cols-it/2,iy+it,iz,it,ih-2*it,depth,fill)
        for(let j=1;j<rows;j++)part(ix+it,iy+it+(ih-2*it)*j/rows-it/2,iz,iw-2*it,it,depth,fill)
      }
    }
    if(a.door){
      activeSurface=surface(a.door)
      const fill=color(a.door),opacity=/PET/.test(product(a.door).name)?.45:1
      const start=parts.length,door=product(a.door),dw=door.w||W,dh=door.h||H
      const dx=Math.floor((w-dw)/2),dy=Math.floor((h-dh)/2)
      part(dx,dy,d-10,dw,dh,10,fill,opacity)
      part(dx+dw-30,dy+dh/2,d-1,15,15,1,'#42382e')
      parts[start].slots=[{u:dw-30,v:dh/2,w:15,h:15,r:7.5}]
      Object.assign(parts[start+1],{shape:'disc'})
      for(const panel of parts.slice(start))Object.assign(panel,{role:'door',hingeX:dx,hingeZ:d-5})
    }
  }
  if(category==='box')parts.push(...joineryPanels(product(a),c).map(p=>({...p,finish:surface(a).finish})))
  if(a.storage?.length){
    for(const entry of storagePlan(a).placements)for(const p of storagePanels(entry))
      parts.push({...p,x:p.x+entry.x,y:p.y+entry.y,z:p.z+entry.z})
  }
  return parts
}
// A made-to-measure seat pad is a visible planned accessory, not a catalog SKU.
export function panels(a){
  const result=basePanels(a)
  if(a.cushion){
    const {w,h,d}=product(a)
    result.push({x:0,y:h,z:0,w,h:a.cushion.h,d,fill:'#d7c8b3',opacity:1,
      material:'fabric',finish:'natural',grain:'x',role:'cushion'})
  }
  return result
}
export function face(a,{back=false}={}) {
  const faces=panels(a).flatMap(p=>panelFaces(p).map(points=>({p,points,normal:surfaceNormal(points)})))
    .filter(({normal})=>back?normal[2]<-1e-8:normal[2]>1e-8)
    .sort((a,b)=>(back?-1:1)*(a.points.reduce((n,p)=>n+p[2],0)/a.points.length-b.points.reduce((n,p)=>n+p[2],0)/b.points.length))
  return faces.map(({p,points})=>`<polygon points="${points.map(point=>point.slice(0,2).join(',')).join(' ')}" fill="${p.fill}" fill-opacity="${p.opacity}" stroke="#493822" stroke-opacity=".48" stroke-width="1.5"/>`).join('')
}


// Marker envelopes are graphic symbols, not measured hardware or screw positions.
export function connectionMarkers(connections){
  return connections.map(connection=>{
    const kind=connection.kind
    const [w,h]=kind==='long'?[20,220]:kind==='short'?[120,18]:[70,30]
    return {...connection,x:connection.x-w/2,y:connection.y-h/2,z:-12,w,h,d:6,
      fill:kind==='long'?'#00b8e4':kind==='short'?'#36bf4b':'#f1df30',opacity:1,
      material:'plastic',finish:'color',grain:kind==='long'?'y':'x'}
  })
}


export function panelPoint(p,x,y,z){
  let X=x-(p.x+p.w/2),Y=y-(p.y+p.h/2),Z=z-(p.z+p.d/2)
  const rz=p.rotationZ||0,ry=p.rotationY||0,rx=p.rotationX||0
  let a=X*Math.cos(rz)-Y*Math.sin(rz),b=X*Math.sin(rz)+Y*Math.cos(rz)
  X=a;Y=b
  a=X*Math.cos(ry)+Z*Math.sin(ry);b=-X*Math.sin(ry)+Z*Math.cos(ry)
  X=a;Z=b
  a=Y*Math.cos(rx)-Z*Math.sin(rx);b=Y*Math.sin(rx)+Z*Math.cos(rx)
  Y=a;Z=b
  return [X+p.x+p.w/2,Y+p.y+p.h/2,Z+p.z+p.d/2]
}

// Closed surface polygons shared by the front view and catalog thumbnails.
export function panelFaces(p){
  const {x,y,z,w,h,d}=p
  let faces=[]
  if(p.shape==='profile'){
    const plane=p.profilePlane,axes=[...plane],remaining='xyz'.split('').find(axis=>!plane.includes(axis))
    const offsets={x,y,z},sizes={x:w,y:h,z:d}
    const at=(point,depth)=>{
      const a={...offsets};a[axes[0]]+=point[0];a[axes[1]]+=point[1];a[remaining]+=depth
      return [a.x,a.y,a.z]
    }
    let profile=p.profile
    const area=profile.reduce((sum,a,i)=>{const b=profile[(i+1)%profile.length];return sum+a[0]*b[1]-b[0]*a[1]},0)
    if((area>0)!==(plane!=='xz'))profile=profile.slice().reverse()
    faces.push(profile.map(point=>at(point,0)).reverse(),profile.map(point=>at(point,sizes[remaining])))
    for(let i=0;i<profile.length;i++){
      const a=profile[i],b=profile[(i+1)%profile.length]
      faces.push([at(a,0),at(b,0),at(b,sizes[remaining]),at(a,sizes[remaining])])
    }
  }else if(p.shape==='disc'){
    const ring=Array.from({length:24},(_,i)=>[x+w/2+w/2*Math.cos(i*Math.PI/12),y+h/2+h/2*Math.sin(i*Math.PI/12)])
    faces.push(ring.map(([X,Y])=>[X,Y,z]).reverse(),ring.map(([X,Y])=>[X,Y,z+d]))
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      faces.push([[...a,z],[...b,z],[...b,z+d],[...a,z+d]])
    }
  }else{
    faces=[[[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]],
      [[x,y,z],[x,y+h,z],[x+w,y+h,z],[x+w,y,z]],
      [[x,y+h,z],[x,y+h,z+d],[x+w,y+h,z+d],[x+w,y+h,z]],
      [[x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d]],
      [[x+w,y,z],[x+w,y+h,z],[x+w,y+h,z+d],[x+w,y,z+d]],
      [[x,y,z],[x,y,z+d],[x,y+h,z+d],[x,y+h,z]]]
  }
  return faces.map(face=>face.map(([X,Y,Z])=>panelPoint(p,X,Y,Z)))
}

export function surfaceNormal(points){
  const [a,b,c]=points
  const u=b.map((value,i)=>value-a[i]),v=c.map((value,i)=>value-a[i])
  return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
}

// Rear straps follow the photographed construction, with illustrative lengths,
// thicknesses and screw locations. Counts come exclusively from connectionPlan.
export function rearHardwarePanels(connections){
  return connections.flatMap(connection=>{
    const {kind,x,y}=connection
    const [w,h]=kind==='long'?[24,220]:kind==='short'?[120,24]:[100,42]
    const strap={x:x-w/2,y:y-h/2,z:-14,w,h,d:8,fill:'#dcc49b',opacity:1,
      material:'spruce',finish:'natural',grain:kind==='long'?'y':'x',role:'connector',kind}
    if(kind==='spacer')strap.slots=[{u:w*.24,v:h*.3,w:w*.52,h:h*.4,r:1}]
    const screws=[-.28,.28].map(offset=>({x:x-3+(kind==='long'?0:w*offset),y:y-3+(kind==='long'?h*offset:0),z:-16,w:6,h:6,d:2,
      fill:'#73777a',opacity:1,material:'metal',finish:'natural',grain:'x',shape:'disc',role:'connector',kind}))
    return [strap,...screws]
  })
}

export function thumbnail(a){
  const {w,h,d}=product(a),dx=d*.35,dy=d*.21
  const project=([X,Y,Z])=>[X+(d-Z)*.35,h-Y+dy-(d-Z)*.21].join(',')
  const faces=panels(a).flatMap(p=>panelFaces(p).map(points=>({points,p,normal:surfaceNormal(points)})))
    .filter(({normal:n})=>n[0]*.35+n[1]*.21+n[2]>1e-8)
    .sort((a,b)=>a.points.reduce((n,p)=>n+p[0]*.35+p[1]*.21+p[2],0)/a.points.length-b.points.reduce((n,p)=>n+p[0]*.35+p[1]*.21+p[2],0)/b.points.length)
  const shapes=faces.map(({points,p,normal})=>{
    const shade=Math.abs(normal[1])>Math.abs(normal[2])?1.08:Math.abs(normal[0])>Math.abs(normal[2])?.72:1
    return `<polygon points="${points.map(project).join(' ')}" fill="${p.fill}" fill-opacity="${p.opacity}" stroke="#40392e" stroke-opacity=".35" stroke-width="1" style="filter:brightness(${shade})"/>`
  }).join('')
  return `<svg viewBox="-4 -4 ${w+dx+8} ${h+dy+8}" aria-label="Schematische Produktansicht">${shapes}</svg>`
}

// Adapt the shared architectural prisms to the existing renderer's panel schema.
export function architecturalPanels(geometry){
  return geometry.volumes.map(volume=>{
    const min=[0,1].map(i=>Math.min(...volume.outline.map(p=>p[i]))),max=[0,1].map(i=>Math.max(...volume.outline.map(p=>p[i])))
    const [x,y,z]=volume.origin,xy=volume.plane==='xy',yz=volume.plane==='yz',glass=volume.kind==='glass',clearance=volume.kind==='clearance'
    return {shape:'profile',profilePlane:volume.plane,profile:volume.outline.map(p=>p.map((v,i)=>v-min[i])),
      x:x+(yz?0:min[0]),y:y+(xy?min[1]:yz?min[0]:0),z:z+(xy?0:min[1]),w:yz?volume.depth:max[0]-min[0],h:xy?max[1]-min[1]:yz?max[0]-min[0]:volume.depth,d:xy?volume.depth:max[1]-min[1],
      fill:glass?'#9cc7d1':volume.kind==='stone'?'#a1a7a5':clearance?'#dca640':volume.kind==='connection'?'#477b85':volume.kind==='frame'?'#d8bd94':volume.kind==='roof'?'#d5b78b':volume.kind==='floor'?'#b68c5e':'#e5e2dc',
      opacity:glass?.26:clearance?.12:1,material:glass?'glass':volume.kind==='floor'?'parquet':['frame','roof'].includes(volume.kind)?'spruce':'mdf',finish:'natural',grain:'x'}
  })
}
