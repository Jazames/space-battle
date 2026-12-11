// Camera-relative analytic sphere shadows; uniforms are normalized by body radius.
// This keeps eclipse arithmetic away from heliocentric GPU coordinate magnitudes.
export function attachSphereShadows(material){
 const B=globalThis.BABYLON;
 class SphereShadows extends B.MaterialPluginBase {
  constructor(){super(material,'SphereShadows',200,{},true);this.state=null;this._enable(true);}
  getClassName(){return 'SphereShadows';}
  getUniforms(){return {ubo:[{name:'eclipseCenter',size:4,type:'vec4'},{name:'eclipseSun',size:4,type:'vec4'},...[0,1,2,3].map(i=>({name:'eclipseOcc'+i,size:4,type:'vec4'}))],fragment:'uniform vec4 eclipseCenter;\nuniform vec4 eclipseSun;\nuniform vec4 eclipseOcc0;\nuniform vec4 eclipseOcc1;\nuniform vec4 eclipseOcc2;\nuniform vec4 eclipseOcc3;'};}
  bindForSubMesh(buffer){const s=this.state;if(!s)return;buffer.updateFloat4('eclipseCenter',...s.center);buffer.updateFloat4('eclipseSun',...s.sun);for(let i=0;i<4;i++)buffer.updateFloat4('eclipseOcc'+i,...(s.occluders[i]||[0,0,0,0]));}
  getCustomCode(stage){if(stage!=='fragment')return null;return {
   CUSTOM_FRAGMENT_DEFINITIONS:`
float eclipseFraction(vec3 point,vec4 sphere){
 if(sphere.w<=0.0)return 1.0;
 vec3 toSun=eclipseSun.xyz-point,toOcc=sphere.xyz-point;
 float sd=length(toSun),od=length(toOcc);
 if(od<=sphere.w||od>=sd||dot(toSun,toOcc)<=0.0)return 1.0;
 float r=asin(clamp(eclipseSun.w/sd,0.0,1.0)),R=asin(clamp(sphere.w/od,0.0,1.0));
 float d=acos(clamp(dot(toSun/sd,toOcc/od),-1.0,1.0));
 if(d>=r+R)return 1.0;
 if(d<=abs(R-r))return R>=r?0.0:1.0-R*R/(r*r);
 float area=r*r*acos(clamp((d*d+r*r-R*R)/(2.0*d*r),-1.0,1.0))+R*R*acos(clamp((d*d+R*R-r*r)/(2.0*d*R),-1.0,1.0))-.5*sqrt(max(0.0,(-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R)));
 return clamp(1.0-area/(3.14159265359*r*r),0.0,1.0);
}`,
   CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
vec3 eclipsePoint=(vPositionW-eclipseCenter.xyz)/eclipseCenter.w;
float eclipseAmount=min(min(eclipseFraction(eclipsePoint,eclipseOcc0),eclipseFraction(eclipsePoint,eclipseOcc1)),min(eclipseFraction(eclipsePoint,eclipseOcc2),eclipseFraction(eclipsePoint,eclipseOcc3)));
baseColor.rgb*=0.015+0.985*eclipseAmount;
`};}
 }
 return new SphereShadows();
}
export function shadowUniforms(body,bodies,proxyPosition,scale){
 const normalize=b=>[...b.position.map((v,i)=>(v-body.position[i])/body.radius),b.radius/body.radius];
 const sun=bodies.find(b=>b.id==='Sun');
 // Keep only bodies whose silhouettes can overlap the Sun from some point
 // on the target sphere. Inflating both disks by the target radius gives a
 // conservative parallax bound, so off-axis large planets cannot consume
 // the four available eclipse slots. Multiple overlaps still use minimum
 // visibility rather than a union of silhouettes.
 const solar=sun.position.map((v,i)=>v-body.position[i]),sd=Math.hypot(...solar);
 const candidates=bodies.filter(b=>{
  if(b.id==='Sun'||b.id===body.id)return false;
  const offset=b.position.map((v,i)=>v-body.position[i]),distance=Math.hypot(...offset);
  if(distance>sd+body.radius+b.radius)return false;
  if(distance<=body.radius+b.radius)return true;
  const separation=Math.acos(Math.max(-1,Math.min(1,offset.reduce((sum,v,i)=>sum+v*solar[i],0)/(distance*sd))));
  return separation<=Math.asin(Math.min(1,(b.radius+body.radius)/distance))+Math.asin(Math.min(1,(sun.radius+body.radius)/sd));
 }).sort((a,b)=>Math.hypot(...a.position.map((v,i)=>v-body.position[i]))/a.radius-Math.hypot(...b.position.map((v,i)=>v-body.position[i]))/b.radius);
 return {center:[proxyPosition.x,proxyPosition.y,proxyPosition.z,body.radius*scale],sun:normalize(sun),occluders:candidates.slice(0,4).map(normalize)};
}
