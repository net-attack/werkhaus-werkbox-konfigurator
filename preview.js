import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {positioned,bounds} from './model.js'
import {panels} from './panels.js'

export function preview(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(), group=new T.Group()
  scene.background=new T.Color('#eceeea')
  const sun=new T.DirectionalLight(0xfff5e7,2.1)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=1
  scene.add(group,sun,sun.target,new T.HemisphereLight(0xffffff,0xdfd7ce,1.9))
  const floor=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShadowMaterial({opacity:.16}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(floor)
  let camera,controls,center,r,mode='iso',ortho=false
  const draw=()=>renderer.render(scene,camera)
  function view(action){
    if(action==='projection') ortho=!ortho
    if(['front','side','iso'].includes(action)) mode=action
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h||!center)return
    renderer.setSize(w,h,false)
    const aspect=w/h,s=r/Math.min(1,aspect)
    controls?.dispose()
    camera=ortho?new T.OrthographicCamera(-s*aspect,s*aspect,s,-s,1,100*s):new T.PerspectiveCamera(36,aspect,1,100*s)
    const direction={front:[0,0,1],side:[1,0,0],iso:[.8,.58,1.45]}[mode]
    camera.position.fromArray(direction).setLength(s*3.4).add(center)
    controls=new OrbitControls(camera,canvas)
    controls.target.copy(center)
    controls.addEventListener('change',draw)
    controls.update()
    draw()
  }
  function update(items){
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
    group.clear()
    const {x,w,h,d}=bounds(items)
    r=Math.max(300,Math.hypot(w,h,d)*.58)
    center=new T.Vector3(x+w/2,h/2,d/2)
    for(const a of items.filter(positioned)) for(const p of panels(a)){
      const mesh=new T.Mesh(new T.BoxGeometry(p.w,p.h,p.d),new T.MeshStandardMaterial({color:p.fill,roughness:.86}))
      mesh.position.set(a.x+p.x+p.w/2,a.y+p.y+p.h/2,p.z+p.d/2)
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    }
    floor.position.set(center.x,-1,center.z)
    floor.scale.setScalar(30*r)
    sun.position.copy(center).add(new T.Vector3(-2,4,2).multiplyScalar(r))
    sun.target.position.copy(center)
    Object.assign(sun.shadow.camera,{left:-2*r,right:2*r,bottom:-2*r,top:2*r,far:10*r})
    sun.shadow.camera.updateProjectionMatrix()
    view()
  }
  new ResizeObserver(()=>view()).observe(canvas)
  return {update,view}
}
