import {createRenderer} from './render.js';
const renderer=createRenderer(document.getElementById('space')),B=globalThis.BABYLON;
const state={time:0,own:{position:[0,0,0],forward:[1,0,0],up:[0,1,0],hull:100,thrust:60,gunAzimuth:0,gunElevation:0},contact:{position:[100000,0,0],firm:false,hull:0},projectiles:[],effects:[]};
let view='side';
function update(){renderer.render(state);renderer.drawViews();document.getElementById('status').textContent=`${view} · thrust ${state.own.thrust.toFixed(2)} m/s² · gun azimuth ${state.own.gunAzimuth.toFixed(2)}, elevation ${state.own.gunElevation.toFixed(2)} rad`;}
function setView(name){view=name;renderer.camera.target=new B.Vector3(-30,0,0);renderer.camera.radius=name==='rear'?400:500;renderer.camera.alpha={side:Math.PI/2,rear:Math.PI,front:0,quarter:2.4}[name];renderer.camera.beta=name==='quarter'?1.1:Math.PI/2;update();}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));document.querySelectorAll('[data-thrust]').forEach(b=>b.onclick=()=>{state.own.thrust=Number(b.dataset.thrust);update();});document.getElementById('gun').onclick=()=>{state.own.gunAzimuth=state.own.gunAzimuth?0:.6;state.own.gunElevation=state.own.gunElevation?0:.3;update();};
setView('side');setInterval(update,100);
import {loadWhiteCatAssets} from './white-cat.js';
loadWhiteCatAssets(renderer.scene).then(asset=>{const p=document.createElement('pre');p.textContent=JSON.stringify({scale:asset.scale,centerY:asset.centerY,pivots:asset.pivots,bounds:asset.bounds,engine:asset.engineCenter},null,2);document.querySelector('nav').append(p);});
import {muzzlePosition} from './ship-geometry.js';
const marker=B.MeshBuilder.CreateSphere('Physics muzzle marker',{diameter:2},renderer.scene),mat=new B.StandardMaterial('Physics muzzle cyan',renderer.scene);mat.emissiveColor=new B.Color3(0,1,1);marker.material=mat;marker.renderingGroupId=2;
renderer.scene.onBeforeRenderObservable.add(()=>{const a=state.own.gunAzimuth,e=state.own.gunElevation;state.own.gunDirection=[Math.cos(e),Math.cos(a)*Math.sin(e),-Math.sin(a)*Math.sin(e)];marker.position.set(...muzzlePosition(state.own));});
mat.useLogarithmicDepth=true;
mat.disableDepthTest=true;marker.renderingGroupId=3;
const dot=document.createElement('span');dot.textContent='⊕ physics muzzle';dot.style.cssText='position:fixed;color:cyan;font:12px system-ui;pointer-events:none';document.body.append(dot);setInterval(()=>{const p=renderer.project(muzzlePosition(state.own),[0,0,0]);dot.style.left=p.x+'px';dot.style.top=p.y+'px';},100);
