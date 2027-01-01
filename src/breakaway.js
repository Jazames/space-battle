import {add,sub,scale,unit,dot,cross,len} from './flight.js';
import {orbitalStep} from './orbital.js';

export const burnSeconds=8;
export const cutSeconds=1;
const sampleSeconds=5;

function at(ship,seconds){
 return add(ship.position,add(scale(ship.velocity,seconds),scale(ship.acceleration,.5*seconds*seconds)));
}

export function escapeFlight([ship,...fleet],mu){
 const right=unit(ship.velocity);
 const cat={...ship,acceleration:scale(right,ship.thrust)};
 // A successful course can still have ships ahead or abeam. Allow enough
 // time to pass even a pursuer burning full thrust parallel to White Cat.
 let duration=600;
 for(const hunter of fleet){
  const a=ship.thrust-hunter.thrust;
  const v=dot(sub(hunter.velocity,ship.velocity),right);
  const lead=dot(sub(hunter.position,ship.position),right);
  const t=(v+Math.sqrt(Math.max(0,v*v+2*a*(lead+6e6))))/a;
  duration=Math.max(duration,Math.ceil(t/60)*60);
 }
 const end=at(cat,duration);
 const tracks=[cat,...fleet.map(s=>{
  const coast=add(s.position,scale(s.velocity,duration));
  return {...s,acceleration:scale(unit(sub(end,coast)),s.thrust)};
 })];
 // View across the escape vector. Choose the plane with the most visible
 // spread so that a narrow band of ships doesn't collapse to a single dot.
 const transverse=v=>sub(v,scale(right,dot(v,right)));
 let up=unit(cross(right,Math.abs(right[1])<.9?[0,1,0]:[1,0,0]));
 let span=1;
 for(const hunter of tracks.slice(1)){
  const offset=transverse(sub(at(hunter,duration/2),at(cat,duration/2)));
  if(len(offset)>span){up=unit(offset);span=len(offset);}
 }
 // Integrate the burn once. The film shows projections of the same flight
 // that supplies the initial positions and velocities for the outage.
 const samples=[],ends=tracks.map(({position,velocity})=>({position,velocity}));
 for(let t=0;t<=duration;t++){
  if(t%sampleSeconds===0){
   const frame=new Float64Array(2*ends.length);
   ends.forEach(({position},i)=>{
    frame[i*2]=dot(position,right);
    frame[i*2+1]=-dot(position,up);
   });
   samples.push(frame);
  }
  if(t===duration)break;
  for(const [i,s] of ends.entries()){
   Object.assign(s,orbitalStep(s.position,s.velocity,1,mu,tracks[i].acceleration));
  }
 }
 return {film:{duration,samples},ends};
}

export function sampleFlight({samples,duration},seconds){
 const t=Math.max(0,Math.min(duration,seconds))/sampleSeconds;
 const k=Math.floor(t),a=samples[k],b=samples[k+1]??a;
 const value=i=>a[i]+(b[i]-a[i])*(t-k);
 const points=[];
 for(let i=0;i<a.length;i+=2)points.push([value(i),value(i+1)]);
 return points;
}
