import {FLEET,hasCatHull} from './fleet.js';
import {createSensorPods} from './sensor-model.js';
import {FOUNDRY} from './ship-geometry.js';
import {createEnginePlume} from './exhaust.js';
const B=globalThis.BABYLON;
export const WHITE_CAT_URL=FLEET[0].url;
export const WHITE_CAT_DISPLAY_LENGTH=FOUNDRY.length;
const sceneAssets=new WeakMap();

// Keep the authored model in a closed, static flight pose. Merge only by material;
// no artistic source file, geometry or material is modified on disk.
export async function loadWhiteCatAssets(scene,source=WHITE_CAT_URL){
 if(!sceneAssets.has(scene))sceneAssets.set(scene,new Map());
 const cache=sceneAssets.get(scene);
 if(cache.has(source))return cache.get(source);
 const pending=(async()=>{
  const container=await B.SceneLoader.LoadAssetContainerAsync('',source,scene,undefined,'.glb');
  for(const group of container.animationGroups){group.start(false,1,group.from,group.from);group.goToFrame(group.from);group.stop();}
  const pivots={},mounts=[];
  const tracks=container.transformNodes.filter(n=>n.name.startsWith('08 | Railgun • track carriage')&&!n.name.includes(' / '));
  for(const track of tracks){
   const yaw=track.getChildren().find(n=>n.name.startsWith('Foundry | Swivel')&&!n.name.includes(' / '));
   const barrel=yaw?.getChildren().find(n=>n.name.startsWith('Railgun • exterior')&&!n.name.includes(' / '));
   if(!barrel)throw Error('Incomplete Foundry articulation');
   // Fleet exports wrap each carriage in its own translated and scaled node.
   const prop=track.parent?.name.startsWith('Railgun prop')?track.parent:null;
   const suffix=mounts.length?String(mounts.length):'';
   const mount={suffix,scale:prop?.scaling.x??1,angle:prop?.rotationQuaternion?.toEulerAngles().y??Math.PI};
   mounts.push(mount);
   for(const [key,node] of Object.entries({track,yaw,barrel})){
    const frame=key==='track'&&prop?prop:node;
    frame.computeWorldMatrix(true);
    const position=frame.position.clone();
    if(prop&&key==='yaw')position.addInPlace(track.position);
    pivots[key+suffix]={node,inverse:frame.getWorldMatrix().clone().invert(),position};
   }
  }
  if(!mounts.length)throw Error('Missing Foundry carriage');
  const parts=new Map(Object.entries(pivots).map(([key,p])=>[p.node,key]));
  const partOf=mesh=>{for(let n=mesh.parent;n;n=n.parent)if(parts.has(n))return parts.get(n);return 'hull';};
  const meshes=container.meshes.filter(m=>m.getTotalVertices()>0);
  const hull=meshes.filter(m=>partOf(m)==='hull');
  const engines=hull.filter(m=>/Recessed (drive|chemical) cluster(\.\d+)? \/ Carbon/i.test(m.name)).map(m=>{
   m.computeWorldMatrix(true);return m.getBoundingInfo().boundingBox.centerWorld.asArray();
  });
  if(!engines.length)throw Error('Missing Foundry drive aperture');
  const minimum=new B.Vector3(Infinity,Infinity,Infinity),maximum=new B.Vector3(-Infinity,-Infinity,-Infinity);
  for(const mesh of hull){mesh.computeWorldMatrix(true);const box=mesh.getBoundingInfo().boundingBox;minimum.minimizeInPlace(box.minimumWorld);maximum.maximizeInPlace(box.maximumWorld);}
  const scale=WHITE_CAT_DISPLAY_LENGTH/(maximum.y-minimum.y),centerY=(minimum.y+maximum.y)/2;

  const groups=new Map();for(const mesh of meshes){const key=partOf(mesh)+'|'+(mesh.material?.uniqueId??-1)+'|'+mesh.getVerticesDataKinds().sort().join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(mesh);}
  const templates=[];
  for(const group of groups.values()){
   const part=partOf(group[0]);
   const mesh=B.Mesh.MergeMeshes(group,true,true,undefined,false,false);
   if(mesh&&part!=='hull')mesh.bakeTransformIntoVertices(pivots[part].inverse);
   if(mesh)mesh.metadata={part};
   if(!mesh)throw new Error('Unable to prepare White Cat static geometry.');
   mesh.name='White Cat material batch '+templates.length;mesh.setEnabled(false);mesh.isPickable=false;mesh.renderingGroupId=2;
   if(mesh.material){mesh.material.useLogarithmicDepth=true;mesh.material.backFaceCulling=true;}
   templates.push(mesh);
  }
  for(const mesh of container.meshes)if(!mesh.isDisposed())mesh.setEnabled(false);
  return {templates,scale,centerY,engineCenter:engines[0],engines,mounts,pivots:Object.fromEntries(Object.entries(pivots).map(([key,p])=>[key,p.position.asArray()])),bounds:{minimum:minimum.asArray(),maximum:maximum.asArray()},sourceMeshCount:meshes.length,materialBatches:templates.length};
 })();
 cache.set(source,pending);pending.catch(()=>cache.delete(source));return pending;
}

export function createWhiteCatShip(scene,name,enemy=false,model=FLEET[0]){
 const root=new B.TransformNode(name,scene);if(hasCatHull(model))createSensorPods(scene,root);root.metadata={model:model.name,status:'loading'};
 const placeholder=B.MeshBuilder.CreateCylinder(name+' loading silhouette',{height:160,diameter:45,tessellation:16},scene);placeholder.rotation.z=-Math.PI/2;placeholder.parent=root;placeholder.renderingGroupId=2;
 const pm=new B.StandardMaterial(name+' loading wireframe',scene);pm.wireframe=true;pm.emissiveColor=new B.Color3(.1,.3,.4);pm.alpha=.25;placeholder.material=pm;
 const plume=createEnginePlume(scene,name,'fusion');plume.parent=root;plume.position.x=-80;plume.setEnabled(false);
 const gun=new B.TransformNode(name+' weapon interface',scene);gun.parent=root;gun.position.x=80;
 const plumes=[plume],articulations=[];
 const setStatus=(state,message)=>{root.metadata.status=state;root.metadata.message=message;if(!enemy&&typeof document!=='undefined'){const label=document.getElementById('shipModelStatus');if(label)label.textContent=message;}};
 setStatus('loading','Loading '+model.name+'…');
 const ready=loadWhiteCatAssets(scene,model.url).then(asset=>{
  if(root.isDisposed())return;
  const orientation=new B.TransformNode(name+' glTF +Y to flight +X',scene);orientation.parent=root;orientation.rotation.z=-Math.PI/2;orientation.scaling.setAll(asset.scale);
  const center=new B.TransformNode(name+' axial center',scene);center.parent=orientation;center.position.y=-asset.centerY;
  const parents={hull:center};
  for(const {suffix,scale,angle} of asset.mounts){
   let parent=center;
   for(const part of ['track','yaw','barrel']){
    const key=part+suffix,node=new B.TransformNode(name+' '+key,scene);
    node.parent=parent;node.position.set(...asset.pivots[key]);parents[key]=node;parent=node;
   }
   const track=parents['track'+suffix],barrel=parents['barrel'+suffix];
   track.scaling.setAll(scale);
   const tip=suffix?new B.TransformNode(name+' muzzle '+suffix,scene):gun;
   tip.parent=barrel;tip.position.set(0,FOUNDRY.tip,0);
   articulations.push({track,barrel,angle,tip});
  }
  updateGun();
  for(const template of asset.templates){const mesh=template.clone(name+' '+template.name,parents[template.metadata.part]);mesh.setEnabled(true);mesh.renderingGroupId=2;mesh.isPickable=false;}
  for(const [i,[ex,ey,ez]] of asset.engines.entries()){
   const jet=i===0?plume:createEnginePlume(scene,name+' drive '+i,'fusion');
   if(i){plumes.push(jet);jet.parent=root;jet.setEnabled(false);}
   jet.position.set((ey-asset.centerY)*asset.scale,-ex*asset.scale,ez*asset.scale);
  }
  root.metadata={...root.metadata,displayLength:WHITE_CAT_DISPLAY_LENGTH,sourceBounds:asset.bounds,sourceMeshCount:asset.sourceMeshCount,materialBatches:asset.materialBatches};
  placeholder.dispose();pm.dispose();setStatus('ready',model.name.toUpperCase()+' / FOUNDRY');return asset;
 }).catch(error=>{setStatus('error','MODEL LOAD FAILED / '+error.message);console.error('White Cat model:',error);return null;});
 function updateGun(azimuth=0,elevation=0,guns){
  for(const [index,{track,barrel,angle}] of articulations.entries()){
   track.rotation.y=angle-(guns?.[index]?.gunAzimuth??azimuth);barrel.rotation.z=-(guns?.[index]?.gunElevation??elevation);
  }
 }
 function muzzle(index){return articulations[index]?.tip.computeWorldMatrix(true).getTranslation();}
 return {root,plume,plumes,gun,ready,updateGun,muzzle,model};
}


