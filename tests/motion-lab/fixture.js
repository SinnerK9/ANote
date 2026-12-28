// Stand-ins for the navigation observers in motion.js. No application or bridge.
const $=id=>document.getElementById(id)
const current=null,active=null
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
function motionLevel(){
 return reduceMotion.matches?'off':document.querySelector('input[name=level]:checked').value
}
const fixtures=document.createElement('div')
fixtures.hidden=true
for(const id of 'pomo today planner reader shelf studio studioNav knowledge hubTabs pomoCard rail motion'.split(' ')){
 const node=document.createElement('div')
 node.id=id
 node.hidden=id!=='today'
 fixtures.append(node)
}
document.body.append(fixtures)
