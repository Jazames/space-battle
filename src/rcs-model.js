import {RCS_LAYOUT} from './rcs-layout.js';
const B=globalThis.BABYLON;
export function createRCSPlumes(scene,parent){
 const material=new B.StandardMaterial('Cold gas vapor',scene);material.useLogarithmicDepth=true;material.emissiveColor=new B.Color3(.65,.85,1);material.disableLighting=true;material.alpha=.42;material.disableDepthWrite=true;material.alphaMode=B.Engine.ALPHA_ADD;
 const jets=RCS_LAYOUT.map(t=>{const mesh=B.MeshBuilder.CreateCylinder(t.id+' cold gas',{height:1,diameterTop:.05,diameterBottom:.7,tessellation:8},scene);mesh.parent=parent;mesh.material=material;mesh.renderingGroupId=2;mesh.isPickable=false;mesh.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(new B.Vector3(0,-1,0),new B.Vector3(...t.direction.map(v=>-v)),new B.Quaternion());mesh.setEnabled(false);return {mesh,t};});
 return {update(rcs,time){for(const {mesh,t} of jets){const jet=rcs?.thrusters.find(j=>j.id===t.id),level=jet?.health>0?jet.firing:0;mesh.setEnabled(level>.005);if(level>.005){const length=2+6*Math.sqrt(level)*(1+.08*Math.sin(time*39+Number(t.id.slice(4))));mesh.scaling.y=length;mesh.position.set(...t.position.map((v,i)=>v-t.direction[i]*length/2));mesh.visibility=Math.min(1,.25+level);}}}};
}
