import {createBreakaway} from './breakaway-view.js';

// Short excerpts from the project reference EPUB, chapters 19 and 23.
// Keep narration separate from simulation state and instructions.
export const chapters={
 intro:{
  title:'Act 1 · Break for open sky',
  text:'“Sedna hangs in the air over us, slightly translucent—a rusty, cratered sphere the size of a geckoball. Around it, a cloud of tiny bright stars, fusion drive flames, marked with distance and acceleration vectors, labels, traces of projected flight paths, countdown timers to firing range.”',
  source:'Devon Eriksen · Theft of Fire · Chapter 19',
  orders:'Miranda is safely aboard. White Cat is coasting in low orbit over Sedna. Three torch ships will clear the horizon in about 30 seconds. Another 21 are closing from farther out. Break orbit and find a course no pursuer can intercept. Keep your drive and all six sensor clusters intact. You and Miranda can sustain 5.5 g. Their crews can take 4 g.',
  action:'Take the helm'
 },
 outage:{
  title:'Act 2 · Drive failure',
  text:'“That, in other words, is when the damn engine cuts out. At first I don’t even register that this is a bad thing. I’m in the zone, thinking I’m invincible, thinking I’m god, so full of myself I’d be laughing out loud if only the crushing weight on my chest would let me, and then, suddenly, that crushing weight is just... gone.”',
  source:'Devon Eriksen · Theft of Fire · Chapter 19',
  orders:'Minutes pass without thrust. Leela gets the drive back, but the fleet is closing again. One ship is launching CHAMP salvos. A direct CHAMP hit permanently disables White Cat. Shoot one down to trigger its EMP. An EMP or nuclear flash can blind the whole formation. Give Leela the helm before the sensors recover.',
  action:'Resume flight'
 },
 signal:{
  title:'Act 3 · Universal Solution',
  text:'“Leela is right. Everyone has found us. And I mean everyone. The sky is full of fusion-drive tracks, burning bright, pumping out visible light, radio noise, neutron radiation, rapidly decaying neutrinos. And every single one of them is pointed at us. Straight at us.”',
  source:'Devon Eriksen · Theft of Fire · Chapter 23',
  orders:"Hours into the coast, the Snark is inexplicably broadcasting through the White Cat's hull. Every ship is now aimed directly at your position, with a nearby cluster posing the most significant threat. Destroy the nearby cluster and use the EMP from a nuclear explosion to gain ground.",
  action:'Engage the mining torchship'
 },
 victory:{
  title:'Victory',
  text:'The mining torchship’s drive core goes up. For a few seconds the whole sky goes blind. Leela points White Cat at open sky and lights the drive. By the time the others find you again, the gap is widening.',
  orders:'Read the rest of Theft of Fire by Devon Eriksen to find out what happens to Marcus, Miranda and Leela.',
  action:'Fly again'
 },
 disabled:{
  title:'White Cat disabled',
  text:'The CHAMP missile hit White Cat directly. The drive, weapons and sensors are permanently offline.',
  orders:'Intercept a CHAMP with railgun fire to trigger its EMP before impact.',
  action:'Retry encounter'
 },
 defeat:{
  title:'Escape failed',
  text:'White Cat can no longer make a clean getaway.',
  orders:'Keep the engine online and protect the optical and ranging instruments in every sector during the chase.',
  action:'Retry encounter'
 }
};

export function createHeistUI({retry,menu,cruise,pause}){
 const root=document.createElement('div');
 root.id='heist';root.hidden=true;
 root.innerHTML=`<div class="heist-page"><section>
  <div class="eyebrow">SEDNA &nbsp; / &nbsp; WHITE CAT</div>
  <h1></h1><blockquote></blockquote><small></small><p></p>
  <button class="primary" data-next></button> <button data-menu>Main menu</button>
 </section></div>
 <div class="breakaway" hidden>
  <canvas aria-label="White Cat pulls ahead of the pursuit fleet over Sedna"></canvas>
  <div class="breakaway-top">
   <span>SEDNA &nbsp; / &nbsp; ACT 1</span>
   <div><button data-pause>Pause</button> <button data-skip>Skip burn</button></div>
  </div>
  <div class="breakaway-bottom">
   <span data-lead></span><time></time>
   <div data-progress></div>
  </div>
 </div>
 <div class="heist-orders"><span></span> <button data-cruise>Set 5.5 g</button></div>
 <button data-leela>Ask Leela to blast the ship in a random direction (press L)<br><strong></strong></button>`;
 document.body.append(root);
 const find=selector=>root.querySelector(selector);
 let phase,proceed,leela=false,cutAt;
 const filmRoot=find('.breakaway'),pauseButton=find('[data-pause]'),skipButton=find('[data-skip]');
 const orderText=find('.heist-orders span');
 let film,skip=false;
 pauseButton.onclick=pause;
 skipButton.onclick=()=>{skip=true;};
 const ask=find('[data-leela]');
 ask.onclick=()=>{if(!root.hidden&&!ask.hidden)leela=true;};
 find('[data-menu]').onclick=menu;
 find('[data-cruise]').onclick=cruise;
 find('[data-next]').onclick=()=>{
  if(phase==='victory')retry();
  else proceed=phase;
 };
 function reset(){
  film=null;skip=false;filmRoot.hidden=true;
  root.hidden=true;phase=proceed=cutAt=null;root.classList.remove('heist-cut');leela=false;
  document.body.classList.remove('heist-camera');
 }
 function update(h,dt,paused,radius){
  if(!h){if(!root.hidden)reset();return;}
  root.hidden=false;
  if(h.phase==='outage'&&phase!=='outage'&&h.breakaway){
   if(!film){
    film=createBreakaway(filmRoot,h.breakaway,radius);
    filmRoot.hidden=false;
    find('.heist-page').hidden=find('.heist-orders').hidden=ask.hidden=true;
   }
   pauseButton.textContent=paused?'Resume':'Pause';
   skipButton.disabled=paused;
   if(film.draw(paused?0:dt,skip))return true;
   filmRoot.hidden=true;film=null;skip=false;
  }
  if(h.phase==='defeat'&&h.failureAge<3-1e-8){
   ask.hidden=true;
   find('.heist-orders').hidden=true;
   return;
  }
  if(h.phase==='signal'&&phase!=='signal'){
   cutAt??=performance.now();
   if(performance.now()-cutAt<1100){
    root.classList.add('heist-cut');
    orderText.textContent='DRIVE OFFLINE';
    return;
   }
   root.classList.remove('heist-cut');
  }
  if(phase!==h.phase){
   phase=h.phase;proceed=null;leela=false;
   const page=chapters[h.champHit?'disabled':phase],scene=['spin','burn','escape'].includes(phase);
   document.body.classList.toggle('heist-camera',scene);
   find('.heist-page').hidden=!page;
   find('.heist-orders').hidden=!!page;
   find('[data-cruise]').hidden=scene;
   if(page){
    find('h1').textContent=page.title;
    find('blockquote').textContent=page.text;
    find('small').textContent=page.source||'';
    find('p').textContent=page.orders;
    find('[data-next]').textContent=page.action;
   }
  }
  ask.hidden=phase!=='fight'||h.window<=0;
  if(!ask.hidden)find('strong').textContent=h.window.toFixed(1)+' s';
  else leela=false;
  orderText.textContent=({chase:'Act 1 · '+(h.escapeGoal||'Break orbit'),fight:'Act 2 · Intercept a CHAMP',ambush:'Act 3 · Destroy the mining torchship',escape:'Leela has control · Burning clear',spin:'Leela has control · Reorienting',burn:'MAX BURN'})[phase]||'';
 }
 return {update,reset,get playing(){return !!film;},get waiting(){return !!film||phase==='outage'&&!proceed;},ask:()=>ask.click(),command:()=>({proceed,leela})};
}
