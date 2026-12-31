window.connections=(()=>{
 const normal=s=>(s||'').trim().toLowerCase()
 const tokens=n=>[...new Set(Array.from(n.body.matchAll(/\[\[([^\]\n]{1,300})\]\]/g),m=>m[1].trim()))]
 let cache,invalid=true,repaint
 function index(){
  if(!invalid&&cache)return cache
  invalid=false
  const notes=new Map(),titles=new Map(),out=new Map(),incoming=new Map()
  for(const n of db.notes){
   notes.set(n.id,n)
   const k=normal(n.title)
   if(k)titles.set(k,titles.has(k)?null:n.id)
  }
  for(const n of db.notes){
   const refs=[]
   for(const token of tokens(n)){
    const [name,...tail]=token.split('#')
    const id=n.anchors?.[token]||titles.get(normal(name))
    if(notes.has(id))refs.push({id,anchor:tail.join('#').trim(),token})
   }
   for(const id of n.relatedNotes||[])if(notes.has(id))refs.push({id})
   out.set(n.id,refs)
   for(const {id} of refs){
    if(!incoming.has(id))incoming.set(id,new Set())
    incoming.get(id).add(n.id)
   }
  }
  return cache={notes,out,incoming,titles}
 }
 function bind(n){
  const {titles}=index()
  const next=Object.create(null)
  for(const token of tokens(n)){
   const id=Object.hasOwn(n.anchors||{},token)?n.anchors[token]:titles.get(normal(token.split('#')[0]))
   if(id)next[token]=id
  }
  if(Object.keys(next).length||n.anchors)n.anchors=next
 }
 function beforeRename(target=current){
  if(!db||!target?.title)return
  const {incoming,notes}=index()
  for(const id of incoming.get(target.id)||[])bind(notes.get(id))
  invalid=true
 }
 function invalidate(){
  invalid=true;clearTimeout(repaint)
  repaint=setTimeout(mentions,430)
 }
 function mentions(){
  const area=$('mentions')
  area.hidden=true;area.replaceChildren()
  if(!db||!current)return
  const {out,incoming,notes}=index()
  const links=out.get(current.id)||[],back=incoming.get(current.id)
  for(const ref of links){
   const n=notes.get(ref.id)
   const b=button(area,'↗ '+(n.title||'无标题')+(ref.anchor?' · '+ref.anchor:''),()=>studio.visit(n,ref.anchor))
   b.title=ref.token||n.title
  }
  if(back?.size)button(area,'反向链接 '+back.size,()=>studio.open('map',current))
  area.hidden=!area.childElementCount
 }
 const box=$('linkSuggest')
 let pick=0,options=[]
 function hide(){box.hidden=true;options=[]}
 function suggest(){
  hide()
  if(!current)return
  const sel=getSelection(),node=sel.anchorNode
  if(!sel.isCollapsed||node?.nodeType!==3||!editorRoot().contains(node)||node.parentElement.closest('pre,code'))return
  const offset=sel.anchorOffset,m=node.data.slice(0,offset).match(/\[\[([^\]\n]*)$/)
  if(!m)return
  const [q,anchor]=m[1].split('#')
  const hits=[]
  for(const n of db.notes){
   if(!n.title||!normal(n.title).includes(normal(q)))continue
   if(anchor===undefined)hits.push([n,n.title])
   else if(normal(n.title)===normal(q)){
    for(const s of n.body.split('\n').map(v=>v.replace(/^\s*[#>*-]+\s*/,'').trim()).filter(Boolean)){
     if(normal(s).includes(normal(anchor))&&!s.includes('[['))hits.push([n,n.title+'#'+s.slice(0,54)])
     if(hits.length>=8)break
    }
   }
   if(hits.length>=8)break
  }
  if(!hits.length)return
  box.replaceChildren();pick=0
  for(const [n,token] of hits){
   const b=button(box,token,()=>{
    if(!node.isConnected||!current)return hide()
    const r=document.createRange()
    r.setStart(node,offset-m[0].length)
    r.setEnd(node,offset+(node.data.slice(offset).startsWith(']]')?2:0))
    sel.removeAllRanges();sel.addRange(r)
    hide()
    document.execCommand('insertText',false,'[['+token+']]')
    current.anchors={...current.anchors,[token]:n.id};capture();change()
   })
   b.onmousedown=e=>e.preventDefault()
   b.title=token+' · '+n.folders.join('/')
   options.push(b)
  }
  options[0].className='picked'
  const r=sel.getRangeAt(0).getBoundingClientRect()
  box.hidden=false;box.style.left=Math.max(6,Math.min(innerWidth-box.offsetWidth-8,r.left))+'px'
  box.style.top=(r.bottom+box.offsetHeight+8<innerHeight?r.bottom+6:Math.max(5,r.top-box.offsetHeight-5))+'px'
 }
 $('editor').addEventListener('input',e=>{if(!e.isComposing)requestAnimationFrame(suggest)})
 $('editor').addEventListener('compositionend',()=>requestAnimationFrame(suggest))
 window.addEventListener('keydown',e=>{
  if(box.hidden||e.isComposing)return
  if(['Escape','Enter','ArrowDown','ArrowUp','Tab'].includes(e.key)){
   e.preventDefault();e.stopImmediatePropagation()
   if(e.key==='Escape')return hide()
   if(e.key==='Enter'||e.key==='Tab')return options[pick].click()
   options[pick].className=''
   pick=(pick+(e.key==='ArrowUp'?-1:1)+options.length)%options.length
   options[pick].className='picked'
  }else if(e.key.startsWith('Arrow'))hide()
 },true)
 document.addEventListener('pointerdown',e=>{if(!box.contains(e.target))hide()},true)
 $('writing').addEventListener('scroll',hide)
 $('editor').addEventListener('click',e=>{
  if(!e.ctrlKey||!current)return
  const caret=document.caretRangeFromPoint(e.clientX,e.clientY)
  const text=caret?.startContainer.data
  if(!text)return
  for(const m of text.matchAll(/\[\[([^\]\n]+)\]\]/g)){
   if(caret.startOffset<m.index||caret.startOffset>m.index+m[0].length)continue
   const {notes,out}=index(),ref=out.get(current.id)?.find(r=>r.token===m[1].trim())
   if(ref){studio.visit(notes.get(ref.id),ref.anchor);break}
  }
 })
 function page(ui,name,n){
  const {panel,el,btn,line,select,head,visit,openBook}=ui
  invalid=true
  const {out,incoming,notes}=index()
  if(name==='roam')return renderRoam(ui,notes,out,n,incoming)
  head('知识图谱').title='点击节点定位，拖动画布平移，Ctrl + 滚轮缩放。虚线表示来源，点线表示分类归属。'
  const fields=line(panel),search=el(fields,'input')
  search.placeholder='查找节点'
  const labels=new Map(),edges=new Map(),booksById=new Map()
  const relations=new Map(),edgeKey=(a,b)=>[a,b].sort().join('|')
  function join(a,b,type='直接关联'){
   const key=edgeKey(a,b)
   if(!relations.has(key))relations.set(key,new Set())
   relations.get(key).add(type)
   if(a===b)return
   for(const [from,to] of [[a,b],[b,a]]){
    if(!edges.has(from))edges.set(from,new Set())
    edges.get(from).add(to)
   }
  }
  for(const x of db.notes){
   labels.set(x.id,noteLabel(x))
   for(const {id} of out.get(x.id))join(x.id,id)
   for(const link of x.links||[]){labels.set(link.id,link.name);booksById.set(link.id,link);join(x.id,link.id,'资料来源')}
  }
  const projects=study.planning.projects
  for(const p of projects){
   labels.set(p.id,p.name)
   if(p.parent)join(p.id,p.parent)
   for(const id of p.notes)if(notes.has(id))join(p.id,id)
   for(const id of p.books){labels.set(id,byId.get(id)?.name||'资料');join(p.id,id)}
   if(p.folder)for(const x of db.notes)if(contains(x,p.folder))join(p.id,x.id,'分类归属')
  }
  for(const data of study.days.values())for(const t of data.plans)if(t.project){
   if(notes.has(t.note))join(t.project,t.note)
   if(t.book){labels.set(t.book,byId.get(t.book)?.name||'资料');join(t.project,t.book)}
  }
  if(!labels.size)return ui.message('还没有可以展示的节点。')
  let center=labels.has(n?.id)?n.id:labels.keys().next().value,scope='local',offset=0
  const chooser=select(fields,[['local','局部图谱'],['all','全局图谱'],...projects.map(p=>[p.id,'项目 · '+p.name])],scope,v=>{
   scope=v;if(projects.some(p=>p.id===v))center=v
   offset=0;draw()
  })
  const projectIds=new Set(projects.map(p=>p.id))
  const kindOf=id=>notes.has(id)?notes.get(id).kind==='question'?'问题':'笔记':projectIds.has(id)?'项目':'资料'
  const types=select(fields,['所有节点','笔记','问题','项目','资料'].map(x=>[x,x]),'所有节点',()=>{offset=0;draw()})
  const rel=select(fields,['所有关系','直接关联','资料来源','分类归属'].map(x=>[x,x]),'所有关系',()=>{offset=0;draw()})
  const match=(a,b)=>!rel.selectedIndex||relations.get(edgeKey(a,b))?.has(rel.value)
  const frame=el(panel,'div','','netFrame'),view=el(frame,'div','','netView'),area=el(view,'div','','netArea'),listing=el(frame,'div','','netList'),row=line(panel)
  let scale=1,dx=0,dy=0,drag
  const update=()=>area.style.transform='translate('+dx+'px,'+dy+'px) scale('+scale+')'
  function zoom(f){scale=Math.max(.55,Math.min(3,scale*f));update()}
  btn(fields,'−',()=>zoom(.85)).title='缩小'
  btn(fields,'＋',()=>zoom(1.18)).title='放大'
  function reset(){scale=1;dx=dy=0;update()}
  btn(fields,'复位',reset)
  btn(fields,'详情',()=>listing.hidden=!listing.hidden)
  view.onwheel=e=>{if(e.ctrlKey){e.preventDefault();zoom(e.deltaY<0?1.12:1/1.12)}}
  view.onpointerdown=e=>{if(e.target.closest('button')||e.button)return;drag=[e.clientX-dx,e.clientY-dy];view.setPointerCapture(e.pointerId)}
  view.onpointermove=e=>{if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];update()}}
  view.onlostpointercapture=()=>drag=null
  function focus(id){reset();center=id;offset=0;chooser.value=scope='local';search.value='';draw()}
  function draw(){
   area.replaceChildren();row.replaceChildren();listing.replaceChildren()
   const q=normal(search.value)
   const neighborhood=edges.get(center)||new Set()
   let ids=Array.from(scope==='all'||q?labels.keys():neighborhood).filter(id=>id!==center&&(!types.selectedIndex||kindOf(id)===types.value)&&(!rel.selectedIndex||((scope==='all'||q)?[...edges.get(id)||[]].some(b=>match(id,b)):match(center,id)))&&normal(labels.get(id)).includes(q))
   if(scope==='all')ids.sort((a,b)=>(edges.get(b)?.size||0)-(edges.get(a)?.size||0))
   const shown=ids.slice(offset,offset+14)
   const coords=new Map([[center,[50,50]]])
   shown.forEach((id,i)=>{
    const theta=2*Math.PI*i/shown.length-Math.PI/2
    coords.set(id,[50+38*Math.cos(theta),50+40*Math.sin(theta)])
   })
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   area.append(svg)
   for(const [id,[x,y]] of coords){
    for(const other of edges.get(id)||[]){
     if(!match(id,other)||other<=id||!coords.has(other))continue
     const [a,b]=coords.get(other),edge=document.createElementNS(svg.namespaceURI,'line')
     for(const [k,v] of Object.entries({x1:x,y1:y,x2:a,y2:b}))edge.setAttribute(k,v+'%')
     const t=rel.selectedIndex?rel.value:[...relations.get(edgeKey(id,other))][0]
     edge.setAttribute('stroke-dasharray',t==='资料来源'?'7 4':t==='分类归属'?'2 4':'none')
     svg.append(edge)
    }
    const node=btn(area,labels.get(id),()=>focus(id),id===center?'primary':notes.has(id)?'':'volumeNode')
    node.title=labels.get(id);node.style.left=x+'%';node.style.top=y+'%'
   }
   el(row,'strong',labels.get(center)+' · '+ids.length+' 项')
   if(offset)btn(row,'上一组',()=>{offset-=14;draw()})
   if(offset+14<ids.length)btn(row,'下一组',()=>{offset+=14;draw()})
   el(listing,'strong','节点详情')
   if(!ids.length)el(listing,'p',q||types.selectedIndex||rel.selectedIndex?'没有匹配的节点':'暂无关联，可切换到全局图谱。')
   for(const id of [center,...shown]){
    const kind=notes.has(id)?incoming.get(center)?.has(id)?'反向链接':notes.get(id).kind==='question'?'问题':'笔记':projects.some(p=>p.id===id)?'项目':'资料'
    const caption=kind+'　'+labels.get(id)
    if(id!==center&&edges.get(center)?.has(id))el(listing,'small',[...relations.get(edgeKey(center,id))].join(' · '))
    btn(listing,caption,()=>{
     if(notes.has(id))visit(notes.get(id))
     else if(kind==='项目'){ui.close();study.planner.showAt(study.today(),id)}
     else if(byId.has(id))openBook(id,booksById.get(id)?.page);else alert('资料当前不可用')
    }).title=caption
   }
  }
  search.oninput=()=>{offset=0;draw()};draw()
 }
 return {invalidate,beforeRename,mentions,bind,page}
})()
