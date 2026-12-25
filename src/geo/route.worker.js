import { loadRecord } from './dataset.js';
import { buildGraph } from './roadGraph.js';
import { route } from './route.js';
import { busPath } from './rides.js';

let source, drivable;
self.onmessage=async({data:{version,from,to,id,kind,fromNode,toNode}})=>{
  try {
    source??=loadRecord(version,'graph');
    if(kind==='bus'){
      // The microbus asks repeatedly; keep its graph and way tags between trips.
      drivable??=source.then(data=>({graph:buildGraph(data,'Car'),tags:new Map(data.ways.map(([tags])=>[tags.id,tags]))}));
      const {graph,tags}=await drivable;
      self.postMessage({id,result:busPath(graph,tags,{from,fromNode,to,toNode})});
      return;
    }
    // The place card's walking route.
    const graph=buildGraph(await source,'Walk');
    self.postMessage({id,result:route(graph,from,to,'Walk')});
  } catch (error) {
    source=null;
    drivable=null;
    self.postMessage({id,error:error.message});
  }
};
