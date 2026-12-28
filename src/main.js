import {footprintDiameter,playerDispersion,formatDispersion} from './ballistics.js';
import {updateAttackAlerts} from './attack-alerts.js';
import {createCockpit} from './cockpit.js';
import {shipModel} from './fleet.js';
import {SimulationClient} from './simulation-client.js';
import {createHeistUI} from './heist-ui.js';
import {createMainMenu} from './menu.js';
import {adjustThrottle,loadSettings,createOptions,canonicalKey,keyLabel,formatControls} from './settings.js';
import {createGameAudio} from './audio.js';
import {createTutorial} from './tutorial.js';
import {createContactCards} from './contact-cards.js';
import {initializeDamageUI,updateDamageUI,damageCommand,resetDamageControls} from './damage-ui.js';
import {createGame,step,snapshot} from './sim.js';
import {createRenderer} from './render.js';
import {createGunneryHUD} from './gunnery-hud.js';
import {PeerLink} from './network.js';
import {sanitizeCommand} from './commands.js';
import {SnapshotEncoder,SnapshotDecoder} from './snapshot-wire.js';
import {SnapshotBuffer} from './snapshot-buffer.js';
import {createMatchResults} from './match-results.js';
const settings=loadSettings(localStorage);
const $=id=>document.getElementById(id),renderer=createRenderer($('space'),settings),hud=createGunneryHUD($('gunnery'),renderer);
const cockpit=createCockpit(renderer,hud,settings);
let environmentOptions={date:'2100-03-14',body:'Europa',altitudeKm:500,phaseDeg:0,inclinationDeg:0};
const audio=createGameAudio();audio.setVolume(settings.volume);let menuOpen=true,reminderOffered=false;
let game=createGame('training',environmentOptions),paused=true,keys={},remoteInput={},guestSnapshot=null,lastTime=performance.now(),accumulator=0,networkClock=0,role='local',pendingFire=false,pendingLaunch=false,throttle=0,dispersion=.008,pendingDamage={},lastSnapshot=null;
const encoder=new SnapshotEncoder(),decoder=new SnapshotDecoder(),snapshotBuffer=new SnapshotBuffer();
let matchId=crypto.randomUUID(),receivedMatchId=null;
const heistUI=createHeistUI({retry:()=>reset(),menu:()=>$('mainMenuButton').click(),cruise:()=>{throttle=5.5/12;}});
const results=createMatchResults({retry:()=>reset(),menu:()=>$('mainMenuButton').click()});
function resetTransport(){encoder.reset();decoder.reset();snapshotBuffer.reset();receivedMatchId=null;guestSnapshot=null;remoteInput={};networkClock=0;}
initializeDamageUI();
const contactCards=createContactCards($('contactCards'));
const stats=pairs=>pairs.map(([label,value])=>`<div class="stat"><span>${label}</span><strong>${value}</strong></div>`).join('');
function clearActions(){keys={};pendingFire=pendingLaunch=false;}
function selectedModels(){
 return role==='local'?{player:menu.fleet.player.id,enemy:menu.fleet.opponent.id}:
  {player:peer.localModel,enemy:peer.remoteModel};
}
function resetPilot(initialThrottle){
 clearActions();pendingDamage={};resetDamageControls();remoteInput={};
 throttle=initialThrottle;networkClock=0;
 heistUI.reset();contactCards.reset();results.reset();audio.reset();hud.reset();renderer.resetView();cockpit.reset();
}
function isPaused(){return paused||(role==='local'&&!!document.querySelector('dialog[open]'));}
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
const peerHandlers={onMessage(message){if(!message||typeof message!=='object')return;if(message.type==='input'&&role==='host'&&!paused&&message.matchId===matchId){const next=sanitizeCommand(message.command);remoteInput={...next,repairCompartment:next.repairCompartment||remoteInput.repairCompartment,isolateCompartment:next.isolateCompartment||remoteInput.isolateCompartment,fire:!!next.fire||!!remoteInput.fire,launch:!!next.launch||!!remoteInput.launch};}if(message.type==='snapshot-wire'&&role==='guest')receiveSnapshot(message);
 if(message.type==='pause'&&role==='guest'&&message.matchId===receivedMatchId){paused=!!message.paused;clearActions();}
 },onState(state,detail){if(state==='connected'){
  // Initial offer precedes the guest choice. Set it before starting the
  // worker, and preserve both hulls when reconnecting a running match.
  if(role==='host'&&game.time===0&&simulation.pendingGame===game){
   const guest=shipModel(peer.remoteModel);
   game.ships[1].model=guest.id;game.ships[1].name=guest.name;
  }
  remoteInput={};paused=false;$('pause').textContent='Pause';} $('networkState').textContent=state.toUpperCase()+(detail?' · '+detail:'');$('mode').textContent=state==='connected'?role.toUpperCase()+' / LINK ACTIVE':role.toUpperCase();if(['closed','disconnected','error'].includes(state)&&role!=='local'){paused=true;remoteInput={};clearActions();}}};
let peer=new PeerLink(peerHandlers);
const simulation=new SimulationClient(result=>{if(role==='guest')return;if(lastSnapshot?.heist?.phase==='defeat'&&result.own.heist?.phase!=='defeat')resetPilot(result.own.own.throttle);
 lastSnapshot=result.own;game.aiDebug=result.debug;game.metrics=result.metrics;game.time=result.own.time;if(role==='host'&&peer.ready&&result.guest)encoder.send(result.guest,(packet,encoded)=>peer.send(packet,encoded),matchId);},message=>{paused=true;$('pause').textContent='Resume';$('toast').textContent='SIMULATION ERROR · '+message;});simulation.reset(game);
function reset(scenario=$('scenario').value){$('mode').textContent=role.toUpperCase()+(peer.ready?' / LINK ACTIVE':'');matchId=crypto.randomUUID();encoder.reset();game=createGame(role==='host'?'multiplayer':scenario,{...environmentOptions,models:selectedModels()});game.aiDifficulty=settings.difficulty;guestSnapshot=null;lastSnapshot=null;accumulator=0;paused=role==='host'&&!peer.ready;resetPilot(game.ships[0].throttle);$('pause').textContent='Pause';simulation.reset(game);}
function shot(range){
 const delay=Math.max(0,Math.min(10,Number($('delay').value)||0));
 return {size:$('size').value,dispersion:playerDispersion(dispersion,range,delay),delay};
}
function command(dt,s){
 if(s.heist&&['intro','outage','signal','defeat'].includes(s.heist.phase)){
  if(s.heist.phase!=='intro')throttle=s.heist.phase==='signal'?4/12:0;
  return {...heistUI.command(),throttle};
 }
 if(s.own.blackout>0)throttle=0;
 if(!paused&&s.own.blackout<=0){throttle=adjustThrottle(throttle,(keys.ShiftLeft?1:0)-(keys.KeyZ?1:0),dt);}if(keys.KeyX)throttle=0;
 const aim=hud.aim(s);
 pendingDamage={...pendingDamage,...damageCommand()};
 return {...pendingDamage,...(s.school?{exercise:tutorial.exercise,targetId:hud.selected}:{}),...(s.heist?{...heistUI.command(),targetId:hud.selected}:{}),throttle,controlFrame:'ship',yaw:(keys.KeyD?1:0)-(keys.KeyA?1:0),pitch:(keys.KeyW?1:0)-(keys.KeyS?1:0),roll:(keys.KeyE?1:0)-(keys.KeyQ?1:0),aimDirection:aim.direction,aimRange:aim.range,fire:!!keys.Space||pendingFire,launch:pendingLaunch,missile:$('missile').value,shot:shot(aim.range)};
}
function vitals(s){const strain=s.own.strain,crew=s.own.crew;$('crewVitals').innerHTML=crew.map(({name,strain:value,toleranceG,blackout,health=100,unconsciousSeconds=0})=>`<div class="crew-row ${value>=70?'danger':''}"><div><span>${name} · ${toleranceG.toFixed(1)} g</span><strong>${value.toFixed(0)}% strain · ${health.toFixed(0)}% health${health<=0?' · DEAD':blackout>0?' · UNCONSCIOUS '+unconsciousSeconds.toFixed(0)+'s / 120s · '+(s.own.thrust/9.80665>toleranceG?'REDUCE G':blackout.toFixed(1)+'s to wake'):''}</strong></div><div class="vital-track"><i style="width:${value}%"></i></div></div>`).join('');const severity=Math.max(0,Math.min(1,(strain-60)/40));$('bridge').style.filter=`blur(${severity*5}px)`;$('visionFade').style.opacity=severity*.95;$('blackout').style.display=s.own.blackout>0?'flex':'none';}
function updateHUD(s){results.update(s,{guest:role==='guest',suppressed:tutorial.active||!!s.heist});audio.update(s);updateAttackAlerts(s);tutorial.update(s,hud.selected);$('flightSchool').disabled=role!=='local'||tutorial.active;if(s.heist){
  if($('contactCards').dataset.current!==s.contact.id)contactCards.reset();
  $('contactCards').dataset.current=s.contact.id;
  contactCards.update({...s,contacts:[s.contact]});
 }else contactCards.update(s);updateDamageUI(s);const o=s.own,c=s.contact;
 if(o.model==='Lonestar'&&$('shipModelStatus').textContent.includes('FOUNDRY')){
  $('shipModelStatus').textContent='LONESTAR / FOUNDRY · PDC '+(o.intercepts||0);
  $('shipModelStatus').title='Ablative armor · Automatic point defense · Interceptions this match';
 }else $('shipModelStatus').title='';
 $('ownStats').innerHTML=stats([['Hull',o.hull.toFixed(0)+'%'],['Engines / sensors',o.engines.toFixed(0)+' / '+o.sensors.toFixed(0)+'%'],['Railgun health',o.weapons.toFixed(0)+'%'],['Reactor',o.components.find(c=>c.id==='reactor').health.toFixed(0)+'%']]);
 $('locationSummary').textContent=s.environment.body+' · '+s.environment.currentEpoch.slice(0,10)+' UTC';$('trackTitle').textContent=c.destroyed?'TARGET DESTROYED':c.rangeKnown===false?'BEARING ONLY':c.firm?'SENSOR TRACK':'EXTRAPOLATED ESTIMATE';
 $('contactStats').innerHTML=stats([['Range',(c.rangeKnown===false?'~ ':'')+(s.range/1000).toFixed(2)+' km'],['Relative speed',s.relativeSpeed.toFixed(0)+' m/s'],['Uncertainty','±'+c.uncertainty.toFixed(0)+' m']]);$('sensorNote').textContent=c.destroyed?'Destruction confirmed · last observed position':o.sensorBlackout>0?'SENSORS REBOOTING '+o.sensorBlackout.toFixed(1)+' s':'Observation '+Math.max(0,s.time-c.observationTime).toFixed(2)+' s old';
 document.querySelector('.drive-status .eyebrow').textContent=o.damage.fusion.state==='ejecting'?'EMERGENCY EJECTION':o.driveMode==='chemical'?'CHEMICAL DRIVE':o.damage.fusion.state==='offline'?'FUSION OFFLINE':'FUSION DRIVE';
 $('throttleValue').textContent=(o.throttle*100).toFixed(0)+'%';$('throttleFill').style.width=(o.throttle*100)+'%';$('flightStats').textContent=(o.thrust/9.80665).toFixed(2)+' G · '+(Math.hypot(...o.velocity)/1000).toFixed(2)+' km/s';
 const aim=hud.aim(s),round=shot(aim.range);
 $('spreadValue').textContent=footprintDiameter(aim.range,round)+' m · '+formatDispersion(round.dispersion);$('traverseStatus').textContent=o.gunError>.01?'TRAVERSING '+(o.gunError*180/Math.PI).toFixed(1)+'°':hud.aim(s).locked?'INTERCEPT LOCK':'ON CURSOR';
 $('weaponStatus').textContent=paused?'PAUSED':s.railgunStatus.label;$('fire').disabled=paused||!s.railgunStatus.ready;$('weaponStatus').dataset.heatState=o.railgunOverheated||o.railgunHeat>=80?'red':'normal';
 if(s.school&&!tutorial.firing)$('fire').disabled=true;
 $('launch').disabled=paused||(s.school&&(tutorial.exercise!=='launch'||!s.contacts.some(c=>c.id===hud.selected)))||s.status!=='active'||o.missileCooldown>0||o.weapons<=0||o.hull<=0||o.blackout>0||o.ammo[$('missile').value]<=0;$('ammoStatus').textContent=o.ammo[$('missile').value]+' remaining'+(o.missileCooldown>0?' · '+o.missileCooldown.toFixed(1)+'s':'');
 const incoming=s.incoming.filter(p=>p.eta>0&&p.closestApproach<1000).sort((a,b)=>a.eta-b.eta)[0];
 $('toast').textContent=s.status!=='active'?(s.status==='draw'?'MUTUAL DESTRUCTION':s.status==='victory'?'VICTORY':'VESSEL LOST')+' · Restart to fly again':paused?'SIMULATION PAUSED':s.time-o.lastIntercept<1.5?'POINT DEFENSE · INTERCEPT CONFIRMED':incoming?'INCOMING · closest approach '+incoming.eta.toFixed(1)+'s · '+incoming.closestApproach.toFixed(0)+'m':o.components.some(c=>c.health<25)?'CRITICAL COMPONENT DAMAGE':o.hull<50?'HULL DAMAGE · '+o.hull.toFixed(0)+'% REMAINING':'';
 for(const id of ['epochDate','orbitBody','orbitAltitude','orbitPhase','orbitInclination','applyLocation','restart','scenario','pause'])$(id).disabled=role==='guest';$('locationButton').disabled=tutorial.active||!!s.heist;vitals(s);const audit=$('aiAudit');if(!audit.hidden)audit.textContent=role==='local'?JSON.stringify(game.aiDebug,null,2):'AI audit is available in local scenarios only.';
}
let nextHUDAt=0;
function frame(now){const dt=Math.min((now-lastTime)/1000,.1);lastTime=now;if(menuOpen){requestAnimationFrame(frame);return;}
 const s=role==='guest'?guestSnapshot:(lastSnapshot||snapshot(game));
 if(s){const stopped=isPaused();
  if(stopped)clearActions();
  const c=stopped?{}:command(dt,s);
  if(role==='guest'){networkClock+=dt;if(!stopped&&networkClock>=.05&&peer.ready&&peer.send({type:'input',matchId:receivedMatchId,command:c})){networkClock=0;pendingFire=pendingLaunch=false;pendingDamage={};}}
  else if(simulation.worker){
   if(!stopped){accumulator=Math.min(.1,accumulator+dt);networkClock+=dt;
    if(accumulator>=1/60&&!simulation.busy){const h=Math.floor((accumulator+1e-9)*60)/60,inputs=s.status==='active'||s.heist?.phase==='defeat'?{player:c}:{};if(role==='host')inputs.enemy=remoteInput;const includeGuest=role==='host'&&peer.ready&&networkClock>=.05;
     if(simulation.advance(h,inputs,settings.difficulty,includeGuest)){accumulator-=h;if(includeGuest)networkClock=0;pendingDamage={};pendingFire=pendingLaunch=false;remoteInput.fire=false;remoteInput.launch=false;delete remoteInput.repairCompartment;delete remoteInput.isolateCompartment;}
    }
   }
  }else{
   if(!stopped){accumulator+=dt;const advancing=accumulator>=1/60;while(accumulator>=1/60){const inputs=s.status==='active'||s.heist?.phase==='defeat'?{player:c}:{};if(role==='host')inputs.enemy=remoteInput;step(game,1/60,inputs);accumulator-=1/60;}if(advancing){pendingDamage={};pendingFire=pendingLaunch=false;remoteInput.fire=false;remoteInput.launch=false;}}
   if(s.heist?.phase==='defeat'&&game.heist?.phase!=='defeat')resetPilot(game.ships[0].throttle);
   lastSnapshot=snapshot(game);networkClock+=dt;if(role==='host'&&peer.ready&&networkClock>=.05){encoder.send(snapshot(game,'enemy'),(packet,encoded)=>peer.send(packet,encoded),matchId);networkClock=0;}
  }
  const current=role==='guest'?(snapshotBuffer.sample(now)||guestSnapshot):(lastSnapshot||s);heistUI.update(current.heist);renderer.setFleet(shipModel(current.own.model),shipModel(current.contact.model));renderer.render(current);
  if(current.school){
   current.school.goal=tutorial.goal;
   current.school.marked=['lock','fire'].includes(tutorial.exercise)?'enemy':tutorial.exercise==='launch'?'launcher':null;
  }
  cockpit.draw(current,now,shot(hud.aim(current).range));if(now>=nextHUDAt){updateHUD(current);nextHUDAt=now+100;}
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
for(const id of ['size','missile'])$(id).addEventListener('change',e=>e.target.blur());
$('delay').addEventListener('keydown',e=>{if(['Enter','Escape'].includes(e.key)){e.stopPropagation();e.target.blur();}});
document.addEventListener('focusin',e=>{if(e.target.closest('dialog,input,select,textarea'))clearActions();});
const typing=e=>['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||!!document.querySelector('dialog[open]');
document.addEventListener('keydown',e=>{
 audio.unlock();
 if(menuOpen||typing(e))return;
 const code=canonicalKey(settings,e.code);
 if(!code)return;
 e.preventDefault();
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
 const range=hud.aim(s).range,current=shot(range);
 const next=current.dispersion*Math.exp(delta*.0015);
 // Zero keeps the minimum selected as the target range changes.
  dispersion=next<=playerDispersion(0,range,current.delay)?0:Math.min(.12,next);
 if(shot(range).dispersion!==current.dispersion)tutorial.notify('spread');
}
$('fire').onclick=()=>{if(!isPaused())pendingFire=true;};
$('launch').onclick=()=>{if(!isPaused())pendingLaunch=true;};
$('pause').onclick=()=>{if(role==='guest')return;paused=!paused;clearActions();remoteInput={};
 if(role==='host')peer.send({type:'pause',matchId,paused});
 if(paused)$('fire').disabled=$('launch').disabled=true;
 $('pause').textContent=paused?'Resume':'Pause';};$('restart').onclick=()=>{if(tutorial.active)tutorial.restart();else reset();};$('scenario').onchange=()=>{tutorial.stop();reset();};$('help').onclick=()=>$('helpDialog').showModal();$('networkButton').onclick=()=>$('networkDialog').showModal();document.querySelectorAll('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('locationButton').onclick=()=>{if(tutorial.active)return;const env=role==='guest'?guestSnapshot?.environment:environmentOptions;if(env){$('epochDate').value=env.date;$('orbitBody').value=env.body;$('orbitAltitude').value=env.altitudeKm;$('orbitPhase').value=env.phaseDeg;$('orbitInclination').value=env.inclinationDeg;}$('locationError').textContent=role==='guest'?'Host controls battle location.':'';$('locationDialog').showModal();};
$('applyLocation').onclick=()=>{if(tutorial.active||role==='guest')return;try{for(const id of ['epochDate','orbitAltitude','orbitPhase','orbitInclination'])if(!$(id).value.trim())throw Error('Fill in every location field.');const options={date:$('epochDate').value,body:$('orbitBody').value,altitudeKm:Number($('orbitAltitude').value),phaseDeg:Number($('orbitPhase').value),inclinationDeg:Number($('orbitInclination').value)};createGame('training',options);environmentOptions=options;reset();$('locationDialog').close();}catch(error){$('locationError').textContent=error.message;}};
async function signaling(action){
 if($('join').disabled)return;
 $('networkShip').disabled=$('join').disabled=$('host').disabled=$('reconnect').disabled=$('accept').disabled=true;
 try{
  $('networkState').textContent='Gathering connection candidates…';
  if(action==='join'){
   // Prepare the answer on a separate link. Bad offers must leave the
   // current match, menu, and any existing transport intact.
   const candidate=new PeerLink();candidate.localModel=menu.fleet.player.id;
   try{
    const answer=await candidate.join($('incoming').value);
    if(!$('networkDialog').open){candidate.close();return;}
    peer.close();peer=candidate;Object.assign(peer,peerHandlers);
    role='guest';resetTransport();paused=true;clearActions();
    $('outgoing').value=answer;peerHandlers.onState(peer.state);
   }catch(error){candidate.close();throw error;}
  }
  if(action==='host'||action==='join'){menu.hide();menuOpen=false;audio.unlock();tutorial.stop();}
  if(action==='host'){role='host';peer.close();peer.localModel=menu.fleet.player.id;peer.remoteModel=null;resetTransport();reset();$('outgoing').value=await peer.host();}
  if(action==='reconnect'){if(role!=='host')throw Error('The host creates a new offer; the guest joins that offer.');paused=true;resetTransport();$('outgoing').value=await peer.reconnectHost();}if(action==='accept')await peer.accept($('incoming').value);}catch(e){$('networkState').textContent=e.message;}finally{$('networkShip').disabled=$('join').disabled=$('host').disabled=$('reconnect').disabled=$('accept').disabled=false;}}
$('reconnect').onclick=()=>signaling('reconnect');$('host').onclick=()=>signaling('host');$('join').onclick=()=>signaling('join');$('accept').onclick=()=>signaling('accept');$('disconnect').onclick=()=>{peer.close();role='local';remoteInput={};reset();};$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('outgoing').value);$('copy').textContent='Copied';}catch{$('outgoing').select();}};
window.spaceBattle={get game(){return game;},get snapshot(){return role==='guest'?guestSnapshot:(lastSnapshot||snapshot(game));},renderer,get peer(){return peer;},reset};

let tutorialWasPaused=false,returnToMenu=false,tutorialLoadout=null;
const tutorial=createTutorial({
 formatText:text=>formatControls(text,settings),
 getSnapshot:()=>lastSnapshot||snapshot(game),
 pausePrompt(){tutorialWasPaused=paused;paused=true;keys={};pendingFire=pendingLaunch=false;$('pause').textContent='Resume';},
 resumePrompt(){paused=tutorialWasPaused;$('pause').textContent=paused?'Resume':'Pause';},
 onExit(){
  if(tutorialLoadout){dispersion=tutorialLoadout.dispersion;$('size').value=tutorialLoadout.size;$('delay').value=tutorialLoadout.delay;$('missile').value=tutorialLoadout.payload;tutorialLoadout=null;}
  if(returnToMenu)$('mainMenuButton').click();else reset();},
 beginFlight(first){
  if(first){
   returnToMenu=menuOpen;
   tutorialLoadout={dispersion,size:$('size').value,delay:$('delay').value,payload:$('missile').value};
  }
  if($('bridge').dataset.full)cockpit.toggle($('bridge').dataset.full);
  menu.hide();menuOpen=false;audio.unlock();
  dispersion=.008;$('size').value='medium';$('delay').value=.2;$('missile').value='conventional';
  reset('flight-school');
 },
 onLesson(kind,s){
  clearActions();
  if(['lock','launch'].includes(kind)){
   const target=s.contacts.find(c=>c.id===(kind==='lock'?'enemy':'launcher'));
   hud.select(null);
   renderer.focus(target.position,true);
  }
  if(kind==='intercept'){
   hud.select(null);
   // Give the practice missile a predictable approach and a useful starting loadout.
   throttle=0;dispersion=0;$('size').value='fine';$('delay').value=.2;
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
},singlePlayer(){menu.hide();menuOpen=false;audio.unlock();$('scenario').value='dogfight';reset('dogfight');if(!reminderOffered){reminderOffered=true;tutorial.autoOpen();}},multiplayer(){audio.unlock();$('networkDialog').showModal();},options(){options.open();},tutorial(){audio.unlock();tutorial.open();}});
$('mainMenuButton').onclick=()=>{tutorial.stop();heistUI.reset();results.reset();peer.close();role='local';remoteInput={};keys={};paused=true;menuOpen=true;audio.reset();menu.show();};
$('optionsButton').onclick=()=>options.open();
document.addEventListener('pointerdown',()=>audio.unlock(),{passive:true});
refreshControls();menu.show();
