function createPlanner({planning,days,get,touch,checkpoint,open,leave,today,offset,key,duration,visit,render,ready}){
 const pane=$('planner'),dialog=$('planDialog'),form=$('planForm')
 const uid=()=>crypto.randomUUID()
 let scope='',date=today(),all=false,dragged
 const project=id=>planning.projects.find(p=>p.id===id)
 const note=id=>db.notes.find(n=>n.id===id)
 const projectPath=id=>{
  const names=[]
  for(let p=project(id);p;p=project(p.parent))names.unshift(p.name)
  return names.join(' / ')
 }
 function belongs(id,parent=scope){
  if(!parent)return true
  if(parent==='none')return !id
  for(let p=project(id);p;p=project(p.parent))if(p.id===parent)return true
  return false
 }
 function entries(){
  const tasks=[],sessions=[]
  for(const [day,data] of days){
   for(const t of data.plans)tasks.push({day,t})
   for(const s of data.sessions||[])sessions.push(s)
  }
  return {tasks,sessions}
 }
 function hide(){
  pane.hidden=true;$('dayScroll').hidden=false
  $('deskTitle').textContent='今日';$('switchDesk').textContent='学习计划'
  $('plannerMode').classList.remove('active');$('arrange').hidden=false
 }
 function show(){
  open()
  pane.hidden=false;$('dayScroll').hidden=true
  $('homeMode').classList.remove('active')
  $('plannerMode').classList.add('active')
  $('deskTitle').textContent='学习计划';$('switchDesk').textContent='返回主页'
  $('arrange').hidden=true
  refresh()
 }
 glyphs.plannerMode='M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15l3 3 5-5'
 setIcon($('plannerMode'),'plannerMode')
 $('plannerMode').onclick=()=>{date=today();all=false;show()}
 $('switchDesk').onclick=()=>pane.hidden?$('plannerMode').click():open()
 $('sessionLink').onclick=()=>{scope='';show()}
 function commit(){
  checkpoint()
  window.knowledgeHub?.extras()
  if(pane.hidden)render()
  else refresh()
 }
 function title(text){
  form.replaceChildren();form.onsubmit=e=>e.preventDefault()
  element(form,'h2',text)
 }
 function action(parent,label,fn,cls=''){
  const b=button(parent,label,fn,cls);b.type='button';return b
 }
 function field(parent,label,type,value='',options=[]){
  const wrap=element(parent,'label',label)
  const input=element(wrap,type==='select'||type==='textarea'?type:'input')
  if(input.tagName==='INPUT')input.type=type
  if(type==='select')for(const [id,name] of options)input.add(new Option(name,id))
  input.value=value??''
  input.setAttribute('aria-label',label)
  return input
 }
 function submit(label,fn){
  const actions=element(form,'div','','actions')
  action(actions,'取消',()=>dialog.close())
  const b=element(actions,'button',label,'primary');b.type='submit'
  form.onsubmit=e=>{e.preventDefault();if(fn()!==false)dialog.close()}
  dialog.showModal()
  return actions
 }
 function projectOptions(exclude){
  return planning.projects.filter(p=>!exclude||!belongs(p.id,exclude)).map(p=>[p.id,projectPath(p.id)])
 }
 // Limit the visible choices, not the search space.
 function resourcePicker(parent,isNote,selected,multi=false){
  const label=isNote?'关联笔记':'关联资料'
  const ids=new Set(selected.filter(Boolean))
  const data=isNote?db.notes:books
  const names=new Map(data.map(x=>[x.id,isNote?noteLabel(x):db.books[x.id]?.displayTitle||x.name]))
  const wrap=element(parent,'div','','resField')
  const input=field(wrap,label,'search')
  input.placeholder='搜索'+(isNote?'笔记标题':'书名或文件名')
  const picks=element(wrap,'div'),box=element(wrap,'div','','choices')
  function chips(){
   picks.replaceChildren()
   for(const id of ids){
    const label=names.get(id)||'暂不可用'
    const chip=action(picks,label,()=>{ids.delete(id);chips();input.focus()})
    chip.title='移除关联 · '+label
    chip.setAttribute('aria-label',chip.title)
   }
  }
  function filter(){
   box.replaceChildren()
   const query=input.value.trim().toLowerCase()
   for(const [id,n] of names){
    if(ids.has(id)||!n.toLowerCase().includes(query))continue
    const b=action(box,n,()=>{
     if(!multi)ids.clear()
     ids.add(id);input.value='';box.hidden=true;chips()
    })
    b.title=n
    if(box.children.length===20)break
   }
   if(!box.children.length)element(box,'small','没有匹配项')
   box.hidden=false
  }
  box.hidden=true;chips()
  input.onfocus=input.oninput=filter
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();box.querySelector('button')?.click()}}
  wrap.onfocusout=e=>{if(!wrap.contains(e.relatedTarget))box.hidden=true}
  box.onmousedown=e=>e.preventDefault()
  return ()=>[...ids]
 }
 function editProject(p){
  if(!ready())return
  title(p?'编辑项目':'新建项目')
  const name=field(form,'项目名称','text',p?.name)
  name.required=true;name.maxLength=90;name.placeholder='输入项目名称'
  name.oninput=()=>name.setCustomValidity('')
  const parent=field(form,'上级项目','select',p?.parent??project(scope)?.id??'',[['','顶级项目'],...projectOptions(p?.id)])
  const config=element(form,'details','','projectConfig')
  const count=(p?.notes?.length||0)+(p?.books?.length||0)+(p?.folder?1:0)
  const summaryHeading=element(config,'summary','关联分类、笔记与资料'+(count?' · '+count+' 项':''))
  config.oninput=()=>summaryHeading.textContent='关联分类、笔记与资料'
  config.onclick=e=>{if(e.target.closest('button'))config.oninput()}
  const folder=field(config,'关联分类','select',p?.folder,[['','不关联'],...db.folders.map(f=>[f,f])])
  const links=element(config,'div','','plPair')
  const notes=resourcePicker(links,true,p?.notes||[],true),files=resourcePicker(links,false,p?.books||[],true)
  const buttons=submit(p?'保存修改':'创建项目',()=>{
   if(!name.value.trim()){name.setCustomValidity('请输入项目名称');name.reportValidity();return false}
   const item=p||{id:uid()}
   Object.assign(item,{name:name.value.trim(),parent:parent.value,folder:folder.value,notes:notes(),books:files()})
   if(!p)planning.projects.push(item)
   scope=item.id;commit()
  })
  if(p){
   const remove=action(buttons,'移除项目',()=>{
    dialog.close()
    confirmAction('移除「'+p.name+'」？','子项目、任务和学习记录将移到上级，笔记和原文件均保留。',()=>{
     for(const child of planning.projects)if(child.parent===p.id)child.parent=p.parent
     for(const [day,d] of days){
      for(const item of [...d.plans,...d.sessions||[]])if(item.project===p.id){item.project=p.parent;touch(day)}
     }
     if(planning.session?.project===p.id)planning.session.project=p.parent
     scope=p.parent;planning.projects=planning.projects.filter(x=>x!==p);commit()
    })
   },'danger')
   buttons.prepend(remove)
  }
  name.focus()
 }
 $('addProject').onclick=()=>editProject()
 $('editProject').onclick=()=>editProject(project(scope))
 function locked(t){
  if(t.id&&t.id===planning.session?.task){alert('请先结束这项任务的学习计时。');return true}
  return false
 }
 function move(t,from,to){
  if(from===to)return
  const list=touch(from).plans,i=list.indexOf(t)
  if(i===-1)return
  list.splice(i,1);touch(to).plans.push(t)
 }
 function complete(t,day,checked){
  t.done=checked;touch(day)
  if(!checked||!t.repeat||t.next)return
  t.next=uid()
  const next=offset(day,Number(t.repeat))
  touch(next).plans.push({...t,id:t.next,next:null,done:false,steps:(t.steps||[]).map(s=>({...s,done:false})),due:t.due?offset(t.due,Number(t.repeat)):''})
 }
 function edit(t,day=date,startAt=''){
  if(!ready()||t&&locked(t))return
  title(t?'编辑任务':'新建任务')
  const name=field(form,'任务名称','text',t?.text)
  name.required=true;name.maxLength=160
  const pair=()=>element(form,'div','','plPair')
  const row=pair()
  const owner=field(row,'所属项目','select',t?t.project||'':project(scope)?.id||'',[['','未分配'],...projectOptions()])
  const priority=field(row,'优先级','select',t?.priority??'1',[['2','高'],['1','普通'],['0','低']])
  const slot=pair()
  const when=field(slot,'安排日期','date',day),time=field(slot,'开始时间','time',t?.time||startAt)
  when.required=true;when.max='9999-12-31';when.min='0001-01-01'
  const meta=pair()
  const estimate=field(meta,'预估分钟','number',t?.estimate??25)
  estimate.required=true;estimate.min=1;estimate.max=1440
  const due=field(meta,'截止日期','date',t?.due)
  const more=pair()
  const repeat=field(more,'完成后重复','select',t?.repeat||'',[['','不重复'],['1','每天'],['7','每周']])
  const page=field(more,'起始页或章节','number',t?.page);page.min=1
  const links=pair()
  const notes=resourcePicker(links,true,[t?.note]),files=resourcePicker(links,false,[t?.book])
  const steps=field(form,'子任务 · 每行一项','textarea',(t?.steps||[]).map(s=>s.text).join('\n'))
  const buttons=submit('保存任务',()=>{
   if(!name.value.trim())return false
   const item=t||{id:uid(),done:false}
   item.id??=uid()
   Object.assign(item,{text:name.value.trim(),project:owner.value,priority:+priority.value,estimate:+estimate.value,
    time:time.value,due:due.value,repeat:repeat.value,note:notes()[0],book:files()[0],page:+page.value||null,
    steps:steps.value.split('\n').map(s=>s.trim()).filter(Boolean).map(text=>({text,done:!!t?.steps?.find(s=>s.text===text)?.done}))})
   if(t)move(t,day,when.value)
   else touch(when.value).plans.push(item)
   touch(when.value)
   date=when.value
   if(!belongs(item.project))scope=item.project
   commit()
  })
  if(t){
   const del=action(buttons,'删除任务',()=>{
    dialog.close()
    confirmAction('删除任务？',t.text,()=>{const d=touch(day);d.plans=d.plans.filter(x=>x!==t);commit()})
   },'danger')
   buttons.prepend(del)
  }
  name.focus()
 }
 $('newTask').onclick=()=>edit()

 async function launch(t,day){
  if(planning.session||['running','paused'].includes($('pomoMode').dataset.phase)){
   alert('已有计时，请先在番茄钟结束或重置当前计时。');return
  }
  const n=note(t.note),b=byId.get(t.book)
  if(t.note&&!n||t.book&&!b)return alert('关联的笔记或资料未找到。请等待书库扫描完成，或编辑任务重新选择。')
  t.id??=uid();touch(day)
  const session=planning.session={id:uid(),task:t.id,title:t.text,project:t.project||'',start:Date.now(),ms:0,written:0,quotes:0,pages:{},notes:[],estimate:t.estimate||25}
  if(!window.startStudyClock(session.estimate)){planning.session=null;return}
  if(pane.hidden&&!n&&!b){scope=t.project||'';date=day;all=false;show()}
  refresh()
  if(n)visit(n)
  if(b){
   leave()
   await readBook(b,t.page,!!n)
   if(active===b&&loaded&&planning.session===session)session.pages[b.id]=readingPage
  }
 }
 function finish(end){
  const s=planning.session
  if(!s)return
  s.end=end
  const day=touch(key(new Date(s.start)))
  ;(day.sessions??=[]).push(s)
  planning.session=null
  refresh()
 }
 function summary(s){
  title(s.title)
  const fmt=n=>new Date(n).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
  element(form,'small',fmt(s.start)+' — '+fmt(s.end))
  element(form,'p','专注 '+duration(s.ms)+' / 预计 '+minutesLabel(s.estimate)+'　·　自主书写 '+s.written+' 字　·　摘录 '+s.quotes+' 条')
  const links=element(form,'div','','sessionMaterials')
  for(const id of s.notes){
   const n=note(id)
   if(n)action(links,n.title||'无标题',()=>{dialog.close();visit(n)})
  }
  for(const [id,page] of Object.entries(s.pages)){
   const b=byId.get(id)
   if(b)action(links,b.name+' · '+page,()=>{dialog.close();leave();readBook(b,page,false)})
  }
  const task=entries().tasks.find(x=>x.t.id===s.task)
  const text=field(form,'本次心得 · 可选','textarea',s.memo)
  const done=task&&field(form,'已完成任务','checkbox')
  if(done)done.checked=task.t.done
  submit('保存回顾',()=>{
   s.memo=text.value;touch(key(new Date(s.start)))
   if(task&&task.t.done!==done.checked)complete(task.t,task.day,done.checked)
   commit()
  })
 }
 function endSession(){
  const s=planning.session
  if(!s)return
  $('pomoReset').click()
  if(s.end)summary(s)
 }
 function live(){
  const s=planning.session,box=$('liveSession')
  $('sessionLink').hidden=box.hidden=!s
  if(!s)return
  $('sessionLink').textContent='学习中 · '+s.title+'　↗'
  box.replaceChildren()
  element(box,'strong',s.title)
  element(box,'span',duration(s.ms)+' · '+s.written+' 字')
  button(box,$('pomoMode').dataset.phase==='paused'?'继续':'暂停',()=>{$('pomoPause').click();live()})
  button(box,'结束并回顾',endSession,'primary')
 }
 function select(id){scope=id;all=false;refresh()}
 function drawTree(){
  const tree=$('projectTree');tree.replaceChildren()
  function row(id,name,depth){
   const b=button(tree,name,()=>select(id))
   b.style.paddingLeft=12+depth*15+'px'
   b.title=projectPath(id)||name
   b.setAttribute('aria-pressed',String(scope===id))
  }
  row('','全部项目',0);row('none','未分配',0)
  const children=new Map()
  for(const p of planning.projects){
   if(!children.has(p.parent))children.set(p.parent,[])
   children.get(p.parent).push(p)
  }
  function add(parent,depth){
   for(const p of children.get(parent)||[]){row(p.id,(depth?'└  ':'')+p.name,depth);add(p.id,depth+1)}
  }
  add('',0)
  if(!planning.projects.length)button(tree,'＋ 创建第一个项目',()=>editProject())
 }
 function drawLinks(p,scopeTasks){
  const box=$('projectLinks');box.replaceChildren()
  if(!p)return
  const ns=new Set(),bs=new Set()
  for(const item of planning.projects.filter(p=>belongs(p.id))){
   for(const id of item.notes)ns.add(id)
   for(const id of item.books)bs.add(id)
   if(item.folder){
    for(const n of db.notes)if(contains(n,item.folder))ns.add(n.id)
    for(const [id,b] of Object.entries(db.books))if((b.folders||[]).some(f=>under(f,item.folder)))bs.add(id)
   }
  }
  for(const {t} of scopeTasks){if(t.note)ns.add(t.note);if(t.book)bs.add(t.book)}
  const rows=[]
  for(const n of db.notes)if(ns.has(n.id))rows.push([n.title||'无标题',()=>visit(n)])
  for(const id of bs){
   const b=byId.get(id)
   if(b)rows.push([b.name,()=>{leave();readBook(b,undefined,false)}])
  }
  if(!rows.length)return
  const details=element(box,'details')
  element(details,'summary','关联笔记与资料 · '+rows.length)
  const find=element(details,'input');find.placeholder='搜索项目资料'
  const matches=element(details,'div')
  find.oninput=()=>{
   matches.replaceChildren()
   for(const [name,go] of rows.filter(([n])=>n.toLowerCase().includes(find.value.toLowerCase())).slice(0,40)){
    const b=button(matches,name,go);b.title=name
   }
  }
  find.oninput()
 }
 const layout=$('planLayout')
 layout.value=localStorage.getItem('anote.planLayout')==='stack'?'stack':'auto'
 layout.onchange=()=>{
  $('planColumns').dataset.layout=layout.value
  localStorage.setItem('anote.planLayout',layout.value)
 }
 layout.onchange()
 function minutesLabel(n){
  return [n>=60?Math.floor(n/60)+' 小时':'',n%60||!n?n%60+' 分钟':''].filter(Boolean).join(' ')
 }
 function calendar(tasks){
  const month=date.slice(0,7)
  $('monthName').textContent=month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月'
  const box=$('monthGrid');box.replaceChildren()
  for(const w of '一二三四五六日')element(box,'small',w)
  const first=month+'-01',shift=(new Date(first+'T12:00').getDay()+6)%7
  const grouped=new Map()
  for(const {day,t} of tasks){
   if(!grouped.has(day))grouped.set(day,[])
   grouped.get(day).push(t)
  }
  for(let i=-shift;i<42-shift;i++){
   const d=offset(first,i)
   if(i>=35-shift&&i%7===(7-shift)%7&&!d.startsWith(month))break
   const list=grouped.get(d)||[]
   const b=button(box,String(+d.slice(-2)),()=>{date=d;all=false;refresh()})
   b.dataset.date=d
   b.classList.toggle('outside',!d.startsWith(month))
   b.classList.toggle('now',d===today())
   b.setAttribute('aria-pressed',String(d===date&&!all))
   b.title=d+'　'+list.map(t=>t.text).join('、')
   if(d===today())b.setAttribute('aria-current','date')
   const done=list.filter(t=>t.done).length
   b.setAttribute('aria-label',d+'，'+(list.length?'完成 '+done+' 项，共 '+list.length+' 项':'无任务'))
   if(list.length){
    const complete=done===list.length
    b.classList.toggle('complete',complete)
    element(b,'span',complete?'✓ '+done:done+'/'+list.length)
   }
   b.ondragover=e=>{if(dragged)e.preventDefault()}
   b.ondrop=e=>{
    e.preventDefault()
    if(!dragged)return
    move(dragged.t,dragged.day,d);date=d;dragged=null;all=false;commit()
   }
  }
 }
 for(const [id,n] of [['monthPrev',-1],['monthNext',1]])$(id).onclick=()=>{
  const d=new Date(date+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+n)
  date=key(d);all=false;refresh()
 }
 $('monthNow').onclick=()=>{date=today();all=false;refresh()}
 $('allDates').onclick=()=>{all=!all;refresh()}
 let slotsOpen=false
 $('slotsToggle').onclick=()=>{slotsOpen=!slotsOpen;all=false;refresh()}
 function drawSlots(tasks){
  const box=$('daySlots')
  box.hidden=all||!slotsOpen
  $('slotsToggle').setAttribute('aria-expanded',String(!box.hidden))
  if(box.hidden)return
  box.replaceChildren()
  element(box,'small','拖入任务设置开始时间，或点击空位新建。每格半小时。')
  const strips=element(box,'div')
  for(let i=0;i<48;i++){
   const minutes=i*30
   const slot=String(Math.floor(i/2)).padStart(2,'0')+(i%2?':30':':00')
   const block=button(strips,slot,()=>edit(null,date,slot))
   const items=tasks.filter(({day,t})=>{
    if(day!==date||!t.time)return false
    const [h,m]=t.time.split(':').map(Number),begin=h*60+m
    return begin<minutes+30&&begin+(t.estimate||25)>minutes
   })
   if(items.length){
    block.className=items.length>1?'busy overlap':'busy'
    block.title=items.map(({t})=>t.time+' '+t.text).join('\n')
    block.onclick=()=>edit(items[0].t,date)
   }
   block.ondragover=e=>{if(dragged){e.preventDefault();block.classList.add('dropHere')}}
   block.ondragleave=()=>block.classList.remove('dropHere')
   block.ondrop=e=>{
    if(!dragged)return
    e.preventDefault()
    dragged.t.time=slot;dragged=null;touch(date);commit()
   }
  }
 }
 function drawAgenda(tasks,sessions){
  const list=$('agenda');list.replaceChildren()
  $('agendaTitle').textContent=all?'全部任务':(date===today()?'今天 · ':'')+date.slice(5).replace('-',' 月 ')+' 日'
  $('allDates').textContent=all?'按日查看':'全部任务'
  drawSlots(tasks)
  const shown=tasks.filter(x=>all||x.day===date).sort((a,b)=>a.day.localeCompare(b.day)||(a.t.time||'99').localeCompare(b.t.time||'99')||((b.t.priority??1)-(a.t.priority??1)))
  if(!shown.length)button(list,'＋ 为这一天添加任务',()=>edit(),'emptyPlan')
  const times=new Map()
  for(const s of sessions)times.set(s.task,(times.get(s.task)||0)+s.ms)
  for(const item of shown){
   const {day,t}=item
   const row=element(list,'div','','agendaRow'),line=element(row,'div','','plLine')
   line.draggable=true;line.ondragstart=e=>{dragged=item;e.dataTransfer.setData('text/plain',t.text)}
   const handle=element(line,'span','⠿','taskGrip')
   handle.title='拖动到日期或时段改期'
   line.ondragend=()=>{dragged=null}
   const check=element(line,'input');check.type='checkbox';check.checked=t.done;check.setAttribute('aria-label','完成 '+t.text)
   check.onchange=()=>{complete(t,day,check.checked);commit()}
   const text=element(line,'div','','taskDetails')
   const title=button(text,t.text,()=>edit(t,day))
   title.title='编辑任务 · 拖动此行到日历改期'
   const detail=[all&&day,t.time,project(t.project)?.name,['低优先','', '高优先'][t.priority],t.due&&('截止 '+t.due),t.repeat&&'重复',t.book&&'已关联资料',t.note&&'已关联笔记',
    minutesLabel(t.estimate||25),times.get(t.id)&&('实际 '+duration(times.get(t.id)))].filter(Boolean)
   element(text,'small',detail.join('　·　'))
   if(!t.done&&t.due&&t.due<today())row.classList.add('overdue')
   if(t.done)row.classList.add('checked')
   if(!t.done)button(line,'▶ 开始学习',()=>launch(t,day),'startStudy')
   button(line,'编辑',()=>edit(t,day))
   for(const step of t.steps||[]){
    const label=element(row,'label'),c=element(label,'input')
    c.type='checkbox';c.checked=step.done;label.append(step.text)
    c.onchange=()=>{step.done=c.checked;touch(day);checkpoint()}
   }
  }
 }
 function refresh(){
  live()
  if(pane.hidden||!ready()||!db)return
  const items=entries()
  const tasks=items.tasks.filter(x=>belongs(x.t.project))
  const sessions=items.sessions.filter(s=>belongs(s.project)).sort((a,b)=>b.start-a.start)
  const p=project(scope)
  $('projectName').textContent=p?.name||(scope?'未分配':'全部项目')
  $('editProject').hidden=!p
  const estimate=tasks.reduce((n,x)=>n+(x.t.estimate||25),0)
  const total=sessions.reduce((n,s)=>n+s.ms,0)
  $('sessionHeading').textContent='学习记录 · '+(all?'全部日期':date)
  const estimated=minutesLabel(estimate)
  $('projectSummary').textContent='全部日期　 ·　 已完成 '+tasks.filter(x=>x.t.done).length+' / '+tasks.length+' 项　 ·　 预计 '+estimated+'　 ·　 累计专注 '+duration(total)
  drawTree();drawLinks(p,tasks);calendar(tasks);drawAgenda(tasks,sessions)
  const box=$('sessions');box.replaceChildren()
  for(const s of sessions.filter(x=>all||key(new Date(x.start))===date)){
   const b=button(box,'',()=>summary(s))
   element(b,'small',new Date(s.start).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}))
   element(b,'strong',s.title);element(b,'span',duration(s.ms)+' · '+s.written+' 字　↗')
  }
  if(!box.childElementCount)element(box,'small','从任务开始专注，结束后可在这里回看。')
 }
 setInterval(()=>{if(!pane.hidden&&planning.session)live()},2000)
 function showAt(day,projectId=''){date=day;all=false;scope=projectId;show()}
 return {refresh,finish,hide,edit,complete,locked,launch,showAt}
}
