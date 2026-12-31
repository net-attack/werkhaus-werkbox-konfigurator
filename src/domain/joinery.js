// Photo-based visual details only. Tab sizes and loop positions are not
// manufacturer drilling dimensions or evidence for purchasing quantities.
// Reference: holzkiste-stapelbare-buecherregale-massivholz-holzregale-werkbox.jpg
export function joineryPanels(p){
  const {w,h,d}=p,parts=[]
  function add(x,y,z,w,h,d,material,fill,grain){
    parts.push({x,y,z,w,h,d,fill,opacity:1,material,finish:'natural',grain,role:'joinery'})
  }
  function sideLoop(right,y,z,H,D){
    const x=right?w-4:4,border=2
    add(right?w-8:0,y-H/2+2,z-D/2+2,8,H-4,D-4,'spruce','#d9c49a',H>D?'y':'z')
    // Four slightly beveled strips form an elongated, rectangular rubber loop.
    for(const edge of [z-D/2,z+D/2-border])
      add(x-1.5,y-H/2+border,edge,3,H-2*border,border,'rubber','#191b18','y')
    for(const edge of [y-H/2,y+H/2-border])
      add(x-1.5,edge,z-D/2,3,border,D,'rubber','#191b18','z')
  }
  if(p.category==='box')for(const right of [false,true]){
    // Each panel edge uses two identical tongues and rubber loops. The top
    // and bottom tongues use the rear tongue proportions rotated by 90 degrees.
    const tongueLength=50,tongueThickness=14,depthPositions=[.25,.75],rearPositions=[.32,.68]
    for(const y of [14.5,h-15.5])for(const fraction of depthPositions)
      sideLoop(right,y,Math.round(d*fraction),tongueThickness,tongueLength)
    for(const fraction of rearPositions)
      sideLoop(right,Math.round(h*fraction),18,tongueLength,tongueThickness)
  }
  return parts
}
