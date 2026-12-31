import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate'
import {validateArchitecture,validateFurnitureGroups} from '../domain/model.js'

const archiveLimit=64*1024*1024,assetLimit=24*1024*1024
const assetIdentifier=/^[a-zA-Z0-9_-]{1,80}$/
export function referencedRoomAssets(room){
  return [...new Set([room.backgroundAssetId,...(room.architecture?.features||[]).flatMap(f=>[f.photoAssetId,f.surfacePhotoId])].filter(Boolean))]
}
export function validateRoom(room){
  if(!room||typeof room.name!=='string'||!room.name.trim()||room.name.length>120)throw Error('Ungültiger Raumname.')
  if(room.architecture===undefined)throw Error('Raumdatei ohne Umgebungsdefinition.')
  validateArchitecture(room.architecture)
  if(room.backgroundAssetId&&!assetIdentifier.test(room.backgroundAssetId))throw Error('Ungültiger Bildverweis.')
  return room
}
export async function encodeRoomFile({kind='room',room,groups=[],activeGroupId=null,reviews=[]},assets=new Map()){
  validateRoom(room)
  if(!['room','scene'].includes(kind))throw Error('Unbekannter Dateityp.')
  if(kind==='scene')validateFurnitureGroups(groups)
  const files={},records=[]
  let total=0
  for(const id of referencedRoomAssets(room)){
    const asset=assets.get(id)
    if(!asset||!assetIdentifier.test(id))throw Error('Ein Raumbild fehlt. Bitte erneut laden, bevor du den Raum speicherst.')
    if(!['image/png','image/jpeg','image/webp'].includes(asset.blob.type)||asset.blob.size>assetLimit)throw Error('Raumbilder: PNG, JPEG oder WebP bis 24 MB.')
    const bytes=new Uint8Array(await asset.blob.arrayBuffer()),path='assets/'+id
    total+=bytes.length
    if(total>archiveLimit-2*1024*1024)throw Error('Die Raumdatei überschreitet 64 MB.')
    files[path]=[bytes,{level:0}]
    records.push({id,path,name:asset.name,mime:asset.blob.type,size:bytes.length})
  }
  const manifest={format:'werkhaus-'+kind,version:1,room,...(kind==='scene'?{groups,activeGroupId,reviews}:{}),assets:records}
  const metadata=strToU8(JSON.stringify(manifest))
  if(metadata.length>2*1024*1024)throw Error('Die Projektmetadaten überschreiten 2 MB.')
  files['manifest.json']=[metadata,{level:6}]
  const bytes=zipSync(files)
  if(bytes.length>archiveLimit)throw Error('Die Raumdatei überschreitet 64 MB.')
  return new Blob([bytes],{type:'application/zip'})
}
export async function decodeRoomFile(blob){
  if(blob.size>archiveLimit)throw Error('Die Raumdatei überschreitet 64 MB.')
  let total=0,count=0
  const files=unzipSync(new Uint8Array(await blob.arrayBuffer()),{filter:entry=>{
    if(++count>101||!(/^(manifest\.json|assets\/[a-zA-Z0-9_-]{1,80})$/).test(entry.name)||entry.originalSize>(entry.name==='manifest.json'?2*1024*1024:assetLimit))throw Error('Ungültiger Archivinhalt oder zu große Datei.')
    total+=entry.originalSize
    if(total>archiveLimit)throw Error('Entpackte Raumdatei zu groß.')
    return true
  }})
  if(!files['manifest.json'])throw Error('Raumdatei ohne Manifest.')
  const data=JSON.parse(strFromU8(files['manifest.json']))
  if(!['werkhaus-room','werkhaus-scene'].includes(data.format)||data.version!==1||!Array.isArray(data.assets)||data.assets.length>100)throw Error('Unbekanntes Raumformat.')
  validateRoom(data.room)
  if(data.format==='werkhaus-scene')validateFurnitureGroups(data.groups)
  const assets=new Map()
  for(const record of data.assets){
    if(!record||typeof record.id!=='string'||!assetIdentifier.test(record.id)||record.path!=='assets/'+record.id||assets.has(record.id)||!['image/png','image/jpeg','image/webp'].includes(record.mime)||typeof record.name!=='string'||record.name.length>255)throw Error('Ungültiger Bildeintrag.')
    const bytes=files[record.path]
    if(!bytes||bytes.length!==record.size)throw Error('Bilddaten fehlen oder sind beschädigt.')
    assets.set(record.id,{name:record.name,blob:new Blob([bytes],{type:record.mime})})
  }
  if(referencedRoomAssets(data.room).some(id=>!assets.has(id)))throw Error('Referenziertes Raumbild fehlt.')
  return {kind:data.format==='werkhaus-scene'?'scene':'room',room:data.room,groups:data.groups||[],activeGroupId:typeof data.activeGroupId==='string'?data.activeGroupId:null,reviews:Array.isArray(data.reviews)?data.reviews.filter(s=>typeof s==='string'&&s.length<2000):[],assets}
}

// Binary images live outside localStorage; archives remain the portable backup.
export async function cacheRoomAssets(assets){
  if(!globalThis.indexedDB)return
  const db=await roomAssetDatabase()
  try{await new Promise((resolve,reject)=>{
    const tx=db.transaction('assets','readwrite')
    for(const [id,asset] of assets)tx.objectStore('assets').put(asset,id)
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)
  })}finally{db.close()}
}
function roomAssetDatabase(){return new Promise((resolve,reject)=>{
  const request=indexedDB.open('werkbox-local-images',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('assets')
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)
})}
export async function restoreRoomAssets(ids){
  const assets=new Map()
  if(!ids.length||!globalThis.indexedDB)return assets
  const db=await roomAssetDatabase()
  try{await Promise.all(ids.map(id=>new Promise((resolve,reject)=>{
    const request=db.transaction('assets').objectStore('assets').get(id)
    request.onsuccess=()=>{if(request.result)assets.set(id,request.result);resolve()};request.onerror=()=>reject(request.error)
  })))}finally{db.close()}
  return assets
}
