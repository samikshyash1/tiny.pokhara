import { roadWidth } from '../geo/features.js';
import { accessible,direction } from '../geo/roadGraph.js';

// Illustrative control at shared major-road nodes. Opposite approaches share a phase.
export function intersections(chunks,focus){
  const nodes=new Map();
  for(const {roads} of chunks) for(const r of roads){
    if(!r.a || !r.b || !r.tags || r.bridge || r.tags.junction==='roundabout' ||
      roadWidth(r)<5.8 || !accessible(r.tags,'Car')) continue;
    for(const sign of [1,-1]){
      const id=sign===1?r.b:r.a;
      const [x,z]=r.points[sign===1?1:0];
      if(Math.abs(x-focus[0])>225 || Math.abs(z-focus[1])>225) continue;
      const [u,v]=r.points[sign===1?0:1];
      const length=Math.hypot(x-u,z-v);
      if(length<8) continue;
      if(!nodes.has(id)) nodes.set(id,[]);
      nodes.get(id).push({road:r,x,z,sign,length,yaw:Math.atan2(x-u,z-v)});
    }
  }
  const signals=new Map();
  for(const [node,arms] of nodes){
    if(arms.length<3 || !arms.some(a=>roadWidth(a.road)>=7)) continue;
    const incoming=arms.filter(a=>!direction(a.road.tags,'Car') || direction(a.road.tags,'Car')===a.sign);
    if(!incoming.length) continue;
    const reference=incoming[0].yaw;
    for(const arm of incoming) arm.group=Math.abs(Math.cos(arm.yaw-reference))>.72?0:1;
    if(incoming.some(a=>a.group)) signals.set(node,incoming);
  }
  return signals;
}

export function phase(node,group,seconds=Date.now()/1000){
  const t=(seconds+Number(node)%30+group*15)%30;
  return t<11?'green':t<14?'yellow':'red';
}

export function approachSpeed(actor,signals,seconds){
  const node=actor.sign>0?actor.road.b:actor.road.a;
  const arm=signals?.get(node)?.find(a=>a.road===actor.road);
  if(!arm || phase(node,arm.group,seconds)==='green') return actor.wanted;
  const remaining=actor.length*(actor.sign>0?1-actor.t:actor.t);
  if(remaining<4) return actor.wanted;
  return Math.min(actor.wanted,Math.max(0,remaining-7)*1.8);
}
