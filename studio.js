window.studio=(()=>{
 const modal=$('studio'),panel=$('studioPanel'),rail=$('rail')
 const sections={map:'知识图谱',roam:'知识漫游',research:'AI 研究',stats:'学习报告',books:'阅读档案',tabs:'标签页与分屏',origins:'资料来源',history:'版本历史',trash:'回收站',settings:'工作区设置'}
 const el=element,btn=button
 const line=parent=>el(parent,'div','','suiteLine')
 const head=(title,desc='')=>{const row=line(panel);el(row,'h2',title);if(desc)el(panel,'p',desc);return row}
 const select=(row,opts,value,fn)=>{
  const b=el(row,'select')
  for(const [v,label] of opts)b.add(new Option(label,v))
  b.value=value;b.onchange=()=>fn(b.value);return b
 }
 function message(text){el(panel,'p',text,'suiteMsg')}
 const windows=$('windowButtons'),home=document.createComment('window controls')
 windows.before(home)
 function restore(){if(!modal.open){ui.disposeRoam?.();home.after(windows)}}
 modal.addEventListener('close',restore)
 function close(){modal.close();restore()}
 function visit(n,anchor){
  close()
  if(!n)return
  study.leave()
  if(!$('pomo').hidden)$('pomoBack').click()
  mode('notes');$('search').value='';showNote(n,n.folders[0]||'')
  if(anchor)requestAnimationFrame(()=>{
   const block=[...editorRoot().children].find(x=>x.textContent.trim().toLowerCase().includes(anchor.toLowerCase()))
   if(block)block.scrollIntoView({block:'center'})
   else status('已打开笔记，未找到原段落')
  })
 }
 function openBook(id,page){
  close();study.leave()
  if(!$('pomo').hidden)$('pomoBack').click()
  return readBook(byId.get(id),page,false)
 }
 const save=(name,text)=>request('saveReport',{name,data:text}).catch(errorMessage)
 const lastPanel=localStorage.getItem('anote.studio.panel')
 let place=Object.hasOwn(sections,lastPanel)?lastPanel:'map',epoch=0
 const ui={modal,panel,btn,el,head,line,select,close,visit,openBook,open,message,save}
 function open(name=place,target){
  if(!db)return
  capture()
  ui.disposeRoam?.()
  place=name;epoch++
  localStorage.setItem('anote.studio.panel',name)
  const seqNow=epoch
  panel.dataset.page=name
  if(!modal.open){modal.append(windows);modal.showModal()}
  for(const b of $('studioNav').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.panel===name))
  panel.replaceChildren();panel.scrollTop=0
  if(name==='research')researchPage(ui,()=>epoch===seqNow&&modal.open)
  else if(name==='origins')sourcePage()
  else if(name==='trash')trash()
  else if(name==='history')historyPage(target||current,epoch).catch(errorMessage)
  else if(name==='settings')settings()
  else if(name==='tabs')deskTabs.page(ui)
  else if(['map','roam'].includes(name))connections.page(ui,name,name==='roam'?target:target||current)
  else insights.page(ui,name,target)
 }
 const snapshot=(n,pin=true)=>request('snapshot',{pin,data:JSON.stringify(n)})
 function sourcePage(){
  const top=head('资料来源')
  if(!prefs)return message('资料库正在初始化，请稍后重试。')
  if(prefs.rollback)message('升级前备份 · recovery/'+prefs.rollback+'　旧编号候选 '+(prefs.legacyReferences?.length||0)+' 个 · 未对应 '+(prefs.unresolvedLegacy?.length||0)+' 个（含历史快照，按编号原样保留）')
  const refresh=()=>{if(modal.open&&place==='origins')open('origins')}
  const run=async fn=>{
   try{await scanTask;await fn()}catch(e){errorMessage(e)}finally{refresh()}
  }
  const references=new Map()
  function track(id,kind){
   if(!/^[a-f0-9]{32}$/i.test(id))return
   if(!references.has(id))references.set(id,new Set())
   references.get(id).add(kind)
  }
  function inventory(){
   references.clear()
   for(const id of Object.keys(db.books))track(id,'阅读档案')
   for(const n of [...db.notes,...db.trash||[]])for(const l of n.links||[])track(l.id,'笔记或摘录')
   for(const s of prefs.shelves)for(const id of [...s.exceptions||[],...s.added||[]])track(id,'书架')
   for(const p of study.planning.projects)for(const id of p.books||[])track(id,'项目')
   for(const d of study.days.values()){
    for(const t of d.plans||[])track(t.book,'任务')
    for(const b of d.books||[])track(b.id,'阅读足迹')
    for(const session of d.sessions||[])for(const id of Object.keys(session.pages||{}))track(id,'学习会话')
   }
   for(const m of (localStorage.getItem('anote.desk')||'').matchAll(/book:([a-fA-F0-9]{32})/g))track(m[1],'工作环境')
  }
  inventory()
  btn(top,'核对关联',async()=>{
   inventory()
   try{
    const raw=await request('research')
    for(const item of raw?JSON.parse(raw).items:[])track(item.id.match(/^book-([a-f0-9]{32})-/i)?.[1],'研究快照')
   }catch{ /* Secondary vaults do not expose research. */ }
   const report=['# 资料关联核对','知识库 '+prefs.vaultId,'按当前已加载数据核对，未匹配不代表删除。未读取版本历史。','| 编号 | 状态 | 引用 |','| --- | --- | --- |']
   let absent=0
   for(const [id,types] of references){
    const b=byId.get(id)
    if(!b)absent++
    report.push('| '+id+' | '+(!b?'未匹配':b.changed?'内容变化':b.state)+' | '+[...types].join('、')+' |')
   }
   if(confirm('共 '+references.size+' 个被引用的资料编号，其中 '+absent+' 个未匹配当前目录。导出本地核对报告？'))save('ANote-'+new Date().toISOString().slice(0,10)+'.md',report.join('\\n'))
  })
  const busyIds=()=>{
   const ids=new Set()
   const include=value=>{for(const m of String(value||'').matchAll(/[a-fA-F0-9]{32}/g))ids.add(m[0])}
   include(JSON.stringify(db));include(JSON.stringify(prefs.shelves))
   include(localStorage.getItem('anote.desk'))
   include(study.snapshot())
   for(const b of tabs)ids.add(b.id)
   return ids
  }
  function recover(id,name,parent){
   const box=el(parent,'details');el(box,'summary','重新定位 · '+name)
   const search=el(box,'input');search.placeholder='输入候选文件名或相对路径'
   const result=el(box,'div')
   search.oninput=()=>{
    result.replaceChildren()
    const q=search.value.trim().toLowerCase()
    if(!q)return
    const matches=books.filter(b=>b.id!==id&&b.state==='ok'&&!b.changed&&b.relative.toLowerCase().includes(q))
    for(const b of matches.slice(0,20)){
     const r=line(result)
     const full=b.root+'\\'+b.relative
     el(r,'strong',full).title=full
     btn(r,'核对',()=>run(async()=>{
      if(!study.ready())throw Error('请等待学习记录加载。')
      const used=busyIds()
      let shared=false
      try{shared=(await request('research')||'').includes('book-'+b.id+'-')}catch{}
      if(shared||used.has(b.id)||Object.values(prefs.recovered||{}).includes(b.id))throw Error('候选资料已有独立记录或关联，不能合并。')
      const target=b.id
      if(!confirm('将旧记录「'+name+'」重新绑定到以下文件？\\n'+full+'\\n候选文件将沿用旧编号，不修改磁盘文件。'))return
      await configure('relink',JSON.stringify([id,target,b.digest,b.relative]))
      await scan()
     }))
    }
    if(!matches.length)el(result,'small','未找到可用候选，请先添加目录或刷新。')
    if(matches.length>20)el(result,'small','仅显示前 20 项，请缩小范围。')
   }
  }
  const orphans=new Map(Object.entries(db.books).map(([id,b])=>[id,b.displayTitle||b.name||id]))
  for(const n of db.notes)for(const l of n.links||[])if(!orphans.has(l.id))orphans.set(l.id,l.name||l.id)
  for(const id of references.keys())if(!orphans.has(id))orphans.set(id,id)
  const lost=[...orphans].filter(([id])=>!byId.has(id))
  if(lost.length){
   const box=el(panel,'details');el(box,'summary','未对应当前目录的历史记录 · '+lost.length)
   box.ontoggle=()=>{if(box.open&&box.children.length===1)for(const [id,name] of lost)recover(id,name,box)}
  }
  btn(top,'添加目录',()=>run(async()=>{await configure('source');await scan()}),'primary')
  if(!prefs.roots.length)message('添加一个本地目录开始收录资料。')
  for(const s of prefs.origins.filter(x=>!x.removed)){
   const group=el(panel,'section'),title=line(group)
   const input=el(title,'input');input.value=s.name;input.ariaLabel='来源名称'
   btn(title,'保存名称',()=>run(()=>configure('sourceName',JSON.stringify([s.id,input.value]))))
   const items=books.filter(b=>b.sourceId===s.id)
   const errors=items.filter(b=>b.changed||b.state!=='ok')
   el(group,'p',s.root)
   el(group,'small',items.length+' 份资料　'+(s.last||'')+'　'+s.result+(s.paused?' · 自动扫描已暂停':''))
   const tools=line(group)
   btn(tools,'刷新',()=>run(()=>scan(s.id)))
   btn(tools,s.paused?'恢复扫描':'暂停自动扫描',()=>run(()=>configure('pause',JSON.stringify([s.id]))))
   btn(tools,'迁移预览',()=>run(()=>scan(s.id,true)))
   btn(tools,'移除来源',()=>confirmAction('移除来源配置？','保留原文件和阅读记录。重新添加同一目录可恢复书架。',()=>run(async()=>{await configure('forget',s.root);await scan()})),'danger')
   if(errors.length){
    const box=el(group,'details')
    el(box,'summary','需要检查 · '+errors.length+' 份')
    box.ontoggle=()=>{
     if(!box.open||box.childElementCount>1)return
     let i=0
     function more(){
      for(const b of errors.slice(i,i+50)){
       const r=line(box)
       el(r,'small',({pending:'等待重新定位',offline:'来源离线',denied:'访问失败',missing:'文件未找到',conflict:'匹配冲突'})[b.state]||'内容变化')
       el(r,'strong',b.relative).title=b.relative
       btn(r,'阅读档案',()=>open('books',b))
       if(['missing','conflict'].includes(b.state))recover(b.id,b.relative,box)
       if(b.changed&&b.state==='ok')btn(r,'确认版本',()=>confirmAction('确认使用新内容？','原阅读位置、书签和摘录将保留，但页码可能不再对应。',()=>run(async()=>{await configure('acceptChange',b.id);await scan(s.id)})))
      }
      i+=50
      if(i<errors.length){const next=btn(box,'更多',()=>{next.remove();more()})}
     }
     more()
    }
   }
  }
 }
 function trash(){
  head('回收站','还原后会保留笔记内容和仍然存在的分类。回收站仅保存在本地。')
  if(!db.trash?.length)message('回收站为空。')
  for(const n of db.trash||[]){
   const row=line(panel);el(row,'strong',noteLabel(n)).title=noteLabel(n)
   const preview=el(panel,'details');el(preview,'summary',n.folders.join(' · ')||'未分类');el(preview,'pre',n.body);el(row,'small',new Date(n.deletedAt).toLocaleString())
   btn(row,'还原',()=>{
    if(db.notes.some(x=>x.id===n.id))return alert('笔记编号已存在。')
    n.folders=n.folders.filter(f=>db.folders.includes(f))
    if(n.kind==='daily'&&db.notes.some(x=>x.dayKey===n.dayKey)){n.kind=null;n.dayKey=null}
    delete n.deletedAt
    db.trash=db.trash.filter(x=>x!==n);db.notes.push(n);n.time=Date.now()
    change();visit(n)
   })
   btn(row,'永久删除',()=>confirmAction('从回收站移除？','此笔记将无法再从回收站恢复。本机版本快照和已有备份不会被清除。',()=>{
    db.trash=db.trash.filter(x=>x!==n);change();open('trash')
   }),'danger')
  }
 }
 async function historyPage(n,seq){
  const top=head('版本历史','自动保存修改前的版本，间隔至少五分钟。每篇保留最近 40 份自动快照，固定版本另存。')
  if(!n||!db.notes.includes(n))return message('请先打开一篇笔记。')
  btn(top,'固定当前版本',async()=>{try{await snapshot(n);open('history',n)}catch(e){errorMessage(e)}},'primary')
  el(panel,'h3',n.title||'无标题')
  if(!await flush())return message('保存失败，暂不可恢复版本。')
  if(seq!==epoch)return
  const rows=await request('history',{note:n.id})
  if(seq!==epoch)return
  if(!rows.length)return message('还没有旧版本。')
  const row=line(panel),list=el(row,'select'),keep=btn(row,''),restore=btn(row,'恢复此版本')
  const info=el(panel,'p'),pair=el(panel,'div','','versionPair')
  let old
  for(const v of rows)list.add(new Option((v.pin?'★ ':'')+v.date,v.key))
  async function display(){
   const k=list.value
   restore.disabled=keep.disabled=true
   const doc=await request('version',{note:n.id,key:k})
   if(list.value!==k||seq!==epoch)return
   old=doc
   keep.textContent=rows[list.selectedIndex].pin?'取消固定':'固定'
   keep.disabled=restore.disabled=false
   pair.replaceChildren()
   const a=[doc.title,...doc.body.split('\n')],b=[n.title,...n.body.split('\n')]
   let start=0,end=0
   while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++
   while(end<Math.min(a.length,b.length)-start&&a.at(-1-end)===b.at(-1-end))end++
   info.textContent=start===a.length&&start===b.length?'文字内容相同':'从第 '+(start+1)+' 行起有变化，标出首尾两处差异之间的范围。'
   for(const lines of [a,b]){
    const col=el(pair,'div')
    el(col,'strong',lines===a?'历史版本':'当前版本')
    const pre=el(col,'pre')
    pre.append(lines.slice(0,start).join('\n')+'\n')
    el(pre,'mark',lines.slice(start,lines.length-end).join('\n'))
    pre.append('\n'+lines.slice(lines.length-end).join('\n'))
   }
  }
  list.onchange=()=>display().catch(errorMessage)
  keep.onclick=async()=>{try{await request('pinVersion',{note:n.id,key:list.value,pin:!rows[list.selectedIndex].pin});open('history',n)}catch(e){errorMessage(e)}}
  restore.onclick=()=>confirmAction('恢复选中版本？','会先固定当前版本，再还原标题、正文与关联。当前分类保持不变。',async()=>{
   try{
    if(n===current)capture()
    await snapshot(n)
    connections.beforeRename(n)
    for(const k of ['body','title','links','relatedNotes','anchors','stage','tableLayout'])n[k]=old[k]
    n.time=Date.now()
    if(n===current){editor.setValue(n.body,true);$('title').value=n.title}
    change();visit(n);await flush()
   }catch(e){errorMessage(e)}
  })
  await display()
 }

 const defaultRail=[...rail.querySelectorAll('button')].filter(b=>!['studioMode','menu'].includes(b.id)).map(b=>b.id)
 const defaults={order:defaultRail,hidden:[],keys:{}}
 let layout=structuredClone(defaults)
 try{Object.assign(layout,JSON.parse(localStorage.getItem('anote.rail')))}catch{}
 function arrange(){
  for(const id of defaultRail)if(!layout.order.includes(id))layout.order.push(id)
  const spacer=rail.querySelector('.spacer')
  for(const id of layout.order){
   if(!defaultRail.includes(id))continue
   const b=$(id);b.hidden=layout.hidden.includes(id)
   if(['backup','cloud','appearance'].includes(id))rail.append(b)
   else spacer.before(b)
  }
  spacer.before($('studioMode'))
 }
 function store(){localStorage.setItem('anote.rail',JSON.stringify(layout));arrange()}
 async function portable(upgrade=false){
  if(!upgrade)await scanTask
  if(uploads)throw Error('附件仍在写入，请稍后重试。')
  if(study.planning.session)throw Error('请先结束当前学习会话。')
  if(!await flush())throw Error('笔记未能保存，已停止导出。')
  await study.checkpoint()
  const local={}
  for(const k of Object.keys(localStorage))if(/^anote\.(look|dashboard|desk|libraryStyle|rail|planLayout|recentNotes|readerWeight|shelf\.pin|studio\.panel|timeout\.\w+|goal|banner|event|exam|greeting|streak|reminder)$/.test(k))local[k]=localStorage.getItem(k)
  const seed=JSON.stringify({vault:prefs.vaultId,study:JSON.parse(study.snapshot()),prefs:local})
  return request(upgrade?'prepareUpgrade':'portable',{seed})
 }
 ui.portable=portable
 function settings(){
  const row=head('工作区设置','每个知识库独立管理资料、计划和备份。')
  btn(row,'新建或打开知识库',()=>request('openVault').catch(errorMessage),'primary')
  el(panel,'h3','应用 · 外观与主页')
  const more=line(panel),vault=el(panel,'h3','知识库 · 资料与备份'),backupRow=line(panel)
  backupRow.append(row.querySelector('button'))
  for(const [id,label] of [['appearance','外观与字体'],['arrange','主页布局'],['cloud','备份设置'],['backup','导出 ZIP']])btn(['cloud','backup'].includes(id)?backupRow:more,label,()=>{close();$(id).click()})
  const transfer=line(panel)
  btn(transfer,'导出迁移包',async()=>{
   if(!confirm('包含笔记、附件、回收站、历史版本、来源路径与指纹、研究快照、学习记录和工作环境。迁移包未加密，不含外部书籍原文件。请仅保存到可信位置。'))return
   try{const path=await portable();if(path)alert('已导出至 '+path)}catch(e){errorMessage(e)}
  })
  btn(transfer,'恢复到新知识库',async()=>{
   if(!confirm('请只打开自己信任的迁移包。将创建独立知识库，暂停来源扫描和自动备份。原库不受影响。'))return
   try{const path=await request('restorePackage');if(path)alert('已恢复到 '+path+'。请通过新建或打开知识库选择其上级目录。首次打开后核对资料来源。')}catch(e){errorMessage(e)}
  })
  el(panel,'h3','侧栏与快捷键')
  message('勾选常用入口。可为功能指定额外的 Alt + 数字快捷键，原快捷键继续有效。')
  for(const id of layout.order.filter(id=>defaultRail.includes(id))){
   const r=line(panel),c=el(r,'input');c.type='checkbox';c.checked=!layout.hidden.includes(id)
   const label=$(id).getAttribute('aria-label')||$(id).title||id
   el(r,'strong',label)
   c.setAttribute('aria-label',label)
   c.onchange=()=>{layout.hidden=layout.hidden.filter(k=>k!==id);if(!c.checked)layout.hidden.push(id);store()}
   select(r,[['','默认'],...Array.from({length:10},(_,i)=>[String(i),'Alt + '+i])],layout.keys[id]??'',v=>{
    const conflict=v&&Object.keys(layout.keys).find(k=>k!==id&&layout.keys[k]===v)
    if(conflict){open('settings');return alert('Alt + '+v+' 已用于 '+($(conflict)?.title||conflict)+'，请先解除原绑定。')}
    layout.keys[id]=v;store();open('settings')
   })
   for(const d of [-1,1])btn(r,d<0?'↑':'↓',()=>{
    const i=layout.order.indexOf(id)
    if(i+d<0||i+d>=layout.order.length)return
    layout.order.splice(i,1);layout.order.splice(i+d,0,id);store();open('settings')
   })
  }
  btn(panel,'恢复默认侧栏',()=>{layout=structuredClone(defaults);store();open('settings')})
  insights.preferences(ui)
 }
 glyphs.studioMode='M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z'
 setIcon($('studioMode'),'studioMode')
 $('studioMode').onclick=()=>open()
 $('studioMode').title='工作台 · Ctrl + 0 · 右键打开工作区设置'
 $('studioMode').oncontextmenu=e=>{e.preventDefault();open('settings')}
 $('dismissStudio').onclick=close
 $('dismissStudio').textContent='返回 · Esc'
 const groups={map:'探索与研究',stats:'回顾与积累',tabs:'工作环境',origins:'数据管理',settings:'偏好'}
 for(const [id,label] of Object.entries(sections)){
  if(groups[id])el($('studioNav'),'small',groups[id])
  btn($('studioNav'),label,()=>open(id)).dataset.panel=id
 }
 request('vault').then(v=>{$('vaultCaption').textContent=v;$('vaultCaption').title=v})
 window.addEventListener('keydown',e=>{
  if(!e.altKey||e.ctrlKey||e.isComposing||document.querySelector('dialog[open]'))return
  const id=defaultRail.find(id=>layout.keys[id]&&layout.keys[id]===e.key)
  if(id){e.preventDefault();e.stopImmediatePropagation();$(id).click()}
 },true)
 arrange()
 return ui
})()
