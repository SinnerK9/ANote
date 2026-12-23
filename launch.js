// One foreground stencil over the live workspace. The scene never moves.
window.launchDone=(async()=>{
 const host=$('launch'),root=document.documentElement,brand=window.launchBrand,t=window.launchTiming
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 let tl,finished=false,shown=false,paint,observer
 const show=()=>{if(!shown){shown=true;request('launchFrame').catch(()=>{})}}
 function finish(){
  if(finished)return
  finished=true
  tl?.kill()
  observer?.disconnect()
  reduceMotion.removeEventListener('change',skip)
  window.removeEventListener('keydown',key,true)
  root.removeAttribute('data-launch')
  document.body.style.removeProperty('--entry')
  host.remove()
  show()
 }
 let complete
 const done=new Promise(resolve=>complete=resolve)
 function skip(){finish();complete()}
 function key(e){
  if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();skip()}
  e.stopImmediatePropagation()
 }
 try{
  const start=performance.now()
  while((!db||!study.ready())&&performance.now()-start<5000)await sleep(16)
  if(!db||$('today').hidden||!$('planner').hidden||motionLevel()==='off')return
  const theme=launchTheme(savedLook.scheme)
  host.style.setProperty('--cover',theme.cover)
  await Promise.race([study.backgroundReady(),sleep(t.resourceWait)])
  if(motionLevel()==='soft'){
   show()
   await gsap.to(host,{opacity:0,duration:t.soft/1000,onUpdate(){document.body.style.setProperty('--entry',this.progress())}})
   return
  }
  const svg=(parent,name,attrs={})=>{
   const n=document.createElementNS('http://www.w3.org/2000/svg',name)
   parent.append(n);set(n,attrs);return n
  }
  function set(node,attrs){for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)}
  const canvas=svg(host,'svg'),defs=svg(canvas,'defs')
  const mask=svg(defs,'mask',{id:'entryMask',maskUnits:'userSpaceOnUse',x:0,y:0,width:'100%',height:'100%'})
  const full={width:'100%',height:'100%'}
  svg(mask,'rect',{...full,fill:'white'})
  const clip=svg(svg(defs,'clipPath',{id:'entryWipe'}),'rect')
  const group=svg(mask,'g',{fill:'black'})
  const mark=asset=>{
   if(asset.d)return svg(group,'path',{d:asset.d})
   const text=svg(group,'text',{style:'font:'+(asset.font||brand.font)})
   text.textContent=asset.text
   return text
  }
  const word=mark(brand.wordmark),symbol=mark(brand.symbol)
  const w=word.getBBox(),s=symbol.getBBox()
  if(!w.width||!s.width)return
  const right=brand.origin==='right'
  const initial=brand.symbolBounds||{x:right?w.x+w.width-s.width:w.x,y:w.y,width:s.width,height:w.height}
  set(word,{'clip-path':'url(#entryWipe)'})
  const independent=brand.strategy==='crossfade'
  if(!independent)symbol.remove()
  const aperture=svg(mask,'rect',{fill:'black'})
  const tone=svg(canvas,'rect',{...full,fill:theme.tint})
  svg(canvas,'rect',{...full,class:'veil',mask:'url(#entryMask)'})
  const state={wipe:0,open:0,blend:0,space:0}
  const mix=(a,b,p)=>a+(b-a)*p
  paint=()=>{
   const W=host.clientWidth,H=host.clientHeight
   set(tone,{opacity:theme.contrast*(1-state.blend)})
   const z=Math.min(W*brand.width/w.width,H*brand.height/w.height,brand.maxWidth/w.width)
   const width=mix(initial.width,w.width,state.wipe),x=mix(initial.x,w.x,state.wipe)
   const y=mix(initial.y,w.y,state.wipe),height=mix(initial.height,w.height,state.wipe)
   set(clip,{x,y,width,height})
   set(group,{transform:'translate('+W/2+' '+H/2+') scale('+z+') translate('+(-x-width/2)+' '+(-y-height/2)+')'})
   if(independent){
    const k=Math.min(initial.width/s.width,initial.height/s.height)
    set(symbol,{transform:'translate('+(initial.x+initial.width/2)+' '+(initial.y+initial.height/2)+') scale('+k+') translate('+(-s.x-s.width/2)+' '+(-s.y-s.height/2)+')',opacity:1-state.wipe})
    set(word,{opacity:state.wipe})
   }
   const rw=mix(w.width*z,W,state.open),rh=mix(w.height*z,H,state.open)
   set(aperture,{x:(W-rw)/2,y:(H-rh)/2,width:rw,height:rh,rx:rh*t.roundness*(1-state.open),opacity:state.blend})
   document.body.style.setProperty('--entry',state.space)
  }
  observer=new ResizeObserver(paint);observer.observe(host)
  paint()
  host.classList.add('ready')
  host.addEventListener('pointerdown',skip,{once:true})
  window.addEventListener('keydown',key,true)
  reduceMotion.addEventListener('change',skip,{once:true})
  const unfold=(t.symbol+t.reveal+t.identity)/1000,span=t.unfold/1000
  tl=gsap.timeline({paused:true,onUpdate:paint,onComplete:skip})
   .to(state,{wipe:1,duration:t.reveal/1000,ease:t.revealEase},t.symbol/1000)
   .to(state,{open:1,duration:span,ease:t.unfoldEase},unfold)
   .to(state,{blend:1,duration:span*t.handoff,ease:'sine.inOut'},unfold)
   .to(state,{space:1,duration:span*(1-t.spaceStart)+t.settle/1000,ease:'sine.inOut'},unfold+span*t.spaceStart)
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  if(!finished){show();tl.play()}
  await done
 }catch(error){console.error(error)}finally{finish()}
})()
