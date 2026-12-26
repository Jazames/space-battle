export const STANDARD_GRAVITY=9.80665;
export const MAX_FUSION_ACCELERATION=12*STANDARD_GRAVITY;
export function createCrew(){return [['Pilot',6],['Gunner',5.6],['Engineer',5],['Ship’s doctor',4.4]].map(([name,toleranceG])=>({name,toleranceG,strain:0,blackout:0,unconsciousSeconds:0,health:100}));}
// Gameplay exposure model, not a physiological prediction.
export function updateCrew(ship,dt){const g=ship.thrust/STANDARD_GRAVITY;let pilotFainted=false;
 for(const member of ship.crew){
  if(member.health<=0)continue;
  const wasOut=member.blackout>0;
  if(wasOut){
   member.unconsciousSeconds=(member.unconsciousSeconds||0)+dt;
   if(member.unconsciousSeconds>=120){member.health=0;member.deathCause='Prolonged acceleration blackout';continue;}
   if(g<=member.toleranceG){member.blackout=Math.max(0,member.blackout-dt);member.strain=Math.max(0,member.strain-20*dt);}
   else member.blackout=5;
   if(member.blackout===0)member.unconsciousSeconds=0;
   continue;
  }
  member.unconsciousSeconds=0;
  const excess=g-member.toleranceG;
  member.strain=Math.max(0,Math.min(100,member.strain+(excess>1e-9?20+excess*20:-18)*dt));
  if(member.strain>=100){member.blackout=5;if(member.name==='Pilot')pilotFainted=true;}
 }
 const pilot=ship.crew[0];ship.strain=pilot.strain;ship.blackout=pilot.blackout;
 if(pilotFainted){ship.throttle=0;ship.thrust=0;ship.properAcceleration=[0,0,0];}
}
