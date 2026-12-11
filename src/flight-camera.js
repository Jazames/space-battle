import {shipRollDelta,rotateAround} from './camera-roll.js';
// Persistent orbit: steering never recenters the view. Banking rotates only the
// camera horizon, not its viewing direction, so a chosen target stays in view.
export function createFlightCamera(camera,controls,B){let previous=null;
 return {reset(){previous=null;controls.reset();},update(ship){
  if(!previous){const f=new B.Vector3(...ship.forward),up=new B.Vector3(...ship.up);camera.upVector=up;camera.setTarget(f.scale(110));camera.setPosition(f.scale(-490).add(up.scale(160)));}
  else{camera.getViewMatrix(true);const angle=shipRollDelta(previous,ship);if(Math.abs(angle)>1e-10){const position=camera.position.clone(),target=camera.target.clone(),axis=target.subtract(position).normalize().asArray();camera.upVector=new B.Vector3(...rotateAround(camera.upVector.asArray(),axis,angle));camera.setTarget(target);camera.setPosition(position);camera.rebuildAnglesAndRadius();}}
  previous={forward:[...ship.forward],up:[...ship.up]};camera.getViewMatrix(true);
 }};
}
