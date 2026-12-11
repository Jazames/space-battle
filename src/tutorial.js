export const TUTORIAL_COOKIE='white_cat_flight_tutorial';
export function tutorialPreference(cookies=''){const pair=cookies.split(';').map(s=>s.trim()).find(s=>s.startsWith(TUTORIAL_COOKIE+'='));return pair?.slice(TUTORIAL_COOKIE.length+1)==='dismiss'?'dismiss':'remind';}
export function preferenceCookie(value,path='/'){return TUTORIAL_COOKIE+'='+(value==='dismiss'?'dismiss':'remind')+'; Max-Age=31536000; Path='+path+'; SameSite=Lax';}
export const TUTORIAL_LEVELS=[
 {title:'1 · Learn to fly',steps:[
  ['Look around','Hold the right mouse button and drag to orbit freely. Release to keep your chosen view while piloting and aiming. The camera does not recenter or turn with pitch/yaw.','camera'],
  ['Pitch and yaw','Screen-relative steering is the default: W/S turn the nose up/down on screen; A/D turn it left/right. Watch the white NOSE marker. The cyan VELOCITY marker shows where you are actually traveling.','attitude'],
  ['Roll and reference frame','Q and E roll the ship and bank the camera horizon while keeping your viewing direction. Press C to try advanced ship-relative steering; press it again to return to screen-relative steering. The active mode appears beside the throttle.','frame']
 ]},
 {title:'2 · Thrust and crew',steps:[
  ['Light the fusion drive','Hold LEFT SHIFT until throttle reaches 10%. Thrust accelerates the ship continuously; releasing LEFT SHIFT holds the setting.','thrust'],
  ['Cut the drive','Press X to set throttle to zero. You keep coasting. Z reduces throttle gradually. Watch crew vitals: the doctor tolerates 4.4 g, while the pilot tolerates 6 g.','cut'],
  ['Read the instruments','Crew strain flashes before blackout. Pilot blackout cuts the drive. Recovery requires safe acceleration; two minutes unconscious is fatal. Use modest thrust for this lesson.','continue']
 ]},
 {title:'3 · Find your firing solution',steps:[
  ['Aim the railgun','Move the mouse. The white cursor requests aim; the green circle follows the actual barrel as it traverses.','aim'],
  ['Shape the shot','Roll the mouse wheel to adjust dispersion, then press V to cycle fragmentation. Fine attacks exterior equipment; moderate and coarse can penetrate.','spread'],
  ['Lock an intercept','Click the last amber square on the target’s dotted prediction. The railgun locks onto the intercept. Its label gives time and range. Click empty space to unlock.','lock']
 ]},
 {title:'4 · Weapons and survival',steps:[
  ['Fire a railgun shot','Press SPACE or click Fire. Wait until the gun is on the intercept; a locked target does not bypass the barrel’s traverse speed. Three rapid shots cool within four seconds; four run hot; five cause a ten-second lockout.','fire'],
  ['Launch a missile','Choose a payload and click Launch missile. Missiles burn at 7 g for 120 seconds and dodge detected railgun flashes. Fine fragments can shoot them down.','missile'],
  ['Inspect your systems','Click Systems. Review compartment pressure, sensors, and the engineer’s repair controls. Breach repairs need a kit and 90 seconds below 2 g. Close Systems when you are ready.','systems']
 ]},
 {title:'5 · Example encounter',steps:[
  ['Win your first encounter','An opponent is 30 km away and fires occasionally. Keep thrust modest, lock its intercept, use moderate or coarse fragments and a narrow spread, then fire short bursts. Blue flashes warn of enemy shots; change course to evade. Destroy the opponent to finish.','victory']
 ]}
];
export function tutorialStepDone(kind,events,s,baseline){
 const has=k=>events.has(k);
 return kind==='camera'?has('camera'):kind==='attitude'?has('pitch')&&has('yaw'):kind==='frame'?has('roll')&&has('frame'):kind==='thrust'?s.own.throttle>=.1:kind==='cut'?has('cut')&&s.own.throttle===0:kind==='aim'?has('aim'):kind==='spread'?has('spread')&&has('fragment'):kind==='lock'?has('lock'):kind==='fire'?((s.own.shotsFired||0)>(baseline.shots||0)||(s.own.railgunHeat||0)>baseline.heat):kind==='missile'?Object.values(s.own.ammo||{}).reduce((a,b)=>a+b,0)<baseline.ammo:kind==='systems'?has('systems')&&!document.querySelector('#systemsDialog[open]'):kind==='victory'?s.status==='victory':false;
}
export function createTutorial({beginLevel,pausePrompt,resumePrompt,getSnapshot,onExit=()=>{},formatText=t=>t}){
 const welcome=document.createElement('dialog');welcome.id='tutorialWelcome';welcome.setAttribute('aria-labelledby','tutorialWelcomeTitle');
 welcome.innerHTML='<div class="eyebrow">WHITE CAT · FLIGHT SCHOOL</div><h2 id="tutorialWelcomeTitle">Your first flight</h2><p>Five hands-on levels teach the controls, weapons and survival, followed by an example encounter. The game waits while this introduction is open.</p><p>Your reminder choice is saved in a cookie on this browser.</p><button data-start class="primary">Start tutorial</button><div class="tutorial-preferences"><button data-remind>Remind me next time</button><button data-dismiss>Don’t tell me how to fly</button></div><p data-cookie-note role="status"></p>';
 const panel=document.createElement('section');panel.id='flightTutorial';panel.hidden=true;panel.setAttribute('aria-label','Flight tutorial');
 panel.innerHTML='<div class="tutorial-levels"></div><div class="eyebrow" data-progress></div><h2 data-title></h2><p data-instruction></p><p data-result role="status"></p><div class="tutorial-actions"><button data-next>Continue</button><button data-retry>Restart level</button><button data-skip>Skip step</button><button data-exit>Exit tutorial</button></div>';
 document.body.append(welcome,panel);
 const introTitle=welcome.querySelector('h2').textContent,introCopy=welcome.querySelector('p').textContent;
 let leaving=false,active=false,level=0,step=0,events=new Set(),baseline={},complete=false;
 const path=new URL('.',location.href).pathname;
 const save=value=>{try{document.cookie=preferenceCookie(value,path);return document.cookie.includes(TUTORIAL_COOKIE+'='+value);}catch{return false;}};
 function close(value){
  const saved=save(value);
  welcome.querySelector('[data-cookie-note]').textContent=saved?'':'Browser cookies are unavailable. Your previous preference could not be saved.';
  welcome.close();panel.hidden=true;active=false;resumePrompt();
  if(leaving){leaving=false;onExit();}
 }
 function present(){
  if(welcome.open)return;
  if(!leaving){welcome.querySelector('h2').textContent=introTitle;welcome.querySelector('p').textContent=introCopy;}
  pausePrompt();welcome.showModal();
 }
 function finish(won){
  active=false;panel.hidden=true;leaving=true;
  welcome.querySelector('h2').textContent=won?'Flight school complete':'Leaving flight school';
  welcome.querySelector('p').textContent=(won?'You won the guided encounter. ':'')+'Choose a reminder preference to return. You can restart flight school at any time.';
  present();
 }
 function showStep(){events=new Set();if(getSnapshot().status!=='active')beginLevel(level);const s=getSnapshot();baseline={shots:s.own.shotsFired||0,heat:s.own.railgunHeat||0,ammo:Object.values(s.own.ammo||{}).reduce((a,b)=>a+b,0)};complete=false;const item=TUTORIAL_LEVELS[level].steps[step];panel.querySelector('[data-skip]').hidden=item[2]==='victory';panel.querySelector('[data-progress]').textContent=TUTORIAL_LEVELS[level].title+' · Step '+(step+1)+' of '+TUTORIAL_LEVELS[level].steps.length;panel.querySelector('[data-title]').textContent=item[0];panel.querySelector('[data-instruction]').textContent=formatText(item[1]);panel.querySelector('[data-result]').textContent='';panel.querySelector('[data-next]').disabled=item[2]!=='continue';panel.querySelector('[data-next]').textContent='Continue';}
 function startLevel(index){const first=!active&&!leaving;leaving=false;welcome.close();active=true;panel.hidden=false;level=index;step=0;beginLevel(level,first);showStep();}
 function next(){if(++step<TUTORIAL_LEVELS[level].steps.length)showStep();else if(level+1<TUTORIAL_LEVELS.length)startLevel(level+1);else finish(true);}
 const tabs=panel.querySelector('.tutorial-levels');TUTORIAL_LEVELS.forEach((l,i)=>{const b=document.createElement('button');b.textContent=String(i+1);b.title=l.title;b.setAttribute('aria-label',l.title);b.onclick=()=>startLevel(i);tabs.append(b);});
 welcome.querySelector('[data-start]').onclick=()=>startLevel(0);welcome.querySelector('[data-remind]').onclick=()=>close('remind');welcome.querySelector('[data-dismiss]').onclick=()=>close('dismiss');welcome.addEventListener('cancel',e=>{e.preventDefault();close('remind');});
 panel.querySelector('[data-next]').onclick=()=>{if(complete||TUTORIAL_LEVELS[level].steps[step][2]==='continue')next();};panel.querySelector('[data-skip]').onclick=()=>{if(TUTORIAL_LEVELS[level].steps[step][2]!=='victory')next();};panel.querySelector('[data-retry]').onclick=()=>startLevel(level);panel.querySelector('[data-exit]').onclick=()=>finish(false);
 return {get active(){return active||welcome.open;},restart(){if(active)startLevel(level);},open:present,autoOpen(){if(tutorialPreference(document.cookie)!=='dismiss')present();},notify(event){if(active)events.add(event);},update(s){if(!active||complete)return;const kind=TUTORIAL_LEVELS[level].steps[step][2];if(tutorialStepDone(kind,events,s,baseline)){complete=true;panel.querySelector('[data-result]').textContent='✓ Step complete';panel.querySelector('[data-next]').disabled=false;}else if(kind==='victory'&&['defeat','draw'].includes(s.status))panel.querySelector('[data-result]').textContent='Encounter ended. Restart this level to try again.';},stop(){leaving=false;active=false;complete=false;events.clear();panel.hidden=true;if(welcome.open){welcome.close();resumePrompt();}}};
}

