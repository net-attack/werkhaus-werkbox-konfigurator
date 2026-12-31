// SPDX-License-Identifier: GPL-3.0-only
import {Plane,ShapeUtils,Vector2,Vector3} from 'three'

// Millimeters. Expand solids before sweeping the camera center. The small
// separation after contact avoids repeated zero-distance hits during pans.
const clearance=40,skin=.05
const solidKinds=new Set(['wall','floor','roof','frame','stone','ceiling'])

function convexPieces(outline){
  // A dormer cheek can taper to a point, leaving duplicate end vertices.
  const ids=outline.map((_,i)=>i).filter(i=>{
    const previous=outline[(i+outline.length-1)%outline.length]
    return outline[i][0]!==previous[0]||outline[i][1]!==previous[1]
  })
  const points=ids.map(i=>new Vector2(...outline[i]))
  if(points.length<3)return []
  let sign=0
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],c=points[(i+2)%points.length]
    const turn=Math.sign((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))
    if(!turn||sign&&turn!==sign)return ShapeUtils.triangulateShape(points,[]).map(face=>face.map(i=>ids[i]))
    if(turn)sign=turn
  }
  return [ids]
}

// Use the same feature matrix as the visible layer. Concave roof profiles
// need separate convex pieces so the space below the ridge remains open.
export function architectureColliders(geometry,world,panels){
  const result=[]
  for(const [index,volume] of geometry.volumes.entries()){
    const panel=panels?.[index]
    if(!solidKinds.has(volume.kind)||panel?.opacity<1||panel?.material==='glass')continue
    const vertices=volume.vertices.map(v=>new Vector3(...v).applyMatrix4(world))
    for(const ids of convexPieces(volume.outline)){
      const bottom=ids.map(i=>vertices[i]),top=ids.map(i=>vertices[i+volume.outline.length])
      const center=new Vector3(),planes=[]
      for(const v of [...bottom,...top])center.add(v)
      center.divideScalar(2*ids.length)
      function face(a,b,c){
        const plane=new Plane().setFromCoplanarPoints(a,b,c)
        if(!plane.normal.lengthSq())return
        if(plane.distanceToPoint(center)>0)plane.negate()
        plane.constant-=clearance
        planes.push(plane)
      }
      face(bottom[0],bottom[1],bottom[2])
      face(top[0],top[1],top[2])
      bottom.forEach((v,i)=>face(v,bottom[(i+1)%ids.length],top[i]))
      if(planes.length!==ids.length+2)continue
      // Bound the offset at acute roof tips and triangulation seams. Simply
      // expanding both edge planes can extend a thin triangle by meters.
      const sides=planes.slice(2)
      bottom.forEach((v,i)=>{
        const bisector=sides[i].normal.clone().add(sides[(i+sides.length-1)%sides.length].normal)
        if(bisector.lengthSq()<1e-12)return
        const cap=new Plane().setFromNormalAndCoplanarPoint(bisector.normalize(),v)
        cap.constant-=clearance
        planes.push(cap)
      })
      result.push(planes)
    }
  }
  return result
}

// Intersect the whole segment with each convex solid, even when both
// endpoints are clear and a single wheel event crosses the entire wall.
function firstContact(start,delta,solids){
  let first=1,normal
  for(const planes of solids){
    let enter=0,exit=1,entry
    for(const plane of planes){
      const distance=plane.distanceToPoint(start),speed=plane.normal.dot(delta)
      if(distance>=0&&speed>=0){exit=-1;break}
      if(speed<0){
        const t=-distance/speed
        if(t>=enter){enter=t;entry=plane.normal}
      }else if(speed>0)exit=Math.min(exit,-distance/speed)
      if(enter>exit)break
    }
    if(entry&&enter<=exit&&enter<first){first=enter;normal=entry}
  }
  return {first,normal}
}

// A newly selected pose can start inside a wall or its safety margin.
// Find the nearest clear exit along a face normal, accounting for overlaps.
export function safeStart(position,solids){
  const inside=solids.filter(planes=>planes.every(p=>p.distanceToPoint(position)<0))
  if(!inside.length)return position.clone()
  // At a floor/wall junction the shortest escape usually needs both axes.
  const projected=position.clone()
  for(let i=0;i<8;i++){
    let moved=false
    for(const planes of solids){
      const closest=planes.reduce((a,b)=>a.distanceToPoint(projected)>b.distanceToPoint(projected)?a:b)
      const distance=closest.distanceToPoint(projected)
      if(distance>=0)continue
      projected.addScaledVector(closest.normal,skin-distance)
      moved=true
    }
    if(!moved)return projected
  }
  // Opposing faces can trap the projection. Search for a clear exit instead.
  let shortest=Infinity,best
  for(const {normal} of inside.flat()){
    const point=position.clone()
    let travel=0
    for(let i=0;i<=solids.length&&travel<shortest;i++){
      let step=0
      for(const planes of solids){
        if(!planes.every(p=>p.distanceToPoint(point)<0))continue
        let exit=Infinity
        for(const plane of planes){
          const speed=plane.normal.dot(normal)
          if(speed>1e-8)exit=Math.min(exit,(skin-plane.distanceToPoint(point))/speed)
        }
        step=Math.max(step,exit)
      }
      if(!step){shortest=travel;best=point;break}
      travel+=step
      point.addScaledVector(normal,step)
    }
  }
  return best??position.clone()
}

export function sweepCamera(start,end,solids){
  const point=start.clone(),delta=end.clone().sub(start)
  let previous
  // Slide along the contact plane, then check the remaining path again.
  // At a tight corner discard any unresolved motion instead of tunneling.
  for(let i=0;i<4&&delta.lengthSq()>1e-12;i++){
    const {first,normal}=firstContact(point,delta,solids)
    if(!normal)return point.add(delta)
    const advance=Math.max(0,first-skin/Math.abs(normal.dot(delta)))
    point.addScaledVector(delta,advance)
    delta.multiplyScalar(1-advance).projectOnPlane(normal)
    if(previous){
      const crease=previous.clone().cross(normal)
      if(crease.lengthSq()<1e-12)break
      delta.projectOnVector(crease)
    }
    previous=normal
  }
  return point
}
