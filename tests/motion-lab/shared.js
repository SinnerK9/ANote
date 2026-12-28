(()=>{
 const source=$('source'),target=$('target'),dialog=$('detail'),strip=$('shelfStrip')
 const cover=()=>$('jacket').content.firstElementChild.cloneNode(true)
 source.append(cover())
 target.append(cover())
 const colors=['#887765','#a05f49','#536d6b','#485c71','#c39962','#668472','#784e42']
 const spines=document.querySelector('.spines')
 for(let i=0;i<32;i++){
  const spine=document.createElement('i')
  spine.style.setProperty('--cloth',colors[(i*5+Math.floor(i/4))%colors.length])
  spine.style.width=(19+i*11%23)+'px'
  spine.style.height=(108+i*23%68)+'px'
  spines.append(spine)
 }
 let proxy,cancel
 function report(text,active=0,time=0){
  $('state').textContent=text
  $('count').textContent=active
  $('elapsed').textContent=Math.round(time)
 }
 function rect(node){
  if(!node.isConnected||!node.querySelector('.cover'))return
  const r=node.getBoundingClientRect()
  const clip=node===source?strip.getBoundingClientRect():dialog.getBoundingClientRect()
  if(r.width&&r.height&&r.left>=Math.max(0,clip.left)-.5&&r.right<=Math.min(innerWidth,clip.right)+.5&&
     r.top>=Math.max(0,clip.top)-.5&&r.bottom<=Math.min(innerHeight,clip.bottom)+.5)return r
 }
 function restore(){
  source.classList.toggle('away',dialog.open&&target.isConnected&&!!target.querySelector('.cover')&&target.offsetWidth>0)
  target.classList.remove('away')
 }
 const watch=new MutationObserver(()=>{
  if(!rect(source)||!target.isConnected||!target.querySelector('.cover')||dialog.open&&!rect(target)){
   cancel?.()
   restore()
  }
 })
 function move(open){
  if(open===dialog.open)return
  const start=performance.now()
  const from=proxy?.getBoundingClientRect()||rect(open?source:target)
  cancel?.()
  pageMotion.reset()
  if(open)dialog.showModal()
  else{
   dialog.close()
   const focus=rect(source)?source:$('toggle')
   focus.focus({preventScroll:true})
  }
  const to=rect(open?target:source)
  const state=open?'已打开':'已归位'
  const {level,space,easing}=pageMotion.tokens()
  const duration=Number($('duration').value)
  if(!from||!to||level!=='full'||document.hidden){
   restore()
   if(level==='soft'&&to){
    pageMotion.transition('lab',open?target:source,'fade',{opacity:.3},{opacity:1},{duration:Math.min(duration,space),easing})
   }
   report(!from||!to?'位置不可用，直接切换':state)
   return
  }
  source.classList.add('away')
  target.classList.add('away')
  proxy=document.createElement('div')
  proxy.append(cover())
  proxy.classList.add('flying')
  const host=open?dialog:document.body
  host.append(proxy)
  report('移动中',1)
  cancel=pageMotion.sharedCover(proxy,from,to,duration,()=>{
   proxy=cancel=null
   restore()
   report(state,0,performance.now()-start)
  })
 }
 source.onclick=$('toggle').onclick=()=>move(true)
 $('back').onclick=()=>move(false)
 dialog.oncancel=e=>{e.preventDefault();move(false)}
 dialog.onclose=()=>{
  if(dialog.open)return
  if(dialog.contains(proxy))cancel?.()
  if(!proxy)restore()
 }
 for(const container of [strip,dialog]){
  watch.observe(container,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
 }
 // End a flight if the measured coordinates become stale. Re-measure on every new trip.
 function invalidate(){cancel?.()}
 window.addEventListener('resize',invalidate)
 window.addEventListener('scroll',invalidate,true)
 function configure(){
  pageMotion.refreshLevel()
  const {level,space}=pageMotion.tokens()
  $('duration').disabled=level==='off'
  $('ms').value=(level==='full'?$('duration').value:Math.min(space,Number($('duration').value)))+' ms'
  report(reduceMotion.matches?'系统已减弱动效':'就绪')
 }
 document.querySelector('.settings').addEventListener('input',configure)
 reduceMotion.addEventListener('change',configure)
 $('reset').onclick=()=>{
  document.querySelector('[value=full]').checked=true
  $('duration').value=$('duration').defaultValue
  strip.scrollLeft=0
  configure()
 }
 configure()
})()
