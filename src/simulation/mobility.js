import { traffic } from './traffic.js';
import { lanePosition } from './lanes.js';
export { lanePosition } from './lanes.js';
import { accessible,direction } from '../geo/roadGraph.js';

export function population(chunks,focus,terrain,spatial) {
  const people=[],starts=[],links=new Map(),stops=[],shops=[];
  for (const chunk of chunks) {
    for (const [,kind,x,z] of chunk.fixtures??[]) {
      if(kind==='bus_stop'||kind==='crossing'||kind==='traffic_signals') stops.push({x,z,kind});
    }
    for(const b of chunk.buildings) {
      if(!b.tenants?.length) continue;
      const [x,z]=b.rings[0][0];
      if(Math.hypot(x-focus[0],z-focus[1])<160) shops.push({x,z,kind:b.tenants[0][1]});
    }
  }
  const nearby=[];
  for (const chunk of chunks) for (const road of chunk.roads) {
    if(!road.tags?.highway) continue;
    const [[x,z],[u,v]]=road.points;
    const distance=Math.hypot((x+u)/2-focus[0],(z+v)/2-focus[1]);
    if(distance>175) continue;
    for(const id of [road.a,road.b]) {
      if(!links.has(id)) links.set(id,[]);
      links.get(id).push(road);
    }
    if(distance>15 && distance<155 && Math.hypot(x-u,z-v)>12 && road.kind!=='service') starts.push(road);
    if(distance<115 && Math.hypot(x-u,z-v)>5) nearby.push({road,distance});
  }
  nearby.sort((a,b)=>a.distance-b.distance);
  for(const {road} of nearby) {
    const seed=(Math.imul(road.a,16381)^road.b)>>>0;
    {
      const kind='Walk';
      if(people.length>=Math.min(28,5+Math.floor(shops.length/3)) || !accessible(road.tags,kind)) continue;
      const sign=direction(road.tags,kind) || (seed%2?1:-1);
      const t=.2+(seed%60)/100;
      const pos=lanePosition(road,t,sign,true,terrain);
      if(!road.bridge && spatial.waterAt(pos.x,pos.z) || spatial.blocksBuilding(pos.x,pos.z,.32,1.8)
        || people.some(a=>Math.hypot(a.x-pos.x,a.z-pos.z)<3)) continue;
      const near=p=>Math.hypot(pos.x-p.x,pos.z-p.z)<17;
      const context=shops.find(near)?.kind??'';
      const role=stops.some(p=>p.kind==='bus_stop' && near(p))?'waiting':
        /school|college/.test(context)?'student':/hotel|guest_house/.test(context)?'tourist':
        /shop|restaurant|cafe/.test(context) && seed%3===0?'vendor':'walker';
      people.push({...pos,seed,kind,t,sign,road,role,phase:seed%5,stride:0,scale:.9+seed%20/100,
        speed:0,wanted:1.1+seed%6*.1});
    }
  }
  const cars=Array.from({length:Math.min(12,starts.length)},(_,i)=>({
    kind:'Car',hidden:true,delay:i*(.28+Math.random()*.45),
  }));
  return {actors:[...people,...cars],links,stops,starts};
}

export function stepActor(actor,dt,scene,terrain,spatial,player) {
  if(actor.kind!=='Walk') return traffic(actor,dt,scene,terrain,spatial,player);
  actor.phase+=dt*(2+actor.speed*4);
  if(['waiting','vendor'].includes(actor.role)) return;
  const ahead=p=>{
    const dx=p.x-actor.x,dz=p.z-actor.z;
    const f=dx*Math.sin(actor.heading)+dz*Math.cos(actor.heading);
    return f>0 && f<1 && Math.abs(dx*Math.cos(actor.heading)-dz*Math.sin(actor.heading))<.45;
  };
  const blocked=scene.actors.some(p=>!p.hidden && p!==actor && ahead(p)) || (player && ahead(player));
  const target=actor.wanted;
  actor.speed+=((blocked?0:target)-actor.speed)*(1-Math.exp(-dt*5));
  actor.stride=Math.min(1,actor.speed*.7);
  const next=actor.t+actor.sign*dt*actor.speed/actor.length;
  if(next<0 || next>1) {
    const node=actor.sign>0?actor.road.b:actor.road.a;
    const options=scene.links.get(node)?.filter(r=>{
      const d=direction(r.tags,actor.kind);
      return r!==actor.road && accessible(r.tags,actor.kind) && (!d || d===(node===r.a?1:-1));
    })??[];
    const road=options[actor.seed%options.length];
    if(road) {
      actor.road=road;
      actor.sign=road.a===node?1:-1;
      actor.t=actor.sign===1?0:1;
    } else if(!direction(actor.road.tags,actor.kind)) actor.sign*=-1;
    else { actor.speed=0; actor.stride=0; }
    return;
  }
  const point=lanePosition(actor.road,next,actor.sign,true,terrain);
  if((!actor.road.bridge && spatial.waterAt(point.x,point.z)) || spatial.blocksBuilding(point.x,point.z,.28,1.75)){
    if(!direction(actor.road.tags,actor.kind)) actor.sign*=-1;
    actor.stride=0;
    return;
  }
  actor.t=next;
  Object.assign(actor,point);
}
