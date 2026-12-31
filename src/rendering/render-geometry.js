import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {panels} from './panels.js'
import {positioned} from '../domain/model.js'

// Slot coordinates run from the minimum corner along Z/Y, X/Z or X/Y.
function extrudedPanel(size,axis,profile,slots=[]){
  const width=size[axis===0?2:0],height=size[axis===1?2:1],depth=size[axis]
  const outline=new T.Shape()
  if(profile){
    // YZ polygons name height first, unlike side grip descriptors (depth first).
    const points=profile.map(([u,v])=>axis===0?new T.Vector2(v,u):new T.Vector2(u,v))
    outline.setFromPoints(points)
  }else outline.moveTo(0,0).lineTo(0,height).lineTo(width,height).lineTo(width,0)
  outline.closePath()
  for(const {u,v,w,h,r=0} of slots){
    const radius=Math.max(0,Math.min(r,w/2,h/2))
    const path=new T.Path()
    path.moveTo(u+radius,v)
    // Quarter circles also support capsule slots with no straight end segment.
    const corners=[[u+w-radius,v+radius],[u+w-radius,v+h-radius],
      [u+radius,v+h-radius],[u+radius,v+radius]]
    corners.forEach(([x,y],i)=>{
      if(radius)path.absarc(x,y,radius,(i-1)*Math.PI/2,i*Math.PI/2,false)
      else path.lineTo(x,y)
    })
    path.closePath()
    outline.holes.push(path)
  }
  // Inset the bevel into the board so neither the stock nor the throat grows.
  const bevel=Math.min(.75,depth*.15)
  const g=new T.ExtrudeGeometry(outline,{depth:depth-2*bevel,curveSegments:5,
    bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:2})
  g.translate(-width/2,-height/2,bevel-depth/2)
  if(axis===0)g.rotateY(-Math.PI/2)
  if(axis===1)g.rotateX(Math.PI/2)
  return g
}

export function panelGeometry({w,h,d,grain,material,shape,slots,profilePlane,profile}){
  // Local front normal is +Z. Grip discs are visual symbols only.
  if(shape==='disc'){
    return new T.CylinderGeometry(.5,.5,1,32).rotateX(Math.PI/2).scale(w,h,d)
  }
  if(shape==='ring'){
    const tube=Math.min(.2,d/(2*Math.min(w,h)))
    return new T.TorusGeometry(.5-tube,tube,8,24).scale(w,h,d/(2*tube))
  }
  const size=[w,h,d],thin=size.indexOf(Math.min(...size))
  let along='xyz'.indexOf(grain??'?')
  if(along<0||along===thin)along=thin===0?1:0
  const across=3-thin-along
  const extruded=shape==='profile'||slots?.length
  const depthAxis=shape==='profile'?['yz','xz','xy'].indexOf(profilePlane):thin
  const g=extruded?extrudedPanel(size,depthAxis,profile,slots):
    new RoundedBoxGeometry(w,h,d,2,Math.min(material==='fabric'?9:1.15,size[thin]*.17))
  const {uv,position,normal}=g.attributes
  function project(axis,start,count){
    const edge=axis!==thin&&material==='spruce'
    const u=axis===along?across:along,v=axis===thin?across:thin
    for(let i=start;i<start+count;i++){
      uv.setXY(i,position.getComponent(i,u)/600+.5,
        position.getComponent(i,v)/(edge?size[thin]:256)+.5)
    }
    return edge?(axis===along?2:1):0
  }
  if(!extruded){
    // RoundedBoxGeometry retains BoxGeometry's paired ±X, ±Y, ±Z faces.
    g.clearGroups()
    const count=position.count/3
    for(let axis=0;axis<3;axis++)g.addGroup(axis*count,count,project(axis,axis*count,count))
    return g
  }
  // Caps come first. The extrusion axis can differ from the stock's thin
  // axis, e.g. a sloped writing surface extruded across the full width.
  const capCount=g.groups[0].count,groups=[[],[],[]]
  const u=(depthAxis+1)%3,v=(depthAxis+2)%3
  g.clearGroups()
  for(let i=0;i<position.count;i+=3){
    const side=Math.abs(normal.getComponent(i,u))>Math.abs(normal.getComponent(i,v))?u:v
    const index=project(i<capCount?depthAxis:side,i,3)
    groups[index].push(i,i+1,i+2)
  }
  g.setIndex(groups.flat())
  let start=0
  groups.forEach((indices,index)=>{
    if(indices.length)g.addGroup(start,indices.length,index)
    start+=indices.length
  })
  return g
}

// Left doors and top flaps both swing toward positive Z (the front).
const doorRotation=new T.Matrix4().makeRotationY(-100*Math.PI/180)
const flapRotation=new T.Matrix4().makeRotationX(-100*Math.PI/180)
const panelAngles=new T.Euler()
export function panelTransform(matrix,{owner,p,x,y,z},open){
  matrix.makeRotationFromEuler(panelAngles.set(p.rotationX??0,p.rotationY??0,p.rotationZ??0))
  if(!open)return matrix.setPosition(x,y,z)
  const flap=p.hingeAxis==='x'
  const hx=flap?0:owner.x+p.hingeX,hy=flap?owner.y+p.hingeY:0,hz=p.hingeZ
  matrix.setPosition(x-hx,y-hy,z-hz).premultiply(flap?flapRotation:doorRotation)
  matrix.elements[12]+=hx
  matrix.elements[13]+=hy
  matrix.elements[14]+=hz
  return matrix
}

export function assembly(scene,finishes){
  const geometries=new Map(),batches=new Map()
  const cache=new WeakMap(),matrix=new T.Matrix4()
  const openDoors=new WeakSet(),doors=new Map()
  function place(mesh,i,part,open){
    panelTransform(matrix,part,open)
    if(mesh.isInstancedMesh){
      mesh.setMatrixAt(i,matrix)
      mesh.boundingSphere=null
      mesh.instanceMatrix.needsUpdate=true
    }else{
      matrix.decompose(mesh.position,mesh.quaternion,mesh.scale)
    }
  }
  function toggleDoor(owner){
    const slots=doors.get(owner)
    if(!slots)return false
    const open=!openDoors.has(owner)
    if(open)openDoors.add(owner)
    else openDoors.delete(owner)
    for(const {mesh,i,part} of slots)place(mesh,i,part,open)
    return true
  }
  function describe(a,worldPanels){
    if(!cache.has(a))cache.set(a,(worldPanels??panels(a)).map(p=>{
      const shape=[p.shape,p.w,p.h,p.d,p.grain,p.material,p.profilePlane,JSON.stringify(p.profile),JSON.stringify(p.slots)].join('/')
      const key=[shape,p.fill,p.finish,p.opacity].join('/')
      return {owner:a,p,shape,key,x:a.x+p.x+p.w/2,y:a.y+p.y+p.h/2,z:p.z+p.d/2}
    }))
    return cache.get(a)
  }
  function remove(batch){
    scene.remove(batch.mesh)
    batch.mesh.dispose?.()
  }
  function update(items,worldPanels){
    doors.clear()
    const next=new Map(),used=new Set(),footprints=[]
    let transparent=0
    for(const a of items)if(positioned(a))for(const part of describe(a,worldPanels)){
      if(!worldPanels&&a.y===0&&part.p.y<15&&part.p.role!=='door')footprints.push(part)
      // Separate transparent doors so Three can sort them as the camera moves.
      const key=part.p.opacity<1?part.key+'@'+transparent++:part.key
      if(!next.has(key))next.set(key,[])
      next.get(key).push(part)
      used.add(part.shape)
    }
    for(const [key,batch] of batches)if(!next.has(key)){
      remove(batch);batches.delete(key)
    }
    for(const [key,parts] of next){
      const {p,shape}=parts[0],opaque=!(p.opacity<1)
      let batch=batches.get(key)
      if(!batch||batch.capacity<parts.length){
        if(batch)remove(batch)
        if(!geometries.has(shape))geometries.set(shape,panelGeometry(p))
        const g=geometries.get(shape),m=finishes.forPanel(p)
        const capacity=2**Math.ceil(Math.log2(parts.length))
        const mesh=opaque?new T.InstancedMesh(g,m,capacity):new T.Mesh(g,m)
        mesh.castShadow=opaque;mesh.receiveShadow=true
        scene.add(mesh)
        batch={mesh,capacity,parts:[]}
        batches.set(key,batch)
      }
      const {mesh}=batch
      if(opaque&&mesh.count!==parts.length){
        mesh.count=parts.length
        mesh.boundingSphere=null
      }
      parts.forEach((part,i)=>{
        const {owner,p}=part
        const hinged=p.role==='door'&&Number.isFinite(p.hingeAxis==='x'?p.hingeY:p.hingeX)&&Number.isFinite(p.hingeZ)
        if(hinged){
          if(!doors.has(owner))doors.set(owner,[])
          doors.get(owner).push({mesh,i,part})
        }
        if(batch.parts[i]!==part)place(mesh,i,part,hinged&&openDoors.has(owner))
      })
      batch.parts=parts
    }
    for(const [key,g] of geometries)if(!used.has(key)){
      g.dispose();geometries.delete(key)
    }
    return footprints
  }
  function pick(raycaster){
    // Only furniture batches participate. Each instance slot follows parts order.
    let nearest=Infinity,part
    const hits=[]
    for(const {mesh,parts} of batches.values()){
      hits.length=0
      const hit=raycaster.intersectObject(mesh,false,hits)[0]
      if(hit&&hit.distance<nearest){
        nearest=hit.distance
        part=parts[hit.instanceId??0]
      }
    }
    return part
  }
  function updateWorld(worldPanels){
    update([{x:0,y:0}],worldPanels)
  }
  return {update,updateWorld,pick,toggleDoor,dispose(){update([])}}
}
