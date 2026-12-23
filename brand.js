// Text assets share a baseline. Path assets supply an SVG "d" string instead.
window.launchBrand={
 symbol:{text:'A'},wordmark:{text:'Anote'},
 font:'italic bold 200px Georgia, "Times New Roman", serif',
 origin:'left',symbolBounds:null, // optional {x,y,width,height} in wordmark coordinates
 strategy:'shared', // "crossfade" for an independent symbol
 width:.48,height:.29,maxWidth:760
}
window.launchTiming={
 symbol:150,reveal:550,identity:150,unfold:700,settle:150,
 revealEase:'power2.inOut',unfoldEase:'power3.inOut',
 handoff:.26,spaceStart:.62,roundness:.28,soft:180,resourceWait:700
}
