// Keys refer to catalog.json IDs and their evidence.source shop pages.
// Only the outer dimensions come from p. Other proportions are illustrative,
// never clearances, compatibility, pack quantities or purchasing information.
const shapePhoto=file=>'https://www.werkhaus.de/shop/images/product_images/original_images/'+file
export const productShapeSpecs = {
  // The shop pages in p.url give the two depths for TRAPEZ and KONVEX.
  // Reference photos can show a different finish of the same construction.
  wh5123: {host:'trapez',photo:shapePhoto('werkbox-trapez-holzkiste-regalsystem-weiss.jpg')},
  wh5139: {host:'convex',photo:shapePhoto('WH_5140__1.jpg')},
  wh5121: {host:'corner',photo:shapePhoto('wh5122.jpg')},
  wh5158: {host:'return',photo:shapePhoto('eckregal-holzkiste-weiss-modulares-regalsystem.jpg')},
  wh5115: {host:'lectern',photo:shapePhoto('WH_5116.jpg'),drawing:shapePhoto('WB_Pult_Ma%C3%9Fe.jpg')},
  wh5160: {desk:'corner',photo:shapePhoto('eckschreibtisch-platte-werkbox-holzkiste.jpg'),
    drawing:shapePhoto('eckschreibtisch-mit-regal-massen-werkbox.jpg')},
  wh6360: {base:'adjustable',photo:shapePhoto('regalsockel-hoehenausgleich-verstellfuesse-regalsystem-werkbox.jpg')},
  wh5109: {base:2,photo:shapePhoto('sockel_stapelkiste_2er_macchiato_500px.jpg')},
  wh5111: {base:3,photo:shapePhoto('sockel_stapelkiste_3er_macchiato_500px.jpg')},
  wh5149: {base:'single',photo:shapePhoto('WH_5149_frontal.jpg')},
  wh6330: {hooks:4,photo:shapePhoto('hakenleiste-holz-haken-anschrauben-wh6330.jpg')},
  wh6337: {plates:3,photo:shapePhoto('wandhalterung-holzkisten-wandregal-schwebend-wh6337.jpg')},
  wh6341: {hanger:true,photo:shapePhoto('kleiderbuegel-design-holz-wh6341.jpg')},
  wh6309: {cover:'corner',photo:shapePhoto('wh6309.jpg')},
  wh5145: {cover:'convex',photo:shapePhoto('WH_5145_WB_KONVEX_Deckplatte.jpg')},
  // Photo references under /shop/images/product_images/original_images/
  wb8541: {grid:[2,2], photo:'sortierbox-regaleinsatz-holzbox-faecher-werkhaus.jpg'},
  wb8582: {bin:'small', photo:'lagerboxen-system-klein-kombinierbar-haushaltsaufbewahrung.jpg'},
  wb8578: {bin:'tall', photo:'grosse-sichtlagerkaesten-lagerbox-modern-werkhaus.jpg'},
  son8584: {tower:true, photo:'sortierturm-stapelbare-faecher-stifthalter-werkhaus.jpg'},
  // Grip diameters and distances below the rim are visual estimates.
  wb8520: {crate:true,grip:[40,60],photo:shapePhoto('kiste-regale-spielzeugkiste.jpg')},
  wb8599: {crate:true,grip:[40,60],photo:shapePhoto('WB_8599_alle_Farben_500px.jpg')},
  wb8581set: {crate:true,grip:[30,32],photo:shapePhoto('ordnungsboxen-holz-modern-grau-werkhaus.jpg')},
  wb8613: {crate:true,grip:[40,72.5], photo:'WB_8613_alle_Farben_500px.jpg'},
  wh5096: {desk:'set', photo:'schreibtisch-mit-holzkisten-ablage-wh5096set.jpg'},
  wh5147: {desk:'extension', photo:'schreibtisch-werkbox-holz-wh5147.jpg'},
  // Layout inferred from catalog descriptions. Back construction, handles,
  // shelf spacing, joint details and the open frame width are uncertain.
  son1069: {tray:true}, wh5117: {frame:true},
  wb8566: {grid:[2,3]}, wb8559: {grid:[1,3]}, wb8568: {grid:[1,5]},
  wb8579: {grid:[1,2]}, son8515: {grid:[1,5]}, son8517: {grid:[1,7]}, son8519: {grid:[1,9]}
}

// Back at z=0, floor at y=0. One unit even for packs. No host scaling.
export function productShape(p,fill){
  const spec=productShapeSpecs[p.id],{w,h,d}=p
  if(!Object.hasOwn(productShapeSpecs,p.id)||![w,h,d].every(n=>Number.isInteger(n)&&n>0))return null
  const parts=[],t=3,wood=spec.desk||spec.frame||spec.host||spec.cover||spec.base||spec.hooks||spec.plates
  const dark={fill:'#282421',finish:'color',material:'plastic'}
  function add(x,y,z,w,h,d,extra){
    const grain='xyz'[[w,h,d].indexOf(Math.max(w,h,d))]
    parts.push({x,y,z,w,h,d,fill,opacity:1,material:wood?'spruce':'mdf',
      finish:wood||p.variants?.some(v=>v.color)?'color':'natural',grain,...extra})
  }
  function sides(y,height,depth=d){
    for(const x of [0,w-t])add(x,y,0,t,height,depth)
  }

  // Local points start at the panel minimum along the two named axes.
  // Extrude through the remaining dimension. Preserve world-aligned bounds.
  function profile(plane,points){
    Object.assign(parts.at(-1),{shape:'profile',profilePlane:plane,profile:points})
  }
  const form=spec.host||spec.cover
  const board=15,short=225
  if(form==='corner'||form==='convex'){
    const corner=form==='corner'
    // Corner has two perpendicular walls. The diagonal is the open face.
    // The small clipped tips and the matching cover taper are visual estimates.
    const outline=corner?[[0,0],[w,0],[w,board],[board,d],[0,d]]:
      [[0,0],[w,0],[w,d],[0,short]]
    if(spec.host){
      add(0,board,0,w,h-2*board,board)
      add(0,board,board,board,h-2*board,(corner?d:short)-board)
      if(!corner)add(w-board,board,board,board,h-2*board,d-board)
    }
    for(const y of spec.cover?[0]:[0,h-board]){
      add(0,y,0,w,spec.cover?h:board,d)
      profile('xz',outline)
    }
  }else if(form==='trapez'){
    add(board,board,0,w-2*board,h-2*board,board)
    for(const x of [0,w-board]){
      add(x,0,0,board,h,d)
      profile('yz',[[0,0],[h,0],[h,short],[0,d]])
    }
    add(board,0,0,w-2*board,board,d)
    add(board,h-board,0,w-2*board,board,short)
  }else if(form==='return'){
    // The left opening stops at 360 depth. The right front cheek projects
    // to 385 (article dimension drawing). Its width is estimated.
    const split=275
    add(0,board,0,w,h-2*board,board)
    add(0,board,board,board,h-2*board,360-board)
    add(w-board,board,board,board,h-2*board,d-2*board)
    for(const y of [0,h-board]){
      add(0,y,0,w,board,d)
      profile('xz',[[0,0],[w,0],[w,d],[split,d],[split,360],[0,360]])
    }
    add(split,board,d-board,w-split,h-2*board,board)
  }else if(form==='lectern'){
    // WB_Pult_Maße shows 245 at front and 390 overall. Only the attachment
    // is included. Two shallow drawers sit below the sloped writing board.
    const x=(w-300)/2,front=245
    add(x,0,0,300,board,d)
    add(x,board,0,300,h-2*board,board)
    for(const side of [x,x+285]){
      add(side,board,board,board,h-2*board,d-board)
      profile('yz',[[0,0],[h-2*board,0],[front-2*board,d-board],[0,d-board]])
    }
    add(x+board,119,board,270,7,d-board)
    for(const y of [board,126]){
      add(x+board,y,d-20,270,101,12,{fill:'#373436',material:'mdf'})
      add(w/2-13,y+40,d-8,26,26,1,{...dark,shape:'disc'})
    }
    add(0,front-board,0,w,h-front+board,d)
    profile('yz',[[h-front,0],[h-front+board,0],[board,d],[0,d]])
    add(65,front+12,d-31,w-130,14,12)
  }else if(spec.desk==='corner'){
    // Plate only. The article drawing gives 360 ends and 150 returns.
    // These imply an 820 diagonal, close to the stated approximate 815.
    add(0,0,0,w,h,d)
    profile('xz',[[0,0],[w,0],[w,360],[w-150,360],[360,d-150],[360,d],[0,d]])
  }else if(spec.base==='adjustable'){
    // One of two independent plates, each with four adjustable feet.
    // Only the combined height is published. Pad shape and offsets estimated.
    add(0,10,0,w,h-10,d)
    for(const x of [15,w-45])for(const z of [15,d-45]){
      add(x,0,z,30,10,30,{...dark,material:'rubber'})
      profile('xz',[[0,10],[4,4],[10,0],[20,0],[26,4],[30,10],
        [30,20],[26,26],[20,30],[10,30],[4,26],[0,20]])
    }
  }else if(spec.base==='single'){
    // Shop: 150 elevation. Rear frame and bridge inferred from the front view.
    for(const z of [0,d-board]){
      add(0,0,z,w,h,board)
      profile('xy',[[0,0],[20,0],[100,103],[w-100,103],[w-20,0],[w,0],
        [w-57,h],[w-70,h],[w-70,135],[70,135],[70,h],[57,h]])
    }
    add(70,135,0,w-140,board,d)
  }else if(spec.base){
    // Visible fascia with shallow bottom relief. Internal bracing unknown.
    for(const z of [0,d-board]){
      add(board,0,z,w-2*board,h,board)
      const span=w-2*board
      profile('xy',[[0,0],[65,0],[65,6],[span-65,6],[span-65,0],[span,0],[span,h],[0,h]])
    }
    for(const x of [0,w-board])add(x,0,0,board,h,d)
  }else if(spec.hooks){
    // Rotate the horizontal product photo into the catalog's long Y axis.
    add(0,0,0,w,h,12)
    for(let i=0;i<spec.hooks;i++){
      add(7,25+i*65,12,36,9,d-12)
      profile('xz',[[0,0],[36,0],[36,11],[15,11],[15,d-24],[30,d-24],[30,d-12],[0,d-12]])
    }
  }else if(spec.plates){
    // One rail and three receiver plates per shop description. Schematic
    // spacing only. No hole locations or mounting clearances implied.
    add(0,0,0,w,h/2,45)
    for(let i=0;i<spec.plates;i++)add(42+i*290,h/2,28,206,h/2,d-28)
  }else if(spec.hanger){
    // Single silhouette from the overlapping three-pack photograph.
    add(0,0,0,w,14,d)
    for(const x of [0,w-18])add(x,14,0,18,16,d)
    add(14,29,0,w-28,h-29,d)
    profile('xy',[[0,0],[0,9],[151,77],[163,92],[181,92],[181,128],
      [178,138],[170,143],[159,143],[151,137],[148,130],[127,130],
      [130,143],[139,156],[153,164],[166,166],[181,163],[194,154],
      [202,142],[204,129],[204,92],[214,92],[226,77],[372,9],[372,0]])
  }else if(spec.grid){
    const [cols,rows]=spec.grid
    add(0,0,0,w,h,t)
    for(const x of [0,w-t])add(x,0,t,t,h,d-t)
    for(let i=0;i<=rows;i++){
      const y=Math.round(i*(h-t)/rows)
      add(t,y,t,w-2*t,t,d-t)
      if(i<rows)for(let j=1;j<cols;j++){
        add(Math.round(j*(w-t)/cols),y+t,t,t,Math.round((i+1)*(h-t)/rows)-y-t,d-t)
      }
    }
  }else if(spec.bin){
    // One continuous cheek on each side. The rear tab aligns with the foot notch.
    const tall=spec.bin==='tall',rise=tall?54:48,run=tall?30:20
    const base=6,tab=10,rear=h-tab,nose=d-run,lipTop=base+rise
    add(t,base,0,w-2*t,t,nose)
    add(t,base+t,0,w-2*t,rear-base-t,t)
    const length=Math.hypot(run,rise),angle=Math.atan2(run,rise)
    const depth=run+t*Math.cos(angle)
    add(t,base+(rise-length)/2,d-depth/2-t/2,w-2*t,length,t,{rotationX:angle})
    const tabStart=Math.round(d*.18),tabEnd=Math.round(d*.34)
    const shoulder=rear-Math.round(h*(tall ? .17 : .09))
    for(const x of [0,w-t]){
      add(x,0,0,t,h,d)
      profile('yz',[[0,0],[rear,0],[rear,tabStart],[h,tabStart],[h,tabEnd],
        [rear,tabEnd],[shoulder,tall?d-8:nose],[lipTop,d],[0,nose],
        [0,tabEnd],[base,tabEnd],[base,tabStart],[0,tabStart]])
    }
  }else if(spec.tower){
    // The bottom gap remains open. Rear closure inside the cubbies is inferred.
    const low=57,high=h-17
    sides(low,high+t-low)
    for(const x of [0,w-t]){
      for(const z of [0,d-36])add(x,0,z,t,low,36)
      add(x,14,36,t,low-14,d-72)
      for(const z of [12,d-30])add(x,high+t,z,t,h-high-t,18)
    }
    add(t,low,0,w-2*t,high+t-low,t)
    for(let i=0;i<4;i++)add(t,low+Math.round((high-low)*i/3),t,w-2*t,t,d-t)
  }else if(spec.crate||spec.tray){
    add(0,0,0,w,t,d)
    sides(t,h-t)
    const [diameter,offset]=spec.grip||[]
    for(const z of spec.tray?[0]:[1,d-t-1]){
      add(t,t,z,w-2*t,h-t,t)
      // Dark symbols on both faces of each end, not drilled geometry.
      if(diameter)for(const face of [z-1,z+t])add((w-diameter)/2,h-offset-diameter/2,face,diameter,diameter,1,{...dark,shape:'disc'})
    }
  }else if(spec.frame){
    const rail=30
    for(const x of [0,w-rail])add(x,0,0,rail,h,d)
    for(const y of [0,h-rail])add(rail,y,0,w-2*rail,rail,d)
  }else if(spec.desk){
    // WH 5008 outer size. Depth offsets, rebates and hardware are approximate.
    function stack(x,y){
      const z=d-360
      for(const bottom of [y,y+385]){
        for(const side of [x,x+285])add(side,bottom,z,15,385,360)
        for(const level of [bottom,bottom+370])add(x+15,level,z,270,15,360)
        add(x+15,bottom+15,z+6,270,355,10)
      }
    }
    if(spec.desk==='set'){
      // Werkbox_Schreibtisch_Keyfactbilder3.png: 600 clear between stacks.
      // WH 5096 top 15. Bases inferred from WH 5155, kit SKU unconfirmed.
      add(0,h-15,0,w,15,d)
      for(const x of [0,w-300]){
        stack(x,h-785)
        add(x,h-800,d-510,300,15,510)
        for(const dx of [20,250])for(const z of [d-480,d-60])add(x+dx,0,z,30,h-800,30,dark)
      }
    }else{
      // WH 5147 shown installed. Both boxes sold separately. Shop overall
      // 800 vs drawing 780 unresolved. Lip, shelf, return and brace estimated.
      stack(0,0)
      add(0,770,0,w-15,15,d)
      add(w-15,0,0,15,h,d)
      add(w-105,0,0,90,770,15)
      add(w-135,375,15,120,15,d-30)
      add(w-118,708,15,116,14,15,{rotationZ:-Math.PI/4})
    }
  }
  return parts
}
