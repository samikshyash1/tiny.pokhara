import { chassis } from './chassis.js';
import { movementHeight } from '../geo/movement.js';
import { cabin } from './microbus.js';
import { phase } from './signals.js';

// Ordered OSM nodes, Lakeside Road to the vicinity of bus stop 13373342401.
// This is a simulated shuttle, not a published transit timetable.
const nodes=[7984180199,267557058,2470827892,267656623,5645162209,5691321884,267557059,
  567976839,10969052455,10969052458,267557060,5296074702,3683694654,5296074703,
  267557061,5296074704,267557063,5296074705,12946270828,267557062,568516288];
const ids=new Set(nodes);
const clamp=t=>Math.max(0,Math.min(1,t));
export const smooth=t=>clamp(t)**2*(3-2*clamp(t));

export function shuttleRoute(chunks){
  const edges=new Map();
  for(const chunk of chunks) for(const road of chunk.roads){
    if(ids.has(road.a) && ids.has(road.b)) edges.set(road.a,road);
  }
  let length=0;
  const path=[];
  for(let i=0;i<nodes.length-1;i++){
    const road=edges.get(nodes[i]);
    if(road?.b!==nodes[i+1]) return null;
    const [[x,z],[u,v]]=road.points;
    const distance=Math.hypot(u-x,v-z);
    path.push({road,x,z,dx:(u-x)/distance,dz:(v-z)/distance,start:length,end:length+distance});
    length+=distance;
  }
  // Leave half a metre before the signal stop line so a red light cannot block unloading.
  return {path,length:length-8.5};
}
function center(route,d){
  const edge=route.path.find(e=>e.end>=d)??route.path.at(-1);
  return [edge.x+edge.dx*(d-edge.start),edge.z+edge.dz*(d-edge.start)];
}
export function busPoint(route,d){
  const [a,b]=center(route,d-3.2),[u,v]=center(route,d+3.2);
  const heading=Math.atan2(u-a,v-b);
  // Building way/415115145 intrudes on the nominal west lane near node 5645162209.
  const offset=1.59-2.12*smooth((d-48)/13)*(1-smooth((d-70)/13));
  return {x:(a+u)/2+offset*Math.cos(heading),z:(b+v)/2-offset*Math.sin(heading),heading};
}
export function local(bus,x,z){
  return {x:bus.x+x*Math.cos(bus.heading)+z*Math.sin(bus.heading),
    z:bus.z-x*Math.sin(bus.heading)+z*Math.cos(bus.heading)};
}
export function relative(bus,p){
  const dx=p.x-bus.x,dz=p.z-bus.z;
  return {x:dx*Math.cos(bus.heading)-dz*Math.sin(bus.heading),z:dx*Math.sin(bus.heading)+dz*Math.cos(bus.heading)};
}
export function createShuttle(route,terrain,spatial){
  const bus={...busPoint(route,15),distance:15,kind:'Microbus',seed:83,phase:0,detailed:true,
    door:0,speed:0,state:'waiting',time:0,request:false,route};
  bus.y=movementHeight('Drive',bus,terrain,spatial);
  return bus;
}
export function landing(bus,terrain,spatial,others){
  for(const offset of [2.24,2.55,1.87]){
    const p=local(bus,offset,cabin.doorZ);
    const y=movementHeight('Walk',p,terrain,spatial);
    if(!spatial.covered(p.x,p.z) || spatial.waterAt(p.x,p.z) || spatial.blocksBuilding(p.x,p.z,.48,1.9)
      || Math.abs(y-bus.y)>.52) continue;
    if(others.some(a=>!a.hidden && a!==bus && Math.hypot(a.x-p.x,a.z-p.z)<(a.kind==='Walk'?.84:3.35))) continue;
    return {...p,y};
  }
  return null;
}
export function interact(bus,walker,terrain,spatial,others){
  if(bus.state==='riding'){bus.request=true;return;}
  if(!['waiting','stopped'].includes(bus.state)) return;
  const exit=landing(bus,terrain,spatial,others);
  if(!exit){
    if(bus.state==='stopped' && bus.distance<bus.route.length-.1){
      bus.request=false;
      bus.state='riding';
    }
    return;
  }
  const exiting=bus.state==='stopped';
  const p=relative(bus,walker);
  if(!exiting && Math.hypot(p.x-1,p.z-cabin.doorZ)>8.5) return;
  const side=p.z<0?-3.43:3.43;
  const approach=!exiting && p.x<1.41?[local(bus,p.x,side),local(bus,2.2,side)]:[];
  const path=exiting?[exit]:[{...walker},...approach,exit];
  if(exiting){
    const curb=relative(bus,exit).x;
    const side=local(bus,curb,-.58);
    if(spatial.covered(side.x,side.z) && !spatial.blocksBuilding(side.x,side.z,.44,1.9) &&
       !spatial.waterAt(side.x,side.z) && !others.some(a=>!a.hidden &&
       Math.hypot(a.x-side.x,a.z-side.z)<(a.kind==='Walk'?.85:3.35))) path.unshift(side);
  }
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];
    for(let j=0;j<=16;j++){
      const x=a.x+(b.x-a.x)*j/16,z=a.z+(b.z-a.z)*j/16;
      if(spatial.waterAt(x,z) || spatial.blocksBuilding(x,z,.34,1.8)) return;
    }
  }
  for(const point of path) point.y=movementHeight('Walk',point,terrain,spatial);
  path.push({...local(bus,1.12,.63),y:bus.y+.34},{...local(bus,.13,.63),y:bus.y+cabin.floor},
    {...local(bus,.13,-.6),y:bus.y+cabin.floor},{...local(bus,.55,-.83),y:bus.y+cabin.floor});
  bus.curb=relative(bus,exit).x;
  bus.steps=exiting?path.reverse():path;
  bus.state=exiting?'exiting':'boarding';
  bus.time=0;
  bus.step=0;
  bus.progress=0;
}
export function advanceShuttle(bus,dt,terrain,spatial,others,signals){
  bus.time+=dt;
  if(bus.state==='boarding' || bus.state==='exiting'){
    bus.door=smooth(bus.time/.78);
    const a=bus.steps[bus.step],b=bus.steps[bus.step+1];
    if(bus.door===1 && (bus.state==='exiting'||bus.time>=3.2)){
      const len=Math.hypot(b.x-a.x,b.z-a.z);
      bus.progress=Math.min(1,bus.progress+dt*(len>1.6?2.2:1.34)/Math.max(.01,len));
    }
    const t=bus.progress;
    const pose={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*smooth(t),
      heading:Math.atan2(b.x-a.x,b.z-a.z)};
    if(t>=1){
      bus.progress=0;
      if(++bus.step===bus.steps.length-1){
        bus.state=bus.state==='boarding'?'closing':'leaving';
        bus.time=0;
      }
    }
    return pose;
  }
  if(bus.state==='closing'||bus.state==='leaving'){
    bus.door=1-smooth((bus.time-(bus.state==='leaving'?2.43:0))/.8);
    if(!bus.door){
      bus.state=bus.state==='closing'?'riding':bus.distance>=bus.route.length-.1?'arrived':'waiting';
      bus.request=false;
      bus.time=0;
    }
  }
  if(bus.state==='leaving') return {...bus.steps.at(-1),heading:bus.heading};
  if(bus.state!=='riding') return;
  let room=bus.route.length-bus.distance;
  const ahead=busPoint(bus.route,Math.min(bus.route.length,bus.distance+8));
  for(const p of others){
    if(p.hidden || p===bus) continue;
    const {x,z}=relative(bus,p);
    if(p.kind!=='Walk' && z>0 && z<16 && Math.abs(relative(ahead,p).x)<2.15){
      room=Math.min(room,z-(p.kind==='Bus'?7.7:6.1));
    }
    if(z>0 && Math.abs(x)<(p.kind==='Walk'?1.48:2.08)){
      room=Math.min(room,z-(p.kind==='Walk'?3.7:p.kind==='Bus'?7.7:6.1));
    }
  }
  for(const edge of bus.route.path){
    if(edge.end<bus.distance+4) continue;
    const arm=signals?.get(edge.road.b)?.find(a=>a.road===edge.road);
    if(arm && phase(edge.road.b,arm.group)!=='green') room=Math.min(room,edge.end-bus.distance-8);
  }
  const target=bus.request?0:Math.min(7.8,Math.sqrt(5*Math.max(0,room)));
  bus.speed+=Math.max(-3.7*dt,Math.min(2.1*dt,target-bus.speed));
  const travel=Math.max(0,Math.min(room,bus.speed*dt));
  if(!travel) bus.speed=0;
  bus.distance+=travel;
  const previous=bus.heading;
  Object.assign(bus,busPoint(bus.route,bus.distance));
  chassis(bus,travel,-Math.sin(bus.heading-previous)*3.44/Math.max(.01,travel),
    offset=>movementHeight('Drive',local(bus,0,offset),terrain,spatial));
  if(!bus.speed && (bus.request || bus.distance>=bus.route.length-.01)){
    bus.state='stopped';
    bus.time=0;
  }
}

// An additional rider boards ahead of the player and leaves after the player
// clears the doorway. The aisle and seats share the vehicle model's coordinates.
export function companion(bus,terrain,spatial){
  const riding=['closing','riding','stopped','exiting'].includes(bus.state);
  const leaving=bus.state==='leaving';
  const progress=riding?1:bus.state==='boarding'?clamp((bus.time-.78)/2.4):
    leaving?1-clamp(bus.time/2.4):0;
  const curb=bus.curb??2.24;
  const points=[[curb,1.81,0],[curb,.63,0],[1.12,.63,.34],[.04,.63,.46],[-.55,.37,.46]];
  const index=Math.min(3,Math.floor(progress*4));
  const a=points[index],b=points[index+1],t=progress*4-index;
  const pos=local(bus,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);
  const floor=movementHeight('Walk',pos,terrain,spatial);
  const y=index===0?floor:index===1?floor+(bus.y+.34-floor)*t:bus.y+a[2]+(b[2]-a[2])*t;
  const seated=progress===1;
  return {...pos,y,heading:seated?bus.heading:bus.heading+Math.atan2(b[0]-a[0],b[1]-a[1])+(leaving?Math.PI:0),
    role:seated?'seated':'waiting',stride:progress>0 && !seated?1:0,phase:progress*14,
    hidden:progress===0 && (spatial.blocksBuilding(pos.x,pos.z,.36,2)||spatial.waterAt(pos.x,pos.z))};
}
