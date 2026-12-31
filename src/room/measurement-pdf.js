import {architecturalGeometry,architecturalTemplates,surveyMeasurements,architecturalFrame,framePoint} from '../domain/model.js'
import {technicalDrawing} from './measurement-editor.js'

const pdfNumber=n=>Number(n.toFixed(3))
const pdfString=value=>'('+String(value).replace(/[\x00-\x1f]/g,' ').replace(/[–—]/g,'-').replaceAll('→','->').replaceAll('↔','<->').replace(/[\\()\u0080-\uffff]/g,c=>{
  const code=c.charCodeAt(0)
  return code<256?'\\'+code.toString(8).padStart(3,'0'):'?'
})+')'

// A small vector-only PDF 1.4 writer: core WinAnsi Helvetica, no remote fonts,
// raster screenshots, backend, or PDF service. Coordinates are points from top-left.
export class MeasurementPdf{
  constructor(){this.pages=[]}
  page(landscape=true){
    const page={width:landscape?841.89:595.276,height:landscape?595.276:841.89,commands:[]}
    this.pages.push(page)
    const path=(points,closed=false)=>{if(!points.length)return;page.commands.push('0 G 0.45 w '+points.map((p,i)=>`${pdfNumber(p[0])} ${pdfNumber(page.height-p[1])} ${i?'l':'m'}`).join(' ')+(closed?' h':'')+' S')}
    return {width:page.width,height:page.height,line:(a,b)=>path([a,b]),polygon:p=>path(p,true),
      text:(x,y,text,size=9)=>page.commands.push(`BT /F1 ${size} Tf 0 g ${pdfNumber(x)} ${pdfNumber(page.height-y)} Td ${pdfString(text)} Tj ET`),
      rectangle:(x,y,w,h)=>path([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true),
      svg:(source,x,y,w,h)=>{
        const scale=Math.min(w/480,h/300),ox=x+(w-480*scale)/2,oy=y+(h-300*scale)/2,point=p=>[ox+p[0]*scale,oy+p[1]*scale]
        const labels=[]
        for(const match of source.matchAll(/<(polygon|polyline|path|text)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/text>)/g)){
          const [,kind,raw,body]=match,attributes=Object.fromEntries([...raw.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]))
          if(attributes.class==='dimension-hit')continue
          if(['polygon','polyline'].includes(kind)){
            const values=(attributes.points||'').match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number)||[]
            path(Array.from({length:values.length/2},(_,i)=>point(values.slice(i*2,i*2+2))),kind==='polygon')
          }else if(kind==='path'){
            const tokens=(attributes.d||'').match(/[MLZ]|[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi)||[]
            let segment=[]
            for(let i=0;i<tokens.length;){
              if(tokens[i]==='M'){path(segment);segment=[];i++}
              else if(tokens[i]==='L')i++
              else if(tokens[i]==='Z'){path(segment,true);segment=[];i++}
              else{const a=Number(tokens[i++]),b=Number(tokens[i++]);if(Number.isFinite(a)&&Number.isFinite(b))segment.push(point([a,b]))}
            }
            path(segment)
          }else{
            const text=(body||'').replace(/<[^>]*>/g,'').replaceAll('&amp;','&')
            labels.push({text,at:point([Number(attributes.x),Number(attributes.y)])})
          }
        }
        // Keep annotation letters legible even when several joints coincide.
        const placed=[]
        for(const {text,at} of labels){
          const width=text.length*6+4,left=Math.max(x,Math.min(x+w-width,at[0]-width/2))
          let top=Math.max(y,Math.min(y+h-10,at[1]-8))
          for(let offset=0;offset<h;offset+=11){
            const candidate=[top-offset,top+offset].find(t=>t>=y && t+10<=y+h &&
              placed.every(b=>left+width<=b.left || left>=b.right || Math.abs(t-b.top)>=10))
            if(candidate!==undefined){top=candidate;break}
          }
          if(Math.abs(top+8-at[1])>10)path([at,[left+width/2,top+5]])
          placed.push({left,right:left+width,top})
          page.commands.push(`1 g ${pdfNumber(left)} ${pdfNumber(page.height-top-10)} ${width} 10 re f`)
          page.commands.push(`BT /F1 8 Tf 0 g ${pdfNumber(left+2)} ${pdfNumber(page.height-top-8)} Td ${pdfString(text)} Tj ET`)
        }
      }}
  }
  bytes(){
    const objects=['<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',''],kids=[]
    for(const page of this.pages){
      const stream=page.commands.join('\n'),streamId=objects.length+1
      objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
      const pageId=objects.length+1;kids.push(pageId+' 0 R')
      objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 1 0 R >> >> /Contents ${streamId} 0 R >>`)
    }
    objects[1]=`<< /Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}] >>`
    const catalog=objects.length+1;objects.push('<< /Type /Catalog /Pages 2 0 R >>')
    let source='%PDF-1.4\n',offsets=[0]
    objects.forEach((object,i)=>{offsets.push(source.length);source+=`${i+1} 0 obj\n${object}\nendobj\n`})
    const start=source.length
    source+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objects.length+1} /Root ${catalog} 0 R >>\nstartxref\n${start}\n%%EOF\n`
    return new TextEncoder().encode(source)
  }
}

// Retain the editor's angle references and view filters. Only print letters
// on the drawing so the full values and units can be read in the table.
function detailDrawing(geometry,rows,view){
  const dimensions=rows.map(r=>({...geometry.dimensions.find(d=>d.key===r.key),
    key:r.key,letter:r.letter,a:r.localStart,b:r.localEnd,views:r.views,value:r.value,unit:r.unit}))
  const svg=technicalDrawing({...geometry,dimensions},view)
  return svg.replace(/<g [^>]*data-dimension="([^"]+)"[^>]*>[\s\S]*?<\/g>/g,(group,key)=>{
    const dim=dimensions.find(d=>d.key===key)
    return dim?group.replace(/(<text [^>]*>).*?<\/text>/,(_,tag)=>tag+dim.letter+'</text>'):group
  })
}

function roomDrawing(features,room,document){
  const volumes=[],walls=[]
  for(const feature of features){
    const frame=architecturalFrame(feature,document)
    const parts=architecturalGeometry(feature,document).volumes.map(v=>({
      ...v,vertices:v.vertices.map(point=>framePoint(point,frame))
    }))
    volumes.push(...parts)
    if(room.wallIds.includes(feature.id))walls.push({parts,label:feature.wallId||feature.measurementPrefix||feature.id})
  }
  const geometry={volumes,vertices:volumes.flatMap(v=>v.vertices),dimensions:[]}
  if(!geometry.vertices.length)return {}
  // Project each wall with the full room's fit bounds. The projected polygon
  // centers follow the editor's scale, rotation and attachment transforms.
  const labels=walls.map(({parts,label})=>{
    const svg=technicalDrawing({...geometry,volumes:parts},'top')
    const points=[...svg.matchAll(/<polygon points="([^"]+)"/g)].flatMap(m=>m[1].split(' ').map(pair=>pair.split(',').map(Number)))
    if(!points.length)return ''
    const [x,y]=[0,1].map(i=>points.reduce((sum,p)=>sum+p[i],0)/points.length)
    return `<text x="${x}" y="${y+5}">${label}</text>`
  }).join('')
  return Object.fromEntries(['top','front','side','iso'].map(view=>[view,technicalDrawing(geometry,view)+(view==='top'?labels:'')]))
}

function measurementTable(page,rows,y){
  const right=page.width-24,cols=[24,172,right-213,right-103,right]
  const bottom=y+20+rows.length*17
  for(const x of cols)page.line([x,y],[x,bottom])
  page.line([24,y],[right,y])
  for(const [i,title] of ['Buchstabe · Mess-ID','Messstrecke / Beschreibung','Planwert','Vor Ort'].entries())
    page.text(cols[i]+5,y+13,title,9)
  y+=20
  for(const r of rows){
    page.line([24,y],[right,y])
    const prefix=r.optional?'Soll':r.status==='estimated'?'ca.':r.status==='derived'?'abg.':'M'
    const values=[r.letter+' · '+r.id,r.description,`${prefix} ${r.value} ${r.unit}`]
    if(r.status==='derived')values.push('abgeleitet')
    values.forEach((value,i)=>page.text(cols[i]+5,y+12,value,8))
    y+=17
  }
  page.line([24,y],[right,y])
  return bottom
}

export function createMeasurementPdf(document,{projectName='WERKBOX-Projekt',date=new Date().toLocaleDateString('de-DE'),includeChecks=true}={}){
  const pdf=new MeasurementPdf(),revision=document.survey?.revision||1
  function sheet(room,title='',landscape=true){
    const page=pdf.page(landscape)
    const heading=(text,size)=>{
      const limit=Math.floor((page.width-48)/size)
      return text.length<=limit?text:text.slice(0,limit-3)+'...'
    }
    page.text(24,25,heading('Aufmaßblatt · '+room.label+' · '+room.name,12),12)
    page.text(24,41,heading(date+' · Revision '+revision+' · '+projectName,9),9)
    page.text(24,56,title||'Raumübersicht',9)
    page.text(24,page.height-16,'Skizze ohne Maßstab · ca. = geschätzt · M = gemessen · abg. = abgeleitet · Soll = Kontrollmaß · Istwerte vor Ort eintragen.',8)
    page.text(page.width-62,page.height-16,'Seite '+pdf.pages.length,8)
    return page
  }
  for(const room of document.rooms||[]){
    const all=surveyMeasurements(document,room.id,includeChecks)
    const features=document.features.filter(f=>f.roomId===room.id)
    const base=features.filter(f=>['wall','floor','room'].includes(f.kind))
    const ids=new Set(base.map(f=>f.id))
    const rows=all.filter(r=>ids.has(r.featureId)||r.optional)
    const floor=base.find(f=>f.kind==='floor'||f.kind==='room')
    const drawings=roomDrawing(features,room,document)
    const page=sheet(room,'',!floor||floor.measurements.W>=floor.measurements.D)
    const width=(page.width-60)/2,rx=36+width,height=page.height>700?290:222
    for(const [view,label,x,y,w,h] of [
      ['top','Grundriss · Wandnummern',24,75,width,height],
      ['front','Vorne',rx,75,width,height/2-9],
      ['side','Seite',rx,75+height/2+6,width/2,height/2-9],
      ['iso','Isometrie',rx+width/2,75+height/2+6,width/2,height/2-9]
    ]){
      page.text(x,y,label,9)
      if(drawings[view])page.svg(drawings[view],x,y+3,w,h)
    }
    const start=height+88,capacity=Math.floor((page.height-start-103)/17)
    const end=measurementTable(page,rows.slice(0,capacity),start)
    const notes=String(room.notes||'').split(/\r?\n/).flatMap(line=>line.match(new RegExp('.{1,'+Math.floor((page.width-100)/8)+'}','gu'))||[''])
    page.text(24,end+16,'Notizen',9)
    page.line([24,end+37],[page.width-24,end+37])
    page.line([24,end+54],[page.width-24,end+54])
    notes.slice(0,2).forEach((line,i)=>page.text(70,end+16+i*17,line,8))
    for(let i=capacity;i<rows.length;i+=26){
      const next=sheet(room,'Raummaße · Fortsetzung')
      measurementTable(next,rows.slice(i,i+26),76)
    }
    for(let i=2;i<notes.length;i+=26){
      const next=sheet(room,'Notizen · Fortsetzung')
      notes.slice(i,i+26).forEach((line,j)=>next.text(24,85+j*18,line,9))
    }
    for(const feature of features){
      if(ids.has(feature.id))continue
      const pending=all.filter(r=>r.featureId===feature.id&&!r.optional)
      const geometry=architecturalGeometry(feature,document)
      for(let offset=0;offset<pending.length;offset+=10){
        const part=pending.slice(offset,offset+10)
        const detail=sheet(room,architecturalTemplates[feature.kind].label+' · '+(feature.measurementPrefix||feature.id))
        for(const [i,view] of ['front','side','top','iso'].entries()){
          const x=24+i%2*397,y=74+Math.floor(i/2)*142
          detail.text(x,y,{front:'Vorne',side:'Seite',top:'Grundriss',iso:'Isometrie'}[view],9)
          detail.svg(detailDrawing(geometry,part,view),x,y+3,385,125)
        }
        measurementTable(detail,part,360)
      }
    }
  }
  return {bytes:pdf.bytes(),pages:pdf.pages.length,sizes:pdf.pages.map(p=>[p.width,p.height])}
}
