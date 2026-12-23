// Layout is in CSS pixels. Persisted fractions are preferences, never solver output.
const deskGeometry=(()=>{
 const tokens={gap:20,margin:18,step:8}
 function spec(minWidth,minHeight,preferredWidth,preferredHeight,overflowPolicy,resizePolicy='both'){
  return {minWidth,minHeight,preferredWidth,preferredHeight,overflowPolicy,resizePolicy}
 }
 const specs={
  date:spec(310,46,380,52,'fit','auto'),
  sceneClock:spec(208,48,220,54,'fit','pill'),
  scores:spec(268,238,350,282,'compact'),
  week:spec(258,142,340,180,'compact'),
  plan:spec(236,158,314,222,'list'),
  memory:spec(240,138,340,176,'compact'),
  recentNotes:spec(226,114,322,188,'list'),
  resume:spec(316,222,550,270,'compact'),
  year:spec(206,90,278,104,'fit')
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 function size(id,p,b){
  const spec=specs[id],pill=spec.resizePolicy==='pill'
  const w=clamp(Math.round(p.w),spec.minWidth,b.width-b.left-b.margin)
  const min=id==='scores'&&!b.merged?144:spec.minHeight
  const h=clamp(Math.round(p.h),min,pill?92:Math.max(1200,b.height))
  return {x:clamp(Math.round(p.x),b.left,b.width-b.margin-w),y:Math.max(b.top,Math.round(p.y)),w,h}
 }
 function defaults(items,b){
  const {width:W,height:H,gap,margin,head}=b
  const result={}
  if(!b.scene){
   const cols=b.columns,cell=(W-2*margin-gap*(cols-1))/cols
   let column=0,y=head.y+head.h+gap,rowHeight=0
   function next(){y+=rowHeight+gap;column=rowHeight=0}
   for(const {id,wide} of items){
    const s=specs[id],span=wide||id==='sceneClock'?cols:1
    if(column+span>cols)next()
    const room=span*cell+(span-1)*gap
    const w=['sceneClock','year'].includes(id)?Math.min(room,s.preferredWidth):room
    const h=id==='scores'&&!b.merged?158:s.preferredHeight
    result[id]={x:margin+column*(cell+gap)+(room-w)/2,y,w,h}
    rowHeight=Math.max(rowHeight,h);column+=span
   }
   return result
  }
  const left=Math.round(.09*W),right=Math.round(.06*W)
  const center=Math.round(.49*W)
  function place(id,x,y,ratio,align=0){
   const s=specs[id]
   const w=ratio?clamp(W*ratio,s.minWidth,id==='year'?320:s.preferredWidth*1.16):s.preferredWidth
   result[id]={x:x-w*align,y,w,h:s.preferredHeight}
  }
  const upper=Math.max(head.y+head.h+gap,H*.125)
  place('scores',left,upper,.27)
  place('week',left,upper,.27)
  place('sceneClock',W*.51,H*.225,0,.5)
  place('year',center,H*.365,.215,.5)
  place('plan',W-right,H*.05,.245,1)
  place('memory',W*.89,Math.max(H*.39,result.plan.y+result.plan.h+gap),.27,1)
  place('recentNotes',W*.95,Math.max(H*.68,result.memory.y+result.memory.h+gap),.25,1)
  place('resume',W*.14,Math.max(H*.56,upper+result.scores.h+gap,result.year.y+result.year.h+gap),.44)
  return result
 }
 function collision(a,b,g){
  return a.x<b.x+b.w+g&&a.x+a.w+g>b.x&&a.y<b.y+b.h+g&&a.y+a.h+g>b.y
 }
 // Test contact points on existing edges. A new row is always available.
 function avoid(r,used,b){
  const free=q=>!used.some(other=>collision(q,other,b.gap))
  if(free(r))return r
  const xs=[r.x,b.left,b.width-b.margin-r.w],ys=[r.y,b.top]
  for(const o of used){
   xs.push(o.x-r.w-b.gap,o.x+o.w+b.gap)
   ys.push(o.y-r.h-b.gap,o.y+o.h+b.gap)
  }
  let best,cost=Infinity
  for(const x of xs)for(const y of ys){
   if(x<b.left||x+r.w>b.width-b.margin||y<b.top)continue
   const q={...r,x,y}
   const score=Math.hypot(x-r.x,y-r.y)+Math.max(0,y+r.h-b.height)*.45
   if(score<cost&&free(q)){best=q;cost=score}
  }
  return best
 }
 function solve(items,b,saved){
  const base=defaults(items,b),used=[b.head],result={}
  const priority=Object.keys(saved).reverse()
  const sorted=[...items].sort((a,c)=>(priority.indexOf(a.id)+1||99)-(priority.indexOf(c.id)+1||99))
  for(const {id} of sorted){
   const p=saved[id]
   const pref=p?{x:p.x*b.width,y:b.scene?p.y*b.height:p.y,w:p.w*b.width,h:p.h}:base[id]
   const r=size(id,pref,b)
   if(id==='scores'){
    if(!b.merged&&!p)r.h=154
    r.h+=b.detail
   }
   result[id]=avoid(r,used,b)
   used.push(result[id])
  }
  return result
 }
 return {tokens,specs,size,solve,collision}
})()
