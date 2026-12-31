// Accept a single unambiguous EUR offer explicitly associated with the SKU.
export function readOffers(html) {
  const found=new Map()
  function visit(node){
    if(!node || typeof node!=='object')return
    if(node['@type']==='Product' && typeof node.sku==='string'){
      const sku=node.sku.replace(/\s/g,'').toUpperCase()
      for(const offer of [node.offers].flat()){
        if(offer?.['@type']!=='Offer'||offer.priceCurrency!=='EUR'||
           !/^\d+(\.\d{1,2})?$/.test(offer.price))continue
        if(offer.sku && String(offer.sku).replace(/\s/g,'').toUpperCase()!==sku)continue
        const value=Math.round(Number(offer.price)*100)
        if(value>0 && Number.isSafeInteger(value))found.set(sku,found.has(sku)&&found.get(sku)!==value?null:value)
      }
    }
    Object.values(node).forEach(visit)
  }
  for(const [,body] of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{visit(JSON.parse(body))}catch{continue}
  }
  return found
}
