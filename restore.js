(async()=>{
 const bridge=chrome.webview
 let seq=0
 function request(action,args={}){
  return new Promise((resolve,reject)=>{
   const id=++seq
   const done=({data})=>{
    if(data.id!==id)return
    bridge.removeEventListener('message',done)
    if(data.error)reject(Error(data.error));else resolve(data.value)
   }
   bridge.addEventListener('message',done)
   bridge.postMessage({action,id,...args})
  })
 }
 const {seed,idVault}=await request('restoreSeed')
 const {study,prefs}=JSON.parse(seed)
 if(!study||study.schema!==1||!Array.isArray(study.projects)||!study.days)throw Error('学习记录格式无效')
 const days=Object.entries(study.days)
 for(const [day,d] of days){
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Array.isArray(d.plans)||!Array.isArray(d.notes)||!Array.isArray(d.books))throw Error('学习日期无效')
 }
 const keys=Object.entries(prefs)
 for(const [k,v] of keys)if(!/^anote\.(look|dashboard|desk|libraryStyle|rail|planLayout|recentNotes|readerWeight|shelf\.pin|studio\.panel|timeout\.\w+|goal|banner|event|exam|greeting|streak|reminder)$/.test(k)||typeof v!=='string')throw Error('偏好设置无效')
 if(Object.keys(localStorage).some(k=>k.startsWith('anote.'))&&localStorage.restoreOwner!==idVault)throw Error('当前配置非空，已停止恢复')
 await new Promise((resolve,reject)=>{
  const open=indexedDB.open('anote-study',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('days')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('days','readwrite'),store=tx.objectStore('days')
   tx.oncomplete=()=>{db.close();resolve()}
   tx.onabort=()=>{db.close();reject(Error('学习数据库非空或无法写入'))}
   const count=store.count()
   count.onsuccess=()=>{
    if(count.result){
     const current=store.get('planning')
     current.onsuccess=()=>{if(current.result?.restoreOwner!==idVault)tx.abort()}
     return
    }
    for(const [day,d] of days)store.add(d,day)
    store.add({projects:study.projects,session:null,restoreOwner:idVault},'planning')
   }
  }
 })
 localStorage.restoreOwner=idVault
 for(const [k,v] of keys)localStorage.setItem(k,v)
 await request('restoreComplete',{idVault})
 location.reload()
})().catch(e=>{document.getElementById('restoreState').textContent='恢复未完成，原知识库未修改。'+e.message})
