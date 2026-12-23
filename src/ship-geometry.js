import {add,scale,cross} from './flight.js';
// Fixed flight coordinates for the swivel variant, shared with the worker.
export const FOUNDRY={length:160,scale:160/71.35,center:7.23,station:32.5,radius:17.95+3.05,tip:12.7};
// Legacy calibration for the internal damage volumes.
export const WHITE_CAT_MODEL_SCALE=5.882395025696285,WHITE_CAT_CENTER_Y=2.582402896789535;
const modelScale=WHITE_CAT_MODEL_SCALE,centerY=WHITE_CAT_CENTER_Y;
export function configureShipGeometry(s,c){if(Math.abs(s-modelScale)>1e-6||Math.abs(c-centerY)>1e-6)throw Error('White Cat geometry differs from shared physics constants');}
// Fleet GLB placements in export order. Convert the authored axial
// station, radial offset and rotation to the ship's flight coordinates once.
// Use the runtime hull bounds at animation frame zero, as in loadWhiteCatAssets.
function layout(center,scale,size,placements){
 return placements.map(([station,offset,angle])=>({
  x:(station-center)*scale,r:(FOUNDRY.radius-offset)*size*scale,
  tip:FOUNDRY.tip*size*scale,zero:(180-angle)*Math.PI/180
 }));
}
export const mountLayouts={
 'Ice-Tow':layout(52.945,1.511001992,.96,[[98,9.7925,-41]]),
 'Tuf-Voyaging':layout(39.51965057,2.024565598,.87,[[49,8.298965,0]]),
 Sweaty:layout(39.51965057,2.024565598,.87,[[49,8.298965,0]]),
 'Fast-Burn-Liner':layout(41.99375343,1.905385695,.9,[[79.6,7.03,0],[79.6,7.03,180]]),
 'Heian-Maru':layout(63.00537565,1.269949632,1.19,[[117,5.55773,-11],[14,5.30563,169]]),
 Lonestar:layout(60.11491066,1.330946725,1,[[34.8,6.37,169],[59.4,6.37,-64],[84,6.37,-9]])
};
export function gunMountLocal(s,index=s.activeGun??0){
 const mount=mountLayouts[s.model]?.[index];
 if(mount){
  const a=mount.zero+(s.guns?.[index]?.gunAzimuth??s.gunAzimuth??0);
  return [mount.x,Math.cos(a)*mount.r,-Math.sin(a)*mount.r];
 }
 const a=s.gunAzimuth||0,r=FOUNDRY.radius*FOUNDRY.scale;
 return [(FOUNDRY.station-FOUNDRY.center)*FOUNDRY.scale,Math.cos(a)*r,-Math.sin(a)*r];
}
export function muzzlePosition(s,index=s.activeGun??0){
 const [x,y,z]=gunMountLocal(s,index),offset=modelOffsetWorld(s);
 const mount=add(scale(s.forward,x),add(scale(s.up,y),scale(cross(s.forward,s.up),z)));
 return add(s.position.map((v,i)=>v-offset[i]),add(mount,scale(s.guns?.[index]?.gunDirection??s.gunDirection,mountLayouts[s.model]?.[index]?.tip??FOUNDRY.tip*FOUNDRY.scale)));
}

export function modelOffsetWorld(s){const c=s.centerOfMass||[0,0,0];return add(scale(s.forward,c[0]),add(scale(s.up,c[1]),scale(cross(s.forward,s.up),c[2])));}
