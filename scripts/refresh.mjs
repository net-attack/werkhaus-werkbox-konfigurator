import {readFile,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {readOffers} from '../src/domain/prices.js'

const catalog=JSON.parse(await readFile('src/data/catalog.json','utf8'))
const snapshots={}
for(const url of new Set(catalog.products.flatMap(p=>p.variants.map(v=>v.url||p.url)).filter(Boolean))){
  if(new URL(url).origin!=='https://www.werkhaus.de')continue
  try{
    const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'})
    if([403,429].includes(response.status))break
    if(!response.ok)continue
    const offers=readOffers(await response.text())
    for(const p of catalog.products)for(const v of p.variants){
      if((v.url||p.url)!==url)continue
      const price=offers.get(v.sku.replace(/\s/g,''))
      if(price)snapshots[p.id+':'+v.sku]={price,checked:new Date().toISOString().slice(0,10)}
    }
  }catch(error){
    console.warn(url,error.message)
    if(error.cause?.code==='EAI_AGAIN')break
  }
  await delay(1200)
}
if(Object.keys(snapshots).length)await writeFile('src/data/offers.json',JSON.stringify(snapshots,null,2))
console.log('Verified offers:',Object.keys(snapshots).length)
