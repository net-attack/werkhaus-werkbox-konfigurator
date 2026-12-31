import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {products,hasDimensions,canConfigure} from '../src/domain/model.js'
import {illustration,thumbnail} from '../src/rendering/panels.js'
import {productShapeSpecs} from '../src/rendering/product-shapes.js'

const catalog=JSON.parse(readFileSync('src/data/catalog.json','utf8'))
for(const p of catalog.products)products.set(p.id,p)
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const entries=catalog.products.map(p=>{
  const sample=illustration(p),ready=canConfigure(p)&&hasDimensions(p)&&!p.reviewRequired&&!!sample
  const spec=productShapeSpecs[p.id]
  const kind=spec?.photo?'Photo-based custom shape':p.storageBox?'Photo-based open storage box':
    p.category==='box'?'Photo-based regular box family':p.category==='board'?'Dimensioned board':
    spec?'Structured schematic':p.schematic==='envelope'?'Envelope sketch':sample?'Generic schematic':'No drawing'
  let photo=spec?.photo||null
  if(photo&&!photo.startsWith('http'))photo='https://www.werkhaus.de/shop/images/product_images/original_images/'+photo
  return {p,ready,kind,photo,sample}
})
const rows=entries.map(({p,ready,kind,photo})=>`| ${p.id} | ${p.name.replaceAll('|','/')} | ${ready?'available':'withheld'} | ${kind} | ${photo?`[Photo](${photo})`:p.url?`[Product](${p.url})`:'source not recorded'} |`)
writeFileSync('docs/catalog/catalog-drawings.md',[
 '# Product drawing review','',
 'All 112 catalog product families are inventoried below. The private visual proof sheet is generated with `npm run audit:drawings` at `local/review/catalog-drawings.html`. It contains original SVG drawings, not manufacturer artwork. Open that file in a browser to compare all released product thumbnails at a larger size.','',
 'Outer dimensions come from the catalog. Edge bevels, panel assembly, slots, finger grips, nesting, profiles, feet and fastening details are photo-based visual approximations. A drawing is not a manufacturing or structural drawing. Unknown dimensions and unresolved conflicts remain withheld; missing products are explicitly labeled in the proof rather than given invented geometry.','',
 'Catalog photographs and the 2027 PDF reference images are held outside the repository. See [the research report](catalog-research.md) and [renderer asset provenance](assets/README.md).','',
 '| ID | Product | Selection | Drawing basis | Reference |','| --- | --- | --- | --- | --- |',...rows,'',
 '## Checked visual features','',
 '- Storage with PET window: open top, colored MDF frame, front window, bottom, rear and side walls, and nesting tabs. PET applies only to the window.','- Small sorting boxes: open top, shallow PET label and flexible dividers. Multiple boxes use the shared storage plan.','- Upright 2×2 sorter: four open front cells and closed rear.','- Lagerbox small/1×1: open top, low flared front lip and shaped cheeks; one unit is shown and pack quantities are labeled.','- Sorting tower: three small cubbies above the under-shelf gap, raised cheeks and four shelves.','- Half-height crate: open top and round front/rear grip symbols.','- Desk set: worktop, four support boxes, visible knee space, base plates and feet. PRAKTISCH is an application drawing with two separately purchased support boxes.','- Special box families and covers: distinct sloping profiles or footprints instead of rectangular solid proxies.','- Standard boxes: separated panel edges, grain-oriented spruce, layered bare edges, handle slots and rectangular rubber loops around projecting tongues. Their shapes and sizes remain illustrative.','- Rear connectors: automatic topology and purchasing counts with wood straps, spacer openings and screw heads visible in 3D and image export. Graphic dimensions are not drill coordinates.',''
].join('\n'))
const cards=entries.map(({p,ready,kind,sample})=>`<article><h2>${escape(p.name)}</h2><small>${escape(p.id)} · ${ready?'available':'withheld'}</small><div class="drawing">${ready?thumbnail(sample):'<p>Incomplete data or no supported placement.<br>Not offered in the planner.</p>'}</div><p>${[p.w,p.h,p.d].map(n=>n??'?').join(' × ')} mm${p.unitsPerPack?` · per unit, ${p.unitsPerPack} units/pack`:''}</p><small>${kind}</small></article>`)
const pages=[]
for(let i=0;i<cards.length;i+=12)pages.push(`<section class="page">${cards.slice(i,i+12).join('')}</section>`)
mkdirSync('local/review',{recursive:true})
writeFileSync('local/review/catalog-drawings.html',`<!doctype html><meta charset="utf-8"><title>Product drawing review</title><style>body{margin:0;background:#f2f4ef;color:#25382d;font:13px system-ui}.page{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:12px;width:1100px;box-sizing:border-box;break-after:page}article{background:white;border-radius:12px;padding:12px;min-height:290px;box-sizing:border-box}h2{font-size:15px;margin:0}small{color:#65786b}.drawing{height:185px;display:grid;place-items:center}.drawing svg{max-width:100%;height:175px;width:290px}p{margin:5px 0}</style>${pages.join('')}`)
console.log(`Drawing inventory: ${entries.length} products, ${entries.filter(p=>p.ready).length} released drawings. See local/review/catalog-drawings.html.`)
