// View navigation is intentionally separate from persisted room/furniture data.
export const initialNavigation=()=>({section:'builder',view:'builder',builderView:'2d'})
export function transitionNavigation(current,event){
  switch(event.type){
    case 'OPEN_ROOM':return {section:'room',view:'space',builderView:'2d'}
    case 'OPEN_SURVEY':return {section:'room',view:'survey',builderView:'2d'}
    case 'OPEN_TECHNICAL':return {section:'room',view:'measure',builderView:'2d'}
    case 'OPEN_DECORATION':return {section:'decoration',view:'space',builderView:'2d'}
    case 'PLACE_GROUPS':return {section:'builder',view:'space',builderView:'2d'}
    case 'BUILD_3D':return {section:'builder',view:'builder',builderView:'3d'}
    case 'BUILD_REAR':return {section:'builder',view:'builder',builderView:'rear'}
    case 'RETURN_BUILDER':case 'BUILD_2D':return initialNavigation()
    default:return current
  }
}
export function validNavigation(state){
  return ['builder','room','decoration'].includes(state.section)&&['builder','space','measure','survey'].includes(state.view)&&['2d','3d','rear'].includes(state.builderView)&&
    (state.section!=='decoration'||state.view==='space')&&(state.section!=='room'||state.view!=='builder')&&(state.view!=='measure'&&state.view!=='survey'||state.section==='room')
}
