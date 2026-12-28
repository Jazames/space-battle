import {add,sub,scale,unit,cross} from './flight.js';
import {createMissile,MISSILE_ACCELERATION} from './missiles.js';

// Match the chosen station to the conventional missile's ejection speed,
// launcher offset and powered flight when the player holds a steady coast.
const launchRange=120+100*25+.5*MISSILE_ACCELERATION*25**2;
export function schoolFormation(ships){
 const [player,first]=ships;
 const second=structuredClone(first);
 ships.push(second);
 const forward=unit(player.velocity),up=unit(player.position),side=unit(cross(up,forward));
 player.schoolForward=forward;
 for(const [ship,id,name,range,angle] of [
  [first,'enemy','Practice target',14000,.15],
  [second,'launcher','Missile trainer',launchRange,.65]
 ]){
  const direction=unit(add(forward,add(scale(up,.32),scale(side,angle))));
  Object.assign(ship,{id,name,station:scale(direction,range),position:add(player.position,scale(direction,range))});
 }
}

export function beginSchool(g){
 const [player,...ships]=g.ships;
 const contacts={};
 for(const s of ships){
  contacts[s.id]={id:s.id,model:s.model,name:s.name,firm:true,uncertainty:1,time:0,hull:s.hull,
   position:[...s.position],velocity:[...s.velocity],forward:[...s.forward],up:[...s.up],acceleration:[...s.acceleration]};
  g.tracks[s.id].id=player.id;
 }
 g.tracks.player=contacts.enemy;
 g.school={contacts,interceptions:0,hits:0,launches:0};
}

// Training craft mirror the lead ship's acceleration. Correct station drift
// gradually without moving the player, resetting the orbit, or snapping pose.
export function followStudent(s,player,oldPosition,oldVelocity){
 const offset=sub(add(oldPosition,s.station),s.position);
 const drift=sub(oldVelocity,s.velocity);
 return add(sub(player.acceleration,s.gravity),add(scale(offset,.04),scale(drift,.4)));
}

export function schoolInput(g,input){
 const school=g.school;
 if(school.contacts[input.targetId])g.tracks.player=school.contacts[input.targetId];
 const intercept=input.exercise==='intercept';
 if(!intercept&&school.drillId!=null){
  g.projectiles=g.projectiles.filter(p=>p.id!==school.drillId);
  delete school.drillId;
 }
 if(intercept&&!school.interceptions){
  const [player,,ship]=g.ships;
  if(school.drillId!=null&&!g.projectiles.some(p=>p.id===school.drillId&&p.age<36)){
   g.projectiles=g.projectiles.filter(p=>p.id!==school.drillId);
   delete school.drillId;
   school.retryAt=g.time+3;
  }
  if(school.drillId==null&&g.time>=(school.retryAt||0)){
   const missile=createMissile(g,ship,'conventional',unit(sub(player.position,ship.position)));
   missile.practice=true;
   school.drillId=missile.id;
   g.projectiles.push(missile);
  }
 }
 return {...input,fire:input.fire&&(intercept||input.exercise==='fire'),
  launch:input.launch&&input.exercise==='launch'&&!!school.contacts[input.targetId]};
}