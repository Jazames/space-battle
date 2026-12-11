const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function rotateAround(v,axis,angle){const c=Math.cos(angle),s=Math.sin(angle),d=dot(v,axis),x=cross(axis,v);return v.map((n,i)=>n*c+x[i]*s+axis[i]*d*(1-c));}
export function shipRollDelta(previous,current){if(!previous)return 0;const axis=cross(previous.forward,current.forward),sin=Math.hypot(...axis),cos=Math.max(-1,Math.min(1,dot(previous.forward,current.forward)));let transported=previous.up;
 if(sin>1e-8)transported=rotateAround(transported,axis.map(v=>v/sin),Math.atan2(sin,cos));
 else if(cos<0)return 0;
 return Math.atan2(dot(cross(transported,current.up),current.forward),dot(transported,current.up));
}
export function followShipRoll(camera,previous,current,B){const angle=shipRollDelta(previous,current);if(Math.abs(angle)<1e-10)return;
 const position=rotateAround(camera.position.asArray(),current.forward,angle),target=rotateAround(camera.target.asArray(),current.forward,angle),up=rotateAround(camera.upVector.asArray(),current.forward,angle);
 camera.upVector=new B.Vector3(...up);camera.setTarget(new B.Vector3(...target));camera.setPosition(new B.Vector3(...position));
}
