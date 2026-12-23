// Live note navigation stays outside Vditor, including its undo history.
Object.assign(glyphs,{
 bookOpen:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
 outline:'M4 5h16M8 10h12M8 15h12M4 20h16M4 10v5',
 focusWrite:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
 restoreWrite:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5'
})
const outline=$('outline'),sectionList=$('sections'),noteArea=$('noteArea'),tools=$('selectionTools')
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
setIcon($('outlineToggle'),'outline')
setIcon($('closeOutline'),'exit')
$('updated').before(icon('clock'))
$('related').onclick=()=>{
 const related=$('related')
 related.setAttribute('aria-expanded',String(related.getAttribute('aria-expanded')!=='true'))
}
$('title').onkeydown=e=>{
 if(e.key!=='Enter'||e.isComposing)return
 e.preventDefault()
 editor.focus()
 selectContents(editorRoot(),true)
}
function fitTitle(){
 const t=$('title')
 if(!t.offsetWidth||CSS.supports('field-sizing','content'))return
 t.style.height='auto';t.style.height=t.scrollHeight+'px'
}

let pageNote,headings=[],selectedHeading=-1,outlineChoice,overlayOpen=false,writingTimer,requestedSection
const focused=()=>document.body.classList.contains('focus')
const floating=()=>noteArea.clientWidth<865||focused()
function showOutline(){
 const visible=current&&(floating()?overlayOpen:(outlineChoice??(headings.length>=2||hasClips)))
 outline.hidden=!visible
 outline.classList.toggle('floating',floating())
 $('outlineToggle').setAttribute('aria-expanded',String(!!visible))
 if(visible)highlightSection()
}
function toggleOutline(){
 if(floating())overlayOpen=outline.hidden
 else outlineChoice=outline.hidden
 showOutline()
}
$('outlineToggle').onclick=$('closeOutline').onclick=toggleOutline
function dismissOutline(){
 if(!overlayOpen)return
 overlayOpen=false;showOutline()
}
document.addEventListener('pointerdown',e=>{
 if(!outline.contains(e.target)&&!$('outlineToggle').contains(e.target))dismissOutline()
})
function highlightSection(){
 if(outline.hidden||sectionList.hidden||!headings.length)return
 const top=writing.getBoundingClientRect().top
 let lo=0,hi=headings.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(headings[mid].node.getBoundingClientRect().top<=top+65)lo=mid+1
  else hi=mid
 }
 const atEnd=writing.scrollTop>0&&writing.scrollTop+writing.clientHeight>=writing.scrollHeight-2
 const index=atEnd?(requestedSection??headings.length-1):Math.max(0,lo-1)
 if(index===selectedHeading)return
 sectionList.children[selectedHeading]?.removeAttribute('aria-current')
 selectedHeading=index
 const b=sectionList.children[index]
 b.setAttribute('aria-current','location')
 if(b.offsetTop<sectionList.scrollTop||b.offsetTop+b.offsetHeight>sectionList.scrollTop+sectionList.clientHeight)
  sectionList.scrollTop=b.offsetTop-sectionList.clientHeight/2
}
function jumpToHeading(heading){
 const {node}=heading
 dismissOutline()
 requestedSection=headings.indexOf(heading)
 const offset=node.getBoundingClientRect().top-writing.getBoundingClientRect().top-24
 writing.scrollBy({top:offset,behavior:reducedMotion.matches?'instant':'smooth'})
 highlightSection()
 if(!reducedMotion.matches)node.animate([{color:'#337052',backgroundColor:'#e8f3eb'},{backgroundColor:'transparent'}],{duration:850})
}
function updateSections(){
 const root=editorRoot()
 const next=Array.from(root.querySelectorAll(':scope > :is(h1,h2,h3,h4,h5,h6)'),node=>({
  node,level:Number(node.tagName[1]),label:node.textContent.replace(/^#+\s*/,'').replace(/[\u200b\ufeff]/g,'').trim()
 })).filter(h=>h.label)
 if(next.length===headings.length&&next.every((h,i)=>h.node===headings[i].node&&h.label===headings[i].label))return
 headings=next
 requestedSection=undefined
 selectedHeading=-1
 sectionList.replaceChildren()
 if(!headings.length)element(sectionList,'p','输入 # 加空格创建标题，章节会显示在这里。')
 let base=6
 for(const h of headings)base=Math.min(base,h.level)
 for(const h of headings){
  const b=button(sectionList,h.label,()=>jumpToHeading(h))
  b.style.setProperty('--level',Math.min(h.level-base,3))
  b.title=h.label
 }
}
function refreshWriting(){
 clearTimeout(writingTimer)
 if(!db)return
 if(pageNote!==current){
  pageNote=current;overlayOpen=false
  $('related').setAttribute('aria-expanded','false')
  tools.hidden=true
 }
 for(const id of ['outlineToggle','focusWrite','metadata','wordCount'])$(id).hidden=!current
 $('noteArea').hidden=!current
 if(!current){
  $('crumbPath').replaceChildren()
  $('empty').querySelector('h2').textContent=db.notes.length?'这个分类还没有笔记':'写下第一篇笔记'
  if(focused())setFocusMode(false)
  return
 }
 const folder=current.folders.find(f=>category&&under(f,category))||current.folders[0]||'未分类'
 const path=$('crumbPath')
 path.replaceChildren(icon('notesMode'))
 for(const part of folder.split('/')){element(path,'span',part);element(path,'i','/')}
 path.title=folder
 const date=new Date(current.time)
 $('updated').textContent=date.toLocaleDateString('zh-CN',{month:'long',day:'numeric',...(date.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})})
 $('updated').title='上次编辑于 '+date.toLocaleString('zh-CN')
 fitTitle()
 const count=editorRoot().innerText.replace(/[\s\u200b\ufeff]/g,'').length
 $('wordCount').textContent=count.toLocaleString('zh-CN')+' 字'
 $('wordCount').title='正文字符数，不含空白'
 updateClips()
 updateSections()
 showOutline()
}
function scheduleWriting(){
 clearTimeout(writingTimer)
 writingTimer=setTimeout(refreshWriting,180)
}
element(sectionList,'p','输入 # 加空格创建标题，章节会显示在这里。')
for(const name of ['wheel','pointerdown','keydown'])writing.addEventListener(name,()=>{requestedSection=undefined})
new MutationObserver(scheduleWriting).observe($('editor').querySelector('.vditor-content')||$('editor'),{childList:true})
$('formatDock').addEventListener('click',scheduleWriting)
new ResizeObserver(()=>{dismissOutline();fitTitle();showOutline();tools.hidden=true}).observe(noteArea)
writing.addEventListener('scroll',()=>{tools.hidden=true;highlightSection()})
function setFocusMode(on){
 if(on&&document.body.classList.contains('dual'))$('reader').style.flex='0 0 '+$('reader').getBoundingClientRect().width+'px'
 else $('reader').style.removeProperty('flex')
 document.body.classList.toggle('focus',on)
 const btn=$('focusWrite')
 btn.title=on?'退出专注写作 (Esc)':'专注写作 (F8)'
 btn.setAttribute('aria-pressed',String(on))
 setIcon(btn,on?'restoreWrite':'focusWrite')
 overlayOpen=false;showOutline()
}
setFocusMode(false)
$('focusWrite').onclick=()=>setFocusMode(!focused())
document.addEventListener('keydown',e=>{
 if(e.isComposing||document.querySelector('dialog[open]')||!current||!writing.offsetWidth)return
 if(e.key==='F8'){e.preventDefault();$('focusWrite').click()}
 if(e.ctrlKey&&e.shiftKey&&e.code==='KeyO'){e.preventDefault();toggleOutline()}
 if(e.key==='Escape'){
  if(!tools.hidden){tools.hidden=true;return}
  if(overlayOpen)dismissOutline()
  else if(focused())setFocusMode(false)
 }
})
// Keep the selection in the editor when a mouse presses a formatting button.
let selecting=false,toolFrame
tools.onmousedown=e=>e.preventDefault()
for(const [glyph,label] of [['bold','加粗 (Ctrl + B)'],['italic','斜体 (Ctrl + I)'],['link','链接'],['quote','新建引用块']]){
 const b=button(tools,'',()=>{
  const selection=getSelection()
  if(!selection.rangeCount||selection.isCollapsed||!editorRoot().contains(selection.anchorNode))return
  tools.hidden=true
  if(glyph==='quote')openQuoteForm(selection.getRangeAt(0).cloneRange())
  else{
   $('formatDock').querySelector('[data-type="'+glyph+'"]').click()
   capture()
  }
 })
 b.title=label;setIcon(b,glyph)
}
function positionTools(){
 tools.hidden=true
 const sel=getSelection()
 if(!current||selecting||sel.isCollapsed||!sel.rangeCount||!$('context').hidden||document.querySelector('dialog[open]'))return
 const root=editorRoot(),range=sel.getRangeAt(0)
 if(!root.contains(range.commonAncestorContainer)||!range.toString().trim()||!writing.offsetWidth)return
 const start=range.startContainer
 const excluded=start.parentElement?.closest('pre,code,[contenteditable=false]')
 if((excluded&&excluded!==root&&root.contains(excluded))||editor.vditor.currentMode==='sv')return
 const area=writing.getBoundingClientRect()
 const r=range.getBoundingClientRect()
 if(r.bottom<area.top||r.top>area.bottom)return
 tools.hidden=false
 const w=tools.offsetWidth,h=tools.offsetHeight
 const spaceAbove=r.top-area.top>=h+9
 const y=spaceAbove?r.top-h-8:r.bottom+8
 if(y+h>area.bottom){tools.hidden=true;return}
 tools.style.top=y+'px'
 let left=Math.max(area.left+6,Math.min(area.right-w-6,r.right-w/2))
 const heading=document.elementFromPoint(left+8,y+h/2)?.closest('h1,h2,h3,h4,h5,h6')
 if(heading){
  const title=document.createRange()
  title.selectNodeContents(heading)
  const right=title.getBoundingClientRect().right
  if(right+w+18<=area.right)left=Math.max(left,right+12)
 }
 tools.style.left=left+'px'
}
function queueTools(){
 cancelAnimationFrame(toolFrame)
 toolFrame=requestAnimationFrame(positionTools)
}
document.addEventListener('selectionchange',queueTools)
document.addEventListener('pointerdown',e=>{
 if(tools.contains(e.target))return
 tools.hidden=true;selecting=$('editor').contains(e.target)&&e.button===0
})
document.addEventListener('pointerup',()=>{if(selecting){selecting=false;queueTools()}})
document.addEventListener('pointercancel',()=>{selecting=false})
document.addEventListener('contextmenu',()=>{tools.hidden=true},true)
window.addEventListener('blur',()=>{selecting=false;tools.hidden=true})
let hasClips=false,clipNote,clipChoice,clipRows=[]
function displayIndex(){
 const show=clipChoice??hasClips
 $('clips').hidden=!show
 sectionList.hidden=show
 $('clipsTab').setAttribute('aria-pressed',String(show))
 $('headsTab').setAttribute('aria-pressed',String(!show))
 selectedHeading=-1
 sectionList.querySelector('[aria-current]')?.removeAttribute('aria-current')
 highlightSection()
}
$('outlineToggle').title='关联摘录与大纲 (Ctrl + Shift + O)'
$('headsTab').onclick=()=>{clipChoice=false;displayIndex()}
$('clipsTab').onclick=()=>{clipChoice=true;displayIndex()}
function updateClips(){
 const box=$('clips'),changed=current!==clipNote
 const sources=new Map()
 for(const link of current.links||[]){
  const key='《'+link.name+'》 · 第 '+pageRange(link.page,link.endPage)
  // Markdown only preserves the title and range. Don't guess between namesakes.
  sources.set(key,sources.has(key)&&sources.get(key)?.id!==link.id?null:link)
 }
 const rows=Array.from(editorRoot().querySelectorAll(':scope > blockquote'),node=>{
  const last=node.lastElementChild
  const source=sourceLine(last)?last.textContent.trim().slice(1).trim():''
  const text=Array.from(node.children).filter(p=>!source||p!==last).map(p=>p.textContent).join(' ').trim()
  return {node,source,text,link:sources.get(source.replace(/ (页|节)$/,''))}
 })
 if(!changed&&rows.length===clipRows.length&&rows.every((r,i)=>Object.keys(r).every(k=>r[k]===clipRows[i][k])))return
 if(changed){clipChoice=undefined;box.scrollTop=0}
 clipNote=current;clipRows=rows;hasClips=!!rows.length
 box.replaceChildren()
 if(!hasClips)element(box,'p','右键创建引用块，或从阅读器摘录，内容会按正文顺序显示在这里。')
 for(const {node,text,source,link} of rows){
  const item=element(box,'section')
  if(link){
   const b=button(item,source+' ↗',()=>{dismissOutline();return readBook(byId.get(link.id),link.page,true)},'origin')
   b.title='打开原文 · '+source
  }else element(item,'small',source||'手动引用')
  const jump=button(item,text||'定位引用',()=>{
   dismissOutline()
   node.scrollIntoView({block:'center',behavior:reducedMotion.matches?'instant':'smooth'})
   if(!reducedMotion.matches)node.animate([{boxShadow:'inset 0 0 0 2px var(--green)'},{boxShadow:'none'}],1000)
  },'fragment')
  jump.title='定位到笔记中的引用'
 }
 displayIndex()
}
const paperTools=$('paperTools'),paperBox=$('paper')
paperTools.onmousedown=e=>e.preventDefault()
for(const id of ['takeClip','editClip'])$(id).onclick=()=>{
 paperTools.hidden=true
 excerptFromPaper(id==='editClip')
}
function hidePaperTools(){paperTools.hidden=true}
document.addEventListener('selectionchange',()=>{
 const s=getSelection()
 if(s.isCollapsed||!paperBox.contains(s.anchorNode)||!paperBox.contains(s.focusNode))hidePaperTools()
})
document.addEventListener('contextmenu',hidePaperTools,true)
document.addEventListener('pointerdown',e=>{if(!paperTools.contains(e.target))hidePaperTools()})
document.addEventListener('keydown',e=>{if(e.key==='Escape')hidePaperTools()})
paperBox.addEventListener('scroll',hidePaperTools)
window.addEventListener('resize',hidePaperTools)
document.addEventListener('pointerup',e=>{
 if(e.button!==0||!paperBox.contains(e.target))return
 requestAnimationFrame(()=>{
  const sel=getSelection()
  if(!sel.rangeCount||sel.isCollapsed||!paperBox.contains(sel.getRangeAt(0).commonAncestorContainer)||!sel.toString().trim())return
  const area=paperBox.getBoundingClientRect(),r=sel.getRangeAt(0).getBoundingClientRect()
  paperTools.hidden=false
  const h=paperTools.offsetHeight,w=paperTools.offsetWidth
  const y=r.bottom+h+12<area.bottom?r.bottom+7:r.top-h-7
  paperTools.style.top=Math.max(area.top+4,Math.min(y,area.bottom-h-4))+'px'
  paperTools.style.left=Math.max(area.left+4,Math.min(e.clientX-w/2,area.right-w-4))+'px'
 })
})
if(db)refreshWriting()
