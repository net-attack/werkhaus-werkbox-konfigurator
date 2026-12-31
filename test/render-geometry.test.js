import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Group,Matrix4,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {assembly,panelGeometry,panelTransform} from '../src/rendering/render-geometry.js'

test('bevels stay inside the panel envelope and spruce edges follow grain',()=>{
  for(const [grain,groups] of [['x',[2,1,0]],['y',[1,2,0]]]){
    const g=panelGeometry({w:300,h:385,d:15,material:'spruce',grain})
    g.computeBoundingBox()
    assert.deepEqual(g.boundingBox.getSize(new Vector3()).toArray(),[300,385,15])
    assert.deepEqual(g.groups.map(group=>group.materialIndex),groups)
    assert.equal(g.groups.reduce((n,group)=>n+group.count,0),g.attributes.position.count)
    g.dispose()
  }
})

test('face grain repeats in millimeters regardless of board size',()=>{
  for(const w of [300,600,1200]){
    const g=panelGeometry({w,h:15,d:360,material:'spruce',grain:'x'})
    const {position,uv}=g.attributes
    const {start,count}=g.groups[1]
    for(let i=start;i<start+count;i++){
      assert.ok(Math.abs((uv.getX(i)-.5)*600-position.getX(i))<.001)
      assert.ok(Math.abs((uv.getY(i)-.5)*256-position.getZ(i))<.001)
    }
    g.dispose()
  }
})

test('door and handle swing together toward +Z about the host-local hinge',()=>{
  const owner=Object.freeze({x:-470,y:385})
  const p=Object.freeze({hingeX:15,hingeZ:355,rotationZ:.4})
  const plate={owner,p,x:-320,y:580,z:355}
  const grip={...plate,x:-208,z:360}
  const point=(part,open)=>new Vector3().setFromMatrixPosition(panelTransform(new Matrix4(),part,open))
  const pivot=new Vector3(-455,580,355)
  const open=point(plate,true)
  assert.ok(open.x<pivot.x && open.z>pivot.z)
  assert.ok(Math.abs(open.distanceTo(pivot)-135)<1e-8)
  assert.ok(Math.abs(open.distanceTo(point(grip,true))-Math.hypot(112,5))<1e-8)
  const closed=panelTransform(new Matrix4(),plate,false)
  assert.ok(closed.equals(new Matrix4().makeRotationZ(.4).setPosition(-320,580,355)))
})

test('front-facing grip and ring respect dimensions and only the ring has an opening',()=>{
  const ray=new Raycaster(new Vector3(0,0,10),new Vector3(0,0,-1))
  const material=new MeshBasicMaterial()
  for(const shape of ['ring','disc']){
    const g=panelGeometry({w:10,h:10,d:3,shape})
    g.computeBoundingBox()
    assert.ok(g.boundingBox.getSize(new Vector3()).distanceTo(new Vector3(10,10,3))<1e-5)
    assert.equal(ray.intersectObject(new Mesh(g,material)).length>0,shape==='disc')
    g.dispose()
  }
  material.dispose()
})

test('panel rotations use local XYZ before the hinge swing',()=>{
  const p={rotationX:.5,rotationY:.7,rotationZ:.4}
  const matrix=panelTransform(new Matrix4(),{p,x:0,y:0,z:0},false)
  assert.deepEqual(matrix,new Matrix4().makeRotationFromEuler(new Euler(.5,.7,.4)))
})

test('rounded slots pass through all panel orientations and retain stock dimensions',()=>{
  const material=new MeshBasicMaterial()
  for(const [thin,u,v] of [[0,2,1],[1,0,2],[2,0,1]]){
    const size=[]
    size[thin]=15;size[u]=360;size[v]=385
    const [w,h,d]=size
    const slots=[{u:230,v:149,w:16,h:72,r:7},{u:20,v:50,w:16,h:72,r:8}]
    const g=panelGeometry({w,h,d,slots,material:'spruce',grain:'xyz'[v]})
    g.computeBoundingBox()
    assert.ok(g.boundingBox.getSize(new Vector3()).distanceTo(new Vector3(...size))<.001)
    assert.deepEqual(g.groups.map(group=>group.materialIndex),[0,1,2])
    assert.ok(g.attributes.uv.array.every(Number.isFinite))
    const mesh=new Mesh(g,[material,material,material])
    function blocked(x,y,sign){
      const origin=new Vector3().setComponent(u,x-180).setComponent(v,y-192.5).setComponent(thin,sign*100)
      return new Raycaster(origin,new Vector3().setComponent(thin,-sign)).intersectObject(mesh).length>0
    }
    for(const sign of [-1,1]){
      assert.equal(blocked(238,185,sign),false)
      assert.equal(blocked(28,85,sign),false)
      assert.equal(blocked(230.5,149.5,sign),true)
      assert.equal(blocked(250,185,sign),true)
    }
    g.dispose()
  }
  material.dispose()
})

test('profile planes follow their named axes even when extruded across the widest dimension',()=>{
  const material=new MeshBasicMaterial()
  for(const [profilePlane,u,v,depth] of [['yz',1,2,0],['xz',0,2,1],['xy',0,1,2]]){
    const size=[]
    size[u]=385;size[v]=360;size[depth]=410
    const [w,h,d]=size
    const profile=[[0,0],[385,0],[385,225],[0,360]]
    const g=panelGeometry({w,h,d,shape:'profile',profilePlane,profile})
    g.computeBoundingBox()
    assert.ok(g.boundingBox.getSize(new Vector3()).distanceTo(new Vector3(...size))<.001)
    const mesh=new Mesh(g,material)
    for(const [x,y,inside] of [[350,315,false],[350,200,true],[25,315,true]]){
      const origin=new Vector3().setComponent(u,x-385/2).setComponent(v,y-180).setComponent(depth,500)
      const ray=new Raycaster(origin,new Vector3().setComponent(depth,-1))
      assert.equal(ray.intersectObject(mesh).length>0,inside)
    }
    g.dispose()
  }
  material.dispose()
})

test('world hardware batches reuse geometry and release instances when removed',()=>{
  const group=new Group(),material=new MeshBasicMaterial()
  const hardware=assembly(group,{forPanel:()=>material})
  const screw={x:3,y:7,z:-16,w:6,h:6,d:2,shape:'disc',material:'metal'}
  hardware.updateWorld([screw,{...screw,x:43}])
  assert.equal(group.children.length,1)
  const [mesh]=group.children
  assert.equal(mesh.count,2)
  let released=0
  mesh.addEventListener('dispose',()=>released++)
  mesh.geometry.addEventListener('dispose',()=>released++)
  hardware.updateWorld([{...screw,x:53}])
  assert.equal(group.children[0],mesh)
  assert.equal(mesh.count,1)
  const matrix=new Matrix4()
  mesh.getMatrixAt(0,matrix)
  assert.deepEqual(new Vector3().setFromMatrixPosition(matrix).toArray(),[56,10,-15])
  hardware.dispose()
  assert.equal(group.children.length,0)
  assert.equal(released,2)
  material.dispose()
})

test('top flap pivots above the host-local hinge with its bottom grip',()=>{
  const owner={x:-300,y:385}
  const p={hingeAxis:'x',hingeX:20,hingeY:360,hingeZ:335}
  const point=(y,z)=>new Vector3().setFromMatrixPosition(
    panelTransform(new Matrix4(),{owner,p,x:-150,y,z},true))
  const pivot=new Vector3(-150,745,335)
  assert.deepEqual(point(745,335),pivot)
  const front=point(575,335),grip=point(433,333)
  assert.equal(grip.x,pivot.x)
  assert.ok(grip.y>front.y && front.y>pivot.y)
  assert.ok(grip.z>front.z && front.z>pivot.z)
  assert.ok(Math.abs(grip.distanceTo(front)-Math.hypot(142,2))<1e-8)
})
