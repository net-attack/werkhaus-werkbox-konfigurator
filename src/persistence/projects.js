import {validateDecorations} from '../domain/decorations.js'
import {validate,positioned,validateArchitecture} from '../domain/model.js'

// Read older room files for compatibility; the editor only uses their items.
export function readPlan(data) {
  if(Array.isArray(data))return validate(data)
  if(['werkbox-room','werkbox-project','werkbox-furniture'].includes(data?.format) && data.version===1)return validate(data.items)
  throw Error('Ungültige Projektdatei')
}

export function planFilename(data, fallback='projekt.json') {
  const name=typeof data?.name==='string' && data.name.trim()?data.name:fallback
  const stem=name.replace(/(?:\.werkbox)?\.json$/i,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').trim().replace(/[. ]+$/,'')
  return (stem||'projekt')+'.json'
}

// Reviews belong to the exact configuration stored in the same project file.
export function readReviews(data) {
  return data?.format==='werkbox-project' && data.version===1 && Array.isArray(data.reviews)
    ? [...new Set(data.reviews.filter(w=>typeof w==='string' && w.length<2000))] : []
}
export function writePlan(items, reviews=[], architecture=null) {
  validateArchitecture(architecture)
  return reviews.length || architecture ? {format:'werkbox-project',version:1,items,reviews:[...reviews],...(architecture?{architecture}:{})} : items
}

// Unpositioned top-level shopping entries have no visible place in the planner.
export const visiblePlan = items => items.filter(positioned)

export const readArchitecture = data => validateArchitecture(data?.architecture??null)

export function writeFurniture(items,name='Möbelgruppe',decorations=[]){
  validate(items);validateDecorations(decorations)
  const positionedItems=visiblePlan(items),left=positionedItems.length?Math.min(...positionedItems.map(a=>a.x)):0
  return {format:'werkbox-furniture',version:1,name,items:positionedItems.map(a=>({...a,x:a.x-left})),...(decorations.length?{decorations:decorations.map(d=>d.attachment?d:{...d,placement:{...d.placement,x:d.placement.x-left}})}:{})}
}
