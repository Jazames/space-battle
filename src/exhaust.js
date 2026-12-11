// Artistic engine exhaust: white-hot fusion core and orange turbulent tail.
export function createEnginePlume(scene,name,kind='fusion'){
 const B=globalThis.BABYLON,root=new B.TransformNode(name+' exhaust',scene);
 const material=new B.ShaderMaterial(name+' fire',scene,{
 vertexSource:`precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;uniform mat4 world;uniform vec3 cameraPosition;uniform float time;uniform float streamPhase;varying vec2 vUV;varying float viewFade;
#include<logDepthDeclaration>
void main(){vec3 axis=normalize((world*vec4(1.0,0.0,0.0,0.0)).xyz);vec3 view=normalize(cameraPosition-(world*vec4(position,1.0)).xyz);viewFade=smoothstep(0.01,0.15,1.0-abs(dot(axis,view)));vUV=uv;vec3 p=position;float t=1.0-uv.x;float turbulence=t*t*(sin(t*24.0-time*7.0+streamPhase)+.5*sin(t*51.0+time*11.0+streamPhase*1.7));p.y+=turbulence*18.0;p.z+=sin(t*33.0-time*9.0+streamPhase*.83)*t*t*14.0;gl_Position=worldViewProjection*vec4(p,1.0);
#include<logDepthVertex>
}`,
 fragmentSource:`precision highp float;varying vec2 vUV;varying float viewFade;uniform float time;uniform float fusion;
#include<logDepthDeclaration>
void main(){float t=1.0-vUV.x;float d=abs(vUV.y-.5 + .035*t*t*sin(t*80.0-time*13.0));float width=mix(.14+.12*t,.003+.22*t*t,fusion);float pulse=.85+.15*sin(t*100.0-time*18.0);float edge=exp(-d*d/(width*width))*pulse;float core=exp(-d*d/mix(.008+.006*t,.000025+.0004*t*t,fusion));float fade=(1.0-smoothstep(.65,1.0,t))*smoothstep(0.0,.025,vUV.x);vec3 hot=mix(vec3(1.0,.16,.015),vec3(1.0,.82,.36),core);hot=mix(hot,vec3(1.0,.98,.88),pow(core,3.0));vec3 blue=mix(vec3(.015,.18,1.0),vec3(.65,.92,1.0),core);gl_FragColor=vec4(mix(blue*2.2,hot,fusion),min(.95,(edge*.55+core*.65)*fade*mix(max(.4,viewFade),viewFade,fusion)));
#include<logDepthFragment>
}`
 },{attributes:['position','uv'],uniforms:['worldViewProjection','world','cameraPosition','time','fusion','streamPhase'],needAlphaBlending:true});
 material.onBindObservable.add(mesh=>{material.setVector3('cameraPosition',scene.activeCamera.position);material.setFloat('streamPhase',mesh?.metadata?.streamPhase||0);});
 // Match the logarithmic depth used by hulls and celestial bodies.
 material.useLogarithmicDepth=true;
 material.backFaceCulling=false;material.disableDepthWrite=true;material.alphaMode=B.Engine.ALPHA_ADD;material.setFloat('fusion',kind==='fusion'?1:0);
 const length=kind==='fusion'?370:45;
 const ribbons=[];for(let i=0;i<6;i++){const mesh=B.MeshBuilder.CreatePlane(name+' fire ribbon '+i,{width:length,height:kind==='fusion'?65:14,sideOrientation:B.Mesh.DOUBLESIDE},scene);const data=new B.VertexData();data.positions=[];data.indices=[];data.uvs=[];for(let j=0;j<=128;j++){const t=j/128;data.positions.push(-length*t,-32,0,-length*t,32,0);data.uvs.push(1-t,0,1-t,1);if(j<128){const k=j*2;data.indices.push(k,k+2,k+3,k,k+3,k+1);}}data.applyToMesh(mesh);mesh.parent=root;mesh.position.x=0;mesh.rotation.x=i*Math.PI/3;mesh.metadata={streamPhase:i*2.3999632297};ribbons.push(mesh);mesh.material=material;mesh.renderingGroupId=2;mesh.isPickable=false;}
 const token=scene.onBeforeRenderObservable.add(()=>material.setFloat('time',performance.now()/1000));
 root.setKind=kind=>{material.setFloat('fusion',kind==='fusion'?1:0);ribbons.forEach((mesh,i)=>mesh.setEnabled(kind==='fusion'||i<2));};root.setKind(kind);
 root.onDisposeObservable.add(()=>{scene.onBeforeRenderObservable.remove(token);material.dispose();});return root;
}

