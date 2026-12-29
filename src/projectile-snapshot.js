// This format only crosses the local worker boundary. Keep full precision
// for orbital coordinates, and copy only information the viewer can see.
function contact(p,viewer){
 return {id:p.id,shotId:p.shotId,kind:p.kind,payload:p.payload,owner:p.owner,
  ...(p.kind==='missile'&&p.owner===viewer?{targetId:p.targetId}:{}),
  forward:p.forward,burning:p.burning,burnRemaining:p.burnRemaining,guidance:p.guidance,
  position:[...p.position],velocity:[...p.velocity],estimated:!!p.estimated,observationTime:p.observationTime};
}

const stride=12;
export function projectileSnapshot(visible,incoming,viewer,pack){
 if(!pack)return {projectiles:visible.map(p=>contact(p,viewer)),incoming};
 const projectiles=[],owners=[],ownerIds=new Map();
 // Each rail entry has its original list index, ID, shot ID, signed owner
 // (negative for fragments), observation time, estimate flag and two vectors.
 // Missiles keep their normal records and payload-specific guidance fields.
 const rail=new Float64Array(visible.length*stride);
 let count=0;
 for(let i=0;i<visible.length;i++){
  const p=visible[i];
  if((p.kind!=='fragment'&&p.kind!=='round')||!Number.isSafeInteger(p.id)){
   projectiles.push(contact(p,viewer));
   continue;
  }
  if(!ownerIds.has(p.owner))ownerIds.set(p.owner,owners.push(p.owner));
  const j=count++*stride;
  rail[j]=i;rail[j+1]=p.id;rail[j+2]=p.shotId??NaN;
  rail[j+3]=ownerIds.get(p.owner)*(p.kind==='fragment'?-1:1);
  rail[j+4]=p.observationTime??NaN;rail[j+5]=p.estimated?1:0;
  for(let k=0;k<3;k++){
   rail[j+6+k]=p.position[k];
   rail[j+9+k]=p.velocity[k];
  }
 }
 if(!count)return {projectiles,incoming};
 const threats=new Float64Array(incoming.length*4);
 for(let i=0;i<incoming.length;i++){
  const p=incoming[i],j=i*4;
  threats[j]=p.id;threats[j+1]=p.shotId??NaN;
  threats[j+2]=p.eta;threats[j+3]=p.closestApproach;
 }
 return {projectiles,packed:{owners,rail:rail.subarray(0,count*stride),threats}};
}

export function restoreProjectiles(view){
 if(!view?.packed)return view;
 const {owners,rail,threats}=view.packed;
 const result=new Array(view.projectiles.length+rail.length/stride);
 for(let j=0;j<rail.length;j+=stride){
  const owner=rail[j+3];
  result[rail[j]]={
   id:rail[j+1],shotId:Number.isNaN(rail[j+2])?undefined:rail[j+2],
   kind:owner<0?'fragment':'round',payload:undefined,owner:owners[Math.abs(owner)-1],
   forward:undefined,burning:undefined,burnRemaining:undefined,guidance:undefined,
   position:[rail[j+6],rail[j+7],rail[j+8]],velocity:[rail[j+9],rail[j+10],rail[j+11]],
   estimated:!!rail[j+5],observationTime:Number.isNaN(rail[j+4])?undefined:rail[j+4]
  };
 }
 for(let i=0,k=0;i<result.length;i++)if(!result[i])result[i]=view.projectiles[k++];
 view.projectiles=result;
 view.incoming=[];
 for(let j=0;j<threats.length;j+=4){
  view.incoming.push({id:threats[j],shotId:Number.isNaN(threats[j+1])?undefined:threats[j+1],
   eta:threats[j+2],closestApproach:threats[j+3],predicted:true});
 }
 delete view.packed;
 return view;
}

function views(message){
 return [message.own,message.guest,...Object.values(message.guests??{})];
}
export function transferBuffers(message){
 const buffers=[];
 for(const view of views(message))if(view?.packed){
  buffers.push(view.packed.rail.buffer,view.packed.threats.buffer);
 }
 return buffers;
}
export function restoreViews(message){
 for(const view of views(message))restoreProjectiles(view);
 return message;
}
