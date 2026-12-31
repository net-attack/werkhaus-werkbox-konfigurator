import * as T from 'three'

// Soft floor contact beneath grounded footprints. The directional light
// supplies the separate cast shadow and panel-to-panel occlusion.
export function contactFloor(){
  const image=document.createElement('canvas')
  image.width=image.height=1024
  const ctx=image.getContext('2d')
  const map=new T.CanvasTexture(image)
  const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }))
  mesh.rotation.x=-Math.PI/2
  function update(footprints,center,width,depth){
    const size=Math.max(width,depth)+400,scale=image.width/size
    mesh.position.set(center.x,-.4,center.z)
    mesh.scale.setScalar(size)
    ctx.clearRect(0,0,image.width,image.height)
    // Blur only the projected base panels. Keep the opaque source outside
    // the canvas so open corners and recessed bases never get a solid pad.
    const path=new Path2D()
    ctx.shadowOffsetX=2*image.width
    for(const {owner,p} of footprints){
      const x=(owner.x+p.x-center.x+size/2)*scale-ctx.shadowOffsetX
      const z=(p.z-center.z+size/2)*scale
      if(p.profilePlane==='xz'){
        p.profile.forEach(([u,v],i)=>{
          if(i===0)path.moveTo(x+u*scale,z+v*scale)
          else path.lineTo(x+u*scale,z+v*scale)
        })
        path.closePath()
      }else path.rect(x,z,p.w*scale,p.d*scale)
    }
    for(const blur of [65,14]){
      ctx.shadowBlur=blur*scale
      ctx.shadowColor='rgba(36,24,10,.2)'
      ctx.fill(path)
    }
    map.needsUpdate=true
  }
  return {mesh,update,dispose(){mesh.geometry.dispose();mesh.material.dispose();map.dispose()}}
}
