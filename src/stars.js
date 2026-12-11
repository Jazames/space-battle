// Catalog positions and space velocities remain in the game's J2000 equatorial frame.
export const PARSEC_METERS=3.085677581491367e16;
export function starDirection(row,epoch,observerMeters=[0,0,0]){
 const years=(Date.parse(epoch)-Date.UTC(2000,0,1,12))/(365.25*86400000);
 const p=[0,1,2].map(i=>row[2+i]+row[5+i]*years-observerMeters[i]/PARSEC_METERS);
 const r=Math.hypot(...p);return p.map(v=>v/r);
}
// Approximate display color from B-V; this is not a calibrated photometric pipeline.
export function starColor(bv){
 if(bv===null||!Number.isFinite(bv))return [1,1,1];
 const b=Math.max(-.4,Math.min(2,bv));
 return [Math.min(1,.72+.28*(b+.4)/.7),Math.max(.55,1-.22*Math.max(0,b-.4)),Math.max(.35,1-.42*Math.max(0,b))];
}
export function createStarfield(scene){
 const B=globalThis.BABYLON;
 let mesh=null,rows=null,lastKey='';
 const material=new B.ShaderMaterial('HYG stars',scene,{
 vertexSource:`precision highp float; attribute vec3 position; attribute vec3 color; attribute float starSize; uniform mat4 viewProjection; uniform vec3 cameraPosition; varying vec3 vColor; void main(){vColor=color;gl_Position=viewProjection*vec4(position+cameraPosition,1.0);gl_PointSize=starSize;}`,
 fragmentSource:`precision highp float;varying vec3 vColor;void main(){float r=length(gl_PointCoord-vec2(.5))*2.0;if(r>1.0)discard;float glow=1.0-smoothstep(.05,1.0,r);gl_FragColor=vec4(vColor,glow);}`
 },{attributes:['position','color','starSize'],uniforms:['viewProjection','cameraPosition'],needAlphaBlending:true});
 material.fillMode=B.Material.PointFillMode;material.disableDepthWrite=true;material.backFaceCulling=false;
 material.onBindObservable.add(()=>material.setVector3('cameraPosition',scene.activeCamera?.position||B.Vector3.Zero()));
 const ready=fetch('./assets/stars/hyg-bright.json').then(response=>{if(!response.ok)throw new Error(`Star catalog HTTP ${response.status}`);return response.json();}).then(data=>{
  rows=data.stars;mesh=new B.Mesh('HYG v4.1 real star catalog',scene);mesh.material=material;mesh.renderingGroupId=0;mesh.isPickable=false;mesh.alwaysSelectAsActiveMesh=true;
  const colors=[],sizes=[];for(const row of rows){const intensity=Math.max(.2,Math.min(1,Math.pow(10,-.12*(row[8]-1))));colors.push(...starColor(row[9]).map(c=>c*intensity));sizes.push(Math.max(1.3,Math.min(6.5,4.8-.55*row[8])));}
  mesh.setVerticesData('color',colors,false,3);mesh.setVerticesData('starSize',sizes,false,1);mesh.setIndices(rows.map((_,i)=>i));

  return rows.length;
 });
 function update(environment,ownPosition=[0,0,0]){
  if(!mesh||!environment)return;
  // Proper motion/parallax are tiny over a battle; refresh once per simulated day.
  const epoch=environment.currentEpoch||environment.epoch,key=epoch.slice(0,10)+'|'+environment.body;if(key===lastKey)return;lastKey=key;
  const sun=environment.celestialBodies?.find(b=>b.id==='Sun');
  const observer=ownPosition.map((v,i)=>v-(sun?.position[i]||0));
  const positions=[];for(const row of rows)positions.push(...starDirection(row,epoch,observer).map(v=>v*1e10));
  mesh.setVerticesData('position',positions,true);
 }
 return {ready,update,dispose(){mesh?.dispose();material.dispose();}};
}

