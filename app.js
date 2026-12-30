const $=id=>document.getElementById(id)
const bridge=window.chrome.webview, pending=new Map()
let serial=0,db,current,category='',timer,dirty=false,saving,uploads=0,closing=false
const status=(s,error=false)=>{
 const label=$('status')
 label.textContent=s
 label.classList.toggle('error',error)
 label.classList.toggle('saved',s==='已保存到本机'||s==='本地笔记')
}
function request(action,args={}){
 return new Promise((resolve,reject)=>{
  const id=++serial
  pending.set(id,{resolve,reject})
  bridge.postMessage({id,action,...args})
 })
}
bridge.addEventListener('message',async({data})=>{
 if(data.action==='closing'){
  if(closing)return
  closing=true
  if(uploads)status('附件正在写入，请稍后关闭',true)
  else if(await flush()){
   await mirrorTask
   await window.study?.checkpoint()
   if(prefs?.studyLog)await mirror(false)
   window.deskTabs?.remember()
   bridge.postMessage({id:0,action:'close'})
  }
  else if(confirm('保存失败，关闭将丢失未保存内容。仍要退出吗？'))bridge.postMessage({id:0,action:'close'})
  closing=false
  return
 }
 const entry=pending.get(data.id)
 if(!entry)return
 pending.delete(data.id)
 if(data.error)entry.reject(new Error(data.error))
 else entry.resolve(data.value)
})
const pendingNotes=new WeakSet()
function noteLabel(n){
 const title=n.title?.trim()
 if(title)return title
 const line=(n.body||'').slice(0,1200).split(/\r?\n/).map(s=>s.replace(/^\s*[*#>_~-]*\s*/,'').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').trim()).find(Boolean)
 return line?line.slice(0,48)+(line.length>48?'…':''):n.links?.[0]?.name||'无标题'
}
function change(){
 if(pendingNotes.has(current)&&(current.title.trim()||current.body.trim()||current.links?.length||current.relatedNotes?.length)){
  pendingNotes.delete(current)
  db.notes.push(current);visitNote(current)
  renderTree()
  window.deskTabs?.sync()
 }
 window.connections?.invalidate()
 dirty=true;status('等待保存…');clearTimeout(timer);timer=setTimeout(flush,450)
}
async function flush(){
 capture()
 if(saving)return saving
 if(!dirty)return true
 saving=(async()=>{
  try{
   while(dirty){
    clearTimeout(timer);dirty=false;status('保存中…')
    db.rev=await request('save',{data:JSON.stringify(db)})
   }
   status('已保存到本机')
   mirror(false)
   $('retry').hidden=$('copy').hidden=true
   return true
  }catch(e){
   dirty=true;status('保存失败 · '+e.message,true)
   $('retry').hidden=$('copy').hidden=false
   return false
  }finally{saving=null}
 })()
 return saving
}
function capture(){
 if(!current)return
 const body=editor.getValue()
 if(current.body!==body)edit({body})
}
function element(parent,tag,text='',cls=''){
 const el=document.createElement(tag)
 el.textContent=text;el.className=cls;parent.append(el);return el
}
function button(parent,text,fn,cls=''){
 const b=element(parent,'button',text,cls);b.onclick=fn;return b
}
function under(path,root){return path===root||path.startsWith(root+'/')}
function contains(note,f){
 if(f===null)return !note.folders.length
 return !f||note.folders.some(path=>under(path,f))
}
const categoryName=f=>f===null?'未分类':f||'全部笔记'
const ordered=()=>db.folders.slice().sort((a,b)=>a.localeCompare(b,'zh-CN'))
function choose(f){
 category=f;$('search').value=''
 if(isShelf()){render();return}
 const all=matches()
 openNote(all.includes(current)?current:all[0])
}
function render(reuseRoom=false,filterShelf=false){
 window.connections?.invalidate()
 renderTree()
 $('tags').replaceChildren()
 if(current){
  const folders=current.folders
  const label=folders.length?folders[0].split('/').at(-1)+(folders.length>1?' +'+(folders.length-1):''):'添加分类'
  const place=button($('tags'),'',pick)
  place.id='place';place.append(icon('tag'));element(place,'span',label)
  place.title=folders.length?folders.join('、')+' · 修改所属分类':'添加分类'
 }
 references()
 window.knowledgeHub?.extras()
 window.connections?.mentions()
 window.deskTabs?.sync()
 window.refreshWriting?.()
 if(isShelf()){
  if(filterShelf)rearrangeBooks()
  else showBooks(0,reuseRoom===true)
 }
}
function matches(){
 const q=$('search').value.trim().toLowerCase()
 return db.notes.filter(n=>contains(n,category)&&(n.title+' '+n.body).toLowerCase().includes(q)).sort((a,b)=>b.time-a.time)
}
let recentIds=[]
try{const ids=JSON.parse(localStorage.getItem('anote.recentNotes'));if(Array.isArray(ids))recentIds=ids.slice(0,12)}catch{}
function visitNote(n){
 recentIds=[n.id,...recentIds.filter(id=>id!==n.id)].slice(0,12)
 try{localStorage.setItem('anote.recentNotes',JSON.stringify(recentIds))}catch{}
}
function openNote(n){
 if(current!==n){
  window.deskTabs?.remember()
  if(current&&(pendingNotes.has(current)||db.notes.includes(current)))capture()
  current=n
  window.pageMotion?.sync()
  if(n){if(!pendingNotes.has(n))visitNote(n);$('title').value=n.title;editor.setValue(n.body,true)}
  $('writing').scrollTop=0
 }
 $('empty').hidden=!!n
 $('attach').hidden=$('remove').hidden=document.querySelector('article').hidden=!n
 render()
}
function create(){
 if(!db)return
 if(isShelf())mode('notes')
 revealEditor()
 revealPath(category)
 const n={id:crypto.randomUUID(),title:'',body:'',folders:category?[category]:[],time:Date.now()}
 pendingNotes.add(n);$('search').value='';openNote(n);$('title').focus()
}
function edit(data){if(current){Object.assign(current,data,{time:Date.now()});refreshNote(data);if(!pendingNotes.has(current)||current.title.trim()||current.body.trim())change();window.scheduleWriting?.()}}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
function confirmAction(title,details,fn){
 $('question').textContent=title;$('detail').textContent=details
 $('accept').onclick=()=>{$('confirmBox').close();fn()}
 $('confirmBox').showModal()
}
function manage(f){
 $('selected').textContent=f
 $('child').onclick=()=>{$('manage').close();nameFolder(f)}
 $('rename').onclick=()=>{$('manage').close();nameFolder(f.split('/').slice(0,-1).join('/'),f)}
 $('discard').onclick=()=>{
  $('manage').close()
  const total=db.folders.filter(x=>under(x,f)).length-1
  const affected=db.notes.filter(n=>contains(n,f)).length
  confirmAction('删除「'+f+'」？','同时删除 '+total+' 个子分类。保留涉及的 '+affected+' 篇笔记及其附件和其他分类。失去全部分类的笔记可在「未分类」找到。',()=>{
   db.folders=db.folders.filter(x=>!under(x,f))
   for(const n of db.notes)n.folders=n.folders.filter(x=>!under(x,f))
   for(const b of Object.values(db.books))b.folders=b.folders.filter(x=>!under(x,f))
   if(category&&under(category,f))category=''
   render();change()
  })
 }
 $('manage').showModal()
}
function nameFolder(parent='',old=''){
 $('heading').textContent=old?'重命名分类':'新建分类'
 $('parent').replaceChildren(new Option('无（顶层分类）',''),...ordered().map(f=>new Option(f,f)))
 $('parent').value=parent;$('parent').disabled=!!old
 $('name').value=old.split('/').at(-1);$('error').textContent=''
 $('folderForm').onsubmit=e=>{
  e.preventDefault()
  const base=$('parent').value,name=$('name').value.trim(),full=base?base+'/'+name:name
  if(!name||/[<>:"/\\|?*\x00-\x1f]|\.$/.test(name)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)){
   $('error').textContent='请输入有效的 Windows 文件夹名称';return
  }
  if(['assets','anote.json','未分类','全部笔记',...db.folders.filter(f=>f!==old).map(f=>f.toLowerCase())].includes(full.toLowerCase())){
   $('error').textContent='该分类名称已使用，请换一个名称';return
  }
  $('naming').close()
  if(old){
   const move=f=>f&&under(f,old)?full+f.slice(old.length):f
   db.folders=db.folders.map(move)
   for(const n of db.notes)n.folders=n.folders.map(move)
   for(const b of Object.values(db.books))b.folders=b.folders.map(move)
   collapsed=new Set([...collapsed].map(move));category=move(category);render()
  }else{
   db.folders.push(full)
   if($('picker').open){option(full,true);render()}
   else {revealPath(full);choose(full)}
  }
  change()
 }
 $('naming').showModal();$('name').select();$('name').focus()
}
function option(f,checked){
 const label=element($('options'),'label')
 const box=element(label,'input');box.type='checkbox';box.value=f;box.checked=checked
 element(label,'span',f.replaceAll('/',' › '))
 if(checked)label.scrollIntoView({block:'nearest'})
}
let pickingBook,pickingNote
function pick(book,note=current){
 pickingNote=note
 pickingBook=book?.id?book:null
 $('picker').querySelector('h3').textContent=pickingBook?'资料分类 · '+book.name:'笔记分类'
 const selected=pickingBook?record(book):pickingNote
 $('options').replaceChildren()
 for(const f of ordered())option(f,selected.folders.includes(f))
 $('picker').showModal()
}
$('apply').onclick=()=>{
 $('picker').close()
 if(pickingBook){
  record(pickingBook).folders=Array.from($('options').querySelectorAll(':checked'),b=>b.value)
  change();render();return
 }
 const selection=Array.from($('options').querySelectorAll(':checked'),b=>b.value)
 if(pickingNote!==current){pickingNote.folders=selection;change();render();return}
 edit({folders:selection})
 if(!contains(current,category))category=current.folders.length?'':null
 render()
}
$('folder').onclick=$('addHere').onclick=()=>nameFolder()
initSidebar()
$('create').onclick=$('start').onclick=create
$('search').oninput=renderTree
$('title').oninput=e=>{
 if(current&&current.title!==e.target.value)window.connections?.beforeRename()
 const title=e.target.value.replace(/[\r\n]+/g,' ')
 if(title!==e.target.value)e.target.value=title
 edit({title})
}
$('remove').onclick=e=>noteMenu(e,current)
async function upload(files){
 const note=current
 if(!note)return null
 uploads++
 try{
  for(const file of Array.from(files)){
   if(file.size>52428800){alert('单个附件最多 50 MB');continue}
   const ext=file.name.toLowerCase().match(/\.([a-z0-9]{1,12})$/)?.[1]||'bin'
   const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
   })
   const url=await request('upload',{ext,data})
   const md='\n\n'+(/^(jpg|jpeg|png|gif|webp|avif)$/.test(ext)?'!':'')+'['+file.name.replace(/[\[\]\\]/g,'_')+']('+url+')\n\n'
   if(current===note){editor.focus();editor.insertValue(md,true);edit({body:editor.getValue()})}
   else{note.body+=md;change()}
  }
 }catch(e){alert('附件写入失败，'+e.message)}finally{uploads--}
 return null
}
$('attach').onclick=()=>$('files').click()
$('files').onchange=async e=>{await upload(e.target.files);e.target.value=''}
$('editor').addEventListener('click',e=>{
 const link=e.target.closest('a')
 if(!link)return
 e.preventDefault()
 const path=link.getAttribute('href')||''
 if(path.startsWith('assets/'))request('attachment',{path,name:link.textContent}).catch(e=>alert(e.message))
},true)
$('retry').onclick=flush
$('copy').onclick=async()=>{await navigator.clipboard.writeText(JSON.stringify(db));status('笔记库已复制，请粘贴到文本文件中')}
$('backup').onclick=async()=>{
 if(uploads)return alert('请等待附件写入完成')
 if(!db||!await flush())return
 try{if(await request('export',{study:prefs?.studyLog?study.snapshot():null}))status('已导出 ZIP 备份')}catch(e){alert('导出失败，'+e.message)}
}
document.onkeydown=e=>{
 if(!e.ctrlKey||document.querySelector('dialog[open]'))return
 if(e.code==='Backslash'){e.preventDefault();$('menu').click()}
 if(e.shiftKey&&e.code==='KeyF'){e.preventDefault();$('quickSearch').click()}
 if(e.key==='s'){e.preventDefault();flush()}
 if(e.key==='n'){e.preventDefault();create()}
}
const editor=new Vditor('editor',{
 cdn:location.origin+'/vditor',mode:'ir',lang:'zh_CN',cache:{enable:false},counter:{enable:false},
 placeholder:'写点什么…  输入 # 加空格创建标题',toolbar:['headings','bold','italic','strike','inline-code','|','list','ordered-list','check','quote','link','code','table','undo','redo','edit-mode'],
 toolbarConfig:{pin:false},preview:{markdown:{sanitize:true}},upload:{handler:upload,multiple:true,max:52428800},
 input:capture,
 after:async()=>{
  try{
   $('formatDock').append($('editor').querySelector('.vditor-toolbar'))
   db=JSON.parse(await request('load'))
   db.books??={}
   for(const n of db.notes)delete n.folder
   openNote(matches()[0]);status('本地笔记')
   window.study?.start()
   initShelf().catch(e=>status(e.message,true))
  }catch(e){status('无法打开笔记库 · '+e.message,true)}
 }
})
$('editor').addEventListener('input',()=>{if(current)change()},true)
$('editor').addEventListener('focusout',()=>queueMicrotask(capture))
