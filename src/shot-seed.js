// Version 1: counter-based integer mixing gives each shard an independent,
// reproducible pair of samples without advancing through all earlier shards.
export const SHOT_VERSION=1;
function random(seed,index){let x=(seed+Math.imul(index+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);return ((x^(x>>>15))>>>0)/4294967296;}
export function fragmentVelocity(p,index){
 const d=p.velocity.map((v,i)=>v-p.launchVelocity[i]),speed=Math.hypot(...d),f=d.map(v=>v/(speed||1)),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 let right=cross(f,ref),n=Math.hypot(...right)||1;right=right.map(v=>v/n);const up=cross(right,f);
 const a=random(p.seed,index*2)*Math.PI*2,r=Math.sqrt(random(p.seed,index*2+1))*speed*Math.tan(p.dispersion);
 return p.velocity.map((v,i)=>v+(right[i]*Math.cos(a)+up[i]*Math.sin(a))*r);
}
