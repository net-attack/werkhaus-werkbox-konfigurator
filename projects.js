import {validate,positioned} from './model.js'

// Read older room files for compatibility; the editor only uses their items.
export function readPlan(data) {
  if(Array.isArray(data))return validate(data)
  if(['werkbox-room','werkbox-project'].includes(data?.format) && data.version===1)return validate(data.items)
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
export function writePlan(items, reviews=[]) {
  return reviews.length ? {format:'werkbox-project',version:1,items,reviews:[...reviews]} : items
}

// Unpositioned top-level shopping entries have no visible place in the planner.
export const visiblePlan = items => items.filter(positioned)
