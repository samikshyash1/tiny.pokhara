import { useEffect,useMemo,useRef,useState } from 'react';
import { Vector3 } from 'three';
import { advanceShuttle,companion,continueRoute,createShuttle,drivenRoute,dropDistance,interact,landing,local,
  pickupDistance,relative,smooth } from '../simulation/shuttle.js';
import { gait } from '../simulation/gait.js';
import { snapshot } from '../geo/dataset.js';
import { rideTarget } from '../geo/rides.js';

// The Bus button walks the player to the microbus door and boards. A module flag keeps the
// request until the walking scene and its bus exist (for example right after Enter).
// catchBus(place) takes a landmarkPlaces entry (or its id): the microbus pulls up near the
// player and drives to that landmark's drop-off (see rideTargets in src/geo/rides.js).
// Called while riding, it changes the destination from the next junction on.
let wanted=null;
export function catchBus(place){ wanted={place:place??null}; }

// Fast-forward through the middle of a trip. It switches itself off near the stop.
let fast=false;
export function fastForward(on=true){ fast=Boolean(on); }
const warpFactor=5,slowDown=260;

// Read each frame by the landmark markers: whether the player is aboard and where to.
export const rideStatus={inside:false,to:null};

let router=null,manifest=null,asked=0;
const replies=new Map();
function planTrip(message){
  manifest??=snapshot().then(data=>data.version).catch(error=>{ manifest=null; throw error; });
  return manifest.then(version=>new Promise((resolve,reject)=>{
    if(!router){
      router=new Worker(new URL('../geo/route.worker.js',import.meta.url),{type:'module'});
      router.onmessage=({data})=>{
        const reply=replies.get(data.id);
        replies.delete(data.id);
        if(data.error) reply?.reject(Error(data.error)); else reply?.resolve(data.result);
      };
      router.onerror=()=>{
        for(const reply of replies.values()) reply.reject(Error('Routing unavailable'));
        replies.clear();
        router?.terminate();
        router=null;
      };
    }
    const id=++asked;
    replies.set(id,{resolve,reject});
    router.postMessage({...message,id,kind:'bus',version});
  }));
}

const aboard=state=>['closing','riding','stopped'].includes(state);

export function usePassenger({route,terrain,spatial,signals,obstacles,reportRide,camera,look,player,onFocus,profile}){
  const [bus,setBus]=useState(null);
  const [sign,setSign]=useState(null);
  const riders=useMemo(()=>[31,42].map(seed=>({kind:'Walk',outfit:'Shirt & jeans',seed,role:'seated',
    phase:0,stride:0,scale:.94,hidden:true})),[]);
  const command=useRef(false),last=useRef(''),focus=useRef(null);
  const trip=useRef(null),clock=useRef(0),shown=useRef({left:null,at:-9});
  const signs=useRef(null);
  const seated=useMemo(()=>new Vector3(),[]);
  useEffect(()=>{
    if(route && !bus) setBus(createShuttle(route,terrain,spatial));
  },[route,bus,terrain,spatial]);
  useEffect(()=>{
    const request=e=>{
      if(e.type==='keydown' && (e.code!=='KeyF'||e.repeat||e.ctrlKey||e.metaKey||
        e.target.closest?.('input,select,textarea')||document.querySelector('dialog[open],details[open]'))) return;
      command.current=true;
    };
    window.addEventListener('keydown',request);
    window.addEventListener('shuttle',request);
    const near=camera.near;
    return ()=>{
      window.removeEventListener('keydown',request);
      window.removeEventListener('shuttle',request);
      camera.near=near;
      camera.updateProjectionMatrix();
      rideStatus.inside=false;
      rideStatus.to=null;
      trip.current=null;
      reportRide(null);
    };
  },[camera,reportRide]);

  // Ask the route worker for a road path to the landmark's drop-off. From the kerb the
  // trip starts at a road near the player; aboard it continues from the next junction.
  function request(place,state){
    const target=rideTarget(place);
    const to=target?{id:target.id,name:target.name,nepali:target.nepali,stop:target.stop.name}:
      {id:place?.id??place,name:place?.name??String(place),nepali:place?.nepali};
    if(!target){ trip.current={to,failed:true,until:clock.current+4}; return; }
    const inside=bus && aboard(bus.state);
    let join=null;
    if(inside){
      const path=bus.route.path;
      join=path.find(e=>e.end>=bus.distance+25 && e.road.b)??path.at(-1);
    }
    const ticket={to,planning:true,inside,join};
    trip.current=ticket;
    planTrip(inside?{fromNode:join.road.b,toNode:target.stop.node}:
      {from:[state.x,state.z],toNode:target.stop.node})
      .then(plan=>{
        if(trip.current!==ticket) return;
        if(!plan){ trip.current={to,failed:true,until:clock.current+4}; return; }
        Object.assign(ticket,{planning:false,plan});
      })
      .catch(error=>{
        console.warn('Microbus route unavailable',error);
        if(trip.current===ticket) trip.current={to,failed:true,until:clock.current+4};
      });
  }

  // Apply a finished plan: new trips pull up at a clear kerb beside the player.
  function start(ticket,state,others){
    trip.current=null;
    if(ticket.inside){
      if(!aboard(bus.state)) return;
      const next=continueRoute(bus.route,bus.distance,ticket.join,ticket.plan,ticket.to);
      if(!next){ trip.current={to:ticket.to,failed:true,until:clock.current+4}; return; }
      bus.distance-=next.shift;
      bus.route=next.route;
      setSign(ticket.to);
      bus.request=false;
      if(bus.state==='stopped') bus.state='riding';
      return;
    }
    const next=drivenRoute(ticket.plan,ticket.to);
    if(!next || next.end<80){ trip.current={to:ticket.to,failed:true,here:true,until:clock.current+4}; return; }
    const d=pickupDistance(next,terrain,spatial,others);
    if(!d){ trip.current={to:ticket.to,failed:true,until:clock.current+4}; return; }
    next.length=next.end-2;
    const fresh=createShuttle(next,terrain,spatial,d);
    setSign(ticket.to);
    if(!bus){ setBus(fresh); trip.current={...ticket,board:fresh}; return; }
    Object.assign(bus,fresh,{steps:null,curb:null,yaw:undefined});
    board(state,others);
  }
  function board(state,others){
    const spot=bus.state==='waiting' && landing(bus,terrain,spatial,others);
    if(spot){
      Object.assign(state,{x:spot.x,z:spot.z,speed:0,sideSpeed:0,heading:bus.heading-Math.PI/2});
      interact(bus,state,terrain,spatial,others);
    }
  }

  function tick(dt,state,avatar,target){
    clock.current+=dt;
    const now=clock.current;
    if(wanted && !(bus && ['boarding','exiting','leaving'].includes(bus.state))){
      const {place}=wanted;
      if(place) { wanted=null; request(place,state); }
      else if(bus){
        wanted=null;
        trip.current=null;
        // The microbus waits at the end of its line; send it back to the start for a new trip.
        if(!aboard(bus.state)){
          if(route && (bus.state==='arrived' || bus.route.custom)){
            Object.assign(bus,createShuttle(route,terrain,spatial),{steps:null,curb:null});
            setSign(null);
          }
          board(state,obstacles.current);
        }
      }
    }
    const ticket=trip.current;
    if(ticket?.failed && now>ticket.until) trip.current=null;
    if(ticket?.plan && !ticket.board) start(ticket,state,obstacles.current);
    else if(ticket?.board && bus){
      // The first bus of the scene may have been created for the Lakeside line meanwhile.
      if(bus!==ticket.board) Object.assign(bus,ticket.board,{steps:null,curb:null});
      trip.current=null;
      board(state,obstacles.current);
    }
    if(!bus) return false;
    const others=obstacles.current;
    if(command.current){
      command.current=false;
      interact(bus,state,terrain,spatial,others);
    }
    const custom=bus.route.custom;
    // Pick the drop-off kerb once the last stretch has streamed in.
    if(custom && !bus.route.settled && bus.state==='riding' && bus.route.end-bus.distance<170 && now-(bus.route.tried??-1)>.5){
      bus.route.tried=now;
      const d=dropDistance(bus.route,terrain,spatial,bus.distance+25);
      if(d || bus.route.end-bus.distance<45){
        bus.route.length=d??bus.route.end-2;
        bus.route.settled=true;
      }
    }
    const remaining=Math.max(0,bus.route.length-bus.distance);
    if(fast && (bus.state!=='riding' || remaining<slowDown)) fast=false;
    const arrived=custom && bus.state==='stopped' && bus.distance>=bus.route.length-.1;
    // The conductor calls the stop and the rider steps off on the kerb side.
    if(arrived && bus.time>3 && now-(bus.alighted??-9)>1){
      bus.alighted=now;
      interact(bus,state,terrain,spatial,others);
    }
    const pose=advanceShuttle(bus,dt,terrain,spatial,others,signals,fast?warpFactor:1);
    Object.assign(riders[0],local(bus,-.52,1.4),{heading:bus.heading,y:bus.y+.46,hidden:false});
    Object.assign(riders[1],companion(bus,terrain,spatial));
    if(signs.current){
      signs.current.position.set(bus.x,bus.y+(bus.bob??0),bus.z);
      signs.current.rotation.set(bus.pitch??0,bus.heading,0,'YXZ');
    }
    const outside=['waiting','arrived'].includes(bus.state);
    const p=relative(bus,state);
    const near=Math.hypot(p.x-1,p.z-.63)<8.5;
    const ready=(bus.state==='waiting' && near)||bus.state==='stopped';
    const clear=ready && landing(bus,terrain,spatial,others);
    const resume=bus.state==='stopped' && !clear && bus.distance<bus.route.length-.1;
    let action=resume?'Exit blocked · Continue ride':ready?(clear?(outside?'Board microbus':'Exit microbus'):'Waiting for clear space'):
      bus.state==='riding'?(bus.request?'Stopping…':'Request stop'):outside?'':'Please wait…';
    const inside=aboard(bus.state);
    const destination=custom && bus.state!=='arrived'?bus.route.to:null;
    rideStatus.inside=inside;
    rideStatus.to=destination?.id??null;
    if(now-shown.current.at>=1){
      shown.current={at:now,left:destination?Math.round(remaining/10)*10:null};
    }
    const current=trip.current;
    let report=null;
    if(current?.planning||current?.plan||current?.board){
      report={action:`Finding the road to ${current.to.name}…`,inside,locked:!outside,enabled:false,to:current.to,left:null};
    }else if(current?.failed){
      report={action:current.here?`You're already at ${current.to.name}`:`No microbus route to ${current.to.name}`,
        inside,locked:!outside,enabled:false,to:current.to,left:null,failed:true};
    }else if(action){
      if(arrived && clear) action=`Arrived · ${destination.stop}`;
      report={action,inside,locked:!outside,enabled:resume||Boolean(clear)||(bus.state==='riding'&&!bus.request),
        to:destination,left:destination?shown.current.left:null,arrived:Boolean(arrived),
        fast,canFast:bus.state==='riding' && remaining>=slowDown+60};
    }
    const key=JSON.stringify(report);
    if(last.current!==key){
      last.current=key;
      reportRide(report);
    }
    const nearPlane=outside?.65:.045;
    if(camera.near!==nearPlane){
      camera.near=nearPlane;
      camera.updateProjectionMatrix();
    }
    if(outside) return false;
    const point=pose??{...local(bus,.55,-.83),y:bus.y+.46,heading:bus.heading};
    gait(avatar,Math.hypot(point.x-state.x,point.z-state.z),dt);
    Object.assign(state,{x:point.x,z:point.z,heading:point.heading,speed:0,sideSpeed:0});
    player.current={...state,kind:inside?'Microbus':'Walk',speed:bus.speed,shuttle:bus};
    // Fast-forward refocuses less often so street life is not rebuilt every second.
    if(!focus.current || Math.hypot(bus.x-focus.current.x,bus.z-focus.current.z)>(fast?110:40)){
      focus.current={x:bus.x,z:bus.z};
      onFocus([bus.x,bus.z]);
    }
    const q=relative(bus,point);
    const atDoor=q.x<1.85 && Math.abs(q.z)<2.8;
    const firstPerson=bus.state==='boarding'?bus.time>4.14:bus.state==='exiting' || (bus.state==='leaving' && bus.time<.21);
    Object.assign(avatar,point,{profile,outfit:profile.outfit,role:'player',kind:'Walk',hidden:inside || atDoor || firstPerson});
    const blend=1-Math.exp(-dt*8);
    const yaw=inside?Math.max(-1.39,Math.min(1.39,(bus.yaw??.48)+look.current.yaw)):0;
    if(inside) bus.yaw=yaw;
    look.current.yaw=0;
    const pitch=inside?Math.max(-.52,Math.min(.43,look.current.pitch)):0;
    let eye,aim;
    if(inside){
      eye=local(bus,.49,-.79);
      eye.y=bus.y+1.82+(bus.bob??0);
      aim=bus.heading+yaw;
    }else{
      // Close in on the character before crossing the open door, then follow the aisle.
      const exterior=bus.state==='leaving'?smooth(bus.time/.75):
        bus.state==='boarding'?1-smooth((bus.time-2.97)/1.48):0;
      eye={x:point.x-Math.sin(bus.heading)*4*exterior,z:point.z-Math.cos(bus.heading)*4*exterior,
        y:point.y+1.49+.65*exterior};
      aim=atDoor?point.heading:bus.heading;
      if(q.x<.88 && q.z<.45) aim=bus.heading+.42;
    }
    seated.set(eye.x,eye.y,eye.z);
    camera.position.lerp(seated,inside && bus.state!=='closing'?1:blend);
    seated.set(eye.x+Math.sin(aim)*3,eye.y+Math.tan(pitch)*3-.18,eye.z+Math.cos(aim)*3);
    target.lerp(seated,blend);
    camera.lookAt(target);
    return true;
  }
  return {bus,signs,tick,riders,sign};
}
