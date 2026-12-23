window.deskTabs=(()=>{
 const bar=$('deskTabs'),pane=$('comparison'),view=$('secondView')
 let state={tabs:[],closed:[],active:'',positions:{},axis:'side',compare:null}
 try{Object.assign(state,JSON.parse(localStorage.getItem('anote.desk')))}catch{}
 const save=()=>localStorage.setItem('anote.desk',JSON.stringify(state))
 const value=(type,id='')=>type+':'+id
 const item=key=>{
  const [type,id]=key.split(':')
  if(type==='note')return db?.notes.find(n=>n.id===id)
  if(type==='book')return byId.get(id)
 }
 const label=k=>({home:'今日',planner:'学习计划',shelf:'藏书室',clock:'番茄钟'})[k.split(':')[0]]||(k.startsWith('note:')&&item(k)?noteLabel(item(k)):item(k)?.title)||item(k)?.name||(k.startsWith('book:')?db?.books[k.slice(5)]?.name:'')||'无标题'
 function here(){
  if(!$('pomo').hidden)return 'clock:'
  if(!$('today').hidden)return $('planner').hidden?'home:':'planner:'
  if(isShelf())return 'shelf:'
  if(!$('reader').hidden&&!document.body.classList.contains('dual')&&active)return 'book:'+active.id
  return current?'note:'+current.id:'home:'
 }
 function remember(){
  if(!db)return
  const k=here()
  if(!state.tabs.some(x=>x.key===k))return
  if(k.startsWith('note:')){
   const root=editorRoot(),s=getSelection(),pos={y:$('writing').scrollTop}
   if(s.rangeCount&&root.contains(s.anchorNode)){
    const r=document.createRange();r.selectNodeContents(root);r.setEnd(s.anchorNode,s.anchorOffset)
    pos.caret=r.toString().length
   }else pos.caret=state.positions[k]?.caret
   state.positions[k]=pos
  }else if(k.startsWith('book:'))state.positions[k]={page:readingPage}
  state.active=k;save()
 }
 function restoreCaret(k){
  const p=state.positions[k]
  if(!p||k!==here())return
  if(p.caret!=null){
   const walker=document.createTreeWalker(editorRoot(),NodeFilter.SHOW_TEXT)
   let at=p.caret,n
   while(n=walker.nextNode()){
    if(at<=n.length){getSelection().collapse(n,at);break}
    at-=n.length
   }
  }
  $('writing').scrollTop=p.y||0
 }
 function sync(){
  if(!db)return
  bar.hidden=!state.tabs.length||focused()
  document.body.classList.toggle('tabbed',!bar.hidden)
  const now=here()
  bar.replaceChildren()
  for(const t of state.tabs){
   const group=element(bar,'div','','workTab')
   group.draggable=true
   group.ondragstart=e=>{e.dataTransfer.setData('text/anote-tab',t.key)}
   group.ondragover=e=>e.preventDefault()
   group.ondrop=e=>{
    e.preventDefault()
    const x=state.tabs.find(v=>v.key===e.dataTransfer.getData('text/anote-tab'))
    if(!x||x===t)return
    const i=state.tabs.indexOf(t)
    state.tabs.splice(state.tabs.indexOf(x),1);state.tabs.splice(i,0,x);save();sync()
   }
   group.classList.toggle('chosen',now===t.key)
   const b=button(group,(t.pin?'◆  ':'')+label(t.key),()=>activate(t.key))
   b.title=label(t.key)+' · 右键管理'
   group.oncontextmenu=e=>contextMenu(e,[
    ['bookmark',t.pin?'取消固定':'固定标签',()=>{t.pin=!t.pin;state.tabs.sort((a,b)=>Number(!!b.pin)-Number(!!a.pin));sync();save()}],
    ['bookOpen','放入对照栏',item(t.key)?()=>compare(...t.key.split(':')):null],
    ['exit','关闭其他未固定标签',()=>{for(const x of [...state.tabs])if(!x.pin&&x!==t)remove(x,false);activate(t.key)}],
    ['exit','关闭标签',()=>remove(t)]
   ])
   group.onauxclick=e=>{if(e.button===1&&!t.pin)remove(t)}
   if(!t.pin)button(group,'×',()=>remove(t),'workClose').title='关闭标签'
  }
  button(bar,'＋',()=>studio.open('tabs')).title='添加标签或分屏'
  bar.querySelector('.chosen')?.scrollIntoView({inline:'nearest',block:'nearest'})
 }
 function remove(t,jump=true){
  const index=state.tabs.indexOf(t)
  state.tabs.splice(index,1);state.closed.unshift(t.key);state.closed.length=Math.min(24,state.closed.length)
  if(state.active===t.key)state.active=''
  save();sync()
  if(jump&&here()===t.key&&state.tabs.length)activate(state.tabs[Math.min(index,state.tabs.length-1)].key)
 }
 async function activate(k){
  remember()
  if($('studio').open)$('studio').close()
  const [type,id]=k.split(':')
  if(type==='book')await scanTask
  if(type==='note'&&!item(k)||type==='book'&&!item(k))return alert('该条目不在当前库中，可右键关闭标签。')
  if(type==='note'){studio.visit(item(k));requestAnimationFrame(()=>restoreCaret(k))}
  else if(type==='book')await studio.openBook(id,state.positions[k]?.page)
  else if(k!==here())$(({home:'homeMode',planner:'plannerMode',shelf:'shelfMode',clock:'pomoMode'})[type]).click()
  state.active=k;save();sync()
 }
 function add(type,id,go=true){
  const k=value(type,id)
  if(!state.tabs.some(t=>t.key===k))state.tabs.push({key:k,pin:false})
  if(go)return activate(k)
  state.active=k;save();sync()
 }
 let resource,seq=0
 function layout(){
  const show=!pane.hidden&&!focused()&&$('today').hidden&&$('pomo').hidden&&!isShelf()&&!document.body.classList.contains('dual')
  document.body.classList.toggle('sideCompare',show&&state.axis==='side')
  document.body.classList.toggle('stackCompare',show&&state.axis==='stack')
 }
 function dismiss(){
  seq++;resource?.dispose?.();resource=null;state.compare=null;pane.hidden=true;view.replaceChildren();layout();save()
 }
 async function compare(type,id){
  if(!['note','book'].includes(type))return
  const k=value(type,id),obj=item(k)
  if(!obj)return
  studio.close()
  if(!current&&$('reader').hidden)return alert('请先打开一篇笔记或资料。')
  if(!$('today').hidden||isShelf()||!$('pomo').hidden)$('notesMode').click()
  if(focused())setFocusMode(false)
  if(document.body.classList.contains('dual'))$('split').click()
  const token=++seq
  resource?.dispose?.();resource=null
  const old=state.compare
  state.compare=old?.key===k?old:{key:k,page:1,y:0}
  const config=state.compare
  save();pane.hidden=false;layout()
  const header=pane.querySelector('header')
  header.replaceChildren()
  const h=element(header,'strong',label(k));h.title=label(k)
  const flip=button(header,state.axis==='side'?'上下':'左右',()=>{
   state.axis=state.axis==='side'?'stack':'side';layout();save()
   flip.textContent=state.axis==='side'?'上下':'左右'
  })
  button(header,'切换到主区',()=>{dismiss();add(type,id)})
  button(header,'×',dismiss).title='关闭对照栏'
  view.onscroll=null;view.replaceChildren()
  try{
   if(type==='note'){
    const text=element(view,'div','','referenceNote')
    // Keep user Markdown inert in the secondary view.
    for(const line of obj.body.split('\n')){
     const part=element(text,/^#{1,6} /.test(line)?'h3':line.startsWith('>')?'blockquote':'div',line.replace(/^(#{1,6} |> ?)/,'')||' ')
     if(line.startsWith('- '))part.className='bullet'
    }
   }else{
    view.textContent='正在载入…'
    const doc=await loadDoc(obj)
    if(token!==seq){doc.dispose?.();return}
    resource=doc;view.replaceChildren()
    if(doc.image)element(view,'img').src=doc.image
    else{
     const controls=element(view,'div','','refPager'),sheet=element(view,'div','','refSheet')
     let render=0
     const prev=button(controls,'‹',()=>turnTo(config.page-1))
     const input=element(controls,'input');input.type='number';input.min=1;input.max=doc.count
     element(controls,'span','/ '+doc.count)
     const next=button(controls,'›',()=>turnTo(config.page+1))
     input.onchange=()=>turnTo(+input.value)
     async function turnTo(page,first=false){
      const ticket=++render
      config.page=Math.max(1,Math.min(doc.count,Math.floor(page)||1));input.value=config.page
      prev.disabled=config.page===1;next.disabled=config.page===doc.count
      if(!first){view.scrollTop=0;config.y=0}
      save()
      try{
       if(doc.pdf){
        const p=await doc.file.getPage(config.page),scale=Math.min(2100/Math.max(p.view[2],p.view[3]),view.clientWidth*devicePixelRatio*1.4/p.getViewport({scale:1}).width)
        const viewport=p.getViewport({scale:Math.max(.1,scale)})
        const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height
        await p.render({viewport,canvasContext:c.getContext('2d')}).promise
        if(ticket===render)sheet.replaceChildren(c)
       }else{
        const text=await doc.text(config.page)
        if(ticket===render)sheet.textContent=text
       }
      }catch(e){if(ticket===render)sheet.textContent=e.message}
     }
     await turnTo(config.page,true)
    }
   }
   if(token!==seq)return
   view.scrollTop=config.y||0
   view.onscroll=()=>{config.y=view.scrollTop}
  }catch(e){if(token===seq)view.textContent=e.message}
 }
 function page(ui){
  const {head,btn,panel,line,el}=ui
  const top=head('标签页与分屏','固定常用内容，拖动标签排序，右键管理。对照栏只读，可切换到主区编辑或摘录。')
  btn(top,'加入当前页',()=>{add(...here().split(':'),false);ui.close()})
  if(state.compare)btn(top,'关闭对照栏',dismiss)
  const quick=line(panel)
  for(const [key,name] of [['home','主页'],['planner','计划'],['shelf','藏书室'],['clock','番茄钟']])btn(quick,name,()=>add(key))
  btn(quick,'恢复关闭',reopen).disabled=!state.closed.length
  const input=el(panel,'input');input.placeholder='搜索笔记或书名';input.className='suiteSearch'
  const list=el(panel,'div')
  input.oninput=()=>{
   list.replaceChildren()
   const q=input.value.toLowerCase()
   for(const type of ['note','book']){
    let total=0
    for(const obj of type==='note'?[...db.notes].sort((a,b)=>b.time-a.time):books){
     const key=value(type,obj.id),title=type==='note'?noteLabel(obj):bookLabel(obj)
     if(!title.toLowerCase().includes(q))continue
     const row=line(list);el(row,'small',type==='note'?'笔记':obj.ext.toUpperCase())
     el(row,'strong',title).title=title
     btn(row,'新标签',()=>add(type,obj.id))
     const compareBtn=btn(row,'对照',()=>compare(type,obj.id))
     compareBtn.title='在只读对照栏打开'
     if(++total>=30)break
    }
   }
  }
  input.oninput()
 }
 function reopen(){const k=state.closed.shift();if(k)add(...k.split(':'))}
 window.addEventListener('keydown',e=>{
  if(!e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return
  const i=state.tabs.findIndex(x=>x.key===here()),n=state.tabs.length
  if(e.code==='KeyT')e.shiftKey?reopen():studio.open('tabs')
  else if(e.key==='Tab'&&n)activate(state.tabs[(i+(e.shiftKey?-1:1)+n)%n].key)
  else if(e.code==='KeyW'&&i>=0&&!state.tabs[i].pin)remove(state.tabs[i])
  else return
  e.preventDefault();e.stopImmediatePropagation()
 },true)
 const observer=new MutationObserver(()=>{
  sync();layout()
  if(state.pending&&$('today').hidden&&$('pomo').hidden&&!isShelf()){
   const k=state.pending;delete state.pending;compare(...k.split(':'))
  }
 })
 for(const node of [document.body,$('today'),$('pomo'),$('planner')])observer.observe(node,{attributes:true,attributeFilter:[node===document.body?'class':'hidden']})
 window.addEventListener('pointerdown',e=>{if(e.target.closest('#rail,#tree,#deskTabs'))remember()},true)
 window.addEventListener('pagehide',save)
 async function resume(){
  if(!db||!prefs)return
  await scanTask;sync()
  if($('today').hidden&&state.active&&state.tabs.some(t=>t.key===state.active)&&!['home:','planner:'].includes(state.active))await activate(state.active)
  if(state.compare){
   const k=state.compare.key
   if($('today').hidden)await compare(...k.split(':'))
   else if(current)state.pending=k
  }
 }
 return {sync,remember,add,compare,page,resume,layout,dismiss}
})()
