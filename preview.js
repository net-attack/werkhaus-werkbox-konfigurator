import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {bounds,connectionPlan} from './model.js'
import {rearHardwarePanels} from './panels.js'
import {contactFloor} from './render-contact.js'
import {assembly} from './render-geometry.js'
import {finishLibrary} from './render-materials.js'

const directions={front:[0,0,1],back:[0,0,-1],side:[1,0,0],iso:[.8,.58,1.45]}

export function preview(canvas){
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
  let camera,controls,r=300,mode='iso',ortho=false,high=false,disposed=false
  let environment,loading,request=0,current=[],hardwareItems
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
  function draw(){
    if(!disposed&&camera&&canvas.clientWidth&&canvas.clientHeight)renderer.render(scene,camera)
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
      draw()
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
      const s=r/Math.min(1,aspect)
      Object.assign(cam,{left:-s*aspect,right:s*aspect,top:s,bottom:-s})
    }else cam.aspect=aspect
    cam.updateProjectionMatrix()
  }
  function view(action){
    if(disposed)return
    if(action==='projection')ortho=!ortho
    if(Object.hasOwn(directions,action))mode=action
    resize(false)
    const aspect=(canvas.clientWidth||1)/(canvas.clientHeight||1),s=r/Math.min(1,aspect)
    controls?.dispose()
    camera=ortho?new T.OrthographicCamera(-1,1,1,-1,.1,100*s):new T.PerspectiveCamera(36,aspect,Math.max(.1,r/1000),100*s)
    frame(camera,aspect)
    camera.position.fromArray(directions[mode]).setLength(s*3.4).add(center)
    controls=new OrbitControls(camera,canvas)
    controls.target.copy(center)
    controls.maxDistance=50*s
    controls.update()
    controls.addEventListener('change',draw)
    showConnections(rear.visible)
  }
  function update(items){
    if(disposed)return
    // Immutable plans retain their identity across UI-only renders.
    if(items===current)return draw()
    current=items
    const footprints=parts.update(items)
    const {x,w,h,d}=bounds(items)
    r=Math.max(300,Math.hypot(w,h,d)*.58)
    center.set(x+w/2,h/2,d/2)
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
  return {update,view,hitTest,toggleDoor,toggleDoorAt,quality,exportImage,setEnvironment,setBackground,showConnections,stats,dispose}
}
