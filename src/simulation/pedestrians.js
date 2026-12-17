import { accessible,direction } from '../geo/roadGraph.js';
import { lanePosition } from './lanes.js';
import { gait } from './gait.js';

function occupied(actor,p,x,z){
  if(!p || p.hidden || p===actor) return false;
  const dx=x-p.x,dz=z-p.z;
  if(Math.abs(dx)>6 || Math.abs(dz)>6) return false;
  const length={Bus:4.6,Car:2.55,Microbus:3.1,Taxi:2.55,Delivery:3,Walk:.74}[p.kind]??1.45;
  const s=Math.sin(p.heading),c=Math.cos(p.heading);
  return Math.abs(dx*s+dz*c)<length && Math.abs(dx*c-dz*s)<(length>2?1.48:.67);
}

function reverse(p){
  p.sign*=-1;
  p.side*=-1;
  p.pause=.5+p.seed%5*.27;
  p.blocked=0;
  p.crossing=false;
}

function junction(p,scene,terrain){
  const node=p.sign>0?p.road.b:p.road.a;
  const [x,z]=p.road.points[p.sign>0?1:0];
  const crossing=scene.stops.some(s=>s.kind==='crossing' && Math.hypot(s.x-x,s.z-z)<2);
  const choices=[];
  for(const road of scene.links.get(node)??[]){
    if(road===p.road || !accessible(road.tags,'Walk')) continue;
    const sign=road.a===node?1:-1;
    if(direction(road.tags,'Walk')===-sign) continue;
    const t=sign===1?0:1;
    for(const side of [1,-1]){
      const point=lanePosition(road,t,side*sign,true,terrain);
      const gap=Math.hypot(point.x-p.x,point.z-p.z);
      if(gap<2 || crossing) choices.push({road,sign,side,t,length:point.length,crossing:gap>=2});
    }
  }
  if(crossing && !direction(p.road.tags,'Walk') && p.road.kind!=='path'){
    choices.push({road:p.road,sign:-p.sign,side:p.side,t:p.sign>0?1:0,length:p.length,crossing:true});
  }
  if(!choices.length) return reverse(p);
  Object.assign(p,choices[Math.floor(Math.random()*choices.length)]);
}

export function pedestrian(p,dt,scene,terrain,spatial,player){
  p.side??=1;
  p.breath??=p.seed%7;
  const rest=()=>{
    p.speed=0;
    gait(p,0,dt);
  };
  if(p.pause>0){
    p.pause-=dt;
    return rest();
  }
  if(['waiting','vendor','seated','talking','tea','shopping','photo'].includes(p.role)) return rest();
  const speed=p.speed+(p.wanted-p.speed)*(1-Math.exp(-dt*7));
  const travel=speed*dt;
  const next=p.t+p.sign*travel/p.length;
  if(next<0 || next>1){
    junction(p,scene,terrain);
    return rest();
  }
  const point=lanePosition(p.road,next,p.sign*p.side,true,terrain);
  const dx=point.x-p.x,dz=point.z-p.z;
  const distance=Math.hypot(dx,dz);
  const fraction=Math.min(1,travel/Math.max(distance,.00001));
  const x=p.x+dx*fraction,z=p.z+dz*fraction;
  const unsafe=p.crossing && scene.actors.some(a=>!a.hidden && a.kind!=='Walk' && a.speed>1 &&
    Math.hypot(a.x-p.x,a.z-p.z)<5+a.speed);
  if(unsafe || (!p.road.bridge && spatial.waterAt(x,z)) || spatial.blocksBuilding(x,z,.31,1.8) ||
    occupied(p,player?.shuttle,x,z) || occupied(p,player,x,z) || scene.actors.some(a=>occupied(p,a,x,z))){
    p.blocked=(p.blocked??0)+dt;
    if(p.blocked>2.7+(p.seed%7)*.3) reverse(p);
    return rest();
  }
  p.blocked=0;
  if(fraction>.999){
    p.t=next;
    p.crossing=false;
  }
  const angle=Math.atan2(dx,dz)-p.heading;
  p.heading+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*9));
  Object.assign(p,{x,z,speed,y:fraction>.999?point.y:terrain.heightAt(x,z)+.13});
  gait(p,distance*fraction/p.scale,dt);
}
