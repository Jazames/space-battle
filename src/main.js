import {footprintDiameter,maximumDiameter,playerShot,MIN_DISPERSION,DEFAULT_DISPERSION} from './ballistics.js';
import {updateAttackAlerts} from './attack-alerts.js';
import {createCockpit} from './cockpit.js';
import {carriesMissiles,shipModel} from './fleet.js';
import {SimulationClient} from './simulation-client.js';
import {createHeistUI} from './heist-ui.js';
import {createMainMenu} from './menu.js';
import {adjustThrottle,loadSettings,createOptions,canonicalKey,keyLabel,formatControls} from './settings.js';
import {createGameAudio} from './audio.js';
import {createTutorial} from './tutorial.js';
import {createContactCards} from './contact-cards.js';
import {initializeDamageUI,updateDamageUI,damageCommand,resetDamageControls} from './damage-ui.js';
import {createEnvironment,minimumAltitudeKm} from './astronomy.js';
import {countdownText,weaponsLocked} from './dogfight.js';
import {dogfightAltitudeKm} from './encounter-orbits.js';
import {createGame,step,snapshot} from './sim.js';
import {createRenderer} from './render.js';
import {createGunneryHUD} from './gunnery-hud.js';
import {createMultiplayer} from './multiplayer-ui.js';
import {sanitizeCommand} from './commands.js';
import {SnapshotEncoder,SnapshotDecoder} from './snapshot-wire.js';
import {SnapshotBuffer} from './snapshot-buffer.js';
import {createMatchResults} from './match-results.js';
const settings=loadSettings(localStorage);
const $=id=>document.getElementById(id),renderer=createRenderer($('space'),settings),hud=createGunneryHUD($('gunnery'),renderer);
const cockpit=createCockpit(renderer,hud,settings);
let environmentOptions={date:'2100-03-14',body:'Europa',altitudeKm:500,phaseDeg:0,inclinationDeg:0};
const audio=createGameAudio();audio.setVolume(settings.volume);let menuOpen=true,reminderOffered=false;
let game=createGame('training',environmentOptions),paused=true,keys={},remoteInput={},guestSnapshot=null,lastTime=performance.now(),networkClock=0,role='local',pendingFire=false,pendingLaunch=false,throttle=0,dispersion=DEFAULT_DISPERSION,pendingDamage={},lastSnapshot=null;
let nextSave=0;
const encoders=new Map(),decoder=new SnapshotDecoder(),snapshotBuffer=new SnapshotBuffer();
let matchId=crypto.randomUUID(),receivedMatchId=null;
const heistUI=createHeistUI({retry:()=>reset(),menu:()=>$('mainMenuButton').click(),cruise:()=>{throttle=5.5/12;},pause:()=>$('pause').click()});
const results=createMatchResults({retry:()=>reset(),menu:()=>$('mainMenuButton').click()});
function resetTransport(){encoders.clear();decoder.reset();snapshotBuffer.reset();receivedMatchId=null;guestSnapshot=null;remoteInput={};networkClock=0;}
initializeDamageUI();
const contactCards=createContactCards($('contactCards'));
const stats=pairs=>pairs.map(([label,value])=>`<div class="stat"><span>${label}</span><strong>${value}</strong></div>`).join('');
function clearActions(){keys={};pendingFire=pendingLaunch=false;}
let customDogfightAltitude;
function selectOrbit(body){
 const next={...environmentOptions,body};
 // A custom high orbit around a planet may lie outside a moon's Hill
 // limit. Keep valid custom settings, otherwise use the launch altitude.
 if(body!==environmentOptions.body&&next.altitudeKm!==500){
  try{createEnvironment(next);}catch(error){
   if(!(error instanceof RangeError))throw error;
   next.altitudeKm=500;
  }
 }
 environmentOptions=next;
 menu.setBody(body);
}
function selectedModels(){
 return role==='local'?{player:menu.fleet.player.id,enemy:menu.fleet.opponent.id}:
  network.host.models;
}
function resetPilot(initialThrottle){
 clearActions();pendingDamage={};resetDamageControls();remoteInput={};
 throttle=initialThrottle;networkClock=0;
 heistUI.reset();contactCards.reset();results.reset();audio.reset();hud.reset();renderer.resetView();cockpit.reset();
}
function isPaused(){return paused||(role!=='local'&&!network.playing)||(role==='local'&&!!document.querySelector('dialog[open]'));}
function receiveSnapshot(message){
 const changed=message.matchId!==receivedMatchId;
 if(changed)decoder.reset();
 const next=decoder.decode(message);
 if(!next)return;
 if(changed){
  snapshotBuffer.reset();resetPilot(next.own.throttle);paused=false;
  receivedMatchId=message.matchId;
 }
 guestSnapshot=next;snapshotBuffer.push(next);
}
function receiveInput(id,message){
 if(message?.type!=='input'||role!=='host'||isPaused()||message.matchId!==matchId)return;
 const next=sanitizeCommand(message.command),previous=remoteInput[id]||{};
 for(const key of ['repairCompartment','isolateCompartment','fire','launch'])next[key]||=previous[key];
 remoteInput[id]=next;
}
function consumeActions(){
 pendingDamage={};pendingFire=pendingLaunch=false;
 for(const c of Object.values(remoteInput)){
  c.fire=c.launch=false;delete c.repairCompartment;delete c.isolateCompartment;
 }
}
function sendViews(views){
 if(!network.host?.ready||!network.playing)return;
 for(const [id,view] of Object.entries(views)){
  const link=network.host.links.get(id);
  if(!encoders.has(id))encoders.set(id,new SnapshotEncoder());
  encoders.get(id).send(view,(packet,encoded)=>link.send(packet,encoded),matchId);
 }
}
const simulation=new SimulationClient(result=>{
 if(role==='guest')return;
 if(lastSnapshot?.heist?.phase==='defeat'&&result.own.heist?.phase!=='defeat')resetPilot(result.own.own.throttle);
 lastSnapshot=result.own;game.aiDebug=result.debug;game.metrics=result.metrics;game.time=result.own.time;
 if(role==='host'){
  if(result.guests)sendViews(result.guests);
  if(result.checkpoint)network.checkpoint(result.checkpoint);
 }
 // Read the latest controls and new track. Throttle changes were already
 // integrated by frame(), and one-shot inputs are consumed only on dispatch.
 const due=simulation.takeElapsed();
 if(due&&!menuOpen&&!isPaused())advanceSimulation(due,lastSnapshot,command(0,lastSnapshot));
},message=>{paused=true;$('pause').textContent='Resume';$('toast').textContent='SIMULATION ERROR · '+message;});
simulation.reset(game);
function reset(scenario=$('scenario').value,restored=null){
 $('mode').textContent=role.toUpperCase()+(role==='host'&&network.host.ready?' / LINK ACTIVE':'');
 matchId=crypto.randomUUID();resetTransport();
 const mode=role==='host'?'multiplayer':scenario;
 const options={...environmentOptions,models:selectedModels()};
 if(mode==='dogfight')options.altitudeKm=customDogfightAltitude;
 game=restored??createGame(mode,options);
 game.aiDifficulty=settings.difficulty;lastSnapshot=null;paused=role==='host'&&!network.host.ready;
 resetPilot(game.ships[0].throttle);$('pause').textContent='Pause';simulation.reset(game);
 if(role==='host'){
  network.checkpoint(structuredClone(game));nextSave=game.time+2;
 }
}
function shot(range){
 return playerShot(range,dispersion,$('size').value);
}
function command(dt,s){
 if(s.heist&&['intro','outage','signal','defeat'].includes(s.heist.phase)){
  if(s.heist.phase!=='intro')throttle=s.heist.phase==='signal'?4/12:0;
  return {...heistUI.command(),throttle};
 }
 if(s.own.blackout>0)throttle=0;
 if(!paused&&s.own.blackout<=0){throttle=adjustThrottle(throttle,(keys.ShiftLeft?1:0)-(keys.KeyZ?1:0),dt);}if(keys.KeyX)throttle=0;
 const aim=hud.aim(s),armed=!weaponsLocked(s.scenario,s.time);
 pendingDamage={...pendingDamage,...damageCommand()};
 return {...pendingDamage,...(s.scenario==='multiplayer'?{targetId:hud.selected}:{}),...(s.school?{exercise:tutorial.exercise,targetId:hud.selected}:{}),...(s.heist?{...heistUI.command(),targetId:hud.selected}:{}),throttle,controlFrame:'ship',yaw:(keys.KeyD?1:0)-(keys.KeyA?1:0),pitch:(keys.KeyW?1:0)-(keys.KeyS?1:0),roll:(keys.KeyE?1:0)-(keys.KeyQ?1:0),aimDirection:aim.direction,aimRange:aim.range,fire:armed&&(!!keys.Space||pendingFire),launch:armed&&pendingLaunch&&carriesMissiles(s.own.model,s.scenario),missile:$('missile').value,shot:shot(aim.range)};
}
function vitals(s){const strain=s.own.strain,crew=s.own.crew;$('crewVitals').innerHTML=crew.map(({name,strain:value,toleranceG,blackout,health=100,unconsciousSeconds=0})=>`<div class="crew-row ${value>=70?'danger':''}"><div><span>${name} · ${toleranceG.toFixed(1)} g</span><strong>${value.toFixed(0)}% strain · ${health.toFixed(0)}% health${health<=0?' · DEAD':blackout>0?' · UNCONSCIOUS '+unconsciousSeconds.toFixed(0)+'s / 120s · '+(s.own.thrust/9.80665>toleranceG?'REDUCE G':blackout.toFixed(1)+'s to wake'):''}</strong></div><div class="vital-track"><i style="width:${value}%"></i></div></div>`).join('');const severity=Math.max(0,Math.min(1,(strain-60)/40));$('bridge').style.filter=`blur(${severity*5}px)`;$('visionFade').style.opacity=severity*.95;$('blackout').style.display=s.own.blackout>0?'flex':'none';}
function updateHUD(s){results.update(s,{guest:role==='guest',suppressed:tutorial.active||!!s.heist});updateAttackAlerts(s);tutorial.update(s,hud.selected);$('flightSchool').disabled=role!=='local'||tutorial.active;if(s.heist){
  if($('contactCards').dataset.current!==s.contact.id)contactCards.reset();
  $('contactCards').dataset.current=s.contact.id;
  contactCards.update({...s,contacts:[s.contact]});
 }else contactCards.update(s);updateDamageUI(s);const o=s.own,c=s.contact;
 if(o.model==='Lonestar'&&$('shipModelStatus').textContent.includes('FOUNDRY')){
  $('shipModelStatus').textContent='LONESTAR / FOUNDRY · PDC '+(o.intercepts||0);
  $('shipModelStatus').title='Ablative armor · Automatic point defense · Interceptions this match';
 }else $('shipModelStatus').title='';
 $('ownStats').innerHTML=stats([['Hull',o.hull.toFixed(0)+'%'],['Engines / sensors',o.engines.toFixed(0)+' / '+o.sensors.toFixed(0)+'%'],['Railgun health',o.weapons.toFixed(0)+'%'],['Reactor',o.components.find(c=>c.id==='reactor').health.toFixed(0)+'%']]);
 $('locationSummary').textContent=s.environment.body+' · '+s.environment.currentEpoch.slice(0,10)+' UTC';$('trackTitle').textContent=c.hidden?'BELOW HORIZON':c.destroyed?'TARGET DESTROYED':c.rangeKnown===false?'BEARING ONLY':c.firm?'SENSOR TRACK':'EXTRAPOLATED ESTIMATE';
 $('contactStats').innerHTML=c.hidden?'':stats([['Range',(c.rangeKnown===false?'~ ':'')+(s.range/1000).toFixed(2)+' km'],['Relative speed',s.relativeSpeed.toFixed(0)+' m/s'],['Uncertainty','±'+c.uncertainty.toFixed(0)+' m']]);$('sensorNote').textContent=c.hidden?'Waiting for line of sight':c.destroyed?'Destruction confirmed · last observed position':o.sensorBlackout>0?'SENSORS REBOOTING '+o.sensorBlackout.toFixed(1)+' s':'Observation '+Math.max(0,s.time-c.observationTime).toFixed(2)+' s old';
 document.querySelector('.drive-status .eyebrow').textContent=o.damage.fusion.state==='ejecting'?'EMERGENCY EJECTION':o.driveMode==='chemical'?'CHEMICAL DRIVE':o.damage.fusion.state==='offline'?'FUSION OFFLINE':'FUSION DRIVE';
 $('throttleValue').textContent=(o.throttle*100).toFixed(0)+'%';$('throttleFill').style.width=(o.throttle*100)+'%';$('flightStats').textContent=(o.thrust/9.80665).toFixed(2)+' G · '+(Math.hypot(...o.velocity)/1000).toFixed(2)+' km/s';
 const aim=hud.aim(s),round=shot(aim.range);
 $('spreadValue').textContent=Math.round(footprintDiameter(aim.range,round))+' m';
 $('delay').textContent=round.delay.toFixed(3)+' s';
 $('traverseStatus').textContent=o.gunError>.01?'TRAVERSING '+(o.gunError*180/Math.PI).toFixed(1)+'°':hud.aim(s).locked?'INTERCEPT LOCK':'ON CURSOR';
 $('weaponStatus').textContent=paused?'PAUSED':s.railgunStatus.label;$('fire').disabled=paused||!s.railgunStatus.ready;$('weaponStatus').dataset.heatState=o.railgunOverheated||o.railgunHeat>=80?'red':'normal';
 if(s.school&&!tutorial.firing)$('fire').disabled=true;
 const launcher=carriesMissiles(o.model,s.scenario);
 $('missileControls').hidden=!launcher;
 $('launch').disabled=!launcher||paused||weaponsLocked(s.scenario,s.time)||(s.school&&(tutorial.exercise!=='launch'||!s.contacts.some(c=>c.id===hud.selected)))||
  s.status!=='active'||o.missileCooldown>0||o.weapons<=0||o.hull<=0||o.blackout>0||o.ammo[$('missile').value]<=0;
 $('ammoStatus').textContent=launcher?o.ammo[$('missile').value]+' remaining'+(o.missileCooldown>0?' · '+o.missileCooldown.toFixed(1)+'s':''):'';
 const incoming=s.incoming.filter(p=>p.eta>0&&p.closestApproach<1000).sort((a,b)=>a.eta-b.eta)[0];
 $('toast').textContent=s.status!=='active'?(s.status==='draw'?'MUTUAL DESTRUCTION':s.status==='victory'?'VICTORY':'VESSEL LOST')+' · Restart to fly again':paused?'SIMULATION PAUSED':s.time-o.lastIntercept<1.5?'POINT DEFENSE · INTERCEPT CONFIRMED':incoming?'INCOMING · closest approach '+incoming.eta.toFixed(1)+'s · '+incoming.closestApproach.toFixed(0)+'m':o.components.some(c=>c.health<25)?'CRITICAL COMPONENT DAMAGE':o.hull<50?'HULL DAMAGE · '+o.hull.toFixed(0)+'% REMAINING':'';
 for(const id of ['epochDate','orbitBody','orbitAltitude','orbitPhase','orbitInclination','applyLocation','restart','scenario','pause'])$(id).disabled=role==='guest';$('locationButton').disabled=tutorial.active||!!s.heist;vitals(s);const audit=$('aiAudit');if(!audit.hidden)audit.textContent=role==='local'?JSON.stringify(game.aiDebug,null,2):'AI audit is available in local scenarios only.';
}
function advanceSimulation(h,s,c){
 const inputs=s.status==='active'||s.heist?.phase==='defeat'?{player:c}:{};
 if(role==='host')Object.assign(inputs,remoteInput);
 const viewers=role==='host'&&network.host.ready&&networkClock>=.05?network.host.roster.map(p=>p.id):false;
 const save=role==='host'&&game.time>=nextSave;
 if(simulation.worker)simulation.advance(h,inputs,settings.difficulty,viewers,save);
 else{
  step(game,h,inputs);
  if(s.heist?.phase==='defeat'&&game.heist?.phase!=='defeat')resetPilot(game.ships[0].throttle);
  lastSnapshot=snapshot(game);
  if(viewers)sendViews(Object.fromEntries(viewers.map(id=>[id,snapshot(game,id)])));
  if(save)network.checkpoint(game);
 }
 if(viewers)networkClock=0;
 if(save)nextSave=game.time+2;
 consumeActions();
}
let nextHUDAt=0;
function frame(now){const dt=Math.min((now-lastTime)/1000,.1);lastTime=now;if(menuOpen){requestAnimationFrame(frame);return;}
 const s=role==='guest'?guestSnapshot:(lastSnapshot||snapshot(game));
 if(s){const stopped=isPaused();
  const waiting=stopped||heistUI.waiting;
  if(waiting)clearActions();
  const c=waiting?{}:command(dt,s);
  if(role==='guest'){networkClock+=dt;if(!stopped&&networkClock>=.05&&network.guest.ready&&network.guest.send({type:'input',matchId:receivedMatchId,command:c})){networkClock=0;pendingFire=pendingLaunch=false;pendingDamage={};}}
  else if(!waiting){
   networkClock+=dt;
   const h=simulation.takeElapsed(dt);
   if(h)advanceSimulation(h,s,c);
  }
  const current=role==='guest'?(snapshotBuffer.sample(now)||guestSnapshot):(lastSnapshot||s);
  if(heistUI.update(current.heist,dt,stopped,current.environment.radius)){
   audio.update(current,true);
   requestAnimationFrame(frame);
   return;
  }
  renderer.setFleet(shipModel(current.own.model),shipModel(current.contact.model));renderer.render(current);
  if(current.school){
   current.school.goal=tutorial.goal;
   current.school.marked=['lock','fire'].includes(tutorial.exercise)?'enemy':tutorial.exercise==='launch'?'launcher':null;
  }
  const countdown=$('dogfightCountdown'),label=countdownText(current);
  if(countdown.textContent!==label){
   countdown.textContent=label;countdown.hidden=!label;
   countdown.classList.toggle('ready',label==='FIGHT');
   nextHUDAt=0;
  }
  audio.update(current,stopped);
  cockpit.draw(current,now,shot(hud.aim(current).range));if(now>=nextHUDAt){updateHUD(current);nextHUDAt=now+100;}
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
for(const id of ['size','missile'])$(id).addEventListener('change',e=>e.target.blur());
document.addEventListener('focusin',e=>{if(e.target.closest('dialog,input,select,textarea'))clearActions();});
const typing=e=>['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||!!document.querySelector('dialog[open]');
document.addEventListener('keydown',e=>{
 audio.unlock();
 if(menuOpen||typing(e))return;
 const code=canonicalKey(settings,e.code);
 if(!code)return;
 e.preventDefault();
 if(heistUI.playing&&code!=='KeyP')return;
 if(/^F[1-4]$/.test(code)){if(!e.repeat)cockpit.toggle(code);return;}
 if(code==='KeyP'){if(!e.repeat)$('pause').click();return;}
 if(isPaused())return;
 if(tutorial.advance(code,e.repeat))return;
 // Holding Next through the transition into firing must not fire a shot.
 if(code==='Space'&&e.repeat)return;
 if(code==='KeyR'){if(!e.repeat)$('resetMap').click();return;}
 if(code==='KeyL'&&!e.repeat&&lastSnapshot?.heist?.window){heistUI.ask();return;}
 if(code==='Minus'||code==='Equal'){changeDispersion(code==='Minus'?-120:120);return;}
 if(!e.repeat)tutorial.notify(code);
 if(code==='Space'&&!e.repeat)pendingFire=true;
 if(code==='KeyG'&&!e.repeat)pendingLaunch=true;
 keys[code]=true;
 if(code==='KeyV'&&!e.repeat){
  const sizes=['fine','medium','large'];
  $('size').value=sizes[(sizes.indexOf($('size').value)+1)%sizes.length];
 }
 if(code==='KeyX')throttle=0;
});
document.addEventListener('keyup',e=>{const code=canonicalKey(settings,e.code);if(code)keys[code]=false;});window.addEventListener('blur',clearActions);
for(const id of ['space','mapFeed']){
 const canvas=$(id);
 canvas.addEventListener('pointermove',e=>{
  if(e.buttons===(settings.swapMouse?1:2)&&(e.movementX||e.movementY))tutorial.notify(id==='space'?'combat':'map');
 });
}
for(const type of ['click','auxclick'])$('space').addEventListener(type,e=>{
 if(e.button===(settings.swapMouse?2:0))hud.click(e.offsetX,e.offsetY);
});
$('space').addEventListener('pointermove',e=>hud.setPointer(e.offsetX,e.offsetY));
$('space').addEventListener('contextmenu',e=>e.preventDefault());
$('space').addEventListener('wheel',e=>{e.preventDefault();changeDispersion(e.deltaY);},{passive:false});
$('size').addEventListener('change',()=>tutorial.notify('KeyV'));
function changeDispersion(delta){
 const s=role==='guest'?guestSnapshot:lastSnapshot;
 if(!s)return;
 const limit=maximumDiameter(hud.aim(s).range);
 if(limit<=MIN_DISPERSION)return;
 const current=Math.min(limit,dispersion);
 dispersion=Math.max(MIN_DISPERSION,Math.min(limit,current*Math.exp(delta*.0015)));
 if(dispersion!==current)tutorial.notify('spread');
}
$('fire').onclick=()=>{if(!isPaused())pendingFire=true;};
$('launch').onclick=()=>{if(!isPaused())pendingLaunch=true;};
$('pause').onclick=()=>{if(role==='guest'||role==='host'&&!network.playing)return;paused=!paused;clearActions();remoteInput={};
 if(role==='host')network.host.broadcast({type:'pause',matchId,paused});
 if(paused)$('fire').disabled=$('launch').disabled=true;
 $('pause').textContent=paused?'Resume':'Pause';};$('restart').onclick=()=>{if(tutorial.active)tutorial.restart();else reset();};$('scenario').onchange=()=>{tutorial.stop();reset();};$('help').onclick=()=>$('helpDialog').showModal();$('networkButton').onclick=()=>network.open();document.querySelectorAll('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('orbitBody').onchange=()=>{
 const body=$('orbitBody').value,dogfight=game.scenario==='dogfight';
 $('orbitAltitude').min=minimumAltitudeKm(body,dogfight);
 if(dogfight)$('orbitAltitude').value=dogfightAltitudeKm(body);
};
$('locationButton').onclick=()=>{if(tutorial.active)return;const env=role==='guest'?guestSnapshot?.environment:game.environment;if(env){$('epochDate').value=env.date;$('orbitBody').value=env.body;$('orbitAltitude').min=minimumAltitudeKm(env.body,game.scenario==='dogfight');$('orbitAltitude').value=env.altitudeKm;$('orbitPhase').value=env.phaseDeg;$('orbitInclination').value=env.inclinationDeg;}$('locationError').textContent=role==='guest'?'Host controls battle location.':'';$('locationDialog').showModal();};
$('applyLocation').onclick=()=>{if(tutorial.active||role==='guest')return;try{for(const id of ['epochDate','orbitAltitude','orbitPhase','orbitInclination'])if(!$(id).value.trim())throw Error('Fill in every location field.');const options={date:$('epochDate').value,body:$('orbitBody').value,altitudeKm:Number($('orbitAltitude').value),phaseDeg:Number($('orbitPhase').value),inclinationDeg:Number($('orbitInclination').value)};createEnvironment({...options,dogfight:game.scenario==='dogfight'});
 if(game.scenario==='dogfight'){
  customDogfightAltitude=options.altitudeKm;
  options.altitudeKm=500;
 }else customDogfightAltitude=undefined;
 environmentOptions=options;menu.setBody(options.body);reset();$('locationDialog').close();}catch(error){$('locationError').textContent=error.message;}};
let tutorialWasPaused=false,returnToMenu=false,tutorialLoadout=null;
const tutorial=createTutorial({
 formatText:text=>formatControls(text,settings),
 getSnapshot:()=>lastSnapshot||snapshot(game),
 pausePrompt(){tutorialWasPaused=paused;paused=true;keys={};pendingFire=pendingLaunch=false;$('pause').textContent='Resume';},
 resumePrompt(){paused=tutorialWasPaused;$('pause').textContent=paused?'Resume':'Pause';},
 onExit(){
  if(tutorialLoadout){dispersion=tutorialLoadout.dispersion;$('size').value=tutorialLoadout.size;$('missile').value=tutorialLoadout.payload;tutorialLoadout=null;}
  if(returnToMenu)$('mainMenuButton').click();else reset();},
 beginFlight(first){
  if(first){
   returnToMenu=menuOpen;
   tutorialLoadout={dispersion,size:$('size').value,payload:$('missile').value};
  }
  if($('bridge').dataset.full)cockpit.toggle($('bridge').dataset.full);
  menu.hide();menuOpen=false;audio.unlock();
  dispersion=DEFAULT_DISPERSION;$('size').value='medium';$('missile').value='conventional';
  reset('flight-school');
 },
 onLesson(kind){
  clearActions();
  if(kind==='intercept'){
   // Give the practice missile a predictable approach and a useful starting loadout.
   throttle=0;dispersion=MIN_DISPERSION;$('size').value='fine';
  }
 }
});
$('systemsButton').addEventListener('click',()=>tutorial.notify('systems'));
$('flightSchool').onclick=()=>{if(role!=='local'||tutorial.active)return;$('helpDialog').close();tutorial.open();};
const controlCopy=[...document.querySelectorAll('#helpDialog p,.drive-status span,.crew-note')].map(element=>({element,text:element.textContent}));
function refreshControls(){game.aiDifficulty=settings.difficulty;audio.setVolume(settings.volume);for(const {element,text} of controlCopy)element.textContent=formatControls(text,settings);$('fire').textContent='Fire · '+keyLabel(settings.bindings.fire);$('size').parentElement.firstChild.textContent='Fragmentation · '+keyLabel(settings.bindings.fragment);
 $('launch').textContent='Launch missile · '+keyLabel(settings.bindings.launch);
 for(const button of document.querySelectorAll('[data-view]'))button.textContent=formatControls(button.dataset.view,settings)+' ⛶';
 document.querySelector('[data-leela]').firstChild.textContent=formatControls('Ask Leela to blast the ship in a random direction (press L)',settings);
 tutorial.refresh();
}
let optionsWasPaused=false;
const options=createOptions(settings,{onChange:refreshControls,onOpen(){optionsWasPaused=paused;if(role==='local')paused=true;keys={};audio.unlock();},onClose(){if(role==='local')paused=optionsWasPaused;}});
const menu=createMainMenu({heist(){
 menu.hide();menuOpen=false;audio.unlock();tutorial.stop();$('scenario').value='sedna-heist';reset();
},singlePlayer(body){customDogfightAltitude=undefined;selectOrbit(body);menu.hide();menuOpen=false;audio.unlock();$('scenario').value='dogfight';reset('dogfight');if(!reminderOffered){reminderOffered=true;tutorial.autoOpen();}},multiplayer(){audio.unlock();network.open();},options(){options.open();},tutorial(){audio.unlock();tutorial.open();}});
const network=createMultiplayer({
 startHost(restored,body){
  if(role==='host'){
   // A dropped link never replaces the running worker's newer state.
   matchId=crypto.randomUUID();resetTransport();clearActions();paused=false;
   $('mode').textContent='HOST / LINK ACTIVE';$('pause').textContent='Pause';return;
  }
  menu.hide();menuOpen=false;audio.unlock();tutorial.stop();role='host';
  if(restored){
   const {date,body,altitudeKm,phaseDeg,inclinationDeg}=restored.environment;
   environmentOptions={date,body,altitudeKm,phaseDeg,inclinationDeg};
  }
  selectOrbit(restored?.environment.body??body);
  reset('multiplayer',restored);
 },
 startGuest(){
  menu.hide();menuOpen=false;audio.unlock();tutorial.stop();role='guest';
  resetTransport();clearActions();$('mode').textContent='GUEST / LINK ACTIVE';
 },
 receiveInput,
 receiveGuest(message){
  if(message?.type==='snapshot-wire')receiveSnapshot(message);
  if(message?.type==='pause'&&message.matchId===receivedMatchId){paused=!!message.paused;clearActions();}
 },
 interrupt(){
  paused=true;remoteInput={};clearActions();$('mode').textContent='LINK INTERRUPTED';
  if(role==='host')network.host.broadcast({type:'pause',matchId,paused:true});
 },
 stop(){if(role!=='local')$('mainMenuButton').click();}
});
window.spaceBattle={get game(){return game;},get snapshot(){return role==='guest'?guestSnapshot:(lastSnapshot||snapshot(game));},renderer,get peer(){return network.host??network.guest;},reset};

$('mainMenuButton').onclick=()=>{tutorial.stop();heistUI.reset();results.reset();network.leave();role='local';remoteInput={};keys={};paused=true;menuOpen=true;audio.reset();menu.show();};
$('optionsButton').onclick=()=>options.open();
document.addEventListener('pointerdown',()=>audio.unlock(),{passive:true});
refreshControls();menu.show();
