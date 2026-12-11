import {createSensorPods} from './sensor-model.js';
import {configureShipGeometry,GUN_FORWARD_OFFSET} from './ship-geometry.js';
import {createEnginePlume} from './exhaust.js';
const B=globalThis.BABYLON;
export const WHITE_CAT_URL='./assets/white-cat/White Cat.glb';
export const WHITE_CAT_DISPLAY_LENGTH=160;
const sceneAssets=new WeakMap();
const isBakedExhaust=name=>/chemical exhaust plume|cold gas.*plume|thin fusion fire column/i.test(name);

// Keep the authored model in a closed, static flight pose. Merge only by material;
// no artistic source file, geometry or material is modified on disk.
export async function loadWhiteCatAssets(scene,source=WHITE_CAT_URL){
 if(sceneAssets.has(scene))return sceneAssets.get(scene);
 const pending=(async()=>{
  const container=await B.SceneLoader.LoadAssetContainerAsync('',source,scene,undefined,'.glb');
  for(const group of container.animationGroups){group.start(false,1,group.from,group.from);group.goToFrame(group.from);group.stop();}
  const pivots={};
  for(const [key,label] of [['track','ANIM railgun track position'],['yaw','ANIM railgun yaw'],['barrel','ANIM railgun elevation']]){
   const node=container.transformNodes.find(n=>n.name===label)||container.meshes.find(n=>n.name===label);
   if(!node)throw Error('Missing authored articulation: '+label);
   node.computeWorldMatrix(true);pivots[key]={node,inverse:node.getWorldMatrix().clone().invert(),position:node.position.clone()};
  }
  const partOf=mesh=>{for(let n=mesh.parent;n;n=n.parent)for(const key of ['barrel','yaw','track'])if(n===pivots[key].node)return key;return /guide rail|Rail support saddle|Rail travel hard stop|Rail recoil/i.test(mesh.name)?'mount':'hull';};
  const engineNode=container.meshes.find(n=>n.name==='Fusion port recessed bore');engineNode.computeWorldMatrix(true);const engineCenter=engineNode.getAbsolutePosition().asArray();
  const meshes=container.meshes.filter(mesh=>mesh.getTotalVertices()>0&&!isBakedExhaust(mesh.name));
  const minimum=new B.Vector3(Infinity,Infinity,Infinity),maximum=new B.Vector3(-Infinity,-Infinity,-Infinity);
  for(const mesh of meshes){mesh.computeWorldMatrix(true);const box=mesh.getBoundingInfo().boundingBox;minimum.minimizeInPlace(box.minimumWorld);maximum.maximizeInPlace(box.maximumWorld);}
  const scale=WHITE_CAT_DISPLAY_LENGTH/(maximum.y-minimum.y),centerY=(minimum.y+maximum.y)/2;
  configureShipGeometry(scale,centerY);
  const groups=new Map();for(const mesh of meshes){const key=partOf(mesh)+'|'+(mesh.material?.uniqueId??-1)+'|'+mesh.getVerticesDataKinds().sort().join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(mesh);}
  const templates=[];
  for(const group of groups.values()){
   const part=partOf(group[0]);
   const mesh=B.Mesh.MergeMeshes(group,true,true,undefined,false,false);
   if(mesh&&part!=='hull'&&part!=='mount')mesh.bakeTransformIntoVertices(pivots[part].inverse);
   if(mesh)mesh.metadata={part};
   if(!mesh)throw new Error('Unable to prepare White Cat static geometry.');
   mesh.name='White Cat material batch '+templates.length;mesh.setEnabled(false);mesh.isPickable=false;mesh.renderingGroupId=2;
   if(mesh.material){mesh.material.useLogarithmicDepth=true;mesh.material.backFaceCulling=true;}
   templates.push(mesh);
  }
  for(const mesh of container.meshes)if(!mesh.isDisposed())mesh.setEnabled(false);
  return {templates,scale,centerY,engineCenter,pivots:Object.fromEntries(Object.entries(pivots).map(([key,p])=>[key,p.position.asArray()])),bounds:{minimum:minimum.asArray(),maximum:maximum.asArray()},sourceMeshCount:meshes.length,materialBatches:templates.length};
 })();
 sceneAssets.set(scene,pending);return pending;
}

export function createWhiteCatShip(scene,name,enemy=false){
 const root=new B.TransformNode(name,scene);createSensorPods(scene,root);root.metadata={model:'White Cat',status:'loading'};
 const placeholder=B.MeshBuilder.CreateCylinder(name+' loading silhouette',{height:160,diameter:45,tessellation:16},scene);placeholder.rotation.z=-Math.PI/2;placeholder.parent=root;placeholder.renderingGroupId=2;
 const pm=new B.StandardMaterial(name+' loading wireframe',scene);pm.wireframe=true;pm.emissiveColor=new B.Color3(.1,.3,.4);pm.alpha=.25;placeholder.material=pm;
 const plume=createEnginePlume(scene,name,'fusion');plume.parent=root;plume.position.x=-80;plume.setEnabled(false);
 const gun=new B.TransformNode(name+' weapon interface',scene);gun.parent=root;gun.position.x=80;
 let exhaustOrigin=-80,articulation=null;
 const setStatus=(state,message)=>{root.metadata.status=state;root.metadata.message=message;if(!enemy&&typeof document!=='undefined'){const label=document.getElementById('shipModelStatus');if(label)label.textContent=message;}};
 const ready=loadWhiteCatAssets(scene).then(asset=>{
  if(root.isDisposed())return;
  const orientation=new B.TransformNode(name+' glTF +Y to flight +X',scene);orientation.parent=root;orientation.rotation.z=-Math.PI/2;orientation.scaling.setAll(asset.scale);
  const center=new B.TransformNode(name+' axial center',scene);center.parent=orientation;center.position.y=-asset.centerY;
  const track=new B.TransformNode(name+' carriage',scene);track.parent=center;track.position.y=GUN_FORWARD_OFFSET;
  const yaw=new B.TransformNode(name+' gimbal',scene);yaw.parent=track;yaw.position.copyFromFloats(...asset.pivots.yaw);
  const barrel=new B.TransformNode(name+' barrel',scene);barrel.parent=yaw;barrel.position.copyFromFloats(...asset.pivots.barrel);
  articulation={track,yaw,barrel};
  const mount=new B.TransformNode(name+' forward rail supports',scene);mount.parent=center;mount.position.y=GUN_FORWARD_OFFSET;
  const parents={hull:center,mount,track,yaw,barrel};
  for(const template of asset.templates){const mesh=template.clone(name+' '+template.name,parents[template.metadata.part]);mesh.setEnabled(true);mesh.renderingGroupId=2;mesh.isPickable=false;}
  const [ex,ey,ez]=asset.engineCenter;plume.position.set((ey-asset.centerY)*asset.scale,-ex*asset.scale,ez*asset.scale);
  root.metadata={...root.metadata,displayLength:WHITE_CAT_DISPLAY_LENGTH,sourceBounds:asset.bounds,sourceMeshCount:asset.sourceMeshCount,materialBatches:asset.materialBatches};
  placeholder.dispose();pm.dispose();setStatus('ready','AUTHORED WHITE CAT / FLIGHT MODEL');return asset;
 }).catch(error=>{setStatus('error','MODEL LOAD FAILED / '+error.message);console.error('White Cat model:',error);return null;});
 function updateGun(azimuth=0,elevation=0){if(!articulation)return;articulation.track.rotation.y=Math.PI-azimuth;articulation.barrel.rotation.z=-elevation;}
 return {root,plume,gun,ready,updateGun};
}


