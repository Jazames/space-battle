import {createSimulationRunner} from './simulation-runner.js';
const run=createSimulationRunner();self.onmessage=({data})=>{try{const result=run(data);if(result)self.postMessage(result);}catch(error){self.postMessage({generation:data.generation,error:error.message});}};
