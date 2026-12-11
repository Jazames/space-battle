// Derive debrief only from information already visible to this player.
export function matchSummary(s){
 const own=s.own;
 return {outcome:s.status,seconds:s.time,shots:own.shotsFired||0,hull:Math.max(0,own.hull),survivors:(own.crew||[]).filter(c=>c.health>0).length,crew:(own.crew||[]).length};
}
export function createMatchResults({retry,menu,now=()=>performance.now()}){
 const panel=document.createElement('section');panel.id='matchResults';panel.hidden=true;panel.setAttribute('aria-label','Match results');panel.innerHTML='<h2></h2><p data-stats></p><button data-retry>Fly again</button> <button data-menu>Main menu</button><p data-host></p>';document.body.append(panel);
 let result=null,endedAt=0;
 panel.querySelector('[data-retry]').onclick=retry;panel.querySelector('[data-menu]').onclick=menu;
 return {reset(){result=null;panel.hidden=true;},update(s,{guest=false,suppressed=false}={}){
  if(suppressed||s.status==='active'){panel.hidden=true;return;}
  if(!result){result=matchSummary(s);endedAt=now();}
  result.outcome=s.status;
  if(now()-endedAt<1500)return;
  panel.hidden=false;panel.querySelector('h2').textContent={victory:'Victory',defeat:'Vessel lost',draw:'Mutual destruction'}[result.outcome]||'Match ended';
  panel.querySelector('[data-stats]').textContent=Math.floor(result.seconds/60)+'m '+Math.floor(result.seconds%60)+'s · '+result.shots+' railgun shots · '+Math.round(result.hull)+'% hull · '+result.survivors+'/'+result.crew+' crew surviving';
  panel.querySelector('[data-retry]').disabled=guest;panel.querySelector('[data-host]').textContent=guest?'The host can start a rematch.':'';
 }};
}
