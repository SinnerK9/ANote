// Run from the repository root against a fresh synthetic run.ps1 directory.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
const name=process.argv[2]
assert.match(name,/^reliability-[a-f0-9]{32}$/)
const root=path.resolve('build',name),vault=path.join(root,'ANote-Library')
const read=f=>fs.readFileSync(path.join(vault,f),'utf8')
const seed=read('restore-profile.json'),idVault=JSON.parse(read('migration-report.json')).restored
const [pkg,book,old,note]=fs.readFileSync(path.join(root,'run.txt'),'utf8').split(/\r?\n/)
assert.equal(JSON.parse(seed).vault,old)
assert.notEqual(old,idVault)
const source=fs.readFileSync('restore.js','utf8')
const profile=fs.mkdtempSync(path.join(root,'edge-'))
const route='/'+require('node:crypto').randomUUID()
let child,finished=false
function finish(ok,message){
 if(finished)return
 finished=true
 clearTimeout(timer)
 console.log(message)
 process.exitCode=ok?0:1
 server.close()
 server.closeAllConnections()
 child?.kill()
}
const timer=setTimeout(()=>finish(false,'Timed out'),25000)
const server=http.createServer((req,res)=>{
 if(req.url===route+'/stage'){console.log('Stage',req.headers.step);res.end();return}
 if(req.url!==route){res.writeHead(404);res.end();return}
 if(req.method==='POST'){
  let data=''
  req.on('data',chunk=>{data+=chunk})
  req.on('end',()=>{res.end();finish(data==='PASS',data)})
  return
 }
 console.log('Loading fixture')
 const fixture=JSON.stringify({seed,idVault,book,note}).replaceAll('<','\\u003c')
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
 res.end('<div id="restoreState"></div><script>const fixture='+fixture+';('+browser.toString()+')()</script><script type="text/plain" id="code">'+source+'</script>')
})
server.listen(0,'127.0.0.1',()=>{
 const exe=path.join(process.env['ProgramFiles(x86)'],'Microsoft','Edge','Application','msedge.exe')
 child=spawn(exe,['--headless=new','--no-first-run','--disable-background-networking','--disable-sync','--user-data-dir='+profile,
  'http://127.0.0.1:'+server.address().port+route],{windowsHide:true,stdio:['ignore','ignore','inherit']})
 child.on('error',e=>finish(false,e.message))
 // Edge can relaunch under a second process. Only the fixture can report success.
 child.on('exit',code=>{
  if(finished)return
  if(code!==0)finish(false,'Edge exited '+code)
  else console.log('Launcher finished, waiting for fixture')
 })
})

function browser(){
 const {idVault,seed,book,note}=fixture
 const report=msg=>fetch(location.href,{method:'POST',body:msg})
 const check=(value,msg)=>{if(!value)throw Error(msg)}
 const bridge=new EventTarget()
 const step=Number(sessionStorage.step||0)
 addEventListener('error',e=>report('error '+e.message))
 const advance=()=>{sessionStorage.step=step+1;location.reload()}
 bridge.postMessage=({action,id,idVault:owner})=>{
  if(action==='restoreSeed'){
   const value={seed,idVault:step===1?'foreign':idVault}
   queueMicrotask(()=>bridge.dispatchEvent(new MessageEvent('message',{data:{id,value}})))
  }else if(action==='restoreComplete'&&owner===idVault&&step>=2){
   sessionStorage.step=step+1
   if(step===2)location.reload() // Lost acknowledgement. Seed still present.
   else queueMicrotask(()=>bridge.dispatchEvent(new MessageEvent('message',{data:{id}})))
  }else report('unexpected bridge call '+step)
 }
 addEventListener('load',async()=>{
  try{
   await fetch(location.href+'/stage',{headers:{step}})
   const request=q=>new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})
   if(step===3){
    const db=await request(indexedDB.open('anote-study',1))
    const store=db.transaction('days').objectStore('days')
    const [count,plan,day]=await Promise.all([request(store.count()),request(store.get('planning')),request(store.get('2026-12-29'))])
    check(count===2&&plan.restoreOwner===idVault&&plan.session===null,'owner/count')
    check(plan.projects[0].books[0]===book&&plan.projects[0].notes[0]===note,'project')
    check(day.plans[0].book===book&&day.plans[0].note===note,'daily plan')
    check(localStorage.restoreOwner===idVault&&localStorage['anote.dashboard']==='{}'&&localStorage['anote.look']==='{}','prefs')
    await report('PASS');return
   }
   const state=document.getElementById('restoreState')
   new MutationObserver(()=>{
    if(step===1&&state.textContent.includes('学习数据库非空')&&!localStorage.restoreOwner)advance()
    else report('unexpected failure '+step+' '+state.textContent)
   }).observe(state,{childList:true})
   let code=document.getElementById('code').textContent
   if(step===0){
    check(code.includes('localStorage.restoreOwner=idVault'),'missing fault site')
    code=code.replace('localStorage.restoreOwner=idVault','advance();return')
   }
   Function('chrome','advance',code)({webview:bridge},advance)
  }catch(e){report(String(e))}
 })
}
