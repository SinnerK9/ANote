// A page boundary isn't necessarily a paragraph. Keep punctuation and all
// paragraph breaks inside each page, joining only the two boundary fragments.
function joinPageText(left,right){
 const a=left.trimEnd(),b=right.trimStart()
 if(!a||!b)return a+b
 if(/[。！？!?][”’」』）】]?$/u.test(a)||/[.]["'”’)]?$/.test(a)&&/^[A-Z]/.test(b))return a+'\n\n'+b
 if(/[a-z]-$/i.test(a)&&/^[a-z]/.test(b))return a.slice(0,-1)+b
 return a+(/[\w,;:)]$/.test(a)&&/^[\w(]/.test(b)?' ':'')+b
}

// Move a whole top-level Markdown block. Never place controls or landing
// markers in the editable DOM, where the Markdown converter could save them.
function quoteBlock(node){
 if(!node||!current)return null
 const root=editorRoot()
 if(editor.vditor.currentMode==='sv'||!root.contains(node))return null
 let block=node.nodeType===1?node:node.parentElement
 while(block&&block!==root&&block.parentElement!==root)block=block.parentElement
 return block?.tagName==='BLOCKQUOTE'?block:null
}
function moveQuote(block,before){
 if(!block.isConnected||block===before||block.nextElementSibling===before)return
 const root=editorRoot(),v=editor.vditor
 if(block.parentElement!==root||before&&before.parentElement!==root)return
 root.focus({preventScroll:true})
 selectContents(block.firstElementChild||block,true)
 v.undo.addToUndoStack(v)
 root.insertBefore(block,before)
 selectContents(block.firstElementChild||block,true)
 v.undo.addToUndoStack(v)
 capture()
 block.scrollIntoView({block:'nearest',inline:'nearest'})
 block.animate([{backgroundColor:'#d6ece2'},{backgroundColor:'#f1f6f4'}],{duration:450})
}
function quoteActions(block){
 return [
  ['up','上移引用',block.previousElementSibling?()=>moveQuote(block,block.previousElementSibling):null,'Alt+↑'],
  ['down','下移引用',block.nextElementSibling?()=>moveQuote(block,block.nextElementSibling.nextElementSibling):null,'Alt+↓']
 ]
}
$('editor').addEventListener('keydown',e=>{
 if(!e.altKey||e.shiftKey||e.ctrlKey||e.isComposing||!['ArrowUp','ArrowDown'].includes(e.key))return
 const block=quoteBlock(getSelection().anchorNode)
 if(!block)return
 e.preventDefault();e.stopPropagation()
 quoteActions(block)[Number(e.key==='ArrowDown')][2]?.()
},true)

Object.assign(glyphs,{
 up:'M12 20V4M5 11l7-7 7 7',
 down:'M12 4v16M5 13l7 7 7-7',
 grip:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1'
})
const quoteGrip=$('quoteGrip'),quoteDrop=$('quoteDrop'),writing=$('writing')
setIcon(quoteGrip,'grip')
let hoveredQuote,dragQuote
function hideGrip(){
 if(dragQuote)return
 quoteGrip.hidden=true
 hoveredQuote=null
}
function placeGrip(block){
 const r=block.getBoundingClientRect(),bounds=writing.getBoundingClientRect()
 if(r.bottom<bounds.top+30||r.top>bounds.bottom-30)return hideGrip()
 hoveredQuote=block
 quoteGrip.style.left=r.left+5+'px'
 quoteGrip.style.top=Math.max(bounds.top+3,r.top+7)+'px'
 quoteGrip.hidden=false
}
document.addEventListener('pointermove',e=>{
 if(dragQuote||quoteGrip.contains(e.target))return
 const block=$('editor').contains(e.target)&&quoteBlock(e.target)
 if(!block||e.buttons||!$('context').hidden)return hideGrip()
 placeGrip(block)
})
writing.addEventListener('scroll',hideGrip)
window.addEventListener('resize',hideGrip)
document.addEventListener('contextmenu',hideGrip,true)
document.documentElement.addEventListener('pointerleave',hideGrip)

function updateDrop(){
 const drag=dragQuote
 if(!drag)return
 const {block,root,x,y}=drag
 const view=writing.getBoundingClientRect()
 const rect=root.getBoundingClientRect()
 if(!block.isConnected||block.parentElement!==root||root!==editorRoot())return cancelQuote()
 drag.valid=x>=view.left&&x<=view.right&&y>=view.top&&y<=view.bottom
 if(!drag.valid){quoteDrop.hidden=true;return}
 const speed=y<view.top+40?-12:y>view.bottom-40?12:0
 if(speed){
  const original=writing.scrollTop
  writing.scrollTop+=speed
  if(original!==writing.scrollTop)drag.frame=requestAnimationFrame(updateDrop)
 }
 // Binary search keeps pointer tracking cheap even in long notes.
 const blocks=root.children
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>1,r=blocks[mid].getBoundingClientRect()
  if(y<r.top+r.height/2)hi=mid
  else lo=mid+1
 }
 const before=drag.before=blocks[lo]||null
 if(before===block||before===block.nextElementSibling){quoteDrop.hidden=true;return}
 const top=before?before.getBoundingClientRect().top-5:root.lastElementChild.getBoundingClientRect().bottom+5
 quoteDrop.style.left=rect.left+'px'
 quoteDrop.style.width=rect.width+'px'
 quoteDrop.style.top=Math.max(view.top+3,Math.min(view.bottom-4,top))+'px'
 quoteDrop.hidden=false
}
function cancelQuote(){
 if(!dragQuote)return
 cancelAnimationFrame(dragQuote.frame)
 const id=dragQuote.id
 dragQuote=null
 document.body.classList.remove('movingQuote')
 if(quoteGrip.hasPointerCapture(id))quoteGrip.releasePointerCapture(id)
 quoteDrop.hidden=true
 hideGrip()
}
quoteGrip.onpointerdown=e=>{
 if(e.button||dragQuote||!hoveredQuote?.isConnected)return
 e.preventDefault()
 dragQuote={block:hoveredQuote,root:editorRoot(),id:e.pointerId,start:e.clientY}
 quoteGrip.setPointerCapture(e.pointerId)
}
quoteGrip.onpointermove=e=>{
 if(!dragQuote||e.pointerId!==dragQuote.id)return
 if(!dragQuote.started&&Math.abs(e.clientY-dragQuote.start)<4)return
 dragQuote.started=true
 document.body.classList.add('movingQuote')
 dragQuote.x=e.clientX;dragQuote.y=e.clientY
 cancelAnimationFrame(dragQuote.frame)
 updateDrop()
}
quoteGrip.onpointerup=e=>{
 if(!dragQuote||e.pointerId!==dragQuote.id)return
 const drag=dragQuote
 cancelQuote()
 if(drag.valid)moveQuote(drag.block,drag.before)
}
quoteGrip.onpointercancel=quoteGrip.onlostpointercapture=cancelQuote
window.addEventListener('blur',cancelQuote)
document.addEventListener('keydown',e=>{if(e.key==='Escape')cancelQuote()},true)

// A source is a separate final paragraph introduced by an em dash. This
// survives Markdown export without a private identifier in the note body.
function sourceLine(p){
 return p?.tagName==='P'&&p.previousElementSibling&&/^—\s+\S/.test(p.textContent.trim())
}
function markSource(block){
 const p=block.lastElementChild
 if(!p)return
 const source=sourceLine(p)
 for(const old of block.querySelectorAll(':scope > .quoteSource'))if(old!==p||!source)old.classList.remove('quoteSource')
 if(source)p.classList.add('quoteSource')
}
new MutationObserver(changes=>{
 const blocks=new Set()
 for(const {target,addedNodes} of changes){
  const parent=target.nodeType===1?target:target.parentElement
  const quote=parent?.closest('blockquote')
  if(quote)blocks.add(quote)
  for(const node of addedNodes){
   if(node.nodeType!==1)continue
   if(node.matches('blockquote'))blocks.add(node)
   for(const block of node.querySelectorAll('blockquote'))blocks.add(block)
  }
 }
 for(const block of blocks)markSource(block)
 if(hoveredQuote&&!hoveredQuote.isConnected)hideGrip()
}).observe($('editor'),{subtree:true,childList:true,characterData:true})

function quoteMarkdown(text,source){
 const content=text.trim()+(source.trim()?'\n\n— '+source.trim():'')
 return content.split(/\r?\n/).map(line=>line?'> '+line:'>').join('\n')
}
function openQuoteForm(range,block=null){
 const v=editor.vditor,root=editorRoot(),note=current
 const dialog=$('quoteDialog'),body=$('quoteBody'),source=$('quoteSource')
 const raw=v.currentMode==='sv'
 const markdown=html=>(v.currentMode==='ir'?v.lute.VditorIRDOM2Md(html):v.lute.VditorDOM2Md(html)).trim()
 const selected=!range.collapsed&&root.contains(range.commonAncestorContainer)
 let anchor=range.endContainer
 if(anchor===root)anchor=root.childNodes[range.endOffset-1]||null
 while(anchor&&anchor.parentNode!==root)anchor=anchor.parentNode
 const before=anchor?anchor.nextSibling:root.firstChild
 $('quoteTitle').textContent=block?'编辑摘录':'新建引用块'
 $('quoteSave').textContent=block?'保存修改':'插入引用'
 $('quoteHint').textContent=block?'修改只影响这条引用，已有的资料关联会保留。':
  selected?'已带入选中文字，插入后会保留原文。':'支持多段文字。按 Ctrl + Enter 插入引用。'
 body.value=source.value=''
 if(block){
  const copy=block.cloneNode(true),last=copy.lastElementChild
  if(sourceLine(last)){
   source.value=markdown(last.outerHTML).replace(/^—\s+/,'')
   last.remove()
  }
  body.value=markdown(copy.outerHTML).replace(/^> ?/gm,'')
 }else if(selected){
  const copy=document.createElement('div')
  copy.append(range.cloneContents())
  body.value=raw?range.toString():markdown(copy.innerHTML)||range.toString()
 }
 function validate(){
  $('quoteSave').disabled=!body.value.trim()
 }
 validate()
 body.oninput=validate
 $('quoteForm').onkeydown=e=>{
  if(e.ctrlKey&&e.key==='Enter'&&!e.isComposing){
   e.preventDefault()
   if(!$('quoteSave').disabled)$('quoteForm').requestSubmit()
  }
 }
 $('quoteForm').onsubmit=e=>{
  e.preventDefault()
  if(!body.value.trim())return
  if(note!==current||editorRoot()!==root||block&&!root.contains(block)||!block&&anchor&&!root.contains(anchor)){
   $('quoteHint').textContent='插入位置已改变，请先复制摘录，再重新打开。'
   return
  }
  const md=quoteMarkdown(body.value,source.value)
  let next
  if(!raw){
   const template=document.createElement('template')
   template.innerHTML=v.currentMode==='ir'?v.lute.Md2VditorIRDOM(md):v.lute.Md2VditorDOM(md)
   next=template.content.firstElementChild
   if(next?.tagName!=='BLOCKQUOTE'||next.nextElementSibling){
    $('quoteHint').textContent='无法生成完整的引用块，请检查 Markdown 格式。'
    return
   }
  }
  dialog.close()
  root.focus({preventScroll:true})
  if(root.contains(range.commonAncestorContainer)){
   range.collapse(false)
   getSelection().removeAllRanges();getSelection().addRange(range)
  }
  v.undo.addToUndoStack(v)
  if(raw){
   editor.insertMD('\n\n'+md+'\n\n')
  }else{
   if(block)block.replaceWith(next)
   else if(anchor?.nodeName==='P'&&!anchor.textContent.trim()&&!anchor.querySelector(':not(br)'))anchor.replaceWith(next)
   else root.insertBefore(next,before?.parentNode===root?before:null)
   selectContents(next.firstElementChild||next,true)
   v.undo.addToUndoStack(v)
   next.scrollIntoView({block:'nearest'})
  }
  capture()
 }
 dialog.showModal()
 body.focus()
 body.setSelectionRange(0,0)
 body.scrollTop=0
}
