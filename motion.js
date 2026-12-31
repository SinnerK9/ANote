// Observe completed navigation, never delay it. Group same-turn mode changes into one entrance.
window.pageMotion=(()=>{
 const running=new Set()
 const ease='cubic-bezier(.24,.62,.22,1)'
 // Durations in ms, lift and Z depth in CSS px. Soft is opacity only.
 const levels={
  full:Object.freeze({level:'full',feedback:120,space:480,easing:ease,lift:4,depth:16}),
  soft:Object.freeze({level:'soft',feedback:90,space:160,easing:'ease-out',lift:0,depth:0}),
  off:Object.freeze({level:'off',feedback:0,space:0,easing:'linear',lift:0,depth:0})
 }
 function tokens(){
  const level=motionLevel()
  return Object.hasOwn(levels,level)?levels[level]:levels.off
 }
 let published
 function publishTokens(){
  const next=tokens()
  if(next===published)return
  const style=document.documentElement.style
  style.setProperty('--motion-feedback-ms',next.feedback+'ms')
  style.setProperty('--motion-space-ms',next.space+'ms')
  style.setProperty('--motion-ease',next.easing)
  style.setProperty('--motion-lift',next.lift+'px')
  style.setProperty('--motion-depth',next.depth+'px')
  published=next
 }
 const unavailable=node=>!node.isConnected||node.closest('[hidden]')
 const lifetime=new MutationObserver(()=>{
  for(const job of running)if(unavailable(job.node))dispose(job)
 })
 // The job object is the generation token. A stale callback cannot release its successor.
 function dispose(job){
  if(!running.delete(job))return
  if(!running.size)lifetime.disconnect()
  job.fx.onfinish=job.fx.oncancel=null
  job.fx.cancel()
  job.overlay?.remove()
  job.release?.()
  if(pressed===job)pressed=null
 }
 function clear(scene){
  for(const job of running)if(!scene||job.scene===scene)dispose(job)
 }
 // The caller owns the final DOM state. Only the temporary visual layer is cancelled.
 function animate(scene,node,group,frames,timing,overlay=null){
  if(!node||document.hidden||motionLevel()==='off'||unavailable(node)){
   overlay?.remove()
   return
  }
  for(const old of running){
   if(old.scene!==scene||old.node!==node||old.group!==group)continue
   const style=getComputedStyle(node),start={...frames[0]}
   for(const key of Object.keys(start))if(key in style)start[key]=style[key]
   frames=[start,...frames.slice(1)]
   timing={...timing,delay:0}
   dispose(old)
   break
  }
  const fx=node.animate(frames,timing)
  const job={scene,node,group,fx,overlay}
  if(!running.size)lifetime.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']})
  running.add(job)
  fx.oncancel=()=>dispose(job)
  if(timing.fill!=='forwards')fx.onfinish=()=>dispose(job)
  return job
 }
 function transition(scene,node,group,from,to,timing){
  const job=animate(scene,node,group,[from,to],{...timing,fill:'backwards'})
  return ()=>{if(job)dispose(job)}
 }
 // Only direct, keyed wrappers participate. Leave transforms on their children intact.
 function layoutRects(container){
  const rects=new Map()
  if(document.hidden||motionLevel()==='off'||unavailable(container))return rects
  for(const node of container.children){
   const key=node.dataset.layoutKey
   if(!key||node.hidden||!node.checkVisibility({visibilityProperty:true}))continue
   const r=node.getBoundingClientRect()
   if(!r.width||!r.height||r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight)continue
   // An ambiguous key must never send an item to another instance.
   rects.set(key,rects.has(key)?null:{node,r})
  }
  return rects
 }
 function flip(container,before,duration,path,measured){
  // The caller already applied the new layout. Remove only this batch's old offsets.
  clear(container)
  const after=measured||layoutRects(container),effects=[]
  const {level,easing,space}=tokens()
  for(const [key,item] of after){
   if(!item)continue
   const {node,r}=item,first=before.get(key)?.r
   let frames,ms=duration,curve=easing
   if(!first||level==='soft'){
    frames=[{opacity:0},{opacity:Number(node.style.opacity||1)}]
    ms=Math.min(duration,space,160)
   }else{
    const x=first.left-r.left+(first.width-r.width)/2
    const y=first.top-r.top+(first.height-r.height)/2
    const sx=first.width/r.width,sy=first.height/r.height
    if(item.rackFlight){
     // Spread long flights over more of the same 480 ms, keeping a common landing.
     const distance=Math.min(1,Math.hypot(x,y)/Math.max(1,innerHeight))
     curve='cubic-bezier(.24,'+(.62-.32*distance)+',.22,1)'
    }
    if(!x&&!y&&sx===1&&sy===1)continue
    const lift=path?.(node,first,r)||0
    const steps=lift?12:1
    frames=Array.from({length:steps+1},(_,i)=>{
     const t=i/steps,u=1-t
     const dy=y*u-lift*Math.sin(t*Math.PI)
     const base=item.base||''
     return {transform:'translate('+x*u+'px,'+dy+'px) '+base+' scale('+(1+(sx-1)*u)+','+(1+(sy-1)*u)+')'}
    })
   }
   const job=animate(container,node,'layout',frames,{duration:ms,delay:!first&&level==='full'?item.enterDelay||0:0,easing:curve,fill:'backwards'})
   if(job)effects.push(job.fx)
  }
  return effects
 }
 function depart(scene,layer,lift){
  animate(scene,layer,'exit',[{opacity:.8,translate:'0 0'},{opacity:0,translate:'0 '+lift+'px'}],
   {duration:tokens().feedback,easing:ease},layer)
 }
 // The caller supplies a decorative cover in the current layer, never live content.
 function sharedCover(proxy,from,to,duration,release){
  const valid=r=>r&&r.width>0&&r.height>0&&[r.left,r.top,r.width,r.height].every(Number.isFinite)
  if(!valid(from)||!valid(to)||motionLevel()!=='full'||document.hidden||unavailable(proxy)){
   proxy.remove()
   release()
   return
  }
  proxy.inert=true
  proxy.setAttribute('aria-hidden','true')
  Object.assign(proxy.style,{position:'fixed',pointerEvents:'none',transformOrigin:'0 0',
   left:to.left+'px',top:to.top+'px',width:to.width+'px',height:to.height+'px'})
  const move='translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px)'
  const scale='scale('+from.width/to.width+','+from.height/to.height+')'
  const job=animate('shared',proxy,'cover',[{transform:move+' '+scale},{transform:'none'}],
   {duration,easing:ease,fill:'both'},proxy)
  if(!job)return release()
  job.release=release
  return ()=>dispose(job)
 }
 // Unit progress, velocity per second. Only the lab drives this optional integrator.
 function springStep({position,velocity},target,elapsedMs,durationMs,damping){
  const dt=Math.max(0,Math.min(32,elapsedMs))/1000
  const omega=8000/Math.max(80,durationMs)
  const ratio=Math.max(.55,Math.min(1,damping))
  const decay=ratio*omega,frequency=omega*Math.sqrt(1-ratio*ratio)
  const envelope=Math.exp(-decay*dt)
  const cos=envelope*Math.cos(frequency*dt)
  // At critical damping sin(frequency*t)/frequency tends to t.
  const sin=envelope*(frequency?Math.sin(frequency*dt)/frequency:dt)
  const offset=position-target
  const x=offset*cos+(velocity+decay*offset)*sin
  const v=velocity*cos-(omega*omega*offset+decay*velocity)*sin
  if(Math.abs(x)<.001&&Math.abs(v)<omega*.001)return {position:target,velocity:0,done:true}
  return {position:target+x,velocity:v,done:false}
 }
 function play(scene,node,from,to,duration,delay=0,easing=ease){
  animate(scene,node,'entrance',[from,to],{duration,delay,easing,fill:'backwards'})
 }
 function enter(node,x=0,y=0,delay=0,duration=235,group='page',scale=1){
  if(motionLevel()==='soft'||(!x&&!y&&scale===1)){
   play(group,node,{opacity:.32},{opacity:1},Math.min(duration,220))
  }else play(group,node,{opacity:.04,translate:x+'px '+y+'px',scale},{opacity:1,translate:'0px 0px',scale:1},duration,delay)
 }
 function route(){
  if(!$('pomo').hidden)return 'clock'
  if(!$('today').hidden)return $('planner').hidden?'home':'plan'
  if(!$('shelf').hidden)return 'shelf'
  if(!$('reader').hidden)return 'reader'
  return 'note'
 }
 const root={home:$('dayScroll'),plan:$('planner'),shelf:$('shelf'),reader:$('paper'),note:$('noteArea'),clock:document.querySelector('.timerStage')}
 let last=route(),note=current?.id,book=active?.id,queued=false,dual=document.body.classList.contains('dual')
 function sync(){
  if(queued)return
  queued=true
  queueMicrotask(()=>{
   queued=false
   const next=route(),previous=last
   const split=document.body.classList.contains('dual')
   const noteChanged=current?.id!==note,bookChanged=active?.id!==book
   const changed=next==='note'&&noteChanged||next==='reader'&&(bookChanged||split!==dual||split&&noteChanged)
   if(next===previous&&!changed)return
   dual=split;last=next;note=current?.id;book=active?.id
   const stale=[...running].filter(job=>job.scene==='page'||job.scene==='paper')
   try{navigate(next,previous,split,noteChanged,bookChanged)}
   finally{for(const job of stale)dispose(job)}
  })
 }
 function navigate(next,previous,split,noteChanged,bookChanged){
   if(document.documentElement.hasAttribute('data-launch')||motionLevel()==='off'||document.hidden)return
   if(motionLevel()==='soft')return enter(next==='reader'&&split&&noteChanged?root.note:root[next],0,0,0,210)
   if(next==='note'||next==='reader'&&split&&(previous!=='reader'||noteChanged||!bookChanged)){
    const same=next===previous&&noteChanged
    enter(current?$('noteArea'):$('empty'),same?24:44,0,0,same?325:440)
    if(current)enter($('editor'),0,same?10:18,45,same?280:390)
   }
   if(next==='home'){
    enter(document.querySelector('.dayHead'),0,28,0,420)
    if(!$('sceneClock').hidden)enter($('sceneClock'),0,24,55,420)
    let i=0
    for(const tile of $('dayGrid').children)if(!tile.hidden)
     enter(tile,0,46,85+Math.min(i++,5)*42,440)
   }else if(next==='plan'){
    enter($('projectPane'),-36,0,0,420)
    enter($('planDesk'),48,0,45,460)
    play('page',$('monthGrid'),{clipPath:'inset(0 65% 0 0)',opacity:.55},{clipPath:'inset(0 0% 0 0)',opacity:1},430,100)
   }else if(next==='clock'){
    enter(document.querySelector('.clockFace'),0,32,0,530,'page',.80)
    enter($('pomoForm'),46,0,100,430)
   }else if(next==='shelf'){
    // Five strips of the current shelf colour recede together. No copied DOM or PDF snapshots.
    const box=$('shelf').getBoundingClientRect()
    if(!box.width||!box.height)return
    const tint=getComputedStyle($('stacks')).getPropertyValue('--wood').trim()||'var(--sheet)'
    for(let i=0;i<5;i++){
     const strip=document.createElement('div')
     strip.setAttribute('aria-hidden','true')
     Object.assign(strip.style,{position:'fixed',pointerEvents:'none',zIndex:14,background:tint,opacity:.96,
      left:box.left+i*box.width/5+'px',top:box.top+'px',width:box.width/5+.5+'px',height:box.height+'px',transformOrigin:'top'})
     document.body.append(strip)
     const job=animate('page',strip,'curtain',[{transform:'scaleY(1)'},{transform:'scaleY(0)'}],{duration:420,delay:i*46,easing:'cubic-bezier(.65,0,.35,1)',fill:'both'},strip)
     if(job)job.fx.id='shelfCurtain'
    }
   }else if(next==='reader'&&!(previous==='reader'&&split&&noteChanged&&!bookChanged)){
    if(document.querySelector('.readingBinding'))return
    enter($('bookTitle'),28,0,0,350)
    if(!bookChanged&&loaded&&!loaded.entering)revealPaper()
   }
 }
 // The book opens over the live reader. Never hold a document or wait for it.
 function openBinding(layer,book,from){
  const paper=$('paper'),to=paper.getBoundingClientRect()
  if(document.hidden||route()!=='reader'||tokens().level!=='full'||!to.width||!to.height)return
  const {space,feedback,easing}=tokens(),duration=space+feedback
  const x=to.left+to.width/2,y=to.top+to.height/2
  const scale=Math.min(to.width*.49/from.width,to.height/from.height)
  const start='translate('+from.left+'px,'+(from.top-from.height/2)+'px) rotate('+from.angle+'rad) translateX(-50%)'
  const spread='translate('+x+'px,'+(y-from.height/2)+'px)'
  const end=spread+' scale('+scale+')'
  Object.assign(layer.style,{position:'fixed',inset:0,zIndex:14,pointerEvents:'none',overflow:'hidden'})
  layer.style.setProperty('--open-time',duration+'ms')
  Object.assign(book.style,{width:from.width+'px',height:from.height+'px'})
  document.body.append(layer)
  const job=animate('binding',book,'open',[
   {transform:start,opacity:1,easing},
   {offset:.49,transform:spread+' scale('+scale*.86+')',opacity:1,easing:'ease-in-out'},
   {offset:.78,transform:end,opacity:1},{transform:end,opacity:0}
  ],{duration,fill:'both'},layer)
  if(!job)return
  // Keep the first lines inside the turning cover until both pages have spread.
  const margin=Math.max(0,(to.height-from.height*scale)/2)
  transition('binding',paper,'spread',
   {opacity:0,clipPath:'inset('+margin+'px 8% '+margin+'px 50%)'},
   {opacity:1,clipPath:'inset(0 0 0 0)'},{delay:duration*.52,duration:duration*.48,easing:'ease-out'})
  for(const bar of $('reader').children){
   if(bar!==paper&&!bar.hidden)transition('binding',bar,'ink',{opacity:0},{opacity:1},{delay:space*.7,duration:duration-space*.7})
  }
 }
 const closeBinding=()=>clear('binding')
 window.addEventListener('resize',closeBinding)
 document.addEventListener('pointerdown',closeBinding,true)
 document.addEventListener('keydown',closeBinding,true)
 function revealPaper(){
  if(route()!=='reader')return
  if([...running].some(job=>job.scene==='binding'))return
  const paper=$('paper')
  if(motionLevel()==='full'){
   play('paper',paper,{opacity:.05,clipPath:'inset(0 0 42% 0)'},{opacity:1,clipPath:'inset(0 0 0% 0)'},430)
  }else enter(paper,0,0,0,210,'paper')
 }
 const watcher=new MutationObserver(sync)
 watcher.observe(document.body,{attributes:true,attributeFilter:['class']})
 for(const id of ['today','planner','pomo','reader','shelf'])watcher.observe($(id),{attributes:true,attributeFilter:['hidden']})
 function modal(id,tabs,content){
  const box=$(id)
  let index=-1
  const watch=new MutationObserver(()=>{
   const activeIndex=box.open?[...$(tabs).children].findIndex(b=>b.getAttribute('aria-pressed')==='true'):-1
   if(index===activeIndex)return
   const old=index;index=activeIndex
   if(!box.open||index<0)return clear(id)
   for(const job of running)if(job.scene===id&&job.node===box)dispose(job)
   if(old<0)enter(box,0,30,0,360,id,.955)
   else {
    const dir=index>old?1:-1
    if(id==='studio'&&motionLevel()==='full'){
     play(id,$(content),{clipPath:dir>0?'inset(0 0 0 55%)':'inset(0 55% 0 0)',opacity:.06},{clipPath:'inset(0 0 0 0)',opacity:1},365)
    }else enter($(content),dir*38,0,0,340,id)
   }
  })
  watch.observe(box,{attributes:true,attributeFilter:['open']})
  watch.observe($(tabs),{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']})
 }
 modal('studio','studioNav','studioPanel')
 modal('knowledge','hubTabs','hubResults')
 const card=$('pomoCard')
 let cardHidden=card.hidden
 new MutationObserver(()=>{
  if(cardHidden===card.hidden)return
  cardHidden=card.hidden
  clear('card')
  if(!card.hidden)enter(card,0,24,0,350,'card',.87)
 }).observe(card,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true})
 // Transform only the glyphs so the click targets stay fixed.
 const rail=$('rail')
 let frame=0,pointerY
 function magnify(){
  frame=0
  const buttons=[...rail.querySelectorAll('button')]
  const boxes=buttons.map(b=>b.getBoundingClientRect())
  buttons.forEach((b,i)=>{
   const rect=boxes[i],dy=rect.top+rect.height/2-pointerY
   const weight=rect.height?Math.max(0,1-(dy/98)**2)**3:0
   b.style.setProperty('--dock-scale',(1+.44*weight).toFixed(3))
   b.style.setProperty('--dock-shift',(Math.tanh(dy/24)*weight*5).toFixed(2)+'px')
  })
 }
 function clearDock(){
  cancelAnimationFrame(frame);frame=0
  for(const b of rail.querySelectorAll('button')){
   b.style.removeProperty('--dock-scale')
   b.style.removeProperty('--dock-shift')
  }
 }
 rail.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||motionLevel()!=='full')return
  pointerY=e.clientY
  if(!frame)frame=requestAnimationFrame(magnify)
 })
 for(const event of ['pointerleave','pointercancel','scroll'])rail.addEventListener(event,clearDock)
 // Keep the wave clipped to each surface, including gaps between cards.
 let pressed
 function target(e){
  if(motionLevel()!=='full'||document.hidden||$('today').classList.contains('layingOut'))return
  if(e.target.closest('input:not([type=checkbox]),textarea,select,[disabled]'))return
  return e.target.closest('#rail button,#dayGrid>section,#sceneClock')
 }
 function release(){
  if(!pressed)return
  const job=pressed
  if(motionLevel()!=='full'||document.hidden||unavailable(job.node))return dispose(job)
  animate('press',job.node,'scale',[{scale:'1'},{scale:'1.01'},{scale:'.998'},{scale:'1'}],{duration:310,easing:'ease-out'})
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return
  const surface=target(e)
  if(!surface)return
  release()
  const node=surface.closest('#rail')?surface.querySelector('svg'):surface
  const scale=node===surface?getComputedStyle(surface).getPropertyValue('--press-scale').trim():'.86'
  pressed=animate('press',node,'scale',[{scale:'1'},{scale}],{duration:105,fill:'forwards',easing:'ease-out'})
 },true)
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,release)
 function wave(surface,event){
  const dock=rail.contains(surface)
  const bounds=surface.getBoundingClientRect()
  if(!bounds.width)return
  const x=event.detail?event.clientX:bounds.left+bounds.width/2
  const y=event.detail?event.clientY:bounds.top+bounds.height/2
  const nodes=dock?rail.querySelectorAll('button'):document.querySelectorAll('#dayGrid>section,#sceneClock')
  const reach=dock?230:Math.hypot(innerWidth,innerHeight)
  clear('wave')
  // Read geometry before inserting any masks so each ring shares one layout.
  const targets=[]
  for(const node of nodes){
   const r=node.getBoundingClientRect()
   if(!r.width||!r.height)continue
   const distance=Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom))
   if(distance>reach)continue
   const factor=r.width/node.offsetWidth
   const left=(x-r.left)/factor+node.scrollLeft-node.clientLeft
   const top=(y-r.top)/factor+node.scrollTop-node.clientTop
   targets.push({node,left,top,size:2*reach/factor})
  }
  for(const {node,left,top,size} of targets){
   const mask=element(node,'span','','clickWave')
   mask.setAttribute('aria-hidden','true')
   const ring=element(mask,'i')
   ring.style.left=left+'px'
   ring.style.top=top+'px'
   ring.style.width=ring.style.height=size+'px'
   const strength=node===surface?1:dock?.62:.38
   animate('wave',ring,'pulse',[
    {scale:'.001',opacity:strength},
    {scale:'.39',opacity:strength*.72,offset:.2},
    {scale:'.78',opacity:strength*.36,offset:.5},
    {scale:'1',opacity:0}
   ],{duration:dock?680:1100},mask)
  }
 }
 document.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0)return
  const surface=target(e)
  if(surface)wave(surface,e)
 },true)
 const reset=()=>{clear();clearDock()}
 window.addEventListener('blur',reset)
 $('motion').addEventListener('change',()=>enter($('typeSample'),32,0,0,430,'sample'))
 function refreshLevel(){publishTokens();reset()}
 publishTokens()
 reduceMotion.addEventListener('change',refreshLevel)
 document.addEventListener('visibilitychange',reset)
 return {sync,reset,revealPaper,openBinding,closeBinding,tokens,refreshLevel,transition,springStep,sharedCover,layoutRects,flip,depart,cancelScene:clear}
})()
