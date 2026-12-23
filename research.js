async function researchPage(ui,alive){
 const {panel,head,line,btn,el,message}=ui
 const top=head('AI 研究','仅向本机 Codex 的 ANote 接口提供下方选定的文字快照。调用时内容可能发给云端模型。笔记修改或删除后，快照仍保留，需更新或撤销。')
 let items=[]
 try{
  const raw=await request('research')
  if(!alive())return
  if(raw)items=JSON.parse(raw).items
 }catch(e){if(alive())message(e.message);return}
 el(panel,'h3','共享中的文字快照')
 const status=el(panel,'small')
 const list=el(panel,'div')
 el(panel,'h3','研究问题')
 const question=el(panel,'input','','suiteSearch');question.placeholder='希望比较、解释或验证什么？'
 const controls=line(panel),feedback=el(panel,'small')
 const advanced=el(panel,'details');el(advanced,'summary','预览与编辑研究指令')
 const prompt=el(advanced,'textarea')
 prompt.className='researchPrompt'
 prompt.value='请使用 anote_list 查看资料，再使用 anote_search 和 anote_read 研究原文。比较其中的核心观点，列出分歧和证据，标注标题与页码或行号。最后向我提出一个值得继续讨论的问题。'
 let suffix=''
 question.oninput=()=>{const base=suffix&&prompt.value.endsWith(suffix)?prompt.value.slice(0,-suffix.length):prompt.value;suffix=question.value.trim()?'\n研究问题：'+question.value.trim():'';prompt.value=base+suffix}
 btn(controls,'复制讨论指令',async()=>{try{await navigator.clipboard.writeText(prompt.value);feedback.textContent='已复制，请粘贴到已连接 ANote 的 Codex 对话。'}catch{advanced.open=true;prompt.select()}},'primary')
 el(controls,'small','复制后粘贴到 Codex 对话')
 let busy=false
 async function apply(next){
  if(busy||!alive())return
  busy=true
  try{
   await request('research',{data:JSON.stringify({schema:1,items:next})})
   items=next;if(alive())draw()
  }catch(e){status.textContent=e.message}
  finally{busy=false}
 }
 const revoke=btn(top,'全部撤销',()=>apply([]),'danger')
 function draw(){
  list.replaceChildren()
  status.textContent=items.length?'已共享 '+items.length+' 份 · 撤销后无法再通过接口读取，无法收回外部工具已读取的内容。':'尚未共享任何内容'
  revoke.disabled=!items.length
  for(const x of items){
   const row=line(list)
   el(row,'strong',x.title).title=x.title
   el(row,'small',x.parts[0].n+'–'+x.parts.at(-1).n+' '+x.unit+' · '+new Date(x.date).toLocaleString())
   const preview=el(list,'pre','','researchPreview');preview.hidden=true
   btn(row,'查看',()=>{
    preview.hidden=!preview.hidden
    preview.textContent=preview.hidden?'':x.parts.map(p=>p.n+'　'+p.text).join('\n')
   })
   btn(row,'撤销',()=>apply(items.filter(v=>v!==x)),'danger')
  }
 }
 draw()
 const share=x=>apply([x,...items.filter(y=>y.id!==x.id)])
 el(panel,'h3','添加笔记')
 const search=el(panel,'input','','suiteSearch');search.placeholder='搜索标题或分类 · 默认优先显示当前笔记'
 const hits=el(panel,'div')
 const notes=[...db.notes].sort((a,b)=>Number(b===current)-Number(a===current)||b.time-a.time)
 function find(){
  hits.replaceChildren()
  const q=search.value.toLowerCase()
  for(const n of notes){
   if(!(n.title+' '+n.folders.join(' ')).toLowerCase().includes(q))continue
   const row=line(hits)
   const title=n.title||'无标题',id='note-'+n.id
   el(row,'strong',title).title=title
   el(row,'small',n.body.length+' 字符')
   btn(row,items.some(x=>x.id===id)?'更新快照':'共享全文',async()=>{
    await share({id,title,unit:'行',date:Date.now(),parts:n.body.split(/\r?\n/).map((text,i)=>({n:i+1,text}))})
    find()
   })
   if(hits.childElementCount===5)break
  }
 }
 search.oninput=find;find()
 el(panel,'h3','添加阅读资料')
 if(!active||!loaded||$('reader').hidden||!loaded.text){
  message('请先在阅读器打开 PDF、电子书或文本文档，再按 Ctrl + 0 回到这里选择范围。扫描页请先识别文字。')
  return
 }
 const doc=loaded,book=active,title=book.name,unit=doc.pdf?'页':'节'
 const row=line(panel)
 el(row,'strong',title).title=title
 const fields=['起始','结束'].map(label=>{
  const input=el(row,'input');input.type='number';input.min=1;input.max=doc.count;input.value=readingPage
  input.style.width='84px';input.setAttribute('aria-label',label+unit);return input
 })
 const note=el(panel,'small','共 '+doc.count+' '+unit+'，每次最多 50 '+unit+'。预览后再共享。')
 const draft=el(panel,'pre','','researchPreview');draft.hidden=true
 const add=btn(panel,'共享预览内容',null,'primary');add.hidden=true
 let ticket=0
 for(const input of fields)input.oninput=()=>{ticket++;draft.hidden=add.hidden=true}
 btn(row,'提取预览',async()=>{
  const [a,b]=fields.map(x=>+x.value),token=++ticket
  draft.hidden=add.hidden=true
  if(fields.some(x=>!x.checkValidity())||a<1||b<a||b-a>=50){note.textContent='请检查范围，每次最多 50 '+unit;return}
  const parts=[]
  try{
   for(let n=a;n<=b;n++){
    note.textContent='正在提取第 '+n+' '+unit
    const layer=$('paper').querySelector('[data-page="'+n+'"] .textLayer.ocr')
    const text=(layer?pdfExcerpt(layer):await doc.text(n)).trim()
    if(!alive()||ticket!==token||doc!==loaded)return
    if(text)parts.push({n,text})
   }
   note.textContent='已提取 '+parts.length+' '+unit+'，无文字跳过 '+(b-a+1-parts.length)+' '+unit+'。请核对原文。'
   if(!parts.length)return
   draft.textContent=parts.map(p=>p.n+'　'+p.text).join('\n')
   draft.hidden=add.hidden=false
   add.onclick=async()=>{await share({id:'book-'+book.id+'-'+a+'-'+b,title,unit,date:Date.now(),parts});add.hidden=true}
  }catch(e){note.textContent=e.message}
 })
}
