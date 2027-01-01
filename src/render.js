import {FLEET,hasCatHull,shipModel} from './fleet.js';
import {createImpactSparks} from './impact-sparks.js';
import {createFlightCamera} from './flight-camera.js';
import {createFragmentRenderer} from './fragment-renderer.js';
import {createRCSPlumes} from './rcs-model.js';
import {createEnginePlume} from './exhaust.js';
import {createMissileModel} from './missile-model.js';
import {muzzlePosition,modelOffsetWorld} from './ship-geometry.js';
import {attachOrbitControls} from './camera-controls.js';
import {createWhiteCatShip} from './white-cat.js';
import {attachSphereShadows,shadowUniforms} from './sphere-shadows.js';
import {createStarfield} from './stars.js';
import {solarVisibility} from './celestial-geometry.js';
import {MODEL_BY_ID,createBodyModel} from './catalog.js';
// Renderer contract: camera-relative SI positions. Replace createShip for authored assets.
const B=globalThis.BABYLON;
export function createShip(scene,name,enemy=false,model){return createWhiteCatShip(scene,name,enemy,model);}
export function createRenderer(canvas,settings){
 const engine=new B.Engine(canvas,true,{preserveDrawingBuffer:true,stencil:true}),scene=new B.Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new B.Color4(.009,.019,.038,1);scene.setRenderingAutoClearDepthStencil(2,false,false,false);
 const sparks=createImpactSparks(scene);
 const camera=new B.ArcRotateCamera('orbit',-Math.PI/2,1.30,600,new B.Vector3(0,0,110),scene);camera.inputs.clear();
 const orbitControls=attachOrbitControls(canvas,camera,settings),flightCamera=createFlightCamera(camera,orbitControls,B);
 camera.lowerRadiusLimit=110;camera.upperRadiusLimit=1600;camera.minZ=.5;camera.maxZ=2e10;camera.wheelPrecision=.8;camera.panningSensibility=0;camera._useCtrlForPanning=false;camera._panningMouseButton=1;
 const sun=new B.DirectionalLight('Sun',new B.Vector3(-.5,-.4,.8),scene);sun.intensity=2;const ambient=new B.HemisphericLight('Earthlight',new B.Vector3(0,1,0),scene);ambient.intensity=.3;ambient.groundColor=new B.Color3(.02,.04,.07);
 let own,enemy,rcsPlumes;
 function setFleet(player=FLEET[0],opponent=FLEET[0]){
  if(own?.model!==player){
   own?.root.dispose();
   own=createShip(scene,player.name,false,player);
   rcsPlumes=hasCatHull(player)?createRCSPlumes(scene,own.root):null;
  }
  if(enemy?.model!==opponent){
   enemy?.root.dispose();
   enemy=createShip(scene,'Opponent',true,opponent);
  }
 }
 const am=new B.StandardMaterial('fragment envelope',scene);am.useLogarithmicDepth=true;am.emissiveColor=new B.Color3(.08,.27,.4);am.alpha=.13;am.backFaceCulling=false;
 const explosion=new B.StandardMaterial('white-hot nuclear cloud',scene);explosion.useLogarithmicDepth=true;explosion.emissiveColor=new B.Color3(1,.97,.9);explosion.disableLighting=true;explosion.alpha=.8;explosion.alphaMode=B.Engine.ALPHA_ADD;explosion.disableDepthWrite=true;
 const explosionCore=new B.StandardMaterial('white-hot nuclear core',scene);explosionCore.useLogarithmicDepth=true;explosionCore.emissiveColor=new B.Color3(1,1,1);explosionCore.disableLighting=true;explosionCore.alpha=.9;explosionCore.alphaMode=B.Engine.ALPHA_ADD;explosionCore.disableDepthWrite=true;
 const celestial=new Map();let environmentKey='';
 function makeBody(body,detail=true){
  const data=MODEL_BY_ID[body.id];
  if(data){const model=createBodyModel(scene,data,{radius:data.radiusKm*1000,detail});model.root.getChildMeshes().forEach(mesh=>mesh.renderingGroupId=1);return model;}
  const root=new B.TransformNode(body.id+' EQJ origin',scene);
  const globe=B.MeshBuilder.CreateSphere(body.name,{diameter:body.radius*2,segments:64},scene);globe.parent=root;globe.renderingGroupId=1;
  const mat=new B.StandardMaterial(body.name+' illustrative surface',scene);mat.useLogarithmicDepth=true;mat.specularColor=new B.Color3(.02,.02,.02);globe.material=mat;
  const color=B.Color3.FromHexString(body.color||'#8e9298');mat.diffuseColor=color;
  // Artistically generated bands/craters, not terrain or observed cloud imagery.
  const tex=new B.DynamicTexture(body.name+' procedural map',{width:512,height:256},scene,false);const ctx=tex.getContext();
  for(let y=0;y<256;y++){const band=1+.12*Math.sin(y*.23)+.035*Math.sin(y*.79);ctx.fillStyle=`rgb(${Math.min(255,color.r*255*band)},${Math.min(255,color.g*255*band)},${Math.min(255,color.b*255*band)})`;ctx.fillRect(0,y,512,1);}
  if(['Io','Europa','Ganymede','Callisto'].includes(body.id)){let n=32;for(let i=0;i<55;i++){n=(1664525*n+1013904223)>>>0;const x=n%512;n=(1664525*n+1013904223)>>>0;const y=n%256;ctx.strokeStyle=body.id==='Europa'?'#79665688':'#30353b44';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,y,2+n%13,2+n%7,n,0,Math.PI*2);ctx.stroke();}}
  tex.update();mat.diffuseTexture=tex;mat.diffuseColor=B.Color3.White();
  if(body.id==='Sun'){mat.emissiveTexture=tex;mat.emissiveColor=B.Color3.White();mat.disableLighting=true;}
  if(body.id==='Saturn'){
   const paths=[body.rings?.inner||body.radius*1.24,body.rings?.outer||body.radius*2.32].map(radius=>Array.from({length:129},(_,i)=>new B.Vector3(Math.cos(i/128*Math.PI*2)*radius,0,Math.sin(i/128*Math.PI*2)*radius)));
   const rings=B.MeshBuilder.CreateRibbon('Saturn illustrative main rings',{pathArray:paths,sideOrientation:B.Mesh.DOUBLESIDE},scene);rings.parent=root;rings.renderingGroupId=1;
   const rm=new B.StandardMaterial('Saturn rings',scene);rm.useLogarithmicDepth=true;rm.diffuseColor=new B.Color3(.7,.63,.47);rm.alpha=.68;rm.backFaceCulling=false;rings.material=rm;
  }
  return {root,globe,texture:tex,dispose(){tex.dispose();root.dispose(false,true);}};
 }
 const stars=createStarfield(scene);stars.ready.catch(error=>console.error('Real star catalog failed to load',error));

 const marker=B.MeshBuilder.CreateSphere('contact beacon',{diameter:70,segments:12},scene),mm=new B.StandardMaterial('contact marker',scene);mm.useLogarithmicDepth=true;mm.emissiveColor=new B.Color3(1,.35,.15);marker.material=mm;marker.renderingGroupId=2;const fragments=createFragmentRenderer(scene,mm);
 const escorts=new Map();
 const bullets=new Map();let last=null,viewShip=null;
 function resetView(){flightCamera.reset();sparks.update([],0,[0,0,0]);fragments.update([],[0,0,0]);viewShip=null;last=null;camera.alpha=-Math.PI/2;camera.beta=1.30;camera.radius=600;camera.upVector=new B.Vector3(0,1,0);camera.setTarget(new B.Vector3(0,0,110));for(const key of ['inertialAlphaOffset','inertialBetaOffset','inertialRadiusOffset','inertialPanningX','inertialPanningY'])camera[key]=0;for(const mesh of bullets.values())mesh.dispose();bullets.clear();}
 function render(s){if(!s)return;if(!own)setFleet();if(viewShip!==s.own.id){viewShip=s.own.id;flightCamera.reset();}flightCamera.update(s.own);last=s;rcsPlumes?.update(s.own.rcs,s.time);const origin=s.own.position;const relative=p=>new B.Vector3(p[0]-origin[0],p[1]-origin[1],p[2]-origin[2]);own.root.position.set(...modelOffsetWorld(s.own).map(v=>-v));const f=s.own.forward||[1,0,0];const up=new B.Vector3(...(s.own.up||[0,1,0]));own.root.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(new B.Vector3(...f),up,B.Vector3.Cross(new B.Vector3(...f),up));for(const plume of own.plumes){plume.setEnabled((s.own.engineThrust??s.own.thrust)>.1);plume.setKind(s.own.driveMode==='chemical'&&s.own.damage?.fusion.state!=='ejecting'?'chemical':'fusion');plume.scaling.x=(s.own.driveMode==='chemical'?.12:1)*(s.own.damage?.fusion.state==='ejecting'?2:1)*(.45+(s.own.thrust||0)/(12*9.80665));}own.root.setEnabled(s.own.hull>0);
 enemy.root.position.copyFrom(relative(s.contact.position).subtract(new B.Vector3(...modelOffsetWorld({...s.contact,forward:s.contact.forward||s.own.forward,up:s.contact.up||[0,1,0]}))));enemy.root.setEnabled(!s.contact.destroyed&&s.contact.firm&&s.contact.hull!==0);const ef=s.contact.forward||f.map(x=>-x);const eu=new B.Vector3(...(s.contact.up||[0,1,0]));enemy.root.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(new B.Vector3(...ef),eu,B.Vector3.Cross(new B.Vector3(...ef),eu));marker.position.copyFrom(enemy.root.position);marker.setEnabled(!last.contact.destroyed&&!last.contact.hidden);marker.scaling.setAll(Math.max(1,camera.radius/300));mm.emissiveColor=s.contact.firm?new B.Color3(1,.35,.15):new B.Color3(.7,.6,.2);
 // At long range the HUD and map supply contact markers. Load full rigs
 // for additional ships only as they approach visual range.
 const nearby=new Set();
 for(const c of s.contacts??[]){
  if(c.id===s.contact.id||!c.firm||c.destroyed||!c.forward)continue;
  const pos=relative(c.position);
  if(pos.length()>40000)continue;
  nearby.add(c.id);
  if(!escorts.has(c.id))escorts.set(c.id,createShip(scene,c.id,true,shipModel(c.model)));
  const rig=escorts.get(c.id),forward=new B.Vector3(...c.forward),up=new B.Vector3(...c.up);
  rig.root.position.copyFrom(pos.subtract(new B.Vector3(...modelOffsetWorld(c))));
  rig.root.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(forward,up,B.Vector3.Cross(forward,up));
  rig.updateGun(0,0,c.guns);
 }
 for(const [id,rig] of escorts)if(!nearby.has(id)){rig.root.dispose();escorts.delete(id);}
 if(['spin','burn','escape'].includes(s.heist?.phase)){
  const t=Math.min(1,s.heist.clock/2.5);
  camera.setTarget(B.Vector3.Zero());
  camera.alpha=-1.4+.28*s.heist.clock;camera.beta=1.2;
  camera.radius=530-300*t*t*(3-2*t);
  marker.setEnabled(false);
 }
 const env=s.environment;stars.update(env,s.own.position);
 if(env){
  const key=env.date+'|'+env.body+'|'+env.altitudeKm+'|'+env.phaseDeg+'|'+env.inclinationDeg;
  if(key!==environmentKey){
   for(const body of celestial.values()){body.eclipseLight?.dispose();body.dispose();}celestial.clear();
   for(const body of env.celestialBodies){const distance=relative(body.position).length(),detail=body.id===env.body||body.radius/Math.max(1,distance)>.001;const node=makeBody(body,detail);if(body.id!=='Sun'){node.eclipseLight=new B.DirectionalLight(body.id+' incident sunlight',new B.Vector3(1,0,0),scene);node.eclipseLight.includedOnlyMeshes=node.root.getChildMeshes();node.shadows=node.root.getChildMeshes().filter(m=>m.material&&!m.material.disableLighting).map(m=>attachSphereShadows(m.material));}celestial.set(body.id,node);}
   sun.excludedMeshes=[...celestial.values()].flatMap(node=>node.root.getChildMeshes());
   environmentKey=key;
  }
  // Far bodies use angularly faithful proxies to keep GPU coordinates bounded.
  for(const body of env.celestialBodies){const node=celestial.get(body.id),position=relative(body.position),k=Math.min(1,5e9/Math.max(1,position.length()));node.root.position.copyFrom(position.scale(k));node.root.scaling.setAll(k);
   if(body.orientation){const o=body.orientation;node.root.rotationQuaternion=B.Quaternion.RotationQuaternionFromAxis(new B.Vector3(...o.x),new B.Vector3(...o.y),new B.Vector3(...o.z));}
   if(node.eclipseLight){const solar=env.celestialBodies.find(b=>b.id==='Sun');node.eclipseLight.direction=new B.Vector3(...body.position.map((v,i)=>v-solar.position[i])).normalize();node.eclipseLight.intensity=2;for(const shadow of node.shadows)shadow.state=shadowUniforms(body,env.celestialBodies,node.root.position,k);}
  }
  const solar=env.celestialBodies.find(b=>b.id==='Sun');sun.direction=relative(solar.position).normalize().negate();sun.intensity=2*solarVisibility(origin,env.celestialBodies);ambient.intensity=.03+.12*solarVisibility(origin,env.celestialBodies);
 }
 fragments.update(s.projectiles,origin);sparks.update(s.effects,s.time,origin);
 const visible=new Set();
 function visual(id,name,diameter,segments,material){visible.add(id);let m=bullets.get(id);if(!m){m=B.MeshBuilder.CreateSphere(name,{diameter:1,segments},scene);m.material=material;m.renderingGroupId=2;m.isPickable=false;bullets.set(id,m);}m.scaling.setAll(diameter);return m;}
 own.updateGun(s.own.gunAzimuth,s.own.gunElevation,s.own.guns);
 enemy.updateGun(0,0,s.contact.guns);
 // A round can travel beyond the ship in one frame. Anchor its brief
 // launch flash to the actual animated barrel, including on observed ships.
 for(const [model,state] of [[own,s.own],[enemy,s.contact],...Array.from(escorts,([id,rig])=>[rig,s.contacts.find(c=>c.id===id)])]){
  const shot=state.lastShot;
  if(!shot||!model.root.isEnabled())continue;
  const age=(s.time-shot.time)/.08;
  if(age<0||age>=1)continue;
  const tip=model.muzzle(shot.mount);
  if(!tip)continue;
  const flash=visual('muzzle'+shot.shotId,'Launch flash',7-4*age,8,explosionCore);
  flash.position.copyFrom(tip);flash.visibility=1-age;
 }
 for(const p of s.projectiles){if(p.kind==='fragment')continue;if(p.kind==='missile'||p.kind==='missile-debris'){const id='p'+p.id;visible.add(id);let m=bullets.get(id);if(!m){m=createMissileModel(scene,'Missile '+p.id);bullets.set(id,m);}m.position.copyFrom(relative(p.position));m.updateMissile(p);}else{const m=visual('p'+p.id,p.kind,p.kind==='fragment'?5:12,6,mm);m.position.copyFrom(relative(p.position));}}
 for(const e of s.effects||[]){if(e.type==='impact')continue;
  if(e.type==='point-defense'){
   const flash=visual('pd'+e.id,'Point defense intercept',e.radius,10,explosionCore);
   const end=relative(e.position),age=(s.time-e.time)/e.duration;
   flash.position.copyFrom(end);flash.visibility=Math.max(0,1-age);
   // Draw from the local hull or its observed contact, never a hidden opponent.
   const source=e.owner===s.own.id?own.root:s.contact.firm&&e.owner===s.contact.id?enemy.root:null;
   if(source&&source.isEnabled()&&age<.72){
    const delta=end.subtract(source.position),length=delta.length();
    if(length>0){
     const streak=visual('pd-line'+e.id,'Point defense tracer',1,5,explosionCore);
     streak.position.copyFrom(source.position.add(end).scale(.5));
     streak.scaling.set(.85,.85,length);
     streak.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(new B.Vector3(0,0,1),delta.scale(1/length),new B.Quaternion());
     streak.visibility=Math.max(0,1-age/.72);
    }
   }
   continue;
  }if(e.type==='core-ejection'){const id='e'+e.id;visible.add(id);let plume=bullets.get(id);if(!plume){plume=createEnginePlume(scene,'Ejected core '+e.id);bullets.set(id,plume);}plume.position.copyFrom(relative(e.position));plume.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(new B.Vector3(1,0,0),new B.Vector3(...e.forward),new B.Quaternion());plume.scaling.setAll(Math.max(.1,1-(s.time-e.time)/e.duration));continue;}if(e.type==='nuclear'){const age=Math.max(0,(s.time-e.time)/e.duration),diameter=Math.max(10,e.radius*2*Math.sqrt(age));const cloud=visual('e'+e.id,'white-hot nuclear explosion',diameter,24,explosion);cloud.position.copyFrom(relative(e.position));cloud.visibility=Math.pow(Math.max(0,1-age),.7);const core=visual('ec'+e.id,'white-hot explosion core',diameter*.55,20,explosionCore);core.position.copyFrom(cloud.position);core.visibility=Math.pow(Math.max(0,1-age),2);continue;}const age=(s.time-e.time)/e.duration,m=visual('e'+e.id,e.type+' flash',Math.max(10,e.radius*2*age),12,am);m.position.copyFrom(relative(e.position));m.visibility=Math.max(0,(1-age)*.65);}
 for(const [id,m] of bullets)if(!visible.has(id)){m.dispose();bullets.delete(id);}



 }
 const pilot=new B.FreeCamera('forward camera',B.Vector3.Zero(),scene);
 pilot.minZ=.5;pilot.maxZ=camera.maxZ;
 const resize=new ResizeObserver(()=>{if(canvas.clientWidth)engine.resize();});
 resize.observe(canvas);
 function drawViews(feed,zoom){
  if(feed){
   if(!canvas.clientWidth&&(canvas.width!==feed.width||canvas.height!==feed.height))engine.setSize(feed.width,feed.height);
   const side=Math.min(canvas.width,canvas.height,feed.width);
   pilot.viewport=new B.Viewport(0,0,side/canvas.width,side/canvas.height);
   pilot.fov=2*Math.atan(1/zoom);
   const forward=new B.Vector3(...last.own.forward),up=new B.Vector3(...last.own.up);
   pilot.position.copyFrom(forward.scale(80));
   pilot.rotationQuaternion=B.Quaternion.FromRotationMatrix(B.Matrix.LookAtRH(B.Vector3.Zero(),forward,up).invert());
   const enabled=own.root.isEnabled();
   own.root.setEnabled(false);marker.setEnabled(false);
   scene.activeCamera=pilot;
   try{
    scene.render();
    feed.getContext('2d').drawImage(canvas,0,canvas.height-side,side,side,0,0,feed.clientWidth,feed.clientHeight);
   }finally{
    scene.activeCamera=camera;own.root.setEnabled(enabled);marker.setEnabled(!last.contact.destroyed&&!last.contact.hidden);
   }
  }
  if(canvas.clientWidth)scene.render();
 }
 function focus(position,aboveShip=false){
  if(!last)return;
  const delta=new B.Vector3(...position).subtract(new B.Vector3(...last.own.position));
  if(!delta.lengthSquared())return;
  camera.inertialAlphaOffset=camera.inertialBetaOffset=0;
  camera.setPosition(camera.target.subtract(delta.normalize().scale(camera.radius)));
  if(aboveShip){
   // Pitch the view just below the track so the hull cannot mask it.
   camera.radius=Math.max(550,camera.radius);
   camera.beta=Math.max(.01,camera.beta-.14);
  }
 }
 function cameraAxes(){const forward=camera.getForwardRay().direction.normalize(),right=B.Vector3.Cross(forward,camera.upVector).normalize(),up=B.Vector3.Cross(right,forward).normalize();return {forward:forward.asArray(),right:right.asArray(),up:up.asArray()};}
 function aimDirection(x,y,range){const box=canvas.getBoundingClientRect();if(!box.width)return last?.own.gunDirection||[1,0,0];const ray=scene.createPickingRay(x*engine.getRenderWidth()/box.width,y*engine.getRenderHeight()/box.height,B.Matrix.Identity(),camera);const muzzle=last?new B.Vector3(...muzzlePosition(last.own).map((v,i)=>v-last.own.position[i])):B.Vector3.Zero();return ray.origin.add(ray.direction.scale(range)).subtract(muzzle).normalize().asArray();}
 function project(position,origin){const p=new B.Vector3(...position.map((v,i)=>v-origin[i])),v=B.Vector3.Project(p,B.Matrix.Identity(),camera.getTransformationMatrix(),camera.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight())),box=canvas.getBoundingClientRect();return {x:v.x*box.width/engine.getRenderWidth(),y:v.y*box.height/engine.getRenderHeight(),visible:B.Vector3.Dot(p.subtract(camera.position),camera.getForwardRay().direction)>0&&v.z>=0&&v.z<=1};}
 return {render,drawViews,focus,setFleet,get opponentModel(){return enemy?.model||FLEET[0];},resetView,scene,engine,camera,project,cameraAxes,aimDirection,dispose:()=>{resize.disconnect();stars.dispose();engine.dispose();}};
}








