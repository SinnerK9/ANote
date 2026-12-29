// No WebView or desktop. Use the restored catalog, actual click handlers and PDF.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const assert=require('node:assert/strict')
const root=path.resolve(process.argv[2])
assert.equal(path.dirname(root),path.resolve('build'))
assert.match(path.basename(root),/^reliability-[a-f0-9]{32}$/)

function fixture(){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count 4 /Kids [4 0 R 6 0 R 8 0 R 10 0 R] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
 for(let i=1;i<=4;i++){
  const stream='BT /F1 20 Tf 50 500 Td (ANote-'+i+') Tj ET\n'
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream')
 }
 let pdf='%PDF-1.4\n',xref='xref\n0 12\n0000000000 65535 f \n'
 objects.forEach((obj,i)=>{
  xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n'
  pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'
 })
 pdf+=xref+'trailer\n<< /Size 12 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
 fs.writeFileSync(path.join(root,'fixture.pdf'),pdf,{flag:'wx'})
}

function section(file,start,end){
 const src=fs.readFileSync(file+'.js','utf8')
 const a=src.indexOf(start),b=end?src.indexOf(end,a):src.length
 assert(a>=0&&b>a,'Missing source boundary '+start)
 return src.slice(a,b)
}

async function verify(){
 const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const read=name=>JSON.parse(fs.readFileSync(path.join(root,'ANote-Library',name+'.json'),'utf8'))
 const db=read('notes'),{prefs,items}=read('catalog-v1'),current=db.notes[0]
 const byId=new Map(items.map(b=>[b.id,b])),book=byId.get(current.links[0].id)
 const file=path.resolve(book.root,book.relative)
 assert.equal(file,path.join(root,'books','sub','b.pdf'))
 assert.equal(book.state,'ok')
 const buttons=[],nodes={},alerts=[],noop=()=>{}
 const $=id=>nodes[id]??={close:noop,replaceChildren:noop}
 const block=current.body.split('\n').filter(s=>s.startsWith('> ')).map(s=>({tagName:'P',textContent:s.slice(2)}))
 block[1].previousElementSibling=block[0]
 let visit,opens=0
 const ctx=vm.createContext({
  $,db,current,prefs,byId,window:{},generation:0,tabs:[],pdfScales:new Map(),loaded:null,
  record:b=>db.books[b.id],mode:noop,fitReadingSplit:noop,drawTabs:noop,change:noop,updateZoom:noop,
  document:{body:{classList:{contains:()=>false,toggle:noop}}},bookLabel:b=>b.name,
  alert:s=>alerts.push(s),lookup:noop,element:noop,icon:noop,dismissOutline:noop,displayIndex:noop,
  clipNote:null,editorRoot:()=>({querySelectorAll:()=>[{children:block,lastElementChild:block.at(-1)}]}),
  button:(box,title,click,kind)=>{const b={titleText:title,click,kind,setAttribute:noop};buttons.push(b);return b},
  bookQuery:()=>'',matches:()=>true,asBook:file=>({file}),idOf:s=>s.title,
  category:'',shelfTab:'all',get:$,positions:new Map(),focusView:null,leave:noop,render:noop,
  async loadDoc(b){
   assert.equal(b.id,book.id)
   opens++
   const pdfFile=await pdf.getDocument({data:new Uint8Array(fs.readFileSync(file)),useSystemFonts:true}).promise
   return {pdf:true,count:pdfFile.numPages,file:pdfFile,dispose:()=>pdfFile.destroy()}
  },
  continuousPdf:doc=>({go(i){
   visit=doc.file.getPage(i).then(page=>page.getTextContent()).then(t=>t.items.map(x=>x.str).join(''))
   ctx.readingPage=i
   return visit
  }})
 })
 const run=code=>vm.runInContext(code,ctx)
 run('let shelves,roomCurrent=false;'+section('stacks','function layout()','function progress('))
 run('show(Array.from(byId.values()))')
 const members=JSON.parse(run('JSON.stringify(Object.fromEntries(shelves.map(s=>[s.title,s.books.map(b=>b.file.name)])))'))
 assert.deepEqual(members,{manual:['b.pdf'],auto:['a.txt']})
 console.log('PASS restored shelf membership')
 run([section('shelf','async function readBook(', "$('prior').onclick"),
  section('shelf', "$('bookmark').onclick",'function associate('),section('pdf-flow','async function turn('),
  section('quotes','function sourceLine','function markSource'),section('writing','function updateClips','const paperTools=')].join('\n'))
 const changed=items.find(x=>x.changed)
 const pending=JSON.parse(fs.readFileSync(path.join(root,'pending.json'),'utf8')).items.find(b=>b.id===book.id)
 assert.equal(pending.state,'pending')
 byId.set(book.id,pending)
 await ctx.readBook(book)
 byId.set(book.id,book)
 assert.match(alerts[0],/暂不可用/)
 assert(changed)
 await ctx.readBook(changed)
 assert.match(alerts[1],/内容已改变/)
 assert.equal(opens,0);assert.equal(alerts.length,2)
 console.log('PASS changed and pending read guards')
 async function check(action,n){
  visit=null
  await action()
  assert(visit,$('paper').textContent)
  assert.equal(await visit,'ANote-'+n)
  assert.equal($('page').value,n)
 }
 await check(()=>ctx.readBook(book),3)
 $('bookmark').onclick()
 const mark=n=>buttons.find(b=>b.titleText==='第 '+n+' 页 / 节').click
 await check(mark(2),2)
 await check(mark(3),3)
 ctx.references()
 await check(buttons.find(b=>b.kind==='tabTitle').click,2)
 await check(mark(3),3)
 ctx.updateClips()
 await check(buttons.find(b=>b.kind==='origin').click,2)
 buttons.length=0
 current.links.push({...current.links[0],id:'other-book'})
 ctx.updateClips()
 assert(!buttons.some(b=>b.kind==='origin'))
 console.log('PASS ambiguous excerpt suppressed')
 await ctx.loaded.dispose()
 console.log('PASS PDF resume 3, bookmarks 2/3, reference 2, bookmark 3, cross-page excerpt 2')
}
if(process.argv[3]==='fixture')fixture()
else verify().catch(e=>{console.error(e);process.exitCode=1})
