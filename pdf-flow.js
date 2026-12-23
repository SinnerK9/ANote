// Absolutely positioned PDF/OCR spans produce spurious newlines in innerText.
// Read individual text nodes, including only the selected part of boundary nodes.
function pdfExcerpt(layer,range=null){
 const lines=[]
 for(const span of layer.querySelectorAll('span:not(.markedContent)')){
  const node=span.firstChild
  if(node?.nodeType!==Node.TEXT_NODE||range&&!range.intersectsNode(node))continue
  const start=range?.startContainer===node?range.startOffset:0
  const end=range?.endContainer===node?range.endOffset:node.length
  const text=node.data.slice(start,end).replace(/[\u200b\u00ad]/g,'').replace(/\s+/g,' ')
  if(!text)continue
  const {left,right,top,height}=span.getBoundingClientRect()
  if(!height)continue
  const middle=top+height/2
  let line=lines.at(-1)
  if(!line||Math.abs(middle-line.middle)>.56*Math.max(height,line.height)){
   if(!text.trim())continue
   line={left,right,middle,height,text:''}
   lines.push(line)
  }
  const gap=left-line.right
  if(gap>height*.16&&/[a-z0-9]$/i.test(line.text)&&/^[a-z0-9]/i.test(text))line.text+=' '
  line.text+=text
  line.right=right
  if(height>line.height){line.height=height;line.middle=middle}
 }
 let result='',previous
 const han=/[\p{Script=Han}，。；！？、：“”《》【】（）]/u
 for(const line of lines){
  let text=line.text.trim().replace(/ +/g,' ').replace(/(?<=\p{Script=Han}) +(?=[\p{Script=Han}，。！？、；：])/gu,'')
  if(!text)continue
  if(previous){
   const em=Math.max(previous.height,line.height)
   const distance=line.middle-previous.middle
   const sameParagraph=distance>0&&distance<em*1.9&&line.left-previous.left<1.4*em&&
    Math.min(line.height,previous.height)>.76*em
   if(!sameParagraph)result+='\n\n'
   else if(/[a-z]-$/i.test(result)&&/^[a-z]/.test(text))result=result.slice(0,-1)
   else if(!han.test(result.at(-1))&&!han.test(text[0]))result+=' '
  }
  result+=text
  previous=line
 }
 return result
}

function showPosition(i){
 const state=record(active)
 readingPage=i
 const progress=$('readProgress')
 progress.hidden=loaded.count<2
 progress.max=loaded.count;progress.value=i
 progress.style.setProperty('--read',100*(i-1)/Math.max(1,loaded.count-1)+'%')
 if(document.activeElement!==$('page'))$('page').value=i
 $('page').max=loaded.count
 $('total').textContent='/ '+loaded.count
 $('prior').disabled=i===1;$('following').disabled=i===loaded.count
 $('caption').textContent=active.name+'　·　'+(loaded.pdf?'第 '+i+' 页':loaded.image?'图片':'章节 / 分段 '+i)
 $('bookmark').classList.toggle('active',state.marks.includes(i))
 if(state.page!==i){state.page=i;change()}
}

// Keep a lightweight placeholder for each page. Only nearby pages own bitmaps.
function continuousPdf(doc){
 const paper=$('paper'), sheets=[], nearby=new Set(), sizes=new Map(), recognitions=new Map(), alternatives=new Map()
 let closed=false,layout=0,base,frame,resizeTimer,baseWidth,baseHeight,baseZoom,ratio,observer
 const valid=()=>!closed&&loaded===doc
 function size(sheet,view){
  sheet.style.width=view.width+'px'
  sheet.style.height=view.height+'px'
  sheet.style.setProperty('--total-scale-factor',view.scale*view.userUnit)
 }
 function pageWidth(aspect){
  return baseZoom==='fit'?Math.min(baseWidth,baseHeight/aspect):baseWidth*baseZoom
 }
 function viewport(page){
  const raw=page.getViewport({scale:1})
  return page.getViewport({scale:pageWidth(raw.height/raw.width)/raw.width})
 }
 function visible(){
  let lo=0,hi=sheets.length-1
  const y=paper.scrollTop+Math.min(paper.clientHeight*.38,260,sheets[0].offsetHeight*.55)
  while(lo<hi){
   const mid=Math.ceil((lo+hi)/2)
   if(sheets[mid].offsetTop<=y)lo=mid
   else hi=mid-1
  }
  if(paper.scrollHeight-paper.scrollTop-paper.clientHeight<2&&paper.scrollTop>0&&sheets.at(-1).offsetHeight>=paper.clientHeight*.6)return sheets.length
  return lo+1
 }
 function position(i){
  if(!valid())return
  showPosition(i)
  const sheet=sheets[i-1]
  const source=recognitions.get(i)?.engine
  $('ocr').textContent=source?'切换 OCR':'识别'
  $('ocr').title=source?'改用 '+(source==='windows'?'Tesseract':'Windows OCR')+' 重新识别':'本机识别当前页'
  if(sheet?.hint)$('caption').textContent+='　·　'+sheet.hint
 }
 function release(sheet){
  sheet.job?.cancel();sheet.textJob?.cancel()
  sheet.job=sheet.textJob=sheet.pending=null
  sheet.version++
  sheet.replaceChildren()
  sheet.hint=''
 }
 function draw(sheet){
  if(sheet.pending)return sheet.pending
  const version=sheet.version
  const ok=()=>valid()&&version===sheet.version
  const i=+sheet.dataset.page
  sheet.pending=(async()=>{
   const page=await doc.file.getPage(i)
   if(!ok())return
   const view=viewport(page)
   sizes.set(i,page.getViewport({scale:1}).height/page.getViewport({scale:1}).width)
   const before=sheet.offsetHeight
   size(sheet,view)
   if(i<readingPage&&sheet.offsetTop<paper.scrollTop)paper.scrollTop+=sheet.offsetHeight-before
   const dpr=Math.min(ratio,Math.sqrt(10000000/(view.width*view.height)))
   const canvas=element(sheet,'canvas')
   canvas.width=Math.ceil(view.width*dpr);canvas.height=Math.ceil(view.height*dpr)
   sheet.job=page.render({canvasContext:canvas.getContext('2d'),viewport:view,transform:[dpr,0,0,dpr,0,0]})
   await sheet.job.promise
   if(!ok())return
   sheet.job=null
   if(doc.entering&&i===readingPage){
    doc.entering=false
    window.pageMotion?.revealPaper()
   }
   if(recognitions.has(i))overlay(sheet,recognitions.get(i))
   else{
    const layer=element(sheet,'div','','textLayer')
    sheet.textJob=new doc.pdf.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport:view})
    try{await sheet.textJob.render()}catch(err){if(ok())layer.replaceChildren()}
    if(!ok())return
    sheet.textJob=null
    if(!layer.textContent.trim())sheet.hint='未检测到文字，点「识别」可尝试本地 OCR'
   }
   if(i===readingPage)position(i)
   page.cleanup()
  })().catch(e=>{if(ok())sheet.textContent='第 '+i+' 页加载失败 · '+e.message})
  return sheet.pending
 }
 function watch(){
  observer?.disconnect()
  const stamp=layout
  observer=new IntersectionObserver(entries=>{
   if(!valid()||stamp!==layout)return
   for(const item of entries){
    const sheet=item.target
    if(item.isIntersecting){nearby.add(sheet);draw(sheet)}
    else{
     nearby.delete(sheet)
     if(sheet.pending&&!getSelection().containsNode(sheet,true))release(sheet)
    }
   }
  },{root:paper,rootMargin:'95% 0px'})
  for(const sheet of sheets)observer.observe(sheet)
 }
 function move(){
  if(frame||!valid()||!sheets.length)return
  frame=requestAnimationFrame(()=>{
   frame=0
   if(valid()&&sheets.length){
    const i=visible()
    if(i!==readingPage)position(i)
   }
  })
 }
 async function go(i,retain=false,anchor){
  const stamp=++layout
  const old=sheets[i-1]
  const offset=retain&&old?(paper.scrollTop+14-old.offsetTop)/old.offsetHeight:0
  if(!base)base=await doc.file.getPage(1)
  if(!valid()||layout!==stamp)return
  paper.classList.toggle('fitWidth',zoom==='fit'||zoom<=1)
  const width=paper.clientWidth-28,height=paper.clientHeight-28
  const rebuild=!sheets.length||baseWidth!==width||zoom!==baseZoom||ratio!==devicePixelRatio||zoom==='fit'&&baseHeight!==height
  if(rebuild){
   baseWidth=width;baseHeight=height;baseZoom=zoom;ratio=devicePixelRatio
   const view=viewport(base)
   observer?.disconnect()
   nearby.clear()
   for(const sheet of sheets)release(sheet)
   sheets.length=0
   const fragment=document.createDocumentFragment()
   for(let n=1;n<=doc.count;n++){
    const sheet=element(fragment,'div','','sheet')
    sheet.dataset.page=n;sheet.version=0
    const aspect=sizes.get(n)||view.height/view.width
    sheet.style.width=pageWidth(aspect)+'px'
    sheet.style.height=pageWidth(aspect)*aspect+'px'
    sheets.push(sheet)
   }
   paper.replaceChildren(fragment)
   paper.scrollLeft=0
  }
  const target=sheets[i-1]
  if(anchor){
   anchor.restore(sheets[Number(anchor.sheet.dataset.page)-1])
   position(visible())
  }else{
   position(i)
   paper.scrollTop=target.offsetTop-14+(zoom==='fit'?0:offset*target.offsetHeight)
  }
  watch()
  await draw(sheets[readingPage-1])
 }
 function overlay(sheet,result){
  sheet.querySelector('.textLayer')?.remove()
  const layer=element(sheet,'div','','textLayer ocr')
  layer.dataset.engine=result.engine
  let line='',last
  for(const word of result.words){
   const newline=word.line!==line
   if(line&&newline)element(layer,'br')
   const gap=last?word.x-last.x-last.w:0
   const space=!newline&&gap>word.h*.12&&/^[a-z0-9]/i.test(word.text)?' ':''
   const span=element(layer,'span',space+word.text)
   line=word.line
   last=word
   span.style.left=100*word.x/result.width+'%'
   span.style.top=100*word.y/result.height+'%'
   span.style.fontSize=word.h*sheet.clientHeight/result.height+'px'
   span.dataset.width=word.w*sheet.clientWidth/result.width
  }
  const spans=Array.from(layer.querySelectorAll('span'))
  const widths=spans.map(s=>s.getBoundingClientRect().width)
  spans.forEach((s,i)=>s.style.transform='scaleX('+s.dataset.width/Math.max(1,widths[i])+')')
  sheet.hint=(result.engine==='windows'?'Windows OCR':'Tesseract')+' · 已识别，可拖选文字'
 }
 async function recognize(i,retry=false){
  const sheet=sheets[i-1]
  if(!sheet||$('ocr').disabled)return
  await draw(sheet)
  if(!valid()||!sheet.isConnected)return
  const previous=recognitions.get(i)
  const wanted=retry&&previous?(previous.engine==='windows'?'tesseract':'windows'):'auto'
  const cached=alternatives.get(i+':'+wanted)
  if(cached)recognitions.set(i,cached)
  else if(!previous||retry){
   $('ocr').disabled=true
   sheet.hint='正在本地识别…';position(i)
   try{
    const page=await doc.file.getPage(i),normal=page.getViewport({scale:1})
    const view=page.getViewport({scale:Math.min(6,3000/Math.max(normal.width,normal.height))})
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height)
    await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise
    const {tsv,engine}=await request('ocr',{data:canvas.toDataURL('image/png').split(',')[1],engine:wanted})
    const words=[]
    for(const row of tsv.split(/\r?\n/)){
     const c=row.split('\t')
     if(c[0]==='5'&&c[11]?.trim())words.push({line:c.slice(2,5).join('-'),x:+c[6],y:+c[7],w:+c[8],h:+c[9],text:c[11].trim()})
    }
    if(!words.length)throw Error('未识别出文字，请确认该页有清晰的文字。')
    const result={words,width:canvas.width,height:canvas.height,engine}
    alternatives.set(i+':'+engine,result)
    recognitions.set(i,result)
   }catch(e){sheet.hint=e.message;if(valid()&&readingPage===i)position(i);return}
   finally{$('ocr').disabled=false}
  }
  if(valid()&&sheets[i-1]?.querySelector('canvas')){
   overlay(sheets[i-1],recognitions.get(i))
   if(readingPage===i)position(i)
   return sheets[i-1].querySelector('.textLayer')
  }
 }
 const resize=new ResizeObserver(()=>{
  clearTimeout(resizeTimer)
  resizeTimer=setTimeout(()=>{
   if(valid()&&sheets.length&&(baseWidth!==paper.clientWidth-28||ratio!==devicePixelRatio||zoom==='fit'&&baseHeight!==paper.clientHeight-28))go(readingPage,true)
  },140)
 })
 paper.classList.add('continuous')
 resize.observe(paper)
 paper.addEventListener('scroll',move)
 const dispose=doc.dispose
 doc.dispose=()=>{
  closed=true;clearTimeout(resizeTimer);cancelAnimationFrame(frame)
  observer?.disconnect();resize.disconnect()
  paper.removeEventListener('scroll',move);paper.classList.remove('continuous')
  for(const sheet of sheets)release(sheet)
  dispose()
 }
 return {go,recognize}
}
async function turn(page,retain=false,anchor){
 if(!loaded)return
 const token=++generation,doc=loaded,paper=$('paper')
 const i=Math.max(1,Math.min(Math.floor(page)||1,doc.count))
 $('page').value=i
 try{
  if(doc.pdf){
   doc.flow??=continuousPdf(doc)
   await doc.flow.go(i,retain,anchor)
   return
  }
  const part=document.createElement('div')
  if(doc.image){
   const img=element(part,'img');img.src=doc.image;img.style.width=zoom*100+'%'
   if(anchor)await img.decode()
  }else{
   part.className='prose';part.style.setProperty('--zoom',zoom)
   part.textContent=await doc.text(i)||'本节没有可提取的文字。'
  }
  if(token!==generation)return
  paper.replaceChildren(part)
  if(doc.entering){
   doc.entering=false
   const show=()=>{if(loaded===doc&&part.isConnected)window.pageMotion?.revealPaper()}
   if(doc.image&&!part.firstChild.complete)part.firstChild.addEventListener('load',show,{once:true})
   else show()
  }
  if(anchor)anchor.restore(doc.image?part.firstChild:part)
  else paper.scrollTop=paper.scrollLeft=0
  showPosition(i)
 }catch(e){if(token===generation)paper.textContent='读取失败 · '+e.message}
}
