import {FRAGMENT_ANGLE,playerShot,MIN_DISPERSION} from './ballistics.js';
// Remote pilots submit controls, never state changes or diagnostic commands.
export function sanitizeCommand(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return {};
 const out={fire:input.fire===true,launch:input.launch===true};
 for(const key of ['throttle','yaw','pitch','roll'])if(Number.isFinite(input[key]))out[key]=Math.max(key==='throttle'?0:-1,Math.min(1,input[key]));
 for(const key of ['aimDirection','cameraForward','cameraUp','cameraRight']){const v=input[key];if(Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)){const n=Math.hypot(...v);if(n>1e-8&&Number.isFinite(n))out[key]=v.map(x=>x/n);}}
 if(Number.isFinite(input.aimRange)&&input.aimRange>0)out.aimRange=Math.min(1e12,input.aimRange);
 if(['player','enemy','guest2','guest3'].includes(input.targetId))out.targetId=input.targetId;
 const choices={controlFrame:['ship','camera'],driveMode:['fusion','chemical'],missile:['conventional','nuclear','emp'],sensorPriority:['missiles','selected','ships','debris'],repairCompartment:['bridge','habitat','engineering'],isolateCompartment:['bridge','habitat','engineering']};
 for(const [key,values] of Object.entries(choices))if(values.includes(input[key]))out[key]=input[key];
 if(typeof input.isolationState==='boolean')out.isolationState=input.isolationState;
 if(input.shot&&typeof input.shot==='object'){
  const maxDelay=playerShot(out.aimRange||0,MIN_DISPERSION).delay;
  out.shot={dispersion:FRAGMENT_ANGLE,delay:Number.isFinite(input.shot.delay)?Math.max(0,Math.min(maxDelay,input.shot.delay)):0};
  if(['fine','medium','large'].includes(input.shot.size))out.shot.size=input.shot.size;
 }
 return out;
}
