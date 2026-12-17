import { chassis } from './chassis.js';
import { accessible,direction } from '../geo/roadGraph.js';
import { roadWidth } from '../geo/features.js';
import { approachSpeed } from './signals.js';
import { lanePosition } from './lanes.js';

export const fleet=['Car','Motorcycle','Scooter','Taxi','Microbus','Bus','Delivery'];
const pick=list=>list[Math.floor(Math.random()*list.length)];
const minWidth=kind=>({Bus:7,Microbus:5,Car:4,Taxi:4,Delivery:5}[kind]??3);
const half=kind=>({Bus:4.1,Microbus:2.65,Car:2.1,Taxi:2.1,Delivery:2.5,Walk:.36}[kind]??1);

export function trip(road,sign,kind,links,limit=6+Math.floor(Math.random()*14)){
  const path=[],seen=new Set([road]);
  for(let i=0;i<limit;i++){
    const node=sign>0?road.b:road.a;
    const options=(links.get(node)??[]).filter(edge=>{
      const d=direction(edge.tags,kind);
      return !seen.has(edge) && accessible(edge.tags,kind) && roadWidth(edge)>=minWidth(kind)
        && (!d || d===(edge.a===node?1:-1));
    });
    if(!options.length) break;
    road=pick(options);
    seen.add(road);
    sign=road.a===node?1:-1;
    path.push({road,sign});
  }
  return path;
}

function retire(actor){
  Object.assign(actor,{hidden:true,delay:1+Math.random()*5,speed:0,waiting:0});
}

function spawn(actor,scene,terrain,spatial,player){
  actor.delay=.7+Math.random();
  for(let i=0;i<8 && scene.starts.length;i++){
    const road=pick(scene.starts);
    const kind=pick(fleet);
    if(!accessible(road.tags,kind) || roadWidth(road)<minWidth(kind)) continue;
    const sign=direction(road.tags,kind) || (Math.random()<.5?1:-1);
    const t=.35+Math.random()*.3;
    const point=lanePosition(road,t,sign,false,terrain);
    if(point.length*Math.min(t,1-t)<half(kind)+3) continue;
    const near=a=>Math.hypot(point.x-a.x,point.z-a.z)<(a.kind==='Walk'?half(kind)+1:15);
    if((player?.shuttle && near(player.shuttle)) || (player && near(player)) || scene.actors.some(a=>!a.hidden && near(a)) ||
      spatial.blocksBuilding(point.x,point.z,1.2,3) || (!road.bridge && spatial.waterAt(point.x,point.z))) continue;
    const path=trip(road,sign,kind,scene.links);
    if(!path.length) continue;
    Object.assign(actor,point,{road,kind,sign,t,path,hidden:false,roll:0,pitch:0,bob:0,steering:0,seed:Math.floor(Math.random()*100000),
      speed:0,phase:0,waiting:0,wanted:Math.min(kind==='Bus'?7:11,3+roadWidth(road)*.42+Math.random()*3)});
    return;
  }
}

export function traffic(actor,dt,scene,terrain,spatial,player){
  if(actor.hidden){
    actor.delay-=dt;
    if(actor.delay<=0) spawn(actor,scene,terrain,spatial,player);
    return;
  }
  const allowed=approachSpeed(actor,scene.signals);
  let target=allowed;
  const sin=Math.sin(actor.heading),cos=Math.cos(actor.heading);
  function yieldTo(p){
    if(!p || p===actor || p.hidden) return;
    const dx=p.x-actor.x,dz=p.z-actor.z;
    const ahead=dx*sin+dz*cos;
    if(ahead<=0 || Math.abs(dx*cos-dz*sin)>(p.kind==='Walk'?1.48:2.05)) return;
    target=Math.min(target,Math.max(0,ahead-half(actor.kind)-half(p.kind)-.9)*1.25);
  }
  scene.actors.forEach(yieldTo);
  if(scene.stops.some(s=>s.kind==="crossing" && Math.hypot(s.x-actor.x,s.z-actor.z)<7 &&
    scene.actors.some(p=>p.kind==="Walk" && Math.hypot(s.x-p.x,s.z-p.z)<3))) target=0;
  yieldTo(player);
  yieldTo(player?.shuttle);
  actor.speed+=Math.max(-6*dt,Math.min(2.5*dt,target-actor.speed));
  if(target<.3) actor.speed=0;
  actor.waiting=actor.speed<.1?actor.waiting+dt:0;
  if(actor.waiting>26) return retire(actor);
  if(!actor.speed) return;
  const travel=dt*actor.speed;
  const t=actor.t+actor.sign*travel/actor.length;
  if(t<0 || t>1){
    const next=actor.path.shift();
    if(!next) return retire(actor);
    Object.assign(actor,next,{t:next.sign>0?0:1});
    actor.length=lanePosition(next.road,actor.t,next.sign,false,terrain).length;
    return;
  }
  const p=lanePosition(actor.road,t,actor.sign,false,terrain);
  // Bound lateral displacement as the offset lane changes at a junction.
  const gap=Math.hypot(p.x-actor.x,p.z-actor.z);
  const blend=Math.min(1,1.35*travel/Math.max(.00001,gap));
  const x=actor.x+(p.x-actor.x)*blend,z=actor.z+(p.z-actor.z)*blend;
  if((!actor.road.bridge && spatial.waterAt(x,z)) || spatial.blocksBuilding(x,z,half(actor.kind)<2?.42:1,2.6)) return retire(actor);
  const angle=p.heading-actor.heading;
  actor.heading+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-7*dt));

  Object.assign(actor,{x,z,y:p.y,t});
  const lift=p.y-terrain.heightAt(x,z);
  chassis(actor,travel,-Math.sin(angle)*1.55,offset=>actor.road.bridge?p.y:
    terrain.heightAt(x+Math.sin(actor.heading)*offset,z+Math.cos(actor.heading)*offset)+lift);
}
