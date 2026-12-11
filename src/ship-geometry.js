import {add,scale,cross} from './flight.js';
export const GUN_FORWARD_OFFSET=4;
export const WHITE_CAT_MODEL_SCALE=5.882395025696285,WHITE_CAT_CENTER_Y=2.582402896789535;
const modelScale=WHITE_CAT_MODEL_SCALE,centerY=WHITE_CAT_CENTER_Y;
export function configureShipGeometry(s,c){if(Math.abs(s-modelScale)>1e-6||Math.abs(c-centerY)>1e-6)throw Error('White Cat geometry differs from shared physics constants');}
export function gunMountLocal(s){const a=s.gunAzimuth||0;return [(11.9+GUN_FORWARD_OFFSET-centerY)*modelScale,Math.cos(a)*10.56*modelScale,-Math.sin(a)*10.56*modelScale];}
export function muzzlePosition(s){const a=s.gunAzimuth,r=10.56*modelScale,axial=(11.9+GUN_FORWARD_OFFSET-centerY)*modelScale,offset=modelOffsetWorld(s);return add(s.position.map((v,i)=>v-offset[i]),add(scale(s.forward,axial),add(scale(s.up,r*Math.cos(a)),add(scale(cross(s.up,s.forward),r*Math.sin(a)),scale(s.gunDirection,4.712*modelScale)))));}


export function modelOffsetWorld(s){const c=s.centerOfMass||[0,0,0];return add(scale(s.forward,c[0]),add(scale(s.up,c[1]),scale(cross(s.forward,s.up),c[2])));}
