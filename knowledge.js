window.knowledgeHub=(()=>{
 const hub=$('knowledge'),box=$('ideaBox'),query=$('hubQuery'),results=$('hubResults'),filters=$('hubFilters')
 const tabs={all:'全局搜索',question:'问题库',idea:'灵感收件箱',daily:'每日笔记',template:'模板'}
 const stages=['待探索','探索中','已解决','暂时搁置']
 const templates=[
  {title:'读书笔记',body:'## 《{{书名}}》\n\n{{作者}} · 第 {{页码}} 页 · {{日期}}\n\n## 摘录\n\n## 我的理解\n\n## 尚未解决的问题'},
  {title:'课程笔记',body:'## 本节目标\n\n## 核心概念\n\n## 推导与例题\n\n## 课后练习'},
  {title:'错题分析',body:'## 题目\n\n## 我的解法\n\n## 错误原因\n\n## 正确思路\n\n## 下次复习'},
  {title:'论文阅读',body:'## {{书名}}\n\n{{作者}} · {{日期}}\n\n## 研究问题\n\n## 方法与结果\n\n## 局限与启发'},
  {title:'项目复盘',body:'## 目标与结果\n\n## 有效的方法\n\n## 遇到的问题\n\n## 下一步'},
  {title:'每日计划',body:'## 今日重点\n\n## 随手记录\n\n## 今天的疑问\n\n## 今日回顾'},
  {title:'问题探索',body:'## 目前的猜想\n\n## 证据与资料\n\n## 思考过程\n\n{{日期}} {{时间}}\n\n## 最终结论'}
 ]
 const shortcuts=$('captureKey')
 let tab='all',filter='',pickFor,modeIdea,origin,pendingImages=[],searchTimer
 const action=(parent,name,fn,cls='')=>{const b=button(parent,name,fn,cls);b.type='button';return b}
 const plain=s=>String(s||'').replace(/\s+/g,' ').trim()
 function snippet(text,pos,q){
  const start=Math.max(0,pos-35),end=Math.max(pos,0)+125
  if(!text.slice(start,end).includes('|'))return preview(text.slice(start,end))
  // Recognize tables by their header separator, never by a single pipe.
  const stop=text.indexOf('\n',end)
  const lines=text.slice(0,stop<0?text.length:stop).split('\n')
  const cells=line=>line.trim().replace(/^\||(?<!\\)\|$/g,'').split(/(?<!\\)\|(?=(?:[^`]*`[^`]*`)*[^`]*$)/).map(s=>s.trim())
  let fence='',columns=0,offset=0
  const parts=[]
  for(let i=0;i<lines.length;i++){
   const line=lines[i],marker=line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
   let value=line
   if(marker||fence){
    if(!fence)fence=marker
    else if(marker?.startsWith(fence))fence=''
    columns=0
   }else if(line.includes('|')){
    const row=cells(line)
    if(!columns&&lines[i+1]?.includes('|')){
     const delim=cells(lines[i+1])
     if(row.length===delim.length&&delim.every(c=>/^:?-+:?$/.test(c)))columns=row.length
    }
    if(columns){
     if(row.every(c=>/^:?-+:?$/.test(c)))value=''
     else value=row.join(' · ').replace(/\\\|/g,'|')
    }
   }else columns=0
   if(offset+line.length>=start)parts.push(value)
   offset+=line.length+1
  }
  const flat=parts.join(' ')
  const hit=pos>0?Math.max(0,flat.toLowerCase().indexOf(q)):0
  return preview(flat.slice(Math.max(0,hit-35),hit+125))
 }
 const preview=s=>plain(s.replace(/^\s*(?:>\s*)*(?:#{1,6}\s+)?/gm,'').replace(/!?\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\*\*|__|`/g,''))
 function highlight(el,needle){
  const value=el.textContent,pos=value.toLowerCase().indexOf(needle)
  if(!needle||pos<0)return
  el.textContent=value.slice(0,pos)
  element(el,'mark',value.slice(pos,pos+needle.length))
  el.append(value.slice(pos+needle.length))
 }
 function close(){if(hub.open)hub.close()}
 function workspace(){
  close()
  if(!$('pomo').hidden)$('pomoBack').click()
  study.leave()
 }
 function goNote(n,needle=''){
  workspace()
  mode('notes');$('search').value='';showNote(n,n.folders[0]||'')
  if(needle)requestAnimationFrame(()=>{
   const node=[...editorRoot().children].find(el=>el.textContent.toLowerCase().includes(needle))
   node?.scrollIntoView({block:'center'})
  })
 }
 function make(kind,title,body,meta={}){
  const n={id:crypto.randomUUID(),kind,title:title.slice(0,150),body,folders:[],time:Date.now(),...meta}
  db.notes.push(n);change()
  return n
 }
 function daily(){
  const day=study.today()
  const existing=db.notes.find(n=>n.kind==='daily'&&n.dayKey===day)
  goNote(existing||make('daily',day+' · 每日笔记',templates[5].body,{dayKey:day}))
 }
 function expand(body){
  const b=$('reader').hidden?null:active
  const values={日期:study.today(),时间:new Date().toTimeString().slice(0,5),书名:b?(db.books[b.id]?.displayTitle||b.name):'书名',页码:b?readingPage:'…',作者:b?db.books[b.id]?.author||b.author||'作者':'作者'}
  return body.replace(/{{(日期|时间|书名|页码|作者)}}/g,(_,k)=>values[k])
 }
 function applyTemplate(n){
  const title=n.title+' · '+study.today()
  goNote(make(null,title,expand(n.body)))
  $('title').focus();$('title').select()
 }
 function extras(){
  const n=current,area=$('noteExtras')
  area.replaceChildren();area.hidden=true
  if(!n||!n.kind)return
  area.hidden=false
  const row=element(area,'div','','extraLine')
  const tag=element(row,'strong',tabs[n.kind]||'笔记')
  if(n.kind==='daily'){
   tag.textContent='当天计划'
   action(row,'打开日历 ↗',()=>study.planner.showAt(n.dayKey))
   const list=element(area,'div','','dailyTasks')
   for(const task of study.days.get(n.dayKey)?.plans||[]){
    const line=element(list,'label'),c=element(line,'input')
    c.type='checkbox';c.checked=task.done;line.append(task.text)
    c.onchange=()=>{
     study.planner.complete(task,n.dayKey,c.checked)
     study.checkpoint()
    }
   }
   const form=element(area,'form'),input=element(form,'input')
   input.placeholder='添加当天计划，回车保存';input.maxLength=160
   form.onsubmit=e=>{
    e.preventDefault()
    if(!study.ready()||!input.value.trim())return
    study.touch(n.dayKey).plans.push({text:input.value.trim(),done:false})
    study.checkpoint();extras();area.querySelector('form input').focus()
   }
  }
  if(n.kind==='question'){
   const stage=element(row,'select')
   for(const v of stages)stage.add(new Option(v,v))
   stage.value=n.stage||stages[0];stage.setAttribute('aria-label','问题状态')
   stage.onchange=()=>edit({stage:stage.value})
   action(row,'＋ 关联笔记或问题',()=>open('all',n))
   for(const id of n.relatedNotes||[]){
    const target=db.notes.find(x=>x.id===id)
    if(!target)continue
    const chip=element(area,'div','','relatedItem')
    action(chip,target.title||'无标题',()=>goNote(target))
    action(chip,'×',()=>{edit({relatedNotes:n.relatedNotes.filter(k=>k!==id)});extras()}).title='解除关联'
   }
  }
  if(n.kind==='template')action(row,'使用此模板',()=>{capture();applyTemplate(n)})
  if(n.kind==='idea'){
   action(row,'整理为笔记',()=>{edit({kind:null});extras();$('place').click()})
   action(row,'转为问题',()=>{edit({kind:'question',stage:stages[0]});extras()})
   action(row,'创建今日任务',()=>addTask(n))
  }
 }
 function addTask(n){
  if(!study.ready())return
  const d=study.touch(study.today())
  if(!d.plans.some(t=>t.note===n.id&&!t.done)){
   d.plans.push({id:crypto.randomUUID(),text:n.title||'整理灵感',note:n.id,estimate:25,done:false})
   study.checkpoint()
  }
  workspace();study.planner.showAt(study.today())
 }
 function ask(){
  const pages=selectedPassage()
  if(!pages.length||!active)return
  if(pages.some((p,i)=>i&&p.page!==pages[i-1].page+1))return alert('选区中有页面缺少文字，请先识别后再提问。')
  const link={id:active.id,name:active.name,page:pages[0].page,endPage:pages.at(-1).page,quote:pages.map(p=>p.text).reduce(joinPageText)}
  compose('question',link)
 }
 function compose(kind='idea',source=null){
  if(!db||box.open)return
  modeIdea=kind;origin=source;pendingImages=[]
  const isTemplate=kind==='template',isIdea=kind==='idea'
  $('ideaHeading').textContent=isIdea?'快速记录':isTemplate?'新建模板':'提出问题'
  $('ideaTitle').value=''
  $('ideaTitle').placeholder=isIdea?'标题可留空，自动取首行':isTemplate?'模板名称':'你想弄明白什么？'
  $('ideaText').placeholder=isIdea?'记下想法、粘贴网址或截图…':isTemplate?'填写 Markdown，支持 {{日期}} {{时间}} {{书名}} {{作者}} {{页码}}':'目前的猜想或想法（可留空）'
  $('ideaText').value=''
  $('ideaSource').textContent=source?'《'+source.name+'》'+(source.note?'':' · '+pageRange(source.page,source.endPage))+'　'+source.quote:''
  $('ideaHint').textContent='Ctrl + Enter 保存'
  $('ideaSave').disabled=false
  box.showModal()
  $(isIdea?'ideaText':'ideaTitle').focus()
 }
 $('ideaCancel').onclick=()=>box.close()
 box.onkeydown=e=>{if(e.ctrlKey&&e.key==='Enter'&&!e.isComposing&&!$('ideaSave').disabled){e.preventDefault();$('ideaForm').requestSubmit()}}
 $('ideaText').onpaste=e=>{
  const files=Array.from(e.clipboardData.files).filter(f=>/^image\/(png|jpeg|gif|webp)$/.test(f.type))
  if(!files.length)return
  e.preventDefault()
  if(files.some(f=>f.size>52428800))return alert('单张图片最多 50 MB')
  pendingImages.push(...files)
  $('ideaHint').textContent='附有 '+pendingImages.length+' 张图片'
 }
 async function imageMarkdown(file){
  const data=await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error)
   reader.readAsDataURL(file)
  })
  const path=await request('upload',{data,ext:file.type.split('/')[1]})
  return '![截图]('+path+')'
 }
 $('ideaForm').onsubmit=async e=>{
  e.preventDefault()
  const text=$('ideaText').value.trim(),kind=modeIdea
  const title=$('ideaTitle').value.trim()||(kind==='idea'?(plain(text).slice(0,54)||'截图 · '+study.today()):'')
  if(!title)return $('ideaTitle').focus()
  if(!text&&!pendingImages.length&&kind!=='question')return $('ideaText').focus()
  $('ideaSave').disabled=$('ideaCancel').disabled=true
  box.oncancel=e=>e.preventDefault()
  uploads++
  try{
   const content=[text]
   for(const f of pendingImages)content.push(await imageMarkdown(f))
   const meta={}
   if(kind==='question'){
    meta.stage=stages[0]
    if(origin){
     if(origin.note)meta.relatedNotes=[origin.id]
     else meta.links=[origin]
     const src='《'+origin.name+'》'+(origin.note?'':' · 第 '+pageRange(origin.page,origin.endPage)+(loaded?.pdf?' 页':' 节'))
     content.unshift(quoteMarkdown(origin.quote,src))
    }
    content.push(expand(templates[6].body))
   }
   const n=make(kind,title,content.filter(Boolean).join('\n\n'),meta)
   box.close();renderTree()
   if(hub.open){query.value='';filter='';search()}
   if(kind==='question'){
    if(origin&&!$('reader').hidden){
     close();if(!document.body.classList.contains('dual'))$('split').click()
     openNote(n)
    }else goNote(n)
   }else if(kind==='template')goNote(n)
   else if(!hub.open)status('已收入灵感收件箱')
  }catch(err){alert('保存失败，'+err.message)}
  finally{uploads--;box.oncancel=null;$('ideaSave').disabled=$('ideaCancel').disabled=false}
 }

 function open(kind='all',target=null){
  if(!db)return
  capture()
  clearTimeout(searchTimer)
  tab=kind;filter='';pickFor=target
  $('hubScope').hidden=kind!=='all'||!!target
  $('hubScope').value=''
  query.value='';query.placeholder=target?'选择要关联的笔记或问题':kind==='all'?'搜索标题或内容':'搜索'+tabs[kind]
  $('hubAdd').hidden=kind==='all'||!!target
  $('hubAdd').textContent=({question:'＋ 提问',idea:'＋ 记录',daily:'打开今天',template:'＋ 新模板'})[kind]||''
  $('hubAdd').onclick=()=>kind==='daily'?daily():compose(kind)
  $('deepSearch').hidden=kind!=='all'||!!target
  $('hubTabs').replaceChildren()
  for(const [k,label] of Object.entries(tabs)){
   if(target&&k!=='all')continue
   const b=action($('hubTabs'),target?'关联笔记或问题':label,()=>open(k,target))
   b.setAttribute('aria-pressed',String(k===kind))
  }
  if(!hub.open)hub.showModal()
  search();query.focus()
 }
 $('hubScope').onchange=()=>{clearTimeout(searchTimer);filter='';results.replaceChildren();$('hubCount').textContent='正在搜索…';search();query.focus()}
 let generation=0
 async function search(){
  const token=++generation,q=query.value.trim().toLowerCase(),list=[]
  cursor=-1
  $('deepSearch').disabled=!q
  const range=$('hubScope').value
  const recent=tab==='all'&&!pickFor&&!q&&!range
  function add(group,name,text,go,extra,caption,path='',resource){
   if(range&&range!==(['书籍','任务','摘录'].includes(group)?group:'笔记'))return
   const pos=q?text.toLowerCase().indexOf(q):0
   if(pos<0&&!name.toLowerCase().includes(q))return
   list.push({group,name,text,pos,go,extra,caption,path,resource})
  }
  function select(n){
   if(pickFor){
    pickFor.relatedNotes=[...new Set([...(pickFor.relatedNotes||[]),n.id])]
    change();extras();close()
   }else goNote(n,q)
  }
  function template(t,custom){
   add('模板',t.title,t.body,()=>applyTemplate(t),()=>custom?goNote(t):goNote(make('template',t.title+' · 自定义',t.body)),custom?'编辑':'复制编辑')
  }
  if(tab==='template')for(const t of templates)template(t,false)
  let scanned=0
  const notes=db.notes.filter(n=>tab==='all'||n.kind===tab).sort((a,b)=>b.time-a.time)
  if(recent){
   const rank=new Map(recentIds.map((id,i)=>[id,i]))
   notes.sort((a,b)=>(rank.get(a.id)??99)-(rank.get(b.id)??99))
   notes.splice(12)
  }
  for(const n of notes){
   if(++scanned%300===0){
    await new Promise(resolve=>setTimeout(resolve,0))
    if(token!==generation||!hub.open)return
   }
   if(pickFor&&(n===pickFor||pickFor.relatedNotes?.includes(n.id)))continue
   if(tab==='template'){template(n,true);continue}
   const group=tab==='question'?n.stage||stages[0]:tabs[n.kind]||'笔记'
   add(group,noteLabel(n),n.body,()=>select(n),!pickFor&&n.kind==='idea'?()=>addTask(n):null,'转任务',n.folders?.join(' · '),['note',n.id])
   if((q||range==='摘录')&&!pickFor&&tab==='all'){
    if(n.body.includes('>')&&n.body.toLowerCase().includes(q)){
     for(const match of n.body.matchAll(/(?:^>[^\n]*(?:\n|$))+/gm)){
      const quote=preview(match[0])
      if(!quote.toLowerCase().includes(q)||(n.links||[]).some(l=>l.quote&&quote.includes(plain(l.quote))))continue
      add('摘录',noteLabel(n),quote,()=>goNote(n,quote.slice(0,12).toLowerCase()))
     }
    }
    for(const l of n.links||[])if(l.quote)add('摘录',l.name+' · '+pageRange(l.page,l.endPage),l.quote,()=>goNote(n,plain(l.quote).slice(0,12).toLowerCase()),()=>{workspace();readBook(byId.get(l.id),l.page,true)},'原文')
   }
  }
  if(tab==='all'&&!pickFor&&(q||range)){
   if(!range||range==='书籍')for(const b of books){
    const meta=db.books[b.id]||{}
    const title=bookLabel(b),path=b.relative||b.path||''
    const info=[meta.author||b.author,meta.subtitle,b.ext?.toUpperCase()].filter(Boolean).join(' · ')
    const raw=[b.name,b.path].filter(Boolean).join(' ')
    add('书籍',title,q&&!title.toLowerCase().includes(q)&&!info.toLowerCase().includes(q)?raw:info,()=>{workspace();readBook(b,undefined,false)},null,null,path,['book',b.id])
   }
   for(const [d,data] of study.days)for(const t of data.plans)add('任务',t.text,d+'　'+(t.done?'已完成':'待办')+'　'+(t.steps||[]).map(x=>x.text).join(' '),()=>{close();study.planner.showAt(d)})
  }
  const counts=new Map()
  for(const r of list)counts.set(r.group,(counts.get(r.group)||0)+1)
  filters.replaceChildren()
  if(filter&&!counts.has(filter))filter=''
  if(counts.size>1&&tab!=='all')for(const [k,v] of [['',list.length],...counts]){
   const b=action(filters,(k||'全部')+' '+v,()=>{filter=k;search()})
   b.setAttribute('aria-pressed',String(filter===k))
  }
  const shown=filter?list.filter(r=>r.group===filter):list
  results.replaceChildren();results.scrollTop=0
  let index=0
  function more(){
   for(const r of shown.slice(index,index+40)){
    const row=element(results,'div','','hubRow')
    const b=action(row,'',r.go,'hubResult')
    element(b,'small',r.group)
    if(r.path&&r.text&&r.text!==r.name){b.title=r.path;const path=element(b,'em',r.path);path.dir='auto'}
    highlight(element(b,'strong',r.name),q)
    const summary=snippet(r.text,r.pos,q)
    highlight(element(b,'span',summary===r.name||!summary?r.path||'打开查看 ↗':summary),q)
    if(!pickFor&&tab==='all'&&r.resource)b.oncontextmenu=e=>{
     e.preventDefault()
     close();contextMenu(e,[['bookOpen','在对照栏打开',()=>deskTabs.compare(...r.resource)],['file','新标签页打开',()=>deskTabs.add(...r.resource)]])
    }
    if(r.extra)action(row,r.caption,r.extra,'hubExtra')
   }
   index+=40
   if(index<shown.length){
    const next=action(results,'显示更多',()=>{next.remove();more()})
   }
  }
  more()
  if(!shown.length)element(results,'p',q||range?'没有匹配的条目。':({idea:'按 Ctrl + Shift + I 随手记录，支持粘贴截图。',daily:'点「打开今天」生成当天的学习手记。',question:'从阅读选区提出问题，或在这里记录新的疑问。'})[tab]||'还没有可显示的笔记。')
  $('hubCount').textContent=(recent?'最近访问与更新 · ':'')+shown.length+' 项'
 }
 let cursor=-1
 query.oninput=()=>{clearTimeout(searchTimer);generation++;filter='';cursor=-1;results.replaceChildren();filters.replaceChildren();$('hubCount').textContent='正在搜索…';$('deepSearch').disabled=!query.value.trim();searchTimer=setTimeout(search,130)}
 query.onkeydown=async e=>{
  if(e.isComposing)return
  const buttons=results.querySelectorAll('.hubResult')
  if(['ArrowUp','ArrowDown'].includes(e.key)&&buttons.length){
   e.preventDefault()
   buttons[cursor]?.classList.remove('chosen')
   cursor=Math.max(0,Math.min(buttons.length-1,cursor+(e.key==='ArrowDown'?1:-1)))
   buttons[cursor].classList.add('chosen')
   buttons[cursor].scrollIntoView({block:'nearest'})
   return
  }
  if(e.key!=='Enter')return
  if(buttons[cursor]){e.preventDefault();buttons[cursor].click();return}
  e.preventDefault();clearTimeout(searchTimer);await search()
  if(hub.open)results.querySelector('.hubResult')?.click()
 }
 $('deepSearch').onclick=()=>{if(query.value.trim()){workspace();searchBooks(query.value,true)}}
 $('hubClose').onclick=close
 $('hubKey').onclick=()=>{shortcuts.hidden=!shortcuts.hidden}
 async function register(key,auto=false){
  try{
   await request('captureKey',{key})
   shortcuts.value=String(key)
   localStorage.setItem('anote.captureKey',key)
  }catch(err){
   shortcuts.value=localStorage.getItem('anote.captureKey')||'0'
   if(!auto)alert(err.message)
   else status('速记快捷键被占用，可右键托盘图标更换',true)
  }
 }
 shortcuts.onchange=()=>register(+shortcuts.value)
 const key=Number(localStorage.getItem('anote.captureKey')??73)
 if(key)register(key,true)
 bridge.addEventListener('message',({data})=>{
  if(data.action==='captureIdea'){
   if(box.open)$('ideaText').focus()
   else compose()
  }
  if(data.action==='captureSettings'&&!box.open){
   if(!hub.open)open()
   shortcuts.hidden=false;shortcuts.focus()
  }
 })
 glyphs.ideaMode='M12 3v18M3 12h18M5 3H3v2m16-2h2v2M3 19v2h2m14 0h2v-2'
 glyphs.questionMode='M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.1'
 for(const id of ['ideaMode','questionMode'])setIcon($(id),id)
 $('quickSearch').title='全局搜索 · Ctrl + Shift + F'
 $('quickSearch').setAttribute('aria-label',$('quickSearch').title)
 $('ideaMode').onclick=()=>compose()
 $('questionMode').onclick=()=>open('question')
 $('askPaper').onclick=()=>{$('paperTools').hidden=true;ask()}
 window.addEventListener('keydown',e=>{
  if(!e.ctrlKey||!e.shiftKey||e.isComposing||document.querySelector('dialog[open]')||$('stacks').shadowRoot?.querySelector('dialog[open]'))return
  if(e.code==='KeyI'||e.code==='KeyF'){
   e.stopImmediatePropagation();e.preventDefault()
   if(e.code==='KeyI')compose();else open()
  }
 },true)
 if(db)extras()
 return {open,ask,daily,extras,askNote:quote=>compose('question',{note:true,id:current.id,name:current.title||'无标题',quote})}
})()
