// Observe completed navigation, never delay it. Group same-turn mode changes into one entrance.
window.pageMotion=(()=>{
 const running=new Map()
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
 function clear(group){
  for(const [effect,key] of running)if(!group||group===key){
   if(effect.id==='shelfCurtain')effect.effect.target.remove()
   running.delete(effect);effect.cancel()
  }
 }
 function play(group,node,from,to,duration,delay=0,easing=ease){
  if(!node||motionLevel()==='off'||document.hidden)return
  const effect=node.animate([from,to],{duration,delay,easing,fill:'backwards'})
  running.set(effect,group)
  effect.oncancel=effect.onfinish=()=>running.delete(effect)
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
   clear('page')
   clear('paper')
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
     const fx=strip.animate([{transform:'scaleY(1)'},{transform:'scaleY(0)'}],{duration:420,delay:i*46,easing:'cubic-bezier(.65,0,.35,1)',fill:'both'})
     fx.id='shelfCurtain';running.set(fx,'page')
     fx.onfinish=fx.oncancel=()=>{strip.remove();running.delete(fx)}
    }
   }else if(next==='reader'&&!(previous==='reader'&&split&&noteChanged&&!bookChanged)){
    enter($('bookTitle'),28,0,0,350)
    if(!bookChanged&&loaded&&!loaded.entering)revealPaper()
   }
  })
 }
 function revealPaper(){
  if(route()!=='reader')return
  clear('paper')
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
   const old=index;index=activeIndex;clear(id)
   if(!box.open||index<0)return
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
 window.addEventListener('blur',clearDock)
 // Keep the wave clipped to each surface, including gaps between cards.
 const pulses=new Set()
 let pressed,pressEffect
 function target(e){
  if(motionLevel()!=='full'||document.hidden||$('today').classList.contains('layingOut'))return
  if(e.target.closest('input:not([type=checkbox]),textarea,select,[disabled]'))return
  return e.target.closest('#rail button,#dayGrid>section,#sceneClock')
 }
 function release(){
  if(!pressed)return
  const node=pressed
  pressed=null
  const start=getComputedStyle(node).scale
  pressEffect?.cancel()
  if(motionLevel()==='full')node.animate({scale:[start==='none'?'1':start,'1.01','0.998','1']},{duration:310,easing:'ease-out'})
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return
  const surface=target(e)
  if(!surface)return
  release()
  pressed=surface.closest('#rail')?surface.querySelector('svg'):surface
  if(pressed)pressEffect=pressed.animate({scale:['1',pressed===surface?getComputedStyle(surface).getPropertyValue('--press-scale').trim():'.86']},{duration:105,fill:'forwards',easing:'ease-out'})
 },true)
 for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,release)
 function stopWave(){
  for(const node of pulses)node.remove()
  pulses.clear()
 }
 function wave(surface,event){
  const dock=rail.contains(surface)
  const bounds=surface.getBoundingClientRect()
  if(!bounds.width)return
  const x=event.detail?event.clientX:bounds.left+bounds.width/2
  const y=event.detail?event.clientY:bounds.top+bounds.height/2
  const nodes=dock?rail.querySelectorAll('button'):document.querySelectorAll('#dayGrid>section,#sceneClock')
  const reach=dock?230:Math.hypot(innerWidth,innerHeight)
  stopWave()
  const boxes=Array.from(nodes,n=>[n,n.getBoundingClientRect()])
  for(const [node,r] of boxes){
   if(!r.width||!r.height)continue
   const distance=Math.hypot(Math.max(r.left-x,0,x-r.right),Math.max(r.top-y,0,y-r.bottom))
   if(distance>reach)continue
   const mask=element(node,'span','','clickWave')
   mask.setAttribute('aria-hidden','true')
   pulses.add(mask)
   const ring=element(mask,'i')
   const factor=r.width/node.offsetWidth
   ring.style.left=((x-r.left)/factor+node.scrollLeft-node.clientLeft)+'px'
   ring.style.top=((y-r.top)/factor+node.scrollTop-node.clientTop)+'px'
   const size=2*reach/factor
   ring.style.width=ring.style.height=size+'px'
   const strength=node===surface?1:dock?.62:.38
   const effect=ring.animate([
    {scale:'.001',opacity:strength},
    {scale:'.39',opacity:strength*.72,offset:.2},
    {scale:'.78',opacity:strength*.36,offset:.5},
    {scale:'1',opacity:0}
   ],{duration:dock?680:1100})
   effect.onfinish=effect.oncancel=()=>{mask.remove();pulses.delete(mask)}
  }
 }
 document.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0)return
  const surface=target(e)
  if(surface)wave(surface,e)
 },true)
 const reset=()=>{clear();clearDock();pressed=null;pressEffect?.cancel();stopWave()}
 $('motion').addEventListener('change',()=>enter($('typeSample'),32,0,0,430,'sample'))
 function refreshLevel(){publishTokens();reset()}
 publishTokens()
 reduceMotion.addEventListener('change',refreshLevel)
 document.addEventListener('visibilitychange',reset)
 return {sync,reset,revealPaper,tokens,refreshLevel}
})()
