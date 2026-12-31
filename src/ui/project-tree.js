import {product,variant,positioned} from '../domain/model.js'

export function renderProjectTree(container,{
  items,selected,onSelect,onRemove,onAdjust,onDragStart,onDragEnd,onDragOver,onDrop
}){
  const doc=container.ownerDocument
  function node(parent,tag,role){
    const element=doc.createElement(tag)
    if(role)element.setAttribute('role',role)
    parent.append(element)
    return element
  }
  function button(row,text,label,action){
    const control=node(row,'button')
    control.type='button'
    control.textContent=text
    control.setAttribute('aria-label',label)
    control.addEventListener('click',event=>{
      event.stopPropagation()
      action()
    })
    return control
  }

  const tree=node(doc.createDocumentFragment(),'ul','tree')
  tree.setAttribute('aria-label','Projekt')
  const root=node(tree,'li','treeitem')
  root.setAttribute('aria-label','Raum')
  node(root,'span').textContent='Raum'
  if(items.length)root.setAttribute('aria-expanded','true')
  const parts=node(root,'ul','group')
  let boxNumber=0
  items.forEach((item,index)=>{
    const p=product(item)
    const box=positioned(item) && p.category==='box'
    const title=box ? `Box ${++boxNumber} · ${p.name}` : p.name
    const host=node(parts,'li','treeitem')
    host.dataset.treeIndex=index
    host.classList.toggle('selected',index===selected)
    host.setAttribute('aria-selected',String(index===selected))
    host.setAttribute('aria-label',title)
    const select=()=>onSelect(index)
    button(host,title,title,select)
    if(item.cushion){
      const custom=node(host,'ul','group'),row=node(custom,'li','treeitem')
      host.setAttribute('aria-expanded','true')
      button(row,'Sitzpolster · '+item.cushion.h+' mm · Sonderteil','Sitzpolster auswählen',select)
      button(row,'×','Sitzpolster entfernen',()=>onRemove(index,'cushion'))
    }
    if(!box)return

    // Only the parent knows whether the drag source belongs to this editor.
    host.addEventListener('dragover',event=>onDragOver?.(event,index))
    host.addEventListener('drop',event=>{
      event.stopPropagation()
      onDrop?.(event,index)
    })

    if(!item.insert && !item.door && !item.storage?.length)return
    host.setAttribute('aria-expanded','true')
    const children=node(host,'ul','group')
    function child(entry,kind,prefix,group){
      const color=variant(entry).color
      const label=prefix+product(entry).name+(color ? ' · '+color : '')
      const row=node(children,'li','treeitem')
      row.dataset.treeKind=kind
      row.setAttribute('aria-label',label)
      row.draggable=true
      row.addEventListener('dragstart',event=>onDragStart?.(event,index,kind,group))
      row.addEventListener('dragend',event=>onDragEnd?.(event))
      button(row,label,label,select)
      if(kind==='storage'){
        row.dataset.treeGroup=group
        button(row,'−','Anzahl verringern für '+label,()=>onAdjust(index,group,-1))
        button(row,'+','Anzahl erhöhen für '+label,()=>onAdjust(index,group,1))
      }
      button(row,'×',label+' entfernen',()=>onRemove(index,kind,group))
    }
    if(item.insert)child(item.insert,'insert','Einsatz · ')
    if(item.door)child(item.door,'door','Tür · ')
    item.storage?.forEach((entry,group)=>child(entry,'storage',entry.count+' × ',group))
  })
  container.replaceChildren(tree)
}
