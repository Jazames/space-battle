import {add,sub,scale,dot,unit,len} from './flight.js';
export const TUTORIAL_COOKIE='white_cat_flight_tutorial';
export function tutorialPreference(cookies=''){const pair=cookies.split(';').map(s=>s.trim()).find(s=>s.startsWith(TUTORIAL_COOKIE+'='));return pair?.slice(TUTORIAL_COOKIE.length+1)==='dismiss'?'dismiss':'remind';}
export function preferenceCookie(value,path='/'){return TUTORIAL_COOKIE+'='+(value==='dismiss'?'dismiss':'remind')+'; Max-Age=31536000; Path='+path+'; SameSite=Lax';}

export const LESSONS=[
 ['Welcome aboard','Fight at long range in three dimensions with realistic orbital mechanics. Your ship is a rocket with a shotgun turret. Let’s learn to fly it.'],
 ['Three views, one ship','Pilot looks ahead. Combat shows the fight. The map shows where everyone is going.',null,'pilot combat map'],
 ['Pilot view','Look straight along the nose. The cyan VEL marker shows your travel direction. The pitch ladder marks the local horizon.',null,'pilot'],
 ['Combat view','See your ship, enemy tracks and intercepts. Right-drag in Combat to orbit the camera without steering.','combat','combat'],
 ['Orbital map','Dots show nearby ships. Dotted curves predict their coasting paths. Right-drag the map to rotate it independently.','map','map'],
 ['Point the nose','Try A and D to turn left and right, then W and S to pitch up and down. Watch the pilot view.','attitude','pilot'],
 ['Roll','Use Q and E to roll in both directions. Watch the horizon turn in the pilot view.','roll','pilot'],
 ['Set 20% thrust','Hold Left Shift to increase thrust or Z to decrease it. Release to hold the setting. X cuts thrust immediately.','throttle','pilot'],
 ['Watch your crew','Too much acceleration can cause blackout. The drive cuts off automatically if the pilot passes out. Check crew vitals below.',null,'crewButton'],
 ['Change your velocity','Point beyond the green target and apply thrust. Watch cyan VEL slide toward it. Press X to coast when you’re within 5°.','velocity','pilot'],
 ['Railgun dispersion','A slug breaks into a cloud of fragments. Scroll over Combat to change its diameter at the target. Wider dispersion leaves bigger gaps.',null,'combat'],
 ['Fragmentation','Coarse fragments pierce any hull. Moderate pierces most. Fine sends many more fragments to disable exposed equipment and sensors.',null,'size'],
 ['Shape the shot','Start with 100 m coarse, 300 m moderate or 500 m fine. Scroll in Combat to change dispersion and press V to change fragmentation.','pattern','size spreadValue'],
 ['Lock the marked ship','Left-click the marked ship in Combat or on the map to aim ahead of it. Left-click empty space in Combat to return to cursor aim.','lock'],
 ['Fire the railgun','Wait for the barrel to line up, then press Space to hit the marked ship. Short bursts prevent overheating.','fire','fire'],
 ['Intercept a missile','Missiles can be shot down. You’re coasting with fine fragmentation at 100 m. Click the red alert to aim, then fire with Space. Misses retry.','intercept'],
 ['Fire a missile','Select the marked ship and press G. Nuclear destroys, CHAMP disables with an EMP, and conventional does less damage than nuclear.','launch','launch'],
 ['Flight school complete','This concludes the tutorial. See you, space cowboy.']
];

export function velocityGoal(own){
 const v=unit(len(own.velocity)>0?own.velocity:own.forward),out=unit(own.position);
 let lateral=sub(out,scale(v,dot(v,out)));
 if(len(lateral)<1e-6){
  const axis=Math.abs(v[1])<.9?[0,1,0]:[1,0,0];
  lateral=sub(axis,scale(v,dot(v,axis)));
 }
 return add(scale(v,Math.cos(Math.PI/6)),scale(unit(lateral),.5));
}
export function angleToGoal(own,goal){
 return Math.acos(Math.max(-1,Math.min(1,dot(unit(own.velocity),goal))))*180/Math.PI;
}
const gestures={attitude:['KeyA','KeyD','KeyW','KeyS'],roll:['KeyQ','KeyE'],pattern:['spread','KeyV'],combat:['combat'],map:['map']};
export function tutorialStepDone(kind,events,s,baseline,selected){
 if(gestures[kind])return gestures[kind].every(key=>events.has(key));
 switch(kind){
  case 'throttle':return s.own.throttle>=.17-1e-8&&s.own.throttle<=.30+1e-8;
  case 'velocity':return angleToGoal(s.own,baseline.goal)<=5+1e-8;
  case 'lock':return selected==='enemy';
  case 'fire':return (s.own.shotsFired||0)>baseline.shots;
  case 'intercept':return s.school.interceptions>0;
  case 'launch':return s.school.launches>baseline.launches;
  default:return true;
 }
}

export function createTutorial({beginFlight,pausePrompt,resumePrompt,getSnapshot,onExit,formatText,onLesson}){
 const welcome=document.createElement('dialog');
 welcome.id='tutorialWelcome';
 welcome.setAttribute('aria-labelledby','tutorialWelcomeTitle');
 welcome.innerHTML='<div class="eyebrow">WHITE CAT · FLIGHT SCHOOL</div><h2 id="tutorialWelcomeTitle">Your first flight</h2><p>Learn to steer, aim and intercept a missile in one practice flight. Use Next whenever you’re ready. A checkmark confirms each exercise.</p><button data-start class="primary">Start tutorial</button><div class="tutorial-preferences"><button data-remind>Remind me next time</button><button data-dismiss>Don’t tell me how to fly</button></div>';
 const panel=document.createElement('section');
 panel.id='flightTutorial';panel.hidden=true;panel.setAttribute('aria-label','Flight tutorial');
 panel.innerHTML=`<div class="lesson-meter"><div class="eyebrow">FLIGHT SCHOOL</div>
 <span data-progress></span><progress max="${LESSONS.length}"></progress></div>
 <div class="lesson-copy" aria-live="polite"><h2 data-title></h2><p data-instruction></p></div>
 <div class="lesson-actions"><div><span data-result role="status"></span><button data-next class="primary">Next</button></div><small></small></div>
 <button data-exit aria-label="Exit tutorial" title="Exit tutorial">×</button>`;
 document.body.append(welcome,panel);
 const find=sel=>panel.querySelector(sel);
 const path=new URL('.',location.href).pathname;
 let active=false,index=0,events=new Set(),baseline={},complete=false;
 const kind=()=>active?LESSONS[index][2]:null;
 const firing=()=>['fire','intercept'].includes(kind());
 function dismiss(value){
  try{document.cookie=preferenceCookie(value,path);}catch{}
  welcome.close();resumePrompt();
 }
 function present(){
  if(active||welcome.open)return;
  pausePrompt();welcome.showModal();
 }
 function clearHighlight(){
  document.querySelectorAll('.lesson-highlight').forEach(el=>el.classList.remove('lesson-highlight'));
 }
 function stop(){
  clearHighlight();active=false;panel.hidden=true;document.body.classList.remove('in-school');
  if(welcome.open){welcome.close();resumePrompt();}
 }
 function finish(){stop();onExit();}
 function refresh(){
  if(!active)return;
  const [title,copy]=LESSONS[index];
  find('[data-title]').textContent=title;
  find('[data-instruction]').textContent=formatText(copy);
  find('[data-progress]').textContent=String(index+1).padStart(2,'0')+' / '+LESSONS.length;
  find('progress').value=index+1;
  find('small').textContent=formatText(firing()?'Enter':'Space or Enter');
  find('[data-next]').textContent=index===LESSONS.length-1?'Finish':'Next';
 }
 function update(s,selected){
  if(!active||!s.school)return;
  const action=kind();
  complete ||= tutorialStepDone(action,events,s,baseline,selected);
  const required=gestures[action];
  let status='';
  if(required?.length>1)status=required.filter(key=>events.has(key)).length+'/'+required.length;
  if(baseline.goal)status=Math.ceil(angleToGoal(s.own,baseline.goal))+'°';
  if(action==='fire'&&s.school.hits>baseline.hits)status='Hit';
  const result=find('[data-result]');
  const label=complete?(status==='Hit'?'Hit ✓':'✓'):status;
  if(result.textContent!==label)result.textContent=label;
  result.classList.toggle('done',complete);
  result.setAttribute('aria-label',complete?'Complete':status||'Practice');
 }
 function showStep(){
  clearHighlight();events.clear();complete=false;
  const s=getSnapshot();
  baseline={shots:s.own.shotsFired||0,hits:s.school.hits,launches:s.school.launches};
  if(kind()==='velocity')baseline.goal=velocityGoal(s.own);
  for(const id of LESSONS[index][3]?.split(' ')||[])document.getElementById(id).classList.add('lesson-highlight');
  refresh();onLesson(kind(),s);update(s);
 }
 function next(){
  if(!active)return;
  if(index===LESSONS.length-1){finish();return;}
  index++;showStep();
 }
 function start(){
  if(welcome.open)welcome.close();
  beginFlight(!active);
  active=true;index=0;panel.hidden=false;document.body.classList.add('in-school');
  showStep();
 }
 welcome.querySelector('[data-start]').onclick=start;
 welcome.querySelector('[data-remind]').onclick=()=>dismiss('remind');
 welcome.querySelector('[data-dismiss]').onclick=()=>dismiss('dismiss');
 welcome.addEventListener('cancel',e=>{e.preventDefault();dismiss('remind');});
 find('[data-next]').onclick=()=>{find('[data-next]').blur();next();};
 find('[data-exit]').onclick=finish;
 return {get active(){return active||welcome.open;},get exercise(){return kind();},
  get goal(){return active?baseline.goal:null;},get firing(){return firing();},
  restart(){if(active)start();},open:present,autoOpen(){if(tutorialPreference(document.cookie)!=='dismiss')present();},
  advance(code,repeat){
   if(!active||!(code==='Enter'||(code==='Space'&&!firing())))return false;
   if(!repeat)next();
   return true;
  },
  notify(event){if(active)events.add(event);},update,refresh,stop};
}
