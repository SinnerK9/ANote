window.tableTools=(()=>{
 const layer=element(document.body,'div','','gridTools'),bar=element(layer,'div','','gridBar')
 const handles=element(layer,'div'),style=element(document.head,'style')
 const tables=()=>[...editorRoot().querySelectorAll('table')]
 const rect=n=>n.getBoundingClientRect()
 const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
 let hover,selected,drag,frame
 const config=t=>{
  const i=tables().indexOf(t)
  return (current.tableLayout??=[])[i]??={widths:[],heights:[]}
 }
 function paint(){
  if(!current||!editor.vditor?.currentMode)return
  const rules=[]
  tables().forEach((t,i)=>{
   const d=current.tableLayout?.[i]
   if(!d)return
   t.dataset.gridIndex=i
   const q='#editor .vditor-reset table[data-grid-index="'+i+'"]'
   if(d.align==='center'||d.align==='right')rules.push(q+'{margin-left:auto;margin-right:'+(d.align==='center'?'auto':'0')+'}')
   d.widths.forEach((w,c)=>{
    if(w>0)rules.push(q+' tr>:nth-child('+(c+1)+'){width:'+Number(w)+'px;min-width:'+Number(w)+'px;max-width:'+Number(w)+'px;white-space:normal;overflow-wrap:anywhere}')
   })
   d.heights.forEach((h,r)=>{
    if(h>0)rules.push(q+(r?' tbody tr:nth-child('+r+')':' thead tr')+'{height:'+Number(h)+'px}')
   })
  })
  style.textContent=rules.join('\n')
 }
 function structure(t,op,r,c,count){
  hide()
  if(!current.tableLayout)return
  if(op==='deleteTable')current.tableLayout.splice(tables().indexOf(t),1)
  else{
   const d=config(t)
   if(op==='deleteRow')d.heights.splice(r,count)
   if(op==='deleteColumn')d.widths.splice(c,count)
   if(['above','below'].includes(op))d.heights.splice(r+Number(op==='below'),0,null)
   if(['left','right'].includes(op))d.widths.splice(c+Number(op==='right'),0,null)
  }
  requestAnimationFrame(paint)
 }
 function hide(){
  document.body.classList.remove('gridX','gridY')
  hover=null;selected=null;bar.hidden=true;handles.replaceChildren()
  for(const cell of document.querySelectorAll('.gridPicked'))cell.classList.remove('gridPicked')
 }
 function commit(t,fn){
  const v=editor.vditor
  focusCell(t.rows[0].cells[0]);v.undo.addToUndoStack(v)
  fn()
  v.undo.addToUndoStack(v);capture();hide()
 }
 function remove(){
  const {t,axis,lo,hi}=selected
  editTable(t.rows[axis==='row'?lo:0].cells[axis==='col'?lo:0],axis==='all'?'deleteTable':axis==='row'?'deleteRow':'deleteColumn',hi-lo+1)
 }
 function select(cell,axis,end){
  const t=cell.closest('table'),start=axis==='row'?cell.parentNode.rowIndex:cell.cellIndex
  end??=start
  const lo=Math.min(start,end),hi=Math.max(start,end)
  hide();selected={t,axis,lo,hi}
  const cells=[]
  for(const row of t.rows)for(const x of row.cells){
   const index=axis==='row'?row.rowIndex:x.cellIndex
   if(axis==='all'||index>=lo&&index<=hi){x.classList.add('gridPicked');cells.push(x)}
  }
  getSelection().removeAllRanges()
  bar.replaceChildren();bar.hidden=false
  element(bar,'span',axis==='all'?'整表':(hi-lo+1)+(axis==='row'?' 行':' 列'))
  const action=(name,fn)=>button(bar,name,fn)
  if(axis==='all'){
   for(const [key,label] of [['left','表居左'],['center','表居中'],['right','表居右']])action(label,()=>{config(t).align=key;paint();change();hide()})
  }
  if(axis!=='row'){
   for(const [key,label] of [['left','字居左'],['center','字居中'],['right','字居右']])action(label,()=>commit(t,()=>cells.forEach(x=>x.setAttribute('align',key))))
  }
  selected.copy=()=>navigator.clipboard.writeText([...t.rows].map(row=>[...row.cells].filter(x=>x.classList.contains('gridPicked')).map(x=>{
   const value=x.innerText
   return /[\t\n"]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
  })).filter(row=>row.length).map(row=>row.join('\t')).join('\n')).catch(errorMessage)
  action('复制',selected.copy)
  if(axis==='all')action('重置尺寸',()=>{Object.assign(config(t),{widths:[],heights:[]});paint();change();hide()})
  action('清空',()=>confirmAction('清空所选内容？','保留行列结构，可用 Ctrl + Z 撤销。',()=>commit(t,()=>cells.forEach(x=>x.replaceChildren()))))
  action('删除',remove).className='danger'
  const box=rect(cell)
  bar.style.left=clamp(rect(t).left,5,innerWidth-bar.offsetWidth-6)+'px'
  bar.style.top=(box.top>bar.offsetHeight+55?box.top-bar.offsetHeight-20:box.bottom+12)+'px'
 }
 function handle(name,label,x,y,fn){
  const b=button(handles,label,null,'gridHandle')
  b.title=name;b.setAttribute('aria-label',name)
  b.style.left=clamp(x,11,innerWidth-11)+'px';b.style.top=y+'px'
  b.onpointerdown=e=>{if(e.button)return;e.preventDefault();fn(e)}
  return b
 }
 const blockOf=t=>t.closest('[data-type="table"]')||t
 function show(cell){
  if(hover===cell)return
  hover=cell;handles.replaceChildren()
  const t=cell.closest('table'),box=rect(t),r=rect(cell),row=cell.parentNode
  const x=clamp((r.left+r.right)/2,box.left+11,box.right-11),y=clamp((r.top+r.bottom)/2,box.top+10,box.bottom-10)
  const start=(e,type)=>{
   drag={type,t,cell,x:e.clientX,y:e.clientY,id:e.pointerId}
   layer.setPointerCapture(e.pointerId)
   if(type!=='move')select(cell,type)
  }
  handle('单击选整表，拖动移动表格','⠿',box.left-12,box.top-12,e=>start(e,'move')).style.cursor='grab'
  handle('选择行，可拖选多行','⋮',box.left-11,y,e=>start(e,'row')).style.cursor='e-resize'
  handle('选择列，可拖选多列','⋯',x,box.top-11,e=>start(e,'col')).style.cursor='s-resize'
  for(const [op,title,c,a,b] of [
   ['above','顶部加行',t.rows[0].cells[0],box.right-12,box.top-11],
   ['below','底部加行',t.rows[t.rows.length-1].cells[0],x,box.bottom+10],
   ['left','左侧加列',row.cells[0],box.left-11,box.bottom+10],
   ['right','右侧加列',row.cells[row.cells.length-1],box.right+11,y]
  ])handle(title,'＋',a,b,()=>editTable(c,op))
 }
 function border(cell,e){
  const r=rect(cell)
  if(Math.abs(e.clientX-r.right)<5)return [cell,true,1]
  if(Math.abs(e.clientX-r.left)<5)return [cell.previousElementSibling||cell,true,cell.cellIndex?1:-1]
  if(Math.abs(e.clientY-r.bottom)<5)return [cell,false,1]
  if(Math.abs(e.clientY-r.top)<5){
   const i=cell.parentNode.rowIndex
   return [i?cell.closest('table').rows[i-1].cells[cell.cellIndex]:cell,false,i?1:-1]
  }
 }
 function at(e){
  const c=e.target.closest('td,th')
  return c&&current&&editorRoot().contains(c)&&editor.vditor.currentMode!=='sv'?c:null
 }
 document.addEventListener('pointermove',e=>{
  if(drag||selected||layer.contains(e.target))return
  let cell=at(e)
  if(!cell&&!e.buttons&&$('writing').contains(e.target)&&current&&editor.vditor.currentMode!=='sv'){
   for(const t of tables()){
    const b=rect(t)
    if(e.clientX<b.left-18||e.clientX>b.right+18||e.clientY<b.top-18||e.clientY>b.bottom+18)continue
    cell=document.elementFromPoint(clamp(e.clientX,b.left+4,b.right-4),clamp(e.clientY,b.top+4,b.bottom-4))?.closest('td,th')
    if(cell&&t.contains(cell))break
    cell=null
   }
  }
  document.body.classList.remove('gridX','gridY')
  if(cell&&!e.buttons&&$('context').hidden){
   show(cell)
   const edge=border(cell,e)
   if(edge)document.body.classList.add(edge[1]?'gridX':'gridY')
  }else if(hover){
   const b=rect(hover.closest('table')||hover)
   if(e.clientX<b.left-24||e.clientX>b.right+24||e.clientY<b.top-24||e.clientY>b.bottom+24)hide()
  }
 })
 document.addEventListener('pointerdown',e=>{
  if(layer.contains(e.target)||e.target.closest('dialog'))return
  hide()
  const hit=at(e),edge=hit&&border(hit,e)
  if(!edge||e.button)return
  e.preventDefault();e.stopPropagation()
  const [cell,horizontal,sign]=edge,t=cell.closest('table')
  const data=config(t),arr=horizontal?data.widths:data.heights
  const index=horizontal?cell.cellIndex:cell.parentNode.rowIndex
  drag={type:'size',t,arr,index,old:arr[index],horizontal,sign,base:horizontal?rect(cell).width:rect(cell).height,x:e.clientX,y:e.clientY,id:e.pointerId}
  layer.setPointerCapture(e.pointerId)
 },true)
 layer.onpointermove=e=>{
  const d=drag
  if(!d||d.id!==e.pointerId||!d.t.isConnected)return
  const dx=e.clientX-d.x,dy=e.clientY-d.y
  if(!d.moved&&Math.hypot(dx,dy)<3)return
  d.moved=true
  if(d.type==='size'){
   d.arr[d.index]=clamp(Math.round(d.base+d.sign*(d.horizontal?dx:dy)),d.horizontal?44:24,2400)
   paint()
  }else if(d.type==='move'){
   if(!dragQuote)dragQuote={block:blockOf(d.t),root:editorRoot(),id:d.id,started:true}
   Object.assign(dragQuote,{x:e.clientX,y:e.clientY})
   cancelAnimationFrame(dragQuote.frame);updateDrop()
  }else{
   const row=d.type==='row',nodes=row?d.t.rows:d.t.rows[0].cells
   const i=[...nodes].findIndex(n=>row?rect(n).bottom>e.clientY:rect(n).right>e.clientX)
   select(d.cell,d.type,i<0?nodes.length-1:i)
  }
 }
 function finish(cancel=false){
  const d=drag
  if(!d)return
  drag=null
  if(layer.hasPointerCapture(d.id))layer.releasePointerCapture(d.id)
  if(d.type==='move'){
   const dest=dragQuote
   cancelQuote()
   if(!cancel&&!d.moved)select(d.cell,'all')
   else{
    hide()
    if(!cancel&&dest?.valid){
     const layouts=new Map(tables().map((t,i)=>[t,current.tableLayout?.[i]||null]))
     moveQuote(dest.block,dest.before)
     if(current.tableLayout){current.tableLayout=tables().map(t=>layouts.get(t));paint();change()}
    }
   }
  }else if(d.type==='size'){
   if(cancel)d.arr[d.index]=d.old
   else if(d.moved)change()
   paint()
  }
 }
 layer.onpointerup=()=>finish()
 layer.onlostpointercapture=layer.onpointercancel=()=>finish(true)
 bar.onmousedown=e=>e.preventDefault()
 window.addEventListener('keydown',e=>{
  if(e.isComposing||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'){finish(true);hide();return}
  if(selected?.t.isConnected&&e.ctrlKey&&e.code==='KeyC'){
   e.preventDefault();e.stopImmediatePropagation();selected.copy();return
  }
  if(selected?.t.isConnected&&['Delete','Backspace'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation();remove();return
  }
  if(!current||!['Enter','ArrowDown'].includes(e.key)||e.shiftKey||e.altKey||editor.vditor.currentMode==='sv')return
  const sel=getSelection(),node=sel.anchorNode
  const c=(node?.nodeType===1?node:node?.parentElement)?.closest('td,th')
  if(!c||!editorRoot().contains(c)||!c.contains(sel.focusNode))return
  const t=c.closest('table'),i=c.parentNode.rowIndex,last=i===t.rows.length-1
  if(e.key==='ArrowDown'&&(!last||e.ctrlKey||!sel.isCollapsed))return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.key==='Enter'){
   if(e.ctrlKey){document.execCommand('insertLineBreak');capture();return}
   if(last)editTable(c,'below')
   else focusCell(t.rows[i+1].cells[c.cellIndex])
  }else{
   const block=blockOf(t)
   let next=block.nextElementSibling
   if(!next||next.tagName!=='P'){
    next=document.createElement('p');next.dataset.block='0';next.append(document.createElement('br'));block.after(next)
   }
   focusCell(next)
  }
 },true)
 document.addEventListener('scroll',e=>{if(!drag&&!layer.contains(e.target))hide()},true)
 window.addEventListener('resize',hide)
 window.addEventListener('blur',()=>{finish(true);hide()})
 new MutationObserver(()=>{
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
   if(hover&&!hover.isConnected||selected&&!selected.t.isConnected)hide()
   if(current&&editor.vditor?.currentMode)paint()
  })
 }).observe($('editor'),{childList:true,subtree:true})
 hide()
 return {select,structure,paint}
})()
