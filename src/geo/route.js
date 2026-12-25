// A* keeps the incoming way in the state so prohibited turns cannot be
// bypassed by reaching the same node along a different approach.
class Queue {
  heap=[];
  push(entry) {
    let i=this.heap.length;
    while(i) {
      const parent=(i-1)>>1;
      if(this.heap[parent].score<=entry.score) break;
      this.heap[i]=this.heap[parent];
      i=parent;
    }
    this.heap[i]=entry;
  }
  pop() {
    const result=this.heap[0], last=this.heap.pop();
    if(this.heap.length){
      let i=0;
      while(i*2+1<this.heap.length){
        let child=i*2+1;
        if(this.heap[child+1]?.score<this.heap[child].score) child++;
        if(this.heap[child].score>=last.score) break;
        this.heap[i]=this.heap[child];
        i=child;
      }
      this.heap[i]=last;
    }
    return result;
  }
}

// Lowest-cost walk from start to end that honours turn restrictions. Returns the
// final search state (follow .previous back to the start) or null.
export function search(graph,start,end) {
  const queue=new Queue(),best=new Map();
  function enqueue(node,cost,way,previous){
    const restricted=graph.turns.has(node.id+'/'+way);
    const key=restricted?node.id+'/'+way+'/'+previous.node.id:node.id;
    if(cost>=(best.get(key)??Infinity)) return;
    best.set(key,cost);
    queue.push({node,way,key,cost,previous,score:cost+Math.hypot(node.x-end.x,node.z-end.z)});
  }
  enqueue(start,0,0,null);
  while(queue.heap.length){
    const current=queue.pop();
    if(current.cost!==best.get(current.key)) continue;
    if(current.node===end) return current;
    const rules=graph.turns.get(current.node.id+'/'+current.way);
    for(const edge of current.node.edges){
      if(rules?.some(rule=>rule.only?edge.way!==rule.way:
        edge.way===rule.way && (!rule.uTurn||edge.target===current.previous?.node))) continue;
      enqueue(edge.target,current.cost+edge.length,edge.way,current);
    }
  }
  return null;
}

export function route(graph,from,to,mode) {
  const nearest=([x,z])=>{
    let best=null,distance=150;
    for(const node of graph.nodes.values()){
      const d=Math.hypot(node.x-x,node.z-z);
      if(d<distance) {best=node;distance=d;}
    }
    return {node:best,distance};
  };
  const start=nearest(from),end=nearest(to);
  if(!start.node||!end.node) return null;
  const current=search(graph,start.node,end.node);
  if(!current) return null;
  const path=[];
  for(let p=current;p;p=p.previous) path.push([p.node.x,p.node.z]);
  const speed=mode==='Walk'?1.4:6.9;
  return {path:path.reverse(),distance:Math.round(current.cost),minutes:Math.ceil(current.cost/speed/60),
    mode,startGap:Math.round(start.distance),endGap:Math.round(end.distance)};
}
