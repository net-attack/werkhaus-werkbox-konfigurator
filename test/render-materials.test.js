import test from 'node:test'
import assert from 'node:assert/strict'
import {finishLibrary} from '../src/rendering/render-materials.js'

test('only translucent sheets use transmission and share cached finishes',()=>{
  const library=finishLibrary()
  for(const material of ['plastic','pet','glass']){
    const p={material,fill:'#eeeeee',opacity:.45}
    const sheet=library.forPanel(p)
    assert.equal(sheet,library.forPanel({...p}))
    assert.ok(sheet.isMeshPhysicalMaterial && sheet.transmission>0 && sheet.thickness>0)
    assert.equal(sheet.opacity,p.opacity)
    assert.equal(sheet.depthWrite,false)
    const solid=library.forPanel({...p,opacity:1})
    assert.equal(solid.type,'MeshStandardMaterial')
  }
  library.dispose()
})

test('metal screw heads keep their metal finish on disc geometry',()=>{
  const library=finishLibrary()
  const screw=library.forPanel({shape:'disc',material:'metal',fill:'#73777a'})
  assert.ok(screw.metalness>.5)
  library.dispose()
})
