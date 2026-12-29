import {createSimulationRunner} from './simulation-runner.js';
import {transferBuffers} from './projectile-snapshot.js';
const run=createSimulationRunner({pack:true});
self.onmessage=({data})=>{
 try{
  const result=run(data);
  if(result)self.postMessage(result,transferBuffers(result));
 }catch(error){
  self.postMessage({generation:data.generation,error:error.message});
 }
};
