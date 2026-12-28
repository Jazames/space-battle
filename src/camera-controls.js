export function attachOrbitControls(canvas,camera,settings={}){
 let orbitDrag=null;
 canvas.addEventListener('pointerdown',e=>{if(e.button!==(settings.swapMouse?0:2))return;e.preventDefault();orbitDrag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!orbitDrag||e.pointerId!==orbitDrag.id)return;camera.alpha+=(e.clientX-orbitDrag.x)*.006;camera.beta=Math.max(.05,Math.min(Math.PI-.05,camera.beta+(e.clientY-orbitDrag.y)*(settings.invertCameraY ? .006 : -.006)));orbitDrag.x=e.clientX;orbitDrag.y=e.clientY;});
 const stopOrbit=e=>{if(orbitDrag?.id===e.pointerId){orbitDrag=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}};
 canvas.addEventListener('pointerup',stopOrbit);canvas.addEventListener('pointercancel',stopOrbit);canvas.addEventListener('lostpointercapture',()=>orbitDrag=null);

 const reset=()=>{const drag=orbitDrag;orbitDrag=null;if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);};
 canvas.ownerDocument?.defaultView?.addEventListener('blur',reset);
 return {get dragging(){return !!orbitDrag;},reset};
}
