// SPDX-License-Identifier: GPL-3.0-only
// Original schematic props. Dimensions describe one local bounding volume in mm.
// Placement belongs to the scene group, never to the individual panels.
export const decorationTemplates={
  plant:{label:'Topfpflanze',defaults:{W:260,H:340,D:220}},
  cushion:{label:'Sitzkissen',defaults:{W:420,H:75,D:350}},
  books:{label:'Bücher',defaults:{W:240,H:260,D:180,count:8,seed:42}},
  vase:{label:'Vase',defaults:{W:145,H:230,D:130}},
  bouquet:{label:'Blumenstrauß',defaults:{W:280,H:380,D:210}},
  tv:{label:'Fernseher',defaults:{W:960,H:613,D:210}},
  frame:{label:'Standbilderrahmen',defaults:{W:165,H:210,D:85}}
}

const decorationRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const decorationInteger=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max

// Mirrors the room placement convention without importing the project model.
// Return the input unchanged, or throw a message suitable for the import dialog.
export function validateDecorations(list){
  if(!Array.isArray(list)||list.length>100)throw Error('Maximal 100 Dekorationen.')
  const ids=new Set()
  for(const item of list){
    if(!decorationRecord(item)||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(item.id)||
      ids.has(item.id)||typeof item.type!=='string'||!Object.hasOwn(decorationTemplates,item.type))
      throw Error('Ungültige Dekoration oder doppelte Kennung.')
    ids.add(item.id)
    const {name,placement,parameters,type}=item
    if(name!==undefined&&(typeof name!=='string'||!name.trim()||name.length>120))
      throw Error('Ungültiger Name der Dekoration.')
    if(!decorationRecord(placement)||!['x','y','z'].every(k=>decorationInteger(placement[k],-1e7,1e7))||
      !decorationInteger(placement.rotation,-360,360))throw Error('Ungültige Position oder Drehung der Dekoration.')
    if(!decorationRecord(parameters)||Object.keys(parameters).some(k=>!Object.hasOwn(decorationTemplates[type].defaults,k))||
      !['W','H','D'].every(k=>decorationInteger(parameters[k],30,1500)))
      throw Error('Maße der Dekoration müssen zwischen 30 und 1500 mm liegen.')
    if(type==='books'&&(!decorationInteger(parameters.count,1,Math.min(40,Math.floor(parameters.W/8)))||
      !decorationInteger(parameters.seed,0,4294967295)))throw Error('Ungültige Buchanzahl oder ungültiger Startwert.')
  }
  return list
}

export function decorationPanels(decoration){
  validateDecorations([decoration])
  const {type,parameters:{W,H,D,count,seed}}=decoration
  const parts=[]
  function add(x,y,z,w,h,d,fill,material='mdf',extra={}){
    const grain='xyz'[[w,h,d].indexOf(Math.max(w,h,d))]
    parts.push({x,y,z,w,h,d,fill,material,grain,finish:'color',opacity:1,...extra})
  }
  // Draw a polygon in local coordinates and derive its tight panel bounds.
  function outline(points,z,depth,fill,plane='xy',material='mdf'){
    const u=points.map(p=>p[0]),v=points.map(p=>p[1])
    const x=Math.min(...u),y=Math.min(...v),w=Math.max(...u)-x,h=Math.max(...v)-y
    const extra={shape:'profile',profilePlane:plane,profile:points.map(([a,b])=>[a-x,b-y])}
    if(plane==='xy')add(x,y,z,w,h,depth,fill,material,extra)
    else add(z,x,y,depth,w,h,fill,material,extra)
  }
  function disc(x,y,z,w,h,d,fill){
    add(x-w/2,y-h/2,z,w,h,d,fill,'plastic',{shape:'disc'})
  }
  if(type==='books'){
    // Local unsigned 32-bit sequence keeps saved arrangements reproducible.
    let state=seed
    function random(){
      state=(Math.imul(state,1664525)+1013904223)>>>0
      return state/4294967296
    }
    const palette=['#954d40','#235966','#d2a245','#3e4b63','#63856c','#b57656','#725167']
    const weights=Array.from({length:count},()=>.65+random()*.7)
    const total=weights.reduce((sum,n)=>sum+n,0)
    let x=0,previous=-1
    for(const weight of weights){
      const w=W*weight/total,h=H*(x===0?1:.72+.27*random()),d=D*(.82+.18*random())
      const index=(previous+1+Math.floor(random()*(palette.length-1)))%palette.length
      previous=index
      const color=palette[index],z=D-d
      add(x+w*.08,0,z,w*.84,h*.98,d*.93,'#efe5cc')
      for(const side of [x,x+w*.92])add(side,0,z,w*.08,h,d*.96,color)
      add(x,0,D-d*.07,w,h,d*.06,color,'fabric')
      for(const level of [.09,.82])add(x+w*.08,h*level,D-d*.01,w*.84,h*.015,d*.01,'#e4c185')
      add(x+w*.19,h*(.53+.1*random()),D-d*.01,w*.62,h*.14,d*.01,'#f3e8cc')
      x+=w
    }
  }else if(type==='cushion'){
    // Two rounded fabric faces with contrasting piping at the join.
    for(const y of [0,H*.52])add(.01*W,y,.01*D,.98*W,(y===0 ? .48 : .47)*H,.98*D,'#688e88','fabric')
    add(0,.48*H,0,W,.04*H,D,'#385d5b','fabric')
    for(const x of [.3,.7])for(const z of [.32,.68])
      add((x-.025)*W,.99*H,(z-.025)*D,.05*W,.01*H,.05*D,'#456f69','fabric')
  }else if(type==='tv'){
    // Tabletop pedestal, narrow bezel and blank screen facing positive Z.
    const rim=.022*Math.min(W,H)
    add(.29*W,0,0,.42*W,.025*H,D,'#35383b','metal')
    add(.45*W,.025*H,.35*D,.1*W,.075*H,.19*D,'#282b2e','metal')
    add(0,.1*H,.34*D,W,.9*H,.22*D,'#1b1c20','plastic')
    add(rim,.1*H+rim,.56*D,W-2*rim,.9*H-2*rim,.01*D,'#182431','glass')
  }else if(type==='frame'){
    // Rear easel and a recessed, original landscape print behind the rails.
    outline([[0,0],[0,.12*D],[.58*H,.72*D],[.7*H,.72*D]],.36*W,.28*W,'#765139','yz','birch')
    add(0,0,.72*D,W,H,.08*D,'#73543c','birch')
    const rail=.08*Math.min(W,H)
    for(const x of [0,W-rail])add(x,0,.8*D,rail,H,.2*D,'#ae8057','birch')
    for(const y of [0,H-rail])add(rail,y,.8*D,W-2*rail,rail,.2*D,'#ae8057','birch')
    add(rail,rail,.8*D,W-2*rail,H-2*rail,.025*D,'#fff2d6')
    add(.13*W,.14*H,.825*D,.74*W,.72*H,.02*D,'#b3d5d4')
    const sun=.16*Math.min(W,H)
    disc(.66*W,.68*H,.845*D,sun,sun,.02*D,'#eda451')
    for(const [peak,height,z,fill] of [[.38,.63,.865,'#63847e'],[.7,.49,.885,'#305866']])
      outline([[.13*W,.14*H],[.13*W,.26*H],[peak*W,height*H],[.87*W,.3*H],[.87*W,.14*H]],z*D,.02*D,fill)
  }else{
    const plant=type==='plant',solo=type==='vase'
    const height=H*(solo?1:plant ? .38 : .44),width=W*(solo?1:plant ? .53 : .43)
    const vessel=plant?[[.18,0],[.82,0],[.97,.83],[1,.83],[1,1],[0,1],[0,.83],[.03,.83]]:
      [[.23,0],[.77,0],[.94,.13],[1,.35],[.94,.54],[.73,.71],[.68,.9],[.72,1],
        [.28,1],[.32,.9],[.27,.71],[.06,.54],[0,.35],[.06,.13]]
    outline(vessel.map(([x,y])=>[W/2+(x-.5)*width,y*height*.99]),0,D,plant?'#b96545':'#377c83','xy','plastic')
    const mouth=width*(plant ? .92 : .37)
    add((W-mouth)/2,height*.99,.06*D,mouth,.01*height,.88*D,plant?'#533e30':'#21454a')
    if(plant){
      // Alternating leaf layers fan out from the soil in two planes.
      for(const [tip,level,depth,color] of [[0,.73,.32,'#397254'],[1,.8,.42,'#316349'],
        [.39,1,.48,'#629251'],[.73,.94,.55,'#427e51'],[.16,.62,.65,'#82a859'],[.89,.63,.74,'#528443']]){
        const midX=(tip+.5)/2,midY=(level+.37)/2
        outline([[.5,.37],[midX-.07,midY],[tip,level],[midX+.07,midY]]
          .map(([x,y])=>[x*W,y*H]),depth*D,.035*D,color)
      }
      outline([[.37*H,.49*D],[.63*H,.16*D],[.84*H,0],[.73*H,.32*D],[.43*H,.55*D]],.48*W,.04*W,'#4e8151','yz')
    }else if(!solo){
      for(const [x,y,z,color] of [[.14,.76,.2,'#d98763'],[.5,.9,.32,'#e2af45'],[.86,.75,.49,'#c86461'],
        [.34,.68,.64,'#f4dbac'],[.66,.72,.78,'#e79b49']]){
        const stem=.009*W
        outline([[W/2-stem,height*.97],[W/2+stem,height*.97],[x*W+stem,y*H],[x*W-stem,y*H]],z*D,.025*D,'#50744d')
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3
          disc((x+.08*Math.cos(a))*W,(y+.055*Math.sin(a))*H,(z+.025)*D,.12*W,.104*H,.04*D,color)
        }
        disc(x*W,y*H,(z+.065)*D,.1*W,.08*H,.03*D,'#915933')
      }
    }
  }
  return parts
}
