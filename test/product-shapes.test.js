import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Euler,Matrix4,ShapeUtils,Vector2,Vector3} from 'three'
import {productShape,productShapeSpecs} from '../src/rendering/product-shapes.js'

const {products}=JSON.parse(readFileSync(new URL('../src/data/catalog.json',import.meta.url)))
const catalog=new Map(products.map(p=>[p.id,p]))
const shape=id=>productShape(catalog.get(id),'#aa3322')

function bounds({x,y,z,w,h,d,rotationX=0,rotationY=0,rotationZ=0}){
  const matrix=new Matrix4().makeRotationFromEuler(new Euler(rotationX,rotationY,rotationZ))
  matrix.setPosition(x+w/2,y+h/2,z+d/2)
  const half=new Vector3(w/2,h/2,d/2)
  return new Box3(half.clone().negate(),half).applyMatrix4(matrix)
}

test('drawing audit covers only identified products with complete outer dimensions',()=>{
  for(const p of products){
    if(!Object.hasOwn(productShapeSpecs,p.id))assert.equal(shape(p.id),null,p.id)
  }
  for(const id of Object.keys(productShapeSpecs)){
    const p=catalog.get(id),parts=shape(id),box=new Box3()
    assert.ok(parts.length>1||parts[0]?.shape==='profile',id)
    assert.ok(parts.some(panel=>panel.fill==='#aa3322'))
    for(const panel of parts){
      assert.ok(panel.w>0&&panel.h>0&&panel.d>0,id)
      assert.ok(panel.material&&panel.finish&&panel.fill&&['x','y','z'].includes(panel.grain))
      assert.equal(panel.opacity,1)
      box.union(bounds(panel))
    }
    assert.ok(box.min.length()<1e-6,id)
    assert.ok(box.max.distanceTo(new Vector3(p.w,p.h,p.d))<1e-6,id)
    for(const field of ['w','h','d'])assert.equal(productShape({...p,[field]:null},'#aaa'),null)
  }
})

test('four open cells and a closed back on the upright sorter',()=>{
  const parts=shape('wb8541')
  for(const x of [60,180])for(const y of [85,255]){
    const hits=parts.filter(p=>x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h)
    assert.equal(hits.length,1)
    assert.equal(hits[0].z,0)
    assert.ok(hits[0].d<10)
  }
  for(const [x,y] of [[120,85],[60,170]])assert.ok(parts.some(p=>bounds(p).containsPoint(new Vector3(x,y,150))))
})

test('each bin has one flared lip, open top and no central partition',()=>{
  for(const id of ['wb8582','wb8578']){
    const {w,h,d}=catalog.get(id),parts=shape(id)
    assert.equal(parts.filter(p=>p.rotationX>0&&p.w>w*.9).length,1)
    const cheeks=parts.filter(p=>p.profilePlane==='yz')
    assert.equal(parts.length,5)
    assert.equal(cheeks.length,2)
    assert.deepEqual(cheeks[0].profile,cheeks[1].profile)
    assert.equal(cheeks[0].profile.filter(([y])=>y===h).length,2)
    const opening=new Box3(new Vector3(6,h*.45,6),new Vector3(w-6,h,d))
    assert.ok(parts.every(p=>!bounds(p).intersectsBox(opening)))
  }
})

test('four tower shelves above notched feet and two circular crate grip positions',()=>{
  const tower=shape('son8584'),shelves=tower.filter(p=>p.w>110&&p.d>150)
  assert.equal(shelves.length,4)
  assert.ok(shelves.every(p=>p.y>30&&p.y+p.h<320))
  assert.ok(tower.filter(p=>p.y===0).length>=4)
  const crate=shape('wb8613')
  for(const z of [0,334])assert.ok(crate.some(p=>p.z===z&&p.shape==='disc'&&p.w===p.h&&p.x+p.w/2===125))
  assert.ok(crate.every(p=>!bounds(p).containsPoint(new Vector3(125,145,160))))
})

test('desk stacks leave knee space and the extension has a slab, shelf and short brace',()=>{
  for(const [id,count] of [['wh5096',4],['wh5147',2]]){
    const parts=shape(id)
    assert.equal(parts.filter(p=>p.h===385&&p.d===360).length,count*2)
    const knees=new Box3(new Vector3(301,0,0),new Vector3(899,760,560))
    assert.ok(parts.every(p=>!bounds(p).intersectsBox(knees)))
  }
  assert.ok(shape('wh5096').some(p=>p.w===1200&&p.h===15&&p.d===560&&p.y===793))
  const extension=shape('wh5147')
  assert.ok(extension.some(p=>p.h===800&&p.d===360&&!p.rotationZ))
  assert.ok(extension.some(p=>p.x>1000&&p.y>300&&p.y<450&&p.w>100))
  assert.ok(extension.some(p=>p.rotationZ<0&&p.y>600))
})

test('profile contours fill their local bounds and triangulate without lost area',()=>{
  for(const id of Object.keys(productShapeSpecs)){
    for(const panel of shape(id).filter(p=>p.shape==='profile')){
      const {profile,profilePlane}=panel
      const axes={xy:['w','h'],xz:['w','d'],yz:['h','d']}[profilePlane]
      axes.forEach((key,i)=>{
        const values=profile.map(point=>point[i])
        assert.equal(Math.min(...values),0,id)
        assert.equal(Math.max(...values),panel[key],id)
      })
      const points=profile.map(([x,y])=>new Vector2(x,y))
      const area=Math.abs(ShapeUtils.area(points))
      assert.ok(area>0&&area<panel[axes[0]]*panel[axes[1]],id)
      const triangles=ShapeUtils.triangulateShape(points,[])
      const total=triangles.reduce((sum,face)=>sum+Math.abs(ShapeUtils.area(face.map(i=>points[i]))),0)
      assert.ok(Math.abs(total-area)<1e-6,id)
    }
  }
})

test('special hosts keep distinct sloping sides, footprints and stepped front',()=>{
  for(const [host,cover] of [['wh5121','wh6309'],['wh5139','wh5145']]){
    const [plate]=shape(cover)
    assert.equal(plate.profilePlane,'xz')
    const shelves=shape(host).filter(p=>p.profilePlane==='xz')
    assert.equal(shelves.length,2)
    for(const shelf of shelves)assert.deepEqual(shelf.profile,plate.profile)
  }
  assert.notDeepEqual(shape('wh6309')[0].profile,shape('wh5145')[0].profile)
  assert.ok(shape('wh5145')[0].profile.some(([x,z])=>x===0&&z===225))
  const cheeks=shape('wh5123').filter(p=>p.profilePlane==='yz')
  assert.equal(cheeks.length,2)
  assert.ok(cheeks.every(p=>p.profile.some(([y,z])=>y===385&&z===225)))
  const front=shape('wh5158').find(p=>p.z+p.d===385&&p.h>300)
  assert.ok(front.x>0&&front.x+front.w===635)
  const lectern=shape('wh5115')
  assert.equal(lectern.filter(p=>p.shape==='disc').length,2)
  assert.ok(lectern.some(p=>p.w===500&&p.profilePlane==='yz'&&p.y+p.h===390))
})

test('accessories omit staged boxes and show individual pack units',()=>{
  for(const id of ['wh5109','wh5111']){
    assert.ok(shape(id).every(p=>!bounds(p).containsPoint(new Vector3(200,50,150))))
  }
  assert.ok(shape('wh5149').some(p=>p.y+p.h===150&&p.d===285))
  assert.equal(shape('wh6330').filter(p=>p.z+p.d===63).length,4)
  assert.equal(shape('wh6337').filter(p=>p.d<100&&p.z>0).length,3)
  assert.equal(shape('wh6341').filter(p=>p.profilePlane==='xy').length,1)
  for(const [id,spec] of Object.entries(productShapeSpecs)){
    if(spec.host||spec.cover||spec.base||spec.hooks||spec.plates||spec.hanger)
      assert.match(spec.photo,/^https:\/\/www\.werkhaus\.de\/shop\/images\//,id)
  }
})

test('each open crate has centered grips on both ends, including one unit of the pair',()=>{
  for(const id of ['wb8520','wb8599','wb8581set','wb8613']){
    const {w,h,d}=catalog.get(id),parts=shape(id)
    for(const z of [0,d-1]){
      const grip=parts.find(p=>p.shape==='disc'&&p.z===z)
      assert.equal(grip.x+grip.w/2,w/2)
      assert.equal(grip.h,grip.w)
      assert.ok(grip.y+grip.h/2>=h/2)
    }
    assert.ok(parts.every(p=>!bounds(p).containsPoint(new Vector3(w/2,h/2,d/2))))
  }
})

test('corner desktop has a diagonal seating edge and one base has four feet',()=>{
  const [plate]=shape('wh5160')
  assert.equal(plate.profilePlane,'xz')
  const diagonal=plate.profile.slice(1).map(([x,z],i)=>{
    const [a,b]=plate.profile[i]
    return x!==a&&z!==b?Math.hypot(x-a,z-b):0
  })
  assert.ok(Math.abs(Math.max(...diagonal)-815)<6)
  const base=shape('wh6360')
  assert.equal(base.filter(p=>p.y===0).length,4)
  assert.equal(base.filter(p=>p.w===285&&p.d===360&&p.y+p.h===25).length,1)
})
