// Keep random access for multiplayer replay. The host and guest may
// generate different subsets of a shot at different times.
export const SHOT_VERSION=2;
const goldenAngle=Math.PI*(3-Math.sqrt(5));
function random(seed,index){let x=(seed+Math.imul(index+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);return ((x^(x>>>15))>>>0)/4294967296;}
// A sunflower spiral gives each fragment an equal-area annulus. Rotate
// the pattern per shot, then jitter by at most 8% of one radial spacing.
export function diskPoint(count,index,seed){
 const angle=index*goldenAngle+2*Math.PI*random(seed,0);
 const radius=Math.sqrt((index+.25)/count);
 const offset=.08*Math.sqrt(random(seed,2*index+1)/count);
 const direction=2*Math.PI*random(seed,2*index+2);
 const x=radius*Math.cos(angle)+offset*Math.cos(direction);
 const y=radius*Math.sin(angle)+offset*Math.sin(direction);
 const bound=Math.max(1,Math.hypot(x,y));
 return [x/bound,y/bound];
}
export function fragmentVelocity(p,index){
 const d=p.velocity.map((v,i)=>v-p.launchVelocity[i]),speed=Math.hypot(...d),f=d.map(v=>v/(speed||1)),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 let right=cross(f,ref),n=Math.hypot(...right)||1;right=right.map(v=>v/n);const up=cross(right,f);
 const [x,y]=diskPoint(p.fragmentCount??p.count,index,p.seed),r=speed*Math.tan(p.dispersion);
 return p.velocity.map((v,i)=>v+(right[i]*x+up[i]*y)*r);
}
