import {add,sub,scale,unit,dot,cross,len} from './flight.js';

// A cinematic continuation of the escape burn, in Sedna's frame. The
// interlude and the Act 2 checkpoint still use the original escape state.
export const burnSeconds=8;
export const cutSeconds=1;

function at(ship,seconds){
 return add(ship.position,add(scale(ship.velocity,seconds),scale(ship.acceleration,.5*seconds*seconds)));
}

export function escapeFlight([ship,...fleet]){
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
 const project=p=>[dot(p,right),-dot(p,up)];
 const paths=tracks.map(s=>({
  position:project(s.position),velocity:project(s.velocity),acceleration:project(s.acceleration)
 }));
 return {duration,paths,at:(t)=>paths.map(s=>at(s,t))};
}
