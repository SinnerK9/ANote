let collapsed=new Set()
const glyphs={
 menu:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM9 4v16',
 notesMode:'M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
 shelfMode:'M4 4v16M8 4v16M12 6v14M16 4l4 16',
 quickSearch:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
 formatBar:'M4 8V4h16v4M12 4v16m-4 0h8',
 cloud:'M7 18H6a4.5 4.5 0 1 1 0-9 6.5 6.5 0 0 1 12 1 4 4 0 0 1 0 8h-1M12 21V11m-4 4 4-4 4 4',
 backup:'M3 15v5h18v-5M12 3v12m-4-4 4 4 4-4',
 create:'M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M9 15l1-4L19 2l3 3-9 9-4 1Z',
 folder:'M19 19H4a1 1 0 0 1-1-1V5h7l2 3h9v10a1 1 0 0 1-1 1ZM12 11v5m-2.5-2.5h5',
 fold:'M5 3l7 6 7-6M5 21l7-6 7 6',
 expandTree:'M5 9l7-6 7 6M5 15l7 6 7-6',
 attach:'M20 11 11 20a6 6 0 0 1-8-8L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l9-9',
 remove:'M5 12h.1m6.9 0h.1m6.9 0h.1',
 arrow:'M9 6l6 6-6 6',
 file:'M6 3h8l5 5v13H6ZM14 3v6h5',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 duplicate:'M8 8h12v13H8ZM4 16H3V3h12v1',
 all:'M4 5h16M4 12h16M4 19h16',
 rename:'M4 20l4-1L21 6l-3-3L5 16l-1 4ZM15 6l3 3',
 tag:'M3 3h9l9 9-9 9-9-9ZM8 8h.2'
}
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.setAttribute('aria-hidden','true')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',glyphs[name]);svg.append(path);return svg
}
function setIcon(b,name){
 b.replaceChildren(icon(name));b.setAttribute('aria-label',b.title)
}
function sidebarVisible(visible){
 if(document.body.classList.contains('focus'))setFocusMode(false)
 document.body.classList.toggle('collapsed',!visible)
 $('menu').setAttribute('aria-expanded',String(visible))
}
function revealPath(f){
 while(f){collapsed.delete(f);f=f.split('/').slice(0,-1).join('/')}
}
function revealEditor(){
 if(document.body.classList.contains('read')&&!document.body.classList.contains('dual'))$('split').click()
}
function scrollToNote(n){
 $('tree').querySelector('[data-id="'+n.id+'"]')?.scrollIntoView({block:'nearest'})
}
function initSidebar(){
 for(const name of ['menu','notesMode','shelfMode','quickSearch','formatBar','cloud','backup','create','folder','fold','attach','remove'])setIcon($(name),name)
 element($('menu'),'span','A','monogram')
 $('findRow').prepend(icon('quickSearch'))
 $('notesMode').classList.add('active')
 $('menu').onclick=()=>{
  if(document.body.classList.contains('dual'))autoFolded=false
  sidebarVisible(document.body.classList.contains('collapsed'))
 }
 $('quickSearch').onclick=()=>{
  if(!db)return
  if(window.knowledgeHub)return window.knowledgeHub.open('all')
  if(isShelf())mode('notes')
  sidebarVisible(true);category='';renderTree();$('search').focus();$('search').select()
 }
 $('formatBar').onclick=()=>{
  if(!current)return
  if(isShelf())mode('notes')
  revealEditor()
  const hidden=document.body.classList.contains('collapsed')
  sidebarVisible(true)
  $('formatPanel').open=hidden||!$('formatPanel').open
 }
 $('formatPanel').ontoggle=()=>{
  $('formatBar').setAttribute('aria-pressed',String($('formatPanel').open))
  if($('formatPanel').open&&document.body.classList.contains('dual')&&innerHeight<680)$('readerPanel').open=false
 }
 $('readerPanel').ontoggle=()=>{
  if($('readerPanel').open&&document.body.classList.contains('dual')&&innerHeight<680)$('formatPanel').open=false
 }
 $('fold').onclick=()=>{
  if(!db)return
  collapsed=allFolded()?new Set():new Set(db.folders)
  $('search').value='';renderTree()
 }
 const grip=$('sideGrip')
 grip.onpointerdown=e=>grip.setPointerCapture(e.pointerId)
 grip.onpointermove=e=>{
  if(grip.hasPointerCapture(e.pointerId))document.body.style.setProperty('--pane',Math.max(218,Math.min(440,e.clientX-44))+'px')
 }
 grip.ondblclick=()=>document.body.style.removeProperty('--pane')
 $('search').onkeydown=e=>{
  if(e.key==='Enter'&&matches().length)showNote(matches()[0],category)
 }
}
function allFolded(){return db.folders.length&&db.folders.every(f=>collapsed.has(f))}
function showNote(n,f){
 category=f;revealEditor();openNote(n)
}
function noteRow(parent,n,f,depth){
 const row=element(parent,'div','','noteRow'+(n===current&&(f===category||!category&&!n.folders.length||$('search').value)?' selected':''))
 row.dataset.id=n.id
 row.style.setProperty('--depth',depth)
 const a=button(row,'',()=>showNote(n,f),'noteLabel')
 a.title=(noteLabel(n))+'  ·  '+(n.folders.join('、')||'未分类')+'  ·  '+new Date(n.time).toLocaleDateString()
 a.append(icon('file'))
 element(a,'span',noteLabel(n))
 row.oncontextmenu=e=>noteMenu(e,n,f)
 a.onkeydown=e=>{
  if(e.key==='Delete'){e.preventDefault();deleteNote(n)}
  if(e.key==='F2'){e.preventDefault();renameItem(n)}
 }
 const more=button(row,'',e=>noteMenu(e,n,f),'rowMore')
 more.title='笔记操作';setIcon(more,'remove')
}
function renderTree(){
 if(!db)return
 const shelf=isShelf(),tree=$('tree'),q=$('search').value.trim()
 const oldScroll=tree.scrollTop
 $('scope').textContent=shelf?'资料分类':'我的笔记'
 $('scope').title=shelf?'按手动分类统计，独立于右侧按文件夹建立的书架':''
 $('formatPanel').hidden=shelf||!current
 $('formatBar').disabled=!current
 $('crumb').textContent=current?noteLabel(current):''
 $('crumb').title=current?.title||''
 $('filters').replaceChildren()
 const body=document.createDocumentFragment()
 const buckets=new Map(),totals=new Map()
 const notes=db.notes.slice().sort((a,b)=>b.time-a.time)
 if(!shelf)for(const n of notes){
  const ancestors=new Set()
  for(const f of n.folders.length?n.folders:[null]){
   if(!buckets.has(f))buckets.set(f,[])
   buckets.get(f).push(n)
   let branch=f
   while(branch){ancestors.add(branch);branch=branch.split('/').slice(0,-1).join('/')}
  }
  for(const f of ancestors)totals.set(f,(totals.get(f)||0)+1)
 }
 for(const f of ['',null]){
  const a=button($('filters'),'',()=>{category=f;$('search').value='';render(false,shelf)},'filter'+(category===f?' active':''))
  a.append(icon(f===null?'file':'all'))
  element(a,'span',f===null?(shelf?'未添加分类':'未分类'):shelf?'全部资料':'全部笔记')
  if(shelf)a.title=f===null?'未添加手动分类的资料，也可以在书架上':'所有已导入的资料，右侧可继续筛选'
  element(a,'small',shelf?bookCount(f):f===null?buckets.get(null)?.length||0:notes.length)
 }
 const folded=allFolded()
 $('fold').title=folded?'展开所有分类':'折叠所有分类'
 setIcon($('fold'),folded?'expandTree':'fold')
 if(!shelf&&(q||category===null)){
  const results=matches()
  const head=element(body,'div','','resultsHead')
  element(head,'span',categoryName(category)+' · '+results.length)
  button(head,'返回目录',()=>{category='';$('search').value='';renderTree()})
  for(const n of results)noteRow(body,n,category,0)
 }else{
  const children=new Map()
  for(const f of ordered()){
   const parent=f.split('/').slice(0,-1).join('/')
   if(!children.has(parent))children.set(parent,[])
   children.get(parent).push(f)
  }
  function subtree(parent,depth){
   for(const f of children.get(parent)||[]){
    const row=element(body,'div','','folderRow'+(category===f?' chosen':''))
    row.style.setProperty('--depth',depth)
    const arrow=button(row,'',()=>{
     if(collapsed.has(f))collapsed.delete(f);else collapsed.add(f)
     renderTree()
    },'disclosure')
    arrow.append(icon('arrow'));arrow.setAttribute('aria-expanded',String(!collapsed.has(f)))
    arrow.title=(collapsed.has(f)?'展开 ':'折叠 ')+f
    const a=button(row,'',()=>{
     if(!shelf&&category===f&&!collapsed.has(f))collapsed.add(f)
     else collapsed.delete(f)
     category=f;render(false,shelf)
    },'folderLabel')
    a.title=shelf?'手动分类 · '+f+'（含子分类，与文件夹书架独立）':f
    a.append(icon('notesMode'))
    element(a,'span',f.split('/').at(-1))
    element(a,'small',shelf?bookCount(f):totals.get(f)||0)
    const more=button(row,'',e=>folderMenu(e,f),'rowMore')
    more.title='分类操作';setIcon(more,'remove')
    row.oncontextmenu=e=>folderMenu(e,f)
    if(!collapsed.has(f)){
     subtree(f,depth+1)
     for(const n of buckets.get(f)||[])noteRow(body,n,f,depth+1)
    }
   }
  }
  subtree('',0)
  for(const n of buckets.get(null)||[])noteRow(body,n,'',0)
 }
 tree.replaceChildren(body)
 tree.scrollTop=oldScroll
 if(!shelf&&current&&!tree.querySelector('.noteRow.selected'))tree.querySelector('[data-id="'+current.id+'"]')?.classList.add('selected')
}
function refreshNote(data){
 if(data.title!==undefined||(!current.title.trim()&&data.body!==undefined)){
  $('crumb').textContent=$('crumb').title=noteLabel(current)
  for(const row of $('tree').querySelectorAll('[data-id="'+current.id+'"]')){
   row.querySelector('span').textContent=noteLabel(current)
   row.querySelector('button').title=noteLabel(current)
  }
 }
 if($('search').value||data.folders)renderTree()
}
function renameItem(n){
 $('noteName').value=n.title
 $('renameForm').onsubmit=e=>{
  e.preventDefault();$('renameNote').close()
  connections.beforeRename(n)
  n.title=$('noteName').value.trim();n.time=Date.now()
  if(n===current)$('title').value=n.title
  render();change()
 }
 $('renameNote').showModal();$('noteName').select()
}
function deleteNote(n){
 confirmAction('删除「'+(n.title||'无标题')+'」？','笔记将移入回收站，可在工作台恢复。若只想移出当前分类，请选择「调整分类」。',()=>{
  if(n===current)capture()
  n.deletedAt=Date.now()
  ;(db.trash??=[]).unshift(n)
  db.notes=db.notes.filter(item=>item!==n)
  if(n===current)openNote(matches()[0]||db.notes[0]);else render()
  change()
 })
}
function noteMenu(e,n,f=category){
 if(!n)return
 const writingOptions=['appearance','写作设置',[
  ['','标准宽度',()=>setNoteWidth(720),Number(savedLook.lineWidth)===720],
  ['','宽幅',()=>setNoteWidth(1040),Number(savedLook.lineWidth)===1040],
  ['focusWrite',$('focusWrite').title,()=>$('focusWrite').click()],
  ['appearance','字体与段落…',()=>$('appearance').click()]
 ]]
 if(pendingNotes.has(n))return contextMenu(e,[writingOptions,['tag','调整分类',()=>pick(null,n)],['trash','放弃空白草稿',()=>openNote(matches()[0])]])
 contextMenu(e,[
  ['file','打开笔记',()=>showNote(n,f)],
  ...(n===current?[writingOptions]:[]),
  ['file','在新标签页打开',()=>deskTabs.add('note',n.id)],
  ['bookOpen','在对照栏打开',()=>deskTabs.compare('note',n.id)],
  ['clock','版本历史',()=>studio.open('history',n)],
  ['link','关联与反向链接',()=>studio.open('map',n)],
  ['rename','重命名',()=>renameItem(n)],
  ['tag','调整分类',()=>pick(null,n)],
  ['duplicate','创建副本',()=>{
   capture()
   const copy={...structuredClone(n),id:crypto.randomUUID(),title:(n.title||'无标题')+' 副本',time:Date.now()}
   if(copy.kind==='daily'){copy.kind=null;copy.dayKey=null}
   db.notes.push(copy);$('search').value='';showNote(copy,f);change();scrollToNote(copy)
  }],
  ['trash','删除笔记',()=>deleteNote(n)]
 ])
}
function folderMenu(e,f){
 contextMenu(e,[
  ['create','新建笔记',()=>{category=f;create()}],
  ['folder','新建子分类',()=>nameFolder(f)],
  ['rename','重命名',()=>nameFolder(f.split('/').slice(0,-1).join('/'),f)],
  ['trash','删除分类',()=>{manage(f);$('discard').click()}]
 ])
}
