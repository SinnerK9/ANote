// A roam visit owns its history. Only the current note has a DOM.
function renderRoam(ui,notes,out,start){
 const {panel,el,btn,select,line,visit,openBook}=ui
 const pool=db.notes.filter(x=>x.kind!=='template'&&x.body.replace(/[\s#>*_\x60~-]/g,'')).sort((a,b)=>a.time-b.time)
 if(!pool.length&&!start)return ui.message('写下笔记后再来漫游。')
 const bar=line(panel),stack=[]
 bar.classList.add('roamBar')
 el(bar,'h2','知识漫游')
 let pos=-1,mode='全部',observer
 ui.disposeRoam=()=>{observer?.disconnect();ui.disposeRoam=null}
 const back=btn(bar,'←',()=>move(-1)),forward=btn(bar,'→',()=>move(1))
 back.title='后退';forward.title='前进'
 select(bar,['全部','未解决问题','带摘录的笔记'].map(x=>[x,x]),mode,v=>{mode=v;random()}).ariaLabel='漫游模式'
 btn(bar,'换一篇',random)
 const graph=btn(bar,'探索关联',()=>ui.open('map',stack[pos].note))
 const open=btn(bar,'打开原文',()=>visit(stack[pos].note),'primary')
 const paper=el(panel,'div','','roamPaper')
 function save(){if(pos>=0)stack[pos].scroll=panel.scrollTop}
 function move(d){
  if(!stack[pos+d])return
  save();pos+=d;show()
 }
 function push(note,anchor){
  save()
  stack.splice(++pos,Infinity,{note,anchor,mode,scroll:0,expanded:!!anchor})
  show()
 }
 function random(){
  const all=pool.filter(x=>mode==='全部'||(mode==='未解决问题'?x.kind==='question'&&x.stage!=='已解决':x.body.includes('> ')))
  const batch=all.filter(x=>x!==stack[pos]?.note)
  push(batch[Math.floor(Math.random()*Math.max(1,Math.ceil(batch.length*.65)))]||all[0])
 }
 function show(){
  observer?.disconnect()
  const state=stack[pos],n=state.note
  mode=bar.querySelector('select').value=state.mode
  back.disabled=!pos;forward.disabled=pos===stack.length-1
  open.disabled=graph.disabled=!n
  paper.replaceChildren()
  panel.scrollTop=0
  if(!n)return el(paper,'p','当前模式没有匹配的笔记，请切换漫游模式。')
  el(paper,'small',[n.folders.join(' · '),new Date(n.time).toLocaleDateString()].filter(Boolean).join('　'))
  el(paper,'h1',noteLabel(n))
  const notice=el(paper,'div','','roamNotice')
  notice.role='status'
  function warn(s){notice.textContent=s;notice.scrollIntoView({block:'nearest'})}
  const clip=el(paper,'div','','roamClip'),body=el(clip,'div','','roamText')
  const refs=out.get(n.id)||[]
  function follow(ref){
   if(!ref||!notes.has(ref.id))return warn('笔记不存在或标题重名，请打开原文检查链接。')
   push(notes.get(ref.id),ref.anchor)
  }
  const asset=/^assets\/[a-f0-9-]{36}\.[a-z0-9]{1,12}$/
  function link(href,label){
   if(asset.test(href))return request('attachment',{path:href,name:label}).catch(e=>warn(e.message))
   if(/^https?:\/\//i.test(href)){
    try{
     const url=new URL(href)
     if(!url.username&&!url.password&&url.href.length<=4096)return request('roamWeb',{url:url.href}).catch(e=>warn(e.message))
    }catch{}
   }
   warn('无法打开此链接，仅支持本地附件与有效网页。')
  }
  // Rebuild from inert markup. Never attach raw HTML, styles or handlers.
  const allowed=new Set('p h1 h2 h3 h4 h5 h6 br hr ul ol li strong em b i s del u sup sub mark blockquote pre code table thead tbody tr td th kbd details summary div span'.split(' '))
  function copy(x,parent,literal=false){
   if(x.nodeType===3){
    if(literal)return parent.append(x.data)
    let i=0
    for(const m of x.data.matchAll(/\[\[([^\]\n]{1,300})\]\]/g)){
     parent.append(x.data.slice(i,m.index))
     const token=m[1].trim()
     btn(parent,token,()=>follow(refs.find(r=>r.token===token)),'roamLink')
     i=m.index+m[0].length
    }
    parent.append(x.data.slice(i));return
   }
   if(x.nodeType!==1)return
   const tag=x.localName
   if(tag==='img'){
    const src=x.getAttribute('src')||'',alt=x.getAttribute('alt')||'图片'
    if(!asset.test(src))return parent.append('〔'+alt+' · 未加载〕')
    const img=el(parent,'img');img.alt=alt
    img.onerror=()=>img.replaceWith('〔'+alt+' · 文件不可用〕')
    img.src=src;return
   }
   if(tag==='a'){
    const href=x.getAttribute('href')||'',label=x.textContent||href
    btn(parent,label,()=>link(href,label),'roamLink').title=href;return
   }
   if(tag==='input'&&x.type==='checkbox')return parent.append(x.checked?'☑ ':'☐ ')
   if(!allowed.has(tag))return
   const node=el(parent,tag)
   if(x.classList.contains('language-math')){
    node.textContent=x.textContent;node.className='roamMath';return
   }
   if(tag==='ol')node.start=x.start
   if(tag==='td'||tag==='th'){
    const align=x.getAttribute('align')
    if(['center','left','right'].includes(align))node.style.textAlign=align
   }
   for(const child of x.childNodes)copy(child,node,literal||tag==='pre'||tag==='code')
   if(tag==='blockquote'&&/^—\s/.test(node.lastElementChild?.textContent||''))node.lastElementChild.className='quoteSource'
  }
  try{
   const template=document.createElement('template')
   template.innerHTML=editor.vditor.lute.Md2HTML(n.body)
   for(const child of template.content.childNodes)copy(child,body)
  }catch{
   body.replaceChildren();el(body,'pre',n.body);warn('排版失败，已显示只读原文。')
  }
  const toggle=btn(paper,'',()=>{state.expanded=!state.expanded;fit();if(!state.expanded)panel.scrollTop=0},'roamExpand')
  const links=line(paper)
  for(const l of n.links||[])btn(links,'↗ '+l.name+' · '+pageRange(l.page,l.endPage),()=>{
   if(byId.has(l.id))openBook(l.id,l.page);else warn('来源资料当前不可用。')
  }).title=l.name
  for(const ref of refs)btn(links,'↗ '+noteLabel(notes.get(ref.id)),()=>follow(ref))
  function fit(){
   const limit=Math.max(280,(panel.clientHeight-bar.offsetHeight)*1.5)
   const long=body.offsetHeight>limit
   toggle.hidden=!long
   toggle.textContent=state.expanded?'收起正文':'展开全文 ↓'
   toggle.setAttribute('aria-expanded',String(state.expanded))
   let h=0
   if(long&&!state.expanded){
    for(const child of body.children){
     const bottom=child.offsetTop+child.offsetHeight
     if(bottom>limit)break
     h=bottom
    }
    h=h<limit*.35?limit:h
   }
   clip.style.maxHeight=h?h+'px':''
   clip.classList.toggle('folded',!!h)
   for(const b of body.querySelectorAll('button'))b.tabIndex=h&&b.offsetTop>=h?-1:0
  }
  fit()
  observer=new ResizeObserver(()=>{if(!body.isConnected)observer.disconnect();else fit()})
  observer.observe(body);observer.observe(panel)
  if(state.anchor){
   const target=[...body.children].find(x=>x.textContent.toLowerCase().includes(state.anchor.toLowerCase()))
   if(target)state.scroll=target.getBoundingClientRect().top-bar.getBoundingClientRect().bottom-14
   else warn('已打开笔记，未找到原段落。')
   state.anchor=''
  }
  panel.scrollTop=state.scroll
  const math=body.querySelectorAll('.roamMath')
  if(math.length)roamKatex().then(()=>{
   if(!body.isConnected)return
   for(const node of math)katex.render(node.textContent,node,{displayMode:node.tagName==='DIV',throwOnError:false,trust:false,maxSize:20})
   fit()
  }).catch(()=>{if(body.isConnected)warn('公式暂以原文显示。')})
 }
 if(start)push(start);else random()
}
function roamKatex(){
 if(window.katex)return Promise.resolve()
 if(!roamKatex.ready)roamKatex.ready=new Promise((resolve,reject)=>{
  const root='vditor/dist/js/katex/'
  if(!$('vditorKatexStyle')){
   const css=document.createElement('link');css.id='vditorKatexStyle';css.rel='stylesheet';css.href=root+'katex.min.css';document.head.append(css)
  }
  const js=$('vditorKatexScript')||document.createElement('script')
  js.addEventListener('load',resolve,{once:true});js.addEventListener('error',reject,{once:true})
  if(!js.isConnected){js.id='vditorKatexScript';js.src=root+'katex.min.js';document.head.append(js)}
 })
 return roamKatex.ready
}
