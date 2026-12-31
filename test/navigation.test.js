import test from 'node:test'
import assert from 'node:assert/strict'
import {initialNavigation,transitionNavigation,validNavigation} from '../src/ui/navigation.js'
test('shelf builder is the default and every optional workspace has a direct return',()=>{
  const initial=initialNavigation()
  assert.deepEqual(initial,{section:'builder',view:'builder',builderView:'2d'})
  for(const type of ['OPEN_ROOM','OPEN_SURVEY','OPEN_TECHNICAL','OPEN_DECORATION','PLACE_GROUPS','BUILD_3D','BUILD_REAR']){
    const next=transitionNavigation(initial,{type})
    assert.ok(validNavigation(next),type)
    assert.deepEqual(transitionNavigation(next,{type:'RETURN_BUILDER'}),initial)
  }
  assert.ok(!validNavigation({section:'decoration',view:'survey',builderView:'2d'}))
  assert.equal(transitionNavigation(initial,{type:'UNKNOWN'}),initial)
})
