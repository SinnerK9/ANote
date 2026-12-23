Object.assign(glyphs,{
 minimize:'M5 12h14',maximize:'M5 5h14v14H5z',restore:'M5 8h11v11H5zM8 8V5h11v11h-3',exit:'M5 5l14 14M5 19 19 5',
 checkmark:'M4 12l5 5L20 6',link:'M10 14l4-4M8 12l-2 2a4 4 0 0 0 6 6l3-3M16 12l2-2a4 4 0 0 0-6-6L9 7',
 paragraph:'M12 20V4h7M16 4v16M12 4H9a5 5 0 0 0 0 10h3',
 insert:'M4 5h16M4 19h16M4 12h6m4 0h6m-3-3v6',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11',
 row:'M3 4h18v6H3zM4 16h5m6 0h5m-8-3v6m-3-3h6',
 column:'M4 3h6v18H4zM16 4v5m0 6v5m-3-8h6m-3-3v6',
 rowAbove:'M3 14h18v6H3zM5 8h14M12 5v6',
 columnLeft:'M14 3h6v18h-6zM8 5v14M5 12h6',
 removeRow:'M3 4h18v6H3zM6 16h12',
 removeColumn:'M4 3h6v18H4zM14 12h6',
 cut:'M8 8a3 3 0 1 0-4-4 3 3 0 0 0 4 4zm0 8a3 3 0 1 1-4 4 3 3 0 0 1 4-4zM8 8l12 12M8 16 20 4',
 paste:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6M9 16h4',
 select:'M3 7V3h4m4 0h2m4 0h4v4m0 4v2m0 4v4h-4m-4 0h-2m-4 0H3v-4m0-4v-2',
 list:'M9 6h12M9 12h12M9 18h12M4 6h.5M4 12h.5M4 18h.5',
 check:'M20 11v9H4V4h11M9 10l4 4 8-10',
 quote:'M4 6h6v7l-4 5H4l3-6H4zM14 6h6v7l-4 5h-2l3-6h-3z',
 code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
 bold:'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z',
 italic:'M10 4h9M5 20h9M14 4l-4 16',strike:'M18 7c0-5-12-5-12 0 0 2 2 3 4 4m5 2c6 2 2 10-6 7-2-1-3-2-3-4M3 12h18',
 bookmark:'M6 4h12v17l-6-4-6 4z'
})
function frameState({maximized}){
 $('maximize').title=maximized?'还原':'最大化'
 setIcon($('maximize'),maximized?'restore':'maximize')
}
bridge.addEventListener('message',({data})=>{if(data.action==='frame')frameState(data)})
request('frame').then(state=>{
 if(!state.integrated)return
 frameState(state)
 for(const id of ['minimize','exit'])setIcon($(id),id)
 for(const id of ['minimize','maximize'])$(id).onclick=()=>request(id)
 $('exit').onclick=()=>bridge.postMessage({id:0,action:'requestClose'})
 document.body.classList.add('integrated')
 $('windowButtons').hidden=false
})

// Keep focus and the native selection in the document while navigating menus.
let submenuDelay,menuOwner
function closeSubmenu(){
 clearTimeout(submenuDelay)
 menuOwner?.setAttribute('aria-expanded','false')
 menuOwner=null
 $('submenu').hidden=true
}
function hideContext(){
 if($('context').hidden)return
 closeSubmenu()
 $('context').hidden=true
 document.querySelector('.menuCell')?.classList.remove('menuCell')
}
function placeMenu(box,x,y){
 box.hidden=false
 box.style.left=Math.max(6,Math.min(x,innerWidth-box.offsetWidth-6))+'px'
 box.style.top=Math.max(6,Math.min(y,innerHeight-box.offsetHeight-6))+'px'
 box.scrollTop=0
}
function markMenu(b){
 b.parentNode.querySelector('.highlight')?.classList.remove('highlight')
 b.classList.add('highlight')
}
function showSubmenu(b,items){
 closeSubmenu()
 if(!items||$('context').hidden)return
 menuOwner=b
 b.setAttribute('aria-expanded','true')
 const box=$('submenu'),r=b.getBoundingClientRect()
 menuContent(box,items)
 box.hidden=false
 placeMenu(box,r.right+box.offsetWidth+10<innerWidth?r.right+3:r.left-box.offsetWidth-3,r.top-5)
}
function menuContent(box,items){
 box.replaceChildren()
 box.onmousedown=e=>e.preventDefault()
 box.oncontextmenu=e=>e.preventDefault()
 box.onpointerenter=()=>clearTimeout(submenuDelay)
 for(const item of items){
  if(!item){element(box,'hr');continue}
  const [glyph,label,fn,tip]=item,sub=Array.isArray(fn)
  const b=button(box,label,()=>{
   if(sub){showSubmenu(b,fn);return}
   hideContext();fn()
  },glyph==='trash'?'danger':'')
  b.tabIndex=-1
  b.setAttribute('aria-label',label)
  b.disabled=!fn
  b.setAttribute('role','menuitem')
  if(glyphs[glyph])b.prepend(icon(glyph))
  else {const letter=element(b,'span',glyph,'symbol');b.prepend(letter)}
  if(sub){
   b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded','false')
   b.append(icon('arrow'))
  }else if(tip===true)b.append(icon('checkmark'))
  else if(tip)element(b,'kbd',tip)
  b.onpointerenter=()=>{
   markMenu(b)
   clearTimeout(submenuDelay)
   if(box===$('context')&&b!==menuOwner)
    submenuDelay=setTimeout(()=>showSubmenu(b,sub?fn:null),menuOwner?210:110)
  }
 }
}
function contextMenu(e,items){
 e.preventDefault()
 hideContext()
 const box=$('context'),r=e.currentTarget.getBoundingClientRect()
 menuContent(box,items)
 const mouse=e.type==='contextmenu'&&e.clientX
 placeMenu(box,mouse?e.clientX:r.right-12,mouse?e.clientY:r.bottom)
}
document.addEventListener('keydown',e=>{
 if($('context').hidden)return
 const sub=!$('submenu').hidden,box=$(sub?'submenu':'context')
 const active=box.querySelector('.highlight')
 if(!['Escape','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Enter'].includes(e.key)){hideContext();return}
 e.preventDefault();e.stopPropagation()
 clearTimeout(submenuDelay)
 if(e.key==='Escape')return hideContext()
 if(e.key==='ArrowLeft')return closeSubmenu()
 if(e.key==='Enter'||e.key==='ArrowRight'){
  if(e.key==='Enter'||active?.hasAttribute('aria-haspopup'))active?.click()
  return
 }
 const buttons=[...box.querySelectorAll('button:enabled')],delta=e.key==='ArrowDown'?1:-1
 const index=active?buttons.indexOf(active):delta>0?-1:0
 const b=buttons[(index+delta+buttons.length)%buttons.length]
 if(b){markMenu(b);b.scrollIntoView({block:'nearest'})}
},true)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#context,#submenu'))hideContext()})
window.addEventListener('blur',hideContext)
window.addEventListener('resize',hideContext)
for(const area of [$('writing'),$('paper'),$('sidebar'),$('tree')])area.addEventListener('scroll',hideContext)
$('context').onscroll=closeSubmenu
setIcon($('readMore'),'remove')
$('readMore').onmousedown=e=>e.preventDefault()
$('readMore').onclick=$('paper').oncontextmenu=e=>{
 const sel=getSelection()
 const selected=$('paper').contains(sel.anchorNode)&&$('paper').contains(sel.focusNode)&&sel.toString().trim()
 const items=[
  ['quote',selected?'摘录选中文字':'摘录本页',selected||loaded?.pdf?()=>$('quote').click():null],
  ['duplicate','复制',selected?()=>document.execCommand('copy'):null,'Ctrl+C'],
  null,['bookmark','书签',()=>$('bookmark').click()],
  ['shelfMode','阅读档案',()=>studio.open('books',active)],
  ['link','关联到笔记',()=>$('connect').click()]
 ]
 if(selected)items.splice(1,0,['rename',loaded?.pdf?'编辑或跨页摘录':'编辑后摘录',()=>excerptFromPaper(true)],['questionMode','就此提问',()=>window.knowledgeHub.ask()])
 if(!$('ocr').hidden)items.push(['select',$('ocr').textContent,$('ocr').disabled?null:()=>$('ocr').click()])
 items.push(null,['menu',$('split').textContent,()=>$('split').click()],['notesMode','返回笔记',()=>$('endReading').click()])
 contextMenu(e,items)
}

function selectContents(node,collapse=false){
 const range=document.createRange()
 range.selectNodeContents(node)
 if(collapse)range.collapse(true)
 getSelection().removeAllRanges()
 getSelection().addRange(range)
}
function editorRoot(){
 const v=editor.vditor
 return v[v.currentMode].element
}
function focusCell(cell){
 editorRoot().focus({preventScroll:true})
 selectContents(cell,true)
 cell.scrollIntoView({block:'nearest',inline:'nearest'})
}
// Work on the editor's cell nodes so links, inline markup and escaped pipes
// survive structural edits. Each command is one entry in Vditor's own history.
function editTable(cell,op,count=1){
 if(!cell.isConnected||!editorRoot().contains(cell))return
 const table=cell.closest('table'),row=cell.parentNode
 let r=row.rowIndex,c=cell.cellIndex
 const rows=table.rows,cols=row.cells.length
 const v=editor.vditor
 const wipe=op==='deleteTable'||(op==='deleteRow'&&rows.length===count)||(op==='deleteColumn'&&cols===count)
 const apply=()=>{
  if(!cell.isConnected)return
  focusCell(cell)
  v.undo.addToUndoStack(v)
  window.tableTools?.structure(table,wipe?'deleteTable':op,r,c,count)
  if(wipe){
   const block=table.closest('[data-type="table"]')||table
   const p=document.createElement('p')
   p.dataset.block='0'
   p.append(document.createElement('br'))
   block.replaceWith(p)
   focusCell(p)
  }else{
   const head=rows[0]
   const body=table.tBodies[0]||table.createTBody()
   if(op==='above'||op==='below'){
    if(op==='below')r++
    const newRow=body.insertRow(Math.max(0,r-1))
    for(const th of head.cells){
     const td=newRow.insertCell()
     if(th.hasAttribute('align'))td.setAttribute('align',th.getAttribute('align'))
     if(!r)td.append(...th.childNodes)
    }
   }else if(op==='deleteRow'){
    if(!r){
     for(let i=1;i<count;i++)rows[1].remove()
     for(const th of head.cells)th.replaceChildren(...rows[1].cells[th.cellIndex].childNodes)
     rows[1].remove()
    }else for(let i=0;i<count;i++)rows[r].remove()
    if(!body.rows.length)body.remove()
    r=Math.min(r,rows.length-1)
   }else if(op==='deleteColumn'){
    for(const tr of rows)for(let i=0;i<count;i++)tr.deleteCell(c)
    c=Math.min(c,cols-count-1)
   }else if(op==='left'||op==='right'){
    if(op==='right')c++
    for(const tr of rows)tr.insertBefore(document.createElement(tr===head?'th':'td'),tr.cells[c]||null)
   }
   focusCell(rows[r].cells[c])
  }
  v.undo.addToUndoStack(v)
  capture()
 }
 if(wipe&&table.textContent.trim())confirmAction('删除整个表格？','将删除 '+rows.length+' 行、'+cols+' 列。可以用 Ctrl + Z 撤销。',apply)
 else apply()
}
$('editor').addEventListener('keydown',e=>{
 if(e.key!=='Tab'||e.shiftKey||e.ctrlKey||e.altKey||e.isComposing)return
 const node=getSelection().anchorNode
 const cell=(node?.nodeType===1?node:node?.parentElement)?.closest('th,td')
 if(!cell||!editorRoot().contains(cell)||cell.nextElementSibling)return
 const table=cell.closest('table')
 if(cell.parentNode.rowIndex!==table.rows.length-1)return
 e.preventDefault();e.stopPropagation()
 editTable(cell,'below')
 focusCell(table.rows[table.rows.length-1].cells[0])
},true)
function tableItems(cell){
 const cmd=op=>()=>editTable(cell,op)
 return [
  ['table','选中整个表格',()=>tableTools.select(cell,'all')],['row','选中整行',()=>tableTools.select(cell,'row')],['column','选中整列',()=>tableTools.select(cell,'col')],null,
  ['rowAbove','在上方插入行',cmd('above')],['row','在下方插入行',cmd('below')],
  ['columnLeft','在左侧插入列',cmd('left')],['column','在右侧插入列',cmd('right')],
  null,['removeRow','删除当前行',cmd('deleteRow')],['removeColumn','删除当前列',cmd('deleteColumn')],
  ['trash','删除整个表格',cmd('deleteTable')],null
 ]
}
async function pasteContent(plain){
 const root=editorRoot(),range=getSelection().getRangeAt(0).cloneRange(),note=current
 try{
  const transfer=new DataTransfer()
  if(plain)transfer.setData('text/plain',await navigator.clipboard.readText())
  else for(const item of await navigator.clipboard.read()){
   for(const type of item.types){
    if(type==='text/html'||type==='text/plain')transfer.setData(type,await (await item.getType(type)).text())
    if(type==='image/png')transfer.items.add(new File([await item.getType(type)],'粘贴图片.png',{type}))
   }
  }
  if(note!==current||!root.contains(range.commonAncestorContainer))return
  getSelection().removeAllRanges();getSelection().addRange(range)
  if(plain)document.execCommand('insertText',false,transfer.getData('text/plain'))
  else root.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}))
 }catch{alert('无法读取剪贴板，请在正文中按 Ctrl + V 粘贴。')}
}
$('editor').addEventListener('contextmenu',e=>{
 if(!current)return
 const root=editorRoot(),sel=getSelection()
 if(!root.contains(e.target)&&e.target.closest('button,input,textarea,.vditor-panel'))return
 const cell=root.contains(e.target)?e.target.closest('td,th'):null
 const inside=root.contains(sel.anchorNode)&&root.contains(sel.focusNode)
 if(!inside||sel.isCollapsed||(cell&&!cell.contains(sel.anchorNode))){
  const at=document.caretRangeFromPoint(e.clientX,e.clientY)
  root.focus({preventScroll:true})
  if(at&&root.contains(at.startContainer)&&(!cell||cell.contains(at.startContainer))){
   sel.removeAllRanges();sel.addRange(at)
  }else if(cell)selectContents(cell,true)
  else if(!inside){selectContents(root);sel.collapseToEnd()}
 }
 const range=sel.getRangeAt(0).cloneRange()
 const target=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement
 const selected=!range.collapsed
 const tool=name=>$('formatDock').querySelector('[data-type="'+name+'"]')
 const cmd=name=>()=>{
  const b=tool(name)
  if(b.classList.contains('vditor-menu--disabled'))return
  b.click()
  capture()
 }
 const heading=target.closest('h1,h2,h3,h4,h5,h6')
 const formats=[
  ['bold','加粗',cmd('bold'),'Ctrl+B'],['italic','斜体',cmd('italic'),'Ctrl+I'],
  ['strike','删除线',cmd('strike')],['code','行内代码',cmd('inline-code')]
 ]
 const paragraphs=[
  ['list','无序列表',cmd('list')],['1.','有序列表',cmd('ordered-list')],['check','任务列表',cmd('check')],null,
  ...[1,2,3,4,5,6].map(n=>['H'+n,n+' 级标题',()=>{
   $('formatDock').querySelector('[data-tag="h'+n+'"]').click()
   capture()
  },heading?.tagName==='H'+n]),
  ['all','正文',()=>{
   if(heading){tool('headings').classList.add('vditor-menu--current');cmd('headings')()}
   else if(target.closest('li'))cmd(target.closest('li').classList.contains('vditor-task')?'check':target.closest('ol')?'ordered-list':'list')()
   else if(target.closest('blockquote'))cmd('quote')()
  },!heading&&!target.closest('li,blockquote')],null,['quote','引用',cmd('quote'),!!target.closest('blockquote')]
 ]
 const insert=[
  ['table','表格',cmd('table')],['attach','图片或附件',()=>$('attach').click()],
  ['code','代码块',cmd('code')],['link','链接',cmd('link')]
 ]
 const items=cell?tableItems(cell):[]
 const quote=quoteBlock(e.target)
 if(quote)items.unshift(['rename','编辑摘录',()=>openQuoteForm(range,quote)],...quoteActions(quote),null)
 if(!cell)items.push(['quote','新建引用块',()=>openQuoteForm(range)],null)
 if(range?.toString().trim())items.push(['questionMode','就此提问',()=>knowledgeHub.askNote(range.toString().trim())])
 items.push(['formatBar','文本格式',formats])
 if(!cell)items.push(['paragraph','段落设置',paragraphs],['insert','插入',insert])
 else items.push(['link','插入链接',cmd('link')])
 const clipboard=[
  ['cut','剪切',selected?()=>document.execCommand('cut'):null,'Ctrl+X'],
  ['duplicate','复制',selected?()=>document.execCommand('copy'):null,'Ctrl+C'],
  ['paste','粘贴',()=>pasteContent(false),'Ctrl+V'],['T','粘贴为纯文本',()=>pasteContent(true)],
  ['select','全选',()=>selectContents(root),'Ctrl+A']]
 if(cell)items.push(['paste','剪贴板',clipboard])
 else items.push(null,...clipboard)
 contextMenu(e,items)
 if(cell)cell.classList.add('menuCell')
})
