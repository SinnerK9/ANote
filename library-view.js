// Filename cleanup applies only to inferred labels, never user-entered titles or paths.
function inferredLabel(file){
 const base=file.name.replace(/\.[^.]+$/,'')
 const title=base
  .replace(/(?:https?:\/\/|www\.)[a-z0-9.-]+(?:\/\S*)?/gi,' ')
  .replace(/[\[【（(][^【\[(（\]】）)]{0,90}(?:z[- ]?lib(?:rary)?|libgen|[a-z0-9-]+\.(?:com|net|org|cn|xyz|cc|io|ru)|下载站|电子书下载|扫描版|高清版|pdf版|epub版)[^\]】）)]*[\]】）)]/gi,' ')
  .replace(/(?:^|[\s_—-])(?:z[- ]?library|libgen|[a-z0-9-]+\.(?:com|net|org|cn|xyz|cc|ru))(?=$|[\s_—-])/gi,' ')
  .replace(/(?:[ ._-]+(?:pdf|epub|mobi|azw3|扫描版|高清版|电子书下载|[a-f0-9]{32,64})|\s*[（(]\d{1,3}[)）])+$/gi,'')
  .replace(/[_\s]+/g,' ').replace(/^[\s·—-]+|[\s·—-]+$/g,'').trim()
 return title||'未命名资料'
}
function bookLabel(b){return db.books[b.id]?.displayTitle?.trim()||inferredLabel(b)}
function bookCover(b){
 const src=db.books[b.id]?.coverAsset
 return /^assets\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(src)?src:''
}
setIcon($('full'),'quickSearch')
setIcon($('libraryMore'),'remove')
const faces={
 serif:'Georgia,"Noto Serif SC","Source Han Serif SC",SimSun,serif',
 sans:'"Microsoft YaHei UI","Microsoft YaHei",sans-serif',
 kai:'KaiTi,STKaiti,serif',fang:'FangSong,serif',song:'SimSun,serif'
}
const paletteKeys=['surface','sheet','chrome','ink','line','muted','green','tint','railGround','shelfGlow']
const palettes={
 light:'素白 ffffff f6f8f5 fcfdfc 202a26 dfe6df 596960 17634f dfede5 103e33 365d4d',
 warm:'暖纸 fff9ed f6efde faf3e5 382f23 e3daca 71654f 953e26 f0e2cd 44291e 754d35',
 mist:'雾蓝 f8fbff ebf1f8 f3f7fc 213044 d5deeb 566a81 265a94 dae8fa 203854 496985',
 sage:'青瓷 f4faf6 e3f0ec ecf6f0 203831 ccdfd8 526e66 146658 cce6dc 164941 41796a',
 forest:'深松 202522 191e1b 242b27 e0e7df 39453e afbeb4 99d1af 324e40 101d18 284b39',
 walnut:'胡桃木 322620 291f19 241a15 fff2df 554136 dcc7ae edc78b 514033 251a15 594133',
 plum:'暮紫 282432 211e2c 1e1928 f3ecfc 473e57 c3b7d2 d4b7ff 48395e 191323 49375d',
 night:'靛蓝夜读 1b212e 222b3b 151b27 e4e8f1 394358 b3bbcf ffcf80 384358 151b27 374960'
}
const darkThemes=new Set(['forest','walnut','plum','night'])
function launchTheme(scheme){
 const p=palettes[scheme]||palettes.light
 const dark=darkThemes.has(scheme)
 return {
  cover:p.launchCoverColor||p.railGround,
  contrast:p.launchWordmarkContrast??(dark ? .44 : .06),
  tint:dark?p.ink:p.surface
 }
}
for(const [key,row] of Object.entries(palettes)){
 const [name,...colors]=row.split(' ')
 const p=palettes[key]=Object.fromEntries(paletteKeys.map((token,i)=>[token,'#'+colors[i]]))
 const b=button($('themes'),name,()=>previewLook({...draftLook,scheme:key}))
 b.dataset.scheme=key
 b.style.setProperty('--sample','linear-gradient(90deg,'+p.railGround+' 18%,'+p.sheet+' 18% 41%,'+p.surface+' 41%)')
 b.style.setProperty('--sampleInk',p.ink)
 b.style.setProperty('--sampleAccent',p.green)
 for(const id of ['roomScheme','splitScheme'])$(id).add(new Option(name,key))
}
const defaultsLook={motion:'full',splitScheme:'',roomScheme:'',scheme:'light',typeface:'serif',typeSize:17,lineSpace:1.9,paraGap:14,lineWidth:720}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
function motionLevel(){return reduceMotion.matches?'off':draftLook.motion}
$('motion').onchange=()=>previewLook({...draftLook,motion:$('motion').value})
const sliders=['typeSize','lineSpace','paraGap','lineWidth']
let savedLook=defaultsLook,draftLook
try{savedLook={...defaultsLook,...JSON.parse(localStorage.getItem('anote.look'))}}catch{}
if(!Object.hasOwn(palettes,savedLook.scheme))savedLook.scheme='light'
if(savedLook.splitNight===true&&!savedLook.splitScheme)savedLook.splitScheme='night'
delete savedLook.splitNight
for(const id of ['roomScheme','splitScheme']){
 if(!Object.hasOwn(palettes,savedLook[id]))savedLook[id]=''
 $(id).onchange=()=>previewLook({...draftLook,[id]:$(id).value})
}
function previewLook(value){
 draftLook={...value}
 $('motion').value=value.motion
 if(document.documentElement.dataset.deskMotion!==value.motion)window.pageMotion&&stacks.settleBook()
 document.documentElement.dataset.deskMotion=value.motion
 window.pageMotion?.refreshLevel()
 const root=document.documentElement
 for(const id of ['roomScheme','splitScheme'])$(id).value=value[id]
 applyReadingTheme()
 for(const btn of $('themes').children)btn.setAttribute('aria-pressed',btn.dataset.scheme===value.scheme)
 $('typeface').value=Object.hasOwn(faces,value.typeface)?value.typeface:'serif'
 root.style.setProperty('--face',faces[$('typeface').value])
 for(const id of sliders){
  const input=$(id),unit=id==='lineSpace'?'':'px'
  input.value=value[id]
  input.nextElementSibling.value=input.value+unit
  root.style.setProperty('--'+id,input.value+unit)
 }
}
previewLook(savedLook)
function setNoteWidth(lineWidth){
 const value={...savedLook,lineWidth}
 localStorage.setItem('anote.look',JSON.stringify(value))
 savedLook=value
 previewLook(value)
 window.refreshWriting?.()
}
function applyReadingTheme(){
 const global=draftLook.scheme
 const scheme=document.body.matches('.read.dual:not(.home)')&&draftLook.splitScheme||global
 const roomKey=draftLook.roomScheme||global
 const room=palettes[roomKey]
 const root=document.documentElement
 // The desktop clock observes this attribute and reads the accent after this batch.
 if(root.dataset.theme!==scheme||document.body.style.getPropertyValue('--green')!==palettes[scheme].green)
  root.dataset.theme=scheme
 if(document.body.classList.contains('home'))window.study?.scene()
 root.toggleAttribute('data-dark',darkThemes.has(scheme))
 for(const token of paletteKeys){
  document.body.style.setProperty('--'+token,palettes[scheme][token])
  $('look').style.setProperty('--'+token,palettes[global][token])
 }
 $('look').style.colorScheme=darkThemes.has(global)?'dark':'light'
 const shelfStyle=$('stacks').style
 shelfStyle.setProperty('--wood',darkThemes.has(roomKey)?room.railGround:room.sheet)
 shelfStyle.setProperty('--glow',darkThemes.has(roomKey)?room.shelfGlow:room.surface)
 for(const key of ['ink','green','muted','line','surface'])shelfStyle.setProperty('--room-'+key,room[key])
}
new MutationObserver(applyReadingTheme).observe(document.body,{attributes:true,attributeFilter:['class']})
glyphs.appearance='M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7A1.8 1.8 0 0 1 15 14h3a3 3 0 0 0 3-3c0-4-4-8-9-8ZM7 12h.6M9 8h.6M14 7h.6M17 10h.6'
setIcon($('appearance'),'appearance')
$('appearance').onclick=()=>{previewLook(savedLook);$('look').showModal()}
$('look').onclose=()=>previewLook(savedLook)

for(const id of ['typeface',...sliders])$(id).oninput=()=>previewLook({...draftLook,[id]:$(id).value})
$('styleReset').onclick=()=>previewLook(defaultsLook)
$('styleDone').onclick=()=>{
 try{localStorage.setItem('anote.look',JSON.stringify(draftLook))}
 catch(e){errorMessage(e);return}
 savedLook=draftLook;$('look').close()
}
const scrub=$('readProgress')
scrub.oninput=()=>{
 scrub.style.setProperty('--read',100*(scrub.value-1)/(scrub.max-1)+'%')
 $('page').value=scrub.value
}
scrub.onchange=()=>turn(+scrub.value)

let shelfTab='all'
const nameOrder=new Intl.Collator('zh-CN',{numeric:true})
function shelfSelection(all){
 const state=b=>db.books[b.id]
 if(shelfTab==='recent')all=all.filter(b=>state(b)?.lastRead||state(b)?.page)
 if(shelfTab==='marks')all=all.filter(b=>state(b)?.marks?.length)
 const sort=$('sortBooks').selectedIndex
 return all.sort((a,b)=>{
  const order=sort===1?(state(b)?.lastRead||0)-(state(a)?.lastRead||0):sort===2?nameOrder.compare(a.ext,b.ext):0
  return order||nameOrder.compare(state(a)?.displayTitle||a.name,state(b)?.displayTitle||b.name)
 })
}
const shelfButtons=document.querySelectorAll('#shelfTabs button')
for(const btn of shelfButtons){
 btn.setAttribute('aria-pressed',btn.dataset.list===shelfTab)
 btn.onclick=()=>{
  shelfTab=btn.dataset.list
  shelfButtons.forEach(x=>x.setAttribute('aria-pressed',x===btn))
  $('sortBooks').selectedIndex=shelfTab==='recent'?1:0
  rearrangeBooks()
 }
}
$('sortBooks').onchange=()=>rearrangeBooks()

// Only decode visible, modest-size files. Keep thumbnails in memory for this session.
const thumbnails=new Map(),visibleBooks=new Set()
let loadingCover=false
const coverObserver=new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(entry.isIntersecting&&entry.target.volume)visibleBooks.add(entry.target)
  else visibleBooks.delete(entry.target)
 }
 loadVisibleBooks()
})
function releaseCover(open){
 coverObserver.unobserve(open)
 visibleBooks.delete(open)
 open.volume=null
}
function attachCover(open,src,origin,fallback){
 const img=element(open,'img')
 img.alt='';img.hidden=true
 const fail=()=>{
  img.remove()
  if(open.isConnected)fallback?.()
 }
 img.onerror=fail
 img.onload=()=>{
  if(!img.naturalWidth||!img.naturalHeight)return fail()
  open.dataset.cover=origin
  img.hidden=false
 }
 img.src=src
}
function observeCover(open,b){
 if(open.querySelector('img'))return
 const asset=bookCover(b)
 if(asset)attachCover(open,asset,'custom',()=>autoCover(open,b))
 else autoCover(open,b)
}
function autoCover(open,b){
 const cached=thumbnails.get([b.id,b.size,b.stamp].join('/'))
 if(cached)return attachCover(open,cached,'original')
 if(b.size<=32*1024*1024&&byId.has(b.id)&&/^(pdf|epub|mobi|azw3?|fb2|png|jpg|jpeg|webp|avif|bmp|gif)$/.test(b.ext)){
  open.volume=b;coverObserver.observe(open)
 }
}
async function thumbnail(b,opened){
 const doc=opened||await loadDoc(b)
 try{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  if(doc.pdf){
   const p=await doc.file.getPage(1),v=p.getViewport({scale:1})
   const viewport=p.getViewport({scale:Math.min(320/v.width,480/v.height)})
   canvas.width=viewport.width;canvas.height=viewport.height
   await p.render({canvasContext:ctx,viewport}).promise
  }else{
   const blob=doc.image?await (await fetch(doc.image)).blob():await doc.cover?.()
   if(!blob)return ''
   const bitmap=await createImageBitmap(blob)
   const scale=Math.min(320/bitmap.width,480/bitmap.height)
   canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale
   ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
  }
  if(canvas.width<16||canvas.height<16)return ''
  // Avoid covering the local jacket with a blank scan or a solid placeholder.
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data
  let different=0
  for(let i=4;i<pixels.length;i+=4){
   if(Math.abs(pixels[i]-pixels[0])+Math.abs(pixels[i+1]-pixels[1])+Math.abs(pixels[i+2]-pixels[2])>48)different++
   if(different>pixels.length/4000)break
  }
  return different>pixels.length/4000?canvas.toDataURL('image/jpeg',.87):''
 }finally{if(!opened)await doc.dispose?.()}
}
async function loadVisibleBooks(){
 if(loadingCover)return
 loadingCover=true
 try{
  for(const open of visibleBooks){
   visibleBooks.delete(open)
   if(!open.isConnected||(!isShelf()&&!open.closest('#recents')))continue
   const b=open.volume,key=[b.id,b.size,b.stamp].join('/')
   if(!thumbnails.has(key)){
    const src=await thumbnail(b).catch(()=>'')
    if(thumbnails.size>=80)thumbnails.delete(thumbnails.keys().next().value)
    thumbnails.set(key,src)
   }
   if(open.volume!==b)continue
   coverObserver.unobserve(open)
   if(open.isConnected&&thumbnails.get(key)&&!open.querySelector('img')){
    attachCover(open,thumbnails.get(key),'original')
   }
  }
 }finally{loadingCover=false}
}
const jackets=[
 ['#244b42','#fff1d4','#da995e'],['#e6d8b9','#303e38','#b65132'],
 ['#344661','#f4e4bf','#91afa7'],['#9e4635','#fff2dc','#e9af6b'],
 ['#bdcabc','#213e37','#f8e8bd'],['#e7ba72','#3b332a','#ae4f38'],
 ['#543c46','#fff1dc','#cf947d'],['#ced9dc','#273849','#c8764c']
]
const motifs=[
 '<circle cx="102" cy="34" r="25"/><path fill="currentColor" d="M0 88L48 39 106 110H0Z"/><path d="M45 110L138 42 160 68V110Z"/>',
 '<path d="M30 110V63a50 50 0 0 1 100 0v47Z"/><path fill="currentColor" d="M55 110V71a29 29 0 0 1 58 0v39Z"/><circle cx="84" cy="71" r="14"/>',
 '<circle cx="80" cy="59" r="49"/><g fill="none" stroke="currentColor" stroke-width="1.4">'+Array.from({length:18},(_,i)=>'<ellipse cx="80" cy="60" rx="68" ry="22" transform="rotate('+i*10+' 80 60)"/>').join('')+'</g>',
 '<circle cx="53" cy="32" r="19"/><g fill="none" stroke="currentColor" stroke-width="2">'+Array.from({length:16},(_,i)=>'<path transform="translate(0 '+i*5+')" d="M-5 42Q60 86 102 40T185 19"/>').join('')+'</g>',
 '<path d="M0 110V28h40v82M80 110V4h40v106"/><path fill="currentColor" d="M40 110V12l40 28v70M120 110V22l40 31v57"/>'
]
function paintJacket(open,b,mini=false){
 const title=bookLabel(b)
 let hash=2166136261
 for(const c of title)hash=Math.imul(hash^c.codePointAt(0),16777619)>>>0
 hash=(hash^(hash>>>16))>>>0
 const [base,ink,accent]=jackets[hash%jackets.length]
 open.style.setProperty('--cover',base);open.style.color=ink
 open.innerHTML='<svg aria-hidden="true" viewBox="0 0 160 110" fill="'+accent+'">'+motifs[(hash>>>5)%motifs.length]+'</svg>'
 if(mini){
  const src=bookCover(b)||thumbnails.get([b.id,b.size,b.stamp].join('/'))
  if(src)attachCover(open,src,'preview')
 }else{
  open.setAttribute('aria-label','打开 '+title)
  element(open,'span',title)
  observeCover(open,b)
 }
}
function renderVolume(card,open,b,state){
 const title=bookLabel(b)
 paintJacket(open,b)
 const label=button(card,title,open.onclick,'volumeTitle');label.title=b.name
 const row=element(card,'div','','volumeInfo')
 element(row,'span',b.ext.toUpperCase())
 if(state?.page){
  const percent=state.total?Math.min(100,Math.max(1,Math.floor(100*state.page/state.total))):0
  element(row,'span',percent?percent+'%':'第 '+state.page+' 页')
  if(percent){const bar=element(row,'meter');bar.max=100;bar.value=percent;bar.title='已读 '+percent+'%'}
 }
 const more=button(row,'',()=>pick(b),'volumeTag')
 more.title=state?.folders?.join(' · ')||'添加分类'
 if(state?.folders?.length){
  more.textContent=state.folders[0].split('/').at(-1)
  more.setAttribute('aria-label','调整分类 '+more.title)
  more.classList.add('assigned')
 }else setIcon(more,'tag')
 card.oncontextmenu=e=>contextMenu(e,[['shelfMode','打开阅读',()=>readBook(b)],['tag','调整分类',()=>pick(b)]])
}
