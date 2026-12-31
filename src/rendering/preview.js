import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {bounds,connectionPlan} from '../domain/model.js'
import {rearHardwarePanels} from './panels.js'
import {contactFloor} from './render-contact.js'
import {assembly} from './render-geometry.js'
import {finishLibrary} from './render-materials.js'
import {architectureColliders,safeStart,sweepCamera} from './camera-collision.js'

const directions={front:[0,0,1],back:[0,0,-1],side:[1,0,0],iso:[.8,.58,1.45]}

export function preview(canvas,{onDraw}={}){
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.88
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const scene=new T.Scene(),finishes=finishLibrary(renderer)
  const parts=assembly(scene,finishes)
  const rear=new T.Group(),hardware=assembly(rear,finishes)
  scene.add(rear)
  const spaceLayers=new Map()
  const neutral=new T.Color('#eceeea')
  scene.background=neutral
  let photo,photoLoad
  const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
  const studio=pmrem.fromScene(room,.04)
  room.dispose()
  scene.environment=studio.texture
  scene.environmentIntensity=.65
  const sun=new T.DirectionalLight(0xfff5e7,1.8)
  sun.castShadow=true
  sun.shadow.normalBias=.65
  sun.shadow.radius=2
  const contact=contactFloor()
  const floor=new T.Mesh(new T.PlaneGeometry(),new T.ShadowMaterial({opacity:.135}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(contact.mesh,floor,sun,sun.target,new T.HemisphereLight(0xf5f8ff,0xdfd7ce,.55))
  const center=new T.Vector3(),gl=renderer.getContext()
  const limit=Math.min(8192,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS))
  let camera,controls,r=300,cameraRadius=300,viewExtent={w:600,h:600,d:360},mode='iso',ortho=false,high=false,disposed=false
  let environment,loading,request=0,current=[],hardwareItems,technicalGeometry=null
  const raycaster=new T.Raycaster(),pointer=new T.Vector2()
  function pickPart(clientX,clientY){
    if(disposed||!camera||!Number.isFinite(clientX)||!Number.isFinite(clientY))return
    const {left,top,width,height}=canvas.getBoundingClientRect()
    const x=clientX-left,y=clientY-top
    if(x<0||y<0||x>=width||y>=height)return
    pointer.set(2*x/width-1,1-2*y/height)
    raycaster.setFromCamera(pointer,camera)
    return parts.pick(raycaster)
  }
  function hitTest(clientX,clientY){
    const owner=pickPart(clientX,clientY)?.owner
    return owner?current.indexOf(owner):-1
  }
  function toggleDoor(index){
    if(disposed||!Number.isInteger(index)||!parts.toggleDoor(current[index]))return false
    renderer.shadowMap.needsUpdate=true
    draw()
    return true
  }
  function toggleDoorAt(clientX,clientY){
    const part=pickPart(clientX,clientY)
    return part?.p.role==='door'&&toggleDoor(current.indexOf(part.owner))
  }
  let collisionEnabled=false,solids=[],lastEye,lastTarget,blocked=false
  function collisionStatus(){
    return {enabled:collisionEnabled,active:collisionEnabled&&!!solids.length,blocked,
      position:camera?.position.toArray(),target:controls?.target.toArray()}
  }
  function setCollisionEnabled(enabled){
    if(disposed)return false
    if(collisionEnabled!==!!enabled){
      collisionEnabled=!!enabled
      resetNavigation()
      draw()
    }
    return collisionEnabled
  }
  function adjustNear(cam){
    if(!cam.isPerspectiveCamera)return
    // Keep even the corners of a wide perspective near plane within 40 mm.
    const slope=Math.tan(cam.fov*Math.PI/360)/cam.zoom
    const near=collisionEnabled&&solids.length
      ?Math.min(cam.userData.baseNear,35/Math.hypot(1,slope,slope*cam.aspect))
      :cam.userData.baseNear
    if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix()}
  }
  // Explicit poses and fit presets are entry points, not gestures from the
  // previous overview. Seed from the eye, never from a possibly hidden target.
  function resetNavigation(){
    lastEye=lastTarget=null
    blocked=false
    if(!camera)return
    camera.userData.baseNear??=camera.near
    adjustNear(camera)
    const active=collisionEnabled&&solids.length>0
    controls.minDistance=active?10:0
    if(!active)return
    lastEye=safeStart(camera.position,solids)
    lastTarget=controls.target.clone()
    blocked=!lastEye.equals(camera.position)
    if(blocked){
      camera.position.copy(lastEye)
      camera.lookAt(controls.target)
    }
  }
  function navigate(){
    if(lastEye){
      const eye=sweepCamera(lastEye,camera.position,solids)
      blocked=eye.distanceToSquared(camera.position)>1e-10
      if(blocked){
        // A pan translates both endpoints. Correct its target as well, so
        // repeated drags against a wall cannot drift the orbit pivot away.
        if(controls.target.distanceToSquared(lastTarget)>1e-10)controls.target.add(eye).sub(camera.position)
        camera.position.copy(eye)
        camera.lookAt(controls.target)
      }
      lastEye.copy(camera.position)
      lastTarget.copy(controls.target)
    }
    draw()
  }
  function draw(){
    if(!disposed&&camera&&canvas.clientWidth&&canvas.clientHeight){renderer.render(scene,camera);onDraw?.()}
  }
  function showConnections(on){
    if(disposed)return
    if(rear.visible!==!!on)renderer.shadowMap.needsUpdate=true
    rear.visible=!!on
    if(rear.visible&&hardwareItems!==current){
      hardware.updateWorld(rearHardwarePanels(connectionPlan(current).connections))
      hardwareItems=current
      renderer.shadowMap.needsUpdate=true
    }
    draw()
  }
  function resize(redraw=true){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h||disposed)return
    fitPhoto(w/h)
    const ratio=Math.min(limit/Math.max(w,h),Math.sqrt((high?8e6:3e6)/(w*h)),
      high?Math.min(3,Math.max(2,devicePixelRatio)):Math.min(1.5,devicePixelRatio))
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setDrawingBufferSize(w,h,ratio)
    if(camera&&redraw){
      if(!ortho)camera.position.sub(controls.target).multiplyScalar(Math.min(1,camera.aspect)/Math.min(1,w/h)).add(controls.target)
      frame(camera,w/h)
      adjustNear(camera)
      navigate()
    }
  }
  function fitPhoto(aspect){
    if(!photo)return
    const ratio=aspect*photo.image.height/photo.image.width
    photo.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio))
    photo.offset.set((1-photo.repeat.x)/2,(1-photo.repeat.y)/2)
    photo.updateMatrix()
  }
  async function setBackground(url){
    if(disposed)return false
    photoLoad?.abort()
    const controller=new AbortController()
    photoLoad=controller
    let bitmap,next
    try{
      if(url!==null){
        if(!url)return false
        const src=new URL(url,location.href)
        // Blob access is enforced by the browser. A file:// viewer can
        // create blob:null URLs even when location.origin is 'file://'.
        const local=['http:','https:'].includes(src.protocol)&&src.origin===location.origin
        if(!local&&src.protocol!=='data:'&&src.protocol!=='blob:')return false
        const response=await fetch(src,{signal:controller.signal,redirect:'error',credentials:'omit'})
        if(!response.ok)return false
        bitmap=await createImageBitmap(await response.blob(),{imageOrientation:'from-image'})
        if(controller.signal.aborted)return false
        // Bound GPU memory for phone photos and keep normal canvas Y orientation.
        const image=document.createElement('canvas')
        const scale=Math.min(1,Math.min(4096,renderer.capabilities.maxTextureSize)/Math.max(bitmap.width,bitmap.height))
        image.width=Math.max(1,Math.round(bitmap.width*scale))
        image.height=Math.max(1,Math.round(bitmap.height*scale))
        image.getContext('2d').drawImage(bitmap,0,0,image.width,image.height)
        next=new T.CanvasTexture(image)
        next.colorSpace=T.SRGBColorSpace
      }
    }catch{return false}
    finally{
      bitmap?.close()
      if(photoLoad===controller)photoLoad=null
    }
    photo?.dispose()
    photo=next
    scene.background=photo??neutral
    fitPhoto(canvas.clientWidth&&canvas.clientHeight?canvas.clientWidth/canvas.clientHeight:1)
    draw()
    return true
  }
  // Widen the shorter dimension for portrait exports without cropping.
  function frame(cam,aspect){
    if(cam.isOrthographicCamera){
      const s=cameraRadius/Math.min(1,aspect)
      Object.assign(cam,{left:-s*aspect,right:s*aspect,top:s,bottom:-s})
    }else cam.aspect=aspect
    cam.updateProjectionMatrix()
  }
  function view(action){
    if(disposed)return
    if(action==='projection')ortho=!ortho
    if(Object.hasOwn(directions,action))mode=action
    resize(false)
    const aspect=(canvas.clientWidth||1)/(canvas.clientHeight||1)
    const direction=new T.Vector3(...directions[mode]).normalize(),right=new T.Vector3(0,1,0).cross(direction).normalize(),up=direction.clone().cross(right)
    const projectedHalf=axis=>(Math.abs(axis.x)*viewExtent.w+Math.abs(axis.y)*viewExtent.h+Math.abs(axis.z)*viewExtent.d)/2
    const padding=technicalGeometry?.dimensions?1.32:1.15
    cameraRadius=Math.max(50,projectedHalf(up),projectedHalf(right)/aspect)*Math.min(1,aspect)*padding
    const s=cameraRadius/Math.min(1,aspect),distance=s/Math.tan(18*Math.PI/180)+projectedHalf(direction)
    controls?.dispose()
    camera=ortho?new T.OrthographicCamera(-1,1,1,-1,.1,100*s):new T.PerspectiveCamera(36,aspect,Math.max(.1,r/1000),100*s)
    frame(camera,aspect)
    camera.position.fromArray(directions[mode]).setLength(distance).add(center)
    controls=new OrbitControls(camera,canvas)
    controls.target.copy(center)
    controls.maxDistance=50*s
    controls.update()
    resetNavigation()
    controls.addEventListener('change',navigate)
    showConnections(rear.visible)
  }
  function update(items){
    if(disposed)return
    clearSpace()
    // Immutable plans retain their identity across UI-only renders.
    if(items===current&&!technicalGeometry)return draw()
    technicalGeometry=null
    current=items
    const footprints=parts.update(items)
    const {x,w,h,d}=bounds(items)
    fitGeometry({x,y:0,z:0,w,h,d},footprints)
  }
  function fitGeometry({x=0,y=0,z=0,w,h,d},footprints=[]){
    viewExtent={w,h,d}
    r=Math.max(300,Math.hypot(w,h,d)*.58)
    center.set(x+w/2,y+h/2,z+d/2)
    contact.update(footprints,center,w,d)
    floor.position.set(center.x,-.8,center.z)
    floor.scale.setScalar(30*r)
    sun.position.copy(center).add(new T.Vector3(-2,4,2).multiplyScalar(r))
    sun.target.position.copy(center)
    Object.assign(sun.shadow.camera,{left:-1.1*r,right:1.1*r,bottom:-1.1*r,top:1.1*r,near:r,far:8*r})
    sun.shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate=true
    view()
  }
  function setGeometry(geometry,panels){
    if(disposed)return
    clearSpace()
    if(technicalGeometry===geometry)return draw()
    technicalGeometry=geometry
    current=[]
    parts.updateWorld(panels)
    hardware.updateWorld([])
    hardwareItems=current
    fitGeometry(geometry.extent)
  }
  function clearSpace(keep=new Set()){
    solids=[]
    lastEye=lastTarget=null
    blocked=false
    for(const [id,layer] of spaceLayers)if(!keep.has(id)){
      layer.disposed=true
      layer.parts.dispose()
      if(layer.photo){layer.photo.geometry.dispose();layer.photo.material.map?.dispose();layer.photo.material.dispose()}
      scene.remove(layer.root);spaceLayers.delete(id)
    }
  }
  function setSpace({features,groups,extent}){
    if(disposed)return
    technicalGeometry={extent}
    current=[];parts.update([]);hardware.updateWorld([]);hardwareItems=current
    const entries=[...features.map(f=>({...f,id:'feature-'+f.id})),...groups.map(g=>({...g,id:'furniture-'+g.id}))]
    clearSpace(new Set(entries.map(e=>e.id)))
    for(const entry of entries){
      let layer=spaceLayers.get(entry.id)
      if(!layer){const root=new T.Group();scene.add(root);layer={root,parts:assembly(root,finishes)};spaceLayers.set(entry.id,layer)}
      if(entry.items)layer.parts.update(entry.items)
      else if(layer.geometry!==entry.geometry){layer.parts.updateWorld(entry.panels);layer.geometry=entry.geometry}
      const p=entry.placement||{x:0,y:0,z:0,rotation:0}
      layer.root.matrixAutoUpdate=!entry.frame
      if(entry.frame){
        const {origin:o,axes:a}=entry.frame
        layer.root.matrix.set(a[0][0],a[1][0],a[2][0],o[0],a[0][1],a[1][1],a[2][1],o[1],a[0][2],a[1][2],a[2][2],o[2],0,0,0,1)
        layer.root.matrixWorldNeedsUpdate=true
      }else{layer.root.position.set(p.x,p.y,p.z);layer.root.rotation.y=p.rotation*Math.PI/180}

      if(!entry.items&&entry.geometry?.volumes){
        layer.root.updateWorldMatrix(true,false)
        solids.push(...architectureColliders(entry.geometry,layer.root.matrixWorld,entry.panels))
      }
      const requestedPhoto=entry.surfacePhotoURL||entry.photoURL
      if(layer.photoURL!==requestedPhoto){
        layer.photoURL=requestedPhoto
        if(layer.photo){layer.root.remove(layer.photo);layer.photo.geometry.dispose();layer.photo.material.map?.dispose();layer.photo.material.dispose();layer.photo=null}
        if(requestedPhoto){
          const url=requestedPhoto
          new T.TextureLoader().load(url,texture=>{
            if(disposed||layer.disposed||layer.photoURL!==url){texture.dispose();return}
            texture.colorSpace=T.SRGBColorSpace
            const {W,H}=entry.geometry.measurements
            let geometry,position
            const pane=entry.surfacePhotoURL&&entry.geometry.volumes.find(v=>v.kind==='glass')
            if(pane){
              const shape=new T.Shape(pane.outline.map(p=>new T.Vector2(...p)))
              geometry=new T.ShapeGeometry(shape)
              const crop=entry.photoCrop||{left:0,right:1,top:0,bottom:1},uv=geometry.attributes.uv,vertices=geometry.attributes.position
              for(let i=0;i<uv.count;i++)uv.setXY(i,crop.left+vertices.getX(i)/W*(crop.right-crop.left),1-crop.bottom+vertices.getY(i)/H*(crop.bottom-crop.top))
              position=[pane.origin[0],pane.origin[1],pane.origin[2]+pane.depth+10]
            }else{geometry=new T.PlaneGeometry(W,H);position=[W/2,H/2,.7]}
            const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}))
            mesh.position.fromArray(position)

            layer.photo=mesh;layer.root.add(mesh);draw()
          },undefined,()=>{})
        }
      }
    }
    fitGeometry(extent)
  }
  function setCameraPose({position,target,fov=55}){
    if(disposed||![...position,...target,fov].every(Number.isFinite)||fov<10||fov>120)throw Error('Ungültige Kameraposition.')
    controls?.dispose();ortho=false
    camera=new T.PerspectiveCamera(fov,(canvas.clientWidth||1)/(canvas.clientHeight||1),1,100000)
    camera.position.fromArray(position)
    controls=new OrbitControls(camera,canvas);controls.target.fromArray(target);controls.update()
    resetNavigation()
    controls.addEventListener('change',navigate)
    draw()
  }
  function projectPoints(points){
    if(!camera||disposed)return []
    camera.updateMatrixWorld()
    return points.map(point=>{
      const p=new T.Vector3(...point).project(camera)
      return {x:p.x,y:p.y,z:p.z}
    })
  }
  function quality(value){
    if(disposed)return
    if(!['interactive','studio'].includes(value))throw new RangeError('Ungültige Qualitätsstufe')
    high=value==='studio'
    const size=Math.min(high?2048:1024,renderer.capabilities.maxTextureSize)
    if(sun.shadow.mapSize.x!==size){
      sun.shadow.map?.dispose()
      sun.shadow.map=null
      sun.shadow.mapSize.set(size,size)
      sun.shadow.radius=high?4:2
      renderer.shadowMap.needsUpdate=true
    }
    resize()
  }
  async function setEnvironment(url){
    if(disposed)return false
    loading?.abort()
    const id=++request
    let hdr,next
    try{
      if(url){
        const src=new URL(url,location.href)
        if(src.protocol!=='data:'&&src.origin!==location.origin)return false
        loading=new AbortController()
        const response=await fetch(src,{signal:loading.signal,redirect:'error',credentials:'omit'})
        if(!response.ok)return false
        // Parse explicitly so malformed HDR input cannot continue through
        // DataTextureLoader's success callback after a parser error.
        const {data,width,height,type}=new HDRLoader().parse(await response.arrayBuffer())
        hdr=new T.DataTexture(data,width,height,T.RGBAFormat,type)
        Object.assign(hdr,{colorSpace:T.LinearSRGBColorSpace,flipY:true,
          minFilter:T.LinearFilter,magFilter:T.LinearFilter,needsUpdate:true})
        if(id!==request||disposed)return false
        next=pmrem.fromEquirectangular(hdr)
      }
    }catch{return false}
    finally{hdr?.dispose();if(id===request)loading=null}
    scene.environment=(next??studio).texture
    scene.environmentIntensity=next?.27:.65
    environment?.dispose()
    environment=next
    draw()
    return true
  }
  async function exportImage({width=2400,height=1600,type='image/png'}={}){
    if(disposed||!camera||gl.isContextLost())throw Error('3D-Vorschau nicht verfügbar')
    if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=limit)||width*height>16777216)
      throw new RangeError('Ungültige Bildgröße')
    const size=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio()
    const copy=camera.clone(),aspect=width/height
    frame(copy,aspect)
    if(!ortho)copy.zoom*=Math.min(1,aspect/camera.aspect)
    else copy.zoom*=Math.min(copy.right/camera.right,copy.top/camera.top)
    adjustNear(copy)
    copy.updateProjectionMatrix()
    try{
      renderer.setDrawingBufferSize(width,height,1)
      if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)throw Error('Bild zu groß')
      fitPhoto(aspect)
      renderer.render(scene,copy)
      // toBlob snapshots synchronously. Restore before control returns to the UI.
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Bildexport fehlgeschlagen')),type,.95))
    }finally{
      renderer.setDrawingBufferSize(size.x,size.y,ratio)
      fitPhoto(size.x/size.y)
      draw()
    }
  }
  const observer=new ResizeObserver(()=>resize())
  observer.observe(canvas)
  quality('interactive')
  function stats(){
    const {memory,render,programs}=renderer.info
    return Object.freeze({geometries:memory.geometries,textures:memory.textures,
      calls:render.calls,triangles:render.triangles,programs:programs?.length})
  }
  function dispose(){
    if(disposed)return
    disposed=true;request++
    loading?.abort()
    photoLoad?.abort()
    photo?.dispose()
    photo=null
    scene.background=neutral
    observer.disconnect()
    controls?.dispose()
    clearSpace()
    parts.dispose()
    hardware.dispose()
    finishes.dispose()
    contact.dispose()
    floor.geometry.dispose();floor.material.dispose()
    sun.shadow.dispose()
    environment?.dispose();studio.dispose();pmrem.dispose()
    renderer.dispose()
    current=hardwareItems=null
  }
  return {update,setGeometry,setSpace,setCameraPose,setCollisionEnabled,collisionStatus,projectPoints,view,hitTest,toggleDoor,toggleDoorAt,quality,exportImage,setEnvironment,setBackground,showConnections,stats,dispose}
}
