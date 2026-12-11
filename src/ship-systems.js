import {STANDARD_GRAVITY} from './crew.js';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
// Deliberately simplified gameplay damage and atmosphere model, not physiology.
export function initializeSystems(ship){
 if(ship.damage)return ship.damage;
 for(const member of ship.crew||[])member.health??=100;
 return ship.damage={fusion:{state:'online',timer:0},compartments:[['bridge','Bridge',120],['habitat','Habitat',240],['engineering','Engineering',180]].map(([id,name,volume])=>({id,name,volume,pressure:100,breaches:[],isolated:false})),kits:4,airReserve:100,repairStatus:'Idle',systems:{cooling:100,power:100,structure:100,communications:100,attitude:100},heat:0,coolant:100,thrustLimit:1,structuralLimit:1,powerAvailable:100,nextBreachId:1,repairCompartment:null};
}
export function addBreach(ship,localPoint=[0,0,0],area=.02){
 const d=initializeSystems(ship),x=localPoint[0]||0;
 const c=d.compartments.find(c=>c.id===(x>32?'bridge':x< -10?'engineering':'habitat'));
 const point=localPoint.map(v=>Number(v)||0);
 let breach=c.breaches.find(b=>Math.hypot(...b.point.map((v,i)=>v-point[i]))<3);
 if(breach){breach.area=Math.max(breach.area,Math.max(.001,area));breach.progress=0;breach.sealed=false;}
 else {breach={id:`breach-${d.nextBreachId++}`,point,area:Math.max(.001,area),progress:0,sealed:false,kitCommitted:false};c.breaches.push(breach);}
 return breach;
}
export function damageSystem(ship,id,amount){const d=initializeSystems(ship);if(Object.hasOwn(d.systems,id))d.systems[id]=clamp(d.systems[id]-Math.max(0,Number(amount)||0));}
const conscious=m=>m&&m.health>0&&!(m.blackout>0)&&m.conscious!==false;
export function updateSystems(ship,dt,command={}){
 const d=initializeSystems(ship);dt=Math.max(0,Number(dt)||0);
 if(command.isolateCompartment&&d.lastIsolationCommand!==command.isolateCompartment){const c=d.compartments.find(c=>c.id===command.isolateCompartment);if(c)c.isolated=typeof command.isolationState==='boolean'?command.isolationState:!c.isolated;}d.lastIsolationCommand=command.isolateCompartment||null;
 if(command.repairCompartment&&d.compartments.some(c=>c.id===command.repairCompartment))d.repairCompartment=command.repairCompartment;
 // Open bulkheads equalize pressure; isolation prevents a puncture draining other rooms.
 const connected=d.compartments.filter(c=>!c.isolated);
 const equalize=rooms=>{const volume=rooms.reduce((n,c)=>n+c.volume,0);if(volume){const pressure=rooms.reduce((n,c)=>n+c.pressure*c.volume,0)/volume;for(const c of rooms)c.pressure=pressure;}};
 equalize(connected);
 for(const c of d.compartments){const area=c.breaches.filter(b=>!b.sealed).reduce((n,b)=>n+b.area,0);c.pressure*=Math.exp(-area*120*dt/c.volume);}
 equalize(connected);
 const engineer=(ship.crew||[]).find(m=>/engineer/i.test(m.name)),doctor=(ship.crew||[]).find(m=>/doctor/i.test(m.name));
 const room=d.compartments.find(c=>c.id===d.repairCompartment),breach=room?.breaches.find(b=>!b.sealed);
 d.repairStatus=breach?'Repair pending':'Idle';
 if(breach){
  if(!conscious(engineer))d.repairStatus='Paused: engineer unavailable';
  else if(Math.abs(ship.thrust||0)/STANDARD_GRAVITY>=2)d.repairStatus='Paused: acceleration must be below 2 g';
  else if(!breach.kitCommitted&&d.kits-d.compartments.flatMap(c=>c.breaches).filter(b=>b.kitCommitted&&!b.sealed).length<=0)d.repairStatus='Paused: no patch kits';
  else {breach.kitCommitted=true;breach.progress=Math.min(90,breach.progress+dt);d.repairStatus=`Patching ${room.name}: ${Math.floor(breach.progress)}/90 s`;if(breach.progress>=90){breach.sealed=true;d.kits=Math.max(0,d.kits-1);breach.kitCommitted=false;d.repairStatus='Patch complete';}}
 }
 // A sealed compartment can be refilled; one reserve unit supplies one volume unit at nominal pressure.
 for(const c of d.compartments){if(c.breaches.some(b=>!b.sealed))continue;if(!c.isolated&&connected.some(r=>r.breaches.some(b=>!b.sealed)))continue;const gain=Math.min(100-c.pressure,dt*2,d.airReserve*180/c.volume);c.pressure+=gain;d.airReserve=Math.max(0,d.airReserve-gain*c.volume/180);}
 for(const member of ship.crew||[]){member.health??=100;const c=d.compartments.find(c=>c.id===member.compartment)||d.compartments.find(c=>/engineer/i.test(member.name)?c.id==='engineering':/pilot|gunner/i.test(member.name)?c.id==='bridge':c.id==='habitat');if(c.pressure<25)member.health=clamp(member.health-(25-c.pressure)*.008*dt);else if(conscious(doctor)&&member.health>0)member.health=clamp(member.health+.12*dt);}
 if(d.chemical)d.chemical.fuel=Math.max(0,d.chemical.fuel-(100-d.chemical.health)*.0005*dt);
 const load=clamp((ship.thrust||0)/(12*STANDARD_GRAVITY),0,1);
 d.heat=clamp(d.heat+(load*9-(d.systems.cooling/100)*(d.coolant/100)*5)*dt);
 d.coolant=clamp(d.coolant-(100-d.systems.cooling)*.0008*dt);
 d.powerAvailable=clamp(d.systems.power*(1-Math.max(0,d.heat-65)*.01));
 d.structuralLimit=clamp(d.systems.structure/100,.05,1);
 d.thrustLimit=Math.min(d.powerAvailable/100,d.structuralLimit,clamp(1-(d.heat-65)/40,0,1));
}

