import { loadRecord } from './dataset.js';
import { buildGraph } from './roadGraph.js';
import { route } from './route.js';

let source;
self.onmessage=async({data:{version,from,to,mode,id}})=>{
  try {
    source??=loadRecord(version,'graph');
    const graph=buildGraph(await source,mode);
    self.postMessage({id,result:route(graph,from,to,mode)});
  } catch (error) {
    source=null;
    self.postMessage({id,error:error.message});
  }
};
