import {PLANET_CATALOG} from './planet-catalog.js';
import {MOON_CATALOG} from './moon-catalog.js';
export const MODEL_CATALOG=[...PLANET_CATALOG,...MOON_CATALOG];
export const MODEL_BY_ID=Object.fromEntries(MODEL_CATALOG.map(body=>[body.id,body]));

// Art-directed crater relief for two bodies without a usable bundled map.
// These are reproducible visual approximations, not geolocated surface data.
function sculptApproximateMoon(B,mesh,id,radius){
 let seed=id==='Hyperion'?7181:8309;
 const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 const craters=Array.from({length:id==='Hyperion'?80:38},()=>{
  const z=2*random()-1,angle=random()*2*Math.PI,r=Math.sqrt(1-z*z);
  return {axis:[r*Math.cos(angle),z,r*Math.sin(angle)],width:.07+random()*.16,depth:.025+random()*.04};
 });
 const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),normals=[],colors=[];
 for(let i=0;i<positions.length;i+=3){
  const magnitude=Math.hypot(positions[i],positions[i+1],positions[i+2]);
  const n=[positions[i]/magnitude,positions[i+1]/magnitude,positions[i+2]/magnitude];
  let relief=0;
  for(const crater of craters){
   const chord=Math.sqrt(Math.max(0,2-2*n.reduce((sum,v,j)=>sum+v*crater.axis[j],0)))/crater.width;
   if(chord<1)relief-=crater.depth*(1-chord*chord)**2;
   else if(chord<1.25)relief+=.006*Math.sin((chord-1)/.25*Math.PI);
  }
  const rough=.008*Math.sin(n[0]*17+n[2]*11)*Math.sin(n[1]*19-n[2]*7);
  const factor=Math.max(.72,1+relief+rough);
  for(let j=0;j<3;j++)positions[i+j]=n[j]*radius*factor;
  const shade=Math.max(.5,Math.min(1,.9+relief*3));colors.push(shade,shade,shade,1);
 }
 B.VertexData.ComputeNormals(positions,mesh.getIndices(),normals);
 mesh.setVerticesData(B.VertexBuffer.PositionKind,positions);
 mesh.setVerticesData(B.VertexBuffer.NormalKind,normals);
 mesh.setVerticesData(B.VertexBuffer.ColorKind,colors);
}

// Reusable imagery-backed visual models. These are not terrain/collision meshes.
export function createBodyModel(scene,data,{radius=100,detail=true,includeRings=true}={}){
 const B=globalThis.BABYLON,root=new B.TransformNode(data.id+' visual model',scene),resources=[];
 const material=new B.StandardMaterial(data.id+' surface',scene);resources.push(material);
 material.useLogarithmicDepth=true;material.specularColor=new B.Color3(.025,.025,.025);material.diffuseColor=B.Color3.FromHexString(data.color||'#adb1b6');
 const mesh=B.MeshBuilder.CreateSphere(data.name,{diameter:radius*2,segments:detail?64:12},scene);mesh.parent=root;mesh.material=material;
 if(detail&&data.proceduralRelief)sculptApproximateMoon(B,mesh,data.id,radius);
 if(data.axesKm){const reference=data.radiusKm;mesh.scaling.set(data.axesKm[0]/reference,data.axesKm[1]/reference,data.axesKm[2]/reference);}
 else mesh.scaling.y=1-(data.flattening||0);
 const texture=(url)=>{const value=new B.Texture(url,scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE);resources.push(value);value.anisotropicFilteringLevel=4;return value;};
 if(detail&&data.texture){material.diffuseTexture=texture(data.texture);material.diffuseColor=B.Color3.White();}
 // Approximate limb glow and cloud envelope, not atmospheric radiative transfer.
 if(detail&&['Earth','Venus','Jupiter','Saturn','Uranus','Neptune','Titan'].includes(data.id)){
  const air=B.MeshBuilder.CreateSphere(data.id+' atmosphere',{diameter:radius*2.025,segments:48},scene);air.parent=root;air.scaling.copyFrom(mesh.scaling);
  const am=new B.StandardMaterial(data.id+' limb',scene);resources.push(am);am.useLogarithmicDepth=true;am.emissiveColor=B.Color3.FromHexString(data.id==='Titan'?'#b7863d':data.id==='Venus'?'#b7a275':'#427da5');am.disableLighting=true;am.alpha=.12;am.backFaceCulling=true;am.opacityFresnelParameters=new B.FresnelParameters();am.opacityFresnelParameters.leftColor=B.Color3.White();am.opacityFresnelParameters.rightColor=B.Color3.Black();am.opacityFresnelParameters.power=3;air.material=am;
 }
 if(detail&&data.cloudTexture){
  const clouds=B.MeshBuilder.CreateSphere(data.id+' cloud layer',{diameter:radius*2.008,segments:48},scene);clouds.parent=root;clouds.scaling.copyFrom(mesh.scaling);
  const cm=new B.StandardMaterial(data.id+' clouds',scene);resources.push(cm);cm.useLogarithmicDepth=true;cm.diffuseTexture=texture(data.cloudTexture);cm.opacityTexture=cm.diffuseTexture;cm.opacityTexture.getAlphaFromRGB=true;cm.alpha=.75;cm.specularColor=B.Color3.Black();clouds.material=cm;
 }
 let extent=radius*Math.max(1,...(data.axesKm||[]).map(v=>v/data.radiusKm));
 if(detail&&includeRings&&data.id==='Saturn'){
  const inner=radius*(data.ringInnerRadiusKm||74500)/data.radiusKm,outer=radius*(data.ringOuterRadiusKm||140220)/data.radiusKm;extent=outer;
  const paths=[inner,outer].map(r=>Array.from({length:193},(_,i)=>new B.Vector3(Math.cos(i/192*Math.PI*2)*r,0,Math.sin(i/192*Math.PI*2)*r)));
  const rings=B.MeshBuilder.CreateRibbon('Saturn main rings',{pathArray:paths,sideOrientation:B.Mesh.DOUBLESIDE},scene);rings.parent=root;
  const uvs=rings.getVerticesData(B.VertexBuffer.UVKind);for(let vertex=0;vertex<uvs.length/2;vertex++){const local=vertex%(2*193);uvs[vertex*2]=Math.floor(local/193);uvs[vertex*2+1]=(local%193)/192;}rings.setVerticesData(B.VertexBuffer.UVKind,uvs);
  const rm=new B.StandardMaterial('Saturn radial bands',scene);resources.push(rm);rm.useLogarithmicDepth=true;rm.backFaceCulling=false;rm.specularColor=B.Color3.Black();rm.diffuseColor=new B.Color3(.75,.7,.57);rm.alpha=.8;
  // Ribbon UV maps one dimension radially and the other around the circumference.
  if(data.ringTexture){rm.diffuseTexture=texture(data.ringTexture);rm.diffuseTexture.hasAlpha=true;rm.useAlphaFromDiffuseTexture=true;rm.diffuseColor=B.Color3.White();}
  rings.material=rm;
 }
 return {root,mesh,material,extent,dispose(){root.dispose();for(const resource of resources)resource.dispose();}};
}
