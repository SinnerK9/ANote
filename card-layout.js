// Coordinates are local to the desk. Wide scenes and flowing lists retain separate layouts.
function createCardLayout(names,isToday,read,commit){
 const desk=$('today'),stage=$('dayDesk'),toolbar=$('layoutTools'),choice=$('layoutCard')
 const layer=element(stage,'div','','layoutLayer')
 const frame=element(layer,'div','','layoutFrame')
 const wide=matchMedia('(min-width:1000px)')
 let draft,drag,mode,selected,raf
 layer.hidden=true
 for(const edge of ['n','ne','e','se','s','sw','w','nw']){
  const grip=element(frame,'i')
  grip.dataset.edge=edge
  grip.style.left=edge.includes('w')?'0':edge.includes('e')?'100%':'50%'
  grip.style.top=edge.includes('n')?'0':edge.includes('s')?'100%':'50%'
  grip.style.cursor=edge+'-resize'
 }
 const cards=()=>[...stage.querySelectorAll('#dayGrid>section:not([hidden]),#sceneClock:not([hidden])')]
 const kind=()=>desk.classList.contains('spatial')&&wide.matches?'scene':wide.matches?'list':'compact'
 function rect(node){
  const r=node.getBoundingClientRect(),s=stage.getBoundingClientRect()
  return {x:r.left-s.left,y:r.top-s.top,w:r.width,h:r.height}
 }
 const {tokens,specs,size,solve}=deskGeometry
 const scroll=$('dayScroll'),date=stage.querySelector('.dayHead')
 stage.style.setProperty('--card-gap',tokens.gap+'px')
 stage.style.setProperty('--desk-margin',tokens.margin+'px')
 function bounds(){
  const scene=kind()==='scene',width=stage.clientWidth
  const head={x:date.offsetLeft,y:date.offsetTop,w:date.offsetWidth,h:date.offsetHeight}
  const detail=$('breakdown').hidden?0:100
  return {...tokens,width,height:Math.max(746,scroll.clientHeight),left:scene?Math.max(75,Math.round(width*.065)):tokens.margin,
   top:scene?tokens.margin:head.y+head.h+tokens.gap,scene,head,detail,
   columns:width>=800&&!desk.classList.contains('spatial')?2:1,
   merged:$('week').parentNode===$('scores')&&!$('week').hidden}
 }
 function clear(node){
  node.classList.remove('placedCard')
  delete node.dataset.density
  delete node.dataset.overflow
  for(const key of ['left','top','width','height'])node.style.removeProperty(key)
 }
 function draw(node,r){
  const spec=specs[node.id]
  node.dataset.density=r.w<spec.preferredWidth*.92||r.h<spec.preferredHeight*.95?'compact':'normal'
  node.dataset.overflow=spec.overflowPolicy
  node.classList.add('placedCard')
  Object.assign(node.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'})
 }
 function apply(b,positions){
  const nodes=cards()
  const boxes=solve(nodes.map(n=>({id:n.id,wide:n.classList.contains('wide')})),b,positions)
  let bottom=b.head.y+b.head.h
  for(const node of nodes){
   const r=boxes[node.id]
   draw(node,r)
   bottom=Math.max(bottom,r.y+r.h)
  }
  stage.style.minHeight=Math.max(scroll.clientHeight,bottom+b.margin)+'px'
 }
 function outline(){
  if(!draft)return
  const r=rect(selected)
  Object.assign(frame.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'})
  $('layoutSize').textContent=Math.round(r.w)+' × '+Math.round(r.h)
 }
 function refresh(){
  if(desk.hidden||!$('planner').hidden)return
  if(draft&&(!isToday()||mode!==kind()||!cards().includes(selected)))return cancel()
  for(const id in names)clear($(id))
  stage.style.removeProperty('min-height')
  stage.classList.toggle('managed',isToday())
  if(!isToday())return
  apply(bounds(),draft||read()[kind()]||{})
  outline()
 }
 function select(card){
  selected?.classList.remove('layoutSelected')
  selected=card
  selected.classList.add('layoutSelected')
  choice.value=card.id
  $('layoutTimer').hidden=card.id!=='sceneClock'
  outline()
 }
 function begin(card){
  if(!isToday()||draft)return
  const visible=cards()
  if(!visible.length)return
  mode=kind()
  draft={...read()[mode]}
  window.pageMotion?.reset()
  desk.classList.add('layingOut')
  toolbar.hidden=layer.hidden=false
  choice.replaceChildren()
  for(const node of visible)choice.add(new Option(names[node.id],node.id))
  select(card||visible[0])
  refresh()
  $('layoutSave').focus({preventScroll:true})
 }
 function cancel(){
  if(!draft)return
  draft=drag=null
  selected?.classList.remove('layoutSelected')
  desk.classList.remove('layingOut')
  toolbar.hidden=layer.hidden=true
  refresh()
 }
 function save(){
  if(draft&&commit({...read(),[mode]:draft}))cancel()
 }
 function update(box,b){
  const r=size(selected.id,box,b)
  delete draft[selected.id]
  draft[selected.id]={x:r.x/b.width,y:b.scene?r.y/b.height:r.y,w:r.w/b.width,h:selected.id==='scores'?Math.max(0,r.h-b.detail):r.h}
  apply(b,draft)
  outline()
 }
 stage.addEventListener('contextmenu',e=>{
  if(!isToday()||e.target.closest('textarea,input,select'))return
  e.preventDefault()
  if(draft)return
  const card=e.target.closest('#dayGrid>section,#sceneClock')
  if(card)begin(card)
  else $('arrange').click()
 })
 choice.onchange=()=>{select($(choice.value));selected.scrollIntoView({block:'nearest'})}
 $('layoutReset').onclick=()=>{delete draft[selected.id];refresh()}
 $('layoutCancel').onclick=cancel
 $('layoutSave').onclick=save
 layer.onpointerdown=e=>{
  if(e.button!==0)return
  if(!frame.contains(e.target)){
   const card=cards().reverse().find(n=>{
    const r=n.getBoundingClientRect()
    return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom
   })
   if(!card)return
   select(card)
  }
  e.preventDefault()
  layer.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,edge:e.target.dataset.edge||'',box:rect(selected),bounds:bounds()}
 }
 layer.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,{edge,box,bounds:b}=drag
  const r={...box}
  if(!edge){r.x+=dx;r.y+=dy}
  if(edge.includes('e'))r.w=Math.min(b.width-box.x-10,box.w+dx)
  if(edge.includes('s'))r.h=box.h+dy
  if(edge.includes('w')){
   r.w=size(selected.id,{...box,w:Math.min(box.x+box.w-b.left,box.w-dx)},b).w
   r.x=box.x+box.w-r.w
  }
  if(edge.includes('n')){
   r.h=size(selected.id,{...box,y:b.top,h:Math.min(box.y+box.h-b.top,box.h-dy)},b).h
   r.y=box.y+box.h-r.h
  }
  if(!e.altKey){
   const snap=v=>Math.round(v/tokens.step)*tokens.step
   if(!edge){r.x=snap(r.x);r.y=snap(r.y)}
   if(edge.includes('e'))r.w=snap(r.w)
   if(edge.includes('s'))r.h=snap(r.h)
   if(edge.includes('w')){r.x=snap(r.x);r.w=box.x+box.w-r.x}
   if(edge.includes('n')){r.y=snap(r.y);r.h=box.y+box.h-r.y}
  }
  update(r,b)
 }
 layer.onpointerup=e=>{
  if(drag&&(e.clientX!==drag.x||e.clientY!==drag.y))layer.onpointermove(e)
  drag=null
 }
 layer.onlostpointercapture=()=>{drag=null}
 window.addEventListener('keydown',e=>{
  if(!draft)return
  e.stopImmediatePropagation()
  if(e.key==='Escape'){e.preventDefault();cancel()}
  else if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();save()}
  else if(e.key.startsWith('Arrow')&&e.target!==choice){
   e.preventDefault()
   const r=rect(selected),step=e.shiftKey?10:1
   if(e.key==='ArrowLeft')r.x-=step
   if(e.key==='ArrowRight')r.x+=step
   if(e.key==='ArrowUp')r.y-=step
   if(e.key==='ArrowDown')r.y+=step
   update(r,bounds())
  }
 },true)
 const watch=new ResizeObserver(()=>{
  if(!drag&&!desk.hidden&&$('planner').hidden)refresh()
 })
 watch.observe(scroll);watch.observe(date)
 window.addEventListener('resize',()=>{
  cancelAnimationFrame(raf)
  raf=requestAnimationFrame(refresh)
 })
 return {begin,cancel,refresh}
}
