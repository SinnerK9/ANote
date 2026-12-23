;(()=>{
 const page=$('pomo'),rail=$('pomoMode'),card=$('pomoCard'),side=$('sidebar')
 const inputs=['pomoHours','pomoMinutes','pomoSeconds'].map($)
 const storage='anote.pomodoro.v1'
 const state={duration:1500,remaining:1500,until:0,phase:'idle',sound:true,layout:null}
 try{
  const s=JSON.parse(localStorage.getItem(storage))
  if(s&&s.duration>0&&['idle','running','paused','done'].includes(s.phase))Object.assign(state,s)
 }catch{}
 function syncDesktop(){
  const color=getComputedStyle(document.body).getPropertyValue('--green').trim()
  const {phase,until,remaining,duration}=state
  request('desktopClock',{phase,until,remaining,duration,color}).catch(e=>status(e.message,true))
 }
 new MutationObserver(syncDesktop).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 function save(){
  syncDesktop()
  window.study?.focus(state.phase==='running'?state.until:0,state.phase)
  try{localStorage.setItem(storage,JSON.stringify(state))}catch{rail.title='番茄钟 · 本次计时仅在当前窗口有效'}
 }
 Object.assign(glyphs,{
  pomoMode:'M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 14l4-4M9 1h6m-3 0v4m6 2 2-2',
  pomoPlay:'M7 4l12 8-12 8z',pomoStop:'M8 5v14M16 5v14',pomoDone:'M5 12l5 5L20 6'
 })
 setIcon(rail,'pomoMode')
 const pad=n=>String(n).padStart(2,'0')
 const parts=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60]
 function stamp(n){const a=parts(n);return (a[0]?a:a.slice(1)).map(pad).join(':')}
 function fields(){parts(state.duration).forEach((n,i)=>inputs[i].value=n)}
 function setDuration(n){
  state.duration=state.remaining=n
  state.until=0;state.phase='idle'
  fields();paint();save()
 }
 function duration(){
  const total=inputs.reduce((n,el)=>n*60+Number(el.value),0)
  return inputs.every(el=>el.validity.valid)&&Number.isInteger(total)&&total>0&&total<36000000?total:0
 }
 for(const input of inputs){
  input.onfocus=()=>input.select()
  input.oninput=paint
  input.onchange=()=>{if(duration()){state.duration=state.remaining=duration();save()}}
 }
 for(const n of [5,15,25,45,60]){
  const b=button($('pomoPresets'),n+' 分',()=>setDuration(n*60))
  b.type='button';b.dataset.minutes=n
 }
 $('pomoSound').checked=state.sound
 $('pomoSound').onchange=e=>{state.sound=e.target.checked;save()}
 const labels={idle:'准备开始',running:'专注中',paused:'已暂停',done:'时间到'}
 let timeout
 function tick(){
  clearTimeout(timeout)
  if(state.phase==='running'){
   const ms=state.until-Date.now()
   state.remaining=Math.max(0,Math.ceil(ms/1000))
   if(ms<=0){
    state.phase='done';save()
    if(state.sound)request('timerBell').catch(()=>{})
   }else timeout=setTimeout(tick,Math.min(1000,ms))
  }
  paint()
 }
 function paint(){
  const phase=state.phase,running=phase==='running',idle=phase==='idle'
  const left=idle?duration():state.remaining
  const time=stamp(left)
  const action={idle:'开始计时',running:'暂停',paused:'继续',done:'再来一次'}[phase]
  $('pomoFields').disabled=!idle
  $('pomoToggle').textContent=action
  $('pomoToggle').disabled=idle&&!left
  $('pomoState').textContent=labels[phase]
  $('pomoTime').textContent=time
  $('sceneClock').textContent=(running?'Ⅱ  暂停':idle?'▶  开始专注':'▶  '+action)+'　'+time
  $('sceneClock').disabled=idle&&!left
  $('pomoEnd').textContent=running?'预计结束 · '+new Date(state.until).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):idle?(left?'自定义时长':'请输入有效时长'):('共 '+stamp(state.duration))
  for(const b of $('pomoPresets').children)b.setAttribute('aria-pressed',Number(b.dataset.minutes)*60===(idle?left:state.duration))
  const ratio=idle?1:left/state.duration
  $('pomoArc').style.strokeDasharray=ratio+' 1'
  card.style.setProperty('--progress',ratio*100+'%')
  card.querySelector('small').textContent=labels[phase]
  card.querySelector('time').textContent=time
  for(const el of [page,card])el.dataset.digits=time.length
  const mini=$('pomoPause'),label=phase==='done'?'完成':action
  if(mini.title!==label){
   mini.title=label;mini.setAttribute('aria-label',label)
   setIcon(mini,phase==='done'?'pomoDone':running?'pomoStop':'pomoPlay')
  }
  rail.dataset.phase=phase
  card.hidden=!page.hidden||idle
  $('pomoDock').hidden=!state.layout
  position()
 }
 function toggle(){
  if(state.phase==='running'){
   tick()
   if(state.phase!=='running')return
   state.phase='paused';state.until=0
  }else{
   if(state.phase==='idle'){
    if(!duration())return
    setDuration(duration())
   }
   if(state.phase==='done')state.remaining=state.duration
   state.until=Date.now()+state.remaining*1000
   state.phase='running'
  }
  save();tick()
 }
 bridge.addEventListener('message',({data})=>{
  if(data.action==='clockToggle'&&state.phase===data.phase&&['running','paused'].includes(state.phase))toggle()
 })
 $('sceneClock').onclick=toggle
 $('layoutTimer').onclick=()=>{$('layoutCancel').click();show(true)}
 $('pomoForm').onsubmit=e=>{e.preventDefault();toggle()}
 $('pomoPause').onclick=()=>state.phase==='done'?setDuration(state.duration):toggle()
 $('pomoReset').onclick=()=>{clearTimeout(timeout);setDuration(state.phase==='idle'?1500:state.duration)}
 const covered=Array.from(document.querySelectorAll('#sidebar,#shelf,#reader,#resize,body>main'))
 function show(open){
  if(open)window.study?.leave()
  page.hidden=!open
  document.body.classList.toggle('timing',open)
  rail.setAttribute('aria-expanded',String(open))
  for(const node of covered)node.inert=open
  if(open){hideContext();$('pomoToggle').focus()}
  else rail.focus()
  tick()
 }
 rail.onclick=()=>show(page.hidden)
 $('pomoOpen').onclick=()=>show(true)
 $('pomoBack').onclick=()=>show(false)
 $('rail').addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!page.hidden&&b&&b!==rail&&b.id!=='appearance')show(false)
 },true)
 document.addEventListener('keydown',e=>{
  if(page.hidden||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'){e.preventDefault();show(false)}
  else if(e.ctrlKey&&['KeyN','KeyF','Backslash'].includes(e.code)){show(false);return}
  e.stopImmediatePropagation()
 },true)
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
 let drag
 function position(){
  const dock=!card.hidden&&!state.layout&&side.offsetWidth>=190&&!focused()&&innerHeight>480&&!document.body.classList.contains('home')
  side.classList.toggle('pomoDocked',dock)
  if(card.hidden)return
  const box=side.getBoundingClientRect()
  const width=clamp(state.layout?.width??(dock?Math.min(204,box.width-24):182),156,Math.min(370,innerWidth-60))
  card.style.width=width+'px'
  const x=state.layout?.x??(dock?box.left+(box.width-width)/2:focused()?14:58)
  const y=state.layout?.y??innerHeight-card.offsetHeight-(dock?14:43)
  card.style.left=clamp(x,focused()?6:48,innerWidth-width-6)+'px'
  card.style.top=clamp(y,46,innerHeight-card.offsetHeight-6)+'px'
 }
 function dock(){state.layout=null;position();save()}
 $('pomoDock').onclick=$('pomoGrip').ondblclick=dock
 for(const target of [$('pomoGrip'),$('pomoSize')]){
  target.onpointerdown=e=>{
   if(e.button!==0)return
   target.setPointerCapture(e.pointerId)
   drag={rect:card.getBoundingClientRect(),x:e.clientX,y:e.clientY,id:e.pointerId}
  }
  target.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return
   const r=drag.rect,dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.abs(dx)+Math.abs(dy)<3)return
   state.layout=target===$('pomoSize')?{x:r.x,y:r.y,width:clamp(r.width+dx,156,370)}:{x:r.x+dx,y:r.y+dy,width:r.width}
   position()
  }
  target.onlostpointercapture=()=>{drag=null;save()}
 }
 new ResizeObserver(position).observe(side)
 new MutationObserver(position).observe(document.body,{attributes:true,attributeFilter:['class']})
 window.addEventListener('resize',position)
 document.addEventListener('visibilitychange',tick)
 window.addEventListener('focus',tick)
 window.startStudyClock=minutes=>{
  if(['paused','running'].includes(state.phase))return false
  state.duration=state.remaining=minutes*60
  fields()
  state.phase='running';state.until=Date.now()+state.remaining*1000
  save();tick()
  return true
 }
 window.study?.focus(state.phase==='running'?state.until:0,state.phase)
 fields();tick();syncDesktop()
})()
