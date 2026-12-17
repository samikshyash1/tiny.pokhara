import { garden } from '../geo/grounds.js';
import { pedestrian } from './pedestrians.js';
import { traffic } from './traffic.js';
import { lanePosition } from './lanes.js';
export { lanePosition } from './lanes.js';
import { accessible,direction } from '../geo/roadGraph.js';

export function population(chunks,focus,terrain,spatial,landmarks=true,patios=null) {
  const people=[],starts=[],links=new Map(),stops=[],shops=[];
  for (const chunk of chunks) {
    for (const [,kind,x,z] of chunk.fixtures??[]) {
      if(Math.hypot(x-focus[0],z-focus[1])>190) continue;
      if(kind==='bus_stop'||kind==='crossing'||kind==='traffic_signals') stops.push({x,z,kind});
    }
    for(const b of chunk.buildings) {
      if(!b.tenants?.length && !b.tags?.shop && !b.tags?.amenity) continue;
      const [x,z]=b.rings[0][0];
      if(Math.hypot(x-focus[0],z-focus[1])<160) shops.push({x,z,kind:b.tenants?.[0]?.[1]??b.tags?.amenity??'shop'});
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
  if(landmarks && Math.hypot(focus[0]+2020,focus[1]-780)<370){
    const {benches}=garden(spatial);
    for(const {x,z,heading} of benches.filter(b=>Math.hypot(b.x-focus[0],b.z-focus[1])<105).slice(0,6)){
      people.push({x,z,y:terrain.heightAt(x,z),heading,role:'seated',kind:'Walk',
        seed:Math.abs(Math.round(x*291)),speed:0,phase:0,stride:0,scale:1,outfit:'Jacket'});
    }
  }
  for(const p of people.slice(0,10)){
    if(p.role!=='walker' || p.seed%4 || p.length<12) continue;
    const friend=lanePosition(p.road,p.t+1.23/p.length,p.sign,true,terrain);
    if(spatial.waterAt(friend.x,friend.z) || spatial.blocksBuilding(friend.x,friend.z,.42,2)
      || people.some(a=>Math.hypot(a.x-friend.x,a.z-friend.z)<1.03)) continue;
    p.role='talking';
    p.heading=Math.atan2(friend.x-p.x,friend.z-p.z);
    people.push({...p,...friend,seed:p.seed+39,heading:p.heading+Math.PI});
  }
  for(const p of people.slice(0,20)){
    if(p.role!=='student' || p.length<12) continue;
    const t=p.t-p.sign*1.46/p.length;
    if(t<0 || t>1) continue;
    const companion=lanePosition(p.road,t,p.sign,true,terrain);
    if(spatial.waterAt(companion.x,companion.z) || spatial.blocksBuilding(companion.x,companion.z,.4,1.9) ||
      people.some(a=>Math.hypot(a.x-companion.x,a.z-companion.z)<1)) continue;
    people.push({...p,...companion,t,seed:p.seed+42,outfit:'College'});
  }
  for(const p of patios?.people??[]){
    if(people.every(a=>Math.hypot(a.x-p.x,a.z-p.z)>.79)) people.push({...p});
  }
  const cars=Array.from({length:Math.min(12,starts.length)},(_,i)=>({
    kind:'Car',hidden:true,delay:i*(.28+Math.random()*.45),
  }));
  return {actors:[...people,...cars],links,stops,starts};
}

export function stepActor(actor,dt,scene,terrain,spatial,player) {
  if(actor.kind!=='Walk') return traffic(actor,dt,scene,terrain,spatial,player);
  return pedestrian(actor,dt,scene,terrain,spatial,player);
}

// Only retain trips whose remaining edges still belong to the active network.
export function carryTraffic(previous,scene){
  let index=0;
  const slots=scene.actors.filter(a=>a.kind!=='Walk');
  const loaded=road=>scene.links.get(road.a)?.includes(road) && scene.links.get(road.b)?.includes(road);
  for(const actor of previous){
    if(index===slots.length) break;
    if(actor.hidden || actor.kind==='Walk' || !loaded(actor.road)) continue;
    if(scene.actors.some(p=>p.kind==='Walk' && Math.hypot(p.x-actor.x,p.z-actor.z)<3)) continue;
    const path=[];
    for(const edge of actor.path){
      if(!loaded(edge.road)) break;
      path.push(edge);
    }
    Object.assign(slots[index++],actor,{path});
  }
}
