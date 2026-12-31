// Wire IDs select local assets only. Unknown IDs fall back to White Cat.
const ships=[
 ['white-cat','White Cat','Cargo ship','./assets/white-cat-foundry/swivel-variant/Foundry'],
 ['Fast-Burn-Liner','Fast-Burn Liner','Passenger liner'],
 ['Heian-Maru','Heian Maru','Dronescoop carrier'],
 ['Ice-Tow','Ice-Tow','Twin-drive tractor'],
 ['Tuf-Voyaging','Tuf Voyaging','Grapple ship'],
 ['Lonestar','Lonestar Security','Slate C patrol ship'],
 ['Black-Cat','Black Cat','Cargo ship'],
 ['Sweaty','Mining torchship','Grapple miner']
];
export const FLEET=ships.map(([id,name,role,path])=>{
 const base=path||'./assets/foundry-animated/'+id+'/'+id;
 return {id,name,role,url:base+'.glb',image:base+'.png'};
});
export const shipModel=id=>FLEET.find(ship=>ship.id===id)||FLEET[0];
export const carriesMissiles=(model,scenario)=>model==='Lonestar'||model==='Heian-Maru'||model==='Fast-Burn-Liner'||
 (model==='white-cat'&&scenario==='flight-school');
export const missileLaunchInterval=model=>model==='Lonestar'?5:20;
export function missileLoadout(model,scenario){
 return carriesMissiles(model,scenario)?{conventional:12,nuclear:4,emp:8}:{conventional:0,nuclear:0,emp:0};
}
export const hasCatHull=model=>model.id==='white-cat'||model.id==='Black-Cat';
// These AI freighters maintain a steady outbound course under fire.
export const fliesOutbound=model=>model==='Heian-Maru'||model==='Ice-Tow';
// Least fragment grade that can penetrate this hull in the damage model.
export const penetratingSize=model=>model==='Lonestar'?'large':'medium';
