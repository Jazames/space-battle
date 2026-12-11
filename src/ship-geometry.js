import {add,scale,cross} from './flight.js';
// Fixed flight coordinates for the swivel variant, shared with the worker.
export const FOUNDRY={length:160,scale:160/71.35,center:7.23,station:32.5,radius:17.95+3.05,tip:12.7};
// Legacy calibration for the internal damage volumes.
export const WHITE_CAT_MODEL_SCALE=5.882395025696285,WHITE_CAT_CENTER_Y=2.582402896789535;
const modelScale=WHITE_CAT_MODEL_SCALE,centerY=WHITE_CAT_CENTER_Y;
export function configureShipGeometry(s,c){if(Math.abs(s-modelScale)>1e-6||Math.abs(c-centerY)>1e-6)throw Error('White Cat geometry differs from shared physics constants');}
export function gunMountLocal(s){
 const a=s.gunAzimuth||0,r=FOUNDRY.radius*FOUNDRY.scale;
 return [(FOUNDRY.station-FOUNDRY.center)*FOUNDRY.scale,Math.cos(a)*r,-Math.sin(a)*r];
}
export function muzzlePosition(s){
 const [x,y,z]=gunMountLocal(s),offset=modelOffsetWorld(s);
 const mount=add(scale(s.forward,x),add(scale(s.up,y),scale(cross(s.forward,s.up),z)));
 return add(s.position.map((v,i)=>v-offset[i]),add(mount,scale(s.gunDirection,FOUNDRY.tip*FOUNDRY.scale)));
}

export function modelOffsetWorld(s){const c=s.centerOfMass||[0,0,0];return add(scale(s.forward,c[0]),add(scale(s.up,c[1]),scale(cross(s.forward,s.up),c[2])));}
