(async()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const finish=data=>chrome.webview.postMessage({id:0,action:'done',data})
 const assert=(x,msg)=>{if(!x)throw Error(msg)}
 async function checkMotionLifetime(){
  const original=draftLook,focus=document.activeElement
  const box=document.createElement('div'),a=document.createElement('button'),b=document.createElement('div')
  box.style.cssText='position:fixed;left:-500px;top:0'
  a.style.cssText='opacity:.8;transition:none'
  const style=a.style.cssText
  box.append(a,b);document.body.append(box)
  const fade=(node,to=1)=>pageMotion.transition('test',node,'fade',{opacity:1-to},{opacity:to},{duration:10000})
  try{
   previewLook({...original,motion:'full'})
   if(document.hidden||reduceMotion.matches){
    fade(a);assert(!a.getAnimations().length,'inactive transition')
    return
   }
   a.focus({preventScroll:true})
   let clicks=0,stop
   a.onclick=()=>{clicks++;stop=fade(a)}
   a.click()
   const first=a.getAnimations()[0],late=first.onfinish
   first.pause();first.currentTime=4000
   const midway=+getComputedStyle(a).opacity
   const other=fade(b)
   const scale=pageMotion.transition('test',a,'scale',{scale:'.8'},{scale:'1'},{duration:10000})
   const reverse=fade(a,0)
   stop();stop();late()
   assert(midway>.39&&midway<.41&&Math.abs(+getComputedStyle(a).opacity-midway)<.01,'reverse from current pose')
   assert(first.playState==='idle'&&a.getAnimations().length===2&&b.getAnimations().length===1,'ownership isolation')
   reverse();reverse()
   assert(a.getAnimations().length===1&&getComputedStyle(a).opacity==='0.8','release one group')
   scale();other()
   assert(clicks===1&&document.activeElement===a&&a.style.cssText===style,'motion preserves action focus style')
   fade(b);const removed=b.getAnimations()[0]
   b.remove();await Promise.resolve()
   assert(removed.playState==='idle','detached motion')
   fade(a);const hidden=a.getAnimations()[0]
   box.hidden=true;await Promise.resolve()
   assert(hidden.playState==='idle','hidden ancestor')
   box.hidden=false
   fade(a);window.dispatchEvent(new Event('blur'))
   assert(!a.getAnimations().length,'blur cleanup')
   fade(a);document.dispatchEvent(new Event('visibilitychange'))
   assert(!a.getAnimations().length,'visibility cleanup')
   fade(a);previewLook({...original,motion:'off'});fade(a)
   assert(!a.getAnimations().length,'off cleanup')
  }finally{
   pageMotion.reset();pageMotion.reset()
   box.remove();previewLook(original);focus?.focus({preventScroll:true})
  }
 }
 function checkMotionTokens(){
  const original=draftLook,stored=localStorage.getItem('anote.look')
  const probe=document.createElement('div')
  probe.style.cssText='position:fixed;visibility:hidden;transition:opacity var(--motion-feedback),color var(--motion-space);padding:var(--motion-lift) var(--motion-depth)'
  document.body.append(probe)
  function check(level){
   const t=pageMotion.tokens(),css=getComputedStyle(probe)
   const expected={
    full:[120,480,4,16,'cubic-bezier(.24,.62,.22,1)'],
    soft:[90,160,0,0,'ease-out'],
    off:[0,0,0,0,'linear']
   }[level]
   assert(t.level===level&&JSON.stringify([t.feedback,t.space,t.lift,t.depth,t.easing])===JSON.stringify(expected),'motion tokens '+level)
   assert(css.transitionDuration===t.feedback/1000+'s, '+t.space/1000+'s','motion durations '+level)
   assert(css.paddingTop===t.lift+'px'&&css.paddingRight===t.depth+'px','motion distances '+level)
   const timing=level==='full'?'cubic-bezier(0.24, 0.62, 0.22, 1)':t.easing
   assert(css.transitionTimingFunction===timing+', '+timing,'motion easing '+level)
  }
  function system(matches){
   Object.defineProperty(reduceMotion,'matches',{configurable:true,value:matches})
   reduceMotion.dispatchEvent(new Event('change'))
  }
  try{
   check(motionLevel())
   system(false)
   for(const motion of ['full','soft','off']){
    previewLook({...original,motion})
    check(motion)
    system(true)
    check('off')
    assert(draftLook.motion===motion&&$('motion').value===motion,'motion preference')
    system(false)
    check(motion)
   }
  }finally{
   delete reduceMotion.matches
   previewLook(original)
   probe.remove()
  }
  assert(localStorage.getItem('anote.look')===stored,'motion storage')
 }
 try{
  for(let j=0;j<100&&!document.querySelector('#place')&&document.querySelector('#empty').hidden;j++)await wait(80)
  if(motionLevel()==='full'){
   for(let j=0;j<120&&$('launch')&&!$('launch').classList.contains('ready');j++)await wait(15)
   assert($('launch')?.querySelector('mask'),'launch mask')
   const bg=$('sceneImage')
   const started=performance.now()
   for(const [phase,ms] of [['symbol',0],['identity',745],['unfold',1200]]){
    await wait(Math.max(0,ms-performance.now()+started))
    await request('display',{[phase+'Shot']:true,data:phase})
   }
   await window.launchDone
   assert(!$('launch')&&bg===$('sceneImage')&&(!$('today').dataset.scene||bg.naturalWidth),'launch continuity')
  }else await window.launchDone
  assert(!$('launch')&&!document.documentElement.hasAttribute('data-launch'),'launch released')
  const fixture=localStorage.getItem('launchCheck')
  if(fixture){
   assert(savedLook.scheme==='night'&&($('today').dataset.scene||'plain')===(fixture==='night'?'night':'plain'),'launch fixture '+fixture)
   await request('display',{dayDesk:true,data:fixture})
   if(fixture==='night'){
    localStorage.setItem('launchCheck','plain')
    localStorage.setItem('anote.dashboard',JSON.stringify({scene:'plain'}))
   }else if(fixture==='plain'){
    localStorage.setItem('launchCheck','off')
    localStorage.setItem('anote.look',JSON.stringify({scheme:'night',motion:'off'}))
   }else assert(motionLevel()==='off','disabled launch')
   return finish('PASS '+fixture)
  }
  assert(window.Vditor,'no Vditor')
  checkMotionTokens()
  await checkMotionLifetime()
  assert(!$('today').hidden&&$('totals').children.length===4,'home startup')
  $('notesMode').click()
  if(!current&&!$('empty').hidden){
   $('start').click()
   assert(current.folders.length===0,'default category')
   $('place').click();$('addHere').click()
   $('name').value='新建分类';$('submit').click()
   $('options').querySelector('input[value="随笔"]').click()
   $('apply').click()
   localStorage.setItem('launchCheck','night')
   localStorage.setItem('anote.look',JSON.stringify({scheme:'night'}))
   $('title').value='第一篇';$('title').dispatchEvent(new Event('input'))
   editor.setValue('关闭前最后一行')
   $('exit').click()
   return
  }
  assert(current,'no note '+$('status').textContent)
  if(localStorage.restoreOwner&&localStorage.manualQuoteId){
   await scanTask
   const n=db.notes.find(x=>x.id===localStorage.manualQuoteId)
   assert(n?.body.includes('空白页手动摘录'),'manual text after restart')
   openNote(n)
   const link=n.links.find(l=>l.quote==='空白页手动摘录')
   assert(link?.page===5&&record(byId.get(link.id)).marks.includes(2),'manual page and bookmark persisted')
   await scan(byId.get(link.id).sourceId)
   for(let j=0;j<50&&!$('clips').querySelector('.origin[title*="第 5 页"]');j++)await wait(40)
   await $('clips').querySelector('.origin[title*="第 5 页"]').onclick()
   assert(readingPage===5&&active.id===link.id&&loaded?.pdf,'manual quote reopen')
   return finish('PASS manual restart')
  }
  if(current.title==='重启验证'){
   assert(db.notes.some(n=>n.kind==='question'&&n.stage==='已解决')&&db.notes.some(n=>n.kind==='daily'&&n.dayKey)&&db.notes.some(n=>n.kind==='idea'),'knowledge restore')
   assert(current.folders.length===0&&db.folders.length===0&&current.body.includes('中文正文'),'reload')
   assert(current.body.includes('assets/')&&current.body.includes('测试摘录'),'restored attachments')
   assert(current.body.includes('第 1–2 页')&&editorRoot().querySelectorAll('blockquote').length===3,'restored quotes '+current.body)
   if(current.links?.length){
    $('homeMode').click()
    assert($('tasks').textContent.includes('整理今天的阅读笔记'),'dashboard persistence')
    $('plannerMode').click()
    assert($('sessions').textContent.includes('复习信号与系统')&&$('projectTree').textContent.includes('数学基础'),'planner restart')
    $('notesMode').click()
    assert(savedLook.motion==='soft'&&savedLook.scheme==='mist'&&savedLook.splitScheme==='night'&&savedLook.roomScheme==='walnut','persisted palettes')
    if(localStorage.restoreOwner){
     await scanTask
     assert(prefs.origins.every(s=>s.paused)&&!prefs.enabled&&prefs.vaultId===localStorage.restoreOwner,'portable isolation')
     assert(books.some(b=>b.id===current.links[0].id&&b.state==='pending'),'stable reference')
     assert(prefs.shelves[0].manual&&db.books[current.links[0].id].page===2&&db.trash.length,'portable metadata')
     assert((await request('history',{note:current.id})).length,'portable history')
     const range=current.links.find(l=>l.page===1&&l.endPage===2)
     const id=range.id
     await scan(byId.get(id).sourceId)
     const pdf=byId.get(id)
     assert(pdf.state==='ok'&&!pdf.changed,'restored source refresh')
     await readBook(pdf,2,true)
     assert(readingPage===2&&loaded?.pdf,'restored PDF')
     $('bookmark').click();$('lookupList').firstChild.click()
     await turn(3)
     $('bookmark').click()
     const mark=Array.from($('lookupList').children).find(b=>b.textContent.startsWith('第 2 页'))
     assert(mark,'page 2 bookmark')
     mark.click()
     for(let j=0;j<50&&readingPage!==2;j++)await wait(40)
     assert(readingPage===2&&$('paper').querySelector('[data-page="2"] .textLayer').textContent.includes('Second'),'bookmark destination')
     await $('clips').querySelector('.origin[title*="1–2"]').onclick()
     assert(readingPage===1&&active.id===id,'restored excerpt destination')
     await turn(5)
     getSelection().removeAllRanges()
     await $('quote').onclick()
     assert($('excerpt').open&&$('ocrName').textContent.includes('手动输入')&&document.activeElement===$('excerptText'),'blank PDF manual fallback '+$('caption').textContent)
     $('excerptText').value='空白页手动摘录'
     $('excerptConfirm').click()
     Array.from($('targets').children).find(b=>b.textContent.startsWith('当前')).click()
     await wait(300)
     assert(await flush(),'manual save')
     localStorage.manualQuoteId=current.id
     return finish('PASS portable')
    }
    assert($('pomoMode').dataset.phase==='paused'&&$('pomoCard').offsetWidth,'timer restored')
    await scanTask
    assert(prefs.shelves[0]?.manual&&prefs.shelves[0]?.title==='示例书架'&&Object.values(db.books).some(b=>b.spine==='DDIA'&&b.source==='测试来源'&&b.coverAsset?.startsWith('assets/')),'saved shelf and titles')
    assert(current.links[2].endPage===2&&current.links[2].page===1,'restored range')
    assert(current.links[0].page===2&&db.books[current.links[0].id].page===2,'retained links and reading position')
   }
   finish('PASS restart')
   return
  }
  assert(current.folders[0]==='旧分类','legacy')
  const frame=await request('frame')
  assert(frame.integrated&&!$('windowButtons').hidden,'missing frame')
  await wait(180)
  const startWidth=innerWidth
  $('maximize').click();await wait(220)
  assert((await request('frame')).maximized&&$('maximize').title==='还原','maximize')
  $('maximize').click();await wait(220)
  const restored=await request('frame')
  for(let i=0;i<30&&Math.abs(innerWidth-startWidth)>=3;i++)await wait(50)
  assert(!restored.maximized&&Math.abs(innerWidth-startWidth)<3,'restore '+startWidth+' -> '+innerWidth)
  $('folder').click();$('name').value='读书';$('submit').click()
  manage('读书');$('child').click();$('name').value='哲学';$('submit').click()
  choose('旧分类')
  $('place').click()
  $('options').querySelector('input[value="读书/哲学"]').click()
  $('apply').click()
  manage('读书');$('rename').click();$('name').value='阅读';$('submit').click()
  assert(current.folders.includes('阅读/哲学')&&current.folders.length===2,'assign')
  const original=current
  choose('阅读/哲学')
  $('create').click()
  const draft=current
  assert(!db.notes.includes(draft),'empty draft isolated')
  edit({body:'  '});assert(!db.notes.includes(draft),'whitespace draft isolated')
  edit({title:'待整理笔记'})
  assert(db.notes.includes(draft),'draft promotion')
  openNote(original)
  const other=()=>$('tree').querySelector('[data-id="'+draft.id+'"]')
  function menuAction(label){
   other().dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:120,clientY:180}))
   assert(!$('context').hidden,'note context')
   Array.from($('context').children).find(btn=>btn.textContent===label).click()
  }
  assert(other().offsetHeight<=32,'compact row')
  menuAction('重命名')
  $('noteName').value='阅读的意义';$('renameForm').requestSubmit()
  assert(draft.title==='阅读的意义'&&current===original,'rename without opening')
  menuAction('调整分类')
  $('options').querySelector('input[value="旧分类"]').click();$('apply').click()
  assert(draft.folders.length===2&&current===original,'multi category without opening')
  $('fold').click()
  assert(!other(),'fold')
  $('fold').click()
  $('menu').click()
  assert(!$('sidebar').offsetWidth,'collapse sidebar')
  $('menu').click()
  const otherRect=other().getBoundingClientRect()
  const rightClick={button:'right',x:otherRect.left+75,y:otherRect.top+12,clickCount:1}
  for(const type of ['mousePressed','mouseReleased'])await request('pointer',{event:{type,...rightClick}})
  await wait(170)
  assert(!$('context').hidden,'native right-click')
  await request('display',{sidebar:true,data:'menu'})
  $('context').lastChild.click()
  $('confirmBox').close()
  assert(db.notes.includes(draft),'cancel deletion')
  menuAction('删除笔记');$('accept').click()
  assert(current===original&&!db.notes.includes(draft),'delete from sidebar')
  choose('阅读');assert(matches().length===1,'recursive filter')
  $('title').value='阅读与思考';$('title').dispatchEvent(new Event('input'))
  const showMenu=target=>target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:560,clientY:185}))
  const action=(name,id='context')=>{
   const btn=[...$(id).querySelectorAll('button')].find(x=>x.getAttribute('aria-label')===name)
   assert(btn&&!btn.disabled,'missing action '+name)
   btn.click()
  }
  editor.setValue('信号与系统\n\n| 概念 | 定义 |\n| --- | :---: |\n| **信号** | 信息 |\n| 系统 | 输出 |\n\n结尾',true)
  await wait(300)
  const table=()=>editorRoot().querySelector('table')
  const cellAt=(r,c)=>table().rows[r].cells[c]
  const invoke=(r,c,label)=>{showMenu(cellAt(r,c));action(label)}
  const para=editorRoot().querySelector('p')
  focusCell(para);showMenu(para);action('段落设置')
  await wait(130)
  await request('display',{menu:true,data:'paragraph'})
  action('2 级标题','submenu')
  await wait(250)
  assert(editor.getValue().includes('## 信号与系统'),'heading '+editor.getValue())
  const mouseClick=async(node,button='left')=>{
   const rect=node.getBoundingClientRect()
   const pos={x:rect.left+rect.width/2,y:rect.top+rect.height/2}
   await request('pointer',{event:{type:'mouseMoved',...pos}})
   for(const type of ['mousePressed','mouseReleased'])await request('pointer',{event:{type,...pos,button,clickCount:1}})
   await wait(70)
  }
  await mouseClick(cellAt(1,0),'right')
  assert(!$('context').hidden&&cellAt(1,0).classList.contains('menuCell'),'native cell targeting')
  await request('display',{table:true,data:'table'})
  await mouseClick($('context').querySelector('[aria-label="在下方插入行"]'))
  assert(table().rows.length===4&&cellAt(2,0).contains(getSelection().anchorNode),'add row')
  invoke(2,1,'在左侧插入列')
  assert(table().rows[0].cells.length===3&&cellAt(3,2).textContent.includes('输出'),'add column')
  invoke(2,1,'删除当前列');invoke(2,0,'删除当前行')
  assert(editor.getValue().includes('**信号**')&&table().rows.length===3&&table().rows[0].cells.length===2,'preserve table '+editor.getValue())
  invoke(0,0,'在上方插入行')
  assert(cellAt(1,0).textContent.includes('概念'),'demote header')
  invoke(0,0,'删除当前行')
  assert(cellAt(0,0).textContent.includes('概念'),'promote header')
  focusCell(cellAt(2,1))
  editorRoot().dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}))
  assert(table().rows.length===4&&cellAt(3,0).contains(getSelection().anchorNode),'tab add')
  assert(await flush(),'save table')
  editor.setValue(current.body,true);await wait(300)
  assert(table().rows.length===4,'table roundtrip '+current.body)
  const keyTable=(key,ctrlKey=false)=>editorRoot().dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey,bubbles:true,cancelable:true}))
  focusCell(cellAt(3,1));keyTable('Enter')
  assert(table().rows.length===5&&cellAt(4,1).contains(getSelection().anchorNode),'enter extends table')
  keyTable('ArrowDown')
  assert(!table().contains(getSelection().anchorNode),'exit table')
  tableTools.select(cellAt(3,0),'row',4)
  keyTable('Delete')
  assert(table().rows.length===3,'multiple row delete')
  tableTools.select(cellAt(1,0),'all')
  const gridCommand=label=>[...document.querySelectorAll('.gridBar button')].find(b=>b.textContent===label).click()
  gridCommand('表居中')
  assert(current.tableLayout[0].align==='center','table alignment')
  focusCell(cellAt(2,1));keyTable('Enter',true);document.execCommand('insertText',false,'续行')
  await wait(160)
  assert(table()&&editor.getValue().includes('<br'),'table break '+editor.getValue())
  const sendMouse=(type,x,y)=>request('pointer',{event:{type,x,y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})}})
  const hoverTable=async()=>{
   const r=cellAt(1,0).getBoundingClientRect()
   await sendMouse('mouseMoved',r.left+20,r.top+12)
   await wait(50)
   return r
  }
  const dragGrid=async(x,y,dx,dy)=>{
   await sendMouse('mouseMoved',x,y)
   await sendMouse('mousePressed',x,y)
   await request('pointer',{event:{type:'mouseMoved',buttons:1,button:'left',x:x+dx,y:y+dy}})
   await sendMouse('mouseReleased',x+dx,y+dy)
   await wait(90)
  }
  const initialCell=await hoverTable()
  await dragGrid(initialCell.right-1,initialCell.top+10,80,0)
  const wider=await hoverTable()
  assert(wider.width>initialCell.width+50,'drag column '+wider.width+' '+initialCell.width)
  await dragGrid(wider.left+10,wider.bottom-1,0,44)
  assert((await hoverTable()).height>wider.height+30,'drag row')
  const gripFor=s=>document.querySelector('.gridHandle[title^="'+s+'"]')
  const edgeBtn=gripFor('底部加行'),edgeRect=edgeBtn.getBoundingClientRect()
  const edgeTarget=document.elementFromPoint(edgeRect.left+10,edgeRect.top+10)
  const preRows=table().rows.length
  await mouseClick(edgeBtn)
  assert(table().rows.length===preRows+1,'edge insertion '+preRows+' '+table().rows.length+' '+JSON.stringify(edgeRect)+' '+edgeTarget?.outerHTML.slice(0,120))
  await hoverTable()
  const gh=gripFor('选择行').getBoundingClientRect()
  await dragGrid(gh.x+10,gh.y+10,0,cellAt(1,0).offsetHeight)
  assert(document.querySelectorAll('.gridPicked').length===4,'drag selects two rows')
  keyTable('Escape')
  await hoverTable()
  await mouseClick(gripFor('单击选整表'))
  assert(document.querySelectorAll('.gridPicked').length===table().rows.length*2,'grip select all')
  gridCommand('字居中')
  assert(cellAt(1,0).getAttribute('align')==='center','text align')
  await flush();editor.setValue(current.body,true);await wait(250)
  assert(cellAt(2,1).textContent.includes('续行')&&cellAt(2,1).textContent.includes('输出')&&current.body.includes('<br'),'multiline cell roundtrip '+current.body)
  assert(cellAt(1,0).offsetWidth>initialCell.width+50&&cellAt(1,0).offsetHeight>wider.height+30,'size roundtrip')
  await hoverTable()
  const moveBox=gripFor('单击选整表').getBoundingClientRect()
  const destBox=editorRoot().lastElementChild.getBoundingClientRect()
  await dragGrid(moveBox.left+10,moveBox.top+10,50,destBox.bottom-moveBox.top-12)
  assert(editor.getValue().indexOf('结尾')<editor.getValue().indexOf('输出'),'move table '+editor.getValue())
  invoke(1,0,'删除整个表格');$('accept').click()
  assert(!table()&&current.body.includes('结尾'),'delete table '+current.body)
  $('formatDock').querySelector('[data-type="undo"]').click()
  assert(table()&&editor.getValue().includes('输出'),'undo table '+editor.getValue())
  editor.setValue('插入位置',true);await wait(300)
  const p=editorRoot().querySelector('p')
  focusCell(p);showMenu(p);action('插入');action('表格','submenu');await wait(300)
  assert(table()&&editor.getValue().includes('插入位置'),'insert table '+editor.getValue())
  editor.setValue('这里需要加粗',true);await wait(300)
  const selectedText=editorRoot().querySelector('p')
  editorRoot().focus()
  selectContents(selectedText.firstChild)
  const rightRange=getSelection().getRangeAt(0).getBoundingClientRect()
  for(const type of ['mousePressed','mouseReleased'])await request('pointer',{event:{type,button:'right',x:rightRange.x+8,y:rightRange.y+6,clickCount:1}})
  await wait(250)
  await mouseClick($('context').querySelector('[aria-label="文本格式"]'))
  await mouseClick($('submenu').querySelector('[aria-label="加粗"]'))
  assert(editor.getValue().includes('**这里需要加粗**'),'selection format '+editor.getValue())
  const field=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('input'))}
  const longTitle='在图像与文字之间寻找线索，读到第二遍才留意的那些细节。'.repeat(3)
  field('title',longTitle)
  assert($('title').offsetHeight>62&&$('crumb').textContent===longTitle,'long note title')
  field('title','阅读与思考')
  editor.setValue('## 第一节\n\n用鼠标选中这段话\n\n'+'这是段落。\n\n'.repeat(22)+'## 第二节\n\n下半部分\n\n### 尾声\n\n收尾。',true)
  capture();await wait(320)
  assert($('sections').children.length===3&&!$('outline').hidden&&$('wordCount').textContent.includes('字'),'note outline')
  await mouseClick($('sections').lastElementChild)
  await wait(850)
  assert($('writing').scrollTop>200&&$('sections').lastChild.hasAttribute('aria-current'),'outline jump')
  await mouseClick($('sections').firstChild);await wait(850)
  await mouseClick($('focusWrite'))
  assert(document.body.classList.contains('focus')&&$('writing').offsetWidth===innerWidth,'focus write width '+$('writing').offsetWidth)
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
  assert(!document.body.classList.contains('focus')&&!$('outline').hidden,'focus restore')
  await wait(180)
  const sentence=editorRoot().querySelector('p')
  const hitRange=new Range();hitRange.selectNodeContents(sentence)
  const box=hitRange.getBoundingClientRect()
  const dragText=async()=>{
   const y=box.top+box.height/2
   await request('pointer',{event:{type:'mousePressed',button:'left',buttons:1,x:box.left+1,y,clickCount:1}})
   for(let step=1;step<=8;step++)await request('pointer',{event:{type:'mouseMoved',button:'left',buttons:1,x:box.left+(box.width-1)*step/8,y}})
   await request('pointer',{event:{type:'mouseReleased',button:'left',buttons:0,x:box.right-1,y,clickCount:1}})
   await wait(250)
  }
  await dragText()
  assert(!$('selectionTools').hidden,'toolbar missing '+getSelection().toString())
  await mouseClick($('selectionTools').lastChild)
  assert($('quoteDialog').open&&$('quoteBody').value.includes('鼠标选中'),'selection quote')
  $('quoteDialog').querySelector('[data-close]').click()
  await dragText()
  await mouseClick($('selectionTools').firstChild)
  assert(editor.getValue().includes('**用鼠标选中这段话**'),'selection bold '+editor.getValue().slice(0,60))
  await flush()
  const desktopRequest=request
  request=(action,args)=>action==='save'?Promise.reject(new Error('空间不足')):desktopRequest(action,args)
  field('title','保存失败后重试')
  await flush()
  request=desktopRequest
  assert(!$('retry').hidden&&$('status').classList.contains('error')&&current.title==='保存失败后重试','save error')
  await $('retry').onclick()
  assert($('retry').hidden&&current.title==='保存失败后重试'&&!dirty,'save retry')
  field('title','阅读与思考')
  $('writing').scrollTop=0
  const manual=()=>editorRoot().querySelector('blockquote')
  editor.setValue('上文\n\n下文',true);await wait(320)
  await mouseClick(editorRoot().querySelector('p'),'right')
  action('新建引用块')
  assert($('quoteDialog').open&&$('quoteSave').disabled&&!$('quoteBody').value,'empty manual quote')
  field('quoteBody','一段**手写**摘录。\n\n第二段也在同一个块里。')
  field('quoteSource','《随笔》 · 春天')
  await wait(100)
  await request('display',{manual:true,data:'manual'})
  $('quoteSave').click();await wait(150)
  assert(manual()?.previousElementSibling.textContent==='上文'&&manual().nextElementSibling.textContent==='下文','manual position '+editorRoot().innerHTML)
  assert(manual().querySelector('.quoteSource')&&current.body.includes('**手写**')&&current.body.includes('— 《随笔》 · 春天'),'manual source '+current.body)
  editor.setValue(current.body,true);await wait(300)
  await mouseClick(manual().querySelector('p'),'right')
  action('编辑摘录')
  assert($('quoteSource').value==='《随笔》 · 春天'&&$('quoteBody').value==='一段**手写**摘录。\n\n第二段也在同一个块里。','edit quote '+JSON.stringify([$('quoteBody').value,$('quoteSource').value]))
  field('quoteBody','校对后的文本')
  field('quoteSource','')
  $('quoteSave').click();await wait(150)
  assert(manual().textContent.includes('校对后')&&!current.body.includes('春天')&&editorRoot().querySelectorAll('blockquote').length===1,'edit in place '+current.body)
  $('formatDock').querySelector('[data-type="undo"]').click()
  assert(editor.getValue().includes('**手写**')&&editor.getValue().includes('春天'),'undo quote '+editor.getValue())
  editor.setValue('选中后带入',true);await wait(320)
  const originalText=editorRoot().querySelector('p')
  editorRoot().focus();selectContents(originalText.firstChild)
  showMenu(originalText);action('新建引用块')
  assert($('quoteBody').value==='选中后带入','prefill '+$('quoteBody').value)
  $('quoteSave').click()
  assert(originalText.isConnected&&manual().textContent.includes('选中后带入'),'preserve selection '+editor.getValue())
  showMenu(manual());action('编辑摘录')
  field('quoteBody','取消这次修改')
  $('quoteDialog').querySelector('[data-close]').click()
  assert(!editor.getValue().includes('取消这次修改'),'cancel quote')
  editor.setValue('',true);await wait(300)
  focusCell(editorRoot());showMenu(editorRoot());action('新建引用块')
  field('quoteBody','第一段引用')
  $('quoteSave').click()
  assert(manual()?.textContent.includes('第一段引用'),'initial quote '+editor.getValue())
  editor.setValue('## 中文正文\n\n在阅读时记下一个问题，等下一次翻到这里，再看看自己的想法有没有改变。\n\n- 记下最初的想法\n- 补充例子和出处\n\n**随笔** · ANote 2026')
  await wait(350)
  const display=await request('display',{data:JSON.stringify({ratio:devicePixelRatio,width:innerWidth,height:innerHeight})})
  assert(display.awareness===2&&Math.abs(display.dpi/96-devicePixelRatio)<0.01,'DPI mismatch')
  $('formatBar').click()
  assert(document.querySelector('.vditor-toolbar__item svg use')?.getBBox().width>0,'toolbar icons missing')
  $('formatBar').click()
  await upload([new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='),x=>x.charCodeAt(0))],'照片.png',{type:'image/png'})])
  await wait(500)
  assert(await flush(),$('status').textContent)
  assert(current.body.includes('assets/')&&current.body.includes('中文正文'),current.body)
  assert(document.querySelector('#editor img')?.naturalWidth===1,'image load')
  await scanTask
  await configure('source');await scan()
  assert(books.length===3,'scan '+books.length)
  studio.open('origins')
  assert($('studioPanel').textContent.includes('迁移预览')&&$('studioPanel').textContent.includes('3 份资料'),'source manager')
  studio.close()
  const previousTheme=document.documentElement.dataset.theme
  const shortcut=key=>document.dispatchEvent(new KeyboardEvent('keydown',{key,code:key==='p'?'KeyP':'Digit'+key,ctrlKey:true,bubbles:true,cancelable:true}))
  shortcut('1')
  const previousWords=parseInt($('totals').children[1].lastChild.textContent)
  shortcut('2')
  $('title').dispatchEvent(new InputEvent('input',{inputType:'insertText',data:'学习',bubbles:true}))
  $('title').dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
  $('title').dispatchEvent(new InputEvent('input',{inputType:'insertCompositionText',data:'bi',isComposing:true,bubbles:true}))
  $('title').dispatchEvent(new CompositionEvent('compositionend',{data:'笔记',bubbles:true}))
  shortcut('1')
  assert(parseInt($('totals').children[1].lastChild.textContent)===previousWords+4,'original words and IME')
  shortcut('p')
  assert($('palette').open,'command palette')
  $('palette').close()
  $('arrange').click()
  $('modules').querySelector('button[aria-pressed]').click()
  $('saveDesk').click()
  assert($('resume').classList.contains('wide'),'module sizing')
  $('arrange').click()
  $('modules').querySelector('button[aria-pressed]').click()
  $('saveDesk').click()
  shortcut('4')
  assert(document.activeElement===$('addPlan').querySelector('input'),'task shortcut')
  $('addPlan').querySelector('input').value='整理今天的阅读笔记'
  $('addPlan').requestSubmit()
  $('tasks').querySelector('input').click()
  assert($('totals').textContent.includes('1 / 1'),'daily tasks')
  $('dayPrev').click()
  assert(!$('tasks').querySelector('input'),'historical day')
  $('dayNow').click()
  $('notesMode').click()
  $('pomoMode').click()
  $('pomoSound').click()
  await wait(100)
  await request('display',{clock:true,data:'clock'})
  field('pomoMinutes','0');field('pomoSeconds','1')
  $('pomoToggle').click();$('pomoBack').click()
  assert($('pomoCard').offsetWidth&&$('sidebar').classList.contains('pomoDocked'),'timer card')
  await wait(1150)
  assert($('pomoMode').dataset.phase==='done','timer complete')
  $('pomoPause').click()
  $('homeMode').click()
  assert($('totals').firstChild.textContent.includes('1 秒'),'focus recorded '+$('totals').innerText)
  $('notesMode').click()
  $('pomoMode').click()
  field('pomoMinutes','75');field('pomoSeconds','8')
  $('pomoToggle').click();$('pomoBack').click()
  assert($('pomoTime').textContent==='01:15:08','custom time')
  await wait(100)
  await request('display',{card:true,data:'card'})
  const dragTimer=async(id,dx,dy)=>{
   const r=$(id).getBoundingClientRect(),x=r.right-7,y=r.bottom-6
   for(const [type,buttons] of [['mousePressed',1],['mouseMoved',1],['mouseReleased',0]]){
    const start=type==='mousePressed'
    await request('pointer',{event:{type,button:'left',buttons,x:start?x:x+dx,y:start?y:y+dy,clickCount:1}})
   }
  }
  const initialCard=$('pomoCard').getBoundingClientRect()
  await dragTimer('pomoGrip',240,-130)
  assert($('pomoCard').offsetLeft>initialCard.left+200,'move floating timer')
  await dragTimer('pomoSize',60,20)
  assert($('pomoCard').offsetWidth>initialCard.width+40,'resize floating timer')
  const desktopState=await request('testClock',{preview:true})
  assert(desktopState.background&&!desktopState.foreground&&desktopState.taskbar&&desktopState.seconds>0,'desktop clock active')
  assert(!(await request('testClock',{hidden:true})).background&&$('pomoMode').dataset.phase==='running','hide without reset')
  await request('testClock',{hidden:false})
  for(const phase of ['paused','running']){
   await request('testClock',{press:true})
   for(let i=0;i<30&&$('pomoMode').dataset.phase!==phase;i++)await wait(30)
   assert($('pomoMode').dataset.phase===phase,'desktop toggle '+phase)
  }
  $('pomoPause').click()
  assert((await request('testClock')).background,'paused clock')
  $('pomoOpen').click();$('pomoDock').click();$('pomoBack').click()
  assert($('pomoMode').dataset.phase==='paused'&&$('pomoCard').offsetWidth===initialCard.width,'reset dock')
  $('pomoOpen').click();$('pomoReset').click();$('pomoBack').click()
  assert(!(await request('testClock')).background,'reset clock')
  $('appearance').click()
  const colors=new Set()
  for(const b of $('themes').children){
   b.click()
   assert(document.documentElement.dataset.theme===b.dataset.scheme,'theme '+b.dataset.scheme)
   colors.add(getComputedStyle($('typeSample')).backgroundColor)
  }
  assert(colors.size===8,'distinct themes')
  $('roomScheme').value='walnut';$('roomScheme').onchange()
  assert($('stacks').style.getPropertyValue('--wood')===palettes.walnut.railGround,'independent shelves')
  await wait(180)
  await request('display',{appearance:true,data:'appearance'})
  $('typeSize').value=21;$('typeSize').dispatchEvent(new Event('input'))
  assert(document.documentElement.dataset.theme==='night'&&getComputedStyle($('typeSample')).fontSize==='21px','live theme')
  $('look').querySelector('[data-close]').click()
  await wait(100)
  assert(!$('look').open&&document.documentElement.dataset.theme===previousTheme&&+$('typeSize').value===+savedLook.typeSize,'cancel preview')
  $('shelfMode').click()
  const stacksUI=$('stacks').shadowRoot,ui=s=>stacksUI.querySelector(s)
  await wait(340)
  assert(ui('.volume'),'physical rack')
  {
   const row=ui('#room .row'),scroll=ui('#room').scrollTop
   $('homeMode').click()
   $('shelfMode').click()
   assert(ui('#room .row')===row&&ui('#room').scrollTop===scroll,'unchanged room survives home')
   showBooks()
   assert(ui('#room .row')!==row,'explicit room refresh rebuilds rows')
   await wait(340)
  }
  {
   const width=()=>$('shelf').offsetWidth
   const original=width(),railWidth=$('rail').offsetWidth
   $('homeMode').click()
   assert(original>0&&$('shelf').inert&&width()===original,'home keeps shelf width')
   document.body.style.setProperty('--rail-width',(railWidth+8)+'px')
   assert(width()===original-8,'home tracks rail width')
   document.body.style.removeProperty('--rail-width')
   $('plannerMode').click()
   assert(!$('planner').hidden&&width()===original,'planner keeps shelf width')
   $('shelfMode').click()
   assert(!$('shelf').inert&&width()===original,'shelf width restored')
  }
  assert($('scope').textContent==='资料分类'&&/^\d+ 本$/.test(ui('.row small').textContent),'distinct shelf and category labels')
  $('addRoot').click()
  ui('.tree input[type=text]').value='示例书架'
  await ui('#form .primary').onclick()
  {
   const count=()=>parseInt(ui('.row small').textContent)
   const total=count()
   ui('.rackTools').click()
   ui('.pickFiles').open=true
   ui('.fileRows input').click()
   await ui('#form .primary').onclick()
   assert(count()===total-1&&prefs.shelves[0].exceptions.length===1,'exclude one book')
   ui('.rackTools').click()
   ui('.fileRows input').click()
   ui('.pickFiles input[type=checkbox]').click()
   await ui('#form .primary').onclick()
   assert(count()===total&&prefs.shelves[0].manual&&prefs.shelves[0].exceptions.length===total,'manual included')
  }
  ui('.row button').click()
  assert(document.body.classList.contains('collapsed')&&!ui('footer')&&!$('libraryTitle').offsetWidth,'immersive shelf')
  ui('#help').click();assert(ui('#form').open,'shelf guide');ui('#form').close()
  ui('#caption button:last-child').click()
  ui('#detail .line button:nth-child(2)').click()
  const fields=stacksUI.querySelectorAll('#form textarea,#form input')
  fields[0].value='Designing Data-Intensive Applications'
  fields[1].value='Reliable and Maintainable Systems'
  fields[2].value='Martin Kleppmann'
  fields[3].value='DDIA'
  fields[4].value='测试来源'
  const coverBox=ui('#form input[type=file]'),transfer=new DataTransfer()
  const coverArt=document.createElement('canvas')
  coverArt.width=72;coverArt.height=100
  coverArt.getContext('2d').fillRect(0,0,72,100)
  transfer.items.add(new File([await new Promise(r=>coverArt.toBlob(r))],'封面.png',{type:'image/png'}))
  coverBox.files=transfer.files
  assert(inferredLabel({name:'计算机网络 (Z-Library).pdf'})==='计算机网络','display title cleanup')
  ui('#form .primary').click()
  for(let i=0;i<100&&!ui('#detail').open;i++)await wait(30)
  assert(ui('#detail img')?.getAttribute('src').startsWith('assets/'),'custom cover')
  assert(ui('#detail').open&&ui('#caption h2').textContent.includes('Intensive'),'edit titles')
  ui('#detail').close();ui('#back').click()
  $('findBook').value='maintainable kleppmann';showBooks()
  assert(ui('.row small').textContent.startsWith('1 '),'author and subtitle search')
  ui('.row button').click()
  ui('#stage [aria-current]').click()
  await wait(570)
  assert(ui('#detail').open,'detail ready to read')
  ui('#detail .primary').click()
  assert(!$('reader').hidden&&!ui('#detail').open,'read without waiting for cover')
  const openingLayer=document.querySelector('.readingBinding')
  if(openingLayer){
   assert(openingLayer.inert&&motionLevel()==='full','reading cover decoration only')
   const board=openingLayer.shadowRoot.querySelector('.readingBoard')
   assert(board.getAnimations().length&&getComputedStyle(board).visibility==='visible','hinge ready with reader')
  }
  $('backShelf').click()
  assert(isShelf()&&!document.querySelector('.readingBinding'),'interrupt reading cover')
  ui('.row button').click()
  await wait(550)
  ui('#stage [aria-current]').dispatchEvent(new MouseEvent('click',{detail:2,bubbles:true}))
  assert(!$('reader').hidden&&!ui('#detail').open,'double click goes straight to reader')
  if(!document.hidden&&motionLevel()==='full')assert(document.querySelector('.readingBinding')?.inert,'double click opens cover')
  $('backShelf').click()
  assert(isShelf()&&!document.querySelector('.readingBinding'),'interrupt double click cover')
  ui('.row button').click()
  await wait(550)
  ui('#caption .primary').click()
  if(!document.hidden&&motionLevel()==='full')assert(document.querySelector('.readingBinding')?.inert,'caption opens cover')
  for(let i=0;i<60&&!loaded?.count;i++)await wait(60)
  assert(loaded?.count&&$('bookTitle').textContent.includes('Intensive'),'shelf to reader')
  await wait(300)
  const checkedBook=record(active)
  $('backShelf').click()
  assert(isShelf()&&ui('.row'),'return to shelf')
  Object.assign(checkedBook,{page:0,total:0,lastRead:0})
  tabs=[];drawTabs()
  $('findBook').value='';$('kind').selectedIndex=0;showBooks()
  for(let i=0;i<50&&!document.querySelector('.cover img')?.naturalWidth;i++)await wait(80)
  assert(document.querySelector('.cover img')?.naturalWidth>0,'visible PDF thumbnail')
  const originals=books
  const priorLayout=prefs.shelves,source=prefs.roots[0]
  const names=['Structure and Interpretation of Computer Programs','Designing Data-Intensive Applications','Introduction to Algorithms','An Introduction to Statistical Learning','The Art of Statistics','Operating Systems','The Visual Display of Quantitative Information','Database Systems','Clean Code','Thinking, Fast and Slow','Computer Networks','Artificial Intelligence','Code','Computer Architecture','Programming Pearls']
  books=Array.from({length:10000},(_,i)=>{
   const name=(i<32?names[i%names.length]:'信号与系统')+' '+i+'.pdf'
   return {id:((i+1)*71071).toString(16),name,ext:'pdf',relative:Math.floor(i/32)+'\\'+name,root:source,size:65000000}
  })
  prefs.shelves=Array.from({length:313},(_,i)=>({root:source,relative:i+'\\',title:i?'中英对照与专业教材 '+i:'英文原著'}))
  $('stats').textContent=books.length+' 份资料'
  studio.open('books')
  const archiveScope=$('studioPanel').querySelector('select')
  archiveScope.value='all';archiveScope.onchange()
  assert($('studioPanel').querySelectorAll('.archiveItem').length===32,'archive paging')
  studio.open('tabs')
  assert($('studioPanel').scrollWidth<=$('studioPanel').clientWidth,'long resource titles')
  studio.close()
  const sampleBook=books[7]
  db.books[sampleBook.id]={name:sampleBook.name,displayTitle:'Database Systems 7',author:'Lin Yu',subtitle:'Design, implementation and management',folders:[],marks:[],page:48,total:218}
  $('kind').selectedIndex=3;showBooks();await wait(1650)
  assert(stacksUI.querySelectorAll('.row').length===313&&stacksUI.querySelectorAll('.volume').length<200,'lazy stacks')
  {
   const cover=ui('.row .volume[aria-current]'),r=cover.getBoundingClientRect()
   const move=()=>cover.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:r.left+r.width*.75,clientY:r.top+r.height*.75}))
   const look=draftLook
   try{
    for(const motion of ['full','soft','off']){
     previewLook({...look,motion});move()
     assert(cover.classList.contains('lifted')===(motionLevel()==='full'),'rack hover '+motion)
     if(motionLevel()==='full')assert(cover.style.getPropertyValue('--tilt').endsWith('deg'),'rack tilt')
    }
    assert(!cover.style.getPropertyValue('--tilt'),'rack hover reset')
   }finally{previewLook(look)}
   const first=bookRects(true,true)
   const current=stacks.visibleVolumes().find(x=>x.node===cover)
   assert(first.get(current.id)?.node===cover,'rack layout identity')
   $('kind').selectedIndex=2;$('kind').onchange()
   assert(Array.from($('results').children).some(x=>x.dataset.layoutKey===current.id&&x.querySelector('.miniJacket')),'rack to list anchor')
   $('kind').selectedIndex=3;$('kind').onchange()
   await wait(650)
   assert(stacks.visibleVolumes().some(x=>x.id===current.id&&x.node.hasAttribute('aria-current')),'list to rack anchor')
   assert(stacksUI.querySelectorAll('.volume').length<200,'switch retains lazy racks')
   prefs.shelves.unshift({root:source,relative:'duplicate',manual:true,exceptions:[current.id],title:'重复收录'})
   showBooks();await wait(300)
   assert(bookRects(true,true).get(current.id)===null,'ambiguous rack origin')
   assert([...bookRects(true,false).values()].filter(item=>item?.id===current.id).length===2,'distinct rack origins')
   prefs.shelves.shift();showBooks();await wait(350)
   const switchTo=i=>{$('kind').selectedIndex=i;$('kind').onchange()}
   const originalWidth=innerWidth
   try{
    previewLook({...look,motion:'full'})
    for(const view of [0,1,2]){
     switchTo(view);await wait(550)
     const sourceRects=bookRects(false,true)
     const project=rackProjection($('results'))
     let mounted=[]
     const flip=pageMotion.flip
     pageMotion.flip=(...args)=>{
      mounted=[...args[4].values()].filter(Boolean)
      return flip(...args)
     }
     try{
      switchTo(3)
      for(let n=0;n<20&&!stacks.visibleVolumes().length;n++)await wait(15)
     }finally{pageMotion.flip=flip}
     if(document.hidden||motionLevel()==='off')mounted=stacks.visibleVolumes()
     assert(mounted.length>1,'mounted rack '+view)
     if(!document.hidden&&motionLevel()==='full'){
      const effects=mounted.map(({node})=>node.getAnimations().find(f=>f.effect.getKeyframes()[0].transform))
      assert(effects.every(f=>f?.effect.getTiming().duration===480),'rack duration '+view)
      const origin=project(mounted)
      for(const [id,{r}] of sourceRects){
       const projected=origin(id)
       if(projected&&r.top>150&&r.bottom<innerHeight-100)
        assert(Math.abs(projected.left-r.left)<2&&Math.abs(projected.top-r.top)<4,'layout projection '+view)
      }
      assert(mounted[0].clip.getAnimations().length,'rack clip released')
      assert(new Set(effects.map(f=>f.startTime)).size===1,'rack unified start '+view)
      assert(mounted.some(x=>!sourceRects.get(x.id)),'off-page books covered '+view)
     }
     const hit=ui('.row .volume[aria-current]'),name=hit.dataset.book
     hit.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}))
     hit.click()
     assert(ui('#stage [aria-current]').dataset.book===name,'interrupt selects expected book')
     ui('#back').click();await wait(100)
    }
    for(let n=0;n<4;n++){
     for(const view of [0,2,3,1,3])switchTo(view)
     for(const term of ['Network','no-such-book','']){
      $('findBook').value=term;$('findBook').oninput()
     }
    }
    switchTo(1);switchTo(3)
    sidebarVisible(false)
    await request('testWidth',{width:920});await wait(300)
    sidebarVisible(true)
    await request('testWidth',{width:originalWidth});await wait(600)
    assert(!ui('[inert]')&&!$('shelf').querySelector('[inert]')&&ui('.row [aria-current]'),'stress cleanup')
    assert(stacks.visibleVolumes().every(x=>!x.node.getAnimations().length),'stress settled')
   }finally{previewLook(look)}
  }
  await request('display',{stacks:true,data:'stacks'})
  ui('.row button').click();ui('#next').click();await wait(820)
  assert(ui('#number').textContent==='12 / 32','rack motion '+ui('#number').textContent)
  const selectedCover=()=>ui('#stage .volume[aria-current]')
  const centerCheck=()=>{
   const r=selectedCover().getBoundingClientRect(),box=ui('#stage').getBoundingClientRect()
   assert(Math.abs(r.left+r.width/2-box.left-box.width/2)<2,'stable book center')
   assert(ui('#caption .primary').getBoundingClientRect().bottom<box.bottom,'caption fits')
   assert(ui('#next').getBoundingClientRect().left>ui('#stage .track').getBoundingClientRect().right,'safe arrows')
  }
  centerCheck()
  const originalCover=selectedCover().dataset.book
  const detailDialog=ui('#detail')
  const closeDetail=()=>ui('#detail>button').click()
  const noFlight=()=>!ui('.bookFlight,.inDetail,.inTransit')
  selectedCover().click()
  assert(detailDialog.open&&detailDialog.contains(stacksUI.activeElement),'single book modal focus')
  if(!document.hidden&&motionLevel()==='full'){
   const cover=ui('.bookFlight')
   assert(cover?.inert&&getComputedStyle(cover).pointerEvents==='none'&&cover.querySelector('.leaves'),'decorative single binding')
  }
  closeDetail()
  assert(!detailDialog.open&&stacksUI.activeElement===selectedCover(),'single book immediate return')
  selectedCover().click();closeDetail()
  pageMotion.reset()
  assert(noFlight(),'single book interrupted cleanup')
  selectedCover().focus()
  selectedCover().dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}))
  showBooks()
  await wait(400)
  assert(detailDialog.open&&selectedCover().dataset.book===originalCover,'same book tap survives shelf refresh')
  closeDetail()
  showBooks()
  assert(stacksUI.activeElement===selectedCover()&&noFlight(),'same book focus survives shelf refresh')
  const widths=stacks.styleMenu()[0][2]
  const setWidth=async i=>{widths[i][2]();await wait(430);centerCheck();assert(originalCover===selectedCover().dataset.book,'width retained book')}
  await request('display',{stage:true,data:'stage'})
  await setWidth(0)
  await request('display',{fullShelf:true,data:'full'})
  selectedCover().click()
  await setWidth(3)
  closeDetail()
  assert(stacksUI.activeElement===selectedCover(),'same volume after remeasure')
  pageMotion.reset()
  assert(noFlight(),'remeasured binding cleanup')
  await request('display',{slimShelf:true,data:'slim'})
  await setWidth(2)
  ui('#back').click()
  assert(!document.body.classList.contains('collapsed'),'sidebar restored')
  const shelfWidth=innerWidth
  await request('testWidth',{width:920});await wait(300)
  stacks.pinSidebar()
  ui('.row button').click();await wait(550)
  assert(!document.body.classList.contains('collapsed')&&ui('#caption .primary').getBoundingClientRect().bottom<=innerHeight,'pinned shelf')
  assert(ui('#manage').getBoundingClientRect().right<=$('windowButtons').getBoundingClientRect().left,'shelf window controls')
  ui('#back').click();stacks.pinSidebar()
  await request('testWidth',{width:shelfWidth});await wait(320)
  delete db.books[sampleBook.id]
  prefs.shelves=priorLayout;$('kind').selectedIndex=0
  books=Array.from({length:10000},(_,i)=>({id:i.toString(16),name:'模拟资料'+i+'.pdf',ext:'pdf',relative:'模拟资料'+i+'.pdf',root:'测试',size:1234}))
  render()
  assert($('results').childElementCount===60,'10k pagination')
  showBooks(166)
  assert($('results').childElementCount===40,'last page')
  {
   const box=$('results'),edge=box.getBoundingClientRect().top
   const [first,previous]=[resultOrder[0],resultOrder[9959]]
   const origin=rackProjection(box)([first,previous])
   assert(origin(first.id).top<edge&&origin(first.id).top<=origin(previous.id).top,'previous pages extend upward')
   assert(origin(first.id).top>edge-innerHeight,'distant origin bounded')
  }
  {
   const look=draftLook,box=$('results'),key=box.firstChild.dataset.layoutKey
   try{
    for(const motion of ['full','soft','off']){
     previewLook({...look,motion})
     $('kind').selectedIndex=1;$('kind').onchange()
     assert(box.childElementCount===40&&box.firstChild.dataset.layoutKey===key,'last page retained '+motion)
     const fx=box.querySelector('.miniJacket').getAnimations()
     if(!document.hidden&&motionLevel()!=='off'){
      assert(fx.length===1,'visible layout effect '+motion)
      assert(('transform' in fx[0].effect.getKeyframes()[0])===(motionLevel()==='full'),'layout motion level '+motion)
     }else assert(!fx.length,'direct layout')
     $('kind').selectedIndex=0;$('kind').onchange()
     assert(fx.every(x=>x.playState==='idle'),'switch interrupts old effects')
    }
   }finally{previewLook(look)}
   $('sortBooks').selectedIndex=2;$('sortBooks').onchange()
   assert(box.childElementCount===60,'sort repaginates')
   $('sortBooks').selectedIndex=0;$('sortBooks').onchange()
   $('findBook').value='no-such-phase-two-book';$('findBook').oninput()
   assert(box.querySelector('.welcome')&&!box.querySelector('[data-layout-key]'),'empty filtered layout')
   $('findBook').value='';$('findBook').oninput()
   assert(!$('shelf').querySelector('[inert]'),'filter interruption removes exits')
   const all=books
   for(const count of [12,100,1000]){
    books=all.slice(0,count)
    const second=books[1],saved=db.books[second.id]
    db.books[second.id]={folders:[],lastRead:Date.now()}
    showBooks()
    const first=box.firstChild.dataset.layoutKey
    $('sortBooks').selectedIndex=1;$('sortBooks').onchange()
    assert(first!==second.id&&box.firstChild.dataset.layoutKey===second.id,'recent moves second '+count)
    if(!document.hidden&&motionLevel()==='full')
     assert(box.firstChild.getAnimations().some(f=>f.effect.getKeyframes()[0].transform),'sort FLIP '+count)
    $('sortBooks').selectedIndex=0;$('sortBooks').onchange()
    if(saved)db.books[second.id]=saved
    else delete db.books[second.id]
   }
   books=all
  }
  $('findBook').value='模拟资料9999';showBooks()
  assert($('results').childElementCount===1,'10k filter')
  $('findBook').value='';books=originals;render()
  const book=books.find(x=>x.ext==='md')
  pick(book);$('options').querySelector('input[value="阅读"]').click();$('apply').click()
  assert(record(book).folders.includes('阅读'),'virtual folders')
  await readBook(book,2)
  assert(record(book).lastRead&&record(book).total===2&&!scrub.hidden&&scrub.value==='2','reading progress')
  scrub.value=1;await scrub.onchange()
  assert(readingPage===1,'seek')
  await turn(2)
  mode('shelf')
  shelfButtons[1].click()
  assert($('results').childElementCount===1&&document.querySelector('.volumeInfo meter')?.value===100,'recent filter')
  record(book).marks.push(1);shelfButtons[2].click()
  assert($('results').childElementCount===1&&document.querySelector('.volumeTitle'),'bookmark filter')
  record(book).marks.pop();shelfButtons[0].click()
  await readBook(book,2)
  assert(loaded?.count===2&&$('paper').textContent.includes('正文'),'md '+$('paper').textContent.slice(0,100))
  associate('测试摘录');$('targets').firstChild.click()
  assert(current.links[0].page===2&&current.body.includes('测试摘录'),'link')
  await readBook(books.find(x=>x.ext==='epub'))
  if(!document.hidden&&motionLevel()==='full')assert($('paper').getAnimations().some(a=>a.effect.getTiming().duration>=400),'epub transition after text')
  assert($('paper').textContent.includes('阅读测试'),'epub '+$('paper').textContent.slice(0,120))
  await readBook(books.find(x=>x.ext==='pdf'))
  assert(!loaded.entering,'PDF first page ready')
  assert($('menu').offsetWidth>0,'split sidebar toggle')
  assert($('tabs').children.length===3&&$('tabs').querySelectorAll('.bookTab .tabClose').length===3,'grouped tabs')
  assert($('tabs').querySelector('.tabClose').offsetWidth<=18&&getComputedStyle($('tabs').querySelector('.tabClose')).opacity==='0','compact close')
  assert($('paper').querySelector('canvas')&&$('paper').textContent.includes('ANote'),'pdf '+$('paper').textContent.slice(0,150))
  const pointer=event=>request('pointer',{event})
  const wheel=async (deltaY,ctrl=false)=>{
   const r=$('paper').getBoundingClientRect()
   await pointer({type:'mouseWheel',x:r.left+70,y:r.top+110,deltaX:0,deltaY,modifiers:ctrl?2:0})
   await wait(500)
  }
  const first=$('paper').querySelector('.sheet')
  assert($('paper').querySelectorAll('.sheet').length===5,'continuous sheets')
  await wheel(first.offsetHeight+16)
  assert(readingPage===2,'wheel '+readingPage+' / '+$('paper').scrollTop)
  const cursorPosition=()=>{
   const page=$('paper').querySelector('[data-page="2"]').getBoundingClientRect()
   const viewport=$('paper').getBoundingClientRect()
   return [(viewport.left+70-page.left)/page.width,(viewport.top+110-page.top)/page.height]
  }
  const priorPosition=cursorPosition(),priorRatio=devicePixelRatio
  await wheel(-120,true)
  assert(zoom===1.1&&$('pdfZoom').value==='1.1'&&priorRatio===devicePixelRatio,'Ctrl wheel up '+zoom)
  assert(cursorPosition().every((v,i)=>Math.abs(v-priorPosition[i])<.005),'zoom anchor')
  await wheel(120,true)
  assert(zoom===1&&readingPage===2,'Ctrl wheel down')
  const originalWidth=innerWidth
  const wasSplit=document.body.classList.contains('dual')
  if(wasSplit)$('split').click()
  for(const width of [1540,1130]){
   await request('testWidth',{width})
   await wait(360)
   sidebarVisible(true)
   $('split').click()
   await wait(320)
   const narrow=width===1130
   assert(narrowReader.matches===narrow&&document.body.classList.contains('collapsed')===narrow,'split auto sidebar '+innerWidth)
   const share=$('reader').offsetWidth/($('reader').offsetWidth+document.querySelector('body>main').offsetWidth)
   assert(Math.abs(share-(narrow?.6:.5))<.03,'split share '+share)
   assert($('paper').scrollWidth<=$('paper').clientWidth+1&&readingPage===2,'split fit width and keep page '+readingPage)
   if(narrow){
    for(const size of [1250,1251,1130]){
     await request('testWidth',{width:size});await wait(300)
     const ratio=$('reader').offsetWidth/($('reader').offsetWidth+document.querySelector('body>main').offsetWidth)
     assert(document.body.classList.contains('collapsed')&&Math.abs(ratio-share)<.01&&readingPage===2,'resize preserves split '+innerWidth)
    }
    $('menu').click()
    assert(!document.body.classList.contains('collapsed'),'manual expand')
   }
   $('split').click()
   assert(!document.body.classList.contains('collapsed'),'split sidebar restore')
  }
  await request('testWidth',{width:originalWidth})
  if(wasSplit)$('split').click()
  await wait(400)
  const sheet=$('paper').querySelector('[data-page="2"]')
  await sheet.pending
  const r=sheet.querySelector('.textLayer span').getBoundingClientRect()
  const y=r.top+r.height/2
  assert(document.elementFromPoint(r.x+5,y)?.closest('.textLayer'),'hit test')
  await pointer({type:'mousePressed',button:'left',buttons:1,x:r.x+1,y,clickCount:1})
  for(let j=1;j<=8;j++)await pointer({type:'mouseMoved',buttons:1,button:'left',x:r.x+(r.width-1)*j/8,y})
  await pointer({type:'mouseReleased',button:'left',buttons:0,x:r.right-1,y,clickCount:1})
  assert(getSelection().toString().includes('Second chapter'),'drag selection '+getSelection())
  await wait(80)
  assert($('paperTools').offsetWidth>0,'PDF selection toolbar')
  showMenu(sheet);action('摘录选中文字');$('targets').firstChild.click()
  assert(current.links[1].page===2&&current.body.includes('Second chapter'),'pdf quote')
  await wait(160)
  showMenu(editorRoot().querySelectorAll('blockquote')[1]);action('编辑摘录')
  assert($('quoteBody').value==='Second chapter'&&$('quoteSource').value.includes('第 2 页'),'book edit')
  field('quoteBody','Second chapter · 校对')
  $('quoteSave').click()
  assert(current.body.includes('Second chapter · 校对')&&current.links[1].page===2,'edit book quote')
  assert($('references').querySelectorAll('.reference .tabClose').length===2,'grouped references')
  assert(!$('references').offsetHeight&&$('related').textContent.includes('2'),'reference count')
  $('related').click()
  assert($('references').offsetHeight>0,'expand references')
  $('related').click()
  $('outlineToggle').click()
  assert($('outline').classList.contains('floating')&&!$('outline').hidden,'narrow outline')
  $('closeOutline').click()
  assert($('remove').getBoundingClientRect().right<=$('windowButtons').getBoundingClientRect().left,'dual titlebar overlap')
  const splitWidth=$('reader').offsetWidth
  await mouseClick($('focusWrite'))
  assert(document.body.classList.contains('focus')&&$('writing').offsetWidth===innerWidth,'focus from split')
  await mouseClick($('focusWrite'))
  assert(!document.body.classList.contains('focus')&&$('reader').offsetWidth===splitWidth,'restore split')
  const part=new Range()
  part.setStart(sheet.querySelector('.textLayer span').firstChild,0)
  part.setEnd(sheet.querySelector('.textLayer span').firstChild,6)
  getSelection().removeAllRanges();getSelection().addRange(part)
  showMenu(sheet);action('编辑或跨页摘录')
  assert($('excerpt').open&&$('excerptText').value==='Second','review partial page')
  await $('extendExcerpt').onclick()
  assert($('excerptText').value.includes('book')&&$('excerptText').value.startsWith('Second ')&&$('excerptTitle').textContent.includes('2–3'),'extend scanned page '+$('excerptText').value)
  $('excerpt').close()
  await readBook(books.find(x=>x.ext==='pdf'),3,true)
  await turn(3)
  assert(!$('paper').querySelector('[data-page="3"] .textLayer').textContent,'scan fixture')
  await $('quote').onclick()
  assert($('excerpt').open&&$('excerptText').value.includes('book'),'OCR '+$('caption').textContent+' '+$('excerptText').value)
  assert($('ocrName').textContent==='Windows OCR','system OCR '+$('ocrName').textContent)
  $('excerptText').value+=' 校对'
  await $('retryOcr').onclick()
  assert($('ocrName').textContent==='Tesseract'&&$('excerptText').value.includes('book'),'alternative OCR '+$('ocrName').textContent)
  await $('retryOcr').onclick()
  assert($('ocrName').textContent==='Windows OCR'&&$('excerptText').value.endsWith('校对'),'preserve edited draft')
  $('excerpt').close()
  await turn(1)
  getSelection().removeAllRanges()
  await $('quote').onclick()
  assert($('excerpt').open&&$('excerptText').value.includes('ANote'),'full page')
  $('excerptText').value='跨页校对'
  await $('extendExcerpt').onclick()
  assert($('excerptTitle').textContent.includes('1–2')&&$('excerptText').value==='跨页校对Second chapter','extend '+$('excerptText').value)
  await $('undoExtend').onclick()
  assert($('excerptText').value==='跨页校对'&&$('excerptTitle').textContent.includes('第 1 页'),'undo extend')
  $('excerpt').close()
  assert(joinPageText('跨页的','同一句话')==='跨页的同一句话'&&joinPageText('read','more')==='read more'&&joinPageText('read-','ing')==='reading','join')
  await wait(200)
  const nextSheet=$('paper').querySelector('[data-page="2"]')
  await nextSheet.pending
  const from=$('paper').querySelector('[data-page="1"] .textLayer span').firstChild,to=nextSheet.querySelector('.textLayer span').firstChild
  const spanPages=new Range()
  spanPages.setStart(from,8);spanPages.setEnd(to,6)
  getSelection().removeAllRanges();getSelection().addRange(spanPages)
  await $('quote').onclick()
  assert($('excerpt').open&&$('excerptTitle').textContent.includes('1–2')&&$('excerptText').value.startsWith('The Art')&&$('excerptText').value.endsWith('Second'),'page boundary '+$('excerptText').value)
  $('excerptText').value='阅读让我们从别人的眼睛里，看见自己未曾留意的世界。\n\n记下触动自己的句子，也记下它让你想到的问题。'
  $('excerptConfirm').click();$('targets').firstChild.click()
  await wait(400)
  const quoteList=()=>Array.from(editorRoot().querySelectorAll('blockquote'))
  assert(current.links[2].endPage===2&&$('references').textContent.includes('1–2'),'range link')
  assert(document.documentElement.dataset.theme===savedLook.scheme,'split follows global')
  $('appearance').click()
  $('splitScheme').value='night';$('splitScheme').onchange()
  assert(document.documentElement.dataset.theme==='night','independent split')
  $('look').querySelector('[data-close]').click()
  await wait(90)
  for(let i=0;i<20&&document.documentElement.dataset.theme!==savedLook.scheme;i++)await wait(40)
  assert(document.documentElement.dataset.theme===savedLook.scheme,'cancel split override')
  assert($('clips').querySelectorAll('.origin').length===3&&$('clips').lastChild.textContent.includes('1–2'),'indexed source ranges '+$('clips').innerHTML)
  $('outlineToggle').click()
  $('headsTab').click()
  assert(!$('sections').hidden&&$('clips').hidden,'index headings tab')
  $('clipsTab').click()
  assert($('clips').offsetWidth&&$('sections').hidden,'index excerpts tab')
  $('closeOutline').click()
  assert(quoteList().length===3&&quoteList()[2].querySelector('.quoteSource')?.textContent.includes('1–2'),'quote markup '+editorRoot().innerHTML.slice(-1250))
  const third=quoteList()[2]
  showMenu(third);action('上移引用')
  assert(quoteList()[1]===third&&current.body.indexOf('第 1–2 页')<current.body.indexOf('Second chapter'),'move up '+current.body)
  $('formatDock').querySelector('[data-type="undo"]').click()
  assert(quoteList()[2]?.textContent.includes('第 1–2 页'),'undo move '+editor.getValue())
  await wait(220)
  $('writing').scrollTop=$('writing').scrollHeight
  await wait(180)
  const pos=quoteList()[2].getBoundingClientRect()
  await pointer({type:'mouseMoved',x:pos.left+64,y:pos.top+19})
  await wait(90)
  assert(!$('quoteGrip').hidden,'grip '+JSON.stringify(pos))
  const h=$('quoteGrip').getBoundingClientRect(),drop=quoteList()[1].getBoundingClientRect()
  await pointer({type:'mousePressed',button:'left',buttons:1,x:h.left+12,y:h.top+12,clickCount:1})
  await pointer({type:'mouseMoved',buttons:1,button:'left',x:drop.left+35,y:drop.top+4})
  await wait(70)
  assert(!$('quoteDrop').hidden,'drop indicator '+JSON.stringify(drop))
  await pointer({type:'mouseReleased',button:'left',buttons:0,x:drop.left+35,y:drop.top+4,clickCount:1})
  await wait(120)
  assert(quoteList()[1].textContent.includes('第 1–2 页')&&current.body.includes('自己的句子'),'drag quote '+current.body)
  focusCell(quoteList()[1].querySelector('p'))
  editorRoot().dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',altKey:true,bubbles:true,cancelable:true}))
  assert(quoteList()[2].textContent.includes('第 1–2 页'),'keyboard quote')
  assert(await flush(),'save quotes')
  editor.setValue(current.body,true)
  assert(quoteList().length===3&&quoteList()[2].textContent.includes('自己的句子'),'roundtrip quotes '+current.body)
  await turn(4)
  await $('quote').onclick()
  const cn=$('excerptText').value
  assert(cn==='与本雅明、巴尔特、桑塔格一起阅读文字，记录思考。\n\n这是新的段落。','Chinese page '+JSON.stringify(cn))
  $('excerptText').value='与\n本\n雅明\n、\n巴\n尔\n特'
  $('mergeLines').click()
  assert($('excerptText').value==='与本雅明、巴尔特','manual merge')
  $('excerpt').close()
  const layer=$('paper').querySelector('[data-page="4"] .textLayer')
  const spans=layer.querySelectorAll('span')
  const selected=new Range()
  selected.setStart(spans[0].firstChild,1)
  selected.setEnd(spans[spans.length-1].firstChild,spans[spans.length-1].textContent.length-1)
  assert(pdfExcerpt(layer,selected)===cn.slice(1,-1),'partial Chinese selection')
  const fragments=element(layer,'div')
  for(const [i,c] of Array.from('与本雅明、巴尔特、桑塔格').entries()){
   const token=element(fragments,'span',c)
   token.style.cssText='position:absolute;top:'+(40+i%3)+'px;left:'+(20+i*18)+'px;font-size:18px'
  }
  assert(pdfExcerpt(fragments)==='与本雅明、巴尔特、桑塔格','positioned OCR fragments')
  fragments.remove()
  await setZoom('fit')
  assert($('paper').querySelector('[data-page="4"]').offsetHeight<=$('paper').clientHeight-27,'fit height')
  await setZoom(.1)
  assert($('paper').querySelector('.sheet').offsetWidth<=$('paper').clientWidth*.11&&$('minus').disabled,'minimum width')
  await setZoom(1)
  mode('notes')
  await wait(320)
  assert(document.documentElement.dataset.theme===savedLook.scheme,'restore writing palette')
  $('clipsTab').click()
  assert($('clips').offsetWidth>0,'docked index')
  $('clips').querySelectorAll('.fragment')[1].click()
  await wait(550)
  assert(quoteList()[1].getBoundingClientRect().top<$('writing').getBoundingClientRect().bottom,'locate note excerpt')
  await $('clips').querySelectorAll('.origin')[1].onclick()
  assert(readingPage===2&&$('paper').scrollTop>100,'jump back')
  await wait(350)
  await request('display',{data:JSON.stringify({ratio:devicePixelRatio,width:innerWidth,height:innerHeight})})
  $('tabs').querySelector('.tabClose').click()
  assert($('tabs').children.length===2&&active.ext==='pdf','close inactive tab')
  await configure('target');await configure('options',JSON.stringify({enabled:true,include:[]}))
  assert(await flush(),'save')
  await mirror(true)
  assert($('syncInfo').textContent.includes('已写入'),$('syncInfo').textContent)
  await request('checkExclusions')
  await configure('options',JSON.stringify({enabled:true,include:prefs.roots,reading:true,links:true,classifications:true}))
  await mirror(true)
  assert($('syncInfo').textContent.includes('已写入'),$('syncInfo').textContent)
  await configure('options',JSON.stringify({enabled:true,include:[]}))
  mode('notes')
  $('shelfMode').click()
  $('graph').click()
  assert($('lookupList').querySelectorAll('line').length===3,'graph')
  $('lookup').close()
  $('findBook').value='阅读测试'
  $('bookScope').value='text';$('bookScope').onchange()
  await $('full').onclick()
  $('bookScope').value='title';$('bookScope').onchange()
  assert($('lookupList').textContent.includes('书籍.epub'),'full text search')
  $('lookup').close()
  $('findBook').value=''
  mode('notes')
  await request('export',{study:study.snapshot()})
  $('homeMode').click()
  await pointer({type:'mouseMoved',x:12,y:150})
  await wait(950)
  assert($('recents').querySelector('.bookFace')&&$('recents').querySelector('.bookSpine'),'recent reading rack')
  await request('display',{dayDesk:true,data:'home'})
  if(motionLevel()==='full'&&matchMedia('(hover:hover)').matches){
   const card=$('resume'),before=card.getBoundingClientRect(),other=$('plan').getBoundingClientRect()
   await pointer({type:'mouseMoved',x:before.left+22,y:before.top+24})
   await wait(500)
   assert(card.getBoundingClientRect().width>before.width+3,'hover scale '+before.width+' -> '+card.getBoundingClientRect().width+' '+card.matches(':hover'))
   assert(Math.abs(other.left-$('plan').getBoundingClientRect().left)<1,'hover layout stable')
   await request('display',{lift:true,data:'lift'})
  }
  await pointer({type:'mouseMoved',x:12,y:150})
  for(const [scheme,scene] of Object.entries({sage:'jade',walnut:'walnut',night:'night'})){
   previewLook({...savedLook,scheme})
   await wait(550)
   assert($('today').dataset.scene===scene,'scene '+scheme)
   if(innerWidth>=1000){
    const fill=id=>getComputedStyle($(id)).backgroundColor
    assert(fill('resume')!==fill('scores')&&fill('sceneClock')!==fill('scores'),'distinct shelf and timer backgrounds')
   }
   await request('display',{[scheme]:true,data:scheme})
  }
  previewLook(savedLook)
  $('arrange').click()
  $('deskScene').value='plain';$('deskScene').onchange();$('saveDesk').click()
  assert(!$('today').dataset.scene&&$('week').parentNode===$('dayGrid'),'plain desk')
  $('arrange').click()
  $('restoreScene').click();$('saveDesk').click()
  assert($('today').classList.contains('spatial')&&$('week').parentNode===$('scores'),'restore desk')
  assert($('heat').children.length===28&&$('year').offsetWidth<=330,'compact footprint')
  $('arrange').click()
  for(const id of ['scores','resume','year'])$('modules').querySelector('input[value="'+id+'"]').click()
  $('showClock').click()
  $('saveDesk').click()
  assert($('today').classList.contains('spatial')&&$('year').hidden&&$('resume').hidden&&$('sceneClock').hidden&&$('recentNotes').offsetWidth&&$('week').offsetWidth,'independent cards')
  $('arrange').click();$('restoreScene').click();$('saveDesk').click()
  if(motionLevel()==='full'&&matchMedia('(hover:hover)').matches){
   const item=$('shelfMode'),rect=item.getBoundingClientRect()
   await pointer({type:'mouseMoved',x:rect.left+16,y:rect.top+16});await wait(330)
   assert(item.querySelector('svg').getBoundingClientRect().width>26&&$('notesMode').querySelector('svg').getBoundingClientRect().width>21,'dock proximity')
   await pointer({type:'mouseMoved',x:12,y:150});await wait(320)
   assert(item.querySelector('svg').getBoundingClientRect().width<21,'dock reset')
   const home=$('homeMode').getBoundingClientRect()
   const tap={button:'left',x:home.left+15,y:home.top+15,clickCount:1}
   await pointer({type:'mousePressed',buttons:1,...tap});await wait(140)
   assert(+getComputedStyle($('homeMode').querySelector('svg')).scale<.95,'dock press')
   await pointer({type:'mouseReleased',buttons:0,...tap});await wait(35)
   assert($('rail').querySelectorAll('.clickWave').length>1,'dock wave')
   const ring=$('homeMode').querySelector('.clickWave i')
   assert(ring&&Math.abs(parseFloat(ring.style.left)-15)<=1&&Math.abs(parseFloat(ring.style.top)-15)<=1,'dock wave origin')
   await wait(850)
   assert(!$('rail').querySelector('.clickWave'),'dock cleanup')
  }
  const checkDesk=()=>{
   const cards=[...document.querySelectorAll('.placedCard,.dayHead')]
   for(const [i,node] of cards.entries()){
    const a=node.getBoundingClientRect()
    assert(a.left>=0&&a.right<=innerWidth+1,'bounds '+node.id+' '+innerWidth)
    for(const other of cards.slice(i+1)){
     const b=other.getBoundingClientRect()
     assert(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'overlap '+node.id+' '+other.id+' '+innerWidth)
    }
    assert(node.scrollWidth<=node.clientWidth+2&&node.scrollHeight<=node.clientHeight+2,'overflow '+node.id+' '+innerWidth+' '+[node.clientWidth,node.scrollWidth,node.clientHeight,node.scrollHeight])
   }
  }
  const savedWidth=innerWidth
  for(const width of [920,1020,1120,1540,savedWidth]){
   await request('testWidth',{width});await wait(250);checkDesk()
  }
  const tiles=['resume','scores','plan','memory','year','recentNotes','sceneClock'].map(id=>$(id).getBoundingClientRect())
  for(const [i,a] of tiles.entries())for(const b of tiles.slice(i+1))
   assert(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,'desk card collision')
  for(const id of ['tasks','recentNotes']){
   const list=id==='tasks'?$(id):$(id).querySelector('.recentList')
   const title=$(id==='tasks'?'plan':id).querySelector('h2')
   const before=title.getBoundingClientRect().top
   const extras=Array.from({length:20},()=>list.appendChild(list.firstElementChild.cloneNode(true)))
   list.scrollTop=150
   assert(list.scrollTop>0&&title.getBoundingClientRect().top===before,'independent list '+id)
   extras.forEach(n=>n.remove());list.scrollTop=0
  }
  $('totals').firstChild.click();checkDesk();$('totals').firstChild.click();checkDesk()
  const startBox=$('year').getBoundingClientRect()
  const editCard=()=> $('year').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
  editCard()
  assert(!$('layoutTools').hidden,'layout editor')
  const dragCard=async(node,dx,dy)=>{
   const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
   await pointer({type:'mousePressed',button:'left',buttons:1,x,y,clickCount:1})
   await pointer({type:'mouseMoved',button:'left',buttons:1,x:x+dx,y:y+dy})
   await pointer({type:'mouseReleased',button:'left',buttons:0,x:x+dx,y:y+dy,clickCount:1})
  }
  await dragCard(document.querySelector('.layoutFrame'),8,8)
  await dragCard(document.querySelector('.layoutFrame [data-edge=se]'),18,18)
  const changedBox=$('year').getBoundingClientRect()
  assert(changedBox.width>startBox.width+9&&changedBox.height>startBox.height+10&&changedBox.left>startBox.left+5,'layout preview '+JSON.stringify([startBox,changedBox]))
  checkDesk()
  await request('display',{layoutShot:true,data:'layout'})
  $('layoutSave').click()
  $('homeMode').click()
  assert($('year').offsetWidth>startBox.width+9,'layout persist')
  editCard();$('layoutReset').click();$('layoutCancel').click()
  assert($('year').offsetWidth>startBox.width+9,'layout cancel')
  editCard();$('layoutReset').click();$('layoutSave').click()
  const firstTitle=$('recents').querySelector('.bookFace').title
  $('recents').querySelector('.bookSpine').click()
  assert($('recents').querySelector('.bookFace').title!==firstTitle,'switch book')
  shortcut('6')
  assert(!$('planner').hidden&&$('monthGrid').querySelectorAll('button').length>=28,'calendar open')
  await wait(15)
  if(!document.hidden&&motionLevel()==='full')assert($('planDesk').getAnimations().length,'planner motion')
  const planField=name=>$('planForm').querySelector('[aria-label="'+name+'"]')
  for(const name of ['课程学习','数学基础']){
   $('addProject').click()
   assert(!$('planForm').querySelector('details').open&&document.activeElement===planField('项目名称'),'simple project')
   if(name==='数学基础'){
    assert(planField('上级项目').value,'project parent')
    await wait(300);await request('display',{projectShot:true,data:'project'})
   }
   planField('项目名称').value=name
   $('planForm').requestSubmit()
  }
  $('newTask').click()
  planField('任务名称').value='复习信号与系统'
  planField('开始时间').value='14:30'
  planField('预估分钟').value='45'
  planField('子任务 · 每行一项').value='阅读原文\n整理公式'
  planField('完成后重复').value='7'
  for(const [label,q] of [['关联笔记','阅读与思考'],['关联资料','The Art']]){
   const f=planField(label);f.value=q;f.oninput()
   f.closest('.resField').querySelector('.choices button').click()
  }
  planField('起始页或章节').value='2'
  $('planForm').requestSubmit()
  assert($('agenda').querySelectorAll('label').length===2&&$('projectLinks').textContent.includes('阅读与思考'),'task links')
  $('slotsToggle').click()
  assert($('daySlots').querySelectorAll('button.busy').length===2,'45 minute slot')
  const movePlan=dest=>{
   const fromRow=$('agenda').querySelector('.plLine')
   fromRow.dispatchEvent(new DragEvent('dragstart',{dataTransfer:new DataTransfer()}))
   dest.dispatchEvent(new DragEvent('drop',{cancelable:true}))
  }
  movePlan($('daySlots').querySelectorAll('button')[17])
  assert($('agenda').textContent.includes('08:30'),'drag into time')
  $('slotsToggle').click()
  const currentPlanDate=$('monthGrid').querySelector('.now').dataset.date
  const alternateDate=Array.from($('monthGrid').querySelectorAll('button')).find(b=>!b.classList.contains('now')&&!b.classList.contains('outside'))
  movePlan(alternateDate)
  assert($('agenda').textContent.includes('复习信号与系统'),'drag onto date')
  movePlan($('monthGrid').querySelector('[data-date="'+currentPlanDate+'"]'))
  $('agenda').querySelector('label input').click()
  shortcut('1')
  await $('tasks').querySelector('button[aria-label^="开始学习"]').onclick()
  assert($('pomoMode').dataset.phase==='running'&&document.body.classList.contains('dual')&&readingPage===2,'start task with PDF')
  await wait(1080)
  shortcut('6')
  $('liveSession').querySelector('.primary').click()
  assert($('planDialog').open&&$('planForm').textContent.includes('专注'),'session review')
  $('planForm').querySelector('textarea').value='下次复习卷积'
  $('planForm').querySelector('[type=checkbox]').click()
  $('planForm').requestSubmit()
  $('projectTree').children[2].click()
  assert($('projectSummary').textContent.includes('1 / 2')&&$('sessions').textContent.includes('复习信号与系统'),'project rollup and next week')
  await wait(130)
  const sideBySide=()=>$('agenda').getBoundingClientRect().left>$('monthGrid').getBoundingClientRect().right
  if($('planScroll').clientWidth>=840)assert(sideBySide(),'planner columns')
  $('planLayout').value='stack';$('planLayout').onchange();assert(!sideBySide(),'vertical plan')
  $('planLayout').value='auto';$('planLayout').onchange()
  $('planScroll').style.maxWidth='720px'
  await wait(620)
  assert(!sideBySide()&&$('planScroll').scrollWidth<=$('planScroll').clientWidth,'narrow plan '+[$('planScroll').clientWidth,$('planScroll').scrollWidth,sideBySide()])
  $('planScroll').style.maxWidth=''
  await wait(420)
  await request('display',{planner:true,data:'planner'})
  $('notesMode').click()
  manage('阅读');$('discard').click();$('accept').click()
  assert(current.folders.length===1&&current.folders[0]==='旧分类','delete cascade')
  assert(await flush(),$('status').textContent)
  manage('旧分类');$('discard').click();$('accept').click()
  choose(null)
  assert(current&&current.folders.length===0&&db.folders.length===0,'unclassified')
  const baseNote=current
  await request('captureKey',{key:0})
  await request('testTrayCapture')
  await wait(80)
  assert($('ideaBox').open,'tray opens capture')
  $('ideaText').value='保留速记'
  await request('testTrayCapture')
  assert($('ideaText').value==='保留速记','capture preserves existing draft')
  $('ideaText').value='对比两个版本的信号与系统教材'
  $('ideaText').onpaste({clipboardData:{files:[new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4z8DwHwAFgAI/ScL1WQAAAABJRU5ErkJggg=='),x=>x.charCodeAt(0))],'paste.png',{type:'image/png'})]},preventDefault(){}})
  await $('ideaForm').onsubmit({preventDefault(){}})
  assert(db.notes.at(-1).body.includes('![截图](assets/'),'quick image capture')
  shortcut('9')
  assert($('hubResults').textContent.includes('两个版本'),'idea capture')
  $('hubClose').click()
  shortcut('8')
  const dailyId=current.id
  assert(current.kind==='daily'&&$('noteExtras').textContent.includes('整理今天的阅读笔记'),'daily tasks')
  $('noteExtras').querySelector('input[type=checkbox]').click()
  shortcut('8')
  assert(current.id===dailyId&&!$('noteExtras').querySelector('input[type=checkbox]').checked,'same daily')
  knowledgeHub.open('template')
  $('hubResults').querySelector('.hubResult').click()
  assert(current.body.includes(study.today()),'template date')
  await readBook(books.find(b=>b.ext==='pdf'),2,false)
  const qSheet=$('paper').querySelector('[data-page="2"]')
  await qSheet.pending
  studio.open('research')
  const researchButton=text=>[...$('studioPanel').querySelectorAll('button')].find(b=>b.textContent===text)
  for(let i=0;i<60&&!researchButton('提取预览');i++)await wait(30)
  await researchButton('提取预览').onclick()
  assert(!$('studioPanel').querySelector('.researchPreview').hidden,'research preview')
  await researchButton('共享预览内容').onclick()
  await researchButton('共享全文').onclick()
  const shared=JSON.parse(await request('research')).items
  assert(shared.length===2&&shared[0].unit==='行'&&shared[1].parts[0].n===2,'research sources')
  studio.close()
  const qRange=document.createRange()
  qRange.selectNodeContents(qSheet.querySelector('.textLayer span'))
  getSelection().removeAllRanges();getSelection().addRange(qRange)
  $('askPaper').click()
  assert($('ideaBox').open&&$('ideaSource').textContent.includes('Second'),'ask source')
  $('ideaTitle').value='如何理解第二章的信号？'
  await $('ideaForm').onsubmit({preventDefault(){}})
  assert(current.kind==='question'&&current.links[0].page===2&&current.body.includes('Second'),'question created')
  const phaseSelect=$('noteExtras').querySelector('select')
  phaseSelect.value='已解决';phaseSelect.onchange()
  shortcut('2')
  const sample={id:crypto.randomUUID(),title:'预览样本',folders:[],time:Date.now()+1000,body:'| 研究内容 | 类型 |\n| :--- | ---: |\n| 数字滤波器 | 示例 |\n\n普通 A | B\n~~~\na || b\n~~~'}
  db.notes.unshift(sample)
  for(const target of [$('search'),editorRoot()]){
   target.dispatchEvent(new KeyboardEvent('keydown',{key:'F',code:'KeyF',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}))
   assert($('knowledge').open,'global shortcut')
   const summary=[...$('hubResults').querySelectorAll('.hubResult')].find(b=>b.querySelector('strong').textContent===sample.title)?.querySelector('span').textContent||''
   assert(summary.includes('研究内容 · 类型')&&!summary.includes('---')&&summary.includes('普通 A | B')&&summary.includes('a || b'),'preview '+summary)
   $('hubClose').click()
  }
  $('quickSearch').click()
  field('hubQuery','数字滤波器')
  await wait(220)
  assert($('hubResults').querySelector('mark')?.textContent==='数字滤波器'&&!$('hubResults').textContent.includes('---'),'table search')
  db.notes.splice(db.notes.indexOf(sample),1)
  field('hubQuery','信号')
  await wait(230)
  assert($('hubResults').textContent.includes('第二章')&&$('hubResults').textContent.includes('两个版本')&&$('hubResults').textContent.includes('复习信号'),'hub search')
  await request('display',{hub:true,data:'knowledge'})
  assert($('hubResults').querySelector('mark')?.textContent==='信号','search highlight')
  $('hubQuery').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}))
  $('hubQuery').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}))
  assert($('hubResults').querySelector('.chosen')?.textContent.includes('两个版本'),'search arrow navigation')
  $('hubScope').value='任务';$('hubScope').onchange()
  assert($('hubResults').textContent.includes('复习信号')&&!$('hubResults').textContent.includes('两个版本'),'scope filter')
  $('hubScope').value=''
  field('hubQuery','阅读让我们')
  await wait(220)
  assert($('hubResults').textContent.includes('摘录'),'excerpt search')
  $('hubClose').click()
  assert(db.trash?.length,'trash missing')
  await configure('options',JSON.stringify({enabled:true,studyLog:true,include:[]}))
  await mirror(false)
  const oldName=current.title
  await request('snapshot',{pin:true,data:JSON.stringify(current)})
  edit({title:'需要回退的临时标题'})
  assert(await flush(),'save temporary title')
  assert((await request('history',{note:current.id})).some(x=>x.pin),'snapshot missing')
  studio.open('history')
  for(let i=0;i<80&&!$('studioPanel').querySelector('.versionPair pre');i++)await wait(30)
  assert($('studioPanel').querySelector('.versionPair pre'),'history diff '+$('studioPanel').textContent.slice(0,180))
  ;[...$('studioPanel').querySelectorAll('button')].find(b=>b.textContent==='恢复此版本').click()
  $('accept').click()
  for(let i=0;i<100&&current.title!==oldName;i++)await wait(30)
  assert(current.title===oldName,'restore title')
  const linkedNote=current
  create()
  editor.setValue('[['+oldName+'#段落]]',true);capture()
  connections.beforeRename(linkedNote)
  assert(current.anchors?.[oldName+'#段落']===linkedNote.id,'anchor binding')
  assert(noteLabel(current)!=='无标题'&&!current.title,'temporary title')
  const previousNoteWidth=savedLook.lineWidth
  setNoteWidth(1040);assert(savedLook.lineWidth===1040,'wide editor')
  setNoteWidth(previousNoteWidth)
  deleteNote(current);$('accept').click()
  openNote(linkedNote)
  for(const section of ['settings','tabs','books','trash','roam','map'])studio.open(section)
  assert($('studioPanel').querySelector('.netArea button'),'graph')
  assert($('studio').contains($('windowButtons')),'shared controls')
  const graphButtons=[...$('studioPanel').querySelectorAll('button')]
  graphButtons.find(b=>b.textContent==='＋').click()
  assert($('studioPanel').querySelector('.netArea').style.transform.includes('1.18'),'graph zoom')
  graphButtons.find(b=>b.textContent==='复位').click()
  $('studioPanel').style.maxWidth='620px'
  assert($('studioPanel').scrollWidth<=$('studioPanel').clientWidth,'narrow graph')
  $('studioPanel').style.maxWidth=''
  await wait(240)
  assert($('studioPanel').scrollHeight<=$('studioPanel').clientHeight+1,'graph height '+[$('studioPanel').scrollHeight,$('studioPanel').clientHeight])
  await request('display',{graphShot:true,data:'graph'})
  studio.close()
  deskTabs.add('note',current.id,false)
  await deskTabs.compare('note',baseNote.id)
  assert($('secondView').querySelector('.referenceNote'),'comparison')
  deskTabs.dismiss()
  $('deskTabs').querySelector('.workClose').click()
  {
   const a={id:crypto.randomUUID(),folders:['阅读'],title:'阅读与知觉',time:Date.now(),body:'## 看见与理解\n\n比较 [[知觉的组织]] 与 $x^2$。\n\n> 阅读让我们从别人的眼睛里，看见自己未曾留意的世界。\n\n| 概念 | 观察 |\n| --- | --- |\n| 图形 | 轮廓 |\n| 背景 | 空间 |\n\n- 观察\n- 记录\n\n~~~js\nconst x = 2\n~~~\n\n'+'段落测试。\\n\\n'.replaceAll('\\n','\n').repeat(55)+'末段'}
   const b={...a,id:crypto.randomUUID(),title:'知觉的组织',body:'[[失效链接]]'}
   db.notes.push(a,b)
   studio.open('roam',a)
   const q=s=>$('studioPanel').querySelector(s)
   for(let i=0;i<50&&!q('.katex');i++)await wait(25)
   assert(q('.roamText table')&&q('.roamText pre')&&q('.roamText blockquote')&&q('.katex')&&q('.folded'),'roam render '+q('.roamText').innerHTML.slice(0,310))
   await request('display',{roamShot:true,data:'roam'})
   const longLeft=q('.roamText').getBoundingClientRect().left
   q('.roamExpand').click();$('studioPanel').scrollTop=160
   q('.roamLink').click()
   assert(q('.roamPaper h1').textContent===b.title,'follow')
   assert(Math.abs(q('.roamText').getBoundingClientRect().left-longLeft)<1,'roam alignment')
   q('.roamLink').click();assert(q('.roamNotice').textContent,'missing')
   q('[title="后退"]').click()
   assert(!q('.folded')&&$('studioPanel').scrollTop===160&&q('.roamText').textContent.includes('末段'),'roam restore '+$('studioPanel').scrollTop)
   q('[title="前进"]').click()
   assert(q('.roamPaper h1').textContent===b.title,'forward')
   const imagePath=db.notes.map(n=>n.body.match(/assets\/[a-f0-9-]{36}\.png/)?.[0]).find(Boolean)
   assert(imagePath,'test image available')
   const original='| 记录 | 说明 |\n|---|---|\n'+'| 长表 | 中文 |\n'.repeat(110)+'\n![照片]('+imagePath+')\n\n[附件]('+imagePath+')\n\n[[知觉的组织]]'
   a.body=original
   const dark=document.documentElement.hasAttribute('data-dark')
   document.documentElement.toggleAttribute('data-dark',true)
   $('studioPanel').style.maxWidth='510px'
   studio.open('roam',a)
   await q('.roamText img').decode()
   assert(q('.folded')&&q('.roamText table').rows.length===111&&q('.roamLink').title===imagePath,'long table and assets')
   assert($('studioPanel').scrollWidth<=$('studioPanel').clientWidth,'narrow roam')
   for(let i=0;i<4;i++)q('.roamBar .primary').parentNode.querySelectorAll('button')[2].click()
   assert(a.body===original,'roam read only')
   document.documentElement.toggleAttribute('data-dark',dark)
   $('studioPanel').style.maxWidth=''
   studio.close();db.notes.splice(db.notes.indexOf(a),2);connections.invalidate()
   assert(!studio.disposeRoam,'roam cleanup')
   assert(await request('roamWeb',{url:'https://example.org/'})==='https://example.org/','valid address')
   let refused=false
   try{await request('roamWeb',{url:'file:///test'})}catch{refused=true}
   assert(refused,'reject non web')
  }
  studio.open('stats')
  assert($('studioPanel').querySelector('.reportScores'),'study report')
  await wait(130)
  await request('display',{studio:true,data:'studio, motion='+motionLevel()+', hidden='+document.hidden})
  studio.close()
  await wait(165)
  $('shelfMode').click()
  await wait(15)
  const curtains=()=>document.getAnimations().filter(a=>a.id==='shelfCurtain')
  if(!document.hidden&&motionLevel()==='full')assert(curtains().length===5,'shelf motion')
  $('notesMode').click()
  await wait(15)
  assert(!curtains().length,'shelf interrupted')
  const beforeSwitch=current
  openNote(db.notes.find(n=>n!==current))
  await wait(25)
  if(!document.hidden&&motionLevel()==='full'){
   const slide=$('noteArea').getAnimations()[0]
   assert(slide&&slide.effect.getTiming().duration>=300,'same-page note transition')
   assert(parseFloat(getComputedStyle($('noteArea')).opacity)<.9,'note transition visible')
  }
  openNote(beforeSwitch)
  await wait(10)
  previewLook({...savedLook,motion:'off'})
  $('homeMode').click();await wait(15)
  assert(!$('sceneClock').getAnimations().length&&!$('shortcuts'),'motion disabled and duplicate shortcuts removed')
  $('notesMode').click();previewLook(savedLook)
  openNote(baseNote)
  edit({title:'重启验证'})
  $('pomoMode').click();$('pomoToggle').click();$('pomoToggle').click();$('pomoBack').click()
  $('appearance').click()
  $('themes').querySelector('[data-scheme=mist]').click()
  $('roomScheme').value='walnut';$('roomScheme').onchange()
  $('splitScheme').value='night';$('splitScheme').onchange()
  $('motion').value='soft';$('motion').onchange()
  $('styleDone').click()
  assert(await flush(),$('status').textContent)
  await mirrorTask
  assert($('syncInfo').textContent.includes('已写入'),$('syncInfo').textContent)
  await studio.portable()
  await request('restorePackage')
  finish('PASS')
 }catch(e){finish(e.message+'\n'+e.stack+'\n'+document.body.innerText.slice(0,500))}
})()

