(()=>{
 const scenes=Array.from(document.querySelectorAll('.stage'),stage=>{
  stage.append($('sample').content.cloneNode(true))
  return [...stage.firstElementChild.children]
 })
 const level=document.querySelector('[name=level][value=full]')
 let expanded=false,version=0,lastDirection=true
 let spring={position:0,velocity:0},frame=null
 function pose(index,progress){
  const height=[28,65,130,195][index]
  const z=$('depth').disabled?0:Number($('depth').value)*progress
  return 'translate3d(0,'+(-height*progress)+'%,'+z+'px) rotateY('+((index?1:-1)*z/4)+'deg)'
 }
 function draw(nodes,progress){
  nodes.forEach((node,i)=>node.style.transform=pose(i,progress))
 }
 function place(open){
  spring={position:Number(open),velocity:0}
  for(const nodes of scenes)draw(nodes,open)
  expanded=open
 }
 function cancelFrame(){
  if(frame!==null)cancelAnimationFrame(frame)
  frame=null
 }
 function bounce(target,start,duration,settled){
  const damping=Number($('damping').value)
  let previous=start
  $('settle').textContent='运动中'
  function step(now){
   spring=pageMotion.springStep(spring,target,now-previous,duration,damping)
   previous=Math.max(previous,now)
   draw(scenes[0],spring.position)
   if(!spring.done){
    frame=requestAnimationFrame(step)
    return
   }
   frame=null
   $('settle').textContent='收稳 '+Math.round(performance.now()-start)+' ms'
   settled()
  }
  frame=requestAnimationFrame(step)
 }
 function display(state,count=0,elapsed=0){
  $('state').textContent=state
  $('count').textContent=count
  $('elapsed').textContent=Math.round(elapsed)
  $('toggle').textContent=count?'反向':expanded?'收回':'展开'
 }
 function stop(state){
  version++
  cancelFrame()
  place(expanded)
  $('settle').textContent=$('damping').disabled?'0 ms':'等待播放'
  pageMotion.reset()
  display(state)
 }
 function options(){
  const {level,space,easing}=pageMotion.tokens()
  const duration=level==='full'?Number($('duration').value):Math.min(space,Number($('duration').value))
  return {duration,easing,level}
 }
 function configure(){
  pageMotion.refreshLevel()
  stop('就绪')
  const {duration,level}=options()
  $('duration').disabled=level==='off'
  $('depth').disabled=level!=='full'
  $('damping').disabled=level!=='full'||$('mode').value==='instant'
  $('ratio').value=$('damping').disabled?'—':Number($('damping').value).toFixed(2)
  $('settle').textContent=$('damping').disabled?'0 ms':'等待播放'
  $('ms').value=$('duration').value+' ms'
  $('px').value=($('depth').disabled?0:$('depth').value)+' px'
  $('effective').textContent=duration+' ms'
  $('hint').textContent=reduceMotion.matches?'系统已减弱动效，两侧均即时切换。':{
   full:$('damping').disabled?'左侧即时到达，右侧缓动。用左上角菜单切回弹簧。':'阻尼越小，回弹越明显。时长决定右侧用时和左侧速度，弹簧收稳后才停止。播放中可点「反向」。',
   soft:'位置直接切换，仅保留不超过 160 ms 的淡入。深度归零。',
   off:'两侧均即时切换，不播放动画。'
  }[level]
  place(expanded)
 }
 function run(open){
  const id=++version
  cancelFrame()
  const {level,duration,easing}=options()
  const start=performance.now()
  const before=scenes[1].map((_,i)=>pose(i,expanded))
  lastDirection=open
  const useSpring=level==='full'&&$('mode').value==='spring'
  if(useSpring){
   expanded=open
   draw(scenes[1],open)
  }else place(open)
  if(!duration)return display('即时完成')
  const effects=[]
  scenes[1].forEach((node,i)=>{
   const soft=level==='soft'
   pageMotion.transition('lab',node,'sample',
    soft?{opacity:.2}:{transform:before[i]},
    soft?{opacity:1}:{transform:pose(i,open)},{duration,easing})
   effects.push(...node.getAnimations())
  })
  if(!effects.length)return display('即时完成')
  let remaining=effects.length+Number(useSpring)
  display('播放中',remaining)
  function settled(){
   if(version!==id)return
   remaining--
   display(remaining?'播放中':'已完成',remaining,performance.now()-start)
  }
  for(const fx of effects)fx.finished.then(settled,settled)
  if(useSpring)bounce(Number(open),start,duration,settled)
 }
 function reset(){
  stop('就绪')
  level.checked=true
  $('mode').value='spring'
  $('damping').value=$('damping').defaultValue
  const defaults=pageMotion.tokens()
  $('duration').value=defaults.space||480
  $('depth').value=defaults.depth||16
  lastDirection=true
  expanded=false
  configure()
 }
 $('toggle').onclick=()=>run(!expanded)
 $('replay').onclick=()=>{
  stop('就绪')
  place(!lastDirection)
  run(lastDirection)
 }
 $('reset').onclick=reset
 $('mode').onchange=configure
 document.querySelector('.settings').addEventListener('input',configure)
 reduceMotion.addEventListener('change',configure)
 function interrupt(){if(Number($('count').textContent))stop('已停止')}
 window.addEventListener('blur',interrupt)
 document.addEventListener('visibilitychange',interrupt)
 reset()
})()
