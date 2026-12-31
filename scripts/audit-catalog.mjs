import {readFileSync,writeFileSync} from 'node:fs'
import {products,hasDimensions,canConfigure} from '../src/domain/model.js'
import {illustration} from '../src/rendering/panels.js'

const auditCatalog=JSON.parse(readFileSync('src/data/catalog.json','utf8'))
for(const p of auditCatalog.products)products.set(p.id,p)
const auditRows=auditCatalog.products.map(p=>({
  id:p.id,name:p.name,category:p.category,
  missingDimensions:['w','h','d'].filter(axis=>!Number.isInteger(p[axis])||p[axis]<=0),
  hasIllustration:!!illustration(p),
  hasCompartmentDimensions:!!p.compartment,
  available:canConfigure(p)&&hasDimensions(p)&&!p.reviewRequired&&!!illustration(p),
  reviewRequired:p.reviewRequired||(!canConfigure(p)?"No supported visible placement or compatible host":null),
  researchChecked:!!p.evidence?.sources,
  researchNotes:p.evidence?.notes||null,
  source:p.url||null
}))
const clean=value=>String(value).replaceAll('|','/').replaceAll('\n',' ')
const categories=[...new Set(auditRows.map(row=>row.category))]
const enabled=auditRows.filter(row=>row.available).length
const text=[
 '# Catalog completeness audit','',
 'Generated with `npm run audit:catalog`. This is a local catalog inventory, not a claim that the manufacturer publishes no further information. No shop request is made by this command.','',
 'A selectable product requires positive integer outer width, height and depth in millimeters plus a schematic illustration and no unresolved dimensional conflict. Compartment sizes do not substitute for outer dimensions. Insert diagrams require a known compatible box. Unpositioned top-level list-only entries are removed from loaded projects. Automatically calculated connectors remain in plans and shopping exports. Products also require supported visible placement or a compatible host.','',
 `Current inventory: **${enabled} of ${auditRows.length} products selectable; ${auditRows.length-enabled} excluded**.`,'',
 '| Category | Total | Selectable | Missing outer dimensions | No schematic |','| --- | ---: | ---: | ---: | ---: |',
 ...categories.map(category=>{const rows=auditRows.filter(row=>row.category===category);return `| ${category} | ${rows.length} | ${rows.filter(row=>row.available).length} | ${rows.filter(row=>row.missingDimensions.length).length} | ${rows.filter(row=>!row.hasIllustration).length} |`}),
 '', '## Products with missing information','',
 'Dimension keys: w = width, h = height, d = depth. A compatible-box sketch counts as a schematic, not as evidence of actual outer dimensions or detailed construction.','',
 '| ID | Product | Missing outer dimensions | Schematic | Other measurements | Review | Source |','| --- | --- | --- | --- | --- | --- | --- |',
 ...auditRows.filter(row=>!row.available).map(row=>`| ${row.id} | ${clean(row.name)} | ${row.missingDimensions.join(', ')||'none'} | ${row.hasIllustration?'available':'missing'} | ${row.hasCompartmentDimensions?'compartment sizes recorded':'—'} | ${row.reviewRequired?clean(row.reviewRequired):'—'} | ${row.source?`[Product page](${row.source})`:'not recorded'} |`),
 '', '## Selectable products','',
 '| ID | Product | Outer W × H × D (mm) |','| --- | --- | --- |',
 ...auditCatalog.products.filter(p=>auditRows.find(row=>row.id===p.id).available).map(p=>`| ${p.id} | ${clean(p.name)} | ${p.w} × ${p.h} × ${p.d} |`),'',
 '## Research coverage','',
 'Manufacturer research covers all 86 previously incomplete products. The structured [research record](catalog-research.json) records inspected source pages, partial results, missing data and discrepancies. See also [the human-readable findings](catalog-research.md). A checked page is not a guarantee of current stock or universally published specifications.','',
 '## Verified insert evidence','',
 'See [catalog-evidence.md](catalog-evidence.md) for newly checked measurements and compatibility. Unknown fields remain null. Product IDs, variant order and historical prices are unchanged.',''
].join('\n')
writeFileSync('docs/catalog/catalog-audit.md',text)
console.log(`Catalog: ${enabled}/${auditRows.length} selectable; ${auditRows.length-enabled} excluded. See catalog-audit.md.`)
