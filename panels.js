import {product,variant} from './model.js'

const palette={'Fichte Grau':'#99948c','Fichte Weiß':'#f4f1e7','Fichte Natur':'#e5bc89',pastellblau:'#9fcadd',pastellgrün:'#aed3b1',pastellgelb:'#f4da96',pastellrot:'#e49890',himbeerrot:'#c03f52',grasgrün:'#74a840',orange:'#e67936',gelb:'#fae331',goldgelb:'#edb42f',dunkelrot:'#9d3631',dunkelgrau:'#515452',weiß:'#faf7ed',Tafellack:'#323733'}
export const color=a=>palette[variant(a).color]||'#cdaa82'

// Local lower-left origin, back at z=0. Panel thicknesses are visual estimates.
export function panels(a) {
  const {w,h,d,category}=product(a), c=color(a), parts=[]
  function part(x,y,z,w,h,d,fill=c) {parts.push({x,y,z,w,h,d,fill})}
  if(category!=='box') part(0,0,0,w,h,d)
  else {
    const t=15,W=w-2*t,H=h-2*t
    part(t,t,0,W,H,9,c)
    part(0,0,0,t,h,d)
    part(w-t,0,0,t,h,d)
    part(t,0,0,W,t,d)
    part(t,h-t,0,W,t,d)
    if(a.insert){
      const name=product(a.insert).name, fill=color(a.insert)
      const grid=name.match(/(\d)x(\d)/)
      const n=Number(name.match(/(\d)er-/)?.[1]||2)
      const cols=grid?+grid[1]:/längs|Kreuz/.test(name)?n:1
      const rows=grid?+grid[2]:/längs/.test(name)?1:n
      if(/Tür|Klappe|Rollo|Kiste|Papierkorb/.test(name)){
        part(t,t,d-10,W,H,10,fill)
        part(w-45,h/2,d-1,15,15,1,'#42382e')
      } else if(/Schublad/.test(name)){
        for(let i=0;i<cols;i++) for(let j=0;j<rows;j++){
          part(t+i*W/cols+2,t+j*H/rows+2,d-12,W/cols-4,H/rows-4,12,fill)
          part(t+(i+.5)*W/cols-16,t+(j+1)*H/rows-12,d-1,32,8,1,'#42382e')
        }
      } else {
        for(let i=1;i<cols;i++) part(t+i*W/cols-4,t,10,8,H,d-10,fill)
        for(let j=1;j<rows;j++) part(t,t+j*H/rows-4,10,W,8,d-10,fill)
      }
    }
  }
  return parts
}
export function face(a) {
  return panels(a).map(({x,y,w,h,fill},i)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#493822" stroke-opacity=".48" stroke-width="1.5" style="filter:brightness(${!i && product(a).category==='box'?.73:1})"/>`).join('')
}
