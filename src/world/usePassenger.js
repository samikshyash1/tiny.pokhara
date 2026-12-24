import { useEffect,useMemo,useRef,useState } from 'react';
import { Vector3 } from 'three';
import { advanceShuttle,companion,createShuttle,interact,landing,local,relative,smooth } from '../simulation/shuttle.js';
import { gait } from '../simulation/gait.js';

// The Bus button walks the player to the microbus door and boards. A module flag keeps the
// request until the walking scene and its bus exist (for example right after Enter).
let wanted=false;
export function catchBus(){ wanted=true; }

export function usePassenger({mode,route,terrain,spatial,signals,obstacles,reportRide,camera,look,player,onFocus,profile}){
  const [bus,setBus]=useState(null);
  const riders=useMemo(()=>[31,42].map(seed=>({kind:'Walk',outfit:'Shirt & jeans',seed,role:'seated',
    phase:0,stride:0,scale:.94,hidden:true})),[]);
  const command=useRef(false),last=useRef(''),focus=useRef(null);
  const signs=useRef(null);
  const seated=useMemo(()=>new Vector3(),[]);
  useEffect(()=>{
    if(mode==='Walk' && route && !bus) setBus(createShuttle(route,terrain,spatial));
  },[mode,route,bus,terrain,spatial]);
  useEffect(()=>{
    if(mode!=='Walk') return;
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
      reportRide(null);
    };
  },[mode,camera,reportRide]);

  function tick(dt,state,avatar,target){
    if(!bus) return false;
    const others=obstacles.current;
    if(wanted){
      wanted=false;
      // The microbus waits at the end of its line; send it back to the start for a new trip.
      if(bus.state==='arrived') Object.assign(bus,createShuttle(route,terrain,spatial),{steps:null,curb:null});
      const spot=bus.state==='waiting' && landing(bus,terrain,spatial,others);
      if(spot){
        Object.assign(state,{x:spot.x,z:spot.z,speed:0,sideSpeed:0,heading:bus.heading-Math.PI/2});
        interact(bus,state,terrain,spatial,others);
      }
    }
    if(command.current){
      command.current=false;
      interact(bus,state,terrain,spatial,others);
    }
    const pose=advanceShuttle(bus,dt,terrain,spatial,others,signals);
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
    const action=resume?'Exit blocked · Continue ride':ready?(clear?(outside?'Board microbus':'Exit microbus'):'Waiting for clear space'):
      bus.state==='riding'?(bus.request?'Stopping…':'Request stop'):outside?'':'Please wait…';
    const inside=['closing','riding','stopped'].includes(bus.state);
    const key=bus.state+action;
    if(last.current!==key){
      last.current=key;
      reportRide(action?{action,inside,locked:!outside,enabled:resume||Boolean(clear)||(bus.state==='riding'&&!bus.request)}:null);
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
    if(!focus.current || Math.hypot(bus.x-focus.current.x,bus.z-focus.current.z)>40){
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
  return {bus,signs,tick,riders};
}
