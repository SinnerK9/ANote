const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.join(__dirname,'build','mcp-'))
fs.mkdirSync(path.join(dir,'library'))
const file=path.join(dir,'library','research.json'),exe=path.join(dir,'anote-mcp.cjs')
fs.copyFileSync('anote-mcp.cjs',exe)
const child=require('node:child_process').spawn(process.execPath,[exe],{stdio:['pipe','pipe','inherit']})
const lines=require('node:readline').createInterface({input:child.stdout})[Symbol.asyncIterator]()
let id=0
async function send(method,params){
 child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n')
 const reply=JSON.parse((await lines.next()).value)
 assert.equal(reply.id,id)
 return reply.result
}
async function tool(name,args={},error=false){
 const r=await send('tools/call',{name,arguments:args})
 assert.equal(!!r.isError,error)
 return !error&&JSON.parse(r.content[0].text)
}
async function test(){
 assert.equal((await send('initialize',{protocolVersion:'2025-06-18'})).serverInfo.name,'anote')
 assert.equal((await send('tools/list')).tools.length,3)
 assert.equal((await tool('anote_list')).total,0)
 fs.copyFileSync(path.join(process.argv[2],'library','research.json'),file)
 const {items}=await tool('anote_list')
 assert.equal(items.length,2)
 const pdf=items.find(x=>x.unit==='页')
 const result=await tool('anote_read',{id:pdf.id,start:2})
 assert.equal(result.parts[0].n,2)
 const found=await tool('anote_search',{query:result.parts[0].text.slice(0,8),id:pdf.id})
 assert.equal(found.results[0].n,2)
 await tool('anote_read',{id:'../notes.json'},true)
 await tool('anote_list',{path:'notes.json'},true)
 await tool('anote_write',{},true)
 fs.writeFileSync(file,'{"schema":1,"items":[]}')
 await tool('anote_read',{id:pdf.id},true)
 console.log('PASS MCP handshake, scoped list, PDF page search/read, denied paths, denied writes, live revocation')
}
test().finally(()=>child.stdin.end())
