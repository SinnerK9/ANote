let prefs,books=[],byId=new Map(),scanTask,mirrorTask=Promise.resolve(),bookPage=0,active,tabs=[],generation=0,zoom=1
const isShelf=()=>!$('shelf').hidden
const record=b=>db.books[b.id]??={name:b.name,folders:[],marks:[],page:0}
let counts
function bookCount(f){
 if(f===''){
  counts=new Map()
  for(const b of books){
   const folders=db.books[b.id]?.folders
   const all=new Set()
   if(!folders?.length)all.add(null)
   else for(const folder of folders){
    let path=''
    for(const name of folder.split('/')){path=path?path+'/'+name:name;all.add(path)}
   }
   for(const path of all)counts.set(path,(counts.get(path)||0)+1)
  }
  return books.length
 }
 return counts.get(f)||0
}
const errorMessage=e=>alert(e.message||String(e))
const narrowReader=matchMedia('(max-width: 1250px)')
let autoFolded=false,inSplit=false
function fitReadingSplit(){
 const classes=document.body.classList,dual=classes.contains('dual')
 // Choose the layout once, so a resize or a new book keeps the current split.
 if(dual===inSplit)return
 inSplit=dual
 const compact=dual&&narrowReader.matches
 classes.toggle('compactSplit',compact)
 if(!dual){
  if(autoFolded)sidebarVisible(true)
  autoFolded=false
 }else if(compact&&!classes.contains('collapsed')){
  sidebarVisible(false);autoFolded=true
 }
}
function mode(which){
 const reuseRoom=which==='shelf'&&isShelf()&&!$('stacks').hidden&&
  !$('shelf').classList.contains('expanded')&&!scanTask&&!loaded
 stacks.leave()
 if(document.body.classList.contains('focus'))setFocusMode(false)
 document.body.classList.remove('browse','read','dual','focus')
 $('shelf').hidden=which!=='shelf'
 $('reader').hidden=which!=='reader'
 if(which==='shelf')document.body.classList.add('browse')
 if(which==='reader')document.body.classList.add('read')
 if(which!=='reader')fitReadingSplit()
 $('shelfMode').classList.toggle('active',isShelf())
 $('notesMode').classList.toggle('active',!isShelf())
 if(which!=='reader'){generation++;loaded?.dispose?.();loaded=null;render(reuseRoom)}
 else renderTree()
 drawTabs()
}
async function initShelf(){
 prefs=await request('preferences')
 await scan()
 await window.deskTabs?.resume()
 setInterval(()=>{if(prefs.roots.length&&!document.hidden)scan()},90000)
}
function mirror(full){
 if(!prefs?.enabled)return mirrorTask
 mirrorTask=mirrorTask.then(async()=>{
  if(!prefs.enabled)return
  $('syncInfo').textContent='正在更新本地副本…'
  const time=await request('mirror',{full,study:prefs.studyLog?study.snapshot():null})
  $('syncInfo').textContent='已写入本地备份目录 · '+time
  $('cloud').classList.remove('danger');$('cloud').title='网盘备份'
 }).catch(e=>{
  $('cloud').classList.add('danger');$('cloud').title='备份失败，点击查看'
  $('syncInfo').textContent=e.message
 })
 return mirrorTask
}
async function configure(command,value=''){
 prefs=await request('configure',{command,value})
}
function scan(source='',moving=false){
 if(scanTask)return scanTask
 scanTask=(async()=>{
  $('stats').textContent='扫描中…'
  if(prefs.origins.some(s=>s.legacy)&&!prefs.rollback){
   for(let i=0;i<200&&(!window.study?.ready()||!window.studio);i++)await new Promise(r=>setTimeout(r,50))
   if(!window.study?.ready()||!window.studio)throw Error('学习记录未就绪，已暂停升级')
   $('stats').textContent='正在备份并校验旧库…'
   prefs.rollback=await studio.portable(true)
   if(!prefs.rollback)throw Error('未取得升级前备份，已停止扫描')
  }
  const result=await request(moving?'moveSource':'scan',{source:typeof source==='string'?source:''})
  if(!result)return
  prefs=result.prefs
  books=result.items.sort((a,b)=>nameOrder.compare(a.name,b.name))
  byId=new Map(books.map(b=>[b.id,b]))
  window.study?.recents()
  $('stats').textContent=books.length+' 份资料'+(result.skipped?' · '+result.skipped+' 处不可读':'')
  const filter=$('rootFilter'),was=filter.value
  filter.replaceChildren(new Option('所有目录',''),...prefs.roots.map(r=>new Option(r,r)))
  filter.value=prefs.roots.includes(was)?was:''
  if(isShelf()){
   const scroll=$('results').scrollTop
   renderTree();showBooks(bookPage);$('results').scrollTop=scroll
  }
  await mirror(true)
 })().catch(e=>{$('stats').textContent=e.message;if(typeof source==='string'&&source)errorMessage(e)}).finally(()=>scanTask=null)
 return scanTask
}
$('notesMode').onclick=()=>{if(db){mode('notes');sidebarVisible(true)}}
$('shelfMode').onclick=()=>{if(!db)return;category='';mode('shelf')}
$('refresh').onclick=scan
$('addRoot').onclick=async()=>{
 if($('kind').selectedIndex===3)return stacks.create()
 try{await scanTask;await configure('source');category='';await scan()}catch(e){errorMessage(e)}
}
$('sources').onclick=()=>{
 const box=$('directories');box.replaceChildren()
 for(const root of prefs.roots){
  const row=element(box,'div',root)
  button(row,'移除',async()=>{
   if(!confirm('移除来源配置？原文件和历史记录保留，重新添加同一目录可恢复书架。'))return
   try{await scanTask;await configure('forget',root);$('sourceBox').close();await scan()}catch(e){errorMessage(e)}
  },'danger')
 }
 $('sourceBox').showModal()
}
function fillPrefs(){
 $('destination').textContent=prefs.target||'尚未选择备份位置'
 for(const k of ['enabled','classifications','reading','links','studyLog'])$(k).checked=prefs[k]
 $('include').replaceChildren()
 for(const root of prefs.roots){
  const label=element($('include'),'label')
  const box=element(label,'input');box.type='checkbox';box.value=root;box.checked=prefs.include.includes(root)
  label.append(' 原件 · '+root)
 }
}
$('cloud').onclick=()=>{if(prefs){fillPrefs();$('preferences').showModal()}}
$('target').onclick=async()=>{
 try{await mirrorTask;await configure('target');fillPrefs();$('syncInfo').textContent=''}catch(e){errorMessage(e)}
}
$('savePrefs').onclick=async()=>{
 try{
  const opt={include:Array.from($('include').querySelectorAll(':checked'),e=>e.value)}
  for(const k of ['enabled','classifications','reading','links','studyLog'])opt[k]=$(k).checked
  if(!await flush())return
  await mirrorTask
  await configure('options',JSON.stringify(opt))
  $('syncInfo').textContent='自动备份已停用'
  await mirror(true)
 }catch(e){errorMessage(e)}
}
function filtered(ignoreQuery=false){
 const words=ignoreQuery?[]:bookQuery().toLowerCase().trim().split(/\s+/)
 return books.filter(b=>(!$('rootFilter').value||b.root===$('rootFilter').value)&&contains(db.books[b.id]||{folders:[]},category)&&stacks.matches(b,words))
}
// Gather only mounted racks or one results page. Never match by title or path.
function bookRects(racks,cross){
 const box=$('results'),area=(racks?$('stacks'):box).getBoundingClientRect()
 const items=racks?stacks.visibleVolumes():Array.from(box.children).filter(card=>card.dataset.layoutKey).map(card=>({
  node:cross?card.querySelector('.cover,.miniJacket'):card,id:card.dataset.layoutKey,card
 }))
 const rects=new Map(),clips=new Map()
 for(const item of items){
  const {node,id,rack,clip}=item,r=node.getBoundingClientRect()
  if(!r.width||!r.height||r.bottom<=area.top||r.top>=area.bottom||r.right<=area.left||r.left>=area.right)continue
  if(clip){
   if(!clips.has(clip))clips.set(clip,clip.getBoundingClientRect())
   const bounds=clips.get(clip)
   if(r.right<=bounds.left||r.left>=bounds.right)continue
  }
  const key=racks&&!cross?JSON.stringify([rack,id]):id
  if(rects.has(key)){
   // Keep both visible targets, but never share their movement key.
   if(rects.get(key))rects.set(Symbol(),rects.get(key))
   rects.set(key,null)
   rects.set(Symbol(),{...item,r})
  }else rects.set(key,{...item,r})
 }
 return rects
}
let layoutScroll=0,layoutAnchor,layoutGeneration=0
function cancelBookLayout(){
 layoutGeneration++
 window.pageMotion?.cancelScene($('shelf'))
}
window.addEventListener('resize',cancelBookLayout)
$('shelf').addEventListener('pointerdown',cancelBookLayout,true)
$('results').addEventListener('scroll',e=>{if(e.target.scrollTop!==layoutScroll)cancelBookLayout()})
// Keep the sorted page source only while results are shown. Measure at most one row plus one card.
let resultOrder
function rackProjection(box){
 const first=box.firstElementChild,face=first?.querySelector('.cover,.miniJacket')
 if(!face||!resultOrder)return
 const order=resultOrder,page=bookPage,area=box.getBoundingClientRect()
 const r=face.getBoundingClientRect(),grid=box.classList.contains('grid')
 const columns=grid?getComputedStyle(box).gridTemplateColumns.split(' ').length:1
 const base=first.getBoundingClientRect()
 const dx=columns>1&&box.children[1]?box.children[1].getBoundingClientRect().left-base.left:0
 const dy=box.children[columns]?box.children[columns].getBoundingClientRect().top-base.top:first.offsetHeight
 const rows=Math.ceil(60/columns)
 return after=>{
  const ranks=new Map()
  for(const item of after.values())if(item)ranks.set(item.id,-1)
  order.forEach((file,i)=>{if(ranks.has(file.id))ranks.set(file.id,i)})
  return id=>{
   const i=ranks.get(id)
   if(!(i>=0))return
   const row=(Math.floor(i/60)-page)*rows+Math.floor(i%60/columns)
   const left=r.left+(i%60%columns)*dx
   const y=r.top+row*dy+r.height/2
   // Compress distant rows outside the viewport without reversing their direction.
   const edge=Math.max(area.top,Math.min(area.bottom,y)),limit=area.height*.22
   const top=edge+limit*Math.tanh((y-edge)/limit)-r.height/2
   return {left,top,width:r.width,height:r.height}
  }
 }
}
function rearrangeBooks(switchView=false){
 const box=$('results'),from=box.hidden,to=$('kind').selectedIndex===3
 const cross=switchView&&(from||to||box.classList.contains('grid')!==($('kind').selectedIndex===0))
 if(!isShelf()||!window.pageMotion)return showBooks()
 const {level,feedback,space,lift}=pageMotion.tokens()
 const before=(switchView||level!=='off'&&!document.hidden)?bookRects(from,cross):new Map()
 const candidates=[...before.values()].filter(Boolean)
 const anchor=switchView?(from?candidates.find(x=>x.node.hasAttribute('aria-current'))||candidates[0]:
  before.get(layoutAnchor)||candidates[0]):null
 const start=performance.now()
 const projection=cross&&to&&level==='full'&&before.size?rackProjection(box):null
 showBooks(switchView&&!from?bookPage:0,false,anchor?.id)
 if(!to&&anchor){
  const target=Array.from(box.children).find(n=>n.dataset.layoutKey===anchor.id)
  if(target)box.scrollTop+=target.getBoundingClientRect().top-anchor.r.top
 }
 layoutScroll=box.scrollTop
 if(document.hidden||level==='off'||!before.size)return
 const generation=layoutGeneration
 const play=()=>{
  if(generation!==layoutGeneration||document.hidden||!isShelf()||box.hidden!==to||motionLevel()!==level||performance.now()-start>350)return
  const after=bookRects(to,cross),scene=$('shelf')
  const simple=before.size+after.size>96
  const tracks=new Set()
  if(cross&&to&&!simple&&level==='full'){
   const origin=projection?.(after)
   for(const [key,item] of after){
    if(!item)continue
    tracks.add(item.clip)
    if(before.get(key)){
     item.rackFlight=true
     continue
    }
    const r=origin?.(item.id)
    if(r){item.rackFlight=true;before.set(key,{r})}
   }
  }
  pageMotion.flip(scene,simple?new Map():before,simple?feedback:space,null,after)
  // Keep the room boundary, but let a book cross its own shelf edge during flight.
  for(const track of tracks)pageMotion.transition(scene,track,'rackClip',
   {clipPath:'inset(-150vh -5px)'},{clipPath:'inset(-150vh -5px)'},{duration:space})
  if(simple)return
  if(cross&&!to&&level==='full'){
   for(const item of after.values())if(item&&before.get(item.id)){
    for(const child of item.card.children)if(child!==item.node)
     pageMotion.transition(scene,child,'label',{opacity:0},{opacity:1},{duration:feedback,delay:space*.4})
   }
  }
  // Reuse detached DOM for exits. No duplicate cover decoding or live controls.
  if(!switchView){
   for(const [key,item] of before){
    if(!item||after.has(key)||item.node.isConnected)continue
    const {node,r}=item,layer=document.createElement('div')
    layer.inert=true;layer.setAttribute('aria-hidden','true')
    Object.assign(layer.style,{position:'fixed',pointerEvents:'none',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})
    if(from){
     node.style.transform='none'
     node.style.height='100%'
    }
    layer.append(node)
    const parent=from?$('stacks').shadowRoot:scene
    parent.append(layer)
    pageMotion.depart(scene,layer,-lift)
   }
  }
 }
 if(to)stacks.onVisibleRows(play)
 else play()
}
function showBooks(page=0,reuseRoom=false,anchorId){
 cancelBookLayout()
 layoutAnchor=anchorId
 const box=$('results'),view=$('kind').selectedIndex
 const libraryView=view===3
 $('stacks').hidden=!libraryView
 box.hidden=$('pager').hidden=libraryView
 $('addRoot').textContent=libraryView?'＋ 新建书架':'＋ 添加文件夹'
 $('shelf').classList.toggle('libraryView',libraryView)
 $('libraryTitle').textContent=libraryView?'藏书室':'资料库'
 visibleBooks.clear()
 coverObserver.disconnect()
 if(libraryView){resultOrder=null;box.replaceChildren();stacks.show(shelfSelection(filtered(true)),reuseRoom,anchorId);return}
 stacks.leave()
 const all=shelfSelection(filtered())
 resultOrder=all
 if(anchorId){
  const index=all.findIndex(b=>b.id===anchorId)
  if(index>=0)page=Math.floor(index/60)
 }
 const pages=Math.ceil(all.length/60)
 bookPage=Math.max(0,Math.min(page,pages-1))
 box.replaceChildren();box.scrollTop=0;box.className=view===0&&all.length?'grid':''
 if(!all.length){
  const empty=element(box,'div','','welcome')
  element(empty,'h2',books.length?'没有匹配的资料':'把书架搬进 ANote')
  element(empty,'p',books.length?'试试其他分类或关键词。':'选择电脑上的文件夹，按原位置阅读书籍和文档。可以为同一本书添加多个分类，源文件保持原样。')
  if(!books.length)button(empty,'＋ 添加文件夹',$('addRoot').onclick,'primary')
 }
 for(const b of all.slice(bookPage*60,bookPage*60+60)){
  const card=element(box,'div','',view===0?'book':'fileRow')
  card.dataset.layoutKey=b.id
  if(view!==0){
   const mini=element(card,'span','','miniJacket')
   mini.setAttribute('aria-hidden','true')
   paintJacket(mini,b,true)
  }
  const open=button(card,view===0?'':view===1?b.relative:b.name,()=>readBook(b),view===0?'cover':'')
  open.title=b.root+'\\'+b.relative
  if(view===2)open.textContent=bookLabel(b)
  const state=db.books[b.id]
  if(view===0){
   renderVolume(card,open,b,state)
  }else if(view===2){
   element(card,'small',b.ext.toUpperCase()+' · '+(b.size/1048576).toFixed(2)+' MB')
   element(card,'small',state?.page?'上次阅读 · '+state.page:'未读')
  }
  if(view!==0){
   const labels=state?.folders.join(' · ')||'＋ 分类'
   button(card,labels,()=>pick(b)).title=labels
  }
 }
 const pager=$('pager');pager.replaceChildren()
 if(pages>1)button(pager,'上一页',()=>showBooks(bookPage-1)).disabled=bookPage===0
 element(pager,'span',all.length+' 份资料'+(pages>1?'　'+(bookPage+1)+' / '+pages:''))
 if(pages>1)button(pager,'下一页',()=>showBooks(bookPage+1)).disabled=bookPage+1>=pages
}
function bookQuery(){return $('bookScope').value==='text'?'':$('findBook').value}
$('findBook').oninput=()=>{if($('bookScope').value==='title')rearrangeBooks()}
$('bookScope').onchange=()=>{
 const text=$('bookScope').value==='text'
 $('findBook').placeholder=text?'输入关键词，回车检索':'书架、书名或作者'
 $('full').title=text?'全文检索':'搜索书目'
 $('full').setAttribute('aria-label',$('full').title)
 rearrangeBooks();$('findBook').focus()
}
$('findBook').onkeydown=e=>{
 if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('full').click()}
}
$('libraryMore').onclick=e=>contextMenu(e,[
 ['expandTree','刷新资料',()=>$('refresh').click()],
 ['notesMode','资料来源',()=>studio.open('origins')],
 ['tag','关联图',()=>$('graph').click()],null,
 ['appearance','书架外观',stacks.styleMenu()],
 ['menu','浏览书架时固定分类栏',()=>stacks.pinSidebar(),stacks.pinned()]
])
$('rootFilter').onchange=()=>rearrangeBooks()
$('kind').onchange=()=>rearrangeBooks(true)

function plain(doc){
 doc.querySelectorAll('script,style,noscript,head').forEach(x=>x.remove())
 doc.querySelectorAll('p,div,h1,h2,h3,br,li,tr').forEach(x=>x.append('\n'))
 return (doc.body||doc.documentElement).textContent.replace(/\n\s*\n+/g,'\n\n').trim()
}
const decode=buf=>{
 try{return new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{return new TextDecoder('gb18030').decode(buf)}
}
async function resourceBlob(b){
 const res=await fetch('resource/'+b.id)
 if(!res.ok)throw Error('未找到原文件，请刷新书库。')
 return res.blob()
}
async function loadDoc(b,reading=false){
 const entry=byId.get(b.id)||b
 if(entry.state&&entry.state!=='ok'||entry.changed)throw Error('文件状态异常，请在工作台 → 资料来源中核对。')
 const ext=b.ext
 if(ext==='pdf'){
  const pdf=await import('./pdfjs-dist/build/pdf.min.mjs')
  pdf.GlobalWorkerOptions.workerSrc=location.origin+'/pdfjs-dist/build/pdf.worker.min.mjs'
  const base=location.origin+'/pdfjs-dist/'
  // Only an explicit read starts the worker alongside the validated resource request.
  // PDF.js owns its default worker, but an injected worker belongs to this document.
  const worker=reading?new pdf.PDFWorker():null
  try{
   const [data]=await Promise.all([resourceBlob(b).then(blob=>blob.arrayBuffer()),worker?.promise])
   const file=await pdf.getDocument({data,worker,cMapUrl:base+'cmaps/',cMapPacked:true,useWorkerFetch:false,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false}).promise
   const dispose=async()=>{try{await file.destroy()}finally{worker?.destroy()}}
   return {pdf,file,count:file.numPages,dispose,text:async i=>(await (await file.getPage(i)).getTextContent()).items.map(x=>x.str).join('')}
  }catch(error){worker?.destroy();throw error}
 }
 const blob=await resourceBlob(b)
 if(['epub','mobi','azw','azw3','fb2'].includes(ext)){
  const {makeBook}=await import('./foliate-js/view.js')
  const book=await makeBook(new File([blob],b.name))
  return {count:book.sections.length,cover:()=>book.getCover?.(),dispose:()=>book.destroy?.(),text:async i=>plain(await book.sections[i-1].createDocument())}
 }
 if(['docx','pptx'].includes(ext)){
  const zip=await import('./foliate-js/vendor/zip.js')
  zip.configure({useWebWorkers:false})
  const reader=new zip.ZipReader(new zip.BlobReader(blob))
  const entries=(await reader.getEntries()).filter(e=>/^(word\/document|ppt\/slides\/slide\d+)\.xml$/.test(e.filename)).sort((a,b)=>a.filename.localeCompare(b.filename,'en',{numeric:true}))
  return {count:entries.length,dispose:()=>reader.close(),text:async i=>{
   const xml=new DOMParser().parseFromString(await entries[i-1].getData(new zip.TextWriter()),'application/xml')
   return Array.from(xml.getElementsByTagNameNS('*','p'),p=>p.textContent).join('\n')
  }}
 }
 if(['doc','ppt'].includes(ext))throw Error('旧版 Office 文档请先另存为 DOCX、PPTX 或 PDF。')
 if(['jpg','jpeg','png','webp','avif','gif','bmp'].includes(ext)){
  const image=URL.createObjectURL(blob.slice(0,blob.size,'image/'+(ext==='jpg'?'jpeg':ext)))
  return {count:1,image,dispose:()=>URL.revokeObjectURL(image)}
 }
 let text=decode(await blob.arrayBuffer())
 if(['html','htm'].includes(ext))text=plain(new DOMParser().parseFromString(text,'text/html'))
 return {count:Math.max(1,Math.ceil(text.length/12000)),text:async i=>text.slice(12000*(i-1),12000*i)}
}
let loaded,readingPage=1
function drawTabs(){
 $('tabs').replaceChildren()
 $('documents').hidden=!tabs.length
 for(const b of tabs){
  const selected=active===b&&!$('reader').hidden
  const tab=element($('tabs'),'div','',selected?'bookTab selected':'bookTab')
  const a=button(tab,bookLabel(b),()=>{if(!selected)readBook(b)},'tabTitle')
  a.setAttribute('aria-pressed',String(selected))
  a.title=b.name
  function close(){
   const at=tabs.indexOf(b)
   if(at<0)return
   tabs.splice(at,1)
   if(selected){if(tabs.length)readBook(tabs[at]||tabs.at(-1));else mode('shelf')}
   else drawTabs()
  }
  const x=button(tab,'',close,'tabClose')
  x.title='关闭 '+b.name
  x.setAttribute('aria-label',x.title)
  tab.onauxclick=e=>{if(e.button===1)close()}
 }
 $('tabs').querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
async function readBook(b,page,dual=document.body.classList.contains('dual')){
 window.deskTabs?.remember()
 if(!b)return alert('原文件不在当前书库中，请重新添加原目录。')
 b=byId.get(b.id)||b
 if(b.state&&b.state!=='ok')return alert('资料暂不可用，请在工作台的资料来源中检查。阅读记录仍保留。')
 if(b.changed)return alert('文件内容已改变，旧页码、书签和摘录可能失效。请在资料来源中核对版本后再阅读。')
 const token=++generation
 if($('reader').hidden)$('formatPanel').open=false
 mode('reader')
 document.body.classList.toggle('dual',dual)
 fitReadingSplit()
 $('split').textContent=dual?'专注阅读':'分屏笔记'
 active=b
 $('bookTitle').title=b.name
 $('bookTitle').textContent=bookLabel(b)
 const at=tabs.findIndex(t=>t.id===b.id)
 if(at<0)tabs.push(b);else tabs[at]=b
 drawTabs()
 $('paper').textContent='正在打开…';$('caption').textContent=b.name;$('readProgress').hidden=true
 loaded?.dispose?.();loaded=null
 try{
  const doc=await loadDoc(b,true)
  if(token!==generation){doc.dispose?.();return}
  if(!doc.count)throw Error('没有可阅读的内容')
  loaded=doc
  doc.entering=true
  Object.assign(record(b),{lastRead:Date.now(),total:doc.count});change()
  zoom=doc.pdf?(pdfScales.get(b.id)??1):1
  $('ocr').hidden=$('pdfZoom').hidden=!doc.pdf
  updateZoom()
  await turn(page||record(b).page||1)
  if(loaded===doc){
   window.study?.reading()
   const key=[b.id,b.size,b.stamp].join('/')
   if(doc.pdf&&b.size>32*1024*1024&&!thumbnails.has(key)){
    thumbnail(b,doc).then(src=>{
     if(!src)return
     if(thumbnails.size>=80)thumbnails.delete(thumbnails.keys().next().value)
     thumbnails.set(key,src)
     if(!$('today').hidden)window.study?.recents()
    }).catch(()=>{})
   }
  }
  window.deskTabs?.sync()
 }catch(e){if(token===generation)$('paper').textContent='无法打开此资料。'+e.message}
}
$('prior').onclick=()=>turn(readingPage-1)
$('following').onclick=()=>turn(readingPage+1)
$('page').onchange=e=>turn(+e.target.value)
const pdfScales=new Map()
const steps=[.1,.15,.2,.25,.3,.35,.4,.45,.5,.55,.6,.7,.8,.9,1,1.1,1.25,1.5,1.75,2,2.5,3]
for(const factor of steps){
 if(factor!==1)$('pdfZoom').add(new Option(Math.round(factor*100)+'%',factor))
}
function updateZoom(){
 $('pdfZoom').value=String(zoom)
 $('minus').disabled=zoom!=='fit'&&zoom<=(loaded.pdf ? .1 : .6)
 $('expand').disabled=zoom!=='fit'&&zoom>=3
}
function setZoom(value,anchor){
 if(!loaded||value===zoom)return
 zoom=value
 if(loaded.pdf)pdfScales.set(active.id,zoom)
 updateZoom()
 return turn(readingPage,true,anchor)
}
function zoomStep(direction,anchor){
 if(!loaded)return
 if(!loaded.pdf)return setZoom(Math.max(.6,Math.min(3,zoom+direction*.15)),anchor)
 const paper=$('paper')
 const sheet=anchor?.sheet||paper.querySelector('[data-page="'+readingPage+'"]')
 const factor=zoom==='fit'?(sheet?.offsetWidth||1)/(paper.clientWidth-28):zoom
 return setZoom(direction>0?steps.find(s=>s>factor+.002)??3:steps.findLast(s=>s<factor-.002)??.1,anchor)
}
let wheelDelta=0,lastWheel=0
$('paper').addEventListener('wheel',e=>{
 if(!e.ctrlKey||!loaded||!e.deltaY)return
 e.preventDefault()
 // Accumulate small precision-wheel events without skipping multiple zoom steps.
 if(e.timeStamp-lastWheel>180||wheelDelta*e.deltaY<0)wheelDelta=0
 lastWheel=e.timeStamp
 wheelDelta+=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?300:1)
 if(Math.abs(wheelDelta)<24)return
 const direction=-Math.sign(wheelDelta)
 wheelDelta=0
 const paper=$('paper')
 const sheet=loaded.pdf?(document.elementFromPoint(e.clientX,e.clientY)?.closest('.sheet')||
   paper.querySelector('[data-page="'+readingPage+'"]')):paper.querySelector('img,.prose')
 if(!sheet)return
 const rect=sheet.getBoundingClientRect()
 if(!rect.width||!rect.height)return
 const x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))
 const y=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))
 zoomStep(direction,{sheet,restore(target){
  const next=target.getBoundingClientRect()
  paper.scrollLeft+=next.left+x*next.width-e.clientX
  paper.scrollTop+=next.top+y*next.height-e.clientY
 }})
},{passive:false})
$('minus').onclick=()=>zoomStep(-1)
$('expand').onclick=()=>zoomStep(1)
$('pdfZoom').onchange=e=>setZoom(e.target.value==='fit'?'fit':Number(e.target.value))
$('backShelf').onclick=()=>mode('shelf')
$('endReading').onclick=()=>mode('notes')
$('split').onclick=()=>{
 const dual=document.body.classList.toggle('dual')
 fitReadingSplit()
 $('split').textContent=dual?'专注阅读':'分屏笔记'
 if(dual&&!current&&db.notes.length)openNote(db.notes[0])
 if(loaded?.pdf)turn(readingPage,true)
}
$('resize').onpointerdown=e=>$('resize').setPointerCapture(e.pointerId)
$('resize').onpointermove=e=>{
 if(!$('resize').hasPointerCapture(e.pointerId))return
 const left=$('reader').getBoundingClientRect().left
 const fraction=Math.max(.2,Math.min(.8,(e.clientX-left)/(innerWidth-left-5)))
 document.body.style.setProperty('--readerWeight',fraction/(1-fraction))
}
$('resize').onlostpointercapture=()=>{
 const weight=document.body.style.getPropertyValue('--readerWeight')
 if(weight)localStorage.setItem('anote.readerWeight',weight)
 if(loaded?.pdf)turn(readingPage,true)
}
const savedWeight=Number(localStorage.getItem('anote.readerWeight'))
if(savedWeight>=.25&&savedWeight<=4.01)document.body.style.setProperty('--readerWeight',savedWeight)
$('resize').title='拖动调整分屏比例，双击恢复默认'
$('resize').ondblclick=()=>{
 document.body.style.removeProperty('--readerWeight')
 localStorage.removeItem('anote.readerWeight')
}
function lookup(title){
 $('lookupTitle').textContent=title;$('lookupList').replaceChildren();$('lookup').showModal();return $('lookupList')
}
$('bookmark').onclick=()=>{
 if(!loaded)return
 const marks=record(active).marks
 const box=lookup('书签 · '+active.name)
 button(box,(marks.includes(readingPage)?'移除':'添加')+'当前位置',()=>{
  if(marks.includes(readingPage))marks.splice(marks.indexOf(readingPage),1);else marks.push(readingPage)
  $('bookmark').classList.toggle('active',marks.includes(readingPage));change();$('lookup').close()
 })
 for(const i of marks.sort((a,b)=>a-b))button(box,'第 '+i+' 页 / 节',()=>{$('lookup').close();turn(i)})
}
function pageRange(page,endPage){
 return endPage>page?page+'–'+endPage:String(page)
}
function references(){
 window.scheduleWriting?.()
 const box=$('references');box.replaceChildren()
 const related=$('related'),count=current?.links?.length||0
 related.hidden=!count
 related.replaceChildren(icon('bookOpen'),'关联资料 '+count,icon('arrow'))
 if(!count)related.setAttribute('aria-expanded','false')
 for(const link of current?.links||[]){
  const chip=element(box,'div','','bookTab reference')
  const a=button(chip,'↗ '+link.name+(link.page?' · '+pageRange(link.page,link.endPage):''),()=>readBook(byId.get(link.id),link.page,true),'tabTitle')
  a.title=link.quote||'打开关联资料'
  const x=button(chip,'',()=>{current.links=current.links.filter(x=>x!==link);change();references()},'tabClose')
  x.title='解除关联，保留正文'
  x.setAttribute('aria-label','解除与'+link.name+'的关联')
 }
}
function associate(quote,page=readingPage,endPage=page){
 if(!loaded)return
 const link={id:active.id,name:active.name,page,quote}
 if(endPage>page)link.endPage=endPage
 const unit=loaded.pdf?' 页':' 节'
 function attach(n){
  $('linkDialog').close()
  if(n)openNote(n);else create()
  current.links??=[]
  if(!current.links.some(l=>l.id===link.id&&l.page===link.page&&(l.endPage||l.page)===endPage&&l.quote===quote))current.links.push(link)
  if(quote){
   capture()
   const source='《'+link.name+'》 · 第 '+pageRange(page,endPage)+unit
   const body=current.body.trimEnd()+'\n\n'+quoteMarkdown(quote,source)+'\n\n'
   editor.setValue(body);edit({body})
   window.study?.excerpt(quote)
  }
  change();references()
  if(!document.body.classList.contains('dual'))$('split').click()
  const attached=current
  if(quote)requestAnimationFrame(()=>{
   if(current===attached)Array.from(editorRoot().querySelectorAll('blockquote')).at(-1)?.scrollIntoView({block:'nearest'})
  })
 }
 function targets(){
  const target=$('targets');target.replaceChildren()
  const notes=db.notes.filter(n=>n.title.toLowerCase().includes($('noteQuery').value.toLowerCase())).sort((a,b)=>b.time-a.time)
  for(const n of notes.slice(0,100))button(target,(n===current?'当前 · ':'')+(n.title||'无标题'),()=>attach(n))
 }
 $('noteQuery').value='';$('noteQuery').oninput=targets;targets()
 $('newTarget').onclick=()=>attach(null)
 $('linkDialog').showModal()
}
$('connect').onclick=()=>associate('')
$('ocr').onclick=()=>loaded?.flow?.recognize(readingPage,true)
$('quote').onmousedown=e=>e.preventDefault()
$('quote').onclick=()=>excerptFromPaper()
function selectedPassage(){
 const selection=getSelection()
 if(!loaded||!$('paper').contains(selection.anchorNode)||!$('paper').contains(selection.focusNode)||!selection.toString().trim())return []
 if(loaded.pdf){
  const range=selection.getRangeAt(0)
  const pages=Array.from($('paper').querySelectorAll('.textLayer'))
   .filter(layer=>range.intersectsNode(layer))
   .map(layer=>({page:Number(layer.closest('.sheet').dataset.page),text:pdfExcerpt(layer,range)}))
   .filter(p=>p.text)
  if(pages.length)return pages
 }
 return [{page:readingPage,text:selection.toString().trim()}]
}
async function excerptFromPaper(review=false){
 if(!loaded)return
 const pages=selectedPassage()
 if(pages.length){
  if(pages.length===1&&!review)return associate(pages[0].text,pages[0].page)
  for(let i=1;i<pages.length;i++){
   if(pages[i].page!==pages[i-1].page+1)
    return alert('第 '+(pages[i-1].page+1)+' 页没有可摘录的文字。请先识别该页，或从第一页的选区开始，右键选择「编辑或跨页摘录」逐页续接。')
  }
  return reviewExcerpt(pages[0].page,pages.at(-1).page,pages.map(p=>p.text).reduce(joinPageText))
 }
 if(!loaded.pdf)return alert('请先在阅读区选中要摘录的文字。')
 const page=readingPage,doc=loaded
 const sheet=$('paper').querySelector('[data-page="'+page+'"]')
 if(!sheet)return
 await sheet.pending
 let layer=sheet.querySelector('.textLayer')
 const stillHere=()=>loaded===doc&&readingPage===page&&sheet.isConnected&&!$('excerpt').open
 if(!stillHere())return
 if(!layer?.textContent.trim()){
  if($('ocr').disabled)return
  layer=await doc.flow.recognize(page)
  if(!stillHere())return
 }
 const text=layer?.textContent.trim()?pdfExcerpt(layer):''
 if(!text.trim())return reviewExcerpt(page,page,'','manual')
 reviewExcerpt(page,page,text,layer.dataset.engine||'native')
}
function reviewExcerpt(page,endPage,text,engine){
 const doc=loaded,area=$('excerptText'),history=[],drafts=new Map()
 area.value=text
 area.scrollTop=0
 const sheet=$('paper').querySelector('[data-page="'+page+'"]')
 const names={windows:'Windows OCR',tesseract:'Tesseract',native:'PDF 原文',manual:'未识别到文字，请手动输入本页摘录'}
 function updateChoice(){
  $('excerptTitle').textContent='摘录第 '+pageRange(page,endPage)+(doc.pdf?' 页':' 节')
  $('ocrName').textContent=endPage>page?'已合并为一条引用，可在页缝处手动分段':names[engine]||'选中文字'
  $('extendExcerpt').hidden=!doc.pdf||endPage>=doc.count
  $('undoExtend').hidden=!history.length
  $('retryOcr').hidden=!engine||engine==='manual'||endPage!==page
  $('retryOcr').textContent=engine==='native'?'尝试本地识别':'改用 '+names[engine==='windows'?'tesseract':'windows']
 }
 function busy(value){
  for(const el of $('excerpt').querySelectorAll('button'))el.disabled=value
  area.readOnly=value
  $('excerpt').oncancel=value?e=>e.preventDefault():null
 }
 updateChoice()
 $('extendExcerpt').onclick=async()=>{
  if(doc!==loaded||endPage>=doc.count||area.readOnly)return
  if(!area.value.trim()){area.focus();$('ocrName').textContent='请保留当前页要引用的内容';return}
  const next=endPage+1
  busy(true)
  $('ocrName').textContent='正在读取第 '+next+' 页…'
  try{
   await turn(next)
   const nextSheet=$('paper').querySelector('[data-page="'+next+'"]')
   let layer=nextSheet?.querySelector('.textLayer')
   if(!layer?.textContent.trim()&&loaded===doc){
    $('ocrName').textContent='正在本地识别第 '+next+' 页…'
    layer=await doc.flow.recognize(next)
   }
   const addition=layer&&pdfExcerpt(layer)
   if(!addition||loaded!==doc){
    $('ocrName').textContent='第 '+next+' 页未读到文字，已保留原摘录。'
    return
   }
   const before=area.value
   history.push(before)
   endPage=next
   area.value=joinPageText(before,addition)
   updateChoice()
   area.setSelectionRange(area.value.length-addition.length,area.value.length-addition.length)
   area.focus()
  }finally{busy(false)}
 }
 $('undoExtend').onclick=async()=>{
  if(!history.length||area.readOnly)return
  area.value=history.pop()
  endPage--
  updateChoice()
  await turn(endPage)
 }
 $('retryOcr').onclick=async()=>{
  drafts.set(engine,$('excerptText').value)
  busy(true)
  $('ocrName').textContent='正在本地识别…'
  try{
   const newLayer=await doc.flow.recognize(page,true)
   if(!newLayer){$('ocrName').textContent=sheet?.hint||'识别失败，已保留原文';return}
   engine=newLayer.dataset.engine
   $('excerptText').value=drafts.get(engine)??pdfExcerpt(newLayer)
   updateChoice()
  }finally{busy(false)}
 }
 $('mergeLines').onclick=()=>{
  const area=$('excerptText')
  const start=area.selectionStart,end=area.selectionEnd
  const original=start===end?area.value:area.value.slice(start,end)
  const merged=original.replace(/\s*\n\s*/g,(match,index,str)=>
   /[a-z0-9]/i.test(str[index-1]||'')&&/[a-z0-9]/i.test(str[index+match.length]||'')?' ':'')
  area.setRangeText(merged,start===end?0:start,start===end?area.value.length:end,'select')
  area.focus()
 }
 $('excerptConfirm').onclick=()=>{
  const text=$('excerptText').value.trim()
  if(!text)return
  $('excerpt').close();associate(text,page,endPage)
 }
 $('excerpt').showModal()
 if(engine==='manual')area.focus()
}
$('graph').onclick=()=>{
 const box=lookup('笔记与资料 · 关联图')
 const visible=new Set(filtered().map(b=>b.id))
 const edges=db.notes.flatMap(n=>(n.links||[]).filter(l=>visible.has(l.id)).map(l=>({n,l})))
 if(!edges.length){box.textContent='当前范围没有关联。打开资料，点击「关联」或「摘录」即可创建。';return}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 box.append(svg)
 const shown=edges.slice(0,80)
 const left=[...new Set(shown.map(e=>e.n))],right=[...new Set(shown.map(e=>e.l.id))]
 const height=Math.max(left.length,right.length)*46+44
 svg.setAttribute('viewBox','0 0 680 '+height)
 function draw(type,attrs,text=''){
  const el=document.createElementNS(svg.namespaceURI,type)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  el.textContent=text;svg.append(el);return el
 }
 const y=i=>32+46*i
 for(const {n,l} of shown)draw('line',{x1:220,y1:y(left.indexOf(n)),x2:460,y2:y(right.indexOf(l.id)),stroke:'#84a699','stroke-width':1.5})
 function node(x,i,text,fn){
  draw('circle',{cx:x,cy:y(i),r:6,fill:x===220?'#25614a':'#9d6839'})
  draw('text',{x:x===220?207:473,y:y(i)+5,'text-anchor':x===220?'end':'start'},text.length>15?text.slice(0,14)+'…':text).onclick=()=>{$('lookup').close();fn()}
 }
 left.forEach((n,i)=>node(220,i,n.title||'无标题',()=>{mode('notes');category='';openNote(n)}))
 right.forEach((id,i)=>node(460,i,byId.get(id).name,()=>readBook(byId.get(id))))
 element(box,'small','左侧为笔记，右侧为资料。点击名称打开。显示当前范围的前 80 条关联。')
}
$('full').onclick=()=>$('bookScope').value==='text'?searchBooks($('findBook').value):rearrangeBooks()
async function searchBooks(text,global=false){
 const q=text.trim().toLowerCase()
 if(!q){$('findBook').focus();return alert('请先在书库搜索框内输入关键词。')}
 const box=lookup('全文检索 · '+q)
 const summary=element(box,'small')
 let count=0,skipped=0,index=0
 const list=global?books:books.filter(b=>(!$('rootFilter').value||b.root===$('rootFilter').value)&&contains(db.books[b.id]||{folders:[]},category))
 const running=()=>summary.isConnected&&$('lookup').open&&count<100
 function match(name,text,open){
  const pos=text.toLowerCase().indexOf(q)
  if(pos<0)return
  count++
  button(box,name+'　'+text.slice(Math.max(0,pos-26),pos+50),()=>{$('lookup').close();open()})
 }
 for(const n of global?[]:db.notes.filter(n=>contains(n,category))){
  if(!running())break
  match('笔记 · '+n.title,n.title+' '+n.body,()=>{mode('notes');openNote(n)})
 }
 for(const b of list){
  if(!running())break
  summary.textContent='正在检索 '+(++index)+' / '+list.length+' · '+b.name+'　关闭窗口停止'
  let doc
  try{
   doc=await loadDoc(b)
   if(!doc.text){skipped++;continue}
   for(let i=1;i<=doc.count&&running();i++){
    match(b.name+' · '+i,await doc.text(i),()=>readBook(b,i))
   }
  }catch{skipped++}finally{doc?.dispose?.()}
 }
 summary.textContent='匹配 '+count+' 条（最多显示 100 条） · 跳过 '+skipped+' 份图片或不可读文件'
}


