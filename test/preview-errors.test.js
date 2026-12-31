import test from 'node:test'
import assert from 'node:assert/strict'
import {previewFailure} from '../src/rendering/preview-errors.js'

test('stale lazy-loaded deployment files are not reported as missing WebGL',()=>{
  for(const message of ['Failed to fetch dynamically imported module: https://example.test/preview-old.js','Importing a module script failed.','error loading dynamically imported module']){
    const failure=previewFailure(new TypeError(message))
    assert.equal(failure.kind,'assets')
    assert.match(failure.message,/Strg\+F5/)
    assert.ok(!failure.message.includes('WebGL'))
  }
})
test('actual context failures and ordinary rendering bugs retain distinct diagnostics',()=>{
  assert.equal(previewFailure(new Error('Error creating WebGL context.')).kind,'webgl')
  const failure=previewFailure(new Error('Invalid panel geometry'))
  assert.equal(failure.kind,'initialization')
  assert.match(failure.message,/Invalid panel geometry/)
})
