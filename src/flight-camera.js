// Initialize once per ship. The orbit is inertial, including during rolls.
export function createFlightCamera(camera,controls,B){
 let initialized=false;
 return {
  reset(){initialized=false;controls.reset();},
  update(ship){
   if(!initialized){
    const f=new B.Vector3(...ship.forward),up=new B.Vector3(...ship.up);
    camera.upVector=up;
    camera.setTarget(B.Vector3.Zero());
    camera.setPosition(f.scale(-490).add(up.scale(160)));
    initialized=true;
   }
   camera.getViewMatrix(true);
  }
 };
}
