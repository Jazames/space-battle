import {PeerLink} from './network.js';
import {shipModel} from './fleet.js';

export const seats=['enemy','guest2','guest3'];
const format='white-cat/room/1';
const uuid=()=>crypto.randomUUID();
const validId=value=>typeof value==='string'&&/^[0-9a-f-]{36}$/.test(value);

export function readCode(text,type){
 let code;
 try{
  if(typeof text!=='string'||text.length>256*1024)throw Error();
  code=JSON.parse(text);
 }catch{throw Error('Paste the complete signaling JSON from the other pilot.');}
 if(code?.format!==format||code.type!==type||!validId(code.room)||!validId(code.invite)||
    !Array.isArray(code.signals)||code.signals.length<1||code.signals.length>seats.length||
    code.signals.some(s=>typeof s!=='string'||s.length>64000)||
    type==='return'&&!validId(code.pilot)){
  throw Error(type==='invite'?'Use the invite code from the host.':'Use the return code from a joining pilot.');
 }
 return code;
}

// Each offer owns its own browser-generated ICE credentials and data channel.
// A guest answers every offer. Only the host commits a slot, so simultaneous
// replies need no coordination and can be accepted in any order.
export class HostRoom{
 constructor({room=uuid(),model,roster=[],locked=false,onState=()=>{},onMessage=()=>{},Link=PeerLink}={}){
  this.room=room;this.model=shipModel(model).id;this.roster=roster;this.locked=locked;
  this.onState=onState;this.onMessage=onMessage;this.Link=Link;
  this.links=new Map();this.pending=[];
 }
 get ready(){return this.roster.length>0&&this.links.size===this.roster.length&&this.roster.every(p=>this.links.get(p.id)?.state==='connected');}
 get models(){return Object.fromEntries([['player',this.model],...this.roster.map(p=>[p.id,p.model])]);}
 broadcast(message){for(const link of this.links.values())link.send(message);}
 cancelOffers(){
  this.invite=null;
  for(const peer of this.pending)peer?.close();
  this.pending=[];
 }
 close(){
  this.cancelOffers();
  for(const [id,peer] of this.links){this.links.delete(id);peer.close();}
 }
 async offer({single=false}={}){
  this.cancelOffers();
  for(const [id,peer] of this.links)if(peer.state!=='connected'){
   this.links.delete(id);peer.close();
  }
  const available=(this.locked?this.roster.length:seats.length)-this.links.size;
  const count=single?Math.min(available,1):available;
  if(count<=0)throw Error('All pilots are connected.');
  const invite=this.invite=uuid();
  const pending=this.pending=Array.from({length:count},()=>new this.Link());
  try{
   const signals=await Promise.all(pending.map(async peer=>{
    peer.localModel=this.model;
    const offer=JSON.parse(await peer.host());
    // With a shared invite, competing ICE checks can bind a slot to the
    // wrong guest before the host has even chosen an answer. Withhold
    // host candidates. Only the selected guest gets a connectivity check
    // and learns the host's address from that check (peer-reflexive ICE).
    if(count>1)offer.sdp=offer.sdp.replace(/^a=(?:candidate:.*|end-of-candidates)\r?\n/gm,'');
    return JSON.stringify(offer);
   }));
   if(this.invite!==invite)throw Error('Invite replaced.');
   return JSON.stringify({format,type:'invite',room:this.room,invite,signals});
  }catch(e){if(this.invite===invite)this.cancelOffers();throw e;}
 }
 cancelAttempt(pilot){
  for(const [id,link] of this.links)if(link.pilot===pilot&&link.state!=='connected'){
   this.links.delete(id);link.close();
  }
 }
 async accept(text){
  const code=readCode(text,'return');
  if(code.room!==this.room||code.invite!==this.invite||code.signals.length!==this.pending.length)
   throw Error('This return code belongs to a different invite. Send the current invite again.');
  if(Array.from(this.links.values()).some(link=>link.pilot===code.pilot))throw Error('This pilot is already connected or connecting.');
  const member=this.roster.find(p=>p.pilot===code.pilot);
  if(this.locked&&!member)throw Error('Only returning pilots can rejoin this match. Use the original browser.');
  const id=member?.id??seats.find(s=>!this.links.has(s)&&!this.roster.some(p=>p.id===s));
  const index=this.pending.findIndex(peer=>peer?.state==='awaiting-answer');
  if(!id||index<0)throw Error('No open slots in this invite. Check the roster or create a fresh invite.');
  const link=this.pending[index];
  link.pilot=code.pilot;this.links.set(id,link);this.pending[index]=null;
  link.onMessage=data=>{if(this.links.get(id)===link)this.onMessage(id,data);};
  link.onState=(state,detail)=>{
   if(this.links.get(id)!==link)return;
   if(state==='connected'&&!this.roster.some(p=>p.id===id)){
    this.roster.push({id,pilot:code.pilot,model:link.remoteModel});
   }
   if(state==='closed'||state==='error')this.links.delete(id);
   this.onState(state,detail,id,link.pilot);
  };
  try{await link.accept(code.signals[index]);}
  catch(error){
   if(this.links.get(id)===link)this.links.delete(id);
   if(link.state==='awaiting-answer'&&this.invite===code.invite)this.pending[index]=link;
   else link.close();
   throw error;
  }
 }
}

export class GuestRoom{
 constructor({model,pilot=uuid(),onState=()=>{},onMessage=()=>{},Link=PeerLink}={}){
  this.model=shipModel(model).id;this.pilot=pilot;this.Link=Link;
  this.onState=onState;this.onMessage=onMessage;this.links=[];
 }
 get ready(){return this.peer?.state==='connected';}
 send(message){return this.peer?.send(message);}
 close(){
  const old=this.links;this.links=[];this.peer=null;
  for(const link of old)link.close();
 }
 async join(text){
  const {room,invite,signals}=readCode(text,'invite');
  this.room=room;
  const links=this.links=signals.map(()=>new this.Link());
  try{
   const answers=await Promise.all(links.map(async(link,i)=>{
    link.localModel=this.model;
    link.onMessage=message=>{if(link===this.peer)this.onMessage(message);};
    link.onState=(state,detail)=>{
     if(!this.links.includes(link))return;
     if(state==='connected'&&!this.peer){
      this.peer=link;this.links=[link];
      for(const other of links)if(other!==link)other.close();
     }
     if(link===this.peer||links.every(p=>['closed','error'].includes(p.state)))this.onState(state,detail);
    };
    return link.join(signals[i]);
   }));
   if(this.links!==links)throw Error('Join cancelled.');
   return JSON.stringify({format,type:'return',room,invite,pilot:this.pilot,signals:answers});
  }catch(error){this.close();throw error;}
 }
}
