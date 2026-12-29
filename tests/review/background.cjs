const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {spawnSync}=require('node:child_process'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync(file,'utf8')
function part(file,a,b){
 const src=read(file+'.js'),i=src.indexOf(a),j=src.indexOf(b,i+1)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const dir=fs.mkdtempSync(path.resolve('build','review-ui-'))
const page=path.join(dir,'test.html')
const html=read('index.html').replace(' data-launch','').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 .replaceAll('href="vditor/','href="node_modules/vditor/').replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>'<style>'+read(file)+'</style>')
const sources=[
 'const db={folders:["F","Other"],books:{},notes:[]},noteLabel=n=>n.title,editor={vditor:{lute:Lute.New()}},days=new Map(),planning={projects:[{id:"parent",name:"Parent"},{id:"child",name:"Child",parent:"parent"}]},study={checkpoint(){}},duration=n=>n/60000+"min",refresh=()=>{},touch=k=>{if(!days.has(k))days.set(k,blank());return days.get(k)}',
 part('app','function element(','const categoryName='),
 part('studio','const el=element','const windows='),
 part('sidebar','function sidebarVisible','function revealPath'),
 part('shelf','const narrowReader','function mode('),
 part('sidebar',"$('menu').onclick=","$('quickSearch').onclick="),
 part('today','const pad=','let selected='),
 part('today','const blank=','const get='),
 part('today','function credit','function settle'),
 part('planner','function finish(','function summary('),
 part('insights','function stats(','function archive('),
 part('shelf','function pageRange','function references'),
 part('pdf-flow','function pdfExcerpt','function showPosition'),
 part('shelf','async function excerptFromPaper',"$('graph').onclick"),
 part('desk-tabs','const bar=', 'function here()'),
 part('desk-tabs','let resource,seq','function page(ui)'),
 `const current={},studio={close:()=>$('studio').close()},isShelf=()=>false,focused=()=>false,
    loaded={pdf:true,count:4,flow:{recognize:async()=>undefined}},
    selectedPassage=()=>[],calls=[],request=(...args)=>{calls.push(args);return Promise.resolve()},
    associate=(...args)=>calls.push(args);let readingPage=2`,
 read('roam.js')
].join('\n')
const src=html.slice(0,html.indexOf('</body>'))+'<script src="../../node_modules/vditor/dist/js/lute/lute.min.js"></script>'
const code='const $=id=>document.getElementById(id),panel=$("studioPanel");\n'+sources+'\n;('+test.toString()+')()'
const safe=x=>JSON.stringify(x).replaceAll('<','\\u003c')
fs.writeFileSync(page,'<!doctype html><meta charset=utf-8><iframe style="border:0;height:700px"></iframe><pre></pre><script>const frame=document.querySelector("iframe");frame.width=1251;frame.onload=async()=>{try{document.querySelector("pre").textContent=JSON.stringify(await frame.contentWindow.eval('+safe(code)+'))}catch(e){document.querySelector("pre").textContent=JSON.stringify({error:e.stack})}};frame.srcdoc='+safe(src)+'</script>')
console.log(dir)
const exe=path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe')
const result=spawnSync(exe,['--headless=new','--no-first-run','--disable-background-networking','--disable-sync','--user-data-dir='+path.join(dir,'profile'),'--dump-dom',pathToFileURL(page).href],{encoding:'utf8',windowsHide:true,timeout:20000,maxBuffer:8000000})
if(result.error)throw result.error
const match=result.stdout.match(/<pre>(.*?)<\/pre>/s)
if(!match?.[1])throw Error('No results '+result.status+' '+result.stderr.slice(-350))
const report=JSON.parse(match[1].replaceAll('&quot;','"').replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&'))
console.log(report)
fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2))
assert(!report.error&&!report.failed.length)
async function test(){
 const report={failed:[],sizes:[]},check=(ok,name)=>{if(!ok)report.failed.push(name)}
 const width=n=>{frameElement.width=n;frameElement.getBoundingClientRect();fitReadingSplit();check(innerWidth===n,'viewport '+n)}
 const body=document.body,reader=$('reader'),main=document.querySelector('main')
 // Match launch.js after startup, before hit-testing.
 $('launch').remove()
 body.className='read dual'
 reader.hidden=false
 $('bookTitle').textContent='long title '.repeat(30)
 for(const w of [1251,1250,1100,960,900,1366,1250,1251]){
  width(w)
  check(!body.classList.contains('collapsed'),'wide entry keeps sidebar '+w)
  for(const ratio of ['',0.25,4]){
   body.style.setProperty('--readerWeight',ratio)
   const a=reader.offsetWidth,b=main.offsetWidth
   if(!ratio)report.sizes.push([w,a,b])
   check(a>=240&&b>=270&&body.scrollWidth<=w,'split '+w+'/'+ratio)
   for(const id of ['backShelf','split','readMore']){
    const r=$(id).getBoundingClientRect()
    check(r.width>0&&$(id).contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),'button '+id+' '+w+'/'+ratio)
   }
  }
 }
 body.style.removeProperty('--readerWeight')
 const toggle=()=>{body.classList.toggle('dual');fitReadingSplit()}
 toggle();width(1250);toggle()
 check(body.classList.contains('collapsed'),'auto fold at entry')
 const before=reader.offsetWidth
 check(Math.abs(before/(before+main.offsetWidth)-.6)<.01,'narrow entry ratio')
 width(1251)
 report.narrowResize=[before,reader.offsetWidth]
 check(body.classList.contains('collapsed')&&Math.abs(before-reader.offsetWidth)<=1,'stay folded on resize')
 toggle();check(!body.classList.contains('collapsed'),'restore sidebar on exit')
 for(const w of [900,960,1100,1130,1250,1251,1366]){
  width(w);toggle()
  const share=reader.offsetWidth/(reader.offsetWidth+main.offsetWidth)
  check(Math.abs(share-(w<=1250?.6:.5))<.01,'entry ratio '+w)
  check(body.classList.contains('collapsed')===(w<=1250),'entry sidebar '+w)
  toggle()
 }
 sidebarVisible(false);width(900);toggle();toggle()
 check(body.classList.contains('collapsed'),'already collapsed before entry')
 sidebarVisible(true)
 width(1250);toggle();$('menu').click();fitReadingSplit()
 report.narrowWithSidebar=reader.offsetWidth
 width(1251);report.wideWithSidebar=reader.offsetWidth
 check(Math.abs(report.narrowWithSidebar-report.wideWithSidebar)<=1,'manual sidebar stable')
 body.style.setProperty('--readerWeight','1.25')
 width(1100)
 check(Math.abs(reader.offsetWidth/main.offsetWidth-1.25)<.01,'manual ratio wins')
 body.style.removeProperty('--readerWeight')
 width(900);fitReadingSplit()
 check(!body.classList.contains('collapsed')&&body.scrollWidth<=900,'manual sidebar')
 body.classList.remove('dual');fitReadingSplit();width(1251);body.classList.add('dual');fitReadingSplit()
 const modal=$('studio')
 modal.showModal()
 const notes=[{id:'a',title:'A',body:'[[B]] [file](file:///invalid)\n\n'+'Long text 123\n\n'.repeat(120),folders:[],time:1},{id:'b',title:'B',body:'short',folders:['F/sub'],time:2}]
 const original=JSON.stringify(notes)
 db.notes=notes
 const ui={panel,el,btn,line,select,head,message}
 panel.dataset.page='roam'
 renderRoam(ui,new Map(notes.map(n=>[n.id,n])),new Map([['a',[{token:'B',id:'b'}]]]),notes[0])
 const q=s=>panel.querySelector(s),pos=()=>q('.roamText').getBoundingClientRect().left
 const x=pos(),longWidth=q('.roamText').offsetWidth
 const invalid=q('[title="file:///invalid"]')
 invalid?.click()
 check(invalid&&q('.roamNotice').textContent&&!calls.length,'block file URL')
 check(q('.folded'),'long folded')
 q('.roamExpand').click();panel.scrollTop=401
 const scroll=panel.scrollTop
 q('.roamLink').click()
 check(q('h1').textContent==='B','follow')
 report.shift=pos()-x
 check(report.shift===0,'long/short alignment')
 report.textWidths=[longWidth,q('.roamText').offsetWidth]
 q('[title="后退"]').click()
 check(scroll===401&&panel.scrollTop===scroll&&!q('.folded'),'return scroll and expansion')
 q('[title="前进"]').click();q('[title="后退"]').click()
 check(panel.scrollTop===401&&JSON.stringify(notes)===original,'read only roundtrip')
 panel.style.scrollbarGutter='stable'
 const stable=pos()
 q('[title="前进"]').click()
 report.stableShift=pos()-stable
 check(report.stableShift===0,'gutter control')
 panel.style.scrollbarGutter=''
 ui.disposeRoam()
 panel.replaceChildren();panel.dataset.page='stats'
 const start=+new Date(2026,11,26,23,58),end=start+300000
 planning.session={start,ms:0,project:'child',notes:['b'],pages:{},written:9,quotes:2}
 credit(start,end,'focus');finish(end)
 const first=days.get('2026-12-26'),last=days.get('2026-12-27')
 first.plans=[{done:true},{done:false}]
 check(first.focus===120000&&last.focus===180000&&first.sessions[0].ms===300000,'midnight')
 stats(ui)
 const [a,b]=panel.querySelectorAll('input'),[project,folder]=panel.querySelectorAll('select')
 a.value='2026-12-25';b.value='2026-12-27';a.onchange()
 const rows=()=>[...q('.reportBars').children].map(e=>e.innerText.replace(/\s/g,''))
 report.daily=rows()
 check(JSON.stringify(rows())==='["2026-12-262min","2026-12-273min"]'&&panel.textContent.includes('当前已完成 1 / 2 项')&&!('doneAt' in first.plans[0]),'missing dates')
 project.value='parent';project.onchange();folder.value='F';folder.onchange()
 report.scoped=rows()
 check(rows().length===1&&rows()[0].includes('2026-12-26')&&q('.reportScores strong').textContent==='5min','project and folder')
 folder.value='Other';folder.onchange()
 check(!rows().length&&panel.textContent.includes('没有匹配'),'empty')
 body.classList.remove('dual')
 await compare('note','a')
 check(!view.isContentEditable&&view.textContent.includes('[[B]]')&&!view.querySelector('input,textarea,[contenteditable=true],a')&&JSON.stringify(notes)===original,'read-only comparison')
 dismiss()
 const sheet=element($('paper'),'div')
 sheet.dataset.page=2
 await excerptFromPaper()
 report.emptyOcrDialog=$('excerpt').open
 check(report.emptyOcrDialog&&document.activeElement===$('excerptText')&&!$('excerptText').value,'manual entry on empty OCR')
 $('excerptConfirm').click()
 check(!calls.length&&$('excerpt').open,'empty quote ignored')
 $('excerptText').value='manual page'
 $('excerptConfirm').click()
 check(JSON.stringify(calls)==='[["manual page",2,2]]','preserve page for manual text')
 calls.length=0
 loaded.flow.recognize=async()=>{readingPage=3}
 await excerptFromPaper()
 check(!$('excerpt').open,'ignore late OCR after page change')
 readingPage=2;loaded.flow.recognize=async()=>undefined
 const layer=element(sheet,'div','','textLayer')
 element(layer,'span','Page two')
 await excerptFromPaper()
 check($('excerptText').value==='Page two'&&$('ocrName').textContent==='PDF 原文','native PDF still opens')
 $('excerpt').close()
 layer.className=''
 layer.dataset.engine='windows'
 loaded.flow.recognize=async()=>layer
 await excerptFromPaper()
 check($('excerptText').value==='Page two'&&$('ocrName').textContent==='Windows OCR','successful recognition')
 $('excerpt').close()
 loaded.flow.recognize=async()=>undefined
 reviewExcerpt(2,2,'draft','windows')
 $('excerptText').value='manual edit'
 await $('retryOcr').onclick()
 check(!$('excerptText').readOnly&&$('excerptText').value==='manual edit','preserve OCR draft')
 $('excerptText').value='revised'
 $('excerptConfirm').click()
 check(JSON.stringify(calls)==='[["revised",2,2]]','manual revision')
 return report
}
