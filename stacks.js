// Keep shelf transforms and typography separate from the note editor.
const stacks=(()=>{
const get=id=>document.getElementById(id)
const host=get('stacks'),root=host.attachShadow({mode:'open'})
root.innerHTML=`<link rel="stylesheet" href="stacks.css"><section id="room"><main></main></section>
<section id="stage" hidden>
<header><button id="back">藏书室</button><h2 class="cut" id="name"></h2><span class="fill"></span><small id="number"></small><button id="help" title="浏览帮助" aria-label="浏览帮助">?</button><button id="manage" title="书架与浏览外观" aria-label="书架与浏览外观" aria-haspopup="menu"></button></header>
<div class="exhibit"><div class="track"></div><div class="ledge"></div><button class="arrow" id="prev" title="上一本（←）" aria-label="上一本"></button><button class="arrow" id="next" title="下一本（→）" aria-label="下一本"></button></div>
<div id="caption" aria-live="polite"></div></section>
<dialog id="detail"></dialog><dialog id="form"></dialog>`
const $=s=>root.querySelector(s),el=(tag,cls='',txt='')=>{let a=document.createElement(tag);a.className=cls;a.textContent=txt;return a},btn=(t,fn,c='')=>{let a=el('button',c,t);a.onclick=fn;return a}
const paths={recent:'M12 6C9 4 6 4 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',home:'M3 4v16h4V4zM10 4v16h3V4zM15 5l4-1 3 15-4 1z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',settings:'M4 6h6m4 0h6M4 12h11m4 0h1M4 18h2m4 0h10M14 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',add:'M12 4v16M4 12h16',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',back:'M21 12H3m7-7-7 7 7 7',go:'M5 19 19 5M6 5h13v13',leaf:'M12 22V9M12 18Q3 16 3 10q7 0 9 8M12 18q9-2 9-8-7 0-9 8M12 12Q6 6 12 1q6 5 0 11M6 21q6-4 12 0',star:'M12 1l2 8 6-5-5 7 8 1-8 1 5 7-6-5-2 8-2-8-6 5 5-7-8-1 8-1-5-7 6 5z',bud:'M12 23V2M12 17Q4 20 3 13q7-1 9 4t9-4q-7-1-9 4M12 10Q4 13 5 5q5 0 7 5t7-5q-5 0-7 5'}
paths.fern='M4 22Q14 15 17 3M8 18Q2 17 3 11q5 1 5 7 6-6 10-2-4 5-10 2M13 12Q7 10 9 5q4 1 4 7 5-6 9-3-3 5-9 3M16 7Q13 2 20 1q0 5-4 6'
paths.bloom='M12 21V13M12 18Q2 14 2 5q7 1 10 8 3-7 10-8 0 9-10 13M12 14Q5 7 12 1q7 6 0 13M4 19q8 5 16 0'
function ico(id){let a=el('span');a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[id]+'"/></svg>';return a.firstChild}
for(const id of ['prev','next','back'])$('#'+id).prepend(ico(id))
let tile=el('canvas');tile.width=tile.height=160;let ctx=tile.getContext('2d'),grain=ctx.createImageData(160,160)
for(let i=0;i<grain.data.length;i+=4){grain.data.fill(Math.random()*255,i,i+3);grain.data[i+3]=190}
ctx.putImageData(grain,0,0);host.style.setProperty('--grain','url('+tile.toDataURL()+')')
const tones=['#e1c393','#26372a','#782c23','#d39638','#243449','#e4cba5','#19332a','#2a3e53','#673b2d','#e2bc8f','#193827','#802620','#cf9140','#302e2b']
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max)),stage=$('#stage'),room=$('#room'),q=get('findBook'),detail=$('#detail'),form=$('#form')
let focusView,scrollY0=0,tapTimer,shelves=[],roomCurrent=false
let roomAnchor,visit,flight
const roomTracks=new WeakMap()
const positions=new Map()
const libraryDefaults={width:88,binding:'auto',tint:true,fade:false,shadow:'soft'}
const options={...libraryDefaults}
try{Object.assign(options,JSON.parse(localStorage.getItem('anote.libraryStyle')))}catch{}
function styleShelf(){
 const width=[85,88,90,100].includes(options.width)?options.width:88
 host.style.setProperty('--exhibit-width',width+'%')
 host.style.setProperty('--shelf-shadow',options.shadow==='classic'?'.46':'.23')
 host.style.setProperty('--cloth-tint',options.tint?'13%':'0%')
 host.dataset.binding=options.binding
}
styleShelf()
function customize(patch){
 Object.assign(options,patch)
 try{localStorage.setItem('anote.libraryStyle',JSON.stringify(options))}catch{}
 styleShelf()
 if('fade' in patch&&focusView)focusView.draw()
 if(patch.binding){
  if(focusView)focusView.measure()
  else visible.forEach(v=>v.measure())
 }
}
function styleMenu(){
 const pick=(key,choices)=>choices.map(([value,label])=>['',label,()=>customize({[key]:value}),options[key]===value])
 return [
  ['expandTree','展示宽度',pick('width',[[100,'全宽'],[90,'90%'],[88,'88%'],[85,'85%']])],
  ['shelfMode','自动装帧',pick('binding',[['auto','按书名选择'],['type','几何排印'],['cloth','布面精装']])],
  ['appearance','封面融入主题色',()=>customize({tint:!options.tint}),options.tint],
  ['all','柔和层板阴影',()=>customize({shadow:options.shadow==='soft'?'classic':'soft'}),options.shadow==='soft'],
  ['bookOpen','轻淡远端书脊',()=>customize({fade:!options.fade}),options.fade],
  null,['restore','恢复默认外观',()=>customize(libraryDefaults)]
 ]
}
let folded=false
const pinned=()=>localStorage.getItem('anote.shelf.pin')==='1'
function pinSidebar(){
 const pin=!pinned()
 localStorage.setItem('anote.shelf.pin',pin?'1':'0')
 if(pin){sidebarVisible(true);folded=false}
}
get('menu').addEventListener('click',()=>{if(focusView)folded=false})
$('#manage').append(ico('settings'))
$('#help').onclick=()=>{
 dialog('浏览帮助')
 for(const text of ['滚动鼠标或横向拖动书架选书，也可以按 ← 或 →。','单击选中的封面或按 Enter 查看详情，双击继续阅读。','按 Esc 返回藏书室，Ctrl + K 搜索资料。'])form.append(el('p','',text))
}
function animate(node,frames,duration=380){
 if(motionLevel()==='soft')return node.animate([{opacity:.65},{opacity:1}],130)
 if(motionLevel()==='full')return node.animate(frames,{duration,easing:'cubic-bezier(.22,.78,.2,1)'})
}
function parts(title){
 const m=title.match(/^(.+?)(?:[:：]|\s[—–-]\s)\s*(.+)$/)
 return m?[m[1],m[2]]:[title,'']
}
function full(b){return [b.name,b.subtitle].filter(Boolean).join(' — ')}
function meta(b){return [full(b),b.author,b.version,b.fmt].filter(Boolean).join('\n')}
const pen=document.createElement('canvas').getContext('2d')
function spineFit(a,b,H,w){
 const label=a.querySelector('.sp b'),sp=label.parentNode
 const title=(b.spine||b.name).replace(/\s+/g,' ').trim()
 label.textContent=title
 const han=(title.match(/[\u3400-\u9fff\u3040-\u30ff]/gu)||[]).length
 const latin=(title.match(/[a-z]/gi)||[]).length
 const min=11,max=clamp(w*.51,min,28)
 if(han>=latin){
  const length=Array.from(title).length*1.08
  const dense=length*max>H*.54
  sp.classList.toggle('longhan',dense)
  label.style.fontSize=clamp(H*(dense?.66:.54)/length,min,max)+'px'
  return
 }
 sp.classList.add('latin')
 const limit=H*.66
 label.style.width=limit+'px'
 pen.font='700 20px Georgia, serif'
 const width=t=>pen.measureText(t).width/20
 const one=limit/width(title)
 let size=clamp(one,min,Math.min(max,Math.max(min,H*.078)))
 if(one<min&&w>=29){
  const words=title.split(' ')
  let best=Infinity,pair
  for(let i=1;i<words.length;i++){
   const parts=[words.slice(0,i).join(' '),words.slice(i).join(' ')]
   const score=Math.max(...parts.map(width))
   if(score<best){best=score;pair=parts}
  }
  if(pair){
   size=clamp(limit/best,min,Math.min(21,w*.39))
   label.replaceChildren(...pair.map(t=>el('span','',t)))
  }
 }
 label.style.fontSize=size+'px'
}
function coverArt(b){
 const k=b.n%5,svg=el('span','engrave')
 let d=''
 if(b.row===1&&b.n===10||k===2){
  for(let i=0;i<20;i++)d+='<path d="M 0 '+(60+i*2)+' Q 30 '+(-30+i*3)+' 60 60 T 120 60 T 180 60 T 240 60"/>'
 }else if(k===0){
  for(let i=0;i<24;i++)d+='<ellipse cx="110" cy="65" rx="85" ry="30" transform="rotate('+i*7.5+' 110 65)"/>'
  d+='<circle cx="110" cy="65" r="20" fill="currentColor"/>'
 }else{
  for(let i=0;i<30;i++)d+='<path d="M '+(20+i*6)+' 115 L 200 '+(115-i*3.5)+' M '+(200-i*6)+' 15 L 20 '+(15+i*3.5)+'"/>'
 }
 svg.innerHTML='<svg viewBox="0 0 220 130" preserveAspectRatio="xMidYMid slice">'+d+'</svg>';return svg
}
function jacket(b){
 const a=el('div','cv bound'),idx=b.row===1&&b.n===10?1:b.version==='Python'?3:b.version==='R'?2:b.n%5
 const [paper,ink,print]=[['#142d43','#ffe0a1','#cf9d52'],['#ede2c3','#282721','#ae3f22'],['#185048','#ffebae','#e4c074'],['#742f24','#ffedbb','#f7bf69'],['#d4ad6f','#262622','#573120']][idx]
 a.style.setProperty('--paperback',paper);a.style.setProperty('--text',ink);a.style.setProperty('--print',print)
 const text=el('b','',b.name)
 text.style.fontSize=(b.name.length<9?13:b.name.length<=20?10.8:b.name.length<=40?9.1:7.5)+'cqw'
 a.append(el('div'),text,coverArt(b),el('span','credit',b.author||(b.version?'WITH  '+b.version.toUpperCase():'')))
 return a
}
const hint=el('div');hint.id='hover';hint.hidden=true;root.append(hint)
let timeoutHint
function hideHint(){clearTimeout(timeoutHint);hint.hidden=true}
for(const e of ['scroll','wheel','pointerdown','keydown','blur'])window.addEventListener(e,hideHint,true)
function showHint(a,b){
 hideHint()
 timeoutHint=setTimeout(()=>{
 if(!a.isConnected||!a.matches(':hover')||a.hasAttribute('aria-current')||root.querySelector('dialog[open]'))return
 const r=a.getBoundingClientRect()
 hint.textContent=meta(b);hint.hidden=false
 hint.style.left=clamp(r.left+r.width/2-hint.offsetWidth/2,10,innerWidth-hint.offsetWidth-10)+'px'
 hint.style.top=clamp(r.bottom+9,12,innerHeight-hint.offsetHeight-15)+'px'
 },425)
}
function front(b){
 if(!b.name||b.name==='未命名资料'){
  const art=el('div','cv bound ornament')
  art.style.setProperty('--paperback','var(--room-surface)')
  art.style.setProperty('--print','var(--room-green)')
  art.append(el('div'),coverArt(b));return art
 }
 if(options.binding==='type'||(options.binding!=='cloth'&&(b.series||b.name.length>8||/[a-z]/i.test(b.name))))return jacket(b)
 let a=el('div','cv'),k=b.art
 a.style.setProperty('--pos',[.45,50,99.55][k%3]+'% '+(k<3?.6:99.4)+'%')
 a.style.setProperty('--text',[0,4].includes(k)?'#261b10':'#ffdf99')
 a.append(el('div'),el('b','',b.name),el('small','',b.author))
 a.children[1].style.fontSize=(b.name.length>16?8.5:b.name.length<7?Math.min(15.5,79/b.name.length):10.1)+'cqw'
 return a
}
function volume(b,i){
 let a=btn('',null,'volume'),s=el('div','sp'),c=front(b),col=(b.n+Math.floor(b.n/14)*3+b.row*3)%tones.length
 a.classList.toggle('manuscript',['DOC','DOCX','TXT','MD','RTF'].includes(b.fmt))
 a.setAttribute('aria-label',meta(b));a.dataset.book=b.name;a.addEventListener('pointerenter',()=>showHint(a,b));a.addEventListener('pointerleave',hideHint);a.style.setProperty('--bg',tones[col]);a.style.setProperty('--foil',[0,3,5,9,12].includes(col)?'#39220d':'#f5d28a')
 s.append(el('i','',['◇','❧','✧'][i%3]),el('b','',b.name),ico(['leaf','star','bud','fern','bloom'][(i*7+b.row)%5]),el('small','',b.fmt),el('em'))
 c.style.containerType='inline-size';let hinge=el('div','hinge');hinge.append(s,c);a.append(hinge);return a
}
let lifted
function settleBook(){
 if(!lifted)return
 lifted.classList.remove('lifted')
 lifted.style.removeProperty('--tilt')
 lifted.style.removeProperty('--glint')
 lifted=null
}
window.addEventListener('blur',settleBook)
reduceMotion.addEventListener('change',settleBook)
class Rack{
 constructor(track,sh,list,big=false,initial){
  this.track=track;this.sh=sh;this.list=list;this.big=big;this.nodes=new Map();this.current=-1
  this.pos=this.goal=Math.max(0,list.indexOf(initial||sh.books[sh.index]));this.measure()
  track.onpointerdown=e=>{
   settleBook()
   if(e.button)return
   clearTimeout(tapTimer);this.drag={x:e.clientX,p:this.pos,id:e.pointerId};this.moved=false;e.target.setPointerCapture(e.pointerId)
  }
  track.onpointermove=e=>{
   let d=this.drag
   if(!d||d.id!==e.pointerId)return
   if(!this.moved&&Math.abs(e.clientX-d.x)<5)return
   this.moved=true;track.setPointerCapture(e.pointerId);this.seek(d.p-(e.clientX-d.x)/this.w)
  }
  track.onpointerup=track.onpointercancel=()=>{if(this.drag&&this.moved)this.seek(Math.round(this.goal));this.drag=null}
  track.onwheel=e=>{if(!big&&!e.shiftKey&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))return;this.wheel(e)}
 }
 wheel(e){
  if(e.ctrlKey)return
  e.preventDefault()
  let d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
  this.seek(this.goal+clamp(d*(e.deltaMode?35:1)/100,-2,2))
  clearTimeout(this.snap);this.snap=setTimeout(()=>this.seek(Math.round(this.goal)),135)
 }
 measure(){
  const focused=this.big&&this.current>=0&&root.activeElement===this.nodes.get(this.current)
  if(this.big)stopFlight()
  this.W=this.track.clientWidth;if(!this.W)return;this.H=this.track.clientHeight/(this.big?1.25:1.13);this.D=this.H*.66
  const broad=this.list.some(b=>/[A-Za-z]{4}/.test(b.spine||b.name)),minWidth=broad?35:20
  this.w=this.big?Math.max(this.H*.145,minWidth): (this.W-this.D-14)/Math.max(1,Math.ceil((this.W-this.D-14)/Math.max(this.H*.147,minWidth)))
  this.n=Math.max(0,Math.floor((this.W-this.D-14)/this.w+.01))
  this.nodes.forEach(a=>{releaseCover(a.querySelector('.cv'));a.remove()});this.nodes.clear();this.current=-1;this.draw()
  if(visit?.rack===this&&detail.open&&sameSelection(visit)){
   const hidden=visit.source.classList.contains('inDetail')
   visit.source=this.nodes.get(this.current)
   visit.source.classList.toggle('inDetail',hidden)
  }
  if(focused)this.nodes.get(this.current)?.focus({preventScroll:true})
 }
 seek(x){
  settleBook()
  if(this.big)stopFlight()
  this.goal=clamp(x,0,this.list.length-1)
  if(this.frame)return
  let last=performance.now()
  const tick=t=>{
   this.frame=0;if(!this.track.isConnected||!this.track.clientWidth||this.big&&this!==focusView)return
   const k=1-Math.exp(-clamp(t-last,1,50)*(this.drag ? .055 : .010));last=t
   this.pos+=k*(this.goal-this.pos)
   if(motionLevel()!=='full'||Math.abs(this.pos-this.goal)<.001)this.pos=this.goal
   this.draw()
   if(this.pos!==this.goal)this.frame=requestAnimationFrame(tick)
  }
  this.frame=requestAnimationFrame(tick)
 }
 pick(i,event){
  if(this.moved&&event.detail)return
  if(!this.big){openShelf(this.sh,this.list,this.list[i]);return}
  if(i!==this.current){clearTimeout(tapTimer);this.seek(i);return}
  clearTimeout(tapTimer)
  if(event.detail>=2)read(this.list[i],this)
  else if(!event.detail)info()
  else{
   const key=this.sh.key,id=this.list[i].file.id
   tapTimer=setTimeout(()=>{
    if(focusView?.sh.key===key&&focusView.list[focusView.current]?.file.id===id)info()
   },290)
  }
 }
 draw(){
  const {pos:p,w,H,D,W,list,big}=this,at=Math.round(p)
  const offset=big?0:clamp(p-Math.round(this.n*.34),0,Math.max(0,list.length-1-this.n))
  const start=big?Math.max(0,at-Math.ceil(W/w/2)-2):Math.floor(offset)
  let end=Math.min(list.length-1,big?2*at-start+Math.ceil(W/w/2):Math.ceil(offset)+this.n)
  if(big)end=Math.min(list.length-1,at+Math.ceil(W/w/2)+2)
  for(let [i,a] of this.nodes)if(i<start||i>end){releaseCover(a.querySelector('.cv'));a.remove();this.nodes.delete(i)}
  for(let i=start;i<=end;i++){
   let a=this.nodes.get(i),b=list[i]
   const left=w*.095*Math.sin(i*2.04),right=w*.095*Math.sin((i+1)*2.04),thick=w+right-left
   if(!a){
    a=volume(b,i);this.nodes.set(i,a);this.track.append(a)
    a.onclick=e=>this.pick(i,e)
    a.oncontextmenu=e=>contextMenu(e,[['shelfMode','打开阅读',()=>read(b)],['rename','编辑书籍信息',()=>revise(b)],['tag','调整分类',()=>pick(b.file)],null,['shelfMode','从此书架移出',()=>omit(this.sh,b.file)],['shelfMode','从所有书架移出',()=>omitAll(b.file)]])
    a.style.setProperty('--w',thick-.8+'px');a.style.setProperty('--d',D+'px')
    const height=H*(.953+.046*Math.sin(i*37+2)**2)
    a.style.setProperty('--height',height+'px')
    if(thick<43||height<212)a.querySelector('.sp small').remove()
    a.style.fontSize=clamp(Math.min(w*.30,height*.064),10,17)+'px'
    spineFit(a,b,height,thick)
    a.onpointerenter=a.onpointermove=e=>{
     if(this.drag||this.frame||e.buttons||e.pointerType==='touch'||motionLevel()!=='full')return
     if(lifted!==a){settleBook();lifted=a;a.classList.add('lifted')}
     if(i!==this.current)return
     const r=a.getBoundingClientRect()
     if(!r.width||!r.height)return
     const x=clamp((e.clientX-r.left)/r.width-.5,-.5,.5),y=clamp((e.clientY-r.top)/r.height-.5,-.5,.5)
     a.style.setProperty('--tilt',[-y,x,0,Math.hypot(x,y)*10+'deg'].join(' '))
     a.style.setProperty('--glint',50+x*80+'%')
    }
    a.onpointerleave=a.onpointercancel=()=>{if(lifted===a)settleBook()}
   }
   const r=i-p,f=Math.max(0,1-Math.abs(r)),o=f*f*(3-2*f),angle=o*Math.PI/2
   const space=Math.abs(r)<1?(r+Math.sin(Math.PI*r)/Math.PI)/2:Math.sign(r)/2
   const x=(big?W/2:(p-offset)*w+D/2+7)+r*w+(D-w+14)*space
   const width=Math.sin(angle)*D+Math.cos(angle)*thick,center=x+(left+right)*.5*(1-o)-width/2
   a.style.width=width+'px';a.firstChild.style.transform='rotateY('+(-90*o)+'deg)'
   a.style.transform='translate3d('+center+'px,'+(-o*H*(big ? .07 : .043))+'px,0) rotateZ('+(-o*(big?4:3))+'deg) scale('+(1+o*(big ? .085 : .036))+')'
   if(big&&options.fade)a.style.opacity=1-.15*clamp((Math.abs(x-W/2)/W-.28)/.22,0,1)
   else if(a.style.opacity)a.style.removeProperty('opacity')
   a.style.zIndex=100-Math.floor(Math.abs(r)*2);a.firstChild.firstChild.style.setProperty('--shade',o*.55);a.firstChild.lastChild.style.setProperty('--shade',(1-o)*.5)
   a.toggleAttribute('aria-current',i===at)
  }
  if(this.current!==at){
   hideHint()
   this.current=at;this.sh.index=at
   positions.set(this.sh.key,list[at].file.id)
   const face=this.nodes.get(at).querySelector('.cv')
   if(!face.querySelector('img'))observeCover(face,list[at].file)
   if(big)caption(this)}
 }
}

function asBook(file){
 const saved=db.books[file.id]||{},base=inferredLabel(file)
 const [title,sub]=parts(base),n=parseInt(file.id.slice(0,7),16)||Array.from(file.id).reduce((n,c)=>Math.imul(n^c.codePointAt(0),16777619)>>>0,2166136261)
 const version=base.match(/with applications in (python|r)\b/i)?.[1]
 const spine=saved.spine||(version?title.replace(/^(?:an? )?introduction to /i,'')+' · '+version:'')
 return {file,name:saved.displayTitle||title,subtitle:saved.subtitle??sub,author:saved.author||'',spine,version,source:saved.source||'',original:file.name,fmt:file.ext.toUpperCase(),n,art:n%6,row:n%7}
}
function matches(b,words){
 if(!words.length||!words[0])return true
 const s=db.books[b.id],text=[b.relative,s?.displayTitle,s?.subtitle,s?.author,s?.spine,s?.source].join(' ').toLowerCase()
 return words.every(x=>text.includes(x))
}
const idOf=s=>JSON.stringify([s.root,s.relative])
const leaf=path=>path.split('\\').filter(Boolean).at(-1)||path
function layout(){
 const names=new Set((prefs.shelves||[]).map(s=>s.root))
 return [...(prefs.shelves||[]).filter(s=>prefs.roots.includes(s.root)),...prefs.roots.filter(r=>!names.has(r)&&!prefs.hiddenShelves?.includes(r)).map(r=>({root:r,relative:'',title:leaf(r),pinned:false}))]
}
function autoMatch(sh,f){
 return f.root===sh.root&&f.relative.startsWith(sh.relative)&&(!sh.rule||sh.rule.split(',').includes(f.ext))
}
// Rows keep their original shelf and file references in event handlers.
function sameRow(a,b){
 const {books:before,ids:oldIds,...oldRow}=a
 const {books:after,ids:newIds,...newRow}=b
 if(before.length!==after.length||JSON.stringify(oldRow)!==JSON.stringify(newRow))return false
 return before.every((book,i)=>{
  const next=after[i]
  return book.file===next.file&&book.name===next.name&&book.subtitle===next.subtitle&&
   book.author===next.author&&book.spine===next.spine&&book.source===next.source
 })
}
function show(all,reuseRoom=false,anchorId){
 const prior=reuseRoom&&roomCurrent&&!focusView?shelves:null
 const words=bookQuery().toLowerCase().trim().split(/\s+/)
 const groups=new Map(),explicit=new Map()
 shelves=layout().map(s=>({...s,ids:new Set(s.exceptions||[]),books:[],key:idOf(s),hit:words.every(w=>s.title.toLowerCase().includes(w))})).sort((a,b)=>Number(b.pinned)-Number(a.pinned))
 for(const sh of shelves){
  if(!groups.has(sh.root))groups.set(sh.root,new Map())
  groups.get(sh.root).set(sh.relative,sh)
  for(const id of (sh.manual?sh.exceptions:sh.added)||[]){
   if(!explicit.has(id))explicit.set(id,[])
   explicit.get(id).push(sh)
  }
 }
 for(const file of all){
  const group=groups.get(file.root)
  if(!group)continue
  let path='',book
  const match=matches(file,words)
  for(const sh of explicit.get(file.id)||[])if((sh.manual||!sh.ids.has(file.id))&&(sh.hit||match))sh.books.push(book??=asBook(file))
  for(const segment of file.relative.split('\\')){
   const sh=group.get(path)
   if(sh&&!sh.manual&&!sh.ids.has(file.id)&&autoMatch(sh,file)&&!explicit.get(file.id)?.includes(sh)&&(sh.hit||match))sh.books.push(book??=asBook(file))
   path+=segment+'\\'
  }
 }
 const filtered=words[0]||category!==''||shelfTab!=='all'
 shelves=shelves.filter(sh=>sh.books.length||(!filtered&&(!get('rootFilter').value||get('rootFilter').value===sh.root)))
 for(const sh of shelves){
  const prev=positions.get(sh.key)
  let i=prev?sh.books.findIndex(b=>b.file.id===prev):-1
  if(i<0&&sh.books.length){
   let latest=0
   sh.books.forEach((b,j)=>{const t=db.books[b.file.id]?.lastRead||0;if(t>latest){latest=t;i=j}})
  }
  sh.index=i>=0?i:Math.min(10,Math.floor(sh.books.length/3))
 }
 if(prior?.length&&prior.length===shelves.length&&prior.every((sh,i)=>sameRow(sh,shelves[i]))){
  shelves=prior
  return
 }
 roomCurrent=false
 const previous=focusView&&shelves.find(s=>s.key===focusView.sh.key&&s.books.length)
 if(previous&&!q.matches(':focus')){
  const current=focusView.list[focusView.current]
  const same=current&&previous.books[previous.index]?.file.id===current.file.id
  const focused=root.activeElement===focusView.nodes.get(focusView.current)
  openShelf(previous,previous.books,null,false,same)
  if(focused)(same?focusView.nodes.get(focusView.current):$('#back'))?.focus({preventScroll:true})
  return
 }
 leave()
 render()
 if(anchorId){
  let found
  for(const sh of shelves){
   const index=sh.books.findIndex(b=>b.file.id===anchorId)
   if(index<0)continue
   if(found){found=null;break}
   found={sh,index}
  }
  if(found){
   found.sh.index=found.index
   const track=roomTracks.get(found.sh)
   room.scrollTop+=track.getBoundingClientRect().top-room.getBoundingClientRect().top-48
  }
 }
 roomCurrent=true
}
function progress(b){
 const state=db.books[b.file.id]
 if(!state?.page)return '未读'
 return '第 '+state.page+' / '+(state.total||'–')+(['pdf','pptx'].includes(b.file.ext)?' 页':' 节')
}
function readingSource(file,rack){
 if(!file||motionLevel()!=='full'||document.hidden)return
 // Only the selected instance may supply a cover, even if two racks share the file.
 let cover,volume
 if(detail.open){
  if(flight||visit?.id!==file.id)return
  cover=visit.cover
 }else{
  if(!rack||rack!==focusView||rack.list[rack.current]?.file.id!==file.id)return
  volume=rack.nodes.get(rack.current)
  cover=volume?.querySelector('.cv')
 }
 const box=bounds(cover)
 if(!box)return
 // The visual box includes the tilt. Recover the face size before rotating it.
 const matrix=new DOMMatrixReadOnly(getComputedStyle(volume||cover).transform)
 const scale=Math.hypot(matrix.a,matrix.b)
 const jacket=cover.cloneNode(true)
 jacket.style.removeProperty('rotate')
 if(volume)jacket.style.setProperty('--bg',volume.style.getPropertyValue('--bg'))
 return {jacket,left:box.left+box.width/2,top:box.top+box.height/2,
  width:cover.offsetWidth*scale,height:cover.offsetHeight*scale,angle:Math.atan2(matrix.b,matrix.a)}
}
let bindingSheet
function read(b,rack){
 clearTimeout(tapTimer)
 const file=byId.get(b.file.id)
 const from=readingSource(file,rack)
 dismissDetail()
 readBook(file)
 // readBook validates and switches routes synchronously, before its first await.
 if(!from||get('reader').hidden||active!==file||!window.pageMotion?.openBinding)return
 const {jacket}=from
 const layer=el('div','readingBinding'),shadow=layer.attachShadow({mode:'open'})
 layer.inert=true
 layer.setAttribute('aria-hidden','true')
 const book=el('div','readingBook'),board=el('div','readingBoard')
 // Reuse the loaded local rules synchronously. A second link can start the
 // hinge hundreds of milliseconds after the reader has started to fade in.
 if(!bindingSheet){
  const source=$('link').sheet
  if(!source)return
  bindingSheet=new CSSStyleSheet()
  bindingSheet.replaceSync(Array.from(source.cssRules,r=>r.cssText).join('\n'))
 }
 shadow.adoptedStyleSheets=[bindingSheet]
 jacket.querySelector('img[hidden]')?.remove()
 board.append(jacket,el('div','endpaper'))
 book.append(el('div','pageBlock'),board)
 shadow.append(book)
 pageMotion.openBinding(layer,book,from)
}
function caption(v){
 const b=v.list[v.current],cap=$('#caption')
 $('#number').textContent=(v.current+1)+' / '+v.list.length
 $('#prev').disabled=!v.current;$('#next').disabled=v.current===v.list.length-1
 const wrap=el('div')
 const title=el('h2','',b.name),sub=el('div','sub',b.subtitle)
 title.title=b.name;sub.title=b.subtitle
 const byline=el('p','byline cut',b.author),status=el('span','readingState',progress(b))
 byline.title=b.author
 const actions=el('div','readActions')
 actions.append(status,btn(db.books[b.file.id]?.page?'继续阅读':'开始阅读',()=>read(b,v),'primary'),btn('书籍详情',info))
 wrap.append(title,byline,sub,actions)
 cap.replaceChildren(wrap);animate(wrap,[{transform:'translateY(40%)'},{transform:'none'}],280)
}
const visible=new Map()
let afterRows
room.addEventListener('wheel',cancelBookLayout,{passive:true})
function onVisibleRows(callback){
 if(focusView||!room.querySelector('.track'))callback()
 else afterRows=callback
}
function visibleVolumes(){
 const items=[]
 for(const rack of focusView?[focusView]:visible.values()){
  for(const [i,node] of rack.nodes){
   items.push({node,id:rack.list[i].file.id,rack:rack.sh.key,clip:rack.track,base:node.style.transform})
  }
 }
 return items
}
function clearTrack(t){
 for(const c of t.querySelectorAll('.cv'))releaseCover(c)
 t.replaceChildren()
}
const rows=new IntersectionObserver(entries=>{
 for(const {target:t,isIntersecting} of entries){
  if(!t.isConnected)continue
  if(!isIntersecting){
   const v=visible.get(t)
   if(v){cancelAnimationFrame(v.frame);clearTimeout(v.snap);visible.delete(t);clearTrack(t);t.onpointerdown=t.onpointermove=t.onpointerup=t.onpointercancel=t.onwheel=null}
  }else if(!visible.has(t)&&t.clientWidth)visible.set(t,new Rack(t,t.sh,t.sh.books))
 }
 if(afterRows&&visible.size){
  const callback=afterRows
  afterRows=null
  callback()
 }
},{root:room,rootMargin:'160px'})
function render(){
 const box=$('main'),scroll=room.scrollTop
 rows.disconnect();visible.clear();clearTrack(box)
 for(const sh of shelves){
  const row=el('section','row'),line=el('div','line'),tr=el('div','track')
  const go=()=>sh.books.length?openShelf(sh):manage(sh),label=btn('',go)
  label.title=(sh.books.length?'进入':'管理')+'书架 · '+sh.title
  label.append(el('h2','cut',sh.title),el('small','',sh.books.length+' 本'),ico('next'))
  const tools=btn('',()=>manage(sh),'rackTools')
  tools.title='管理书架';tools.setAttribute('aria-label',tools.title);tools.append(ico('settings'))
  line.append(label,el('span','fill'),tools)
  if(sh.pinned)label.prepend(ico('star'))
  line.oncontextmenu=e=>{e.preventDefault();manage(sh)}
  row.append(line);box.append(row)
  if(sh.books.length){row.append(tr,el('div','ledge'));tr.sh=sh;roomTracks.set(sh,tr);rows.observe(tr)}
  else row.append(el('small','','目录为空或暂时无法访问'))
 }
 if(!shelves.length){
  const a=el('div','empty')
  a.append(el('h2','',prefs.roots.length?'没有匹配的资料':'创建第一座书架'),el('p','',prefs.roots.length?'换个关键词，或清除筛选后再试。':'从电脑选择一个文件夹，按目录整理书籍。原文件保留在原位。'))
  a.append(btn(prefs.roots.length?'清除筛选':'＋ 新建书架',prefs.roots.length?reset:create,'primary'));box.append(a)
 }
 room.scrollTop=scroll
}
function reset(){
 category='';q.value='';get('rootFilter').value='';shelfButtons[0].click();renderTree();room.scrollTop=0
}
function openShelf(sh,list=sh.books,b,motion=true,keepTap=false){
 afterRows=null
 settleBook()
 cancelBookLayout()
 dismissDetail()
 if(!focusView){
  scrollY0=room.scrollTop
  const track=roomTracks.get(sh),r=track?.getBoundingClientRect(),box=room.getBoundingClientRect()
  roomAnchor=r?.height&&box.height&&r.bottom>box.top&&r.top<box.bottom?
   {key:sh.key,ratio:(r.top+r.height/2-box.top)/box.height}:null
  folded=!pinned()&&!document.body.classList.contains('collapsed')
  if(folded)sidebarVisible(false)
 }
 if(!keepTap)clearTimeout(tapTimer)
 hideHint()
 get('shelf').classList.add('expanded')
 room.hidden=true;stage.hidden=false;$('#name').textContent=sh.title;$('#name').title=sh.title
 const t=$('#stage .track');clearTrack(t);focusView=new Rack(t,sh,list,true,b)
 if(motion)animate(t,[{transform:'translateY(9%) scale(.74)'},{transform:'none'}],480)
}
function leave(){
 afterRows=null
 settleBook()
 window.pageMotion?.closeBinding()
 dismissDetail()
 clearTimeout(tapTimer);hideHint()
 get('shelf').classList.remove('expanded')
 if(folded){sidebarVisible(true);folded=false}
 if(focusView){
  clearTimeout(focusView.snap);cancelAnimationFrame(focusView.frame)
  focusView=null;stage.hidden=true;room.hidden=false;clearTrack($('#stage .track'));room.scrollTop=scrollY0
 }
}
function back(){
 const anchor=roomAnchor,id=focusView?.list[focusView.current]?.file.id
 leave();showBooks()
 if(!anchor||room.hidden)return
 const sh=shelves.find(s=>s.key===anchor.key)
 if(!sh||sh.books[sh.index]?.file.id!==id)return
 const r=roomTracks.get(sh)?.getBoundingClientRect(),box=room.getBoundingClientRect()
 if(!r?.height||!box.height)return
 // Preserve the shelf's relative position even when the shelf height changed.
 const center=clamp(anchor.ratio*box.height,r.height/2,box.height-r.height/2)
 room.scrollTop+=r.top+r.height/2-box.top-center
}
function step(d){clearTimeout(tapTimer);focusView.seek(Math.round(focusView.goal)+d)}
$('#back').onclick=back;$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1)
stage.onwheel=e=>{if(!e.defaultPrevented&&focusView)focusView.wheel(e)}

new ResizeObserver(()=>{
 if(!host.clientWidth)return
 if(focusView)focusView.measure()
 else visible.forEach(v=>v.measure())
}).observe(host)
new ResizeObserver(()=>{
 if(focusView&&focusView.track.clientWidth&&focusView.W!==focusView.track.clientWidth)focusView.measure()
}).observe($('#stage .track'))
function sameSelection(item){
 const v=item.rack
 return v===focusView&&v.sh.key===item.key&&v.current===item.index&&v.list[v.current]?.file.id===item.id
}
function origin(item){
 return sameSelection(item)&&item.source===item.rack.nodes.get(item.index)&&item.source.isConnected?item.source:null
}
function bounds(node){
 if(!node?.isConnected)return
 const r=node.getBoundingClientRect()
 if(r.width>1&&r.height>1&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight)return r
}
function stopFlight(){flight?.cancel()}
function dismissDetail(){
 stopFlight()
 if(visit){
  visit.source.classList.remove('inDetail')
  visit.cover.classList.remove('inTransit')
  releaseCover(visit.cover)
  visit=null
 }
 if(detail.open)detail.close()
}
function bindingPose(source){
 if(!source||flight?.item.source!==source)return
 return ['cv','flyleaf'].map(part=>getComputedStyle(flight.shell.querySelector('.'+part)).transform)
}
function travel(item,opening,from,to,pose){
 const source=origin(item)
 if(!source||!from||!to||motionLevel()!=='full'||document.hidden||!window.pageMotion?.sharedCover)return
 const shell=el('div','bookFlight'),book=el('div','binding')
 const jacket=(opening?source.querySelector('.cv'):item.cover).cloneNode(true)
 jacket.style.removeProperty('rotate')
 jacket.querySelector('img[hidden]')?.remove()
 const leaf=el('div','flyleaf')
 book.append(el('div','leaves'),leaf,jacket)
 if(pose){
  jacket.style.setProperty('--start-angle',pose[0])
  leaf.style.setProperty('--start-angle',pose[1])
 }else if(opening)shell.classList.add('unfold')
 shell.append(book)
 shell.inert=true
 shell.setAttribute('aria-hidden','true')
 shell.style.setProperty('--bg',source.style.getPropertyValue('--bg'))
 // A manual popover keeps the return above the clipped, transformed track.
 if(opening)detail.append(shell)
 else{
  if(!shell.showPopover)return
  shell.popover='manual'
  root.append(shell)
  shell.showPopover()
 }
 source.classList.add('inDetail')
 item.cover.classList.add('inTransit')
 const duration=pageMotion.tokens().space
 if(opening)detail.style.setProperty('--flight-time',duration+'ms')
 shell.style.setProperty('--flight-time',duration+'ms')
 const current={item,shell}
 flight=current
 current.cancel=pageMotion.sharedCover(shell,from,to,duration,()=>{
  if(flight!==current)return
  flight=null
  item.cover.classList.remove('inTransit')
  if(!opening||!detail.open)source.classList.remove('inDetail')
 })
}
function closeInfo(){
 if(!visit)return dismissDetail()
 const item=visit,source=origin(item)
 const from=bounds(flight?.shell||item.cover)
 const pose=bindingPose(source)
 dismissDetail()
 if(!source){
  if(focusView&&!stage.hidden)$('#back').focus({preventScroll:true})
  return
 }
 source.focus({preventScroll:true})
 travel(item,false,from,bounds(source.querySelector('.cv')),pose)
}
detail.oncancel=e=>{e.preventDefault();closeInfo()}
detail.onclose=()=>{if(!detail.open&&visit)dismissDetail()}
detail.addEventListener('scroll',stopFlight)
stage.addEventListener('scroll',stopFlight)
window.addEventListener('resize',stopFlight)
function info(){
 settleBook()
 clearTimeout(tapTimer)
 const v=focusView,source=v?.nodes.get(v.current)
 if(!source||detail.open)return
 const b=v.list[v.current],a=el('article'),c=front(b),side=el('div'),line=el('div','line')
 const from=bounds(flight?.item.source===source?flight.shell:source.querySelector('.cv'))
 const pose=bindingPose(source)
 dismissDetail()
 visit={rack:v,key:v.sh.key,id:b.file.id,index:v.current,source,cover:c}
 const notes=db.notes.filter(n=>n.links?.some(l=>l.id===b.file.id))
 side.append(el('small','',v.sh.title+'　/　'+b.fmt),el('h2','',b.name.replaceAll('-','‑')),el('p','sub',b.subtitle),el('p','',b.author),el('p','',progress(b)+'　·　'+(db.books[b.file.id]?.marks?.length||0)+' 个书签　·　'+notes.length+' 篇关联笔记'),el('p','',b.source||b.file.root),el('p','',b.file.relative))
 for(const n of notes.slice(0,4))side.append(btn('↗ '+(n.title||'无标题'),()=>{dismissDetail();mode('notes');openNote(n)},'cut'))
 line.append(btn(db.books[b.file.id]?.page?'继续阅读':'开始阅读',()=>read(b),'primary'),btn('编辑信息',()=>revise(b)),btn('调整分类',()=>{dismissDetail();pick(b.file)}))
 side.append(line);a.append(c,side);detail.replaceChildren(btn('关闭 ×',closeInfo),a);detail.showModal();observeCover(c,b.file)
 detail.scrollTop=0
 travel(visit,true,from,bounds(c),pose)
 if(motionLevel()==='soft')pageMotion.transition('detail',a,'fade',{opacity:.65},{opacity:1},{duration:130})
}
function dialog(title){
 const line=el('div','line');line.append(el('h2','',title),el('span','fill'),btn('关闭 ×',()=>form.close()));form.replaceChildren(line);form.showModal()
}
function revise(b){
 dismissDetail();dialog('编辑书籍信息')
 const controls={}
 for(const [key,title] of [['name','显示名称'],['subtitle','副标题'],['author','作者'],['spine','书脊短标题'],['source','来源']]){
  const label=el('label','',title),input=controls[key]=el(key==='subtitle'||key==='name'?'textarea':'input')
  input.value=b[key]||'';input.placeholder=key==='spine'?'留空跟随显示名称':'';label.append(input);form.append(label)
 }
 const file=el('input'),cover=el('label','','封面图片'),auto=el('input'),reset=el('label')
 file.type='file';file.accept='image/png,image/jpeg,image/webp'
 auto.type='checkbox';reset.append(auto,' 使用自动封面')
 reset.hidden=!bookCover(b.file)
 file.onchange=()=>{if(file.files.length)auto.checked=false}
 cover.append(file)
 form.append(cover,reset,el('p','','原始名称 · '+b.original))
 const actions=el('div','line')
 actions.append(btn('保存',async e=>{
  if(!controls.name.value.trim())return controls.name.focus()
  const image=file.files[0]
  let asset=bookCover(b.file)
  if(auto.checked)asset=''
  else if(image){
   const save=e.currentTarget
   save.disabled=true
   try{
    const bitmap=await createImageBitmap(image)
    const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height)),canvas=el('canvas')
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
    bitmap.close()
    asset=await request('upload',{ext:'png',data:canvas.toDataURL().split(',')[1]})
    if(!form.open||!file.isConnected)return
   }catch(err){alert('封面保存失败，'+err.message);return}finally{save.disabled=false}
  }
  for(let key in controls)b[key]=controls[key].value.trim()
  Object.assign(record(b.file),{displayTitle:b.name,subtitle:b.subtitle,author:b.author,spine:b.spine,source:b.source,coverAsset:asset})
  change();form.close();drawTabs();showBooks()
  if(focusView?.list[focusView.current]?.file.id===b.file.id)info()
 },'primary'),btn('取消',()=>{form.close();if(focusView)info()}))
 form.append(actions)
}


async function saveLayout(items){
 try{
  await configure('shelves',JSON.stringify(items.map(({root,relative,title,pinned,manual,exceptions,added,rule})=>({root,relative,title,pinned,manual,exceptions,added,rule}))))
  form.close();leave();reset()
 }catch(e){errorMessage(e)}
}
function omitAll(file){
 if(!confirm('从该资料所在的所有书架移出？保留资料、原文件和阅读记录。'))return
 return saveLayout(layout().map(s=>{
  if(s.root!==file.root)return s
  const ids=new Set(s.exceptions||[])
  if(s.manual)ids.delete(file.id);else ids.add(file.id)
  return {...s,exceptions:[...ids],added:(s.added||[]).filter(id=>id!==file.id)}
 }))
}
function omit(sh,file){
 const ids=new Set(sh.exceptions||[])
 if(sh.manual)ids.delete(file.id);else ids.add(file.id)
 return saveLayout(layout().map(s=>idOf(s)===sh.key?{...s,exceptions:[...ids],added:(s.added||[]).filter(id=>id!==file.id)}:s))
}
function manage(sh){
 dialog('管理书架')
 const input=el('input'),line=el('div','line'),label=el('label','','书架名称')
 input.value=sh.title;input.maxLength=80;label.append(input)
 const pin=el('label','',' 置顶书架'),check=el('input');check.type='checkbox';check.checked=!!sh.pinned;pin.prepend(check)
 const pickFiles=el('details','pickFiles'),summary=el('summary')
 const files=books.filter(f=>f.root===sh.root)
 const ids=new Set(sh.exceptions||[])
 const added=new Set(sh.added||[])
 const selected=new Set(files.filter(f=>sh.manual?ids.has(f.id):!ids.has(f.id)&&(added.has(f.id)||autoMatch(sh,f))).map(f=>f.id))
 const rule=el('input');rule.placeholder='自动收录格式，例如 pdf,epub，留空不限';rule.value=sh.rule||''
 rule.onchange=()=>{
  if(manual.checked)return
  for(const f of files)if(!ids.has(f.id)&&!added.has(f.id)){
   if(autoMatch({...sh,rule:rule.value.toLowerCase().replace(/\s/g,'')},f))selected.add(f.id);else selected.delete(f.id)
  }
  draw();count()
 }
 const manual=el('input'),policy=el('label','',' 新文件需手动勾选')
 manual.type='checkbox';manual.checked=!!sh.manual;policy.prepend(manual)
 const search=el('input'),rows=el('div','fileRows'),tools=el('div','line')
 search.type='search';search.placeholder='搜索文件名、书名或路径'
 let matches=files
 function count(){summary.textContent='收录文件 · '+selected.size+' / '+files.length}
 function draw(){
  rows.replaceChildren()
  const q=search.value.trim().toLowerCase()
  matches=q?files.filter(f=>(f.relative+' '+bookLabel(f)).toLowerCase().includes(q)):files
  let offset=0
  function more(){
   for(const f of matches.slice(offset,offset+60)){
    const l=el('label'),c=el('input'),name=el('span','cut',bookLabel(f))
    c.type='checkbox';c.checked=selected.has(f.id)
    c.onchange=()=>{if(c.checked)selected.add(f.id);else selected.delete(f.id);count()}
    name.append(el('small','cut',f.relative));l.title=f.relative;l.append(c,name);rows.append(l)
   }
   offset+=60
   if(offset<matches.length){const next=btn('显示更多',()=>{next.remove();more()});rows.append(next)}
  }
  more()
  if(!matches.length)rows.append(el('p','','没有匹配的文件'))
 }
 function batch(on){for(const f of matches)if(on)selected.add(f.id);else selected.delete(f.id);draw();count()}
 tools.append(btn('勾选匹配项',()=>batch(true)),btn('取消匹配项',()=>batch(false)))
 search.oninput=draw;count();draw()
 const excluded=btn('查看排除',()=>{search.value='';matches=files.filter(f=>ids.has(f.id));draw()})
 excluded.hidden=!!sh.manual
 tools.append(excluded)
 pickFiles.append(summary,policy,rule,search,tools,rows,el('p','','取消勾选只影响本架。未勾选“新文件需手动勾选”时，新增文件自动收录。'))
 const rest=layout().filter(s=>idOf(s)!==sh.key)
 line.append(btn('移除书架',async()=>{
  if(confirm('仅删除这个书架及其收录规则？保留资料来源、阅读记录和原文件。'))return saveLayout(rest)
 }),btn('按子目录分架',()=>{form.close();create(sh.root)}),el('span','fill'),btn('保存',()=>{
  if(!input.value.trim())return input.focus()
  const exceptions=manual.checked===!!sh.manual?ids:new Set()
  const format=rule.value.toLowerCase().replace(/\s/g,'')
  for(const f of files){
   if(manual.checked){
    if(selected.has(f.id))exceptions.add(f.id);else exceptions.delete(f.id)
   }else if(selected.has(f.id)){
    exceptions.delete(f.id)
    if(!autoMatch({...sh,rule:format},f))added.add(f.id)
   }else{
    if(added.has(f.id)||autoMatch({...sh,rule:format},f))exceptions.add(f.id)
    added.delete(f.id)
   }
  }
  return saveLayout(layout().map(s=>idOf(s)===sh.key?{...s,rule:format,added:manual.checked?[]:[...added],manual:manual.checked,exceptions:[...exceptions],title:input.value.trim(),pinned:check.checked}:s))
 },'primary'))
 form.append(label,el('p','',sh.root+'\\'+sh.relative),pin,pickFiles,line)
}
$('#manage').onclick=e=>contextMenu(e,[['rename','管理书架',()=>manage(focusView.sh)],null,...styleMenu()])
async function addDirectory(){
 try{
  await scanTask
  const old=prefs.roots.length
  await configure('source')
  if(old===prefs.roots.length)return
  form.close();leave();await scan();create(prefs.roots.at(-1))
 }catch(e){errorMessage(e)}
}
function create(initial){
 if(typeof initial!=='string')initial=''
 if(!prefs.roots.length)return addDirectory()
 dialog('新建书架')
 const select=el('select'),rows=el('div','tree'),line=el('div','line'),desc=el('p','','勾选要展示的书架并命名。父目录包含所有子目录，取消勾选只会从藏书室隐藏对应书架。')
 for(const path of prefs.roots)select.add(new Option(path,path))
 if(initial)select.value=initial
 let choices=[]
 select.onchange=()=>{
  const root=select.value,folders=new Map([['',0]])
  for(const file of books){
   if(file.root!==root)continue
   let path=''
   for(const seg of file.relative.split('\\')){
    folders.set(path,(folders.get(path)||0)+1);path+=seg+'\\'
   }
  }
  const configured=new Map(layout().filter(s=>s.root===root).map(s=>[s.relative,s]))
  for(const path of configured.keys())if(!folders.has(path))folders.set(path,0)
  rows.replaceChildren();choices=[]
  for(const [relative,count] of [...folders].sort((a,b)=>nameOrder.compare(a[0],b[0]))){
   const old=configured.get(relative),label=el('label'),check=el('input'),name=el('input')
   check.type='checkbox';check.checked=!!old;name.type='text';name.value=old?.title||leaf(relative||root);name.maxLength=80
   label.title=relative||root;label.style.paddingLeft=Math.min(5,relative.split('\\').length-1)*12+'px'
   label.append(check,el('span','',(relative?leaf(relative):'整个目录')+' · '+count),name)
   rows.append(label);choices.push({check,name,relative,added:old?.added,rule:old?.rule,manual:old?.manual,exceptions:old?.exceptions,pinned:old?.pinned||false})
  }
 }
 select.onchange()
 line.append(btn('添加资料目录',addDirectory),el('span','fill'),btn('保存书架',()=>{
  const chosen=choices.filter(c=>c.check.checked)
  if(!chosen.length){desc.textContent='请至少勾选一个目录。';return}
  for(const c of chosen)if(!c.name.value.trim())return c.name.focus()
  const root=select.value
  return saveLayout([...layout().filter(s=>s.root!==root),...chosen.map(c=>({root,relative:c.relative,title:c.name.value.trim(),pinned:c.pinned,manual:c.manual,added:c.added,rule:c.rule,exceptions:c.exceptions}))])
 },'primary'))
 form.append(select,desc,rows,line)
}
document.addEventListener('keydown',e=>{
 if(!isShelf()||host.hidden||document.querySelector('dialog[open]')||!get('context').hidden)return
 if(root.querySelector('dialog[open]')){e.stopPropagation();return}
 if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();if(focusView)back();q.focus();q.select();return}
 if(!focusView||e.ctrlKey||e.altKey||e.target.closest('input,select,textarea'))return
 if(e.key==='Escape')back()
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
 if(e.key==='Enter'&&e.target===document.body)info()
},true)
return {show,leave,create,matches,pinSidebar,pinned,styleMenu,settleBook,visibleVolumes,onVisibleRows}
})()
