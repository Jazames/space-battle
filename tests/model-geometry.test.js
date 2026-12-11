import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {MODEL_CATALOG,createBodyModel} from '../src/catalog.js';

// Exercise the actual Babylon geometry APIs without driving a browser or
// claiming GPU/image validation. Detailed tests omit textures to avoid I/O.
const context={module:{exports:{}},exports:{},console,setTimeout,clearTimeout};
context.global=context;
vm.runInNewContext(await readFile('vendor/babylon.js','utf8'),context);
const B=context.exports;
B.Logger.LogLevels=B.Logger.ErrorLogLevel; // NullEngine has no GPU depth support.
globalThis.BABYLON=B;

test('all catalog models construct finite geometry and release scene resources',()=>{
 const engine=new B.NullEngine();
 const scene=new B.Scene(engine);
 for(const data of MODEL_CATALOG){
  for(const detail of [false,true]){
   const model=createBodyModel(scene,{...data,texture:null,cloudTexture:null,ringTexture:null},{detail});
   const meshes=model.root.getChildMeshes();
   assert.ok(meshes.length>0,data.id);
   for(const mesh of meshes){
    const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    assert.ok(positions.length>0&&positions.every(Number.isFinite),data.id);
    assert.ok(mesh.scaling.asArray().every(v=>v>0&&Number.isFinite(v)));
   }
   if(data.id==='Saturn'&&detail){
    const ring=meshes.find(m=>m.name==='Saturn main rings');
    assert.ok(ring);
    const uvs=ring.getVerticesData(B.VertexBuffer.UVKind);
    assert.ok(uvs.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
    assert.ok(model.extent>200);
   }
   if(data.proceduralRelief&&detail){
    const positions=model.mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const radii=[];for(let i=0;i<positions.length;i+=3)radii.push(Math.hypot(positions[i],positions[i+1],positions[i+2]));
    assert.ok(Math.max(...radii)-Math.min(...radii)>2,data.id+' relief missing');
    assert.ok(Math.min(...radii)>70,data.id+' invalid crater depth');
   }
   model.dispose();
   assert.equal(scene.meshes.length,0,data.id+' leaked mesh');
   assert.equal(scene.materials.length,0,data.id+' leaked material');
   assert.equal(scene.transformNodes.length,0,data.id+' leaked root');
  }
 }
 engine.dispose();
});

test('sensor pods construct optics and antennae at all six functional cluster placements',async()=>{
 const {createSensorPods}=await import('../src/sensor-model.js');
 const engine=new B.NullEngine(),scene=new B.Scene(engine),root=new B.TransformNode('test',scene);
 createSensorPods(scene,root);
 assert.equal(root.getChildTransformNodes(true).length,6);
 assert.equal(root.getChildMeshes().filter(m=>m.name.endsWith('triangulation')).length,6);
 assert.equal(root.getChildMeshes().filter(m=>m.name.endsWith('visible-wide')).length,6);
 for(const mesh of root.getChildMeshes()){mesh.computeWorldMatrix(true);assert.ok(mesh.getWorldMatrix().asArray().every(Number.isFinite));}
 scene.dispose();engine.dispose();
});

test('fusion exhaust has six distinct animated streams and chemical mode keeps two',async()=>{
 const {createEnginePlume}=await import('../src/exhaust.js');
 const engine=new B.NullEngine(),scene=new B.Scene(engine),plume=createEnginePlume(scene,'test');
 const ribbons=plume.getChildMeshes();assert.equal(ribbons.length,6);assert.equal(ribbons.filter(m=>m.isEnabled()).length,6);assert.equal(new Set(ribbons.map(m=>m.metadata.streamPhase)).size,6);
 for(const mesh of ribbons)assert.ok(mesh.getVerticesData(B.VertexBuffer.PositionKind).every(Number.isFinite));
 plume.setKind('chemical');assert.equal(ribbons.filter(m=>m.isEnabled()).length,2);plume.setKind('fusion');assert.equal(ribbons.filter(m=>m.isEnabled()).length,6);
 plume.dispose();scene.dispose();engine.dispose();
});

test('missile blue nozzle and enlarged exhaust light only while burning',async()=>{
 const {createMissileModel}=await import('../src/missile-model.js');const engine=new B.NullEngine(),scene=new B.Scene(engine),model=createMissileModel(scene,'test missile');
 const nozzle=model.getChildMeshes().find(m=>m.name.endsWith('burning nozzle')),exhaust=model.getChildTransformNodes().find(n=>n.name.endsWith('exhaust'));
 assert.ok(exhaust.scaling.x>=.25);model.updateMissile({kind:'missile',burning:true,forward:[1,0,0]});assert.equal(nozzle.isEnabled(),true);assert.equal(exhaust.isEnabled(),true);assert.ok(nozzle.material.emissiveColor.b>nozzle.material.emissiveColor.r);
 model.updateMissile({kind:'missile',burning:false});assert.equal(nozzle.isEnabled(),false);assert.equal(exhaust.isEnabled(),false);
 model.updateMissile({kind:'missile-debris',burning:true});assert.equal(nozzle.isEnabled(),false);model.dispose();scene.dispose();engine.dispose();
});

test('cold gas plumes originate at authored jets and disabled jets have no plume',async()=>{const {createRCSPlumes}=await import('../src/rcs-model.js'),{initializeRCS}=await import('../src/rcs.js');const engine=new B.NullEngine(),scene=new B.Scene(engine),root=new B.TransformNode('RCS test',scene),ship={};const rcs=initializeRCS(ship),visual=createRCSPlumes(scene,root);rcs.thrusters[0].firing=.5;visual.update(rcs,1);const meshes=root.getChildMeshes();assert.equal(meshes.filter(m=>m.isEnabled()).length,1);const jet=rcs.thrusters[0],mesh=meshes.find(m=>m.isEnabled());assert.ok(mesh.position.asArray().every(Number.isFinite));const nozzle=mesh.position.asArray().map((v,i)=>v+jet.direction[i]*mesh.scaling.y/2);assert.ok(Math.hypot(...nozzle.map((v,i)=>v-jet.position[i]))<1e-8);rcs.thrusters[0].health=0;visual.update(rcs,2);assert.equal(meshes.filter(m=>m.isEnabled()).length,0);engine.dispose();});

test('engine shader uses matching logarithmic vertex and fragment depth without disabling occlusion',async()=>{const {createEnginePlume}=await import('../src/exhaust.js');const engine=new B.NullEngine();engine.getCaps().fragmentDepthSupported=true;const scene=new B.Scene(engine),root=createEnginePlume(scene,'depth regression'),mat=root.getChildMeshes()[0].material;assert.equal(mat.useLogarithmicDepth,true);assert.ok(mat.shaderPath.vertexSource.includes('#include<logDepthDeclaration>'));assert.ok(mat.shaderPath.vertexSource.includes('#include<logDepthVertex>'));assert.ok(mat.shaderPath.fragmentSource.includes('#include<logDepthDeclaration>'));assert.ok(mat.shaderPath.fragmentSource.includes('#include<logDepthFragment>'));assert.equal(mat.disableDepthWrite,true);assert.notEqual(mat.depthFunction,B.Constants.ALWAYS);scene.dispose();engine.dispose();});

test('fragment batches render every visible shard with camera-relative transforms',async()=>{const {createFragmentRenderer}=await import('../src/fragment-renderer.js');const engine=new B.NullEngine(),scene=new B.Scene(engine),batch=createFragmentRenderer(scene,new B.StandardMaterial('test',scene));const ps=Array.from({length:480},(_,i)=>({id:i,kind:'fragment',position:[1e9+i,2e9,3e9]}));batch.update(ps,[1e9,2e9,3e9]);assert.equal(batch.mesh.thinInstanceCount,480);assert.equal(scene.meshes.length,1);const matrices=batch.mesh.thinInstanceGetWorldMatrices();assert.equal(matrices[479].m[12],479);batch.update([], [0,0,0]);assert.equal(batch.mesh.isEnabled(),false);batch.update(ps.slice(0,30),[1e9,2e9,3e9]);assert.equal(batch.mesh.thinInstanceCount,30);scene.dispose();engine.dispose();});

test('ArcRotate camera preserves orbit radius and follows repeated ship roll',async()=>{const {followShipRoll,rotateAround}=await import('../src/camera-roll.js'),engine=new B.NullEngine(),scene=new B.Scene(engine),camera=new B.ArcRotateCamera('roll',.4,1.2,600,B.Vector3.Zero(),scene);camera.getViewMatrix(true);let ship={forward:[1,0,0],up:[0,1,0]};const initial=camera.position.asArray(),initialUp=camera.upVector.asArray();for(let i=0;i<90;i++){const next={forward:[1,0,0],up:rotateAround(ship.up,[1,0,0],Math.PI/180)};followShipRoll(camera,ship,next,B);camera.getViewMatrix(true);ship=next;}const expected=rotateAround(initial,[1,0,0],Math.PI/2);assert.ok(Math.hypot(...camera.position.asArray().map((v,i)=>v-expected[i]))<.001);assert.ok(Math.abs(camera.radius-600)<.001);assert.ok(Math.hypot(...camera.upVector.asArray().map((v,i)=>v-rotateAround(initialUp,[1,0,0],Math.PI/2)[i]))<1e-6);scene.dispose();engine.dispose();});

test('impact sparks use a bounded single batch and follow the supplied hull position',async()=>{const {createImpactSparks}=await import('../src/impact-sparks.js'),engine=new B.NullEngine(),scene=new B.Scene(engine),sparks=createImpactSparks(scene),e={id:1,type:'impact',time:0,duration:.32,position:[0,0,0],forward:[1,0,0],up:[0,1,0]};sparks.update([e],.1,[0,0,0]);assert.equal(sparks.mesh.thinInstanceCount,6);const before=sparks.mesh.thinInstanceGetWorldMatrices()[0].m[12];e.position=[100,0,0];sparks.update([e],.1,[0,0,0]);assert.ok(Math.abs(sparks.mesh._thinInstanceDataStorage.matrixData[12]-before-100)<.001);sparks.update(Array.from({length:1000},(_,id)=>({...e,id})),.1,[0,0,0]);assert.equal(sparks.mesh.thinInstanceCount,2048);sparks.update([e],1,[0,0,0]);assert.equal(sparks.mesh.isEnabled(),false);sparks.dispose();scene.dispose();engine.dispose();});

test('free camera retains chosen orbit through release, pitch/yaw and ship roll',async()=>{const {createFlightCamera}=await import('../src/flight-camera.js'),{rotateAround}=await import('../src/camera-roll.js'),engine=new B.NullEngine(),scene=new B.Scene(engine),camera=new B.ArcRotateCamera('free',0,1,600,B.Vector3.Zero(),scene),controls={dragging:false,reset(){this.dragging=false;}},controller=createFlightCamera(camera,controls,B);let ship={forward:[0,0,1],up:[0,1,0]};controller.update(ship);controls.dragging=true;camera.alpha+=1.2;camera.beta=.8;camera.getViewMatrix(true);controller.update(ship);controls.dragging=false;const position=camera.position.clone(),target=camera.target.clone();ship={forward:[1,0,0],up:[0,1,0]};for(let i=0;i<120;i++)controller.update(ship);assert.ok(B.Vector3.Distance(position,camera.position)<.001);assert.ok(B.Vector3.Distance(target,camera.target)<.001);const up=camera.upVector.asArray(),direction=target.subtract(position).normalize().asArray();ship={forward:[1,0,0],up:[0,0,1]};controller.update(ship);assert.ok(B.Vector3.Distance(position,camera.position)<.001);assert.ok(B.Vector3.Distance(target,camera.target)<.001);assert.ok(Math.hypot(...camera.upVector.asArray().map((v,i)=>v-rotateAround(up,direction,Math.PI/2)[i]))<1e-6);controller.reset();controller.update(ship);assert.ok(camera.position.x< -480);scene.dispose();engine.dispose();});
