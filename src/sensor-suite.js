import {CARGO_RADIUS as R} from './ship-mass.js';
import {sub,len,dot,unit,cross} from './flight.js';
const TYPES=[
 ['visible-wide',120,1,.08,24,false,2e9],['visible-8x',100,8,.2,8,false,2e9],
 ['near-ir',100,2,.12,16,false,2e9],['mid-ir',100,3,.2,12,false,2e9],['far-ir',110,2,.35,12,false,2e9],
 ['uv',100,2,.3,8,false,2e9],['radio',150,1,.5,24,false,2e9],['microwave',120,2,.3,16,false,2e9],
 ['radar',150,1,.2,16,true,2e9],['lidar',100,4,.1,6,true,2e5],['x-ray',130,1,.6,8,false,2e9],['gamma',150,1,1,8,false,2e9],['triangulation',150,1,.2,24,true,2e9]
];
export function initializeSensors(ship){
 if(ship.sensorSuite)return ship.sensorSuite;
 const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 const positions=[[80,0,0],[-77,8,0],[45,R,0],[45,-R,0],[45,0,R],[45,0,-R]];
 ship.sensorSuite={clusters:axes.map((direction,i)=>({id:`cluster-${i}`,name:['Forward','Aft','Dorsal','Ventral','Starboard','Port'][i],position:positions[i],direction,instruments:TYPES.map(([band,fov,magnification,cadence,capacity,ranging,maxRange])=>({id:`${i}-${band}`,name:band,band,health:100,pointing:[...direction],fov,magnification,cadence,capacity,ranging,maxRange,lastSample:-1e9}))})),priority:['incoming','contact','survey'],capacity:axes.length*TYPES.reduce((total,type)=>total+type[4],0),activeTracks:0};
 ship.sensors??=100;return ship.sensorSuite;
}
export function sensorOperatingQuality(ship,instrument,blackout=ship.sensorBlackout){return blackout>0||ship.sensors<=0?0:Math.max(0,instrument.health)/100*(ship.damage?.powerAvailable??100)/100*(ship.damage?.systems.communications??100)/100;}
export function damageSensors(ship,localHit,energy){
 const suite=initializeSensors(ship);for(const c of suite.clusters){const distance=len(sub(c.position,localHit));if(distance>18)continue;for(const [index,i] of c.instruments.entries()){const angle=index*2.39996;const spread=2*Math.sin(angle)*localHit[1]/Math.max(1,len(localHit))+2*Math.cos(angle)*localHit[2]/Math.max(1,len(localHit));i.health=Math.max(0,i.health-Math.max(0,energy)*4*Math.max(0,1-(distance+spread)/18));}}
 const summary=sensorSummary(ship);ship.sensors=summary.health;suite.capacity=summary.capacity;return ship.sensors;
}
export function sensorSummary(ship){
 const instruments=initializeSensors(ship).clusters.flatMap(c=>c.instruments),live=instruments.filter(i=>i.health>0);
 return {health:instruments.reduce((n,i)=>n+i.health,0)/instruments.length,operational:live.length,total:instruments.length,ranging:live.filter(i=>i.ranging).length,bands:[...new Set(live.map(i=>i.band))],capacity:live.reduce((n,i)=>n+Math.floor(i.capacity*sensorOperatingQuality(ship,i)),0)};
}
// Spectral availability is evaluated only from the retarded observation supplied by the caller.
export const fusionBurn=signature=>signature.driveMode==='fusion'&&signature.thrust>0;
export function sensorSignal(band,signature={}){
 const hot=(signature.thrust||0)>0,fusion=hot&&signature.driveMode!=='chemical',emitting=!!signature.emitting;
 if(band==='lidar')return 1;
 if(fusion)return 1;
 if(band==='triangulation')return signature.railgunEmitting?1:0;
 if(band==='x-ray'||band==='gamma')return signature.explosion?1:0;
 if(band==='uv')return 0;
 if(band==='radio'||band==='microwave')return (signature.railgunEmitting||(emitting&&signature.driveMode!=='chemical'))?1:0;
 if(band==='near-ir')return hot?1:.35;
 if(band==='mid-ir'||band==='far-ir')return hot?1:Math.min(1,.65+(signature.heat||0)*.0035);
 return 1;
}
export function sensorCoverage(ship,position,signature={},eligible=null){
 const x=position[0]-ship.position[0],y=position[1]-ship.position[1],z=position[2]-ship.position[2],distance=Math.hypot(x,y,z),inv=1/(distance||1),f=ship.forward||[1,0,0],u=ship.up||[0,1,0];
 const rx=f[1]*u[2]-f[2]*u[1],ry=f[2]*u[0]-f[0]*u[2],rz=f[0]*u[1]-f[1]*u[0],ri=1/(Math.hypot(rx,ry,rz)||1);
 const lx=(x*f[0]+y*f[1]+z*f[2])*inv,ly=(x*u[0]+y*u[1]+z*u[2])*inv,lz=(x*rx+y*ry+z*rz)*inv*ri;
 const suite=initializeSensors(ship),instruments=[];let quality=0,ranging=false,capacity=0,angularError=1;
 const power=(ship.sensorBlackout>0||ship.sensors<=0)?0:(ship.damage?.powerAvailable??100)/100*(ship.damage?.systems.communications??100)/100;
 if(power<=0)return {instruments,quality,ranging,capacity,angularError};
 const beacon=fusionBurn(signature);
 for(const i of eligible||suite.clusters.flatMap(c=>c.instruments)){
  if(i.health<=0)continue;
  if(!beacon){
   if(distance>i.maxRange)continue;
   i.fovCos??=Math.cos(i.fov*Math.PI/360);
   if(lx*i.pointing[0]+ly*i.pointing[1]+lz*i.pointing[2]<i.fovCos)continue;
  }
  const gain=i.health/100*power,signal=sensorSignal(i.band,signature);
  if(signal<=0)continue;
  instruments.push(i);quality=Math.max(quality,gain*signal);ranging ||= i.ranging;
  capacity+=Math.floor(i.capacity*gain);
  angularError=Math.min(angularError,.0002/(i.magnification*Math.max(.05,gain)));
 }
 // Even a damaged receiver with less than one normal channel can follow the plume.
 if(beacon&&quality>0)capacity=Math.max(1,capacity);
 return {instruments,quality,ranging,capacity,angularError};
}
