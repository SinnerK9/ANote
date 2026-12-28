(()=>{
 const track=$('track'),initial=[...track.children],second=initial[1]
 let slot=1,version=0
 function report(state,count=0,ms=0){
  $('state').textContent=state
  $('count').textContent=count
  $('elapsed').textContent=Math.round(ms)
 }
 function update(change,lifted){
  const batch=++version,start=performance.now()
  const before=pageMotion.layoutRects(track)
  change()
  const effects=pageMotion.flip(track,before,Number($('duration').value),(node,first,last)=>{
   if(node!==lifted)return 0
   // Make room for the other tiles without stacking lifts on quick repeats.
   return Math.max(0,last.height*1.3-Math.max(0,last.top-first.top))
  })
  let remaining=effects.length
  if(!remaining)return report('即时完成')
  report('移动中',remaining)
  function finish(){
   if(version!==batch)return
   remaining--
   report(remaining?'移动中':'已完成',remaining,performance.now()-start)
  }
  for(const effect of effects)effect.finished.then(finish,finish)
 }
 $('toggle').onclick=()=>{
  const first=track.firstElementChild
  update(()=>track.append(first),first)
 }
 $('insert').onclick=()=>update(()=>{
  if(second.parentElement===track){
   slot=[...track.children].indexOf(second)
   second.remove()
   $('insert').textContent='插回 02'
  }else{
   track.insertBefore(second,track.children[slot]||null)
   $('insert').textContent='移除 02'
  }
 })
 $('compact').onclick=()=>update(()=>{
  const compact=track.classList.toggle('compact')
  $('compact').textContent=compact?'放大方块':'缩小方块'
 })
 function stop(){
  version++
  pageMotion.reset()
  report('就绪')
 }
 function configure(){
  version++
  pageMotion.refreshLevel()
  const {level,space}=pageMotion.tokens()
  const ms=Number($('duration').value)
  $('duration').disabled=level==='off'
  $('ms').value=(level==='full'?ms:Math.min(ms,space))+' ms'
  report(reduceMotion.matches?'系统已减弱动效':'就绪')
 }
 $('reset').onclick=()=>{
  track.replaceChildren(...initial)
  track.classList.remove('compact')
  $('insert').textContent='移除 02'
  $('compact').textContent='缩小方块'
  document.querySelector('[value=full]').checked=true
  $('duration').value=$('duration').defaultValue
  configure()
 }
 document.querySelector('.settings').addEventListener('input',configure)
 reduceMotion.addEventListener('change',configure)
 window.addEventListener('resize',stop)
 window.addEventListener('blur',stop)
 document.addEventListener('visibilitychange',stop)
 configure()
})()
