import {initializeSensors} from './sensor-suite.js';
// Small exterior clusters use the same placements and instruments as damage/sensing.
export function createSensorPods(scene,parent){
 const B=globalThis.BABYLON,suite=initializeSensors({sensors:100});
 const housing=new B.StandardMaterial(parent.name+' sensor housing',scene);housing.useLogarithmicDepth=true;housing.diffuseColor=new B.Color3(.22,.25,.28);
 const glass=new B.StandardMaterial(parent.name+' sensor optics',scene);glass.useLogarithmicDepth=true;glass.diffuseColor=new B.Color3(.08,.22,.3);glass.emissiveColor=new B.Color3(.015,.06,.08);
 for(const cluster of suite.clusters){
  const root=new B.TransformNode(parent.name+' '+cluster.name+' sensor cluster',scene);root.parent=parent;root.position.set(...cluster.position);
  const normal=new B.Vector3(...cluster.direction),up=B.Vector3.Up(),axis=B.Vector3.Cross(up,normal);
  root.rotationQuaternion=axis.lengthSquared()>1e-8?B.Quaternion.RotationAxis(axis.normalize(),Math.acos(B.Vector3.Dot(up,normal))):B.Quaternion.RotationAxis(B.Vector3.Right(),normal.y<0?Math.PI:0);
  const base=B.MeshBuilder.CreateBox(root.name+' base',{width:6,height:1,depth:6},scene);base.parent=root;base.material=housing;base.renderingGroupId=2;
  cluster.instruments.forEach((instrument,index)=>{
   const antenna=['radio','microwave','triangulation'].includes(instrument.band);
   const optic=B.MeshBuilder.CreateCylinder(root.name+' '+instrument.band,{height:antenna?2.4:.8,diameter:antenna?.18:.8,tessellation:8},scene);
   optic.parent=root;optic.position.set((index%4-1.5)*1.3,antenna?1.6:1,(Math.floor(index/4)-1.5)*1.3);optic.material=antenna?housing:glass;optic.renderingGroupId=2;optic.isPickable=false;
  });
 }
}
