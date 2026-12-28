import {add,sub,scale,dot,unit,len} from './flight.js';
export const TUTORIAL_COOKIE='white_cat_flight_tutorial';
export function tutorialPreference(cookies=''){const pair=cookies.split(';').map(s=>s.trim()).find(s=>s.startsWith(TUTORIAL_COOKIE+'='));return pair?.slice(TUTORIAL_COOKIE.length+1)==='dismiss'?'dismiss':'remind';}
export function preferenceCookie(value,path='/'){return TUTORIAL_COOKIE+'='+(value==='dismiss'?'dismiss':'remind')+'; Max-Age=31536000; Path='+path+'; SameSite=Lax';}

export const LESSONS=[
 ['Welcome aboard',"This is a combat game flying spaceships with realistic orbital mechanics in 3-dimensional space using weapons designed for long-range space distances. Your ship is a rocket with a shotgun turret, in other words. This tutorial will walk you through the basic controls."],
 ['Three views, one ship',"There are 3 different view panes, each provides a different perspective of your ship.",null,'pilot combat map'],
 ['Pilot view',"First viewpane is the forward view pane. It points the direction the ship is facing, shows the direction of velocity, and has marks that show the direction of the horizon of the nearest celestial body. These marks form the attitude ladder. The 0° line is the horizon, and each step is 10°.",null,'pilot'],
 ['Combat view',"Next viewpane is the combat view pane. It shows your ship and nearby enemy ships with useful targeting information. It can be rotated by holding right-click and dragging the mouse. Rotate it now.",'combat','combat'],
 ['Orbital map',"The final viewpane is the minimap viewpane. Its purpose is to give a sense of where the different ships are relative to each other and where their current velocities will take them. It can also be rotated by holding right-click and dragging. Rotate it now.",'map','map'],
 ['Point the nose',"To change the attitude of your ship, use asdw to move the nose left, down, right, or up. These adjustments are most obvious in the forward viewpane. Try it out now.",'attitude','pilot'],
 ['Roll',"You can also roll your ship with q or e. Try it out now.",'roll','pilot'],
 ['Set 20% thrust',"You control the engine of your ship with Lshift to increase thrust and z to decrease thrust. X will cut thrust to zero immediately. Try setting the engine to 20% thrust",'throttle','pilot'],
 ['Watch your crew',"Your crew can only handle so much acceleration before they black out. Your ship can detect this, and will cut the engine if your pilot blacks out. You can see crew vitals here",null,'crewButton'],
 ['Change your velocity',"You fly the ship by pointing in the direction you want to accelerate while the engine is on. Use the thrust controls and attitude controls to adjust the ships velocity to the target velocity",'velocity','pilot'],
 ['Railgun dispersion',"Your primary weapon is your railgun. Your railgun works by firing a slug that will break apart into smaller pieces when it gets closer to the target, casting a wave of fragment hail towards the target. You can control the spread of the fragments by rolling the mouse wheel, but a larger spread means a lower chance of hitting the target.",null,'combat'],
 ['Fragmentation',"You can also control the fragmentation size of your railgun. Coarse fragments will penetrate any hull, but there are fewer of them. moderate fragments will penetrate most hulls, and fine fragments usually don't penetrate a hull but will destroy sensors and equipment on the exterior of the ship. Fine fragments are good for disabling the capabilities of a target.",null,'size'],
 ['Shape the shot',"As a rule of thumb, coarse fragments require a 100 meter dispersion to always hit a ship, moderate fragments require a 300 meter dispersion to always hit a ship, and fine fragments require a 500 meter dispersion to always hit a ship. change the dispersion and fragmentation of your railgun.",'pattern','size spreadValue'],
 ['Lock the marked ship',"Your railgun aims at the mouse cursor in the combat view, unless you select a ship to target. You can also click on a ship in the minimap or the combat view, and the railgun will automatically point the railgun at the intercept point for current velocities. left clicking anywhere in the combat view pane will deselect the target and point the railgun at the cursor. Try aiming at the marked enemy ship.",'lock'],
 ['Fire the railgun',"You fire your railgun by pressing space bar. Your railgun can overheat if you fire too rapidly. Fire on an enemy ship, do your best to hit it",'fire','fire'],
 ['Intercept a missile',"Some ships have missiles. Missiles can be shot down with your railgun. Shoot down the incoming missile.",'intercept'],
 ['Fire a missile',"If your ship has missiles, you can fire missiles back by pressing G. There are 3 types of missiles. Nuclear, which are meant to destroy. CHAMP, which are meant to disable with an electro-magnetic pulse, and Conventional, which are meant to destroy but not as thoroughly as nuclear missiles. Fire a missile back by targeting the enemy ship and pressing G.",'launch','launch'],
 ['Flight school complete',"This concludes the tutorial. See you, space cowboy."]
];

// Keep the author's key names and casing unless the player changed a control.
export function lessonText(copy,formatText){
 const aliases={asdw:'ASDW',q:'Q',e:'E',Lshift:'Left Shift',z:'Z','space bar':'Space'};
 return copy.replace(/\b(asdw|q|e|Lshift|z|space bar|X|G|right-click|left clicking)\b/g,word=>{
  if(word==='asdw'){
   const keys=[...aliases.asdw].map(key=>formatText(key));
   return keys.join('')===aliases.asdw?word:keys.join(', ');
  }
  if(word==='left clicking')return formatText('left-click')==='left-click'?word:'right clicking';
  const key=aliases[word]??word;
  const label=formatText(key);
  return label===key?word:label;
 });
}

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
  find('[data-instruction]').textContent=lessonText(copy,formatText);
  find('.lesson-copy').scrollTop=0;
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
