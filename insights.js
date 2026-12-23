window.insights=(()=>{
 const {today,offset,days,planning,duration}=study
 const get=k=>localStorage.getItem('anote.'+k)||''
 const put=(k,v)=>localStorage.setItem('anote.'+k,v)
 const goal=()=>Number(get('goal'))||0
 function streak(){
  let d=today(),n=0
  const met=d=>days.get(d)?.focus>=Math.max(1,goal()*60000)
  if(!met(d))d=offset(d,-1)
  while(met(d)){n++;d=offset(d,-1)}
  return n
 }
 function stats({panel,el,btn,line,select,head,message,save}){
  study.checkpoint()
  const end=today(),week=offset(end,-((new Date().getDay()+6)%7))
  const top=head('学习报告','按本机自然日汇总。项目和分类筛选只统计已结束的关联会话，跨日会话归入开始日。')
  const range=line(panel),a=el(range,'input'),b=el(range,'input')
  a.type=b.type='date';a.value=week;b.value=end
  for(const [name,date] of [['本周',week],['本月',end.slice(0,8)+'01'],['今年',end.slice(0,5)+'01-01']])
   btn(range,name,()=>{a.value=date;b.value=end;draw()})
  const filters=line(panel)
  const project=select(filters,[['','全部项目'],...planning.projects.map(p=>[p.id,p.name])],'',draw)
  const folder=select(filters,[['','全部分类'],...db.folders.map(f=>[f,f])],'',draw)
  const metric=select(filters,[['focus','专注分钟'],['written','书写字数'],['quotes','摘录字数'],['read','阅读分钟'],['active','活跃分钟'],['pasted','粘贴字数'],['deleted','删除字数']],'focus',draw)
  const box=el(panel,'div'),audit=el(panel,'div')
  let table=[],title=''
  function draw(){
   box.replaceChildren();audit.replaceChildren();table=[]
   if(!a.value||!b.value||a.value>b.value){el(box,'p','请选择有效的日期范围');return}
   const scoped=!!(project.value||folder.value)
   metric.options[2].text=scoped?'摘录次数':'摘录字数';for(const opt of metric.options)opt.disabled=scoped&&opt.index>2
   if(metric.selectedOptions[0].disabled)metric.value='focus'
   const ids=new Set([project.value])
   for(let n=0;n<planning.projects.length;n++){
    const size=ids.size
    for(const p of planning.projects)if(ids.has(p.parent))ids.add(p.id)
    if(ids.size===size)break
   }
   const notes=new Set(db.notes.filter(n=>contains(n,folder.value)).map(n=>n.id))
   const data=[]
   for(const date of [...days.keys()].sort()){
    if(date<a.value||date>b.value)continue
    let d=days.get(date)
    if(scoped){
     const list=(d.sessions||[]).filter(s=>(!project.value||ids.has(s.project))&&(!folder.value||s.notes.some(id=>notes.has(id))||Object.keys(s.pages).some(id=>db.books[id]?.folders?.some(f=>under(f,folder.value)))))
     if(!list.length)continue
     d={focus:0,written:0,quotes:0}
     for(const s of list){d.focus+=s.ms;d.written+=s.written;d.quotes+=s.quotes}
    }
    if(!scoped&&Array.isArray(d.focusChanges))for(const c of d.focusChanges){
     if(Number.isFinite(c?.minutes)&&Number.isFinite(c.at))el(audit,'p',date+'　'+(c.minutes>0?'+':'')+c.minutes+' 分钟 · '+new Date(c.at).toLocaleString())
    }
    data.push([date,d])
   }
   title=a.value+' 至 '+b.value+' · '+project.selectedOptions[0].text+' · '+folder.selectedOptions[0].text
   const keys=[...metric.options].filter(o=>!o.disabled)
   const mins=k=>['focus','read','active'].includes(k)
   table=[['日期',...keys.map(o=>o.text)],...data.map(([date,d])=>[date,...keys.map(o=>mins(o.value)?+(d[o.value]/60000).toFixed(2):d[o.value])])]
   const scores=el(box,'div','','reportScores')
   for(const o of keys.slice(0,4)){
    const n=data.reduce((v,[,d])=>v+d[o.value],0),tile=el(scores,'div')
    el(tile,'small',o.text.replace('分钟','时长'));el(tile,'strong',!data.length?'—':mins(o.value)?duration(n):n.toLocaleString())
   }
   if(!scoped&&data.length){
    const tasks=data.flatMap(([,d])=>d.plans||[])
    el(box,'p','计划日期在范围内 · 当前已完成 '+tasks.filter(t=>t.done).length+' / '+tasks.length+' 项')
   }
   const k=metric.value,max=data.reduce((v,[,d])=>Math.max(v,d[k]),1)
   if(!data.length)el(box,'p','这段时间没有匹配的记录。')
   const chart=el(box,'div','','reportBars')
   for(const [date,d] of data){
    const row=line(chart);el(row,'small',date)
    const bar=el(row,'div');el(bar,'div').style.width=d[k]/max*100+'%'
    el(row,'span',mins(k)?duration(d[k]):d[k])
   }
  }
  a.onchange=b.onchange=draw;draw()
  btn(top,'CSV',()=>{if(table.length)save('ANote-'+a.value+'.csv','\ufeff'+table.map(r=>r.join(',')).join('\r\n'),'text/csv')})
  btn(top,'Markdown',()=>{if(table.length)save('ANote-'+a.value+'.md','# 学习报告\n\n'+title+'\n\n'+[table[0],table[0].map(()=>'---'),...table.slice(1)].map(r=>'| '+r.join(' | ')+' |').join('\n'))})
  const correction=el(panel,'details');el(correction,'summary','补录与修正')
  message('填写正数补录线下专注，负数扣减。只修正每天的总量，不改变项目会话。')
  correction.append(panel.lastChild,audit)
  const row=line(correction),date=el(row,'input'),time=el(row,'input')
  date.type='date';date.value=date.max=end
  time.type='number';time.placeholder='± 分钟';time.min=-1440;time.max=1440
  btn(row,'应用',async()=>{
   if(!date.value||!date.checkValidity()||!time.checkValidity()||!+time.value)return
   await study.checkpoint()
   const delta=+time.value*60000,focus=(days.get(date.value)?.focus||0)+delta
   if(focus<0||focus>86400000)return alert('每天的专注总量须在 0 到 24 小时之间。')
   const day=study.touch(date.value)
   day.focus=focus
   if(!Array.isArray(day.focusChanges))day.focusChanges=[]
   day.focusChanges.push({at:Date.now(),minutes:delta/60000})
   time.value='';await study.checkpoint();draw();decorate()
  })
 }
 function archive({panel,el,btn,line,select,head,openBook},target){
  head('阅读档案')
  const opts=['未标记','想读','在读','已读','搁置'].map(s=>[s,s])
  const row=line(panel),search=el(row,'input');search.placeholder='搜索书名或短评'
  if(target?.name)search.value=target.name
  const scope=select(row,[['read','有阅读记录'],['all','全部资料']],target?'all':'read',draw)
  const filter=select(row,[['','全部状态'],...opts],'',draw),list=el(panel,'div')
  let limit=32
  function draw(){
   list.replaceChildren()
   let i=0
   for(const b of [...books].sort((a,b)=>(db.books[b.id]?.lastRead||0)-(db.books[a.id]?.lastRead||0))){
    const r=db.books[b.id],state=r?.shelfStatus||(r?.page?'在读':'未标记')
    if(scope.value==='read'&&!r?.lastRead&&!r?.page)continue
    if(filter.value&&state!==filter.value||!(bookLabel(b)+' '+b.name+' '+(r?.review||'')).toLowerCase().includes(search.value.trim().toLowerCase()))continue
    if(++i>limit){btn(list,'查看更多',()=>{limit+=32;draw()});break}
    const group=el(list,'div','','archiveItem'),row=line(group)
    el(row,'small',b.ext.toUpperCase(),'fileSpine')
    const name=btn(row,bookLabel(b),()=>openBook(b.id,r?.page));name.title=b.name
    if(r?.page)el(row,'small',r.page+(r.total?' / '+r.total:'')+(['pdf'].includes(b.ext)?' 页':' 节'))
    if(r?.lastRead)el(row,'small',new Date(r.lastRead).toLocaleDateString())
    select(row,opts,state,v=>{record(b).shelfStatus=v;change();draw()})
    const extra=el(group,'div');extra.hidden=true
    const rating=btn(row,r?.stars?'★ '+r.stars:'短评与关联',()=>extra.hidden=!extra.hidden)
    for(const n of db.notes.filter(n=>n.links?.some(l=>l.id===b.id)))btn(extra,'↗ '+noteLabel(n),()=>studio.visit(n))
    select(extra,Array.from({length:6},(_,n)=>[n,n?'★ '+n:'未评分']),r?.stars||0,v=>{record(b).stars=+v;rating.textContent=+v?'★ '+v:'短评与关联';change()})
    const review=el(extra,'input');review.placeholder='写一句短评…';review.value=r?.review||''
    review.oninput=()=>{record(b).review=review.value;change()}
   }
   if(!i)el(list,'p','没有匹配的资料。')
  }
  search.oninput=draw;draw()
 }

 $('studio').addEventListener('close',()=>study.refresh())
 function decorate(){
  const head=$('hello').parentElement
  const note=$('goalLine')||element(head,'small','','goalLine')
  note.id='goalLine'
  const lines=[],n=Math.floor((days.get(today())?.focus||0)/60000)
  if(goal())lines.push('今日专注 '+n+' / '+goal()+' 分钟'+(n>=goal()?' ✓':''))
  if(get('streak'))lines.push('连续达标 '+streak()+' 天')
  if(get('exam')){
   const dist=Math.round((Date.parse(get('exam'))-Date.parse(today()))/86400000)
   if(dist>=0)lines.push((get('event')||'目标日')+' · '+(dist?'还有 '+dist+' 天':'今天'))
  }
  note.textContent=lines.join('　');note.hidden=!lines.length
  const img=get('banner')
  if(img.startsWith('data:image/'))head.parentElement.style.setProperty('--banner','url("'+img+'")')
  head.parentElement.classList.toggle('withBanner',!!img)
 }
 async function merge(file){
  study.snapshot()
  const data=JSON.parse(await file.text())
  const check=x=>{if(!x)throw Error('文件格式或学习记录无效，未导入。')}
  const ids=a=>Array.isArray(a)&&a.every(x=>typeof x==='string')
  check(data?.schema===1&&Array.isArray(data.projects)&&data.days&&typeof data.days==='object')
  const map=new Map(planning.projects.map(p=>[p.id,p]))
  const extra=[]
  for(const p of data.projects){
   check(p&&typeof p.id==='string'&&p.id&&typeof p.name==='string'&&ids(p.notes)&&ids(p.books))
   if(!map.has(p.id)){map.set(p.id,p);extra.push(p)}
  }
  for(const p of extra){
   let node=p
   const seen=new Set()
   while(node){check(!seen.has(node));seen.add(node);node=map.get(node.parent)}
  }
  const entries=Object.entries(data.days).filter(([d])=>!days.has(d))
  for(const [date,d] of entries){
   check(/^\d{4}-\d\d-\d\d$/.test(date)&&offset(date,0)===date&&d&&ids(d.notes)&&Array.isArray(d.books)&&d.books.every(b=>typeof b?.id==='string'))
   check(['active','focus','read','pasted','deleted','written','quotes'].every(k=>Number.isFinite(d[k])&&d[k]>=0))
   check(Array.isArray(d.plans)&&d.plans.every(t=>typeof t?.text==='string'&&(!t.steps||Array.isArray(t.steps)&&t.steps.every(s=>typeof s?.text==='string'))))
   check(!d.sessions||Array.isArray(d.sessions)&&d.sessions.every(s=>ids(s?.notes)&&Number.isFinite(s.ms)&&Number.isFinite(s.start)&&s.pages&&typeof s.title==='string'))
  }
  if(!confirm('补入 '+entries.length+' 天记录、'+extra.length+' 个项目？已有日期和项目不会覆盖。'))return
  for(const [date,d] of entries)if(!days.has(date))Object.assign(study.touch(date),d)
  planning.projects.push(...extra);await study.checkpoint();study.planner.refresh();decorate()
 }
 function preferences({panel,el,btn,line,message}){
  el(panel,'h3','主页与学习目标')
  for(const [k,label,type,placeholder,max] of [['greeting','问候语','text','默认随时间变化'],['event','倒计日名称','text','目标日'],['exam','目标日期','date'],['goal','每天专注分钟','number','不设目标',1440],['streak','显示连续达标天数','checkbox'],['reminder','每日提醒时间','time'],['timeout.read','阅读空闲分钟','number','5',120],['timeout.active','书写空闲分钟','number','2',120]]){
   const row=line(panel);el(row,'strong',label)
   const field=el(row,'input');field.type=type;field.placeholder=placeholder||'';field.maxLength=40
   if(max){field.min=1;field.max=max}
   field.value=get(k);field.checked=!!get(k)
   field.onchange=()=>{if(field.reportValidity()){put(k,type==='checkbox'?field.checked?'1':'':field.value);decorate()}}
  }
  message('提醒只在应用开启时显示。清空时间可关闭。未设目标时，当日有专注记录就计入连续天数。')
  const row=line(panel);el(row,'strong','主页横幅')
  const image=el(row,'input');image.type='file';image.accept='image/jpeg,image/png,image/webp'
  image.onchange=()=>{
   const file=image.files[0];if(!file)return
   if(file.size>1500000||!/^image\/(png|jpeg|webp)$/.test(file.type))return alert('请选择小于 1.5 MB 的 JPG、PNG 或 WebP。')
   const reader=new FileReader()
   reader.onload=()=>{try{put('banner',reader.result);decorate()}catch(e){errorMessage(e)}}
   reader.readAsDataURL(file)
  }
  btn(row,'清除',()=>{put('banner','');decorate();image.value=''})
  el(panel,'h3','学习数据')
  message('导入 Study.json 仅补入缺少的日期和项目。请使用来自当前知识库的可信备份。')
  const files=line(panel),file=el(files,'input');file.type='file';file.accept='.json'
  btn(files,'导入',()=>{if(file.files[0])merge(file.files[0]).catch(errorMessage)})
  btn(files,'导出',()=>{try{studio.save('Study.json',study.snapshot(),'application/json')}catch(e){errorMessage(e)}})
 }
 setInterval(()=>{
  if(!$('today').hidden)decorate()
  const time=get('reminder')
  if(time&&new Date().toTimeString().slice(0,5)===time&&get('reminded')!==today()){
   put('reminded',today())
   const toast=button(document.body,'到学习时间了 · 打开计划',()=>{toast.remove();$('plannerMode').click()},'studyToast')
   setTimeout(()=>toast.remove(),30000)
  }
 },15000)
 decorate()
 return {decorate,merge,page:(ui,name,target)=>name==='stats'?stats(ui):archive(ui,target),preferences}
})()
