import {product,hasDimensions} from './model.js'

// WH5008 internal dimensions (open upright bay):
// https://www.werkhaus.de/shop/images/product_images/original_images/Werkbox_Keyfactbilder45.png
// Documented fits, not manufacturer maxima or load ratings:
// https://www.werkhaus.de/shop/sortierbox-aufbewahrung-regal.html
// https://www.werkhaus.de/shop/aufbewahrungsbox-stapelbar-niedrig.html
// https://www.werkhaus.de/shop/aufbewahrungsbox-transparent.html
// Mixed wide stack illustrated in the manufacturer's product photos:
// https://www.werkhaus.de/shop/images/product_images/original_images/regaleinsaetze-haushalt-aufbewahrung-werkhaus.jpg
// https://www.werkhaus.de/shop/images/product_images/original_images/WB_8590__M4.jpg
// Units encode combinations only. Two narrow columns fit by width.
const storageRecipes=new Map([
  ['wb8513',{family:'small',limit:3,units:1,h:115}],
  ['wb8512',{family:'large',limit:2,units:1,h:165}],
  ['wb8590',{family:'wide',limit:4,units:2,h:170}],
  ['wb8589',{family:'wide',limit:4,units:1,h:90}]
])

function storageProduct(item){
  if(!item || !storageRecipes.has(item.id) || !Number.isInteger(item.v))return null
  const p=product(item)
  return p?.variants[item.v] && hasDimensions(p) && p.h===storageRecipes.get(item.id).h ? p : null
}

// Local lower-left-back coordinates. Center horizontally, rest on the
// illustrated floor inside the manufacturer envelope and align fronts with the host.
export function storagePlan(host){
  let space=null
  const reject=message=>({placements:[],space,warnings:[message],fits:false})
  const box=host?.id==='wh5008' && product(host)
  if(!box || !hasDimensions(box) || box.w<255 || box.h<355 || box.d<335)
    return reject('Für diese WERKBOX ist kein Stauraum belegt.')
  if(host.insert || host.door)
    return reject('Mit Einsatz oder Tür ist der freie Stauraum unbekannt.')
  space={w:255,h:340,d:335,x:Math.floor((box.w-255)/2),y:Math.floor((box.h-340)/2),z:box.d-335,basis:'manufacturer'}
  const groups=host.storage===undefined ? [] : host.storage
  if(!Array.isArray(groups) || groups.length>200)return reject('Ungültige Aufbewahrungsliste.')
  const placements=[], stacks=[]
  let x=space.x
  for(const [group,item] of groups.entries()){
    const p=storageProduct(item)
    if(!p)return reject('Unbekannte Aufbewahrungsbox oder Variante.')
    const {id,v,count}=item
    if(!Number.isInteger(count) || count<1 || placements.length+count>200)
      return reject('Ungültige Anzahl an Aufbewahrungsboxen.')
    const {w,h,d}=p
    if(d>space.d || h>space.h)return reject('Aufbewahrungsbox zu tief oder zu hoch.')
    const {family,limit,units}=storageRecipes.get(id)
    for(let index=0;index<count;index++){
      let stack=p.stackable!==false && stacks.find(s=>s.family===family && s.remaining>=units)
      if(!stack){
        if(x+w>space.x+space.w)return reject('Zu wenig Platz für die Aufbewahrungsboxen.')
        stack={x,family,height:0,remaining:p.stackable===false ? units : limit,parts:[]}
        stacks.push(stack)
        x+=w
      }
      const part={id,v,x:stack.x,y:space.y+stack.height,z:space.z,w,h,d,group,index}
      placements.push(part)
      stack.parts.push(part)
      stack.height+=h
      stack.remaining-=units
    }
  }
  // Spread excess nominal height over the joints for illustration only.
  // The documented stacks fit, but their physical nesting offsets are unknown.
  for(const {height,parts} of stacks){
    if(height<=space.h)continue
    parts.forEach((part,i)=>{
      part.y-=Math.round((height-space.h)*i/(parts.length-1))
      part.approximate=true
    })
  }
  return {placements,space,warnings:[],fits:true}
}

// Total single-product capacity, independent of the current selection.
export function maxStorage(host,child){
  const {space}=storagePlan({...host,storage:[]})
  const p=storageProduct(child)
  if(!space || !p || p.d>space.d || p.h>space.h)return 0
  const {limit,units}=storageRecipes.get(child.id)
  return Math.floor(space.w/p.w)*(p.stackable===false ? 1 : Math.floor(limit/units))
}

export function validateStorage(host){
  if(host.storage===undefined || (Array.isArray(host.storage) && !host.storage.length))return true
  const plan=storagePlan(host)
  if(!plan.fits)throw Error(plan.warnings[0])
  return true
}
