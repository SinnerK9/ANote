const assert=require('node:assert/strict')
const {tokens,specs,solve,collision}=require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/card-geometry.js','utf8')+';deskGeometry')
let trials=0
for(const width of [760,900,990,1000,1024,1130,1280,1440,1650,1900]){
 for(const height of [746,800,900,1030,1400]){
  for(const scene of width>=990?[false,true]:[false]){
   for(let mask=1;mask<256;mask++){
    const items=Object.keys(specs).filter(id=>id!=='date').filter((_,i)=>mask&(1<<i)).map(id=>({id,wide:id==='scores'}))
    const head={x:90,y:18,w:390,h:54}
    const b={...tokens,width,height,scene,head,merged:true,detail:0,columns:width>800?2:1,top:scene?18:92,left:scene?76:18}
    for(const saved of [{},Object.fromEntries(items.map(({id})=>[id,{x:.42,y:.2,w:.18,h:48}]))]){
     const frozen=JSON.stringify(saved)
     const boxes=solve(items,b,saved),used=[head]
     for(const {id} of items){
      const a=boxes[id]
      assert(a.x>=b.left&&a.y>=b.top&&a.x+a.w<=width-tokens.margin)
      assert(a.w>=specs[id].minWidth&&a.h>=specs[id].minHeight)
      assert(!used.some(r=>collision(a,r,tokens.gap)))
      used.push(a)
     }
     assert.equal(JSON.stringify(saved),frozen)
     trials++
    }
   }
  }
 }
}
console.log('PASS',trials,'layouts')
