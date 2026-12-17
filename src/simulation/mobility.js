import { approachSpeed } from './signals.js';
import { accessible,direction } from '../geo/roadGraph.js';
import { roadWidth,roadSurface } from '../geo/features.js';

export function lanePosition(road,t,sign,walk,terrain) {
  const [[ax,az],[bx,bz]]=road.points;
  const dx=bx-ax,dz=bz-az;
  const length=Math.hypot(dx,dz)||1;
  const width=roadWidth(road);
  const offset=walk ? road.kind==='path' ? .22 : width/2 + (road.tags?.sidewalk?.match(/both|yes/)? .65:.32)
    : width>=5 ? width*.235 : 0;
  const x=ax+dx*t+sign*offset*dz/length, z=az+dz*t-sign*offset*dx/length;
  return {x,z,heading:Math.atan2(sign*dx,sign*dz),length,
    y:roadSurface(terrain,road,t,x,z)+(walk && road.tags?.sidewalk?.match(/both|yes/)? .15:0)};
}

export function population(chunks,focus,terrain,spatial) {
  const people=[],cars=[],links=new Map(),stops=[],shops=[];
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
    if(distance<115 && Math.hypot(x-u,z-v)>5) nearby.push({road,distance});
  }
  nearby.sort((a,b)=>a.distance-b.distance);
  for(const {road,distance} of nearby) {
    const seed=(Math.imul(road.a,16381)^road.b)>>>0;
    for(const walk of [true,false]) {
      const list=walk?people:cars;
      const kind=walk?'Walk':['Car','Motorcycle','Scooter'][seed%3];
      if(list.length >= (walk?Math.min(28,5+Math.floor(shops.length/3)):10)
        || !accessible(road.tags,kind) || (!walk && (distance<10 || road.kind==='service' || roadWidth(road)<3))) continue;
      const sign=direction(road.tags,kind) || (seed%2?1:-1);
      const t=.2+(seed%60)/100;
      const pos=lanePosition(road,t,sign,walk,terrain);
      if(!road.bridge && spatial.waterAt(pos.x,pos.z) || spatial.blocksBuilding(pos.x,pos.z,walk?.32:1,1.8)
        || list.some(a=>Math.hypot(a.x-pos.x,a.z-pos.z)<(walk?3:19))) continue;
      const near=p=>Math.hypot(pos.x-p.x,pos.z-p.z)<17;
      const context=shops.find(near)?.kind??'';
      const role=stops.some(p=>p.kind==='bus_stop' && near(p))?'waiting':
        /school|college/.test(context)?'student':/hotel|guest_house/.test(context)?'tourist':
        /shop|restaurant|cafe/.test(context) && seed%3===0?'vendor':'walker';
      list.push({...pos,seed,kind,t,sign,road,role,phase:seed%5,stride:0,scale:walk?.9+seed%20/100:1,
        speed:0,wanted:walk?1.1+seed%6*.1:4+seed%4});
    }
  }
  return {actors:[...people,...cars],links,stops};
}

export function stepActor(actor,dt,scene,terrain,spatial,player) {
  const walk=actor.kind==='Walk';
  actor.phase+=dt*(walk?2+actor.speed*4:actor.speed*3);
  if(!walk && scene.stops.some(s=>s.kind==='crossing' &&
    Math.hypot(s.x-actor.x,s.z-actor.z)<7 && scene.actors.some(p=>p.kind==='Walk' && Math.hypot(s.x-p.x,s.z-p.z)<3))){
    actor.speed=0;
    return;
  }
  if(walk && ['waiting','vendor'].includes(actor.role)) return;
  const ahead=p=>{
    const dx=p.x-actor.x,dz=p.z-actor.z;
    const f=dx*Math.sin(actor.heading)+dz*Math.cos(actor.heading);
    return f>0 && f<(walk?1:7) && Math.abs(dx*Math.cos(actor.heading)-dz*Math.sin(actor.heading))<(walk?.45:1.55);
  };
  const blocked=scene.actors.some(p=>p!==actor && ahead(p)) || (player && ahead(player));
  const target=walk?actor.wanted:approachSpeed(actor,scene.signals);
  actor.speed+=((blocked?0:target)-actor.speed)*(1-Math.exp(-dt*5));
  actor.stride=Math.min(1,actor.speed*.7);
  const next=actor.t+actor.sign*dt*actor.speed/actor.length;
  if(next<0 || next>1) {
    const node=actor.sign>0?actor.road.b:actor.road.a;
    const options=scene.links.get(node)?.filter(r=>{
      const d=direction(r.tags,actor.kind);
      return r!==actor.road && accessible(r.tags,actor.kind) && (!d || d===(node===r.a?1:-1))
        && (walk || r.id===actor.road.id);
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
  const point=lanePosition(actor.road,next,actor.sign,walk,terrain);
  if((!actor.road.bridge && spatial.waterAt(point.x,point.z)) || spatial.blocksBuilding(point.x,point.z,walk?.28:.85,1.75)){
    if(!direction(actor.road.tags,actor.kind)) actor.sign*=-1;
    actor.stride=0;
    return;
  }
  actor.t=next;
  Object.assign(actor,point);
}
