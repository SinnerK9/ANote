// Local learning log. Store daily aggregates and references, never keystrokes or note bodies.
window.study=(()=>{
 const desk=$('today'),grid=$('dayGrid'),picker=$('dayPicker'),deskPrefs=$('deskPrefs'),palette=$('palette')
 const pad=n=>String(n).padStart(2,'0')
 const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
 const today=()=>key(new Date())
 const offset=(date,n)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return key(d)}
 let selected=today(),previousDay=selected
 const days=new Map(),changed=new Set()
 const planning={projects:[],session:null}
 const blank=()=>({focus:0,read:0,active:0,written:0,pasted:0,deleted:0,quotes:0,plans:[],notes:[],books:[]})
 const get=date=>days.get(date)||blank()
 function touch(date){
  const value=get(date);days.set(date,value);changed.add(date)
  return value
 }
 let store,flushTimer,focusEnd=0,focusFrom=0,activity=null
 function failure(){
  $('dayError').hidden=false
  $('dayError').textContent='学习记录暂时无法保存。请检查本机可用空间，笔记仍按原方式保存。'
 }
 const queued=[]
 let ready=false
 function logged(fn){if(ready)fn();else queued.push(fn)}
 const opening=indexedDB.open('anote-study',1)
 opening.onupgradeneeded=()=>opening.result.createObjectStore('days')
 opening.onerror=()=>{failure();init()}
 opening.onsuccess=()=>{
  store=opening.result
  const tx=store.transaction('days')
  const cursor=tx.objectStore('days').openCursor()
  cursor.onsuccess=()=>{
   const row=cursor.result
   if(!row)return
   if(row.key==='planning')Object.assign(planning,row.value)
   else if(row.key==='timer'){focusFrom=row.value.from;focusEnd=row.value.end}
   else days.set(row.key,row.value)
   row.continue()
  }
  tx.oncomplete=init
  tx.onabort=()=>{store=null;failure();init()}
 }
 function init(){
  ready=true
  for(const fn of queued)fn()
  queued.length=0
  if(!desk.hidden)render()
  planner.refresh()
  window.knowledgeHub?.extras()
 }
 function credit(from,to,type){
  while(from<to){
   const d=new Date(from),day=touch(key(d))
   const stop=Math.min(to,d.setHours(24,0,0,0))
   day[type]+=stop-from
   if(type==='focus'&&planning.session)planning.session.ms+=stop-from
   if(type==='read')day.active+=stop-from
   from=stop
  }
 }
 function settle(now=Date.now()){
  if(focusEnd&&focusFrom){
   credit(focusFrom,Math.min(now,focusEnd),'focus')
   focusFrom=now
   if(now>=focusEnd)focusEnd=focusFrom=0
  }
  if(activity){
   credit(activity.from,Math.min(now,activity.expires),activity.type)
   activity.from=now
   if(now>=activity.expires)activity=null
  }
 }
 function checkpoint(){
  clearTimeout(flushTimer)
  if(!ready||!store)return
  settle()
  const keys=[...changed]
  if(keys.length&&prefs?.studyLog&&prefs.enabled&&!backupTimer)backupTimer=setTimeout(()=>{backupTimer=0;mirror(false)},30000)
  changed.clear()
  return new Promise(resolve=>{
   try{
    const tx=store.transaction('days','readwrite'),bucket=tx.objectStore('days')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>{keys.forEach(k=>changed.add(k));failure();resolve()}
    for(const k of keys)bucket.put(days.get(k),k)
    bucket.put({from:focusFrom,end:focusEnd},'timer')
    bucket.put(planning,'planning')
   }catch{keys.forEach(k=>changed.add(k));failure();resolve()}
  })
 }
 let backupTimer
 function snapshot(){
  if(!ready||!store)throw Error('学习记录尚未就绪')
  settle()
  return JSON.stringify({schema:1,days:Object.fromEntries(days),projects:planning.projects})
 }
 function schedule(){clearTimeout(flushTimer);flushTimer=setTimeout(checkpoint,850)}
 function focus(end,phase){
  const now=Date.now()
  logged(()=>{
   const previousEnd=focusEnd
   settle(now)
   focusEnd=end>now?end:0;focusFrom=focusEnd?now:0
   if(planning.session&&(phase==='idle'||phase==='done'))planner.finish(previousEnd?Math.min(previousEnd,now):now)
   checkpoint()
   if(!desk.hidden)totals()
  })
 }
 function stop(){settle();activity=null}
 function visible(){return desk.hidden&&$('pomo').hidden&&!document.hidden&&document.hasFocus()&&!document.querySelector('dialog[open]')}
 function mark(type,counts={}){
  const now=Date.now(),reading=type==='read',date=key(new Date(now))
  const item=reading?active:current
  if(!item)return
  const id=item.id,page=reading?readingPage:null,track=visible()
  logged(()=>{
   settle(now)
   if(track)activity={type,from:now,expires:now+(Number(localStorage.getItem('anote.timeout.'+type))||(reading?5:2))*60000}
   const data=touch(date)
   if(planning.session&&focusEnd){
    const s=planning.session
    s.written+=counts.written||0
    if(counts.quotes)s.quotes++
    if(reading)s.pages[id]=page
    else if(!s.notes.includes(id))s.notes.push(id)
   }
   for(const [k,v] of Object.entries(counts))data[k]+=v
   if(reading){
    const last=data.books[0]
    if(last?.id===id&&last.page===page)return
    data.books=[{id,page},...data.books.filter(b=>b.id!==id)].slice(0,20)
   }else data.notes=[id,...data.notes.filter(n=>n!==id)].slice(0,20)
   schedule()
  })
 }
 function reading(){if(loaded&&!$('reader').hidden&&visible())mark('read')}
 for(const event of ['wheel','pointerdown','keyup','scroll'])$('paper').addEventListener(event,reading,{passive:true})
 window.addEventListener('blur',()=>{stop();checkpoint()})
 document.addEventListener('visibilitychange',()=>{stop();checkpoint()})
 document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#paper,#editor,#title'))stop()
 },true)
 const count=text=>Array.from((text||'').replace(/[\s\u200b\ufeff]/g,'')).length
 for(const node of [$('title'),$('editor')]){
  let composing=false,removed=0,before=0,pasteAt=0
  const selectedCount=()=>node.id==='title'?count(node.value.slice(node.selectionStart,node.selectionEnd)):count(getSelection().toString())
  const length=()=>count(node.id==='title'?node.value:editorRoot().textContent)
  node.addEventListener('compositionstart',()=>{composing=true;removed=selectedCount()},true)
  node.addEventListener('compositionend',e=>{
   composing=false
   if(e.data)mark('active',{written:count(e.data),deleted:removed})
  },true)
  node.addEventListener('paste',e=>{
   pasteAt=Date.now()
   mark('active',{pasted:count(e.clipboardData?.getData('text/plain')),deleted:selectedCount()})
  },true)
  node.addEventListener('beforeinput',e=>{
   if(composing)return
   removed=selectedCount()
   if(e.inputType?.startsWith('delete'))before=length()
  },true)
  node.addEventListener('input',e=>{
   const kind=e.inputType||''
   if(composing||e.isComposing||kind.includes('Composition')||kind.startsWith('history'))return
   if(kind.startsWith('delete'))mark('active',{deleted:Math.max(removed,before-length(),0)})
   else if(kind==='insertText'||kind==='insertReplacementText')mark('active',{written:count(e.data),deleted:removed})
   else if(kind.startsWith('insertFromPaste')&&Date.now()-pasteAt>500)mark('active',{pasted:count(e.data)})
   else mark('active')
   removed=before=0
  },true)
 }
 const modules=Array.from(grid.children,n=>n.id)
 let layout={startup:true,order:modules,hidden:[],wide:[]}
 try{Object.assign(layout,JSON.parse(localStorage.getItem('anote.dashboard')))}catch{}
 // A small, deterministic fibre tile. Never load an external wallpaper.
 const grain=document.createElement('canvas')
 grain.width=grain.height=200
 const ctx=grain.getContext('2d')
 let seed=467
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=0;i<16500;i++){
  ctx.fillStyle=rand()>.5?'#5538140b':'#fff9eb10'
  ctx.fillRect(rand()*200,rand()*200,rand()>.97?rand()*6:1,.8)
 }
 desk.style.setProperty('--fibre','url('+grain.toDataURL()+')')
 const slip=$('recentNotes')
 if(!layout.order.includes('recentNotes')){
  layout.order.splice(layout.order.indexOf('resume')+1,0,'recentNotes')
  if(layout.order.filter(id=>id!=='recentNotes').join()===modules.filter(id=>id!=='recentNotes').join())layout.order=modules
  if(layout.hidden.includes('resume'))layout.hidden.push('recentNotes')
 }
 const defaults={glass:78,exposure:100,frost:20}
 const photos={light:'linen',warm:'linen',mist:'mist',sage:'jade',walnut:'walnut',forest:'mist',plum:'night',night:'night'}
 let backgroundReady=Promise.resolve()
 function scene(){
  const scheme=document.documentElement.dataset.theme
  let name=layout.scene
  if(!name||name==='paper'||name==='auto'){
   name=photos[scheme]||'linen'
   if(layout.sunClock){
    const h=new Date().getHours()
    if(h<6||h>=21)name='night'
    else if(h>=17)name='walnut'
   }
  }
  if(name==='plain'){delete desk.dataset.scene;desk.style.removeProperty('--landscape');return}
  desk.dataset.scene=name
  const image=name==='custom'?layout.custom:'scene-'+name+'.png'
  const theme=palettes[scheme]||{}
  const source=layout.scene==='custom'?image:theme.launchBackground?.src||image
  const photo=$('sceneImage')
  const fill=theme.launchBackground?.fill
  desk.style.setProperty('--landscape',fill||theme.launchFallbackColor||'var(--sheet)')
  if(fill&&layout.scene!=='custom'&&!theme.launchBackground.src){
   photo.hidden=true;photo.removeAttribute('src');backgroundReady=Promise.resolve()
  }else if(photo.getAttribute('src')!==source){
   photo.hidden=true;photo.src=source
   backgroundReady=photo.decode().then(()=>{if(photo.getAttribute('src')===source)photo.hidden=false}).catch(()=>{})
  }
  for(const k in defaults)desk.style.setProperty('--'+k,(layout[k]??defaults[k])+(k==='frost'?'px':'%'))
 }
 if(layout.startup)scene()
 setInterval(()=>{if(!desk.hidden&&layout.sunClock)scene()},60000)
 function arrange(){
  scene()
  for(const id of layout.order){grid.append($(id));$(id).hidden=layout.hidden.includes(id)}
 }
 function fitRows(){
  let pending
  for(const el of grid.children){
   const wide=el.id==='scores'||layout.wide.includes(el.id)
   el.classList.toggle('wide',wide)
   if(el.hidden)continue
   if(wide){pending?.classList.add('wide');pending=null}
   else pending=pending?null:el
  }
  pending?.classList.add('wide')
 }
 const cardNames={scores:'学习概览',resume:'继续阅读',recentNotes:'最近笔记',memory:'旧笔记回顾',week:'七日趋势',plan:'今日计划',year:'学习足迹',sceneClock:'专注计时'}
 const placement=createCardLayout(cardNames,()=>selected===today(),()=>layout.positions||{},positions=>{
  const next={...layout,positions}
  try{localStorage.setItem('anote.dashboard',JSON.stringify(next))}catch{alert('未能保存布局，请检查本地存储空间。');return false}
  layout=next
  return true
 })
 glyphs.arrange='M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z'
 setIcon($('arrange'),'arrange')
 function start(){if(layout.startup)open()}
 function leave(){
  placement.cancel()
  if(desk.hidden)return
  planner.hide()
  desk.hidden=true
  document.body.classList.remove('home')
  $('homeMode').classList.remove('active')
  for(const n of covered)n.inert=false
 }
 const covered=Array.from(document.querySelectorAll('#sidebar,#shelf,#reader,#resize,body>main'))
 function open(date=today()){
  placement.cancel()
  if(!db)return
  planner.hide()
  stop();checkpoint()
  if(!$('pomo').hidden)$('pomoBack').click()
  if(focused())setFocusMode(false)
  hideContext()
  for(const n of covered)n.inert=true
  document.body.classList.add('home')
  $('homeMode').classList.add('active')
  selected=date;desk.hidden=false;arrange();render()
  $('dayScroll').scrollTop=0
 }
 glyphs.pomoMode='M21 14a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 14l4-4M9 1h6m-3 0v4m6 2 2-2'
 glyphs.homeMode='M3 10 12 3l9 7v10H3ZM9 20v-7h6v7'
 setIcon($('homeMode'),'homeMode')
 $('homeMode').onclick=()=>open()
 $('rail').addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(b&&!['homeMode','studioMode','appearance','backup','cloud','quickSearch','ideaMode','questionMode'].includes(b.id))leave()
 },true)
 const duration=ms=>{
  const n=Math.floor(ms/1000)
  return n>=3600?Math.floor(n/3600)+' 时 '+pad(Math.floor(n/60)%60)+' 分':n>=60?Math.floor(n/60)+' 分 '+pad(n%60)+' 秒':n+' 秒'
 }
 const labels={focus:'专注时长',written:'自主书写',read:'阅读时长',plans:'完成计划'}
 const format=(type,v)=>type==='written'?v.toLocaleString()+' 字':duration(v)
 function totals(){
  const d=get(selected),done=d.plans.filter(p=>p.done).length
  for(const [k,name] of Object.entries(labels)){
   let b=$('scores').querySelector('[data-metric="'+k+'"]')
   if(!b){
    b=button($('totals'),'',()=>{
     if(k==='plans')return planFocus()
     $('series').value=k;bars()
     $('breakdown').hidden=!$('breakdown').hidden
     placement.refresh()
    })
    b.dataset.metric=k
    element(b,'small',name).prepend(icon(({focus:'pomoMode',written:'rename',read:'shelfMode',plans:'check'})[k]))
    element(b,'strong')
   }
   b.lastChild.textContent=k==='plans'?done+' / '+d.plans.length:format(k,d[k])
  }
  $('breakdown').textContent='活跃 '+duration(d.active)+'　·　粘贴 '+d.pasted+' 字　·　摘录 '+d.quotes+' 字　·　删除 '+d.deleted+' 字。专注和活跃分别统计，不相加。'
  $('plan').style.setProperty('--completed',(d.plans.length?100*done/d.plans.length:0)+'%')
  $('plan').querySelector('small').textContent=done+' / '+d.plans.length
 }
 function choose(date){
  if(!date||date>today())return
  selected=date;render()
 }
 $('dayPrev').onclick=()=>choose(offset(selected,-1))
 $('dayNext').onclick=()=>choose(offset(selected,1))
 $('dayNow').onclick=()=>choose(today())
 picker.onchange=()=>choose(picker.value)
 function visit(n){
  if(!n)return
  leave();mode('notes');$('search').value='';showNote(n,n.folders[0]||'')
 }
 function recents(){
  if(desk.hidden||!db)return
  planner.refresh()
  const box=$('recents'),d=get(selected),now=selected===today()
  function clearCovers(){
   for(const cover of box.querySelectorAll('.bookFace')){coverObserver.unobserve(cover);visibleBooks.delete(cover)}
  }
  clearCovers();box.replaceChildren()
  const title=$('resume').querySelector('h2')
  title.textContent=now?'继续阅读':'当天阅读'
  button(title,'藏书室 ↗',()=>$('shelfMode').click())
  const docs=now?Object.entries(db.books).filter(([id,v])=>v.lastRead&&byId.has(id)).sort((a,b)=>b[1].lastRead-a[1].lastRead).slice(0,7).map(([id,v])=>({id,page:v.page})):d.books.filter(x=>byId.has(x.id))
  const rack=element(box,'div','','miniRack')
  const detail=element(box,'div','','bookDetail')
  function display(index){
   clearCovers()
   rack.replaceChildren();detail.replaceChildren()
   const list=[docs[index],...docs.filter((_,i)=>i!==index)].filter(Boolean)
   for(const [i,entry] of list.entries()){
    const {id,page}=entry,book=byId.get(id),meta=db.books[id]||{}
    const label=bookLabel(book)
    const read=()=>{leave();readBook(book,page,false)}
    const b=button(rack,'',i?()=>display(docs.indexOf(entry)):read,i?'bookSpine':'bookFace')
    b.title=label+(i?' · 预览封面':' · 继续阅读')
    b.setAttribute('aria-label',b.title)
    const [cloth,ink]=jackets[parseInt(id.slice(0,6),16)%jackets.length||0]
    b.style.setProperty('--cloth',cloth);b.style.setProperty('--letters',ink)
    element(b,'span',i?meta.spine||label:label)
    if(i)b.style.height=106+(parseInt(id.slice(-2),16)%35||0)+'px'
    else{
     element(b,'small',book.ext.toUpperCase())
     observeCover(b,book)
     const info=button(detail,'',read,'bookContinue')
     element(info,'strong',label).title=label
     const percent=meta.total?Math.min(100,Math.round(100*(page||1)/meta.total)):0
     element(info,'small',(book.ext==='pdf'?'第 '+(page||1)+' 页':'位置 '+(page||1))+(meta.total?'　·　'+percent+'%':''))
     if(meta.total)element(info,'i').style.setProperty('--progress',percent+'%')
     button(detail,'继续阅读 ↗',read,'readOn')
    }
   }
   if(!list.length){
    const empty=button(rack,'',()=>$('shelfMode').click(),'emptyRack')
    empty.append(icon('shelfMode'));element(empty,'span',now?'从藏书室挑一本书':'当天没有阅读记录')
   }
  }
  display(0)
  const notes=now?[...db.notes].sort((a,b)=>b.time-a.time).slice(0,3):d.notes.map(id=>db.notes.find(n=>n.id===id)).filter(Boolean)
  slip.replaceChildren()
  if(slip.hidden)return
  element(slip,'h2',now?'最近笔记':'当天编辑的笔记')
  const noteBox=element(slip,'div','','recentList')
  for(const n of notes){
   const b=button(noteBox,'',()=>visit(n),'dayNote')
   const first=n.body.trimStart().split('\n',1)[0].replace(/^#+\s*/,'').trim().slice(0,90)
   const label=n.title.trim()||first||'空白笔记 · '+new Date(n.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})
   b.title=label;b.append(icon('notesMode'));element(b,'span',label);element(b,'small',new Date(n.time).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'}))
  }
  if(!notes.length)element(noteBox,'p',now?'最近编辑的笔记会显示在这里。':'这天没有编辑笔记。')
 }

 const taskInput=$('addPlan').querySelector('input')
 function tasks(){
  const box=$('tasks'),list=get(selected).plans
  box.replaceChildren()
  for(const task of list){
   const row=element(box,'div'),label=element(row,'label'),check=element(label,'input')
   check.type='checkbox';check.checked=task.done
   element(label,'span',task.text)
   check.onchange=()=>{planner.complete(task,selected,check.checked);updatePlans()}
   if(!task.done&&selected===today()){
    const b=button(row,'▶',()=>planner.launch(task,selected))
    b.title='开始学习';b.setAttribute('aria-label','开始学习 '+task.text)
   }
   button(row,'···',()=>planner.edit(task,selected)).title='编辑与安排任务'
   button(row,'×',()=>confirmAction('删除这项计划？',task.text,()=>{
    if(!planner.locked(task)){list.splice(list.indexOf(task),1);updatePlans()}
   })).title='删除计划'
  }
  if(!list.length)element(box,'p',selected===today()?'今天想完成哪件事？':'这一天没有计划。')
 }
 function updatePlans(){touch(selected);checkpoint();tasks();totals();heat();window.knowledgeHub?.extras()}
 $('addPlan').onsubmit=e=>{
  e.preventDefault()
  if(!ready||!taskInput.value.trim())return
  touch(selected).plans.push({text:taskInput.value.trim(),done:false})
  taskInput.value='';updatePlans();$('tasks').scrollTop=$('tasks').scrollHeight
 }
 function planFocus(){
  if(desk.hidden)open()
  $('plan').hidden=false;fitRows();placement.refresh()
  if(selected===today())taskInput.focus()
  $('plan').scrollIntoView({block:'nearest'})
 }
 function bars(){
  const type=$('series').value,box=$('bars')
  box.replaceChildren()
  const dates=Array.from({length:7},(_,i)=>offset(selected,i-6))
  const peak=Math.max(1,...dates.map(d=>get(d)[type]))
  for(const date of dates){
   const n=get(date)[type],b=button(box,'',()=>choose(date))
   b.title=date+' · '+format(type,n)
   element(b,'span',n?format(type,n):'—')
   const bar=element(b,'i')
   bar.style.setProperty('--ratio',n/peak)
   bar.style.setProperty('--barHeight','calc(3px + 72px * var(--ratio))')
   element(b,'small',date===today()?'今天':date.slice(5).replace('-','/'))
  }
 }
 $('series').onchange=bars
 function heat(){
  const box=$('heat')
  box.replaceChildren()
  let count=0
  for(let i=27;i>=0;i--){
   const date=offset(selected,-i),d=get(date)
   const n=Math.max(d.focus,d.active)/60000
   const v=n||d.written||d.pasted||d.quotes||d.plans.some(t=>t.done)
   const b=button(box,'',()=>choose(date))
   b.tabIndex=-1
   b.title=date+' · 专注 '+duration(d.focus)+' · 自主书写 '+d.written+' 字'
   b.setAttribute('aria-label',b.title)
   if(v){count++;b.style.setProperty('--level',Math.min(100,32+n*.55)+'%')}
  }
  $('year').querySelector('small').textContent='近 28 天 · '+count+' 天'
 }
 let memoryId
 function memory(shuffle=false){
  const b=$('revisit'),all=db.notes.filter(n=>n.body.trim())
  const n=(!shuffle&&all.find(n=>n.id===memoryId))||all[(Math.max(0,all.findIndex(n=>n.id===memoryId))+Number(shuffle))%all.length]
  memoryId=n?.id;b.replaceChildren();$('shuffle').disabled=all.length<2
  if(!n){b.textContent='写下第一篇笔记后，在这里重温过去的想法。';b.onclick=null;return}
  element(b,'strong',noteLabel(n))
  element(b,'span',n.body.slice(0,500).replace(/!\[[^\]]*\]\([^)]+\)/g,'').replace(/[#>*_`]/g,'').trim().slice(0,140))
  element(b,'small','打开笔记 ↗');b.onclick=()=>visit(n)
 }
 $('shuffle').onclick=()=>memory(true)
 function render(){
  $('dayDesk').classList.toggle('panorama',!layout.wide.length&&layout.order.join()===modules.join()&&selected===today())
  const spatial=!!desk.dataset.scene&&$('dayDesk').classList.contains('panorama')
  desk.classList.toggle('spatial',spatial)
  const merged=spatial&&!layout.hidden.includes('scores')
  if(merged&&$('week').parentNode!==$('scores'))$('scores').append($('week'))
  else if(!merged&&$('week').parentNode!==grid)arrange()
  $('sceneClock').hidden=layout.clock===false||selected!==today()
  const d=new Date(selected+'T12:00:00'),now=selected===today()
  picker.value=selected;picker.max=today();$('dayNext').disabled=now
  $('dateCaption').textContent=d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})
  const h=new Date().getHours()
  $('hello').textContent=now?localStorage.getItem('anote.greeting')||(h<6?'夜深了':h<12?'早上好':h<18?'下午好':'晚上好'):'这一天的学习'
  window.insights?.decorate()
  $('plan').querySelector('h2').firstChild.textContent=now?'今日计划':'当日计划'
  $('addPlan').hidden=!now
  $('memory').hidden=!now||layout.hidden.includes('memory')
  fitRows();totals();recents();tasks();bars();memory();heat()
  placement.refresh()
 }
 function settingsPage(cards){
  $('cardOptions').hidden=!cards
  $('sceneOptions').hidden=cards
  $('cardTab').setAttribute('aria-pressed',String(cards))
  $('sceneTab').setAttribute('aria-pressed',String(!cards))
 }
 $('cardTab').onclick=()=>settingsPage(true)
 $('sceneTab').onclick=()=>settingsPage(false)
 let resetPositions=false
 $('arrange').onclick=()=>{
  resetPositions=false
  $('editLayout').disabled=selected!==today()
  settingsPage(true)
  $('showClock').checked=layout.clock!==false
  $('deskScene').value=layout.scene&&layout.scene!=='paper'?layout.scene:'auto'
  $('landscapeFile').value=''
  $('deskScene').onchange()
  $('sunClock').checked=!!layout.sunClock
  for(const k in defaults)$(k).value=layout[k]??defaults[k]
  $('startupHome').checked=layout.startup
  const list=$('modules');list.replaceChildren()
  let moving
  for(const id of layout.order){
   const row=element(list,'div'),label=element(row,'label'),toggle=element(label,'input')
   row.draggable=true
   row.ondragstart=e=>{moving=row;e.dataTransfer.setData('text/plain',id)}
   row.ondragend=()=>{moving=null}
   row.ondragover=e=>{if(moving)e.preventDefault()}
   row.ondrop=e=>{
    e.preventDefault()
    if(!moving||moving===row)return
    if(moving.offsetTop<row.offsetTop)row.after(moving)
    else row.before(moving)
   }
   toggle.type='checkbox';toggle.checked=!layout.hidden.includes(id);toggle.value=id
   label.append(cardNames[id])
   if(!['year','scores'].includes(id)){
    const size=button(row,'整行',()=>size.setAttribute('aria-pressed',String(size.getAttribute('aria-pressed')!=='true')))
    size.setAttribute('aria-pressed',String(layout.wide.includes(id)))
   }
   button(row,'↑',()=>row.previousElementSibling?.before(row)).title='上移'
   button(row,'↓',()=>row.nextElementSibling?.after(row)).title='下移'
  }
  deskPrefs.showModal()
  deskPrefs.scrollTop=0
 }
 for(const b of deskPrefs.querySelectorAll('[data-close]'))b.onclick=()=>deskPrefs.close()
 $('deskScene').onchange=()=>{
  $('landscapeFile').hidden=$('deskScene').value!=='custom'
  $('sunClock').disabled=$('deskScene').value!=='auto'
  $('sceneControls').hidden=$('deskScene').value==='plain'
 }
 $('restoreScene').onclick=()=>{
  resetPositions=true
  $('showClock').checked=true
  $('deskScene').value='auto';$('deskScene').onchange()
  $('sunClock').checked=false
  for(const k in defaults)$(k).value=defaults[k]
  for(const id of modules){
   const check=$('modules').querySelector('input[value="'+id+'"]')
   check.checked=true
   const row=check.closest('div')
   row.querySelector('[aria-pressed]')?.setAttribute('aria-pressed','false')
   $('modules').append(row)
  }
 }
 async function wallpaper(file){
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),ratio=Math.min(1,2400/Math.max(bitmap.width,bitmap.height))
  canvas.width=bitmap.width*ratio;canvas.height=bitmap.height*ratio
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg',.86)
 }
 $('editLayout').onclick=()=>savePreferences(true)
 $('saveDesk').onclick=()=>savePreferences(false)
 async function savePreferences(edit){
  const inputs=[...$('modules').querySelectorAll('input')]
  if(!$("showClock").checked&&!inputs.some(b=>b.checked))return alert('请至少保留一个组件。')
  const wide=inputs.filter(b=>b.closest('div').querySelector('[aria-pressed=true]')).map(b=>b.value)
  const next={wide,clock:$('showClock').checked,scene:$('deskScene').value,startup:$('startupHome').checked,order:inputs.map(b=>b.value),hidden:inputs.filter(b=>!b.checked).map(b=>b.value)}
  for(const k in defaults)next[k]=+$(k).value
  if(!resetPositions)next.positions=layout.positions
  next.sunClock=$('sunClock').checked
  if(next.scene==='custom'){
   const file=$('landscapeFile').files[0]
   try{next.custom=file?await wallpaper(file):layout.custom}catch{return alert('图片无法读取，请换一张图片。')}
   if(!next.custom)return alert('请先选择一张背景图片。')
  }
  try{localStorage.setItem('anote.dashboard',JSON.stringify(next))}catch{return alert('主页设置未保存，存储空间不足，请尝试更小的图片。')}
  layout=next
  deskPrefs.close();arrange();render()
  if(edit)placement.begin()
 }
 const planner=createPlanner({planning,days,get,touch,checkpoint,open,leave,today,offset,key,duration,visit,render,ready:()=>ready})
 const go=id=>()=>$(id).click()
 const actions=[
  ['今日','1',go('homeMode'),'homeMode'],['我的笔记','2',go('notesMode'),'notesMode'],
  ['藏书室','3',go('shelfMode'),'shelfMode'],['今日计划','4',()=>{open();planFocus()},'outline'],
  ['番茄钟','5',go('pomoMode'),'pomoMode'],['新建笔记','N',()=>{leave();mode('notes');create()},'create'],
  ['全局搜索','Shift F',go('quickSearch'),'quickSearch'],['外观与字体','',go('appearance'),'appearance'],
  ['学习项目与日历','6',go('plannerMode'),'plannerMode'],
  ['问题库','7',go('questionMode')],['每日笔记','8',()=>knowledgeHub.daily()],
  ['灵感收件箱','9',()=>knowledgeHub.open('idea')],['快速记录','Shift I',go('ideaMode')],
  ['工作台','0',go('studioMode')],['知识图谱与漫游','',()=>studio.open('map')],['版本历史','',()=>studio.open('history')],
  ['回收站','',()=>studio.open('trash')],['学习报告','',()=>studio.open('stats')],['阅读档案','',()=>studio.open('books')],
  ['标签与分屏','',()=>studio.open('tabs')],['AI 研究 · Codex','',()=>studio.open('research')],['工作区设置','',()=>studio.open('settings')],
  ['笔记模板','',()=>knowledgeHub.open('template')]
 ]
 const query=palette.querySelector('input')
 function commands(){
  const list=palette.querySelector('div');list.replaceChildren()
  for(const [name,k,fn] of actions.filter(a=>a[0].includes(query.value.trim()))){
   const b=button(list,name,()=>{palette.close();fn()})
   if(k)element(b,'kbd','Ctrl '+k)
  }
  if(!list.children.length)element(list,'p','没有匹配的功能')
 }
 query.oninput=commands
 query.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)palette.querySelector('button')?.click()}
 $('commands').onclick=()=>{query.value='';commands();palette.showModal();query.focus()}
 document.addEventListener('keydown',e=>{
  if(!db||e.isComposing||document.querySelector('dialog[open]')||$('stacks').shadowRoot?.querySelector('dialog[open]'))return
  if(e.ctrlKey&&!e.altKey&&!e.shiftKey){
   const action=actions.find(a=>a[1]===e.key&&/^[0-9]$/.test(e.key))
   if(action||e.code==='KeyP'){
    e.preventDefault();e.stopImmediatePropagation()
    if(!$('pomo').hidden)$('pomoBack').click()
    if(action)action[2]();else $('commands').click()
    return
   }
   if(!desk.hidden&&e.code==='KeyN'){e.preventDefault();e.stopImmediatePropagation();actions[5][2]();return}
  }
  if(desk.hidden)return
  if(e.key==='Escape')leave()
  if(!e.ctrlKey)e.stopImmediatePropagation()
 },true)
 setInterval(()=>{
  if(focusEnd||activity)checkpoint()
  if(!desk.hidden){
   if(today()!==previousDay){
    if(selected===previousDay)selected=today()
    previousDay=today();render()
   }else if(selected===today()){totals();if(focusEnd)bars()}
  }
 },5000)
 return {backgroundReady:()=>backgroundReady,scene,start,leave,focus,reading,checkpoint,recents,today,days,planner,planning,snapshot,duration,offset,key,touch,refresh:()=>{if(!desk.hidden)render()},ready:()=>ready,excerpt:text=>mark('active',{quotes:count(text)})}
})()
if(db)window.study.start()
