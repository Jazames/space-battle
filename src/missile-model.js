import {createEnginePlume} from './exhaust.js';

// SI geometry, centered on the guidance reference point; local +X is forward.
export const MISSILE_LENGTH=6;
export const MISSILE_RADIUS=.65;
export function createMissileModel(scene,name){
 const B=globalThis.BABYLON,root=new B.TransformNode(name,scene),materials=[];
 function material(label,color){const m=new B.StandardMaterial(name+' '+label,scene);m.useLogarithmicDepth=true;m.diffuseColor=B.Color3.FromHexString(color);m.specularColor=new B.Color3(.45,.48,.52);materials.push(m);return m;}
 const hull=material('ceramic casing','#bac4cd'),metal=material('engine metal','#414c59'),dark=material('thruster bores','#111925'),band=material('payload band','#dc9e35');
 function cylinder(label,x,length,diameter,bottom,mat){const m=B.MeshBuilder.CreateCylinder(name+' '+label,{height:length,diameterTop:diameter,diameterBottom:bottom,tessellation:24},scene);m.rotation.z=-Math.PI/2;m.position.x=x;m.parent=root;m.material=mat;return m;}
 cylinder('main body',-.45,4.1,1.3,1.3,hull);
 cylinder('tapered nose',2.05,1.9,0,1.3,hull);
 cylinder('payload identification',.9,.24,1.315,1.315,band);
 cylinder('aft collar',-2.38,.22,1.34,1.34,metal);
 cylinder('chemical engine bell',-2.72,.56,.55,.95,metal);
 cylinder('nozzle aperture',-3.003,.012,.76,.76,dark);
 // Radial steering jets are recessed ports, never decorative continuous fire.
 for(const x of [-1.9,1.35])for(let i=0;i<4;i++){
  const a=i*Math.PI/2,port=B.MeshBuilder.CreateCylinder(name+' steering port',{height:.065,diameter:.19,tessellation:12},scene);
  port.parent=root;port.position.set(x,Math.cos(a)*.635,Math.sin(a)*.635);port.rotation.x=a;port.material=dark;
 }
 const plume=createEnginePlume(scene,name+' chemical','chemical');plume.parent=root;plume.position.x=-3.02;plume.scaling.set(.25,.03,.03);plume.setEnabled(false);
 for(const mesh of root.getChildMeshes()){mesh.renderingGroupId=2;mesh.isPickable=false;}
 const glowMaterial=material('blue exhaust glow','#168bff');glowMaterial.emissiveColor=new B.Color3(.12,.65,1);glowMaterial.disableLighting=true;glowMaterial.alpha=.9;glowMaterial.alphaMode=B.Engine.ALPHA_ADD;
 const glow=B.MeshBuilder.CreateSphere(name+' burning nozzle',{diameter:.72,segments:12},scene);glow.parent=root;glow.position.x=-3.08;glow.material=glowMaterial;glow.renderingGroupId=2;glow.isPickable=false;glow.setEnabled(false);
 let payload=null,inert=null;
 root.updateMissile=p=>{
  const dead=p.kind==='missile-debris';plume.setEnabled(!dead&&p.burning===true);glow.setEnabled(!dead&&p.burning===true);glow.scaling.setAll(.93+.07*Math.sin((p.age||performance.now()/1000)*31));
  if(payload!==p.payload){payload=p.payload;band.diffuseColor=B.Color3.FromHexString(payload==='nuclear'?'#e9cf3e':payload==='emp'?'#9a71ed':'#dc9e35');}
  if(inert!==dead){inert=dead;hull.diffuseColor=B.Color3.FromHexString(dead?'#535c67':'#bac4cd');band.alpha=dead?.45:1;}
  const direction=p.forward||p.velocity;
  if(direction){const f=new B.Vector3(...direction);if(f.lengthSquared()>1e-12)root.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(B.Axis.X,f.normalize(),new B.Quaternion());}
 };
 root.onDisposeObservable.add(()=>materials.forEach(m=>m.dispose()));
 return root;
}
