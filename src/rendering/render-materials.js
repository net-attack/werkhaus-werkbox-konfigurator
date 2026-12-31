import * as T from 'three'

// Original synthetic swatches. Face repeats are 600 × 256 mm. Edge strips
// span the actual panel thickness. Layer proportions are illustrative.
function swatch(kind,anisotropy){
  const edge=kind==='end'||kind==='side', wood=kind==='spruce'
  const w=768,h=edge?64:512, tau=2*Math.PI
  let seed=217
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  const height=new Float32Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=(y+.5)/h,a=tau*u,b=tau*v
    let relief=noise()*.05
    if(kind==='parquet'){
      const column=Math.floor(u*12),row=Math.floor(v*4),local=(column+row)%2?u*12%1:v*4%1
      relief-=.06+.075*Math.sin(local*90)+.04*((column*7+row*3)%5)
      if(u*12%1<.025||v*4%1<.035)relief-=.28
    }else if(kind==='fabric'){
      relief-=.035+.055*(Math.cos(tau*u*192)*Math.cos(tau*v*128))
    }else if(edge){
      const core=v>.26&&v<.74
      const end=(kind==='end')!==core
      const ring=end?u*133+1.6*Math.sin(a*7)+v*2:5*v+.16*Math.sin(a*3)
      relief-= (end?.095:.012)+(core?.038:0)+.11*(.5+.5*Math.cos(tau*ring))**5
      if(Math.abs(Math.abs(v-.5)-.24)<.012)relief-=.18
    }else if(wood||kind==='birch'){
      const dx=(u-.38)*600,dy=(v-.57)*256
      const knot=Math.hypot(dx*.68,dy)
      const wave=1.4*Math.sin(a+b)+.58*Math.sin(2*a-3*b)+.2*Math.sin(5*a+4*b)
      const phase=b*52+wave+2*Math.sin(7*b)+dy*1.1*Math.exp(-knot/17)
      relief-=.035+.035*Math.sin(b*5+wave*.48)+.14*(.5+.5*Math.cos(phase))**5
      if(wood)relief-=.36*Math.exp(-knot*knot/39)+.13*Math.cos(knot*2)*Math.exp(-knot/11)
      else relief*=.34
    }
    height[y*w+x]=relief
  }
  function texture(channel){
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    const ctx=c.getContext('2d'), pixels=ctx.createImageData(w,h), data=pixels.data
    for(let i=0;i<height.length;i++){
      const n=height[i],j=i*4
      if(channel==='normal'){
        data[j]=128+90*(n-height[i%w===w-1?i:i+1])
        data[j+1]=128+90*(height[(i+w)%height.length]-n)
        data[j+2]=255
      }else if(channel==='map'){
        data[j]=255+195*n;data[j+1]=255+231*n;data[j+2]=255+255*n
      }else{
        // Packed ambient occlusion (red) and roughness (green).
        data[j]=255+120*n;data[j+1]=214-90*n
      }
      data[j+3]=255
    }
    ctx.putImageData(pixels,0,0)
    const t=new T.CanvasTexture(c)
    if(channel==='map')t.colorSpace=T.SRGBColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=anisotropy
    return t
  }
  const packed=texture('packed')
  return {map:texture('map'),normalMap:texture('normal'),roughnessMap:packed,aoMap:packed}
}

export function finishLibrary(renderer){
  const textures=new Map(),materials=new Map()
  function get({fill,opacity=1,material,finish},edge){
    const family=material??(opacity<1?'plastic':'mdf')
    const key=[fill,opacity,family,finish,edge].join('/')
    if(!materials.has(key)){
      const steel=family==='metal',glass=family==='glass',rubber=family==='rubber'
      const clear=glass||family==='plastic'||family==='pet'
      const kind=edge||(['spruce','birch','fabric','parquet'].includes(family)?family:'mdf')
      const options={color:fill,opacity,transparent:opacity<1,depthWrite:opacity===1,
        metalness:steel?.78:0,roughness:family==='fabric'?.96:rubber?.84:steel?.32:clear?.21:family==='mdf'?.76:.59}
      if(!clear&&!steel&&!rubber){
        if(!textures.has(kind))textures.set(kind,swatch(kind,Math.min(8,renderer.capabilities.getMaxAnisotropy())))
        const strength=finish==='white'||finish==='gray'?.22:.38
        Object.assign(options,textures.get(kind),{normalScale:new T.Vector2(strength,strength),aoMapIntensity:.55})
      }
      // Optical estimates in millimeters, independent of schematic door depth.
      // Keep panel alpha for the tinted overlay and add mild refraction.
      const surface=clear&&opacity<1
        ?new T.MeshPhysicalMaterial({...options,roughness:glass?.09:.19,
          transmission:glass?.42:.24,ior:glass?1.5:1.55,thickness:glass?3:1})
        :new T.MeshStandardMaterial(options)
      // Vary the cut along the roll without cloning maps or splitting batches.
      if(options.map)surface.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          #ifdef USE_INSTANCING
            float shift = fract(dot(instanceMatrix[3].xyz, vec3(.0017,.0031,.0043)));
            vMapUv.x += shift;
            vNormalMapUv.x += shift;
            vRoughnessMapUv.x += shift;
            vAoMapUv.x += shift;
          #endif
        `)
      }
      materials.set(key,surface)
    }
    return materials.get(key)
  }
  return {
    forPanel(p){
      if(p.shape==='ring')return get({...p,material:'rubber',fill:p.fill??'#191919'})
      if(p.shape==='disc')return get({...p,material:p.material==='metal'?'metal':'plastic',fill:p.fill??'#28231f'})
      if(p.material!=='spruce')return get(p)
      // Stained faces expose pale raw layers at the rim and inside grips.
      const cut=['white','gray'].includes(p.finish)?{...p,fill:'#d9c49a',finish:'natural'}:p
      return [get(p),get(cut,'side'),get(cut,'end')]
    },
    dispose(){
      for(const m of materials.values())m.dispose()
      for(const maps of textures.values())for(const t of new Set(Object.values(maps)))t.dispose()
      materials.clear();textures.clear()
    }
  }
}
